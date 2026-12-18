// ====== ระบบจัดการคลังสินค้า X-ray (ฝั่งเซิร์ฟเวอร์) ======
// หน้าเว็บเปิดผ่าน Router.gs ด้วย ?page=xray

// ID ของชีตคลัง X-ray เก็บใน Script Properties (XRAY_SS_ID) — สร้างให้อัตโนมัติด้วย setupAll() ใน Setup.gs
const xss_ = () => propSs_('XRAY_SS_ID');

// ชีตใหม่ที่ระบบสร้างให้เอง
const X_HIST = 'History';     // ชื่อชีตประวัติแบบเดิม (ถ้ามี ยังอ่านได้)
const X_HIST_PREFIX = 'ประวัติ_ปีงบ';   // ประวัติแยกตามปีงบประมาณ (เริ่ม 1 ต.ค.) เช่น ประวัติ_ปีงบ2570
const X_BC = 'Barcodes';      // บาร์โค้ด → ชื่อรายการ (สแกนครั้งเดียว ระบบจำไว้)
const X_HIST_HEAD = ['เวลาบันทึก', 'วันที่ทำรายการ', 'ประเภท', 'ชื่อรายการ', 'คลัง', 'จำนวน', 'วันหมดอายุ', 'ผู้ทำรายการ', 'ใช้ที่ห้อง / หมายเหตุ'];
const X_INV_HEAD = ['ID', 'ชื่อรายการ', 'คลัง', 'จำนวน', 'วันหมดอายุ', 'ส่งอบได้', 'สถานที่ส่งอบ', 'ใช้ที่ห้อง', 'ผู้ทำรายการ', 'วันที่ทำรายการ', 'ขั้นต่ำ (แจ้งเตือนใกล้หมด)'];
const X_SQ_HEAD = ['ID', 'ชื่อรายการ', 'คลังต้นทาง', 'สถานที่ส่งอบ', 'ผู้ส่ง', 'วันที่ส่ง'];
const X_CFG_HEAD = ['ผู้ทำรายการ', 'ห้องที่นำไปใช้', 'คลัง'];
const X_TYPE = { IN: 'รับเข้า', OUT: 'เบิกใช้', RETURN: 'รับคืนจากอบ', DELETE: 'ลบออก', ADJUST: 'ปรับยอด', MOVE: 'โอนย้าย' };

// ค่าตั้งของคลัง X-ray (ตั้งในหน้า Admin) เก็บใน Script Properties → XRAY_CFG
//   warn = เตือนก่อนหมดอายุกี่วัน, sterile = อายุของหลังอบ (วัน) ใช้เป็นค่าตั้งต้นตอนรับคืนจากอบ
//   line = Group ID ของกลุ่ม LINE ที่จะส่งแจ้งเตือน, alertOn = เปิด/ปิดแจ้งเตือนทุกวัน
const X_CFG_DEF = { warn: 30, sterile: 180, line: '', alertOn: true };
function xCfg_() {
  let c = {};
  try { c = JSON.parse(PropertiesService.getScriptProperties().getProperty('XRAY_CFG') || '{}'); } catch (e) {}
  return Object.assign({}, X_CFG_DEF, c);
}

// ตรวจ PIN (ใช้รหัสแก้ไขกลาง EDIT_PIN หรือรหัสผู้ดูแล ADMIN_PIN ตัวเดียวกับระบบใบลา)
function xPin_(pin) { return auth_({ p: pin }); }
function xAdmin_(pin) {
  const u = auth_({ p: pin });
  if (!u.admin) throw new Error('เฉพาะผู้ดูแลระบบ (รหัส Admin)');
  return u;
}

// ค้นหาชีตแบบเร็ว (ตรงชื่อก่อน ค่อยวนหาแบบไม่สนตัวพิมพ์) ถ้าไม่มีจึงสร้างใหม่
function getSheetSafely(ss, searchName) {
  let s = ss.getSheetByName(searchName);
  if (s) return s;
  const sheets = ss.getSheets();
  for (let i = 0; i < sheets.length; i++) {
    if (sheets[i].getName().trim().toLowerCase() === searchName.toLowerCase()) return sheets[i];
  }
  return ss.insertSheet(searchName);
}

// ชีตพร้อมหัวตาราง (ใส่หัวตารางให้ถ้ายังว่าง)
function sheetWithHead_(ss, name, head) {
  const sh = getSheetSafely(ss, name);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

// อ่านเฉพาะช่วงที่มีข้อมูลจริง (ไม่รวมหัวตาราง)
function readRows_(sheet, cols) {
  const lr = sheet.getLastRow();
  if (lr < 2) return [];
  return sheet.getRange(2, 1, lr - 1, cols).getDisplayValues();
}

// ลบแถว "ของหมด" (จำนวน 0) ของสินค้าเดียวกันในคลังเดียวกัน — ใช้ตอนรับของเข้ามาใหม่
function clearZeroRows_(invSheet, name, room) {
  const rows = readRows_(invSheet, 4);
  for (let i = rows.length - 1; i >= 0; i--) {
    if (rows[i][1] === name && rows[i][2] === room && (parseInt(rows[i][3]) || 0) <= 0) invSheet.deleteRow(i + 2);
  }
}

const normCode_ = s => String(s == null ? '' : s).trim().replace(/^'/, '').replace(/^0+/, '');

function xlock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try { return fn(); } finally { lock.releaseLock(); }
}

// ปีงบ พ.ศ. ของวันที่ (yyyy-mm-dd) — ต.ค.-ธ.ค. นับเป็นปีงบถัดไป
function xFiscalBE_(d) {
  const m = String(d || '').match(/^(\d{4})-(\d{1,2})/);
  let y, mo;
  if (m) { y = +m[1]; mo = +m[2]; if (y > 2400) y -= 543; }
  else { const t = new Date(); y = t.getFullYear(); mo = t.getMonth() + 1; }
  return (mo >= 10 ? y + 1 : y) + 543;
}

function historySheets_(ss) {
  return ss.getSheets().filter(sh => {
    const n = sh.getName();
    return n === X_HIST || (n.indexOf(X_HIST_PREFIX) === 0 && /^\d{4}$/.test(n.slice(X_HIST_PREFIX.length)));
  });
}

function logHistory_(ss, type, o) {
  const now = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm');
  sheetWithHead_(ss, X_HIST_PREFIX + xFiscalBE_(o.date || now), X_HIST_HEAD).appendRow([
    now, o.date || now.slice(0, 10), X_TYPE[type] || type, o.name || '', o.room || '',
    o.qty === undefined ? '' : o.qty, o.exp || '', o.operator || '', o.note || ''
  ]);
}

function saveBarcode_(ss, code, name) {
  const nb = normCode_(code);
  if (!nb || !name) return;
  const sh = sheetWithHead_(ss, X_BC, ['Barcode', 'ชื่อรายการ']);
  const rows = readRows_(sh, 2);
  for (let i = 0; i < rows.length; i++) {
    if (normCode_(rows[i][0]) === nb) {
      if (rows[i][1] !== name) sh.getRange(i + 2, 2).setValue(name);
      return;
    }
  }
  const r = sh.getLastRow() + 1;
  sh.getRange(r, 1, 1, 2).setNumberFormat('@').setValues([[nb, name]]);   // เก็บเป็นข้อความ กันชีตแปลงเลขยาวเป็นเลขวิทยาศาสตร์
}

function getAppData() {
  try {
    const ss = xss_();
    if (!ss) return { success: false, error: "ไม่พบ Google Sheet" };

    const cfg = readRows_(sheetWithHead_(ss, "optionsConfig", X_CFG_HEAD), 3);
    let operators = [], roomsUsed = [], warehouses = [];
    cfg.forEach(r => {
      if (String(r[0]).trim()) operators.push(String(r[0]).trim());
      if (String(r[1]).trim()) roomsUsed.push(String(r[1]).trim());
      if (String(r[2]).trim()) warehouses.push(String(r[2]).trim());
    });

    // ชื่อผู้ทำรายการ = รายชื่อเจ้าหน้าที่ในระบบใบลา (แท็บ People) ถ้ายังไม่มีใครค่อยใช้รายชื่อใน optionsConfig
    try { const staff = (typeof qaStaff_ === "function") ? qaStaff_() : []; if (staff.length) operators = staff; } catch (e) {}
    if (!operators.length) operators = ["ณิชนันทน์", "ธิติ"];
    if (!roomsUsed.length) roomsUsed = ["ห้องฟลู", "ห้อง 2", "ห้อง 3", "ห้อง 6"];
    if (!warehouses.length) warehouses = ["คลังใหญ่", "คลังห้องMammogram", "คลังห้องFluoroscopy"];
    if (!warehouses.some(w => w.toLowerCase().includes("emergency"))) warehouses.push("รถ Emergency");

    const inventory = readRows_(sheetWithHead_(ss, "Inventory", X_INV_HEAD), 11).map(r => {
      let minQ = parseInt(r[10]);
      if (isNaN(minQ)) minQ = 0;
      return {
        id: r[0], name: r[1], room: r[2], qty: parseInt(r[3]) || 0, exp: r[4],
        canSterile: r[5], sterileLoc: r[6], usedRoom: r[7], operator: r[8], date: r[9],
        minQty: minQ
      };
    }).filter(i => String(i.id).trim() !== '');

    const sterileQueue = readRows_(sheetWithHead_(ss, "sterileQueue", X_SQ_HEAD), 6).map(r => ({
      id: r[0], name: r[1], originalRoom: r[2], sterileLoc: r[3], operator: r[4], sendDate: r[5]
    }));

    const barcodes = {};
    const bcSh = ss.getSheetByName(X_BC);
    if (bcSh) readRows_(bcSh, 2).forEach(r => { const nb = normCode_(r[0]); if (nb && r[1]) barcodes[nb] = r[1]; });

    const c = xCfg_();
    return { success: true, operators, roomsUsed, warehouses, inventory, sterileQueue, barcodes, cfg: { warn: c.warn, sterile: c.sterile } };
  } catch (e) {
    return { success: false, error: e.toString() };
  }
}

const xIsFluoro_ = s => /ฟลู|fluoro/i.test(String(s || ''));
// ชื่อคลังห้องฟลูตาม optionsConfig (ค่าเริ่มต้น คลังห้องFluoroscopy)
function xFluoroStore_(ss) {
  try {
    const w = readRows_(sheetWithHead_(ss, "optionsConfig", X_CFG_HEAD), 3).map(r => String(r[2]).trim()).find(x => x && xIsFluoro_(x));
    if (w) return w;
  } catch (e) {}
  return "คลังห้องFluoroscopy";
}

function processStockTransaction(data) {
  try {
    const ss = xss_();
    const res = xlock_(() => {
      const invSheet = getSheetSafely(ss, "Inventory");
      const sterileSheet = getSheetSafely(ss, "sterileQueue");
      const qty = parseInt(data.qty);
      if (!(qty > 0)) return { success: false, message: "❌ จำนวนต้องมากกว่า 0" };

      if (data.actionType === "IN") {
        // ใช้ค่า "ขั้นต่ำ" (คอลัมน์ K) เดิมของรายการเดียวกันในคลังเดียวกัน ถ้ามี
        let minQ = '';
        readRows_(invSheet, 11).some(r => {
          if (r[1] === data.name && r[2] === data.room && String(r[10]).trim() !== '') { minQ = r[10]; return true; }
          return false;
        });
        clearZeroRows_(invSheet, data.name, data.room);
        invSheet.appendRow([
          new Date().getTime(), data.name, data.room, qty, data.expiryDate,
          data.canSterile ? "YES" : "NO", data.sterileLocation || "", data.usedRoom || "", data.operator, data.transactionDate, minQ
        ]);
        if (data.barcode) saveBarcode_(ss, data.barcode, data.name);
        logHistory_(ss, 'IN', { date: data.transactionDate, name: data.name, room: data.room, qty: qty, exp: data.expiryDate, operator: data.operator });
        return { success: true, message: "รับเข้าเรียบร้อย ✨" };
      }

      const lr = invSheet.getLastRow();
      const invData = lr < 1 ? [] : invSheet.getRange(1, 1, lr, 11).getValues();
      let foundRow = -1;
      let currentQty = 0;
      for (let i = 1; i < invData.length; i++) {
        if (String(invData[i][0]).trim() === String(data.id).trim()) {
          foundRow = i + 1;
          currentQty = parseInt(invData[i][3]) || 0;
          break;
        }
      }

      if (foundRow === -1) return { success: false, message: "❌ ไม่พบรายการนี้ในคลัง (อาจมีคนเบิกไปแล้ว) ลองโหลดข้อมูลใหม่" };
      // เบิกไปใช้ห้องฟลู = ย้ายของเข้าคลังห้องฟลู (ไม่นับเป็นการใช้) · ถ้าเบิกจากคลังห้องฟลูเองถือเป็นการใช้ตามปกติ
      if (data.actionType === "OUT" && xIsFluoro_(data.usedRoom) && !xIsFluoro_(invData[foundRow - 1][2])) {
        data.actionType = "MOVE"; data.toRoom = xFluoroStore_(ss); data.autoMove = true;
      }
      const isMove = data.actionType === "MOVE";
      if (isMove) {
        if (!String(data.toRoom || '').trim()) return { success: false, message: "❌ กรุณาเลือกคลังปลายทาง" };
        if (data.toRoom === invData[foundRow - 1][2]) return { success: false, message: "❌ คลังปลายทางต้องไม่ใช่คลังเดิม" };
      }
      if (currentQty < qty) return { success: false, message: "❌ ของไม่พอเบิก (เหลือ " + currentQty + ")" };

      const row = invData[foundRow - 1];
      const newQty = currentQty - qty;
      if (newQty > 0) invSheet.getRange(foundRow, 4).setValue(newQty);
      else {
        // ล็อตสุดท้ายของสินค้านี้ในคลังนี้: เก็บแถวไว้เป็นจำนวน 0 เพื่อให้หน้าเว็บแจ้งเตือนว่า "หมด"
        // ถ้ายังมีล็อตอื่นเหลือ ลบแถวนี้ทิ้งตามเดิม
        const hasOther = invData.some((r, i) => i > 0 && i !== foundRow - 1 && r[1] === row[1] && r[2] === row[2]);
        if (hasOther) invSheet.deleteRow(foundRow);
        else invSheet.getRange(foundRow, 4).setValue(0);
      }

      const expTxt = row[4] instanceof Date ? Utilities.formatDate(row[4], Session.getScriptTimeZone(), 'yyyy-MM-dd') : String(row[4] || '');

      // โอนย้ายคลัง: ล็อตเดิมลดลง → เพิ่มล็อตใหม่ที่คลังปลายทาง (วันหมดอายุ / ส่งอบได้ เหมือนเดิม)
      if (isMove) {
        let minQ = '';
        readRows_(invSheet, 11).some(r => {
          if (r[1] === row[1] && r[2] === data.toRoom && String(r[10]).trim() !== '') { minQ = r[10]; return true; }
          return false;
        });
        clearZeroRows_(invSheet, row[1], data.toRoom);
        invSheet.appendRow([new Date().getTime(), row[1], data.toRoom, qty, expTxt, row[5] || "NO", row[6] || "", "", data.operator, data.transactionDate, minQ]);
        logHistory_(ss, 'MOVE', { date: data.transactionDate, name: row[1], room: row[2], qty: qty, exp: expTxt, operator: data.operator, note: 'ไป ' + data.toRoom });
        return { success: true, moved: data.toRoom, message: (data.autoMove ? "ย้ายเข้า " : "โอนย้ายไป ") + data.toRoom + " แล้ว ✨" };
      }

      logHistory_(ss, 'OUT', { date: data.transactionDate, name: row[1], room: data.room, qty: qty, exp: expTxt, operator: data.operator, note: data.usedRoom || '' });

      let triggerSterile = false;
      const targetSterileLoc = row[6] || "ศูนย์เครื่องมือกลาง";
      if ((data.room.includes("ฟลู") || data.room.includes("Fluoroscopy")) && row[5] === "YES") {
        triggerSterile = true;
        sterileSheet.appendRow([new Date().getTime(), row[1], data.room, targetSterileLoc, data.operator, data.transactionDate]);
      }
      return { success: true, message: "เบิกใช้สำเร็จ ✨", triggerSterile: triggerSterile, sterileLoc: targetSterileLoc };
    });
    if (res.success) res.data = getAppData();
    return res;
  } catch (e) {
    return { success: false, message: "Error: " + e.message };
  }
}

function returnFromSterile(id, newExpiryDate, returnOperator) {
  try {
    const ss = xss_();
    const res = xlock_(() => {
      const sterileSheet = getSheetSafely(ss, "sterileQueue");
      const invSheet = getSheetSafely(ss, "Inventory");

      const lr = sterileSheet.getLastRow();
      const sterileData = lr < 1 ? [] : sterileSheet.getRange(1, 1, lr, 6).getValues();
      let targetRow = -1, itemInfo = null;
      for (let i = 1; i < sterileData.length; i++) {
        if (sterileData[i][0] == id) {
          targetRow = i + 1;
          itemInfo = { name: sterileData[i][1], originalRoom: sterileData[i][2], sterileLoc: sterileData[i][3] };
          break;
        }
      }

      if (targetRow === -1) return { success: false, message: "ไม่พบรายการรออบ" };
      sterileSheet.deleteRow(targetRow);

      const todayStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");
      clearZeroRows_(invSheet, itemInfo.name, itemInfo.originalRoom);
      invSheet.appendRow([new Date().getTime(), itemInfo.name, itemInfo.originalRoom, 1, newExpiryDate, "YES", itemInfo.sterileLoc, "", returnOperator || "ไม่ระบุ", todayStr]);
      logHistory_(ss, 'RETURN', { date: todayStr, name: itemInfo.name, room: itemInfo.originalRoom, qty: 1, exp: newExpiryDate, operator: returnOperator || 'ไม่ระบุ', note: 'อบจาก ' + itemInfo.sterileLoc });
      return { success: true, message: "รับคืนเข้าคลังเรียบร้อย ✨" };
    });
    if (res.success) res.data = getAppData();
    return res;
  } catch (e) {
    return { success: false, message: "Error: " + e.message };
  }
}

function deleteInventoryItem(id, operator, pin) {
  try {
    xPin_(pin);
    const ids = String(id).split(',').map(x => x.trim()).filter(Boolean);
    const ss = xss_();
    const res = xlock_(() => {
      const invSheet = getSheetSafely(ss, "Inventory");
      const lr = invSheet.getLastRow();
      if (lr < 2) return { success: false, message: 'ไม่พบรายการ' };
      const rows = invSheet.getRange(1, 1, lr, 5).getDisplayValues();
      let n = 0;
      // หาแถวแรกของแต่ละ ID (เหมือนเดิม) แล้วลบจากล่างขึ้นบน
      const hit = [];
      ids.forEach(x => { for (let i = 1; i < rows.length; i++) if (String(rows[i][0]) === x && hit.indexOf(i) < 0) { hit.push(i); break; } });
      hit.sort((a, b) => b - a).forEach(i => {
        invSheet.deleteRow(i + 1);
        n++;
        if ((parseInt(rows[i][3]) || 0) > 0)
          logHistory_(ss, 'DELETE', { name: rows[i][1], room: rows[i][2], qty: rows[i][3], exp: rows[i][4], operator: operator || '', note: 'ลบล็อตออกจากคลัง' });
      });
      return n ? { success: true } : { success: false, message: 'ไม่พบรายการ (อาจถูกลบไปแล้ว) ลองโหลดใหม่' };
    });
    if (res.success) res.data = getAppData();
    return res;
  } catch (e) {
    return { success: false, message: e.message };
  }
}

// แก้ไขล็อตที่กรอกผิด (จำนวน / วันหมดอายุ) — ต้องใส่ PIN · บันทึกลงประวัติเป็น "ปรับยอด"
//   p = { id, qty, exp, operator, note }
function xrayEditLot(pin, p) {
  try {
    xPin_(pin);
    p = p || {};
    const qty = parseInt(p.qty, 10);
    if (isNaN(qty) || qty < 0) return { success: false, message: 'จำนวนต้องเป็น 0 ขึ้นไป' };
    const exp = String(p.exp || '').trim();
    if (exp && !/^\d{4}-\d{2}-\d{2}$/.test(exp)) return { success: false, message: 'วันหมดอายุไม่ถูกต้อง' };
    const ss = xss_();
    const res = xlock_(() => {
      const inv = getSheetSafely(ss, "Inventory");
      const lr = inv.getLastRow();
      const rows = lr < 2 ? [] : inv.getRange(1, 1, lr, 5).getDisplayValues();
      for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][0]) !== String(p.id)) continue;
        const oldQ = parseInt(rows[i][3]) || 0, oldE = rows[i][4];
        const ch = [];
        if (qty !== oldQ) ch.push('จำนวน ' + oldQ + ' → ' + qty);
        if (exp && exp !== oldE) ch.push('EXP ' + (oldE || '-') + ' → ' + exp);
        if (!ch.length) return { success: false, message: 'ไม่มีอะไรเปลี่ยน' };
        if (qty === 0) {
          // เหลือ 0: ถ้ายังมีล็อตอื่นของสินค้านี้ในคลังนี้ ลบแถวทิ้ง ไม่งั้นเก็บไว้เป็น "หมด"
          const other = rows.some((r, j) => j > 0 && j !== i && r[1] === rows[i][1] && r[2] === rows[i][2]);
          if (other) inv.deleteRow(i + 1); else inv.getRange(i + 1, 4).setValue(0);
        } else {
          inv.getRange(i + 1, 4).setValue(qty);
          if (exp) inv.getRange(i + 1, 5).setValue(exp);
        }
        const note = ch.join(', ') + (p.note ? ' · ' + String(p.note).slice(0, 150) : '');
        logHistory_(ss, 'ADJUST', { name: rows[i][1], room: rows[i][2], qty: (qty - oldQ >= 0 ? '+' : '') + (qty - oldQ), exp: exp || oldE, operator: p.operator || '', note: note });
        return { success: true, message: 'แก้ไขแล้ว ✓' };
      }
      return { success: false, message: 'ไม่พบล็อตนี้ (อาจมีคนแก้ไป) ลองโหลดใหม่' };
    });
    if (res.success) res.data = getAppData();
    return res;
  } catch (e) {
    return { success: false, message: e.message };
  }
}

// ผูกบาร์โค้ดกับชื่อสินค้า (ใช้กับของที่มีในคลังแล้วแต่ยังไม่เคยสแกน)
function linkBarcode(code, name) {
  try {
    const nb = normCode_(code), nm = String(name || '').trim();
    if (!nb) return { success: false, message: 'ไม่มีเลขบาร์โค้ด' };
    if (!nm) return { success: false, message: 'กรุณาระบุชื่อสินค้า' };
    const ss = xss_();
    xlock_(() => saveBarcode_(ss, nb, nm));
    return { success: true, barcodes: getAppData().barcodes || {} };
  } catch (e) {
    return { success: false, message: e.message };
  }
}

// ยกเลิกการผูกบาร์โค้ด
function unlinkBarcode(code, pin) {
  try {
    xPin_(pin);
    const nb = normCode_(code);
    const ss = xss_();
    xlock_(() => {
      const sh = ss.getSheetByName(X_BC);
      if (!sh) return;
      const rows = readRows_(sh, 1);
      for (let i = rows.length - 1; i >= 0; i--) if (normCode_(rows[i][0]) === nb) sh.deleteRow(i + 2);
    });
    return { success: true, barcodes: getAppData().barcodes || {} };
  } catch (e) {
    return { success: false, message: e.message };
  }
}

// ประวัติล่าสุด (ใหม่สุดก่อน) อ่านต่อกันจากชีตปีงบล่าสุดย้อนลงไป
function getHistory(limit) {
  try {
    const max = Math.max(50, Math.min(+limit || 500, 3000));
    const rows = [];
    let total = 0;
    historySheets_(xss_()).forEach(sh => {
      const lr = sh.getLastRow();
      if (lr < 2) return;
      total += lr - 1;
      const n = Math.min(lr - 1, max);
      const v = sh.getRange(lr - n + 1, 1, n, 9).getDisplayValues();
      v.forEach(r => { if (r[2]) rows.push({ ts: r[0], date: r[1], type: r[2], name: r[3], room: r[4], qty: r[5], exp: r[6], operator: r[7], note: r[8] }); });
    });
    rows.sort((a, b) => String(b.ts).localeCompare(String(a.ts)));
    return { success: true, rows: rows.slice(0, max), total: total };
  } catch (e) {
    return { success: false, error: e.toString() };
  }
}

function saveEmergencyCheck(operator, checkResults) {
  try {
    const ss = xss_();
    const logSheet = getSheetSafely(ss, "EmergencyLogs");
    const todayStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm");

    if (logSheet.getLastRow() === 0) {
      logSheet.appendRow(["วันที่ตรวจ", "ผู้ตรวจสอบ", "สถานะ", "รายละเอียดการตรวจ (เช็คลิสต์)"]);
    }

    let status = "✅ ของครบถ้วน";
    if (checkResults.includes("ขาด:") && !checkResults.endsWith("ขาด:\nไม่มี")) status = "⚠️ ของไม่ครบ";
    else if (checkResults === "ไม่มีรายการสินค้าให้ตรวจ") status = "⚪ ไม่มีสินค้า";

    logSheet.appendRow([todayStr, operator, status, checkResults]);
    return { success: true, message: "บันทึกการตรวจสต๊อกรถ Emergency เรียบร้อยแล้ว 🚑✨" };
  } catch (e) {
    return { success: false, message: e.message };
  }
}

function getEmergencyLogs(targetYear) {
  try {
    const ss = xss_();
    const logSheet = getSheetSafely(ss, "EmergencyLogs");
    const lr = logSheet.getLastRow();
    if (lr < 2) return { success: true, logs: [] };
    const data = logSheet.getRange(2, 1, lr - 1, 4).getDisplayValues();

    const logs = [];
    for (let i = 0; i < data.length; i++) {
      const dateStr = data[i][0];
      if (!targetYear || dateStr.includes(targetYear)) {
        logs.push({ date: dateStr, operator: data[i][1], status: data[i][2], details: data[i][3] });
      }
    }
    return { success: true, logs: logs };
  } catch (e) {
    return { success: false, error: e.toString() };
  }
}

/* =====================================================================
 * รายงานสรุปการใช้ (รายเดือน / รายปีงบ)
 *   period = 'yyyy-MM' (ค.ศ.) หรือ 'FY2570' (ปีงบ พ.ศ.)
 * ===================================================================== */
const X_TH_M = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

function xPeriod_(period) {
  period = String(period || '').trim();
  let m;
  if ((m = period.match(/^(\d{4})-(0[1-9]|1[0-2])$/))) {
    const y = +m[1], mo = +m[2];
    return { kind: 'month', from: period, to: period, months: [period], fy: xFiscalBE_(period + '-01'),
      title: X_TH_M[mo - 1] + ' ' + (y + 543) };
  }
  if ((m = period.match(/^FY(25\d\d)$/))) {
    const fy = +m[1], yCE = fy - 543, months = [];
    for (let i = 0; i < 12; i++) { const mo = (9 + i) % 12 + 1, y = mo >= 10 ? yCE - 1 : yCE; months.push(y + '-' + ('0' + mo).slice(-2)); }
    return { kind: 'fy', from: months[0], to: months[11], months: months, fy: fy, title: 'ปีงบ ' + fy };
  }
  throw new Error('ช่วงเวลาไม่ถูกต้อง');
}

function xReportData_(period) {
  const P = xPeriod_(period);
  const ss = xss_();
  const sheets = historySheets_(ss).filter(sh => sh.getName() === X_HIST || sh.getName() === X_HIST_PREFIX + P.fy);
  const items = {};
  const it = name => items[name] || (items[name] = { name: name, in: 0, out: 0, ret: 0, del: 0, adj: 0, months: {}, rooms: {} });
  sheets.forEach(sh => {
    const lr = sh.getLastRow();
    if (lr < 2) return;
    sh.getRange(2, 1, lr - 1, 9).getDisplayValues().forEach(r => {
      const d = String(r[1] || r[0]).slice(0, 10), ym = d.slice(0, 7);
      if (ym < P.from || ym > P.to || !r[3]) return;
      const q = parseInt(String(r[5]).replace('+', ''), 10) || 0, o = it(r[3]);
      switch (r[2]) {
        case X_TYPE.IN: o.in += q; break;
        case X_TYPE.OUT: {
          o.out += q; o.months[ym] = (o.months[ym] || 0) + q;
          const where = String(r[8] || r[4] || '-').trim(); o.rooms[where] = (o.rooms[where] || 0) + q; break;
        }
        case X_TYPE.RETURN: o.ret += q; break;
        case X_TYPE.DELETE: o.del += q; break;
        case X_TYPE.ADJUST: o.adj += q; break;
      }
    });
  });
  const stock = {};
  (getAppData().inventory || []).forEach(i => { stock[i.name] = (stock[i.name] || 0) + (parseInt(i.qty) || 0); });
  const rows = Object.keys(items).map(k => { const o = items[k]; o.stock = stock[k] || 0; return o; })
    .sort((a, b) => b.out - a.out || a.name.localeCompare(b.name, 'th'));
  return { period: P, rows: rows };
}

/** หน้าเว็บ: สรุปการใช้ */
function xrayReport(period) {
  try {
    const d = xReportData_(period);
    return { success: true, title: d.period.title, kind: d.period.kind, months: d.period.months, rows: d.rows };
  } catch (e) {
    return { success: false, message: e.message };
  }
}

/** หน้าเว็บ: เปิดรายงานเป็น Google Sheet (1 แท็บต่อช่วงเวลา สร้างใหม่ทุกครั้ง) */
function xrayReportExport(period) {
  const d = xReportData_(period), P = d.period;
  const props = PropertiesService.getScriptProperties();
  let ss = null;
  const id = props.getProperty('XRAY_REPORT_SS_ID');
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
  if (!ss) {
    ss = SpreadsheetApp.create('รายงานการใช้ คลังสินค้า X-ray');
    ss.setSpreadsheetTimeZone('Asia/Bangkok');
    const f = DriveApp.getFileById(ss.getId());
    const fid = props.getProperty('FOLDER_ID');
    if (fid) { try { f.moveTo(DriveApp.getFolderById(fid)); } catch (e) {} }
    try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
    props.setProperty('XRAY_REPORT_SS_ID', ss.getId());
  }
  const name = P.title;
  let sh = ss.getSheetByName(name);
  if (sh) sh.clear(); else sh = ss.insertSheet(name, 0);

  let head, body;
  if (P.kind === 'fy') {
    head = ['ชื่อรายการ'].concat(P.months.map(ym => X_TH_M[+ym.slice(5) - 1])).concat(['รวมเบิกใช้', 'เฉลี่ย/เดือน', 'รวมรับเข้า', 'คงเหลือตอนนี้']);
    body = d.rows.map(o => [o.name].concat(P.months.map(ym => o.months[ym] || '')).concat([o.out, Math.round(o.out / 12 * 10) / 10, o.in, o.stock]));
  } else {
    head = ['ชื่อรายการ', 'รับเข้า', 'เบิกใช้', 'รับคืนจากอบ', 'ลบออก', 'ปรับยอด', 'คงเหลือตอนนี้', 'เบิกไปใช้ที่'];
    body = d.rows.map(o => [o.name, o.in, o.out, o.ret, o.del, o.adj, o.stock,
      Object.keys(o.rooms).map(k => k + ' ' + o.rooms[k]).join(', ')]);
  }
  sh.getRange(1, 1).setValue('รายงานการใช้ คลังสินค้า X-ray — ' + P.title + '  (สร้างเมื่อ ' + Utilities.formatDate(new Date(), 'Asia/Bangkok', 'd/M/yyyy HH:mm') + ')').setFontWeight('bold');
  sh.getRange(2, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#efe7ff');
  if (body.length) sh.getRange(3, 1, body.length, head.length).setValues(body);
  else sh.getRange(3, 1).setValue('ไม่มีรายการในช่วงนี้');
  sh.setFrozenRows(2);
  sh.setColumnWidth(1, 240);
  // ลบแผ่นงานว่าง Sheet1
  ss.getSheets().forEach(x => { if (ss.getSheets().length > 1 && /^(Sheet|ชีต|แผ่นงาน)\s*1$/.test(x.getName()) && x.getLastRow() === 0) ss.deleteSheet(x); });
  return { url: ss.getUrl() + '#gid=' + sh.getSheetId() };
}

/* =====================================================================
 * หน้า Admin: ตั้งค่าคลัง X-ray
 * ===================================================================== */
function xrayAdmin(pin) {
  xAdmin_(pin);
  const c = xCfg_(), P = PropertiesService.getScriptProperties();
  const groups = {};
  readRows_(sheetWithHead_(xss_(), "Inventory", X_INV_HEAD), 11).forEach(r => {
    if (!String(r[0]).trim() || !r[1]) return;
    const k = r[1] + '\u0001' + r[2];
    const g = groups[k] || (groups[k] = { name: r[1], room: r[2], qty: 0, min: '' });
    g.qty += parseInt(r[3]) || 0;
    if (g.min === '' && String(r[10]).trim() !== '') g.min = parseInt(r[10]) || 0;
  });
  return {
    warn: c.warn, sterile: c.sterile, line: c.line, alertOn: c.alertOn !== false,
    tokenSet: !!P.getProperty('LINE_TOKEN'),
    lastAlert: P.getProperty('ALERT_LAST') || '', lastBackup: P.getProperty('BACKUP_LAST') || '',
    triggerOn: alertTriggerOn_(),
    items: Object.keys(groups).map(k => groups[k]).sort((a, b) => a.name.localeCompare(b.name, 'th') || a.room.localeCompare(b.room, 'th'))
  };
}

/** p = { warn, sterile, line, alertOn, token (ว่าง = ไม่เปลี่ยน, '-' = ลบ), mins: [{name, room, min}] } */
function xrayAdminSave(pin, p) {
  xAdmin_(pin);
  p = p || {};
  const P = PropertiesService.getScriptProperties();
  const c = xCfg_();
  if (p.warn !== undefined) { const w = parseInt(p.warn, 10); if (!(w >= 1 && w <= 365)) throw new Error('จำนวนวันเตือนต้องอยู่ระหว่าง 1–365'); c.warn = w; }
  if (p.sterile !== undefined) { const s = parseInt(p.sterile, 10); if (!(s >= 1 && s <= 1825)) throw new Error('อายุหลังอบต้องอยู่ระหว่าง 1–1825 วัน'); c.sterile = s; }
  if (p.line !== undefined) c.line = String(p.line || '').trim();
  if (p.alertOn !== undefined) c.alertOn = !!p.alertOn;
  P.setProperty('XRAY_CFG', JSON.stringify(c));
  const tok = String(p.token || '').trim();
  if (tok === '-') P.deleteProperty('LINE_TOKEN');
  else if (tok) P.setProperty('LINE_TOKEN', tok);

  let n = 0;
  if (Array.isArray(p.mins) && p.mins.length) {
    const want = {};
    p.mins.forEach(m => { const v = parseInt(m.min, 10); want[m.name + '\u0001' + m.room] = isNaN(v) || v < 0 ? '' : v; });
    xlock_(() => {
      const sh = getSheetSafely(xss_(), "Inventory");
      const lr = sh.getLastRow();
      if (lr < 2) return;
      const rng = sh.getRange(2, 2, lr - 1, 10), v = rng.getValues();   // B..K
      const colK = v.map(r => {
        const k = r[0] + '\u0001' + r[1];
        if (k in want && String(r[9]) !== String(want[k])) { n++; return [want[k]]; }
        return [r[9]];
      });
      sh.getRange(2, 11, lr - 1, 1).setValues(colK);
    });
  }
  return { success: true, changed: n };
}

/** เปลี่ยนชื่อสินค้า / รวมชื่อที่สะกดต่างกันเป็นชื่อเดียว (แก้ในคลัง, ของรออบ, บาร์โค้ด) */
function xrayRenameItem(pin, from, to) {
  xAdmin_(pin);
  from = String(from || '').trim(); to = String(to || '').trim();
  if (!from || !to) throw new Error('กรุณาระบุชื่อเดิมและชื่อใหม่');
  if (from === to) throw new Error('ชื่อใหม่ต้องไม่ซ้ำชื่อเดิม');
  const ss = xss_();
  let n = 0;
  xlock_(() => {
    [['Inventory', X_INV_HEAD], ['sterileQueue', X_SQ_HEAD], [X_BC, ['Barcode', 'ชื่อรายการ']]].forEach(([name, head]) => {
      const sh = sheetWithHead_(ss, name, head), lr = sh.getLastRow();
      if (lr < 2) return;
      const rng = sh.getRange(2, 2, lr - 1, 1), v = rng.getValues();
      let hit = false;
      v.forEach(r => { if (String(r[0]).trim() === from) { r[0] = to; n++; hit = true; } });
      if (hit) rng.setValues(v);
    });
  });
  if (!n) throw new Error('ไม่พบสินค้าชื่อ "' + from + '"');
  return { success: true, changed: n };
}
