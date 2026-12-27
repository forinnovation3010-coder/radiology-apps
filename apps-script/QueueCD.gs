/****************************************************************
 * ระบบคิว → แท็บ CD / Cloud (รับภาพจาก รพ. อื่นมาลงระบบ)
 * เก็บในชีต "CDCloud" ของไฟล์ "ข้อมูลระบบคิวตรวจ" (สร้างเองครั้งแรก)
 * รูปถ่ายเก็บในโฟลเดอร์ "รูป CD-Cloud" ข้างไฟล์ชีตคิว (ไม่แชร์สาธารณะ หน้าเว็บขอดูผ่านเซิร์ฟเวอร์)
 *
 * สถานะ
 *   CD   : รอคิว → กำลังลง → ภาพมีปัญหา กำลังตามภาพจาก รพ.ต้นทาง → ลงระบบเสร็จแล้ว (จดวันที่ + เวร, ระบุที่เก็บ) → คืนแล้ว
 *   Cloud: รอคิว → กำลังลง → ภาพมีปัญหา กำลังตามภาพจาก รพ.ต้นทาง → ลงระบบเสร็จแล้ว (จบ)
 *   CD มีจำนวนแผ่น · ตามหา CD ได้จาก HN/ชื่อ (ค้นทุกรายการ ไม่จำกัดวัน) เห็นสถานะ ที่เก็บ และประวัติ
 *   เปลี่ยนสถานะ/ที่เก็บได้ตลอด ทุกครั้งที่เปลี่ยนจะจดประวัติไว้
 * รายการที่เก็บ CD ตั้งในหน้า Admin (Settings → CD_LOCATIONS) + ที่เคยพิมพ์ใช้แล้ว
 ****************************************************************/
const QS_CD = 'CDCloud';
const CD_HEADERS = ['ID', 'วันที่รับ', 'ประเภท', 'HN', 'ชื่อ', 'รพ.ต้นทาง', 'สถานะ', 'ที่เก็บ', 'รูป (ไอดีไฟล์)',
                    'หมายเหตุ', 'อัปเดตล่าสุด', 'วันที่คืน', 'ประวัติ', 'จำนวนแผ่น', 'วันที่ลงเสร็จ', 'เวรที่ลงเสร็จ', 'คืนให้'];
const CDC = { ID:0, DATE:1, TYPE:2, HN:3, NAME:4, HOSP:5, STATUS:6, LOC:7, PHOTOS:8, NOTE:9, UPDATED:10, RETURNED:11, HIST:12,
              DISCS:13, DONEDATE:14, DONESHIFT:15, RETTO:16 };
const CD_ST = { WAIT: 'รอคิว', LOADING: 'กำลังลง', CHASE: 'ภาพมีปัญหา กำลังตามภาพจาก รพ.ต้นทาง',
                DONE: 'ลงระบบเสร็จแล้ว', RETURNED: 'คืนแล้ว' };
// ชื่อสถานะแบบเดิม → แบบใหม่
const CD_OLD = { 'กำลังรอคิว': CD_ST.WAIT, 'กำลังลงระบบ': CD_ST.LOADING, 'กำลังตามภาพจาก รพ.ต้นสังกัด': CD_ST.CHASE,
                 'เสร็จ [ยังไม่คืน]': CD_ST.DONE, 'เสร็จ [คืนแล้ว]': CD_ST.RETURNED, 'เสร็จ': CD_ST.DONE };
const CD_FLOW = {
  CD:    [CD_ST.WAIT, CD_ST.LOADING, CD_ST.CHASE, CD_ST.DONE, CD_ST.RETURNED],
  Cloud: [CD_ST.WAIT, CD_ST.LOADING, CD_ST.CHASE, CD_ST.DONE]
};
const CD_FINAL_OF = { CD: [CD_ST.RETURNED], Cloud: [CD_ST.DONE] };
const cdIsFinal_ = r => (CD_FINAL_OF[r.type] || []).indexOf(r.status) > -1;
const CD_SHIFTS = ['เช้า', 'บ่าย', 'ดึก'];
// เวรตามเวลาตอนนี้ (เวรเปลี่ยนตอน xx:30): 08:30–16:30 เช้า · 16:30–00:30 บ่าย · 00:30–08:30 ดึก
function cdShiftNow_(d) {
  const m = Number(Utilities.formatDate(d || new Date(), Q_TZ, 'H')) * 60 + Number(Utilities.formatDate(d || new Date(), Q_TZ, 'm'));
  return m >= 510 && m < 990 ? 'เช้า' : (m >= 990 || m < 30) ? 'บ่าย' : 'ดึก';
}
const CD_PHOTO_MAX = 8;

function cdSheet_() {
  const ss = qss_();
  let sh = ss.getSheetByName(QS_CD);
  if (!sh) {
    sh = ss.insertSheet(QS_CD);
    sh.getRange(1, 1, 1, CD_HEADERS.length).setValues([CD_HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange('A:Q').setNumberFormat('@');
  } else if (sh.getLastColumn() < CD_HEADERS.length) {   // ชีตเดิม → เติมหัวคอลัมน์ใหม่
    sh.getRange(1, 1, 1, CD_HEADERS.length).setValues([CD_HEADERS]).setFontWeight('bold');
    sh.getRange(1, 14, sh.getMaxRows(), CD_HEADERS.length - 13).setNumberFormat('@');
  }
  return sh;
}

function cdRows_(sh) {
  sh = sh || cdSheet_();
  const last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, CD_HEADERS.length).getValues().map((r, i) => ({
    row: i + 2, id: String(r[CDC.ID]), date: String(r[CDC.DATE]), type: String(r[CDC.TYPE]) === 'Cloud' ? 'Cloud' : 'CD',
    hn: String(r[CDC.HN]), name: String(r[CDC.NAME]), hospital: String(r[CDC.HOSP]), status: CD_OLD[String(r[CDC.STATUS])] || String(r[CDC.STATUS]),
    discs: Number(r[CDC.DISCS]) || 0, doneDate: String(r[CDC.DONEDATE] || ''), doneShift: String(r[CDC.DONESHIFT] || ''), returnedTo: String(r[CDC.RETTO] || ''),
    location: String(r[CDC.LOC]), photos: cdJson_(r[CDC.PHOTOS]), note: String(r[CDC.NOTE]),
    updated: String(r[CDC.UPDATED]), returned: String(r[CDC.RETURNED]), history: cdJson_(r[CDC.HIST])
  })).filter(x => x.id);
}
function cdJson_(v) { try { const a = JSON.parse(v || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
const cdNow_ = () => Utilities.formatDate(new Date(), Q_TZ, 'yyyy-MM-dd HH:mm');
const cdClean_ = (v, n) => String(v == null ? '' : v).trim().slice(0, n || 200);

function cdFind_(rows, id) {
  const r = rows.filter(x => x.id === String(id))[0];
  if (!r) throw new Error('ไม่พบรายการนี้ (อาจถูกลบไปแล้ว) กรุณาโหลดใหม่');
  return r;
}

// เขียนทั้งแถวกลับลงชีต
function cdWrite_(sh, r) {
  const v = [];
  v[CDC.ID] = r.id; v[CDC.DATE] = r.date; v[CDC.TYPE] = r.type; v[CDC.HN] = r.hn; v[CDC.NAME] = r.name;
  v[CDC.HOSP] = r.hospital; v[CDC.STATUS] = r.status; v[CDC.LOC] = r.location; v[CDC.PHOTOS] = JSON.stringify(r.photos || []);
  v[CDC.NOTE] = r.note; v[CDC.UPDATED] = r.updated; v[CDC.RETURNED] = r.returned; v[CDC.HIST] = JSON.stringify((r.history || []).slice(-30));
  v[CDC.DISCS] = r.type === 'CD' && r.discs ? String(r.discs) : ''; v[CDC.DONEDATE] = r.doneDate || ''; v[CDC.DONESHIFT] = r.doneShift || ''; v[CDC.RETTO] = r.returnedTo || '';
  sh.getRange(r.row, 1, 1, CD_HEADERS.length).setNumberFormat('@').setValues([v]);
}

function cdPublic_(r) {
  return { id: r.id, date: r.date, type: r.type, hn: r.hn, name: r.name, hospital: r.hospital, status: r.status,
           location: r.location, photos: (r.photos || []).length, note: r.note, updated: r.updated, returned: r.returned,
           discs: r.discs, doneDate: r.doneDate, doneShift: r.doneShift, returnedTo: r.returnedTo, final: cdIsFinal_(r),
           history: (r.history || []).slice(-15).map(h => Object.assign({}, h, { s: CD_OLD[h.s] || h.s })) };
}

function cdLocations_(rows) {
  const set = String(qSettings_().CD_LOCATIONS || '').split(/[,\n]+/).map(s => s.trim()).filter(Boolean);
  rows.forEach(r => { if (r.location && set.indexOf(r.location) < 0) set.push(r.location); });
  return set;
}

/* ---------------- เรียกจากหน้าเว็บ ---------------- */

/** ข้อมูลตั้งต้น: สถานะ, ที่เก็บ, รพ. ที่เคยใช้ */
function cdInit(pin) {
  qCheckPin_(pin);
  const rows = cdRows_();
  const hosp = [];
  rows.forEach(r => { if (r.hospital && hosp.indexOf(r.hospital) < 0) hosp.push(r.hospital); });
  return { flow: CD_FLOW, finalOf: CD_FINAL_OF, done: CD_ST.DONE, returned: CD_ST.RETURNED, shifts: CD_SHIFTS, shiftNow: cdShiftNow_(),
           today: cdNow_().slice(0, 10), locations: cdLocations_(rows), hospitals: hosp.slice(-200) };
}

/** รายการ: mode 'active' = ยังไม่จบ (รวม CD ลงเสร็จแต่ยังไม่คืน), 'done' = จบแล้ว 90 วันล่าสุด, 'find' = ตามหา (ค้นทุกรายการ ต้องมีคำค้น) */
function cdList(pin, mode, q) {
  qCheckPin_(pin);
  const rows = cdRows_();
  const text = cdClean_(q, 60).toLowerCase();
  const since = Utilities.formatDate(new Date(Date.now() - 90 * 86400000), Q_TZ, 'yyyy-MM-dd');
  const isDone = cdIsFinal_;
  if (mode === 'find') {
    if (!text) return { items: [], total: 0, counts: {}, locations: cdLocations_(rows) };
    const hit = rows.filter(r => [r.hn, r.name, r.id, r.location, r.hospital].join(' ').toLowerCase().indexOf(text) > -1)
      .sort((a, b) => (b.updated > a.updated ? 1 : -1));
    return { items: hit.slice(0, 50).map(cdPublic_), total: hit.length, counts: {}, locations: cdLocations_(rows) };
  }
  const counts = {};
  rows.filter(r => !isDone(r)).forEach(r => counts[r.status] = (counts[r.status] || 0) + 1);
  let list = rows.filter(r => mode === 'done' ? (isDone(r) && r.updated.slice(0, 10) >= since) : !isDone(r));
  if (text) list = list.filter(r => [r.hn, r.name, r.hospital, r.location, r.note, r.id].join(' ').toLowerCase().indexOf(text) > -1);
  list.sort((a, b) => mode === 'done' ? (b.updated > a.updated ? 1 : -1) : (a.date > b.date ? 1 : a.date < b.date ? -1 : (a.id > b.id ? 1 : -1)));
  return { items: list.slice(0, 300).map(cdPublic_), total: list.length, counts: counts, locations: cdLocations_(rows) };
}

/** รับเรื่องใหม่ หรือแก้ข้อมูลทั่วไป (ไม่รวมสถานะ/ที่เก็บ) — d.id ว่าง = เพิ่มใหม่ */
function cdSave(pin, d) {
  qCheckPin_(pin);
  d = d || {};
  const type = d.type === 'Cloud' ? 'Cloud' : 'CD';
  const name = cdClean_(d.name, 120), hn = cdClean_(d.hn, 30).replace(/^'/, '');
  if (!name && !hn) throw new Error('กรุณาใส่ HN หรือชื่อผู้ป่วย');
  return qLock_(() => {
    const sh = cdSheet_(), rows = cdRows_(sh), now = cdNow_();
    if (d.id) {
      const r = cdFind_(rows, d.id);
      if (r.type !== type && cdIsFinal_({ type: r.type, status: r.status }) && CD_FLOW[type].indexOf(r.status) < 0) r.status = CD_ST.DONE;
      Object.assign(r, { type: type, hn: hn, name: name, hospital: cdClean_(d.hospital, 120), note: cdClean_(d.note, 500), updated: now,
                         discs: type === 'CD' ? cdDiscs_(d.discs) : 0 });
      if (r.type === 'Cloud') r.location = '';
      r.history.push({ t: now, s: 'แก้ข้อมูล' });
      cdWrite_(sh, r);
      return { item: cdPublic_(r) };
    }
    const prefix = Utilities.formatDate(new Date(), Q_TZ, 'yyMMdd') + '-';
    const n = rows.filter(r => r.id.indexOf(prefix) === 0).length + 1;
    const r = { row: sh.getLastRow() + 1, id: prefix + String(n).padStart(2, '0'), date: now.slice(0, 10), type: type, hn: hn, name: name,
                hospital: cdClean_(d.hospital, 120), status: CD_ST.WAIT, location: type === 'CD' ? cdClean_(d.location, 80) : '', photos: [],
                note: cdClean_(d.note, 500), updated: now, returned: '', discs: type === 'CD' ? cdDiscs_(d.discs) : 0,
                doneDate: '', doneShift: '', returnedTo: '',
                history: [{ t: now, s: CD_ST.WAIT, loc: type === 'CD' && d.location ? cdClean_(d.location, 80) : undefined }] };
    cdWrite_(sh, r);
    return { item: cdPublic_(r) };
  });
}

const cdDiscs_ = v => Math.max(0, Math.min(50, parseInt(v, 10) || 0));

/** เปลี่ยนสถานะ — opt: { location, doneDate, doneShift, returnedTo }
 *  ลงระบบเสร็จแล้ว = จดวันที่ + เวร (ไม่ส่งมา = วันนี้ + เวรตามเวลา) · CD ต้องมีที่เก็บ
 *  คืนแล้ว = จดวันเวลาคืน + คืนให้ใคร (ไม่บังคับ) */
function cdSetStatus(pin, id, status, opt) {
  qCheckPin_(pin);
  if (typeof opt === 'string') opt = { location: opt };   // หน้าเว็บรุ่นเก่า
  opt = opt || {};
  return qLock_(() => {
    const sh = cdSheet_(), r = cdFind_(cdRows_(sh), id), now = cdNow_();
    if (CD_FLOW[r.type].indexOf(status) < 0) throw new Error('สถานะนี้ใช้กับ ' + r.type + ' ไม่ได้');
    const loc = cdClean_(opt.location, 80);
    if (loc && r.type === 'CD') r.location = loc;
    if (status === CD_ST.DONE) {
      if (r.type === 'CD' && !r.location) throw new Error('กรุณาเลือกหรือพิมพ์ที่เก็บ CD');
      const dd = /^\d{4}-\d{2}-\d{2}$/.test(String(opt.doneDate || '')) ? String(opt.doneDate) : now.slice(0, 10);
      r.doneDate = dd; r.doneShift = CD_SHIFTS.indexOf(opt.doneShift) > -1 ? opt.doneShift : cdShiftNow_();
    } else if (CD_FLOW[r.type].indexOf(status) < CD_FLOW[r.type].indexOf(CD_ST.DONE)) { r.doneDate = ''; r.doneShift = ''; }
    if (status === CD_ST.RETURNED) r.returnedTo = cdClean_(opt.returnedTo, 120);
    else r.returnedTo = '';
    r.status = status; r.updated = now;
    r.returned = status === CD_ST.RETURNED ? now : '';
    r.history.push({ t: now, s: status, loc: loc || (status === CD_ST.DONE && r.type === 'CD' ? r.location : undefined),
                     d: status === CD_ST.DONE ? r.doneDate + ' เวร' + r.doneShift : (status === CD_ST.RETURNED && r.returnedTo ? 'คืนให้ ' + r.returnedTo : undefined) });
    cdWrite_(sh, r);
    return { item: cdPublic_(r) };
  });
}

/** แก้ที่เก็บ CD ได้ตลอด */
function cdSetLocation(pin, id, location) {
  qCheckPin_(pin);
  const loc = cdClean_(location, 80);
  if (!loc) throw new Error('กรุณาเลือกหรือพิมพ์ที่เก็บ');
  return qLock_(() => {
    const sh = cdSheet_(), r = cdFind_(cdRows_(sh), id), now = cdNow_();
    if (r.type !== 'CD') throw new Error('Cloud ไม่มีที่เก็บ');
    r.location = loc; r.updated = now;
    r.history.push({ t: now, s: 'ย้ายที่เก็บ', loc: loc });
    cdWrite_(sh, r);
    return { item: cdPublic_(r) };
  });
}

/** ลบรายการที่บันทึกผิด (รูปย้ายลงถังขยะของ Drive กู้คืนได้ 30 วัน) */
function cdDelete(pin, id) {
  qCheckPin_(pin);
  return qLock_(() => {
    const sh = cdSheet_(), r = cdFind_(cdRows_(sh), id);
    (r.photos || []).forEach(fid => { try { DriveApp.getFileById(fid).setTrashed(true); } catch (e) {} });
    sh.deleteRow(r.row);
    return { deleted: r.id };
  });
}

/* ---------------- รูปถ่าย ---------------- */
function cdFolder_() {
  const P = PropertiesService.getScriptProperties();
  const fid = P.getProperty('CD_PHOTO_FOLDER_ID');
  if (fid) { try { const f = DriveApp.getFolderById(fid); if (!f.isTrashed()) return f; } catch (e) {} }
  const ssFile = DriveApp.getFileById(qss_().getId());
  const parents = ssFile.getParents();
  const parent = parents.hasNext() ? parents.next() : DriveApp.getRootFolder();
  const f = parent.createFolder('รูป CD-Cloud (ระบบคิว)');
  P.setProperty('CD_PHOTO_FOLDER_ID', f.getId());
  return f;
}

/** เพิ่มรูป (หน้าเว็บย่อรูปเป็น JPEG ก่อนส่ง) b64 = ข้อมูลรูปแบบ base64 ไม่มีส่วนหัว data: */
function cdAddPhoto(pin, id, b64) {
  qCheckPin_(pin);
  const data = String(b64 || '').replace(/^data:[^,]+,/, '');
  if (!data) throw new Error('ไม่มีรูป');
  if (data.length > 4 * 1024 * 1024) throw new Error('รูปใหญ่เกินไป');
  const bytes = Utilities.base64Decode(data);
  return qLock_(() => {
    const sh = cdSheet_(), r = cdFind_(cdRows_(sh), id);
    if ((r.photos || []).length >= CD_PHOTO_MAX) throw new Error('เก็บรูปได้สูงสุด ' + CD_PHOTO_MAX + ' รูปต่อรายการ');
    const name = r.id + ' ' + (r.hn || r.name) + ' ' + Utilities.formatDate(new Date(), Q_TZ, 'yyyyMMdd-HHmmss') + '.jpg';
    const file = cdFolder_().createFile(Utilities.newBlob(bytes, 'image/jpeg', name));
    r.photos.push(file.getId());
    r.updated = cdNow_();
    cdWrite_(sh, r);
    return { photos: r.photos.length };
  });
}

/** ดูรูป: n = ลำดับรูปของรายการนั้น (เริ่ม 0) คืนเป็น base64 */
function cdPhoto(pin, id, n) {
  qCheckPin_(pin);
  const r = cdFind_(cdRows_(), id);
  const fid = (r.photos || [])[Number(n)];
  if (!fid) throw new Error('ไม่พบรูป');
  return Utilities.base64Encode(DriveApp.getFileById(fid).getBlob().getBytes());
}

function cdRemovePhoto(pin, id, n) {
  qCheckPin_(pin);
  return qLock_(() => {
    const sh = cdSheet_(), r = cdFind_(cdRows_(sh), id);
    const fid = (r.photos || [])[Number(n)];
    if (!fid) throw new Error('ไม่พบรูป');
    try { DriveApp.getFileById(fid).setTrashed(true); } catch (e) {}
    r.photos.splice(Number(n), 1);
    r.updated = cdNow_();
    cdWrite_(sh, r);
    return { photos: r.photos.length };
  });
}

/* ---------------- หน้า Admin: รายการที่เก็บ CD ---------------- */
function queueAdminCd(a, text) {
  const u = auth_(a);                      // อยู่ใน Leave.gs
  if (!u.admin) throw new Error('สำหรับผู้ดูแลระบบเท่านั้น');
  if (text != null) {
    const v = String(text).split(/[,\n]+/).map(s => s.trim()).filter(Boolean).slice(0, 50).join(', ');
    qLock_(() => {
      qSettings_();
      const sh = qss_().getSheetByName(QS_SETTINGS), vals = sh.getDataRange().getValues();
      const i = vals.findIndex((r, n) => n > 0 && String(r[0]).trim() === 'CD_LOCATIONS');
      if (i > 0) sh.getRange(i + 1, 2).setValue("'" + v);
      else sh.appendRow(['CD_LOCATIONS', "'" + v, 'ที่เก็บ CD (คั่นด้วย ,) ใช้ในแท็บ CD / Cloud']);
      CacheService.getScriptCache().remove('q_settings');
    });
  }
  return { locations: String(qSettings_().CD_LOCATIONS || '') };
}
