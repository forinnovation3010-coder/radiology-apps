/**
 * Admin.gs — หน้า Admin (ตั้งค่าระบบ) ของระบบ Intervention
 *
 * มี 2 ส่วน แต่ละส่วนมีรหัส (PIN) ของตัวเอง
 *   patient = ผู้เข้ารับบริการ: ตัวเลือกดรอปดาวน์, รายชื่อเจ้าหน้าที่, ลบเคส, ไฟล์ปีงบ, LINE
 *   stock   = รายการสินค้า: แก้/ลบรายการรับ-ใช้-คืน, ข้อมูลอุปกรณ์ + ราคา, รายชื่อผู้บันทึก
 *
 * รหัสเก็บใน Script Properties แบบเข้ารหัส (hash) ไม่อยู่ในโค้ด/GitHub
 * เปิดหน้า Admin ครั้งแรกจะให้ตั้งรหัสของแต่ละส่วนเอง เปลี่ยนได้ในหน้า Admin
 * ใส่รหัสผิด 5 ครั้ง ล็อก 10 นาที
 *
 * ทุกฟังก์ชันที่หน้าเว็บเรียกได้ลงท้ายด้วย ... (pin, ...) และตรวจรหัสก่อนทำงานทุกครั้ง
 */

const ADMIN_SECTIONS_ = { patient: 'ผู้เข้ารับบริการ', stock: 'รายการสินค้า' };
const ITEM_SHEET = 'ข้อมูลอุปกรณ์';   // แท็บใหม่ในไฟล์สต๊อก: ค่าตั้งของอุปกรณ์แต่ละตัว
const ITEM_HEADERS_ = ['หมวดหมู่', 'บริษัท', 'ชื่ออุปกรณ์', 'Min Qty', 'บาร์โค้ด', 'ราคาต้นทุน', 'ราคาเบิก', 'แก้ล่าสุด'];
const STAFF_ROLES_ = ['แพทย์', 'วิสัญญีแพทย์', 'พยาบาล', 'นักรังสีเทคนิค', 'ผู้ช่วยเหลือคนไข้'];

// ==========================================
// รหัส (PIN)
// ==========================================
function pinKey_(section) {
  if (!ADMIN_SECTIONS_[section]) throw new Error('ไม่รู้จักส่วน ' + section);
  return 'ADMIN_PIN_' + section.toUpperCase();
}

function pinHash_(pin, salt) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + String(pin), Utilities.Charset.UTF_8);
  return Utilities.base64Encode(bytes);
}

// ตรวจรหัส ผิดเกิน 5 ครั้งล็อก 10 นาที (ทั้งส่วนนั้น)
function checkPin_(section, pin) {
  const p = PropertiesService.getScriptProperties();
  const saved = p.getProperty(pinKey_(section));
  if (!saved) throw new Error('ส่วน' + ADMIN_SECTIONS_[section] + 'ยังไม่ได้ตั้งรหัส');
  const c = CacheService.getScriptCache();
  const failKey = 'pinfail_' + section;
  const fails = Number(c.get(failKey)) || 0;
  if (fails >= 5) throw new Error('ใส่รหัสผิดหลายครั้ง ล็อกไว้ 10 นาที');
  const parts = saved.split(':');
  if (pinHash_(pin, parts[0]) !== parts[1]) {
    c.put(failKey, String(fails + 1), 600);
    throw new Error('รหัสไม่ถูกต้อง' + (fails + 1 >= 5 ? ' (ล็อก 10 นาที)' : ''));
  }
  c.remove(failKey);
}

function savePin_(section, pin) {
  pin = String(pin || '').trim();
  if (!/^\d{4,8}$/.test(pin)) throw new Error('รหัสต้องเป็นตัวเลข 4–8 หลัก');
  const salt = Utilities.getUuid();
  PropertiesService.getScriptProperties().setProperty(pinKey_(section), salt + ':' + pinHash_(pin, salt));
}

// เรียกตอนเปิดหน้า Admin: ส่วนไหนตั้งรหัสแล้วบ้าง
function adminStatus() {
  const p = PropertiesService.getScriptProperties();
  return { patient: !!p.getProperty(pinKey_('patient')), stock: !!p.getProperty(pinKey_('stock')) };
}

// ตั้งรหัสครั้งแรก (ได้เฉพาะตอนยังไม่มีรหัส)
function adminSetFirstPin(section, pin) {
  return adminRun_(() => {
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      if (PropertiesService.getScriptProperties().getProperty(pinKey_(section)))
        throw new Error('ส่วนนี้ตั้งรหัสไว้แล้ว');
      savePin_(section, pin);
    } finally { lock.releaseLock(); }
    return {};
  });
}

function adminLogin(section, pin) {
  return adminRun_(() => { checkPin_(section, pin); return {}; });
}

function adminChangePin(section, oldPin, newPin) {
  return adminRun_(() => { checkPin_(section, oldPin); savePin_(section, newPin); return {}; });
}

// ห่อทุกคำสั่งให้ส่งกลับ {success, ...} แทนการโยน error
function adminRun_(fn) {
  try {
    return Object.assign({ success: true }, fn() || {});
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// ==========================================
// ส่วนผู้เข้ารับบริการ: ตัวเลือกดรอปดาวน์ (แท็บ Choice ในไฟล์ DB_Setting)
// ==========================================
const CHOICE_KEYS_ = ['genders', 'ptRights', 'operations', 'woundClass', 'admitAnesthesia', 'mtici', 'anesthetists',
  'bleedPuncture', 'complications', 'contrastAllergy', 'caseTypes', 'successResults'];
const CHOICE_LABELS_ = ['เพศ', 'สิทธิในการรักษา', 'Operation', 'Wound Class', 'รูปแบบการดมยา', 'mTiCi', 'Anesthetist',
  'Bleed / hematoma บริเวณ puncture site', 'Complication', 'แพ้สารทึบรังสี', 'รูปแบบเคส', 'ความสำเร็จ'];

function choiceSheet_(create) {
  const ss = SpreadsheetApp.openById(SETTING_FILE_ID);
  let sh = ss.getSheetByName('Choice') || ss.getSheetByName('รวมตัวเลือก') || ss.getSheetByName('ตัวเลือก');
  if (!sh && create) {
    sh = ss.insertSheet('Choice');
    sh.getRange(1, 1, 1, CHOICE_LABELS_.length).setValues([CHOICE_LABELS_]).setFontWeight('bold');
  }
  return sh;
}

function adminGetChoices(pin) {
  return adminRun_(() => {
    checkPin_('patient', pin);
    clearSettingCache_();
    const o = buildOptions_();          // ค่าที่เว็บใช้อยู่จริง (รวมค่าเริ่มต้นเมื่อคอลัมน์ว่าง)
    const sh = choiceSheet_(false);
    const data = sh ? sh.getDataRange().getValues() : [];
    const head = data[0] || [];
    return {
      lists: CHOICE_KEYS_.map((k, ci) => {
        let inSheet = false;
        for (let i = 1; i < data.length; i++) if (String(data[i][ci] === null ? '' : data[i][ci]).trim()) { inSheet = true; break; }
        return {
          key: k, col: ci,
          label: String(head[ci] || CHOICE_LABELS_[ci]).trim() || CHOICE_LABELS_[ci],
          values: (o[k] || []).map(String),
          fromSheet: inSheet,
          note: k === 'anesthetists' && !inSheet ? 'ว่างไว้ = ใช้รายชื่อแพทย์/วิสัญญีจากรายชื่อเจ้าหน้าที่' : ''
        };
      })
    };
  });
}

// บันทึกตัวเลือก 1 รายการ (ทับทั้งคอลัมน์นั้น) values = [] คือให้กลับไปใช้ค่าเริ่มต้น
function adminSaveChoice(pin, key, values) {
  return adminRun_(() => {
    checkPin_('patient', pin);
    const ci = CHOICE_KEYS_.indexOf(key);
    if (ci < 0) throw new Error('ไม่รู้จักรายการ ' + key);
    const list = [];
    (values || []).forEach(v => { const s = String(v == null ? '' : v).trim(); if (s && list.indexOf(s) < 0) list.push(s); });
    withLock_(() => {
      const sh = choiceSheet_(true);
      const last = Math.max(sh.getLastRow(), 1);
      if (last > 1) sh.getRange(2, ci + 1, last - 1, 1).clearContent();
      if (list.length) sh.getRange(2, ci + 1, list.length, 1).setNumberFormat('@').setValues(list.map(v => [v]));
    });
    clearSettingCache_();
    return {};
  });
}

// ==========================================
// รายชื่อเจ้าหน้าที่ (แท็บ บุคคลากร ใน DB_Setting) ใช้ทั้งฟอร์มรับบริการและช่องผู้บันทึกในหน้าสต๊อก
// ==========================================
function staffSheet_() {
  const ss = SpreadsheetApp.openById(SETTING_FILE_ID);
  let sh = ss.getSheetByName('บุคคลากร') || ss.getSheetByName('บุคลากร');
  if (!sh) {
    sh = ss.insertSheet('บุคคลากร');
    sh.getRange(1, 1, 1, 2).setValues([['ชื่อ', 'ตำแหน่ง']]).setFontWeight('bold');
  }
  return sh;
}

function adminGetStaff(section, pin) {
  return adminRun_(() => {
    checkPin_(section, pin);
    const sh = staffSheet_();
    const last = sh.getLastRow();
    const rows = last > 1 ? sh.getRange(2, 1, last - 1, 2).getValues() : [];
    return {
      staff: rows.filter(r => String(r[0]).trim()).map(r => ({ name: String(r[0]).trim(), role: String(r[1] || '').trim() })),
      roles: STAFF_ROLES_
    };
  });
}

function adminSaveStaff(section, pin, staff) {
  return adminRun_(() => {
    checkPin_(section, pin);
    const seen = {};
    const rows = [];
    (staff || []).forEach(s => {
      const name = String(s && s.name || '').trim();
      if (!name || seen[name]) return;
      seen[name] = 1;
      rows.push([name, String(s.role || '').trim()]);
    });
    withLock_(() => {
      const sh = staffSheet_();
      const last = sh.getLastRow();
      if (last > 1) sh.getRange(2, 1, last - 1, 2).clearContent();
      if (rows.length) sh.getRange(2, 1, rows.length, 2).setValues(rows);
    });
    clearSettingCache_();
    return { count: rows.length };
  });
}

function clearSettingCache_() {
  ['opts', 'staff', 'inv'].forEach(cacheDel_);
}

// ==========================================
// ลบเคสผู้เข้ารับบริการ
// ==========================================
// ค้นหาเคสที่จะลบ: q = HN หรือชื่อ (ต้องใส่) แสดงเฉพาะเคสตั้งแต่ 1 เดือนที่แล้ว (รวมเคสจองล่วงหน้า)
function adminFindCases(pin, q) {
  return adminRun_(() => {
    checkPin_('patient', pin);
    const text = String(q || '').trim().toLowerCase();
    if (!text) throw new Error('พิมพ์ HN หรือชื่อคนไข้ก่อน');
    clearCaseCache_();
    const since = new Date(); since.setHours(0, 0, 0, 0); since.setMonth(since.getMonth() - 1);
    const sinceMs = since.getTime();
    const list = loadCasesAll_().filter(c => {
      if (String(c.hn || '').toLowerCase().indexOf(text) < 0 && String(c.name || '').toLowerCase().indexOf(text) < 0) return false;
      const ms = dmyMs_(c.opDate || c.bookDate);
      return !isNaN(ms) && ms >= sinceMs;
    });
    list.sort((a, b) => (dmyMs_(b.opDate || b.bookDate) || 0) - (dmyMs_(a.opDate || a.bookDate) || 0));
    return {
      total: list.length,
      since: formatDateCE(since),
      cases: list.slice(0, 100).map(c => ({
        rowIndex: c.rowIndex, id: c.id, hn: c.hn, name: c.name, age: c.age,
        date: c.opDate || c.bookDate, status: c.status, operation: c.operation || c.bookedOp, dx: c.dx, caseType: c.caseType
      }))
    };
  });
}

function adminDeleteCase(pin, rowIndex, id) {
  return adminRun_(() => {
    checkPin_('patient', pin);
    return withLock_(() => {
      const sh = getPatientSheet_(false);
      if (!sh) throw new Error('ไม่พบชีต DB_Patient');
      rowIndex = Number(rowIndex);
      if (!(rowIndex >= 2 && rowIndex <= sh.getLastRow())) throw new Error('ไม่พบแถวของเคสนี้ กรุณาค้นหาใหม่');
      const r = sh.getRange(rowIndex, 1, 1, 6).getValues()[0];
      // กันลบผิดแถว (มีคนแทรก/ลบแถวไปก่อน) ต้องตรงทั้งลำดับ (คอลัมน์ A)
      if (String(r[0]) !== String(id)) throw new Error('ข้อมูลในชีตเปลี่ยนไปแล้ว กรุณาค้นหาใหม่แล้วลบอีกครั้ง');
      sh.deleteRow(rowIndex);
      clearCaseCache_();
      console.log('Admin ลบเคส id=' + id + ' HN=' + r[3] + ' ชื่อ=' + r[5]);
      return { deleted: { id: r[0], hn: r[3], name: r[5] } };
    });
  });
}

function clearCaseCache_() {
  ['cases', 'pidx'].forEach(cacheDel_);
}

// ==========================================
// ไฟล์ปีงบ + LINE
// ==========================================
function adminGetPatientSettings(pin) {
  return adminRun_(() => {
    checkPin_('patient', pin);
    const p = PropertiesService.getScriptProperties();
    const trig = ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'exportFiscalYearFiles');
    return {
      fiscal: {
        folderUrl: 'https://drive.google.com/drive/folders/' + FY_FOLDER_ID,
        nightly: trig
      },
      line: {
        hasToken: !!String(p.getProperty('LINE_TOKEN') || '').trim(),
        groupId: p.getProperty('LINE_GROUP_ID') || '',
        queueGroupId: p.getProperty('LINE_GROUP_ID_QUEUE') || ''
      },
      sheets: {
        patient: 'https://docs.google.com/spreadsheets/d/' + PATIENT_FILE_ID + '/edit',
        setting: 'https://docs.google.com/spreadsheets/d/' + SETTING_FILE_ID + '/edit'
      }
    };
  });
}

function adminSyncFiscal(pin) {
  return adminRun_(() => {
    checkPin_('patient', pin);
    const r = exportFiscalYearFilesNow();
    if (!r.success) throw new Error(r.error);
    return { summary: r.summary || '' };
  });
}

function adminInstallFiscalTrigger(pin) {
  return adminRun_(() => { checkPin_('patient', pin); installExportTrigger(); return {}; });
}

// token ว่าง = ไม่เปลี่ยน token เดิม (หน้าเว็บไม่เคยเห็น token)
function adminSaveLine(pin, cfg) {
  return adminRun_(() => {
    checkPin_('patient', pin);
    const p = PropertiesService.getScriptProperties();
    const clean = s => String(s || '').split(/[\s,]+/).map(x => x.trim()).filter(Boolean).join(',');
    const g = clean(cfg && cfg.groupId), q = clean(cfg && cfg.queueGroupId);
    if (g) p.setProperty('LINE_GROUP_ID', g); else p.deleteProperty('LINE_GROUP_ID');
    if (q) p.setProperty('LINE_GROUP_ID_QUEUE', q); else p.deleteProperty('LINE_GROUP_ID_QUEUE');
    const tok = String(cfg && cfg.token || '').trim();
    if (tok) p.setProperty('LINE_TOKEN', tok);
    return {};
  });
}

// ตรวจการเชื่อม LINE (ไม่ส่งข้อความ) คืนเป็นบรรทัดข้อความ
function adminCheckLine(pin) {
  return adminRun_(() => {
    checkPin_('patient', pin);
    const out = [];
    const p = PropertiesService.getScriptProperties();
    const token = String(p.getProperty('LINE_TOKEN') || '').trim();
    if (!token) return { lines: ['❌ ยังไม่ได้ใส่ LINE Token'] };
    const get = path => UrlFetchApp.fetch('https://api.line.me' + path, { headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true });
    const bot = get('/v2/bot/info');
    if (bot.getResponseCode() !== 200) return { lines: ['❌ Token ใช้ไม่ได้ (LINE ตอบ ' + bot.getResponseCode() + ')'] };
    out.push('✅ Token ใช้ได้ บอทชื่อ ' + JSON.parse(bot.getContentText()).displayName);
    [['LINE_GROUP_ID', 'กลุ่มหลัก'], ['LINE_GROUP_ID_QUEUE', 'กลุ่มสรุปคิว']].forEach(([k, label]) => {
      const ids = String(p.getProperty(k) || '').split(',').map(x => x.trim()).filter(Boolean);
      if (!ids.length) { out.push('— ' + label + ': ไม่ได้ตั้ง' + (k === 'LINE_GROUP_ID_QUEUE' ? ' (สรุปคิวส่งเข้ากลุ่มหลักแทน)' : '')); return; }
      ids.forEach(id => {
        const r = get('/v2/bot/group/' + encodeURIComponent(id) + '/summary');
        out.push(r.getResponseCode() === 200
          ? '✅ ' + label + ': บอทอยู่ในกลุ่ม "' + JSON.parse(r.getContentText()).groupName + '"'
          : '❌ ' + label + ' ' + id + ': บอทไม่อยู่ในกลุ่มนี้ หรือไอดีผิด');
      });
    });
    const q = get('/v2/bot/message/quota'), u = get('/v2/bot/message/quota/consumption');
    if (q.getResponseCode() === 200 && u.getResponseCode() === 200) {
      const qq = JSON.parse(q.getContentText()), uu = JSON.parse(u.getContentText());
      out.push('📊 เดือนนี้ส่งไปแล้ว ' + uu.totalUsage + (qq.type === 'limited' ? ' / ' + qq.value + ' ข้อความ' : ' ข้อความ'));
    }
    return { lines: out };
  });
}

function adminTestLine(pin) {
  return adminRun_(() => {
    checkPin_('patient', pin);
    const r = pushMessageToGroup('ทดสอบข้อความจากหน้า Admin ระบบ Intervention');
    if (!r.ok) throw new Error(r.error);
    return {};
  });
}

// ==========================================
// ส่วนรายการสินค้า: แก้/ลบรายการรับ-ใช้-คืน (ชีตสต๊อก)
// ==========================================
// ค้นหารายการ: q = ชื่อ/บริษัท/หมวด/HN/ผู้บันทึก, type = รับ/ใช้/คืน, from/to = yyyy-mm-dd
function adminFindTx(pin, q, type, from, to) {
  return adminRun_(() => {
    checkPin_('stock', pin);
    const sh = getStockSheet_();
    const last = sh.getLastRow();
    if (last < 2) return { total: 0, rows: [] };
    const lc = Math.max(sh.getLastColumn(), 14);
    const v = sh.getRange(2, 1, last - 1, lc).getValues();
    const text = String(q || '').trim().toLowerCase();
    const f = isoMs_(from), t = isoMs_(to);
    const out = [];
    for (let i = v.length - 1; i >= 0; i--) {
      const r = v[i];
      if (!r[0] && !r[5]) continue;
      const typ = String(r[2] || '').trim();
      if (type && typ !== type) continue;
      const date = formatDateCE(r[1]);
      if (!isNaN(f) || !isNaN(t)) {
        const ms = dmyMs_(date);
        if (isNaN(ms) || (!isNaN(f) && ms < f) || (!isNaN(t) && ms > t)) continue;
      }
      const row = {
        rowIndex: i + 2, id: r[0], date: date, type: typ,
        category: String(r[3] || ''), company: String(r[4] || ''), itemName: String(r[5] || ''),
        expireDate: r[6] instanceof Date ? formatDateCE(r[6]) : normalizeDateCE(String(r[6] || '')),
        recorder: String(r[7] || ''), qty: Number(r[8]) || 0, hn: String(r[HN_COL] || '')
      };
      if (text && [row.itemName, row.company, row.category, row.hn, row.recorder].join(' ').toLowerCase().indexOf(text) < 0) continue;
      out.push(row);
    }
    return { total: out.length, rows: out.slice(0, 200) };
  });
}

// แก้รายการ: วันที่, ประเภท, วันหมดอายุ, ผู้บันทึก, จำนวน, HN
function adminUpdateTx(pin, rowIndex, id, f) {
  return adminRun_(() => {
    checkPin_('stock', pin);
    f = f || {};
    const type = String(f.type || '').trim();
    if (['รับ', 'ใช้', 'คืน'].indexOf(type) < 0) throw new Error('ประเภทต้องเป็น รับ / ใช้ / คืน');
    const qty = Number(f.qty);
    if (!(qty > 0)) throw new Error('จำนวนต้องมากกว่า 0');
    const date = normalizeDateCE(f.date);
    if (!date) throw new Error('กรุณาใส่วันที่');
    const hn = type === 'ใช้' ? (String(f.hn || '').trim() || '-') : '-';
    if (type === 'ใช้' && hn !== '-' && !validateHnExists(hn).exists) throw new Error('ไม่พบเลข HN ' + hn + ' ในฐานข้อมูลเคสหัตถการ');
    return withLock_(() => {
      const sh = getStockSheet_();
      const row = txRowCheck_(sh, rowIndex, id);
      sh.getRange(row, 2, 1, 1).setValue(date);
      sh.getRange(row, 3, 1, 1).setValue(type);
      sh.getRange(row, 7, 1, 3).setValues([[normalizeDateCE(f.expireDate || ''), String(f.recorder || '').trim(), qty]]);
      sh.getRange(row, HN_COL + 1).setValue(hn);
      clearStockCache_();
      return {};
    });
  });
}

function adminDeleteTx(pin, rowIndex, id) {
  return adminRun_(() => {
    checkPin_('stock', pin);
    return withLock_(() => {
      const sh = getStockSheet_();
      const row = txRowCheck_(sh, rowIndex, id);
      const r = sh.getRange(row, 1, 1, 9).getValues()[0];
      sh.deleteRow(row);
      clearStockCache_();
      console.log('Admin ลบรายการสต๊อก id=' + id + ' ' + r[2] + ' ' + r[5] + ' x' + r[8]);
      return {};
    });
  });
}

function txRowCheck_(sh, rowIndex, id) {
  const row = Number(rowIndex);
  if (!(row >= 2 && row <= sh.getLastRow())) throw new Error('ไม่พบรายการนี้ กรุณาค้นหาใหม่');
  if (String(sh.getRange(row, 1).getValue()) !== String(id)) throw new Error('ข้อมูลในชีตเปลี่ยนไปแล้ว กรุณาค้นหาใหม่');
  return row;
}

function clearStockCache_() {
  ['inv', 'usage', 'prices'].forEach(cacheDel_);
}

// ==========================================
// ข้อมูลอุปกรณ์ (แท็บ ข้อมูลอุปกรณ์ ในไฟล์สต๊อก) — Min Qty, บาร์โค้ด, ราคา
// ค่าที่ตั้งในแท็บนี้ใช้แทนค่าที่อ่านจากแถวรับ-ใช้-คืน (ช่องว่าง = ใช้ค่าเดิมจากแถว ยกเว้น Min Qty ที่ติ๊ก "ไม่ใช้")
// ==========================================
function itemSheet_(create) {
  const ss = SpreadsheetApp.openById(STOCK_FILE_ID);
  let sh = ss.getSheetByName(ITEM_SHEET);
  if (!sh && create) {
    sh = ss.insertSheet(ITEM_SHEET);
    sh.getRange(1, 1, 1, ITEM_HEADERS_.length).setValues([ITEM_HEADERS_]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange('A:H').setNumberFormat('@');
  }
  return sh;
}

// { 'ชื่อ|บริษัท' (แบบ cleanName_) : {...} } อ่านแท็บ ข้อมูลอุปกรณ์
function loadItemMaster_() {
  const sh = itemSheet_(false);
  const map = {};
  if (!sh || sh.getLastRow() < 2) return map;
  sh.getRange(2, 1, sh.getLastRow() - 1, ITEM_HEADERS_.length).getValues().forEach((r, i) => {
    const name = String(r[2] || '').trim();
    if (!name) return;
    const minRaw = String(r[3] == null ? '' : r[3]).trim();
    map[itemPriceKey_(name, r[1])] = {
      row: i + 2, category: String(r[0] || '').trim(), company: String(r[1] || '').trim(), name: name,
      minQty: minRaw === '' ? undefined : (minRaw === '-' ? null : Number(minRaw)),   // '-' = ตั้งใจไม่ใช้ Min Qty
      barcodes: String(r[4] || '').split(/[,;\s]+/).map(x => x.trim()).filter(Boolean),
      cost: toNum_(r[5]), charge: toNum_(r[6])
    };
  });
  return map;
}

function adminGetItems(pin) {
  return adminRun_(() => {
    checkPin_('stock', pin);
    clearStockCache_();
    const inv = buildInventory_();
    const prices = loadPriceMap_();
    const master = loadItemMaster_();
    const items = inv.items.map(it => {
      const k = itemPriceKey_(it.name, it.company);
      const pr = prices[k] || [null, null];
      return {
        name: it.name, company: it.company, category: it.category, stock: it.stock,
        minQty: it.minQty, barcodes: it.barcodes || [], cost: pr[0], charge: pr[1], inMaster: !!master[k]
      };
    }).sort((a, b) => (a.category + a.company + a.name).localeCompare(b.category + b.company + b.name, 'th'));
    return { items: items, categories: inv.categories.slice().sort(), companies: inv.companies.slice().sort() };
  });
}

// เพิ่ม/แก้อุปกรณ์ orig = {name, company} ของเดิม (ว่าง = เพิ่มใหม่)
// ถ้าเปลี่ยนชื่อ/บริษัท/หมวด จะแก้ทุกแถวรับ-ใช้-คืนของอุปกรณ์นั้นให้ด้วย
function adminSaveItem(pin, orig, f) {
  return adminRun_(() => {
    checkPin_('stock', pin);
    f = f || {};
    const name = String(f.name || '').trim(), company = String(f.company || '').trim(), category = String(f.category || '').trim();
    if (!name || !company || !category) throw new Error('กรุณาใส่หมวดหมู่ บริษัท และชื่ออุปกรณ์');
    const minQty = f.noMin ? '-' : (String(f.minQty == null ? '' : f.minQty).trim());
    if (minQty !== '' && minQty !== '-' && !(Number(minQty) >= 0)) throw new Error('Min Qty ต้องเป็นตัวเลข');
    const num = v => { const s = String(v == null ? '' : v).replace(/,/g, '').trim(); if (s === '') return ''; if (isNaN(Number(s))) throw new Error('ราคาต้องเป็นตัวเลข'); return s; };
    const cost = num(f.cost), charge = num(f.charge);
    const barcodes = String(f.barcodes || '').split(/[,;\s]+/).map(x => x.trim()).filter(Boolean);
    const newKey = itemPriceKey_(name, company);
    const oldKey = orig && orig.name ? itemPriceKey_(orig.name, orig.company) : '';

    return withLock_(() => {
      const master = loadItemMaster_();
      const inv = buildInventory_();
      const exists = k => inv.items.some(it => itemPriceKey_(it.name, it.company) === k) || !!master[k];
      if (newKey !== oldKey && exists(newKey)) throw new Error('มีอุปกรณ์ชื่อนี้ของบริษัทนี้อยู่แล้ว');

      // ซ้ำบาร์โค้ดกับอุปกรณ์อื่น
      const dup = [];
      inv.items.forEach(it => {
        const k = itemPriceKey_(it.name, it.company);
        if (k === oldKey || k === newKey) return;
        const bs = master[k] && master[k].barcodes.length ? master[k].barcodes : (it.barcodes || []);
        barcodes.forEach(b => { if (bs.indexOf(b) >= 0) dup.push(b + ' (' + it.name + ')'); });
      });
      if (dup.length) throw new Error('บาร์โค้ดซ้ำกับอุปกรณ์อื่น: ' + dup.join(', '));

      let renamed = 0;
      if (oldKey) {
        const o = inv.items.find(it => itemPriceKey_(it.name, it.company) === oldKey) || master[oldKey];
        if (o && (o.name !== name || o.company !== company || o.category !== category)) {
          renamed = renameItemRows_(orig.name, orig.company, name, company, category);
        }
      }

      const sh = itemSheet_(true);
      const stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm');
      const rowVals = [[category, company, name, minQty, barcodes.join(', '), cost, charge, stamp]];
      const at = (oldKey && master[oldKey]) ? master[oldKey].row : (master[newKey] ? master[newKey].row : 0);
      if (at) sh.getRange(at, 1, 1, ITEM_HEADERS_.length).setNumberFormat('@').setValues(rowVals);
      else sh.getRange(sh.getLastRow() + 1, 1, 1, ITEM_HEADERS_.length).setNumberFormat('@').setValues(rowVals);
      clearStockCache_();
      return { renamed: renamed };
    });
  });
}

// แก้ชื่อ/บริษัท/หมวด ในทุกแถวของชีตสต๊อก คืนจำนวนแถวที่แก้
function renameItemRows_(oldName, oldCompany, name, company, category) {
  const sh = getStockSheet_();
  const last = sh.getLastRow();
  if (last < 2) return 0;
  const rng = sh.getRange(2, 4, last - 1, 3);   // D:F = หมวด, บริษัท, ชื่อ
  const v = rng.getValues();
  const key = itemPriceKey_(oldName, oldCompany);
  let n = 0;
  v.forEach(r => {
    if (itemPriceKey_(r[2], r[1]) === key) { r[0] = category; r[1] = company; r[2] = name; n++; }
  });
  if (n) rng.setValues(v);
  return n;
}

// ลบค่าตั้งของอุปกรณ์ (แถวในแท็บ ข้อมูลอุปกรณ์) — ไม่ลบประวัติรับ-ใช้-คืน
function adminResetItem(pin, name, company) {
  return adminRun_(() => {
    checkPin_('stock', pin);
    return withLock_(() => {
      const m = loadItemMaster_()[itemPriceKey_(name, company)];
      if (m) itemSheet_(false).deleteRow(m.row);
      clearStockCache_();
      return {};
    });
  });
}

function adminGetStockSettings(pin) {
  return adminRun_(() => {
    checkPin_('stock', pin);
    return { sheets: { stock: 'https://docs.google.com/spreadsheets/d/' + STOCK_FILE_ID + '/edit' } };
  });
}

// ล้างแคช (ใช้เมื่อแก้ชีตด้วยมือแล้วเว็บยังไม่อัปเดต)
function adminClearCache(section, pin) {
  return adminRun_(() => { checkPin_(section, pin); clearAllCache(); return {}; });
}

// ==========================================
// ตัวช่วยวันที่
// ==========================================
function isoMs_(iso) {
  const p = String(iso || '').split('-');
  return p.length === 3 ? new Date(+p[0], +p[1] - 1, +p[2]).getTime() : NaN;
}
function dmyMs_(dmy) {
  const p = String(normalizeDateCE(dmy) || '').split('/');
  return p.length === 3 ? new Date(+p[2], +p[1] - 1, +p[0]).getTime() : NaN;
}
