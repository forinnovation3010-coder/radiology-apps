/****************************************************************
 * ตารางการทำงานรังสีเทคนิค + แลกเวร  (อยู่ในโปรเจกต์ "เว็บงานรังสีวิทยา")
 * เปิดหน้า:  <ลิงก์ /exec>?page=shift   หรือ GitHub: web/shift.html
 * หน้าเว็บ = ShiftPage.html
 *
 * ไฟล์ที่ระบบสร้างให้เอง (ในโฟลเดอร์ "ระบบงานรังสีวิทยา"):
 *   📗 ตารางเวร — 1 แท็บต่อ 1 เดือน เช่น "เวร ธ.ค. 2569" (หน้าตาเหมือนตารางกระดาษ)
 *        แถว 1 = หัวเรื่อง
 *        แถว 2 = วันที่ | Flu | X-Ray 3 | แทน 1 | …   ← ชื่อจุดงาน แก้/เพิ่ม/ลบคอลัมน์ได้เอง
 *        แถว 3 ลงไป = วันที่ 1–31 ช่องละ 1 ชื่อ (วันหยุดเว้นว่างทั้งแถว, "/" = ไม่มีคน)
 *        แท็บเดือนใหม่: ระบบคัดลอกหัวคอลัมน์จากเดือนก่อนให้ แล้วพิมพ์ชื่อลงชีตได้เลย
 *   📗 แท็บ "เวรนอกเวลา ธ.ค. 2569" — วันที่ | เทค | ผู้ช่วย (คนอยู่เวรบ่าย-ดึกของแต่ละวัน)
 *        เทคที่อยู่เวรวันไหน ห้ามอยู่ IR / ตะพง / เนินพระ / เกาะหวาย / ห้อง 2 วันนั้น (เว็บเตือนให้)
 *        ช่วงเช้า 08:30–10:00 คนที่ลงเวรดึก → เว็บแสดงคนที่แทนได้ (ช่อง "แทน")
 *        ช่วงเย็น 15:00–16:30 คนที่จะขึ้นเวรบ่าย → เว็บแสดงคนที่แทนได้ (Flu / ชนกนาถ / ช่อง "แทน")
 *   📗 แท็บ "จับคู่ชื่อ" — ชื่อในตาราง | ชื่อ-สกุลในระบบใบลา  (ใช้เชื่อมตาราง ↔ ใบลา ↔ การเข้าสู่ระบบ)
 *        ชื่อใหม่ที่เจอในตาราง ระบบเติมลงคอลัมน์ A ให้เอง ช่อง B เลือกจากรายชื่อบุคลากร
 *   แท็บ "ประวัติแลกเวร" — ใครแลกกับใคร เมื่อไร
 *   แลกเวรได้เฉพาะวันเดียวกัน (สลับจุดงาน) เพราะทุกคนต้องมีชื่อทุกวัน
 * วันลาดึงจากระบบใบลา (ใบที่ไม่ถูกยกเลิก) · "ผู้ปฏิบัติหน้าที่แทน" ในใบลา = คนที่ต้องไปแทน
 * ID ไฟล์อยู่ใน Script Properties: SHIFT_SS_ID
 ****************************************************************/

const SH_TZ = 'Asia/Bangkok';
const SH_TITLE = 'ตารางเวร';
const SH_LOG = 'ประวัติแลกเวร';
const SH_TH_M = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
const SH_TH_MS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const SH_HEAD_ROW = 2, SH_FIRST_ROW = 3;
// หัวคอลัมน์เริ่มต้น (ใช้เฉพาะตอนยังไม่มีเดือนก่อนหน้า) — แก้ในชีตแถว 2 ได้ตลอด
const SH_DEFAULT_POSTS = ['Flu', 'X-Ray 3', 'แทน 1', 'P.264 เช้า / CT Pano บ่าย', 'เกาะหวาย 1', 'ER เช้า / ทะเบียน บ่าย',
  'X-Ray 2', 'แทน 2', 'QA', 'CT Pano เช้า / P.264 บ่าย', 'เกาะหวาย 2', 'แทน 3 (แทน IVR)', 'ทะเบียน เช้า / ER บ่าย',
  'X-Ray 6', 'ตะพง', 'เนินพระ', 'IVR', 'IVR', 'ชนกนาถ', 'เอกสาร'];
const SH_MAP = 'จับคู่ชื่อ';

// ล็อกกันคนกดพร้อมกัน (ถ้าถือล็อกอยู่แล้วไม่ต้องรอซ้ำ)
function shLock_(fn) {
  const lock = LockService.getScriptLock(), had = lock.hasLock();
  if (!had) lock.waitLock(15000);
  try { return fn(); } finally { if (!had) lock.releaseLock(); }
}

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

// 'YYYY-MM' → ปี/เดือน/จำนวนวัน/ชื่อแท็บ
function shYm_(ym) {
  const m = String(ym || '').match(/^(\d{4})-(\d{2})$/);
  const now = new Date();
  const y = m ? +m[1] : +Utilities.formatDate(now, SH_TZ, 'yyyy');
  const mo = m ? +m[2] : +Utilities.formatDate(now, SH_TZ, 'M');
  if (mo < 1 || mo > 12) throw new Error('เดือนไม่ถูกต้อง');
  return { y, mo, ym: y + '-' + ('0' + mo).slice(-2), days: new Date(y, mo, 0).getDate(), tab: 'เวร ' + SH_TH_MS[mo - 1] + ' ' + (y + 543) };
}
function shPrevYm_(M) { return shYm_(M.mo === 1 ? (M.y - 1) + '-12' : M.y + '-' + ('0' + (M.mo - 1)).slice(-2)); }

function shSheet_(M, create) {
  const ss = shSS_();
  const sh = ss.getSheetByName(M.tab);
  if (sh || !create) return sh;
  return shLock_(() => shCreateTab_(ss, M));
}

// สร้างแท็บเดือนใหม่: หัวคอลัมน์จากเดือนก่อน · วันเสาร์-อาทิตย์แรเงาเทา
function shCreateTab_(ss, M) {
  let sh = ss.getSheetByName(M.tab);
  if (sh) return sh;
  const P = shPrevYm_(M), psh = ss.getSheetByName(P.tab);
  let posts = psh ? shRead_(psh, P).posts : [];
  if (!posts.length) posts = SH_DEFAULT_POSTS;
  sh = ss.insertSheet(M.tab, 0);
  const W = posts.length + 1;
  sh.getRange(1, 1, M.days + SH_FIRST_ROW, W).setNumberFormat('@');
  sh.getRange(1, 1).setValue('ตารางการทำงานรังสีเทคนิค กลุ่มงานรังสี ประจำเดือน' + SH_TH_M[M.mo - 1] + ' ' + (M.y + 543)).setFontWeight('bold');
  sh.getRange(SH_HEAD_ROW, 1, 1, W).setValues([['วันที่'].concat(posts)]).setFontWeight('bold').setBackground('#efe7ff')
    .setHorizontalAlignment('center').setVerticalAlignment('middle').setWrap(true);
  const days = [];
  for (let d = 1; d <= M.days; d++) days.push([String(d)]);
  sh.getRange(SH_FIRST_ROW, 1, M.days, 1).setValues(days).setHorizontalAlignment('center');
  sh.getRange(SH_FIRST_ROW, 2, M.days, posts.length).setHorizontalAlignment('center');
  for (let d = 1; d <= M.days; d++) {
    const wd = new Date(M.y, M.mo - 1, d).getDay();
    if (wd === 0 || wd === 6) sh.getRange(SH_FIRST_ROW + d - 1, 1, 1, W).setBackground('#d9d9d9');
  }
  sh.setFrozenRows(SH_HEAD_ROW); sh.setFrozenColumns(1);
  sh.setColumnWidth(1, 50);
  for (let c = 2; c <= W; c++) sh.setColumnWidth(c, 90);
  return sh;
}

// อ่านแท็บเดือน → posts (หัวคอลัมน์) + grid[วัน-1][คอลัมน์] = ชื่อ
function shRead_(sh, M) {
  const W = Math.max(sh.getLastColumn(), 2);
  const head = sh.getRange(SH_HEAD_ROW, 2, 1, W - 1).getDisplayValues()[0];
  let n = head.length;
  while (n > 0 && !cleanStr_(head[n - 1])) n--;
  const posts = head.slice(0, n).map(cleanStr_);
  const grid = [];
  for (let d = 0; d < M.days; d++) grid.push(posts.map(() => ''));
  if (!n) return { posts, grid, rowOf: {} };
  const v = sh.getRange(SH_FIRST_ROW, 1, Math.max(sh.getLastRow() - SH_FIRST_ROW + 1, 1), n + 1).getDisplayValues();
  const rowOf = {};
  v.forEach((r, i) => {
    const d = parseInt(r[0], 10);
    if (!(d >= 1 && d <= M.days) || rowOf[d]) return;
    rowOf[d] = SH_FIRST_ROW + i;
    grid[d - 1] = r.slice(1).map(cleanStr_);
  });
  return { posts, grid, rowOf };
}

// ---------- จับคู่ชื่อ ----------
// ชื่อในตาราง (ชื่อต้น/ชื่อย่อ) → ชื่อ-สกุลในระบบใบลา ตามแท็บ "จับคู่ชื่อ"
// ไม่มีในแท็บ: ใช้ชื่อต้นที่ตรงกันพอดี (ถ้าบุคลากรมีชื่อต้นนั้นคนเดียว)
function shName_(s) {
  return String(s || '').replace(/^(นาย|นางสาว|นาง|น\.ส\.)\s*/, '').trim().split(/\s+/)[0] || '';
}
const shFull_ = s => String(s || '').replace(/^(นาย|นางสาว|นาง|น\.ส\.)\s*/, '').replace(/\s+/g, '');
function shMapSheet_() {
  const ss = shSS_();
  let sh = ss.getSheetByName(SH_MAP);
  if (sh) return sh;
  return shLock_(() => {
    sh = ss.getSheetByName(SH_MAP);
    if (sh) return sh;
    sh = ss.insertSheet(SH_MAP);
    sh.getRange('A:B').setNumberFormat('@');
    sh.getRange(1, 1, 1, 2).setValues([['ชื่อในตาราง', 'ชื่อ-สกุลในระบบใบลา']]).setFontWeight('bold').setBackground('#efe7ff');
    sh.setFrozenRows(1); sh.setColumnWidth(1, 160); sh.setColumnWidth(2, 260);
    return sh;
  });
}
function shReadMap_() {
  const sh = shMapSheet_(), n = sh.getLastRow() - 1, map = {};
  if (n > 0) sh.getRange(2, 1, n, 2).getDisplayValues().forEach(r => { const a = cleanStr_(r[0]); if (a) map[a] = cleanStr_(r[1]); });
  return map;
}
// เติมชื่อที่ยังไม่มีในแท็บจับคู่ (คอลัมน์ B เป็นรายการให้เลือกจากบุคลากร)
function shMapAdd_(names, map) {
  const add = names.filter(n => n && n !== '/' && !(n in map));
  if (!add.length) return;
  shLock_(() => {
    const sh = shMapSheet_(), row = Math.max(sh.getLastRow() + 1, 2);
    sh.getRange(row, 1, add.length, 1).setValues(add.map(n => [n]));
    const ppl = peopleFull_().map(p => p.name).filter(Boolean).slice(0, 450);
    if (ppl.length) sh.getRange(2, 2, row + add.length, 1).setDataValidation(
      SpreadsheetApp.newDataValidation().requireValueInList(ppl, true).setAllowInvalid(true).build());
    add.forEach(n => { map[n] = ''; });
  });
}
function shCanon_(s, map, ppl) {
  s = cleanStr_(s);
  if (!s || s === '/') return '';
  if (map[s]) return shFull_(map[s]);
  if (/\s/.test(s.replace(/^(นาย|นางสาว|นาง|น\.ส\.)\s*/, ''))) return shFull_(s);   // ชื่อ-สกุลเต็ม
  const f = shName_(s), hit = ppl.filter(p => shName_(p) === f);
  return hit.length === 1 ? shFull_(hit[0]) : f;
}
function shSame_(a, b, map, ppl) { const x = shCanon_(a, map, ppl); return !!x && x === shCanon_(b, map, ppl); }

// ---------- เวรนอกเวลา (วันที่ | เทค | ผู้ช่วย) ----------
const shDutyTab_ = M => 'เวรนอกเวลา ' + SH_TH_MS[M.mo - 1] + ' ' + (M.y + 543);
function shDutySheet_(M, create) {
  const ss = shSS_();
  let sh = ss.getSheetByName(shDutyTab_(M));
  if (sh || !create) return sh;
  return shLock_(() => {
    sh = ss.getSheetByName(shDutyTab_(M));
    if (sh) return sh;
    sh = ss.insertSheet(shDutyTab_(M), 1);
    sh.getRange(1, 1, M.days + 2, 3).setNumberFormat('@');
    sh.getRange(1, 1).setValue('เวรนอกเวลา ' + SH_TH_M[M.mo - 1] + ' ' + (M.y + 543)).setFontWeight('bold');
    sh.getRange(2, 1, 1, 3).setValues([['วันที่', 'เทค', 'ผู้ช่วย']]).setFontWeight('bold').setBackground('#efe7ff').setHorizontalAlignment('center');
    const days = [];
    for (let d = 1; d <= M.days; d++) days.push([String(d)]);
    sh.getRange(3, 1, M.days, 1).setValues(days).setHorizontalAlignment('center');
    sh.setFrozenRows(2); sh.setColumnWidth(2, 140); sh.setColumnWidth(3, 140);
    return sh;
  });
}
// คืน [{tech, asst}] ตามวันที่ (หาคอลัมน์จากหัวตาราง "เทค" / "ผู้ช่วย")
function shReadDuty_(M, create) {
  const out = [];
  for (let d = 0; d < M.days; d++) out.push({ tech: '', asst: '' });
  const sh = shDutySheet_(M, create);
  if (!sh || sh.getLastRow() < 3) return out;
  const W = Math.max(sh.getLastColumn(), 3), head = sh.getRange(2, 1, 1, W).getDisplayValues()[0];
  let ct = head.findIndex(h => /เทค/.test(h)), ca = head.findIndex(h => /ผู้ช่วย/.test(h));
  if (ct < 0) ct = 1; if (ca < 0) ca = 2;
  sh.getRange(3, 1, sh.getLastRow() - 2, W).getDisplayValues().forEach(r => {
    const d = parseInt(r[0], 10);
    if (d >= 1 && d <= M.days) out[d - 1] = { tech: cleanStr_(r[ct]), asst: cleanStr_(r[ca]) };
  });
  return out;
}

function shLeaves_(M) {
  const first = M.ym + '-01', last = M.ym + '-' + ('0' + M.days).slice(-2);
  let leaves = [];
  try { leaves = JSON.parse(getData()).leaves || []; } catch (e) {}
  return leaves.filter(l => !l.cancelled && l.type !== 'cancel' && l.s && l.e && l.s <= last && l.e >= first)
    .map(l => ({ name: l.name, type: l.type, s: l.s, e: l.e, sb: l.sb || '' }));
}

function shLog_(M) {
  const sh = shSS_().getSheetByName(SH_LOG);
  if (!sh || sh.getLastRow() < 2) return [];
  const from = Math.max(2, sh.getLastRow() - 299);
  return sh.getRange(from, 1, sh.getLastRow() - from + 1, 4).getDisplayValues()
    .filter(r => r[1] === M.ym).map(r => ({ at: r[0], by: r[2], text: r[3] })).reverse().slice(0, 60);
}

function shLogWrite_(M, by, text) {
  const ss = shSS_();
  let log = ss.getSheetByName(SH_LOG);
  if (!log) {
    log = ss.insertSheet(SH_LOG);
    log.getRange('A:D').setNumberFormat('@');
    log.getRange(1, 1, 1, 4).setValues([['เวลา', 'เดือน', 'ผู้ทำรายการ', 'รายละเอียด']]).setFontWeight('bold');
    log.setFrozenRows(1);
  }
  log.appendRow([Utilities.formatDate(new Date(), SH_TZ, 'yyyy-MM-dd HH:mm'), M.ym, by, text]);
}

function shHol_() {
  try { return String((JSON.parse(getData()).cfg || {}).hol || ''); } catch (e) { return ''; }
}

/* ================= API (เรียกจากหน้าเว็บ) ================= */

// ดูตารางได้ทุกคน ไม่ต้องเข้าสู่ระบบ
function shiftGetMonth(ym) {
  const M = shYm_(ym);
  const d = shRead_(shSheet_(M, true), M);
  const duty = shReadDuty_(M, true);
  const P = shPrevYm_(M), pd = shSS_().getSheetByName(shDutyTab_(P)) ? shReadDuty_(P, false) : [];
  const map = shReadMap_();
  const names = {};
  d.grid.forEach(r => r.forEach(n => { names[n] = 1; }));
  duty.forEach(x => { names[x.tech] = 1; });
  shMapAdd_(Object.keys(names), map);
  const people = peopleFull_().map(p => p.name).filter(Boolean);
  return JSON.stringify({ ym: M.ym, days: M.days, posts: d.posts, grid: d.grid, duty: duty,
    prevDuty: pd.length ? pd[pd.length - 1] : null, map: map, people: people,
    leaves: shLeaves_(M), log: shLog_(M), hol: shHol_() });
}

// แลกเวร — สลับจุดงานของ 2 คนในวันเดียวกัน · มีผลทันที ไม่ต้องรออนุมัติ
// (ต้องเข้าสู่ระบบด้วย ID/รหัสเดียวกับระบบใบลา)   r = { ym, a:{day, col, name}, b:{day, col, name} }
function shiftSwap(auth, r) {
  const u = auth_(auth);
  const M = shYm_(r && r.ym);
  return shLock_(() => {
    const sh = shSheet_(M, true), d = shRead_(sh, M);
    const A = r.a || {}, B = r.b || {};
    const okCell = x => x && x.day >= 1 && x.day <= M.days && x.col >= 0 && x.col < d.posts.length;
    if (!okCell(A) || !okCell(B)) throw new Error('เลือกช่องไม่ถูกต้อง');
    if (A.day !== B.day) throw new Error('แลกได้เฉพาะวันเดียวกัน');
    if (A.col === B.col) throw new Error('เลือก 2 ช่องที่ต่างกัน');
    const cur = x => d.grid[x.day - 1][x.col];
    [A, B].forEach(x => {
      if (cur(x) !== x.name) throw new Error('ตารางเปลี่ยนไปแล้ว (วันที่ ' + x.day + ' ' + d.posts[x.col] + ' ตอนนี้เป็น "' + (cur(x) || 'ว่าง') + '") กดรีเฟรชแล้วลองใหม่');
      if (!x.name || x.name === '/') throw new Error('ช่องที่เลือกไม่มีชื่อคน');
    });
    const map = shReadMap_(), ppl = peopleFull_().map(p => p.name);
    if (shSame_(A.name, B.name, map, ppl)) throw new Error('เป็นคนเดียวกัน');
    if (!u.admin && !shSame_(A.name, u.name, map, ppl) && !shSame_(B.name, u.name, map, ppl)) throw new Error('แลกได้เฉพาะเวรที่เกี่ยวกับตัวเอง');
    if (!d.rowOf[A.day]) throw new Error('ไม่พบแถววันที่ในชีต');
    sh.getRange(d.rowOf[A.day], A.col + 2).setNumberFormat('@').setValue(B.name);
    sh.getRange(d.rowOf[B.day], B.col + 2).setNumberFormat('@').setValue(A.name);
    shLogWrite_(M, u.name, 'วันที่ ' + A.day + ': ' + A.name + ' (' + d.posts[A.col] + ') ⇄ ' + B.name + ' (' + d.posts[B.col] + ')');
    return shiftGetMonth(M.ym);
  });
}

// แก้ช่องโดยตรง (เฉพาะผู้ดูแลระบบ)
function shiftSetCell(auth, r) {
  const u = auth_(auth);
  if (!u.admin) throw new Error('เฉพาะผู้ดูแลระบบ');
  const M = shYm_(r && r.ym);
  return shLock_(() => {
    const sh = shSheet_(M, true), d = shRead_(sh, M);
    if (!d.rowOf[r.day] || !(r.col >= 0 && r.col < d.posts.length)) throw new Error('เลือกช่องไม่ถูกต้อง');
    const old = d.grid[r.day - 1][r.col], val = cleanStr_(r.val);
    sh.getRange(d.rowOf[r.day], r.col + 2).setNumberFormat('@').setValue(val);
    shLogWrite_(M, u.name, 'แก้ ' + d.posts[r.col] + ' วันที่ ' + r.day + ': ' + (old || 'ว่าง') + ' → ' + (val || 'ว่าง'));
    return shiftGetMonth(M.ym);
  });
}

// ลิงก์ชีตตารางเวร (ให้ผู้ดูแลเปิดไปพิมพ์ตาราง)
function shiftSheetUrl(auth) {
  const u = auth_(auth);
  if (!u.admin) throw new Error('เฉพาะผู้ดูแลระบบ');
  return shSS_().getUrl();
}
