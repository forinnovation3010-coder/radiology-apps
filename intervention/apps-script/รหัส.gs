/**
 * Code.gs - ระบบ Intervention (Patient + Stock) เวอร์ชันปรับความเร็ว
 *
 * ก่อนใช้งาน (ทำครั้งเดียว):
 *  1) Project Settings → Script Properties เพิ่ม 2 ค่า
 *       LINE_TOKEN    = Channel access token (ออกอันใหม่ใน LINE Developers)
 *       LINE_GROUP_ID = ไอดีกลุ่ม LINE
 *  2) เลือกฟังก์ชัน installWarmTrigger แล้วกด Run หนึ่งครั้ง (อุ่นแคชทุก 5 นาที ลดอาการหน่วงตอนเปิดหน้าครั้งแรก)
 *  3) เลือกฟังก์ชัน installSheetTriggers แล้วกด Run หนึ่งครั้ง (ล้างแคชเองเมื่อมีคนแก้ชีตด้วยมือ)
 *  4) Deploy → Manage deployments → New version
 */

const PATIENT_FILE_ID = 'ใส่ไอดีไฟล์ DB_Patient';   // ค่าจริงอยู่ในโปรเจกต์ (ตัวอัปเดตเก็บไว้ ไม่ทับ)
const STOCK_FILE_ID = 'ใส่ไอดีไฟล์สต๊อก';
const SETTING_FILE_ID = 'ใส่ไอดีไฟล์ DB_Setting';

const PATIENT_SHEET = 'DB_Patient';
const STOCK_SHEET = 'คลังอุปกรณ์';
// ตำแหน่งคอลัมน์ Min Qty ในชีตสต๊อก (นับจาก 0: A=0, B=1, ... J=9) ปรับให้ตรงกับชีตจริง
const MIN_QTY_COL = 9;
// คอลัมน์เก็บบาร์โค้ดสินค้าในชีตสต๊อก (K = 10) ใส่หัวคอลัมน์ว่า Barcode ที่ K1 ถ้าคอลัมน์นี้ถูกใช้อยู่ให้เปลี่ยนเลข
const BARCODE_COL = 10;
// คอลัมน์ HN ในชีตสต๊อก (L = 11)
const HN_COL = 11;
// ราคาต้นทุน / ราคาเบิก ในชีตสต๊อก (M = 12, N = 13) ใส่หัวคอลัมน์ว่า "ราคาต้นทุน" และ "ราคาเบิก" ที่ M1, N1
// ใส่ราคาที่แถว 'รับ' ของอุปกรณ์นั้น (แถวล่าสุดที่มีราคาจะเป็นราคาปัจจุบัน) ระบบจะจดราคาลงแถว 'ใช้' ให้อัตโนมัติ
const COST_COL = 12;
const CHARGE_COL = 13;
const TTL = { data: 300, settings: 300 }; // วินาที
const CHUNK_ = 30000; // ตัวอักษรต่อก้อนแคช (ภาษาไทย 3 ไบต์/ตัว ต้องไม่เกิน 100KB ต่อค่า)

// ==========================================
// หน้าเว็บ
// ==========================================
function doGet(e) {
  const page = (e && e.parameter && e.parameter.page) || 'patient';
  let targetFile = 'patient';
  let pageTitle = 'Patient Intervention - ระบบบันทึกเคสหัตถการและปฏิทินคิว';
  if (page === 'stock') {
    targetFile = 'stock';
    pageTitle = 'Intervention Device - ระบบคลังอุปกรณ์';
  } else if (page === 'admin') {
    targetFile = 'admin';
    pageTitle = 'Admin - ตั้งค่าระบบ Intervention';
  }
  const template = HtmlService.createTemplateFromFile(targetFile);
  template.currentPage = page;
  return template.evaluate()
    .setTitle(pageTitle)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function getScriptUrl() {
  return ScriptApp.getService().getUrl();
}

// ==========================================
// Cache helpers (แบ่งก้อน รองรับข้อมูลเกิน 100KB)
// ==========================================
function cachePut_(key, obj, ttl) {
  try {
    const s = JSON.stringify(obj);
    const n = Math.max(1, Math.ceil(s.length / CHUNK_));
    const pairs = {};
    for (let i = 0; i < n; i++) pairs[key + '_' + i] = s.substr(i * CHUNK_, CHUNK_);
    pairs[key + '_n'] = String(n);
    CacheService.getScriptCache().putAll(pairs, ttl);
  } catch (err) {
    console.warn('cachePut_ ' + key + ': ' + err);
  }
}

function cacheGet_(key) {
  try {
    const c = CacheService.getScriptCache();
    const n = Number(c.get(key + '_n'));
    if (!n) return null;
    const keys = [];
    for (let i = 0; i < n; i++) keys.push(key + '_' + i);
    const got = c.getAll(keys);
    let s = '';
    for (let i = 0; i < n; i++) {
      const part = got[key + '_' + i];
      if (part == null) return null;
      s += part;
    }
    return JSON.parse(s);
  } catch (err) {
    return null;
  }
}

function cacheDel_(key) {
  try {
    const c = CacheService.getScriptCache();
    const n = Number(c.get(key + '_n')) || 0;
    const keys = [key + '_n'];
    for (let i = 0; i < n; i++) keys.push(key + '_' + i);
    c.removeAll(keys);
  } catch (err) {}
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try { return fn(); } finally { lock.releaseLock(); }
}

// ==========================================
// Sheet helpers
// ==========================================
let _patientSs = null, _colsChecked = false;
const CASE_COLS = 40; // A..AN (AN = Operation ที่พิมพ์ตอนจอง)
function getPatientSheet_(createIfMissing) {
  if (!_patientSs) _patientSs = SpreadsheetApp.openById(PATIENT_FILE_ID);
  const sh = _patientSs.getSheetByName(PATIENT_SHEET) ||
    _patientSs.getSheetByName('DB Patient') ||
    (createIfMissing ? initCaseSheet(_patientSs) : null);
  if (sh && !_colsChecked) { ensureCaseCols_(sh); checkCaseHeaders_(sh); _colsChecked = true; }
  return sh;
}

// ชีตเดิมมี 39 คอลัมน์: เพิ่มคอลัมน์ AN "Operation ตอนจอง" ให้เองครั้งแรก
function ensureCaseCols_(sh) {
  if (sh.getMaxColumns() < CASE_COLS) sh.insertColumnsAfter(sh.getMaxColumns(), CASE_COLS - sh.getMaxColumns());
  const h = sh.getRange(1, CASE_COLS);
  // คอลัมน์ Operation ตอนจอง ย้ายไปอยู่ K แล้ว (migrateCaseColumnsV2)
}

function nextId_(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return 1;
  const v = sheet.getRange(lastRow, 1).getValue();
  return (v === '' || isNaN(v)) ? lastRow : Number(v) + 1;
}

const S_ = v => String(v || '');

// แปลงแถวชีต (40 คอลัมน์) เป็น object ของเคส
// operation (คอลัมน์ J) = หัตถการที่ทำจริง หลังรับบริการ / ก่อนรับบริการ = ข้อความตอนจอง
// bookedOp (คอลัมน์ AN) = ข้อความที่พิมพ์ตอนจอง เก็บไว้ไม่ถูกเขียนทับ
function rowToCase_(r, rowIndex) {
  return {
    rowIndex: rowIndex,
    id: r[0],
    opDate: formatDateCE(r[1]),
    bookDate: formatDateCE(r[2]),
    hn: S_(r[3]), gender: S_(r[4]), name: S_(r[5]),
    age: r[6] || '',
    ptRight: S_(r[7]), dx: S_(r[8]), operation: S_(r[9]),
    woundClass: S_(r[11]), admitAnesthesia: S_(r[12]),
    status: S_(r[13]) || 'รอรับบริการ (ตามนัด)',
    mtici: S_(r[15]), asaClass: S_(r[16]), anesthetist: S_(r[17]),
    scrub: S_(r[18]), circulation: S_(r[19]), radiologist: S_(r[20]),
    timeArrive: S_(r[21]), timeIn: S_(r[22]), punctureTime: S_(r[23]), closeTime: S_(r[24]),
    sftOrigin: S_(r[25]), timeMT: S_(r[26]), timeClass: S_(r[27]),
    bleedHematoma: S_(r[28]) || 'ไม่มี',
    complication: S_(r[29]) || 'ไม่มี',
    postComplication: S_(r[30]) || 'ไม่มี',
    radiationDose: r[31] || '', contrastDose: r[32] || '',
    contrastAllergy: S_(r[33]) || 'ไม่แพ้',
    caseType: S_(r[34]) || 'Elective',
    successResult: S_(r[35]),
    timeCallStretcher: S_(r[36]), timeStretcherPickup: S_(r[37]), timePatientArrive: S_(r[38]),
    note: S_(r[39]),
    bookedOp: S_(r[10])
  };
}

// ==========================================
// ดัชนี HN (ใช้ทั้งตรวจ HN และดึงประวัติ) แคชไว้ ไม่ต้องสแกนชีตทุกครั้ง
// ==========================================
function refreshPatientIndex_() {
  const idx = {};
  const sh = getPatientSheet_(false);
  if (sh && sh.getLastRow() >= 2) {
    const vals = sh.getRange(2, 4, sh.getLastRow() - 1, 5).getValues(); // HN, เพศ, ชื่อ, อายุ, สิทธิ
    vals.forEach(r => {
      const hn = String(r[0] || '').trim().toLowerCase();
      if (hn) idx[hn] = [r[2] || '', r[1] || '', r[3] || '', r[4] || '']; // ชื่อ, เพศ, อายุ, สิทธิ (แถวหลังสุดชนะ)
    });
  }
  cachePut_('pidx', idx, TTL.data);
  return idx;
}

function lookupHnRecord_(hn) {
  const t = String(hn).trim().toLowerCase();
  let idx = cacheGet_('pidx') || refreshPatientIndex_();
  let rec = idx[t];
  if (!rec) { // ไม่เจอในแคช → อ่านชีตสดอีกครั้งก่อนสรุปว่าไม่มี
    idx = refreshPatientIndex_();
    rec = idx[t];
  }
  return rec || null;
}

function patchPatientIndex_(c) {
  const idx = cacheGet_('pidx');
  const hn = String(c.hn || '').trim().toLowerCase();
  if (!idx || !hn) return;
  idx[hn] = [c.name || '', c.gender || '', c.age || '', c.ptRight || ''];
  cachePut_('pidx', idx, TTL.data);
}

function validateHnExists(hn) {
  try {
    if (!hn || hn === '-') return { exists: true };
    const rec = lookupHnRecord_(hn);
    return rec ? { exists: true, name: rec[0] } : { exists: false };
  } catch (err) {
    return { exists: false, error: err.message };
  }
}

function searchPatientByHn(hn) {
  try {
    if (!hn) return { found: false };
    const rec = lookupHnRecord_(hn);
    if (!rec) return { found: false };
    return { found: true, patient: { name: rec[0], gender: rec[1], age: rec[2], ptRight: rec[3] } };
  } catch (err) {
    return { found: false, error: err.message };
  }
}

// ==========================================
// ระบบงานคนไข้
// ==========================================
function loadCasesAll_() {
  const cached = cacheGet_('cases');
  if (cached) return cached;
  const sh = getPatientSheet_(false);
  const out = [];
  if (sh) {
    const data = sh.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      const r = data[i];
      if (!r[0] && !r[3]) continue;
      out.push(rowToCase_(r, i + 1));
    }
  }
  cachePut_('cases', out, TTL.data);
  return out;
}

function patchCasesCache_(c) {
  const list = cacheGet_('cases');
  if (!list) return;
  const i = list.findIndex(x => x.rowIndex === c.rowIndex);
  if (i >= 0) list[i] = c; else list.push(c);
  cachePut_('cases', list, TTL.data);
}

function getBookedCasesForAdmission() {
  try {
    return { success: true, cases: loadCasesAll_().slice().reverse() };
  } catch (err) {
    return { success: false, error: err.message, cases: [] };
  }
}

// โหลดครั้งแรก: เคส + ตัวเลือก dropdown ใน request เดียว (ลด cold start / round-trip)
function getPatientInitData() {
  try {
    return { success: true, cases: loadCasesAll_().slice().reverse(), options: getOptions_() };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

function blankRow_() {
  return new Array(CASE_COLS).fill('');
}

// จองคิวใหม่
function saveBookingOnly(form) {
  try {
    return withLock_(() => {
      const sh = getPatientSheet_(true);
      const nextId = nextId_(sh);
      const bookDate = form.bookDate ? normalizeDateCE(form.bookDate) : formatDateCE(new Date());
      const row = blankRow_();
      row[0] = nextId;
      row[2] = bookDate;
      row[3] = form.hn || '';
      row[4] = form.gender || '';
      row[5] = form.name || '';
      row[6] = form.age || '';
      row[7] = form.ptRight || '';
      row[8] = form.dx || '';
      row[9] = form.operation || '';
      row[12] = form.anesthesia || form.admitAnesthesia || '';
      row[13] = 'รอรับบริการ (ตามนัด)';
      row[14] = 'รอดำเนินการ';
      row[28] = 'ไม่มี';
      row[29] = 'ไม่มี';
      row[30] = 'ไม่มี';
      row[33] = 'ไม่แพ้';
      row[34] = form.caseType || 'Elective';
      row[39] = form.note || '';
      row[10] = form.operation || '';   // เก็บข้อความตอนจองไว้อีกช่อง
      sh.appendRow(row);
      const c = rowToCase_(row, sh.getLastRow());
      patchCasesCache_(c);
      patchPatientIndex_(c);
      return { success: true, id: nextId, case: c };
    });
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// แก้ไขการจอง (เฉพาะเคสที่ยังไม่เข้ารับบริการ)
function updateBooking(form) {
  try {
    return withLock_(() => {
      const sh = getPatientSheet_(false);
      if (!sh) return { success: false, error: 'ไม่พบชีต เคสหัตถการ' };
      const rowIndex = parseInt(form.rowIndex, 10);
      if (!rowIndex || rowIndex < 2) return { success: false, error: 'ไม่พบตำแหน่งแถวข้อมูล' };
      const row = sh.getRange(rowIndex, 1, 1, CASE_COLS).getValues()[0];
      // กันเขียนผิดแถว: เลข ID ต้องตรงกับที่หน้าเว็บเห็น (กรณีมีคนลบ/แทรกแถวในชีต)
      if (form.id !== undefined && form.id !== '' && String(row[0]) !== String(form.id)) {
        return { success: false, error: 'ข้อมูลในชีตมีการเปลี่ยนแปลง กรุณารีเฟรชหน้าเว็บแล้วลองใหม่' };
      }
      if (String(row[13] || '').startsWith('ทำแล้ว')) {
        return { success: false, error: 'เคสนี้เข้ารับบริการแล้ว แก้การจองไม่ได้ (ใช้ปุ่มแก้ไขข้อมูลรับบริการแทน)' };
      }
      if (form.bookDate) row[2] = normalizeDateCE(form.bookDate);
      row[3] = form.hn || '';
      row[4] = form.gender || '';
      row[5] = form.name || '';
      row[6] = form.age || '';
      row[7] = form.ptRight || '';
      row[8] = form.dx || '';
      row[9] = form.operation || '';
      row[12] = form.anesthesia || form.admitAnesthesia || '';
      row[34] = form.caseType || row[34] || 'Elective';
      row[39] = form.note || '';
      row[10] = form.operation || '';
      sh.getRange(rowIndex, 3, 1, 8).setValues([row.slice(2, 10)]); // คอลัมน์ 3-10
      sh.getRange(rowIndex, 13).setValue(row[12]);
      sh.getRange(rowIndex, 35).setValue(row[34]);
      sh.getRange(rowIndex, 40).setValue(row[39]);
      sh.getRange(rowIndex, 11).setValue(row[10]);
      SpreadsheetApp.flush();
      const c = rowToCase_(row, rowIndex);
      patchCasesCache_(c);
      patchPatientIndex_(c);
      return { success: true, case: c };
    });
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// กรอกข้อมูลรับบริการลงอาร์เรย์แถว (ใช้ร่วมกันทั้ง submit และ update)
function fillAdmissionFields_(row, f, timeMT, timeClass) {
  row[11] = f.woundClass || '';
  row[12] = f.admitAnesthesia || '';
  row[15] = f.mtici || '';
  row[16] = f.asaClass || '';
  row[17] = f.anesthetist || '';
  row[18] = f.scrub || '';
  row[19] = f.circulation || '';
  row[20] = f.radiologist || '';
  row[21] = f.timeArrive || '';
  row[22] = f.timeIn || '';
  row[23] = f.punctureTime || '';
  row[24] = f.closeTime || '';
  row[25] = f.sftOrigin || '';
  row[26] = timeMT;
  row[27] = timeClass;
  row[28] = f.bleedHematoma || 'ไม่มี';
  row[29] = f.complication || 'ไม่มี';
  row[30] = f.postComplication || 'ไม่มี';
  row[31] = f.radiationDose || '';
  row[32] = f.contrastDose || '';
  row[33] = f.contrastAllergy || 'ไม่แพ้';
  row[35] = f.successResult || '';
  row[36] = f.timeCallStretcher || '';
  row[37] = f.timeStretcherPickup || '';
  row[38] = f.timePatientArrive || '';
  // ข้อมูลคนไข้ แก้ได้ตอนรับบริการ
  if (f.hn !== undefined) row[3] = f.hn;
  if (f.gender !== undefined) row[4] = f.gender;
  if (f.name !== undefined) row[5] = f.name;
  if (f.age !== undefined) row[6] = f.age;
  if (f.ptRight !== undefined) row[7] = f.ptRight;
  if (f.dx !== undefined) row[8] = f.dx;
  if (f.bookedOp !== undefined) row[10] = f.bookedOp; // หัตถการตอนจอง แก้ได้ตอนรับบริการ
}

// เขียนกลับเป็นก้อน (3 ครั้งแทน ~30 ครั้ง) ไม่แตะคอลัมน์ HN/ชื่อ/รูปแบบเคส
function writeAdmissionRow_(sh, rowIndex, row, withOpDate) {
  if (withOpDate) sh.getRange(rowIndex, 2).setValue(row[1]);
  sh.getRange(rowIndex, 4, 1, 31).setValues([row.slice(3, 34)]);   // คอลัมน์ 4-33 (HN ถึง Time class ...)
  sh.getRange(rowIndex, 36, 1, 5).setValues([row.slice(35, 40)]);  // คอลัมน์ 35-40 (รวม Operation ตอนจอง)
  SpreadsheetApp.flush();
}

// บันทึกรับบริการ (จากคิวจอง)
function submitAdmission(formData) {
  try {
    return withLock_(() => {
      const sh = getPatientSheet_(false);
      if (!sh) return { success: false, error: 'ไม่พบชีต เคสหัตถการ' };
      const rowIndex = Number(formData.rowIndex);
      if (!rowIndex || rowIndex < 2) return { success: false, error: 'ไม่พบตำแหน่งแถวข้อมูล' };
      const row = sh.getRange(rowIndex, 1, 1, CASE_COLS).getValues()[0];

      const actualOpDate = formatDateCE(new Date());
      const originalBookDate = formatDateCE(row[2]);
      let finalStatus = 'ทำแล้ว (ตามนัด)';
      if (row[34] === 'Emergency') finalStatus = 'ทำแล้ว (ฉุกเฉิน/Emergency)';
      else if (originalBookDate && originalBookDate !== actualOpDate) finalStatus = 'ทำแล้ว (เลื่อนวัน)';

      const currentOperation = formData.operation || row[9];
      const timeMT = calcTimeMTMinutes(currentOperation, formData.timeIn, formData.punctureTime);
      const timeClass = (formData.punctureTime && formData.closeTime)
        ? calcTimeClassCode(formData.punctureTime, formData.closeTime) : '';

      row[1] = actualOpDate;
      if (formData.operation) row[9] = formData.operation;
      fillAdmissionFields_(row, formData, timeMT, timeClass);
      row[13] = finalStatus;
      row[14] = 'ทำหัตถการแล้ว';
      if (formData.note) row[39] = formData.note;

      writeAdmissionRow_(sh, rowIndex, row, true);
      const c = rowToCase_(row, rowIndex);
      patchCasesCache_(c);
      patchPatientIndex_(c);
      return { success: true, actualDate: actualOpDate, status: finalStatus, case: c };
    });
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// เคสฉุกเฉิน (MT) เข้ารับบริการทันที ไม่ต้องจองคิว (ไม่แจ้งเตือน LINE)
function submitEmergencyAdmission(formData) {
  try {
    return withLock_(() => {
      const sh = getPatientSheet_(true);
      const nextId = nextId_(sh);
      const actualOpDate = formatDateCE(new Date());
      const operation = formData.operation || 'Mechanical Thrombectomy';
      const timeMT = calcTimeMTMinutes(operation, formData.timeIn, formData.punctureTime);
      const timeClass = (formData.punctureTime && formData.closeTime)
        ? calcTimeClassCode(formData.punctureTime, formData.closeTime) : '';

      const row = blankRow_();
      row[0] = nextId;
      row[1] = actualOpDate;
      row[2] = actualOpDate;
      row[3] = formData.hn || '';
      row[4] = formData.gender || '';
      row[5] = formData.name || '';
      row[6] = formData.age || '';
      row[7] = formData.ptRight || '';
      row[8] = formData.dx || '';
      row[9] = operation;
      fillAdmissionFields_(row, formData, timeMT, timeClass);
      row[13] = 'ทำแล้ว (ฉุกเฉิน/Emergency)';
      row[14] = 'ทำหัตถการแล้ว';
      row[34] = formData.caseType || 'Emergency';
      row[39] = formData.note || '';
      sh.appendRow(row);

      const c = rowToCase_(row, sh.getLastRow());
      patchCasesCache_(c);
      patchPatientIndex_(c);
      return { success: true, id: nextId, actualDate: actualOpDate, status: row[13], case: c };
    });
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// แก้ไขข้อมูลเคสที่ทำเสร็จแล้ว
function updateCompletedAdmission(formData) {
  try {
    return withLock_(() => {
      const sh = getPatientSheet_(false);
      if (!sh) return { success: false, error: 'ไม่พบชีต เคสหัตถการ' };
      const rowIndex = parseInt(formData.rowIndex, 10);
      if (!rowIndex || rowIndex < 2) return { success: false, error: 'ไม่พบตำแหน่งแถวข้อมูล' };
      const row = sh.getRange(rowIndex, 1, 1, CASE_COLS).getValues()[0];

      const currentOperation = formData.operation || row[9];
      const timeMT = calcTimeMTMinutes(currentOperation, formData.timeIn, formData.punctureTime);
      const timeClass = (formData.punctureTime && formData.closeTime)
        ? calcTimeClassCode(formData.punctureTime, formData.closeTime) : '';

      if (formData.operation) row[9] = formData.operation;
      fillAdmissionFields_(row, formData, timeMT, timeClass);
      if (formData.note !== undefined) row[39] = formData.note;

      writeAdmissionRow_(sh, rowIndex, row, false);
      const c = rowToCase_(row, rowIndex);
      patchCasesCache_(c);
      patchPatientIndex_(c);
      return { success: true, case: c };
    });
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// Export เคสที่รับบริการแล้ว (เรียกไม่บ่อย ไม่แคช)
function getCompletedAdmissionsExportData() {
  try {
    const sh = getPatientSheet_(false);
    if (!sh) return { success: false, error: 'ไม่พบชีต เคสหัตถการ' };
    const data = sh.getDataRange().getValues();
    if (data.length <= 1) return { success: true, headers: [], rows: [] };
    const headers = data[0].slice(1);
    const bookingStatuses = ['จองแล้ว', 'รอดำเนินการ', 'กำลังเดินทาง', 'รอรับบริการ (ตามนัด)'];
    const rows = [];
    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      if (!row[0] && !row[3]) continue;
      if (!bookingStatuses.includes(String(row[13] || '').trim())) {
        rows.push(row.slice(1).map(cell => (cell instanceof Date) ? formatDateCE(cell) : cell));
      }
    }
    return { success: true, headers: headers, rows: rows.reverse() };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// ==========================================
// ระบบตั้งค่า / ตัวเลือก
// ==========================================
function getStaffRows_() {
  const cached = cacheGet_('staff');
  if (cached) return cached;
  const rows = [];
  const sheet = SpreadsheetApp.openById(SETTING_FILE_ID).getSheetByName('บุคคลากร');
  if (sheet) {
    const v = sheet.getDataRange().getValues();
    for (let i = 1; i < v.length; i++) {
      const name = String(v[i][0] || '').trim();
      if (name) rows.push([name, String(v[i][1] || '').trim().toLowerCase()]);
    }
  }
  cachePut_('staff', rows, TTL.settings);
  return rows;
}

function buildOptions_() {
  const nurseList = [], radTechList = [], anesthetistList = [];
  getStaffRows_().forEach(([name, role]) => {
    const isAssistant = role.includes('ผู้ช่วย') || role.includes('pn') || role.includes('na');
    if (role.includes('พยาบาล') && !isAssistant) nurseList.push(name);
    else if (role.includes('รังสี') || role.includes('เทคนิค')) radTechList.push(name);
    else if (role.includes('วิสัญญี') || role.includes('แพทย์') || role.includes('หมอ')) anesthetistList.push(name);
  });

  const o = {
    genders: ['ชาย', 'หญิง'],
    ptRights: ['สิทธิประกันสังคม', 'สิทธิ 30 บาท', 'สิทธิเบิกจ่ายตรง', 'สิทธิ UC ไม่ชำระ 30 บาท', 'สิทธิชำระเงินเอง', 'สิทธิข้าราชการ'],
    operations: ['Cerebral Angiogram', 'Mechanical Thrombectomy', 'Coil Embolization', 'Onyx Embolization', 'NBCA Embolization', 'Stent-assisted coil', 'Flow diverter stent', 'Carotid stent', 'Transvenous embolization', 'Tranarterial medication', 'Femoral arteriogram'],
    woundClass: ['Class I (Clean)', 'Class II (Clean-Contam)', 'Class III (Contaminated)', 'Class IV (Dirty)'],
    admitAnesthesia: ['GA', 'LA', 'MAC', 'IV'],
    mtici: ['0', '1', '2', '2b', '3'],
    anesthetists: [],
    bleedPuncture: ['ไม่มี', 'มี'],
    complications: ['ไม่มี', 'Hematoma', 'Pseudoaneurysm', 'Thrombus migration', 'Vessel perforation'],
    contrastAllergy: ['ไม่แพ้', 'แพ้'],
    caseTypes: ['Elective', 'Emergency', 'Urgent'],
    successResults: ['สำเร็จ', 'ไม่สำเร็จ']
  };

  const settingSs = SpreadsheetApp.openById(SETTING_FILE_ID);
  const choiceSheet = settingSs.getSheetByName('Choice') ||
    settingSs.getSheetByName('รวมตัวเลือก') ||
    settingSs.getSheetByName('ตัวเลือก');
  if (choiceSheet) {
    const optData = choiceSheet.getDataRange().getValues();
    const getCol = (ci) => {
      const list = [];
      for (let i = 1; i < optData.length; i++) {
        const raw = optData[i][ci];
        const val = String(raw === null || raw === undefined ? '' : raw).trim(); // ไม่ทิ้งเลข 0 (เช่น mTiCi = 0)
        if (val && !list.includes(val)) list.push(val);
      }
      return list;
    };
    const map = ['genders', 'ptRights', 'operations', 'woundClass', 'admitAnesthesia', 'mtici', 'anesthetists', 'bleedPuncture', 'complications', 'contrastAllergy', 'caseTypes', 'successResults'];
    map.forEach((k, ci) => { const l = getCol(ci); if (l.length) o[k] = l; });
  }

  return Object.assign({}, o, {
    scrubList: nurseList,
    circList: nurseList,
    radList: radTechList,
    anesthetistList: o.anesthetists.length ? o.anesthetists : (anesthetistList.length ? anesthetistList : nurseList)
  });
}

function getOptions_() {
  const cached = cacheGet_('opts');
  if (cached) return cached;
  const o = buildOptions_();
  cachePut_('opts', o, TTL.settings);
  return o;
}

function getAdmissionDropdownOptions() {
  try {
    return { success: true, options: getOptions_() };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// ==========================================
// ระบบสต๊อก
// ==========================================
function cleanName_(s) {
  return String(s || '').replace(/[\u201C\u201D"']/g, '').replace(/\s+/g, '').trim().toLowerCase();
}

// หาคอลัมน์ Barcode / Min Qty จากหัวตารางแถวแรก (ไม่เจอจึงใช้ค่าคงที่ด้านบน)
// หาชีตสต๊อก: ชื่อ คลังอุปกรณ์ / รายการสินค้า ก่อน ไม่เจอจึงหาชีตที่มีหัวคอลัมน์ Barcode ไม่เจออีกจึงใช้ชีตแรก
function getStockSheet_(ss) {
  ss = ss || SpreadsheetApp.openById(STOCK_FILE_ID);
  const all = ss.getSheets();
  const names = [STOCK_SHEET, 'รายการสินค้า', 'intervention web', 'intervention_web'].map(x => x.toLowerCase());
  for (let i = 0; i < all.length; i++) {
    if (names.indexOf(all[i].getName().trim().toLowerCase()) >= 0) return all[i];
  }
  for (let i = 0; i < all.length; i++) {
    if (all[i].getName() === ITEM_SHEET) continue;
    const lc = Math.max(all[i].getLastColumn(), 1);
    const hdr = all[i].getRange(1, 1, 1, lc).getValues()[0].join('|').toLowerCase();
    if (hdr.indexOf('barcode') >= 0 || hdr.indexOf('trans') >= 0) return all[i];
  }
  return all.filter(x => x.getName() !== ITEM_SHEET)[0] || all[0];
}

function stockCols_(headerRow) {
  let bc = -1, mn = -1, co = -1, ch = -1;
  (headerRow || []).forEach((h, i) => {
    const t = String(h || '').trim().toLowerCase();
    if (co < 0 && (t.indexOf('ต้นทุน') >= 0 || t.indexOf('cost') >= 0)) co = i;
    if (ch < 0 && (t.indexOf('ราคาเบิก') >= 0 || t.indexOf('เบิก') >= 0 || t.indexOf('charge') >= 0)) ch = i;
    if (bc < 0 && (t.indexOf('barcode') >= 0 || t.indexOf('บาร์โค้ด') >= 0)) bc = i;
    if (mn < 0 && (t.indexOf('min') >= 0 || t.indexOf('ขั้นต่ำ') >= 0)) mn = i;
  });
  return { barcode: bc >= 0 ? bc : BARCODE_COL, minQty: mn >= 0 ? mn : MIN_QTY_COL,
           cost: co >= 0 ? co : COST_COL, charge: ch >= 0 ? ch : CHARGE_COL };
}

function toNum_(v) {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(String(v).replace(/,/g, '').trim());
  return isNaN(n) ? null : n;
}

function itemPriceKey_(name, company) {
  return cleanName_(name) + '|' + cleanName_(company);
}

// ราคาปัจจุบันของอุปกรณ์แต่ละตัว: { คีย์: [ต้นทุน, ราคาเบิก] } อ่านจากแถว 'รับ' ล่าสุดที่มีราคา (ไม่ส่งไปหน้าเว็บ)
function loadPriceMap_() {
  const cached = cacheGet_('prices');
  if (cached) return cached;
  const map = {};
  const sh = getStockSheet_();
  if (sh && sh.getLastRow() > 1) {
    const lc = Math.max(sh.getLastColumn(), 14);
    const cols = stockCols_(sh.getRange(1, 1, 1, lc).getValues()[0]);
    const v = sh.getRange(2, 1, sh.getLastRow() - 1, lc).getValues();
    v.forEach(r => {
      if (String(r[2] || '').trim() !== 'รับ') return;
      const name = String(r[5] || '').trim();
      if (!name) return;
      const co = toNum_(r[cols.cost]), ch = toNum_(r[cols.charge]);
      if (co === null && ch === null) return;
      const k = itemPriceKey_(name, r[4]);
      const p = map[k] || (map[k] = [null, null]);
      if (co !== null) p[0] = co;
      if (ch !== null) p[1] = ch;
    });
  }
  // ราคาที่ตั้งในหน้า Admin ใช้แทนราคาจากแถวรับ
  const master = loadItemMaster_();
  Object.keys(master).forEach(k => {
    const m = master[k];
    if (m.cost === null && m.charge === null) return;
    const p = map[k] || (map[k] = [null, null]);
    if (m.cost !== null) p[0] = m.cost;
    if (m.charge !== null) p[1] = m.charge;
  });
  cachePut_('prices', map, TTL.data);
  return map;
}

// รายได้ (กำไร) ของเคสหนึ่ง = ผลรวม (ราคาเบิก - ต้นทุน) x จำนวน ของแถว 'ใช้' ที่ HN ตรงกัน
// ในช่วงวันที่ทำหัตถการ ถึง +3 วัน (เผื่อบันทึกการใช้ย้อนหลัง) ส่งกลับเฉพาะยอดสุทธิ ไม่ส่งราคารายชิ้น
function getCaseRevenue(hn, dateStr) {
  try {
    const key = String(hn || '').trim().toLowerCase();
    if (!key || key === '-') return { success: true, hasData: false };
    const sh = getStockSheet_();
    if (!sh || sh.getLastRow() < 2) return { success: true, hasData: false };
    const lc = Math.max(sh.getLastColumn(), 14);
    const cols = stockCols_(sh.getRange(1, 1, 1, lc).getValues()[0]);
    const v = sh.getRange(2, 1, sh.getLastRow() - 1, lc).getValues();
    const pm = loadPriceMap_();
    const toMs = d => { const p = String(d || '').split('/'); return p.length === 3 ? new Date(+p[2], +p[1] - 1, +p[0]).getTime() : NaN; };
    const from = toMs(normalizeDateCE(dateStr)), to = from + 3 * 86400000;
    let profit = 0, lines = 0, missing = 0;
    v.forEach(r => {
      if (String(r[2] || '').trim() !== 'ใช้') return;
      if (String(r[HN_COL] || '').trim().toLowerCase() !== key) return;
      if (!isNaN(from)) {
        const t = toMs(formatDateCE(r[1]));
        if (isNaN(t) || t < from || t > to) return;
      }
      const qty = Number(r[8]) || 0;
      if (!qty) return;
      let co = toNum_(r[cols.cost]), ch = toNum_(r[cols.charge]);
      if (co === null || ch === null) {
        const p = pm[itemPriceKey_(r[5], r[4])];
        if (p) { if (co === null) co = p[0]; if (ch === null) ch = p[1]; }
      }
      if (co === null || ch === null) { missing++; return; }
      profit += (ch - co) * qty;
      lines++;
    });
    return { success: true, hasData: lines > 0, profit: profit, missing: missing };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

function buildInventory_() {
  const ss = SpreadsheetApp.openById(STOCK_FILE_ID);
  const sh = getStockSheet_(ss);
  const staffList = getStaffRows_().map(r => r[0]);
  const empty = { items: [], transactions: [], categories: [], companies: [], rawList: [], staffList: staffList };
  if (!sh) return empty;
  const values = sh.getDataRange().getValues();
  if (values.length <= 1) return empty;

  const cols = stockCols_(values[0]);
  const itemMap = {}, allTx = [], categories = new Set(), companies = new Set();
  const rawSeen = {}, rawList = [];

  for (let i = 1; i < values.length; i++) {
    const r = values[i];
    if (!r[0] && !r[5]) continue;
    const type = String(r[2] || '').trim();
    const category = String(r[3] || '').trim();
    const company = String(r[4] || '').trim();
    const itemName = String(r[5] || '').trim();
    const qty = Number(r[8]) || 0;
    const barcode = (r[cols.barcode] === undefined || r[cols.barcode] === null) ? '' : String(r[cols.barcode]).trim();
    const rawMin = r[cols.minQty];
    const minQty = (rawMin !== '' && rawMin !== null && rawMin !== undefined && !isNaN(rawMin)) ? Number(rawMin) : null;

    let exp = '';
    if (r[6] instanceof Date) exp = formatDateCE(r[6]);
    else if (r[6]) exp = normalizeDateCE(String(r[6]).trim());

    if (category) categories.add(category);
    if (company) companies.add(company);

    if (itemName) {
      const rk = category + '|' + company + '|' + itemName;
      if (!rawSeen[rk]) { rawSeen[rk] = 1; rawList.push({ category: category, company: company, itemName: itemName }); }

      const key = itemName + '|' + company;
      let it = itemMap[key];
      if (!it) it = itemMap[key] = { key: key, name: itemName, category: category, company: company, stock: 0, minQty: minQty, barcode: '', barcodes: [], batches: {} };
      else if (minQty !== null) it.minQty = minQty;
      // หนึ่งอุปกรณ์มีได้หลายบาร์โค้ด (เช่น รุ่นใหม่เปลี่ยนเลข) ในเซลล์เดียวใส่หลายเลขได้ คั่นด้วยจุลภาค
      barcode.split(/[,;\s]+/).filter(Boolean).forEach(b => {
        it.barcode = b;
        if (!it.barcodes.includes(b)) it.barcodes.push(b);
      });
      if (category) it.category = category;

      const diff = (type === 'รับ') ? qty : ((type === 'ใช้' || type === 'คืน') ? -qty : 0);
      it.stock += diff;
      const expKey = exp || 'ไม่ระบุวันหมดอายุ';
      it.batches[expKey] = (it.batches[expKey] || 0) + diff;
    }

    allTx.push({
      id: r[0], date: formatDateCE(r[1]), type: type, category: category, company: company,
      itemName: itemName, expireDate: exp, recorder: r[7] || '-', qty: qty, hn: r[HN_COL] || '-'
    });
  }

  // ค่าที่ตั้งในหน้า Admin (แท็บ ข้อมูลอุปกรณ์) ใช้แทนค่าจากแถว และเพิ่มอุปกรณ์ที่ยังไม่เคยรับเข้า
  const master = loadItemMaster_();
  const byClean = {};
  Object.keys(itemMap).forEach(k => { const it = itemMap[k]; byClean[itemPriceKey_(it.name, it.company)] = it; });
  Object.keys(master).forEach(mk => {
    const m = master[mk];
    let it = byClean[mk];
    if (!it) {
      it = itemMap[m.name + '|' + m.company] = { key: m.name + '|' + m.company, name: m.name, category: m.category, company: m.company,
        stock: 0, minQty: null, barcode: '', barcodes: [], batches: {} };
    }
    if (m.category) it.category = m.category;
    if (m.minQty !== undefined) it.minQty = (m.minQty === null || isNaN(m.minQty)) ? null : m.minQty;
    if (m.barcodes.length) { it.barcodes = m.barcodes.slice(); it.barcode = m.barcodes[m.barcodes.length - 1]; }
    if (it.category) categories.add(it.category);
    if (it.company) companies.add(it.company);
    const rk = it.category + '|' + it.company + '|' + it.name;
    if (!rawSeen[rk]) { rawSeen[rk] = 1; rawList.push({ category: it.category, company: it.company, itemName: it.name }); }
  });

  // ส่งประวัติแค่ 10 รายการล่าสุดต่ออุปกรณ์ (หน้าเว็บแสดงแค่ 10 อยู่แล้ว) ลดขนาดข้อมูลที่ส่ง
  const perKey = {}, transactions = [];
  for (let i = allTx.length - 1; i >= 0; i--) {
    const t = allTx[i];
    const k = cleanName_(t.itemName) + '|' + cleanName_(t.company);
    perKey[k] = (perKey[k] || 0) + 1;
    if (perKey[k] <= 10) transactions.push(t);
  }

  const items = Object.values(itemMap).map(it => ({
    key: it.key, name: it.name, category: it.category, company: it.company,
    stock: it.stock, minQty: it.minQty, barcode: it.barcode || '', barcodes: it.barcodes || [],
    batches: Object.keys(it.batches).map(d => ({ expireDate: d, stock: it.batches[d] }))
  }));

  return {
    items: items,
    transactions: transactions,
    categories: Array.from(categories),
    companies: Array.from(companies),
    rawList: rawList,
    staffList: staffList
  };
}

function getInventoryData() {
  try {
    const cached = cacheGet_('inv');
    if (cached) return cached;
    const inv = buildInventory_();
    cachePut_('inv', inv, TTL.data);
    return inv;
  } catch (err) {
    return { error: err.message, items: [], transactions: [], categories: [], companies: [], rawList: [], staffList: [] };
  }
}

// ประวัติการใช้ (type = 'ใช้') ทั้งหมดแบบย่อ: [วันที่ dd/mm/yyyy, ชื่ออุปกรณ์, บริษัท, หมวดหมู่, จำนวน, HN]
// HN ใช้เฉพาะตารางสรุปยอดใช้แยกตามคนไข้ (หน้าปฏิทินตัด HN ออกก่อนส่ง)
function loadUsageAll_() {
  const cached = cacheGet_('usage');
  if (cached) return cached;
  const ss = SpreadsheetApp.openById(STOCK_FILE_ID);
  const sh = getStockSheet_(ss);
  const out = [];
  if (sh && sh.getLastRow() > 1) {
    const v = sh.getRange(2, 1, sh.getLastRow() - 1, HN_COL + 1).getValues();
    v.forEach(r => {
      if (String(r[2] || '').trim() !== 'ใช้') return;
      const q = Number(r[8]) || 0;
      if (!q) return;
      out.push([formatDateCE(r[1]), String(r[5] || '').trim(), String(r[4] || '').trim(), String(r[3] || '').trim(), q, String(r[HN_COL] || '').trim() || '-']);
    });
  }
  cachePut_('usage', out, TTL.data);
  return out;
}

// ดึงรายการใช้ของเดือนเดียว (month = 1-12, year = ค.ศ.)
function getUsageMonth(year, month) {
  try {
    const suffix = '/' + String(month).padStart(2, '0') + '/' + year;
    return { success: true, rows: loadUsageAll_().filter(r => r[0].endsWith(suffix)).map(r => r.slice(0, 5)) };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// ดึงรายการใช้ในช่วงวันที่ (start / end = 'yyyy-mm-dd' เว้นว่างได้) ใช้ทำตารางสรุปยอดใช้ในหน้าตัวกรอง
function getUsageRange(start, end) {
  try {
    const s = String(start || '').replace(/-/g, ''), e = String(end || '').replace(/-/g, '');
    const rows = loadUsageAll_().filter(r => {
      const p = String(r[0] || '').split('/');
      if (p.length !== 3) return false;
      const k = p[2] + p[1] + p[0];
      return (!s || k >= s) && (!e || k <= e);
    });
    // เติมชื่อคนไข้จากดัชนี HN (แถวละ: [..., HN, ชื่อ])
    let idx = null;
    try { idx = cacheGet_('pidx') || refreshPatientIndex_(); } catch (err) { idx = {}; }
    return { success: true, rows: rows.map(r => {
      const hn = r[5] || '-';
      const rec = hn !== '-' ? idx[String(hn).toLowerCase()] : null;
      return [r[0], r[1], r[2], r[3], r[4], hn, rec ? rec[0] : ''];
    }) };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// อัปเดตก้อนแคชสต๊อกด้วยรายการใหม่ (ไม่ต้องอ่านชีตใหม่ทั้งหมด) แล้วคืนอุปกรณ์ตัวที่เปลี่ยน
function applyTxToInventory_(inv, tx) {
  const key = tx.itemName + '|' + tx.company;
  const diff = tx.type === 'รับ' ? tx.qty : ((tx.type === 'ใช้' || tx.type === 'คืน') ? -tx.qty : 0);
  let item = inv.items.find(x => x.key === key);
  if (!item) {
    item = { key: key, name: tx.itemName, category: tx.category, company: tx.company, stock: 0, minQty: null, barcode: '', barcodes: [], batches: [] };
    inv.items.push(item);
  }
  if (!item.barcodes) item.barcodes = item.barcode ? [item.barcode] : [];
  if (tx.barcode) {
    item.barcode = tx.barcode;
    if (!item.barcodes.includes(tx.barcode)) item.barcodes.push(tx.barcode);
  }
  if (tx.category) item.category = tx.category;
  item.stock += diff;
  const expKey = tx.expireDate || 'ไม่ระบุวันหมดอายุ';
  let b = item.batches.find(x => x.expireDate === expKey);
  if (!b) { b = { expireDate: expKey, stock: 0 }; item.batches.push(b); }
  b.stock += diff;
  inv.transactions.unshift(tx);
  if (tx.category && inv.categories.indexOf(tx.category) < 0) inv.categories.push(tx.category);
  if (tx.company && inv.companies.indexOf(tx.company) < 0) inv.companies.push(tx.company);
  if (!inv.rawList.some(r => r.category === tx.category && r.company === tx.company && r.itemName === tx.itemName)) {
    inv.rawList.push({ category: tx.category, company: tx.company, itemName: tx.itemName });
  }
  return item;
}

// บันทึก รับ/ใช้/คืน อุปกรณ์
function saveTransaction(form) {
  try {
    const hnValue = (form.type === 'ใช้') ? (String(form.hn || '').trim() || '-') : '-';
    if (form.type === 'ใช้' && hnValue !== '-') {
      const chk = validateHnExists(hnValue);
      if (!chk.exists) return { success: false, error: 'ไม่พบเลข HN ' + hnValue + ' ในฐานข้อมูลเคสหัตถการ' };
    }
    return withLock_(() => {
      const ss = SpreadsheetApp.openById(STOCK_FILE_ID);
      const sh = getStockSheet_(ss);
      const nextId = nextId_(sh);
      const finalExp = normalizeDateCE(form.expireDate || '');
      const finalTxDate = normalizeDateCE(form.txDate || '') || formatDateCE(new Date());
      const qty = Number(form.quantity) || 0;
      // จดราคาต้นทุน/ราคาเบิก ณ ตอนที่ใช้ลงแถว เพื่อให้กำไรย้อนหลังไม่เปลี่ยนเมื่อราคาถูกแก้ภายหลัง
      let pCost = '', pCharge = '';
      if (form.type === 'ใช้' || form.type === 'คืน') {
        const pr = loadPriceMap_()[itemPriceKey_(form.itemName, form.company)];
        if (pr) { pCost = pr[0] === null ? '' : pr[0]; pCharge = pr[1] === null ? '' : pr[1]; }
      }
      sh.appendRow([nextId, finalTxDate, form.type, form.category || '', form.company || '',
        form.itemName || '', finalExp, form.recorder || '', qty, '', '', hnValue, pCost, pCharge]);
      const barcode = String(form.barcode || '').trim();
      if (barcode) {
        // เก็บเป็นข้อความ เพื่อไม่ให้เลข 0 นำหน้าหาย
        sh.getRange(sh.getLastRow(), stockCols_(sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 12)).getValues()[0]).barcode + 1).setNumberFormat('@').setValue(barcode);
      }

      const tx = {
        id: nextId, date: finalTxDate, type: form.type, category: form.category || '',
        company: form.company || '', itemName: String(form.itemName || '').trim(),
        expireDate: finalExp, recorder: form.recorder || '-', qty: qty, hn: hnValue, barcode: barcode
      };
      if (form.type === 'ใช้' && qty) {
        const u = cacheGet_('usage');
        if (u) { u.push([finalTxDate, tx.itemName, tx.company, tx.category, qty, hnValue]); cachePut_('usage', u, TTL.data); }
      }
      const inv = cacheGet_('inv');
      if (!inv) return { success: true, reload: true };
      const item = applyTxToInventory_(inv, tx);
      cachePut_('inv', inv, TTL.data);
      return { success: true, item: item, tx: tx };
    });
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// ==========================================
// Helper & Utilities
// ==========================================
function getMinutesDiff(startTime, endTime) {
  try {
    if (!startTime || !endTime) return 0;
    const s = String(startTime).trim().split(':');
    const e = String(endTime).trim().split(':');
    const sMin = parseInt(s[0], 10) * 60 + parseInt(s[1], 10);
    let eMin = parseInt(e[0], 10) * 60 + parseInt(e[1], 10);
    if (eMin < sMin) eMin += 24 * 60;
    return eMin - sMin;
  } catch (err) {
    return 0;
  }
}

function calcTimeClassCode(incisionTime, closeTime) {
  if (!incisionTime || !closeTime) return '';
  const m = getMinutesDiff(incisionTime, closeTime);
  if (m >= 1 && m <= 59) return '1';
  if (m >= 60 && m <= 89) return '2';   // เดิม > 60 ทำให้ 60 นาทีพอดีไม่ได้รหัส
  if (m >= 90 && m <= 149) return '3';
  if (m >= 150) return '4';
  return '';
}

// ลำดับอาร์กิวเมนต์: operation, timeIn, punctureTime
function calcTimeMTMinutes(operation, timeIn, punctureTime) {
  const isMT = operation && String(operation).toLowerCase().includes('mechanical thrombectomy');
  if (!isMT || !timeIn || !punctureTime) return '';
  const diff = getMinutesDiff(timeIn, punctureTime);
  return diff > 0 ? diff + ' นาที' : '';
}

function formatDateCE(val) {
  if (!val) return '';
  if (val instanceof Date) {
    const d = String(val.getDate()).padStart(2, '0');
    const m = String(val.getMonth() + 1).padStart(2, '0');
    let y = val.getFullYear();
    if (y > 2400) y -= 543;
    return d + '/' + m + '/' + y;
  }
  return normalizeDateCE(String(val).trim());
}

function normalizeDateCE(dStr) {
  if (!dStr || dStr === '-') return '';
  const s = String(dStr).trim();
  if (s.includes('/')) {
    const p = s.split('/');
    if (p.length === 3) {
      let y = parseInt(p[2], 10);
      if (y > 2400) y -= 543;
      return p[0].padStart(2, '0') + '/' + p[1].padStart(2, '0') + '/' + y;
    }
  }
  if (s.includes('-')) {
    const p = s.split('-');
    if (p.length === 3) {
      let y = parseInt(p[0], 10);
      if (y > 2400) y -= 543;
      return p[2].padStart(2, '0') + '/' + p[1].padStart(2, '0') + '/' + y;
    }
  }
  return s;
}

function initCaseSheet(ss) {
  const sheet = ss.insertSheet(PATIENT_SHEET);
  const headers = [
    'ID', 'วัน-เดือน-ปี (ที่ทำหัตถการ)', 'วัน-เดือน-ปี (ที่จองทำหัตถการ)', 'HN', 'เพศ',
    'ชื่อ-สกุล', 'อายุ', 'สิทธิในการรักษา',
    'Dx.', 'Operation', 'Operation ตอนจอง', 'Wound Class', 'รูปแบบการดมยา', 'สถานะ', 'สถานะปัจจุบัน',
    'mTici',
    'ASA class', 'Anesthetist', 'Scrub', 'Circulation', 'นักรังสีการแพทย์', 'เวลามาถึง รพ.ระยอง',
    'Time In (เวลาเข้าห้องผ่าตัด) MT', 'Incision Time/ Puncture Time (MT) (in 30 min)', 'Close Time (เวลาเสร็จการผ่าตัด)',
    'SFT เคสจากไหน', 'Time MT', 'Time class (ระยะเวลาทั้งหมด)', 'bleed / hematoma บริเวณ puncture site',
    'Complication', 'Post complication', 'ปริมาณรังสีที่ผู้ป่วยได้รับ (mGy)', 'ปริมาณ contrast ที่ได้รับ (ml)',
    'แพ้สารทึบรังสี', 'รูปแบบเคส', 'ความสำเร็จ', 'เวลาตามเปล', 'เวลาเปลรับคนไข้', 'เวลาคนไข้ถึง', 'หมายเหตุ'
  ];
  sheet.appendRow(headers);
  sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#EDE8FF');
  return sheet;
}

// ==========================================
// แคช: อุ่นอัตโนมัติ
// ==========================================
function warmCache() {
  loadCasesAll_();
  getOptions_();
  getInventoryData();
  loadUsageAll_();
  if (!cacheGet_('pidx')) refreshPatientIndex_();
}

// รันครั้งเดียวเพื่อตั้ง trigger อุ่นแคชทุก 5 นาที
function installWarmTrigger() {
  ScriptApp.getProjectTriggers().forEach(t => {
    if (t.getHandlerFunction() === 'warmCache') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('warmCache').timeBased().everyMinutes(5).create();
}

// ==========================================
// ล้างแคชเมื่อมีคนแก้/ลบข้อมูลในชีตโดยตรง
// ==========================================
function clearAllCache() {
  ['opts', 'staff', 'cases', 'inv', 'usage', 'pidx', 'prices'].forEach(cacheDel_);
  Logger.log('ล้างแคชแล้ว');
}

// ตรวจชื่อแท็บ/ตัวเลือกที่อ่านได้จากแท็บ Choice (ใช้ไล่ปัญหา)
function checkChoice() {
  const ss = SpreadsheetApp.openById(SETTING_FILE_ID);
  Logger.log('ชื่อแท็บทั้งหมด: ' + ss.getSheets().map(s => '[' + s.getName() + ']').join(' '));
  clearAllCache();
  Logger.log('Operation ที่อ่านได้: ' + JSON.stringify(buildOptions_().operations));
}

// ทำงานเองเมื่อมีคนแก้/แทรก/ลบแถวในชีตทั้ง 3 ไฟล์ (การเขียนจากเว็บเองไม่ทำให้ตัวนี้ทำงาน)
// หมายเหตุ: ชื่อห้ามลงท้ายด้วย _ เพราะฟังก์ชัน private ใช้เป็น trigger ไม่ได้ (แคชจะไม่ถูกล้างเมื่อแก้ชีตด้วยมือ)
function onSheetChanged(e) {
  try {
    const id = e && e.source ? e.source.getId() : '';
    if (id === PATIENT_FILE_ID) ['cases', 'pidx'].forEach(cacheDel_);
    else if (id === STOCK_FILE_ID) ['inv', 'usage', 'prices'].forEach(cacheDel_);
    else if (id === SETTING_FILE_ID) ['opts', 'staff', 'inv', 'prices'].forEach(cacheDel_);
    else clearAllCache();
  } catch (err) {
    clearAllCache();
  }
}

// รันครั้งเดียว: ตั้ง trigger ให้ล้างแคชอัตโนมัติเมื่อมีการแก้ชีตด้วยมือ
function installSheetTriggers() {
  ScriptApp.getProjectTriggers().forEach(t => {
    const h = t.getHandlerFunction();
    if (h === 'onSheetChanged' || h === 'onSheetChanged_') ScriptApp.deleteTrigger(t);
  });
  [PATIENT_FILE_ID, STOCK_FILE_ID, SETTING_FILE_ID].forEach(id => {
    const ss = SpreadsheetApp.openById(id);
    ScriptApp.newTrigger('onSheetChanged').forSpreadsheet(ss).onEdit().create();
    ScriptApp.newTrigger('onSheetChanged').forSpreadsheet(ss).onChange().create(); // ครอบคลุมการลบ/แทรกแถว
  });
  clearAllCache();
}

// ==========================================
// LINE Messaging (Token / Group ID เก็บใน Script Properties)
// ==========================================
// ชื่อผู้ป่วยตามด้วยอายุ เช่น "สมชาย ใจดี (65 ปี)" ถ้าไม่มีอายุจะแสดงแค่ชื่อ
function nameWithAge_(name, age) {
  const n = name || '-';
  return age ? n + ' (' + age + ' ปี)' : n;
}

// LINE_GROUP_ID ใส่ได้หลายกลุ่ม คั่นด้วยเครื่องหมายจุลภาค เช่น Cxxxx,Cyyyy
// groupProp = ชื่อ Property ของกลุ่มที่ต้องการ (ไม่ระบุ/ไม่ได้ตั้ง = ใช้ LINE_GROUP_ID)
function getLineConfig_(groupProp) {
  const p = PropertiesService.getScriptProperties();
  const raw = (groupProp && p.getProperty(groupProp)) || p.getProperty('LINE_GROUP_ID') || '';
  return {
    token: (p.getProperty('LINE_TOKEN') || '').trim(),
    groupIds: raw.split(',').map(x => x.trim()).filter(Boolean)
  };
}

// เก็บข้อความรอส่ง แล้วให้หน้าเว็บสั่งส่งแบบไม่ต้องรอ (ผู้ใช้ไม่ต้องรอ LINE ตอบกลับ)
function stashNotify_(msg) {
  const id = Utilities.getUuid();
  CacheService.getScriptCache().put('ntf_' + id, msg, 600);
  return id;
}

function sendPendingNotify(id) {
  const c = CacheService.getScriptCache();
  const msg = c.get('ntf_' + id);
  if (!msg) return { sent: false };
  c.remove('ntf_' + id);
  pushMessageToGroup(msg);
  return { sent: true };
}

// ==========================================
// สรุปคิวที่จองไว้ ส่งเข้ากลุ่ม LINE ทีเดียว
// ==========================================
// รวมเคสที่ "จองวันนั้นและยังรอทำ" เป็นข้อความเดียว (ยาวเกิน ~4,500 ตัวอักษรจะแบ่งเป็นหลายข้อความในการส่งครั้งเดียว)
function buildQueueMessages_(dateStr) {
  const list = loadCasesAll_()
    .filter(c => normalizeDateCE(c.bookDate) === dateStr && !String(c.status || '').startsWith('ทำแล้ว'))
    .sort((a, b) => Number(a.id) - Number(b.id));
  if (!list.length) return { count: 0, messages: [] };

  const head = '📅 คิวหัตถการวันที่ ' + dateStr + ' (' + list.length + ' เคส)';
  const blocks = list.map((c, i) =>
    (i + 1) + '. ' + nameWithAge_(c.name, c.age) + ' | HN ' + (c.hn || '-') + '\n' +
    '   หัตถการ: ' + (c.operation || '-') + '\n' +
    '   Types of anesthesia: ' + (c.admitAnesthesia || '-') + '\n' +
    '   Dx: ' + (c.dx || '-') + '\n' +
    '   ' + [c.caseType, c.note ? 'หมายเหตุ: ' + c.note : ''].filter(Boolean).join(' | '));

  const messages = [];
  let cur = head;
  blocks.forEach(b => {
    if ((cur + '\n\n' + b).length > 4500) { messages.push(cur); cur = '(ต่อ) คิววันที่ ' + dateStr + '\n\n' + b; }
    else cur += '\n\n' + b;
  });
  messages.push(cur);
  return { count: list.length, messages: messages };
}

// เรียกจากปุ่มในหน้าปฏิทิน
function sendQueueSummary(dateStr) {
  try {
    const date = normalizeDateCE(dateStr) || formatDateCE(new Date());
    const cache = CacheService.getScriptCache();
    if (cache.get('qsum_' + date)) return { success: false, error: 'เพิ่งส่งสรุปคิววันนี้ไปแล้ว กรุณารอสักครู่ก่อนส่งซ้ำ' };
    const r = buildQueueMessages_(date);
    if (!r.count) return { success: false, error: 'ไม่มีคิวที่รอรับบริการในวันที่ ' + date };
    const sent = pushMessageToGroup(r.messages, 'LINE_GROUP_ID_QUEUE');
    if (!sent.ok) return { success: false, error: sent.error };
    cache.put('qsum_' + date, '1', 60);
    return { success: true, count: r.count };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// ส่งข้อความเข้าทุกกลุ่มที่ตั้งไว้ คืนค่า {ok, error}
function pushMessageToGroup(message, groupProp) {
  const cfg = getLineConfig_(groupProp);
  if (!cfg.token || !cfg.groupIds.length) {
    return { ok: false, error: 'ยังไม่ได้ตั้ง LINE_TOKEN / LINE_GROUP_ID' };
  }
  try {
    const msgs = [].concat(message).slice(0, 5).map(t => ({ type: 'text', text: t }));
    const reqs = cfg.groupIds.map(id => ({
      url: 'https://api.line.me/v2/bot/message/push',
      method: 'post',
      muteHttpExceptions: true,
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.token },
      payload: JSON.stringify({ to: id, messages: msgs })
    }));
    const results = UrlFetchApp.fetchAll(reqs);
    const errors = [];
    results.forEach((res, i) => {
      if (res.getResponseCode() !== 200) errors.push('กลุ่ม ' + cfg.groupIds[i] + ' → LINE ตอบ ' + res.getResponseCode() + ': ' + res.getContentText());
    });
    if (errors.length) {
      console.error(errors.join('\n'));
      return { ok: false, error: errors.join('\n') };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

// ตรวจการเชื่อม LINE โดยไม่ส่งข้อความเข้ากลุ่ม (กด Run แล้วดูผลที่ Execution log)
function checkLine() {
  const p = PropertiesService.getScriptProperties();
  const token = (p.getProperty('LINE_TOKEN') || '').trim();
  if (!token) { console.log('❌ ยังไม่ได้ตั้ง LINE_TOKEN'); return; }
  const get = path => UrlFetchApp.fetch('https://api.line.me' + path, {
    headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true });

  // 1) Token ใช้ได้ไหม
  const bot = get('/v2/bot/info');
  if (bot.getResponseCode() !== 200) { console.log('❌ Token ใช้ไม่ได้: ' + bot.getContentText()); return; }
  console.log('✅ Token ใช้ได้ บอทชื่อ: ' + JSON.parse(bot.getContentText()).displayName);

  // 2) บอทยังอยู่ในกลุ่มที่ตั้งไว้ไหม
  ['LINE_GROUP_ID', 'LINE_GROUP_ID_QUEUE'].forEach(k => {
    const ids = String(p.getProperty(k) || '').split(',').map(x => x.trim()).filter(Boolean);
    if (!ids.length) { console.log('— ' + k + ': ไม่ได้ตั้ง' + (k === 'LINE_GROUP_ID_QUEUE' ? ' (สรุปคิวจะส่งเข้า LINE_GROUP_ID แทน)' : '')); return; }
    ids.forEach(id => {
      const r = get('/v2/bot/group/' + encodeURIComponent(id) + '/summary');
      console.log(r.getResponseCode() === 200
        ? '✅ ' + k + ' → บอทอยู่ในกลุ่ม "' + JSON.parse(r.getContentText()).groupName + '"'
        : '❌ ' + k + ' ' + id + ' → ' + r.getContentText());
    });
  });

  // 3) โควตาข้อความเดือนนี้
  const q = get('/v2/bot/message/quota'), u = get('/v2/bot/message/quota/consumption');
  if (q.getResponseCode() === 200 && u.getResponseCode() === 200) {
    const qq = JSON.parse(q.getContentText()), uu = JSON.parse(u.getContentText());
    console.log('📊 ส่งไปแล้วเดือนนี้ ' + uu.totalUsage + (qq.type === 'limited' ? ' / ' + qq.value + ' ข้อความ' : ' (ไม่จำกัด)'));
  }

  // 4) ตัวอย่างข้อความสรุปคิวพรุ่งนี้ (แค่แสดง ไม่ส่ง)
  const d = new Date(); d.setDate(d.getDate() + 1);
  const date = formatDateCE(d);
  const m = buildQueueMessages_(date);
  console.log('📝 ตัวอย่างสรุปคิววันที่ ' + date + ' (' + m.count + ' เคส):\n' + (m.messages.join('\n---\n') || '(ไม่มีคิว)'));
}

// ส่งข้อความทดสอบเข้ากลุ่มจริง (ข้อความจะเข้ากลุ่ม LINE_GROUP_ID)
function testLine() {
  Logger.log(JSON.stringify(pushMessageToGroup('ทดสอบข้อความจากระบบ')));
}

function doPost(e) {
  try {
    const event = JSON.parse(e.postData.contents).events[0];
    if (event && event.message && event.message.text === 'หาไอดีกลุ่ม') {
      const replyText = event.source.type === 'group'
        ? 'ไอดีของกลุ่มนี้คือ :\n' + event.source.groupId + '\n\nให้นำรหัสนี้ไปใส่ใน Script Properties ชื่อ LINE_GROUP_ID ได้เลยครับ!'
        : "คำสั่งนี้ใช้ได้เฉพาะใน 'กลุ่ม' เท่านั้นครับ";
      const cfg = getLineConfig_();
      UrlFetchApp.fetch('https://api.line.me/v2/bot/message/reply', {
        method: 'post',
        muteHttpExceptions: true,
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.token },
        payload: JSON.stringify({ replyToken: event.replyToken, messages: [{ type: 'text', text: replyText }] })
      });
    }
  } catch (error) {
    console.error(error);
  }
  return ContentService.createTextOutput('OK');
}

// ตรวจว่าระบบอ่านบาร์โค้ดจากชีตได้หรือไม่ (รันใน Apps Script แล้วดู Execution log)
function checkBarcodes() {
  const inv = buildInventory_();
  const items = inv.items || inv;
  let n = 0, sample = [];
  (items || []).forEach(it => {
    const b = it.barcodes || [];
    if (b.length) { n++; if (sample.length < 5) sample.push(it.name + ' => ' + b.join(', ')); }
  });
  const sh0 = getStockSheet_();
  const hdr = sh0.getRange(1, 1, 1, Math.max(sh0.getLastColumn(), 12)).getValues()[0];
  const c = stockCols_(hdr);
  console.log('ไฟล์: ' + sh0.getParent().getName() + ' / ชีต: ' + sh0.getName() + ' / แถว: ' + sh0.getLastRow());
  console.log('ชีตทั้งหมด: ' + sh0.getParent().getSheets().map(x => x.getName()).join(', '));
  console.log('หัวตาราง: ' + hdr.join(' | '));
  console.log('คอลัมน์ Barcode = ' + String.fromCharCode(65 + c.barcode) + ', Min Qty = ' + String.fromCharCode(65 + c.minQty));
  console.log('รายการที่มีบาร์โค้ด: ' + n);
  sample.forEach(s => console.log(s));
  console.log('buildInventory_ ผ่านแล้ว = โค้ดเวอร์ชันนี้อ่านบาร์โค้ดได้');
}

// ==========================================
// ส่งออกข้อมูลผู้รับบริการเป็นไฟล์ปีงบประมาณ แยกแท็บตามเดือน (ตั้งให้รันเองทุกคืนตี 1)
// - DB_Patient ยังเป็นที่บันทึกหลักของเว็บเหมือนเดิม ไฟล์ปีงบเป็น "สำเนา" ไว้ดู/ทำรายงาน
// - ไฟล์ปลายทางอยู่โฟลเดอร์เดียวกับ DB_Patient ชื่อ "ผู้รับบริการ ปีงบ 2570" แท็บ "ต.ค. 69" ... "ก.ย. 70"
// - ปีงบ = ต.ค. ถึง ก.ย. ใช้วันที่ทำหัตถการ (ยังไม่ทำ ใช้วันจอง)
// - แก้ข้อมูลในไฟล์ปีงบจะถูกเขียนทับในคืนถัดไป ให้แก้ผ่านเว็บหรือ DB_Patient เท่านั้น
// ==========================================
const EXPORT_PREFIX = 'ผู้รับบริการ ปีงบ ';
const FY_FOLDER_ID = 'ใส่ไอดีโฟลเดอร์ปีงบ'; // โฟลเดอร์ "ปีงบ" (ใน เข้ารับบริการ)
const TH_MONTH_SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const FY_MONTH_ORDER = [10, 11, 12, 1, 2, 3, 4, 5, 6, 7, 8, 9];

function exportFiscalYearFiles() {
  const filled = fillMissingTimes_();
  const sh = getPatientSheet_(false);
  if (!sh || sh.getLastRow() < 2) { console.log('ไม่มีข้อมูลใน DB_Patient'); return 'ไม่มีข้อมูล'; }
  const data = sh.getDataRange().getValues();
  const stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm');
  const header = data[0];

  // จัดกลุ่ม ปีงบ (พ.ศ.) -> เดือน -> แถว
  const groups = {};
  for (let i = 1; i < data.length; i++) {
    const r = data[i];
    if (!r[0] && !r[3]) continue;
    const p = String(formatDateCE(r[1]) || formatDateCE(r[2]) || '').split('/');
    if (p.length !== 3) continue;
    const m = Number(p[1]), y = Number(p[2]);
    if (!m || !y) continue;
    const fy = (m >= 10 ? y + 1 : y) + 543;
    const g = groups[fy] || (groups[fy] = {});
    (g[m] || (g[m] = [])).push(r);
  }

  const folder = DriveApp.getFolderById(FY_FOLDER_ID);
  const summary = [];
  Object.keys(groups).forEach(fy => {
    const ss = getOrCreateFyFile_(folder, EXPORT_PREFIX + fy);
    let total = 0;
    FY_MONTH_ORDER.forEach(m => {
      const rows = groups[fy][m];
      const name = TH_MONTH_SHORT[m - 1] + ' ' + String(m >= 10 ? fy - 1 : fy).slice(-2);
      let tab = ss.getSheetByName(name);
      if (!rows && !tab) return;
      if (!tab) tab = ss.insertSheet(name);
      tab.clearContents();
      // แถว 1 = ป้ายเตือน, แถว 2 = หัวตาราง, ข้อมูลเริ่มแถว 3
      tab.getRange(1, 1, 1, header.length).setBackground(null);
      tab.getRange(1, 1).setValue('⚠️ ไฟล์สำเนา แก้ข้อมูลที่เว็บ — อัปเดตอัตโนมัติจาก DB_Patient ทุกคืนตี 1 (ล่าสุด ' + stamp + ')')
        .setFontWeight('bold').setFontColor('#B91C1C');
      const out = [header].concat(rows || []);
      tab.getRange(2, 1, out.length, header.length).setValues(out);
      tab.getRange(2, 1, 1, header.length).setFontWeight('bold').setBackground('#EDE8FF');
      tab.setFrozenRows(2);
      protectReadOnly_(tab);
      total += (rows || []).length;
    });
    // เรียงแท็บ ต.ค. -> ก.ย. และลบแท็บว่างตั้งต้น
    let pos = 1;
    FY_MONTH_ORDER.forEach(m => {
      const t = ss.getSheetByName(TH_MONTH_SHORT[m - 1] + ' ' + String(m >= 10 ? fy - 1 : fy).slice(-2));
      if (t) { ss.setActiveSheet(t); ss.moveActiveSheet(pos++); }
    });
    const tmp = ss.getSheetByName('_tmp');
    if (tmp && ss.getSheets().length > 1) ss.deleteSheet(tmp);
    summary.push('ปีงบ ' + fy + ': ' + total + ' เคส');
  });
  console.log('ส่งออกเสร็จ → ' + summary.join(' | '));
  return (filled ? 'เติม Time class/MT ' + filled + ' แถว | ' : '') + summary.join(' | ');
}

// ล็อกแท็บให้แก้ไม่ได้ (เจ้าของ/สคริปต์ยังเขียนทับได้)
function protectReadOnly_(tab) {
  let p = tab.getProtections(SpreadsheetApp.ProtectionType.SHEET)[0];
  if (!p) p = tab.protect().setDescription('ไฟล์สำเนา แก้ข้อมูลที่เว็บ');
  p.setWarningOnly(false);
  // เจ้าของไฟล์ (บัญชีที่รันสคริปต์) แก้ได้เสมอ เอาคนอื่นออกทั้งหมด
  const eds = p.getEditors();
  if (eds.length) p.removeEditors(eds);
  if (p.canDomainEdit()) p.setDomainEdit(false);
}

// เรียกจากปุ่ม "อัปเดตไฟล์ปีงบ" ในหน้าเว็บ
function exportFiscalYearFilesNow() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return { success: false, error: 'มีการบันทึกหรืออัปเดตอยู่ กรุณาลองใหม่อีกครั้ง' };
  try {
    return { success: true, summary: exportFiscalYearFiles() || '' };
  } catch (err) {
    return { success: false, error: err.message };
  } finally {
    lock.releaseLock();
  }
}

function getOrCreateFyFile_(folder, name) {
  const it = folder.getFilesByName(name);
  while (it.hasNext()) {
    const f = it.next();
    if (f.getMimeType() === MimeType.GOOGLE_SHEETS && !f.isTrashed()) return SpreadsheetApp.open(f);
  }
  const ss = SpreadsheetApp.create(name);
  ss.setSpreadsheetTimeZone(Session.getScriptTimeZone());
  ss.getSheets()[0].setName('_tmp');
  DriveApp.getFileById(ss.getId()).moveTo(folder);
  return ss;
}

// รันครั้งเดียว: ตั้งให้ส่งออกเองทุกคืนประมาณตี 1
function installExportTrigger() {
  ScriptApp.getProjectTriggers().forEach(t => {
    if (t.getHandlerFunction() === 'exportFiscalYearFiles') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('exportFiscalYearFiles').timeBased().everyDays(1).atHour(1).create();
  exportFiscalYearFiles();
}


// ==========================================
// ย้ายคอลัมน์ DB_Patient (ครั้งเดียว) — รันเองจากหน้า Apps Script
//   AN "Operation ตอนจอง" -> K (ถัดจาก Operation)
//   ลบ "สรุปสถานะ" (เดิม O)
//   เพิ่ม "Post complication" ถัดจาก Complication
// สำรองแท็บเดิมไว้ก่อนทุกครั้ง
// ==========================================
function migrateCaseColumnsV2() {
  return withLock_(() => {
    const sh = getPatientSheet_(false);
    if (!sh) throw new Error('ไม่พบชีต DB_Patient');
    const hdr = () => sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(x => String(x).trim());
    let h = hdr();
    if (h[10] === 'Operation ตอนจอง') { console.log('ย้ายคอลัมน์ไปแล้ว ไม่ต้องทำซ้ำ'); return 'already'; }
    if (h[39] !== 'Operation ตอนจอง' || h[14] !== 'สรุปสถานะ' || h[29] !== 'Complication') {
      throw new Error('หัวคอลัมน์ไม่ตรงกับที่คาด ยกเลิก: K=' + h[10] + ' O=' + h[14] + ' AD=' + h[29] + ' AN=' + h[39]);
    }
    const ss = sh.getParent();
    const stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd_HHmm');
    sh.copyTo(ss).setName('สำรอง_DB_Patient_' + stamp);

    sh.moveColumns(sh.getRange('AN:AN'), 11);   // AN -> K
    sh.deleteColumn(16);                                          // สรุปสถานะ (O เดิม เลื่อนไปเป็น P)
    sh.insertColumnAfter(30);                                     // หลัง Complication (AD)
    sh.getRange(1, 31).setValue('Post complication').setFontWeight('bold');
    if (sh.getMaxColumns() < CASE_COLS) sh.insertColumnsAfter(sh.getMaxColumns(), CASE_COLS - sh.getMaxColumns());

    h = hdr();
    const ok = h[9] === 'Operation' && h[10] === 'Operation ตอนจอง' && h[29] === 'Complication' && h[30] === 'Post complication' && h[39] === 'หมายเหตุ';
    ['cases', 'pidx'].forEach(cacheDel_);
    console.log((ok ? 'ย้ายคอลัมน์เสร็จ' : 'ย้ายแล้วแต่หัวคอลัมน์ผิด ตรวจด้วย') + ' : ' + h.join(' | '));
    return ok ? 'ok' : 'check';
  });
}

// เติม Time MT / Time class ให้แถวที่วางข้อมูลเองในชีต (ไม่เขียนทับค่าที่มีอยู่แล้ว)
// รันอัตโนมัติก่อนสร้างไฟล์ปีงบทุกคืน และตอนกดปุ่ม "อัปเดตไฟล์ปีงบ"
function fillMissingTimes_() {
  const sh = getPatientSheet_(false);
  if (!sh || sh.getLastRow() < 2) return 0;
  const n = sh.getLastRow() - 1;
  const ops = sh.getRange(2, 10, n, 1).getDisplayValues();   // J Operation
  const t = sh.getRange(2, 23, n, 6).getDisplayValues();     // W..AB: Time in, Puncture, Close, SFT, Time MT, Time class
  let changed = 0;
  for (let i = 0; i < n; i++) {
    const timeIn = hhmm_(t[i][0]), punct = hhmm_(t[i][1]), close = hhmm_(t[i][2]);
    const mt = String(t[i][4]).trim(), cls = String(t[i][5]).trim();
    const newCls = cls || (punct && close ? calcTimeClassCode(punct, close) : '');
    const newMt = mt || calcTimeMTMinutes(ops[i][0], timeIn, punct);
    if (newCls !== cls || newMt !== mt) {
      sh.getRange(i + 2, 27, 1, 2).setValues([[newMt, newCls]]);
      changed++;
    }
  }
  if (changed) ['cases', 'pidx'].forEach(cacheDel_);
  console.log('เติม Time MT/Time class: ' + changed + ' แถว');
  return changed;
}

// แปลงเวลาที่วางเองให้เป็น "HH:mm" (รับ 14:30, 14:30:00, 14.30, 9:05)
function hhmm_(v) {
  const m = String(v || '').match(/(\d{1,2})[:.](\d{2})/);
  return m ? m[1].padStart(2, '0') + ':' + m[2] : '';
}


// ==========================================
// ตรวจข้อมูลซ้ำใน DB_Patient: วันที่ทำหัตถการ (B) + HN (D) ตรงกัน = ลงซ้ำ
//  - แถวหลัก (ข้อมูลครบที่สุดในกลุ่ม) = พื้นเขียว + โน้ตที่ช่อง ID
//  - แถวซ้ำ = พื้นส้ม + โน้ตบอกว่าซ้ำกับ ID ไหน
//  - ช่องที่แถวหลักว่าง แต่แถวซ้ำมีค่า -> คัดลอกมาเติมให้แถวหลัก (ไม่เขียนทับค่าที่มีอยู่)
//  - ไม่ลบแถวใด ๆ
// ==========================================
function markDuplicateCases() {
  return withLock_(() => {
    const sh = getPatientSheet_(false);
    const n = sh.getLastRow() - 1;
    if (n < 2) return 'ไม่มีข้อมูล';
    const width = CASE_COLS;
    const data = sh.getRange(2, 1, n, width).getValues();
    const hdr = sh.getRange(1, 1, 1, width).getValues()[0];
    const isBlank = v => v === '' || v === null || (typeof v === 'string' && !v.trim());
    const groups = {};
    data.forEach((r, i) => {
      const d = formatDateCE(r[1]);
      const hn = String(r[3] || '').replace(/\s/g, '');
      if (!d || !hn) return;
      (groups[d + '|' + hn] = groups[d + '|' + hn] || []).push(i);
    });
    const dups = Object.keys(groups).filter(k => groups[k].length > 1);
    const log = [];
    let filled = 0;
    dups.forEach(k => {
      const idx = groups[k];
      const score = i => data[i].filter(v => !isBlank(v)).length;
      const main = idx.slice().sort((a, b) => score(b) - score(a) || a - b)[0];
      const others = idx.filter(i => i !== main);
      const fills = [], conflicts = [];
      for (let c = 0; c < width; c++) {
        if (c === 0) continue;
        const vals = others.map(i => data[i][c]).filter(v => !isBlank(v));
        if (!vals.length) continue;
        if (isBlank(data[main][c])) {
          data[main][c] = vals[0];
          sh.getRange(main + 2, c + 1).setValue(vals[0]);
          fills.push(hdr[c]);
          filled++;
        } else if (vals.some(v => String(v).trim() !== String(data[main][c]).trim())) {
          conflicts.push(hdr[c]);
        }
      }
      const mainId = data[main][0];
      sh.getRange(main + 2, 1, 1, width).setBackground('#D9F2D0');
      sh.getRange(main + 2, 1).setNote('แถวหลัก (ซ้ำกับ ID ' + others.map(i => data[i][0]).join(', ') + ')' +
        (fills.length ? '\nเติมจากแถวซ้ำ: ' + fills.join(', ') : '') +
        (conflicts.length ? '\nค่าไม่ตรงกัน ตรวจด้วย: ' + conflicts.join(', ') : ''));
      others.forEach(i => {
        sh.getRange(i + 2, 1, 1, width).setBackground('#FCD9B6');
        sh.getRange(i + 2, 1).setNote('ข้อมูลซ้ำกับ ID ' + mainId + ' (แถว ' + (main + 2) + ') ตรวจแล้วลบแถวนี้ได้');
      });
      log.push(k.split('|')[0] + ' HN ' + k.split('|')[1] + ': หลัก=แถว ' + (main + 2) + ' ID ' + mainId +
        ' | ซ้ำ=แถว ' + others.map(i => (i + 2) + ' ID ' + data[i][0]).join(', ') +
        ' | เติม ' + fills.length + ' ช่อง' + (conflicts.length ? ' | ค่าไม่ตรง: ' + conflicts.join(', ') : ''));
    });
    if (filled) ['cases', 'pidx'].forEach(cacheDel_);
    console.log('พบข้อมูลซ้ำ ' + dups.length + ' กลุ่ม, เติมข้อมูล ' + filled + ' ช่อง');
    log.forEach(l => console.log(l));
    return dups.length;
  });
}


// ==========================================
// เทียบไฟล์ "ยอดผู้เข้ารับบริการ" (ต้นฉบับรายเดือน) กับ DB_Patient — อ่านอย่างเดียว ไม่แก้ข้อมูล
// ==========================================
const SOURCE_FILES_ = ['ใส่ไอดีไฟล์ต้นฉบับ'];

function compareSourceFiles() {
  const normH = s => String(s || '').toLowerCase().replace(/[\s.()\/\-:]/g, '');
  const normV = s => {
    let v = String(s == null ? '' : s).trim().replace(/\s*นาที$/, '');
    if (v === '-') return '';
    if (/^\d{1,2}[:.]\d{2}(:\d{2})?$/.test(v)) return hhmm_(v);
    v = v.toLowerCase().replace(/\s+/g, ' ').replace(/\s*,\s*/g, ',');
    if (/^-?\d+\.0+$/.test(v)) v = v.replace(/\.0+$/, '');
    return v;
  };
  const normD = s => {
    const t = String(s || '').trim();
    let m = t.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
    let d, mo, y;
    if (m) { d = +m[1]; mo = +m[2]; y = +m[3]; }
    else if ((m = t.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})$/))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else return '';
    if (y > 2400) y -= 543;
    return String(d).padStart(2, '0') + '/' + String(mo).padStart(2, '0') + '/' + y;
  };
  const normHN = s => String(s || '').replace(/\s/g, '').replace(/^0+/, '');

  // DB
  const sh = getPatientSheet_(false);
  const dbHdr = sh.getRange(1, 1, 1, CASE_COLS).getDisplayValues()[0];
  const db = sh.getRange(2, 1, sh.getLastRow() - 1, CASE_COLS).getDisplayValues();
  const dbMap = {};
  db.forEach((r, i) => {
    const k = normD(r[1]) + '|' + normHN(r[3]);
    if (!normD(r[1]) || !normHN(r[3])) return;
    (dbMap[k] = dbMap[k] || []).push(i);
  });
  const seen = {};

  SOURCE_FILES_.forEach(fid => {
    const ss = SpreadsheetApp.openById(fid);
    const out = [], missing = [], diffCount = {}, blankCount = {}, unmapped = {};
    let total = 0, matched = 0;
    let minD = null, maxD = null;
    ss.getSheets().forEach(tab => {
      const name = tab.getName();
      if (!/^(ม\.?ค|ก\.?พ|มี\.?ค|เม\.?ย|พ\.?ค|มิ\.?ย|ก\.?ค|ส\.?ค|ก\.?ย|ต\.?ค|พ\.?ย|ธ\.?ค)/.test(name.trim())) { out.push('ข้ามแท็บ ' + name); return; }
      const lr = tab.getLastRow(), lc = tab.getLastColumn();
      if (lr < 2 || lc < 3) return;
      const vals = tab.getRange(1, 1, lr, lc).getDisplayValues();
      const hRow = vals.slice(0, 8).findIndex(r => r.some(c => String(c).trim() === 'HN'));
      if (hRow < 0) { out.push('ข้ามแท็บ ' + name + ' (ไม่เจอหัวคอลัมน์ HN)'); return; }
      const hdr = vals[hRow];
      const iHN = hdr.findIndex(c => String(c).trim() === 'HN');
      const iD = hdr.findIndex(c => /วัน.*เดือน.*ปี/.test(c));
      // จับคู่หัวคอลัมน์ต้นฉบับ -> คอลัมน์ DB
      const map = hdr.map((h, j) => {
        const nh = normH(h);
        if (!nh || j === iHN || j === iD || /^ลำดับ/.test(String(h).trim())) return -1;
        let k = dbHdr.findIndex(x => normH(x) === nh);
        if (k < 0 && nh === normH('เวลารับคนไข้')) k = dbHdr.findIndex(x => normH(x) === normH('เวลาเปลรับคนไข้'));
        if (k < 0) k = dbHdr.findIndex(x => { const nx = normH(x); return nx.length >= 4 && nh.length >= 4 && (nx.startsWith(nh) || nh.startsWith(nx)); });
        if (k < 0) unmapped[String(h).trim()] = 1;
        return k;
      });
      for (let r = hRow + 1; r < vals.length; r++) {
        const row = vals[r];
        const hn = normHN(row[iHN]);
        if (!hn) continue;
        const d = normD(row[iD]);
        total++;
        if (d) {
          const p = d.split('/'), key = p[2] + p[1] + p[0];
          if (!minD || key < minD) minD = key;
          if (!maxD || key > maxD) maxD = key;
        }
        const k = d + '|' + hn;
        const used = (seen[k] = seen[k] || 0);
        const hits = dbMap[k] && dbMap[k].slice(used);
        if (!hits || !hits.length) { missing.push(name + ' แถว ' + (r + 1) + ': ' + (row[iD] || '(ไม่มีวันที่)') + ' HN ' + row[iHN]); continue; }
        matched++;
        seen[k]++;
        const dbr = db[hits[0]];
        map.forEach((c, j) => {
          if (c < 0) return;
          const sv = normV(row[j]), dv = normV(dbr[c]);
          if (!sv || sv === dv) return;
          if (!dv) { blankCount[dbHdr[c]] = (blankCount[dbHdr[c]] || 0) + 1; return; }
          diffCount[dbHdr[c]] = (diffCount[dbHdr[c]] || 0) + 1;
          if (out.length < 200) out.push('ไม่ตรง ' + name + ' แถว ' + (r + 1) + ' (' + d + ' HN ' + hn + ') ' + dbHdr[c] + ': ต้นฉบับ="' + row[j] + '" DB="' + dbr[c] + '"');
        });
      }
    });
    console.log('===== ' + ss.getName() + ' : ต้นฉบับ ' + total + ' เคส | เจอใน DB ' + matched + ' | ไม่มีใน DB ' + missing.length);
    console.log('ช่วงวันที่ต้นฉบับ: ' + minD + ' ถึง ' + maxD);
    console.log('DB ว่าง แต่ต้นฉบับมีค่า (จำนวนเคส): ' + JSON.stringify(blankCount));
    console.log('ค่าไม่ตรงกัน ทั้งสองฝั่งมีค่า (จำนวนเคส): ' + JSON.stringify(diffCount));
    console.log('หัวคอลัมน์ต้นฉบับที่จับคู่กับ DB ไม่ได้: ' + Object.keys(unmapped).join(' | '));
    missing.forEach(m => console.log('ไม่มีใน DB: ' + m));
    out.forEach(m => console.log(m));
  });

  // เคสใน DB ที่ไม่มีในไฟล์ต้นฉบับ
  const extra = Object.keys(dbMap).filter(k => (seen[k] || 0) < dbMap[k].length);
  console.log('===== เคสใน DB_Patient ที่ไม่มีในไฟล์ต้นฉบับ: ' + extra.length);
  extra.forEach(k => console.log('ไม่มีในต้นฉบับ: ' + k.replace('|', ' HN ') + ' (แถว ' + dbMap[k].map(i => i + 2).join(',') + ' ID ' + dbMap[k].map(i => db[i][0]).join(',') + ')'));
}


// ยกเลิกการมาร์กซ้ำของคู่ที่ไม่ได้ซ้ำจริง (คืนช่องที่เติมไป + ล้างสี/โน้ต)
function unmarkDuplicatePair(mainId, otherId) {
  return withLock_(() => {
    const sh = getPatientSheet_(false);
    const ids = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getDisplayValues().map(r => r[0]);
    const hdr = sh.getRange(1, 1, 1, CASE_COLS).getValues()[0].map(String);
    const rm = ids.indexOf(String(mainId)) + 2, ro = ids.indexOf(String(otherId)) + 2;
    if (rm < 2 || ro < 2) throw new Error('ไม่พบ ID');
    const note = sh.getRange(rm, 1).getNote();
    const mm = note.match(/เติมจากแถวซ้ำ: ([^\n]+)/);
    const cleared = [];
    if (mm) mm[1].split(', ').forEach(h => { const c = hdr.indexOf(h); if (c > 0) { sh.getRange(rm, c + 1).clearContent(); cleared.push(h); } });
    [rm, ro].forEach(r => { sh.getRange(r, 1, 1, CASE_COLS).setBackground(null); sh.getRange(r, 1).setNote(''); });
    ['cases', 'pidx'].forEach(cacheDel_);
    console.log('ยกเลิกมาร์ก แถว ' + rm + ' และ ' + ro + ' | คืนค่าว่างช่อง: ' + cleared.join(', '));
  });
}
function unmarkA41A43() { unmarkDuplicatePair('a41', 'a43'); }


// ==========================================
// ปรับ DB_Patient ให้ตรงกับไฟล์ต้นฉบับ (SOURCE_FILES_) — สำรองแท็บก่อนทุกครั้ง
//  1) ลบแถวซ้ำที่มั่นใจ: เคสเดียวกัน (วันทำ+HN) อยู่ในไฟล์ต้นฉบับ 1 เคส แต่ใน DB มีหลายแถว -> เก็บแถวที่ข้อมูลครบสุด
//  2) ช่องที่ DB ว่าง แต่ต้นฉบับมีค่า -> เติม
//  3) เวลาที่เพี้ยนตอนวาง (เช่น 8.24 กลายเป็น 05:45) -> แก้ตามต้นฉบับ แล้วคำนวณ Time MT/Time class ใหม่
//  4) ค่าที่ไม่ตรงกันจริง -> พื้นแดง + โน้ตบอกค่าในต้นฉบับ (ไม่แก้ค่า)
// ==========================================
function reconcileWithSources() {
  return withLock_(() => {
    const sh = getPatientSheet_(false);
    const ss = sh.getParent();
    const stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd_HHmm');
    sh.copyTo(ss).setName('สำรอง_ก่อนเทียบต้นฉบับ_' + stamp);

    const normH = s => String(s || '').toLowerCase().replace(/[\s.()\/\-:]/g, '');
    const normD = s => {
      const t = String(s || '').trim();
      let m = t.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/), d, mo, y;
      if (m) { d = +m[1]; mo = +m[2]; y = +m[3]; }
      else if ((m = t.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})$/))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
      else return '';
      if (y > 2400) y -= 543;
      return String(d).padStart(2, '0') + '/' + String(mo).padStart(2, '0') + '/' + y;
    };
    const normHN = s => String(s || '').replace(/\s/g, '').replace(/^0+/, '');
    const blank = v => { const t = String(v == null ? '' : v).trim(); return !t || t === '-'; };
    // เวลา: "9:05", "16:04:00", "8.24", "17.5" (=17:50)
    const toHHmm = v => {
      const t = String(v || '').trim();
      let m = t.match(/^(\d{1,2}):(\d{2})(:\d{2})?$/);
      if (m) return m[1].padStart(2, '0') + ':' + m[2];
      m = t.match(/^(\d{1,2})\.(\d{1,2})$/);
      if (m && +m[1] < 24) return m[1].padStart(2, '0') + ':' + m[2].padEnd(2, '0');
      return '';
    };
    const normV = s => String(s == null ? '' : s).trim().replace(/\s*นาที$/, '').toLowerCase()
      .replace(/\s+/g, ' ').replace(/\s*,\s*/g, ',').replace(/^(-?\d+)\.0+$/, '$1');

    const TIME_COLS = [21, 22, 23, 24, 36, 37, 38];   // เวลามาถึง, Time in, Puncture, Close, เวลาตามเปล, เปลรับ, คนไข้ถึง
    const SKIP_COLS = [0, 1, 3, 26, 27];   // ID, วันทำ, HN, Time MT, Time class (คำนวณเอง)

    // ---------- อ่าน DB ----------
    const n = sh.getLastRow() - 1;
    const hdr = sh.getRange(1, 1, 1, CASE_COLS).getDisplayValues()[0];
    // ล้างมาร์กแดงจากรอบก่อน
    const bgAll = sh.getRange(2, 1, n, CASE_COLS).getBackgrounds();
    bgAll.forEach((r, i) => r.forEach((b, c) => { if (String(b).toLowerCase() === '#f4a6a6') { const cell = sh.getRange(i + 2, c + 1); cell.setBackground(null); cell.setNote(''); } }));
    const db = sh.getRange(2, 1, n, CASE_COLS).getDisplayValues();
    const dbKeys = {};
    db.forEach((r, i) => {
      const d = normD(r[1]), hn = normHN(r[3]);
      if (d && hn) (dbKeys[d + '|' + hn] = dbKeys[d + '|' + hn] || []).push(i);
    });

    // ---------- อ่านต้นฉบับ ----------
    const src = {};            // key -> [{label, vals:{col:value}}]
    const perFile = {};        // key -> {fileId: count}
    SOURCE_FILES_.forEach(fid => {
      const sf = SpreadsheetApp.openById(fid);
      const fname = sf.getName().replace('ยอดผู้เข้ารับบริการ', '').trim();
      sf.getSheets().forEach(tab => {
        const name = tab.getName().trim();
        if (!/^(ม\.?ค|ก\.?พ|มี\.?ค|เม\.?ย|พ\.?ค|มิ\.?ย|ก\.?ค|ส\.?ค|ก\.?ย|ต\.?ค|พ\.?ย|ธ\.?ค)/.test(name)) return;
        const lr = tab.getLastRow(), lc = tab.getLastColumn();
        if (lr < 2 || lc < 3) return;
        const vals = tab.getRange(1, 1, lr, lc).getDisplayValues();
        const hRow = vals.slice(0, 8).findIndex(r => r.some(c => String(c).trim() === 'HN'));
        if (hRow < 0) return;
        const h = vals[hRow];
        const iHN = h.findIndex(c => String(c).trim() === 'HN');
        const iD = h.findIndex(c => /วัน.*เดือน.*ปี/.test(c));
        const map = h.map((x, j) => {
          const nh = normH(x);
          if (!nh || j === iHN || j === iD || /^ลำดับ/.test(String(x).trim())) return -1;
          let k = hdr.findIndex(y => normH(y) === nh);
          if (k < 0 && nh === normH('เวลารับคนไข้')) k = hdr.findIndex(y => normH(y) === normH('เวลาเปลรับคนไข้'));
          if (k < 0) k = hdr.findIndex(y => { const ny = normH(y); return ny.length >= 4 && nh.length >= 4 && (ny.startsWith(nh) || nh.startsWith(ny)); });
          return k;
        });
        for (let r = hRow + 1; r < vals.length; r++) {
          const hn = normHN(vals[r][iHN]);
          if (!hn) continue;
          const key = normD(vals[r][iD]) + '|' + hn;
          const rec = { label: fname + ' ' + name + ' แถว ' + (r + 1), vals: {} };
          map.forEach((c, j) => { if (c >= 0 && !blank(vals[r][j])) rec.vals[c] = vals[r][j]; });
          (src[key] = src[key] || []).push(rec);
          (perFile[key] = perFile[key] || {})[fid] = ((perFile[key] || {})[fid] || 0) + 1;
        }
      });
    });

    // ---------- เทียบทีละเคส ----------
    const writes = [], reds = [], toDelete = [], timeFixedRows = {}, cleanRows = [];
    const filledRows = {};
    let fillCount = 0, fixCount = 0;
    Object.keys(dbKeys).forEach(key => {
      const rows = dbKeys[key], recs = src[key];
      if (!recs) return;
      const real = Math.max.apply(null, Object.values(perFile[key]));   // จำนวนเคสจริงในไฟล์เดียว
      const filled = i => db[i].filter(v => !blank(v)).length;
      let keep = rows;
      if (rows.length > real) {
        keep = rows.slice().sort((a, b) => filled(b) - filled(a) || a - b).slice(0, real);
        rows.filter(i => keep.indexOf(i) < 0).forEach(i => toDelete.push(i));
        keep.forEach(i => cleanRows.push(i));
      } else if (rows.length > 1) {
        rows.forEach(i => cleanRows.push(i));   // ไม่ใช่ซ้ำ (เคสจริงหลายเคสในวันเดียว) -> ล้างมาร์กเขียว/ส้ม
      }
      keep.sort((a, b) => a - b);
      // จับคู่: เคสจริง 1 เคส -> ทุก record เทียบกับแถวเดียว / หลายเคส -> จับคู่ตามลำดับ
      keep.forEach((i, idx) => {
        const diff = (rec, ri) => Object.keys(rec.vals).filter(c => !blank(db[ri][c]) && normV(db[ri][c]) !== normV(rec.vals[c])).length;
        const best = rec => keep.slice().sort((a, b) => diff(rec, a) - diff(rec, b))[0];
        const myRecs = real === 1 ? recs : recs.filter(rec => best(rec) === i);
        const row = db[i];
        for (let c = 0; c < CASE_COLS; c++) {
          if (SKIP_COLS.indexOf(c) >= 0) continue;
          const isTime = TIME_COLS.indexOf(c) >= 0;
          const sv = myRecs.filter(r => r.vals[c] !== undefined).map(r => ({ label: r.label, v: r.vals[c] }));
          if (!sv.length) continue;
          const norm = v => isTime ? (toHHmm(v) || normV(v)) : normV(v);
          const distinct = sv.filter((x, j) => sv.findIndex(y => norm(y.v) === norm(x.v)) === j);
          const dv = row[c];
          const srcNote = () => 'ต้นฉบับ: ' + sv.map(x => x.v + ' (' + x.label + ')').join(' / ');
          if (blank(dv)) {
            const val = isTime ? (toHHmm(distinct[0].v) || distinct[0].v) : distinct[0].v;
            writes.push([i, c, val]); fillCount++; filledRows[i] = 1;
            if (c >= 22 && c <= 24) timeFixedRows[i] = 1;
            if (distinct.length > 1) reds.push([i, c, 'ต้นฉบับ 2 ไฟล์ไม่ตรงกัน เติมค่าแรกให้แล้ว\n' + srcNote()]);
            continue;
          }
          const same = distinct.every(x => norm(x.v) === (isTime ? (toHHmm(dv) || normV(dv)) : normV(dv)));
          if (same) { if (isTime && /^\d{1,2}\.\d{1,2}$/.test(String(dv).trim())) { writes.push([i, c, toHHmm(dv)]); fixCount++; } continue; }
          // เวลาเพี้ยนตอนวาง: เลขทศนิยม H.MM ถูกตีความเป็นเศษของวัน
          if (isTime) {
            // ค่าทศนิยม H.MM ในต้นฉบับ = ค่าจริง; ค่าอื่นที่เท่ากับ "เศษของวัน" ของมัน = เพี้ยนตอนวาง
            const toMin = w => { const t = String(w).trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/); return t ? (+t[1]) * 60 + (+t[2]) + (+(t[3] || 0)) / 60 : null; };
            const isFracOf = (w, x) => { const mm = toMin(w); return mm !== null && Math.abs((x - Math.floor(x)) * 1440 - mm) <= 1.5; };
            const cands = distinct.map(d => String(d.v).trim()).filter(v => /^\d{1,2}\.\d{1,2}$/.test(v));
            const others = distinct.map(d => d.v).concat([dv]);
            const good = cands.find(v => { const x = parseFloat(v); return others.every(w => toHHmm(w) === toHHmm(v) || isFracOf(w, x)); });
            if (good) {
              if (toHHmm(dv) !== toHHmm(good)) { writes.push([i, c, toHHmm(good)]); fixCount++; if (c >= 22 && c <= 24) timeFixedRows[i] = 1; }
              continue;
            }
          }
          reds.push([i, c, 'ค่าไม่ตรงกับต้นฉบับ (DB: ' + dv + ')\n' + srcNote()]);
        }
      });
    });

    // ---------- เขียน ----------
    writes.forEach(([i, c, v]) => sh.getRange(i + 2, c + 1).setValue(v));
    Object.keys(timeFixedRows).forEach(i => sh.getRange(+i + 2, 27, 1, 2).clearContent());   // ให้คำนวณ Time MT/Class ใหม่
    cleanRows.forEach(i => { sh.getRange(i + 2, 1, 1, CASE_COLS).setBackground(null); sh.getRange(i + 2, 1).setNote(''); });
    reds.forEach(([i, c, note]) => {
      const cell = sh.getRange(i + 2, c + 1);
      cell.setBackground('#F4A6A6');
      const old = cell.getNote();
      cell.setNote(old ? old + '\n' + note : note);
    });
    toDelete.sort((a, b) => b - a).forEach(i => sh.deleteRow(i + 2));
    ['cases', 'pidx'].forEach(cacheDel_);
    const recalc = fillMissingTimes_();

    console.log('ลบแถวซ้ำ ' + toDelete.length + ' แถว: ID ' + toDelete.map(i => db[i][0]).join(', '));
    console.log('เติมช่องว่างจากต้นฉบับ ' + fillCount + ' ช่อง | แก้เวลาที่เพี้ยน ' + fixCount + ' ช่อง | คำนวณ Time MT/Class ใหม่ ' + recalc + ' แถว');
    console.log('มาร์กแดง (ค่าไม่ตรงจริง) ' + reds.length + ' ช่อง');
    reds.forEach(([i, c, note]) => console.log('แดง ID ' + db[i][0] + ' ' + hdr[c] + ' | ' + note.replace(/\n/g, ' | ')));
    return { deleted: toDelete.length, filled: fillCount, fixed: fixCount, red: reds.length };
  });
}


// ==========================================
// กันคอลัมน์ DB_Patient ถูกย้าย
//  - setupHeaderGuard(): บันทึกหัวคอลัมน์ปัจจุบันเป็นแบบอ้างอิง + ล็อกแถว 1 (แก้ได้เฉพาะเจ้าของไฟล์/สคริปต์)
//    ถ้าตั้งใจเปลี่ยนคอลัมน์ในอนาคต ให้แก้โค้ดให้ตรงก่อน แล้วรันฟังก์ชันนี้ใหม่อีกครั้ง
//  - checkCaseHeaders_(): ทุกครั้งที่เปิดชีต ถ้าหัวคอลัมน์ไม่ตรงแบบอ้างอิง จะหยุดทำงาน ไม่เขียนข้อมูลผิดช่อง
// ==========================================
const HEADER_PROP = 'CASE_HEADERS';

function setupHeaderGuard() {
  const ss = SpreadsheetApp.openById(PATIENT_FILE_ID);
  const sh = ss.getSheetByName(PATIENT_SHEET);
  const hdr = sh.getRange(1, 1, 1, CASE_COLS).getDisplayValues()[0].map(h => String(h).trim());
  PropertiesService.getScriptProperties().setProperty(HEADER_PROP, JSON.stringify(hdr));
  const desc = 'ล็อกหัวคอลัมน์ (ห้ามย้าย/ลบ/แทรกคอลัมน์ — ระบบเว็บอ่านข้อมูลตามตำแหน่งคอลัมน์)';
  let p = sh.getProtections(SpreadsheetApp.ProtectionType.RANGE).filter(x => x.getDescription() === desc)[0];
  if (!p) p = sh.getRange(1, 1, 1, CASE_COLS).protect().setDescription(desc);
  p.setWarningOnly(false);
  const eds = p.getEditors();
  if (eds.length) p.removeEditors(eds);
  if (p.canDomainEdit()) p.setDomainEdit(false);
  console.log('บันทึกหัวคอลัมน์อ้างอิง ' + hdr.length + ' ช่อง และล็อกแถว 1 แล้ว | ผู้แก้ได้: ' + p.getEditors().map(e => e.getEmail()).join(', '));
}

function checkCaseHeaders_(sh) {
  const raw = PropertiesService.getScriptProperties().getProperty(HEADER_PROP);
  if (!raw) return;
  const exp = JSON.parse(raw);
  const cur = sh.getRange(1, 1, 1, CASE_COLS).getDisplayValues()[0].map(h => String(h).trim());
  const col = i => (i >= 26 ? String.fromCharCode(64 + Math.floor(i / 26)) : '') + String.fromCharCode(65 + (i % 26));
  const bad = exp.map((h, i) => h !== cur[i] ? col(i) + ' ต้องเป็น "' + h + '" แต่เจอ "' + cur[i] + '"' : '').filter(Boolean);
  if (bad.length) {
    throw new Error('คอลัมน์ใน DB_Patient ถูกย้ายหรือหัวคอลัมน์ถูกแก้ ระบบหยุดบันทึกเพื่อกันข้อมูลลงผิดช่อง กรุณาแก้กลับก่อน (' +
      bad.slice(0, 3).join(' | ') + (bad.length > 3 ? ' ...อีก ' + (bad.length - 3) + ' ช่อง' : '') + ')');
  }
}


// ล้างมาร์กแดง (ช่องที่ค่าไม่ตรงกับต้นฉบับ) ออกทั้งหมด — ไม่แก้ค่าในช่อง
function clearRedMarks() {
  const sh = getPatientSheet_(false);
  const n = sh.getLastRow() - 1;
  const bg = sh.getRange(2, 1, n, CASE_COLS).getBackgrounds();
  let cnt = 0;
  bg.forEach((r, i) => r.forEach((b, c) => {
    if (String(b).toLowerCase() === '#f4a6a6') { const cell = sh.getRange(i + 2, c + 1); cell.setBackground(null); cell.setNote(''); cnt++; }
  }));
  console.log('ล้างมาร์กแดง ' + cnt + ' ช่อง');
}


const OLD_PATIENT_FOLDER_ID = 'ใส่ไอดีโฟลเดอร์เก่า';
// ทิ้งโฟลเดอร์ "ผู้รับบริการ" เก่า (ว่าง) — ข้อมูลจริงอยู่ที่ เข้ารับบริการ
function trashOldPatientFolder() {
  const f = DriveApp.getFolderById(OLD_PATIENT_FOLDER_ID);
  const items = [];
  const fi = f.getFiles(); while (fi.hasNext()) { const x = fi.next(); items.push('ไฟล์: ' + x.getName() + ' (' + x.getMimeType() + ')'); }
  const fo = f.getFolders(); while (fo.hasNext()) items.push('โฟลเดอร์: ' + fo.next().getName());
  console.log('โฟลเดอร์ ' + f.getName() + ' trashed=' + f.isTrashed() + ' มี ' + items.length + ' รายการ: ' + items.join(' | '));
  if (items.some(x => x.indexOf('shortcut') < 0)) { console.log('ไม่ลบ เพราะยังมีไฟล์จริงอยู่ข้างใน'); return; }   // ทางลัด (shortcut) ลบได้ ไฟล์จริงไม่หาย
  f.setTrashed(true);
  console.log('ย้ายโฟลเดอร์ลงถังขยะแล้ว');
}
