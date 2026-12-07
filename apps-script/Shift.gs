/****************************************************************
 * ตารางเวร + แลกเวร  (อยู่ในโปรเจกต์ "เว็บงานรังสีวิทยา")
 * เปิดหน้า:  <ลิงก์ /exec>?page=shift   หรือ GitHub: web/shift.html
 * หน้าเว็บ = ShiftPage.html
 *
 * ไฟล์ที่ระบบสร้างให้เอง (ในโฟลเดอร์ "ระบบงานรังสีวิทยา"):
 *   📗 ตารางเวร  — 1 แท็บต่อ 1 เดือน เช่น "เวร ธ.ค. 2569"
 *        แถว 1 = หัวเรื่อง, แถว 2 = ชื่อ | 1 | 2 | … | 31
 *        แถว 3 ลงไป = ชื่อเจ้าหน้าที่ 1 คนต่อแถว, ช่องวันที่ใส่เวร เช่น  ช  บ  ด  ชบ  (ว่าง = หยุด)
 *        พิมพ์เวรลงชีตตรงๆ ได้เลย (แท็บเดือนใหม่ระบบคัดลอกรายชื่อจากเดือนก่อนให้)
 *   แท็บ "ประวัติแลกเวร" — ใครแลกกับใคร เมื่อไร (ทุกการเปลี่ยนแปลงจากหน้าเว็บ)
 * วันลาดึงจากระบบใบลา (ใบที่ไม่ถูกยกเลิก) · "ผู้ปฏิบัติหน้าที่แทน" ในใบลา = คนที่ต้องไปแทน
 * ID ไฟล์อยู่ใน Script Properties: SHIFT_SS_ID
 ****************************************************************/

const SH_TZ = 'Asia/Bangkok';
const SH_TITLE = 'ตารางเวร';
const SH_LOG = 'ประวัติแลกเวร';
const SH_TH_M = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const SH_FIRST_ROW = 3;

function shSS_() {
  const P = PropertiesService.getScriptProperties();
  let id = P.getProperty('SHIFT_SS_ID');
  if (id) { try { return SpreadsheetApp.openById(id); } catch (e) {} }
  return shLock_(() => {
    id = P.getProperty('SHIFT_SS_ID');
    if (id) { try { return SpreadsheetApp.openById(id); } catch (e) {} }
    const ss = SpreadsheetApp.create(SH_TITLE);
    ss.setSpreadsheetTimeZone(SH_TZ);
    try { DriveApp.getFileById(ss.getId()).moveTo(DriveApp.getFolderById(P.getProperty('FOLDER_ID'))); } catch (e) {}
    P.setProperty('SHIFT_SS_ID', ss.getId());
    return ss;
  });
}

// ล็อกกันคนกดพร้อมกัน (ซ้อนกันได้ ถ้าถือล็อกอยู่แล้วไม่ต้องรอซ้ำ)
function shLock_(fn) {
  const lock = LockService.getScriptLock(), had = lock.hasLock();
  if (!had) lock.waitLock(15000);
  try { return fn(); } finally { if (!had) lock.releaseLock(); }
}

// 'YYYY-MM' → ปี/เดือน/จำนวนวัน/ชื่อแท็บ
function shYm_(ym) {
  const m = String(ym || '').match(/^(\d{4})-(\d{2})$/);
  const now = new Date();
  const y = m ? +m[1] : +Utilities.formatDate(now, SH_TZ, 'yyyy');
  const mo = m ? +m[2] : +Utilities.formatDate(now, SH_TZ, 'M');
  if (mo < 1 || mo > 12) throw new Error('เดือนไม่ถูกต้อง');
  return { y, mo, ym: y + '-' + ('0' + mo).slice(-2), days: new Date(y, mo, 0).getDate(), tab: 'เวร ' + SH_TH_M[mo - 1] + ' ' + (y + 543) };
}

// เปิดแท็บของเดือน (ไม่มี = สร้าง โดยคัดลอกรายชื่อจากเดือนก่อน หรือจากรายชื่อบุคลากร)
function shSheet_(M, create) {
  const ss = shSS_();
  let sh = ss.getSheetByName(M.tab);
  if (sh || !create) return sh;
  return shLock_(() => shCreateTab_(ss, M));
}

function shCreateTab_(ss, M) {
  let sh = ss.getSheetByName(M.tab);
  if (sh) return sh;
  const prev = shYm_(M.mo === 1 ? (M.y - 1) + '-12' : M.y + '-' + ('0' + (M.mo - 1)).slice(-2));
  const psh = ss.getSheetByName(prev.tab);
  let names = psh ? shRead_(psh, prev).names : [];
  if (!names.length) names = peopleFull_().map(p => p.name).filter(Boolean);
  sh = ss.insertSheet(M.tab, 0);
  sh.getRange('A:AF').setNumberFormat('@');
  sh.getRange(1, 1).setValue('ตารางเวร กลุ่มงานรังสีวิทยา — ' + SH_TH_M[M.mo - 1] + ' ' + (M.y + 543) + '   (ช = เช้า, บ = บ่าย, ด = ดึก, ว่าง = หยุด)').setFontWeight('bold');
  const head = ['ชื่อ'];
  for (let d = 1; d <= M.days; d++) head.push(String(d));
  sh.getRange(2, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#efe7ff').setHorizontalAlignment('center');
  if (names.length) sh.getRange(SH_FIRST_ROW, 1, names.length, 1).setValues(names.map(n => [n]));
  sh.setFrozenRows(2); sh.setFrozenColumns(1);
  sh.setColumnWidth(1, 160);
  for (let d = 1; d <= M.days; d++) {
    sh.setColumnWidth(d + 1, 34);
    const wd = new Date(M.y, M.mo - 1, d).getDay();
    if (wd === 0 || wd === 6) sh.getRange(2, d + 1, Math.max(names.length, 1) + 1, 1).setBackground('#fff1e6');
  }
  sh.getRange(SH_FIRST_ROW, 2, Math.max(names.length, 1), M.days).setHorizontalAlignment('center');
  return sh;
}

function shRead_(sh, M) {
  const n = sh.getLastRow() - SH_FIRST_ROW + 1;
  if (n < 1) return { names: [], grid: {}, rows: {} };
  const v = sh.getRange(SH_FIRST_ROW, 1, n, M.days + 1).getDisplayValues();
  const names = [], grid = {}, rows = {};
  v.forEach((r, i) => {
    const nm = cleanStr_(r[0]);
    if (!nm || grid[nm]) return;
    names.push(nm);
    grid[nm] = r.slice(1).map(x => shJoin_(shTok_(x)));
    rows[nm] = SH_FIRST_ROW + i;
  });
  return { names, grid, rows };
}

// "ชบ" → ['ช','บ'] · "ช, อบรม" → ['ช','อบรม']
function shTok_(s) {
  const out = [];
  String(s || '').split(/[\s,\/+]+/).forEach(t => {
    t = t.trim();
    if (!t) return;
    if (/^[ชบด]+$/.test(t)) t.split('').forEach(c => out.push(c)); else out.push(t);
  });
  return out;
}
function shJoin_(a) {
  const order = { 'ด': 0, 'ช': 1, 'บ': 2 };
  a = a.slice().sort((x, y) => (order[x] == null ? 9 : order[x]) - (order[y] == null ? 9 : order[y]));
  return a.every(t => /^[ชบด]$/.test(t)) ? a.join('') : a.join(',');
}

function shLeaves_(M) {
  const first = M.ym + '-01', last = M.ym + '-' + ('0' + M.days).slice(-2);
  let leaves = [];
  try { leaves = JSON.parse(getData()).leaves || []; } catch (e) {}
  return leaves.filter(l => !l.cancelled && l.type !== 'cancel' && l.s && l.e && l.s <= last && l.e >= first)
    .map(l => ({ name: l.name, type: l.type, ex: l.type === 'abroad' ? l.ex : '', s: l.s, e: l.e, sb: l.sb || '' }));
}

function shLog_(M) {
  const sh = shSS_().getSheetByName(SH_LOG);
  if (!sh || sh.getLastRow() < 2) return [];
  const from = Math.max(2, sh.getLastRow() - 199);
  return sh.getRange(from, 1, sh.getLastRow() - from + 1, 4).getDisplayValues()
    .filter(r => r[1] === M.ym).map(r => ({ at: r[0], by: r[2], text: r[3] })).reverse().slice(0, 40);
}

/* ================= API (เรียกจากหน้าเว็บ) ================= */

// ดูตารางเวรได้ทุกคน ไม่ต้องเข้าสู่ระบบ
function shiftGetMonth(ym) {
  const M = shYm_(ym);
  const sh = shSheet_(M, true);
  const d = shRead_(sh, M);
  return JSON.stringify({ ym: M.ym, days: M.days, names: d.names, grid: d.grid, leaves: shLeaves_(M), log: shLog_(M), hol: shHol_() });
}

function shHol_() {
  try { return String((JSON.parse(getData()).cfg || {}).hol || ''); } catch (e) { return ''; }
}

// แลกเวร (ต้องเข้าสู่ระบบด้วย ID/รหัสเดียวกับระบบใบลา) — มีผลทันที ไม่ต้องรออนุมัติ
// r = { ym, a:{name, day, take:'ช'}, b:{name, day, take:'บ' หรือ ''} }
//   คน a ยกเวร a.take ของวัน a.day ให้คน b  และรับเวร b.take ของวัน b.day จากคน b มาแทน
//   b.take ว่าง = ยกเวรให้อย่างเดียว (ไม่ต้องแลกคืน)
function shiftSwap(auth, r) {
  const u = auth_(auth);
  const M = shYm_(r && r.ym);
  const A = r.a || {}, B = r.b || {};
  if (!u.admin && A.name !== u.name && B.name !== u.name) throw new Error('แลกได้เฉพาะเวรที่เกี่ยวกับตัวเอง');
  if (!A.name || !B.name || A.name === B.name) throw new Error('เลือกเวร 2 คนให้ครบ');
  return shLock_(() => {
    const sh = shSheet_(M, true), d = shRead_(sh, M);
    if (!d.grid[A.name] || !d.grid[B.name]) throw new Error('ไม่พบชื่อในตารางเวรเดือนนี้');
    const ok = (x) => x.day >= 1 && x.day <= M.days;
    if (!ok(A) || (B.take && !ok(B))) throw new Error('วันที่ไม่ถูกต้อง');
    const cell = (nm, day) => shTok_(d.grid[nm][day - 1]);
    const aDay = cell(A.name, A.day), bDayA = cell(B.name, A.day);
    if (aDay.indexOf(A.take) < 0) throw new Error('ตารางเปลี่ยนไปแล้ว — ' + A.name + ' ไม่มีเวร "' + A.take + '" วันที่ ' + A.day + ' (กดรีเฟรช)');
    if (B.take) {
      const bDay = cell(B.name, B.day);
      if (bDay.indexOf(B.take) < 0) throw new Error('ตารางเปลี่ยนไปแล้ว — ' + B.name + ' ไม่มีเวร "' + B.take + '" วันที่ ' + B.day + ' (กดรีเฟรช)');
    }
    // คำนวณช่องใหม่
    const next = {};
    const get = (nm, day) => next[nm + '|' + day] || cell(nm, day);
    const put = (nm, day, arr) => { next[nm + '|' + day] = arr; };
    const take = (nm, day, code) => { const a = get(nm, day).slice(); a.splice(a.indexOf(code), 1); put(nm, day, a); };
    const give = (nm, day, code) => {
      const a = get(nm, day).slice();
      if (a.indexOf(code) >= 0) throw new Error(nm + ' มีเวร "' + code + '" วันที่ ' + day + ' อยู่แล้ว (ชนเวร)');
      a.push(code); put(nm, day, a);
    };
    take(A.name, A.day, A.take);
    if (B.take) take(B.name, B.day, B.take);
    give(B.name, A.day, A.take);
    if (B.take) give(A.name, B.day, B.take);
    // เขียนลงชีตเฉพาะช่องที่เปลี่ยน
    Object.keys(next).forEach(k => {
      const p = k.split('|');
      sh.getRange(d.rows[p[0]], +p[1] + 1).setNumberFormat('@').setValue(shJoin_(next[k]));
    });
    const lab = { 'ช': 'เช้า', 'บ': 'บ่าย', 'ด': 'ดึก' };
    const t = (c) => 'เวร' + (lab[c] || c);
    const text = B.take
      ? A.name + ' ' + t(A.take) + ' ' + A.day + ' ⇄ ' + B.name + ' ' + t(B.take) + ' ' + B.day
      : A.name + ' ยก' + t(A.take) + ' ' + A.day + ' ให้ ' + B.name;
    const log = shSS_().getSheetByName(SH_LOG) || (function () {
      const s = shSS_().insertSheet(SH_LOG);
      s.getRange('A:D').setNumberFormat('@');
      s.getRange(1, 1, 1, 4).setValues([['เวลา', 'เดือน', 'ผู้ทำรายการ', 'รายละเอียด']]).setFontWeight('bold');
      s.setFrozenRows(1);
      return s;
    })();
    log.appendRow([Utilities.formatDate(new Date(), SH_TZ, 'yyyy-MM-dd HH:mm'), M.ym, u.name, text]);
    return shiftGetMonth(M.ym);
  });
}

// แก้ช่องเวรโดยตรง (เฉพาะผู้ดูแลระบบ) — ใช้จัดตารางจากหน้าเว็บแทนการพิมพ์ในชีต
function shiftSetCell(auth, r) {
  const u = auth_(auth);
  if (!u.admin) throw new Error('เฉพาะผู้ดูแลระบบ');
  const M = shYm_(r && r.ym);
  return shLock_(() => {
    const sh = shSheet_(M, true), d = shRead_(sh, M);
    if (!d.rows[r.name]) throw new Error('ไม่พบชื่อในตารางเวรเดือนนี้');
    if (!(r.day >= 1 && r.day <= M.days)) throw new Error('วันที่ไม่ถูกต้อง');
    const val = shJoin_(shTok_(r.val));
    sh.getRange(d.rows[r.name], r.day + 1).setNumberFormat('@').setValue(val);
    return shiftGetMonth(M.ym);
  });
}

// ลิงก์ชีตตารางเวร (ให้ผู้ดูแลเปิดไปพิมพ์ตารางในชีต)
function shiftSheetUrl(auth) {
  const u = auth_(auth);
  if (!u.admin) throw new Error('เฉพาะผู้ดูแลระบบ');
  return shSS_().getUrl();
}
