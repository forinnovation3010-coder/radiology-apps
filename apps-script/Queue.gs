/****************************************************************
 * ระบบคิวตรวจรังสี (หน้า ?page=queue ของเว็บงานรังสีวิทยา)
 * ชีตคิวสร้างให้อัตโนมัติครั้งแรกที่เปิดใช้: "ข้อมูลระบบคิวตรวจ" ในโฟลเดอร์ระบบงานรังสีวิทยา
 * ID เก็บใน Script Properties → QUEUE_SS_ID (อยากชี้ชีตอื่น แก้ค่านี้ได้)
 * แท็บ: QueueData, Patients, ExamList, Settings, ExamSets
 ****************************************************************/
const Q_SS_TITLE = 'ข้อมูลระบบคิวตรวจ';
// ลิงก์หน้าเว็บสาธารณะ (GitHub Pages) ใช้ทำ QR ให้คนไข้ — เปิดได้ทุกเครื่อง ไม่ติดปัญหาล็อกอินหลายบัญชี
const Q_PUBLIC_URL = 'https://forinnovation3010-coder.github.io/radiology-apps/web/queue.html';
const QS_QUEUE    = 'QueueData';
const QS_PATIENTS = 'Patients';
const QS_EXAMS    = 'ExamList';
const QS_SETTINGS = 'Settings';
const QS_SETS     = 'ExamSets';
const Q_TZ = 'Asia/Bangkok';

// ห้องตรวจ — แก้ชื่อ/เพิ่มห้องได้ที่นี่
// cat: 'general' = รับการตรวจทั่วไป, 'dental' = รับการตรวจฟัน
const Q_ROOMS = [
  { id: 'ห้อง 1', sub: 'เอกซเรย์ฟัน',    say: 'ห้องหนึ่ง เอกซเรย์ฟัน', cat: 'dental'  },
  { id: 'ห้อง 2', sub: 'เอกซเรย์ทั่วไป', say: 'ห้องสอง',             cat: 'general' },
  { id: 'ห้อง 3', sub: 'เอกซเรย์ทั่วไป', say: 'ห้องสาม',             cat: 'general' },
  { id: 'ห้อง 6', sub: 'เอกซเรย์ทั่วไป', say: 'ห้องหก',              cat: 'general' }
];
const Q_DOC = { id: 'ช่อง 8', say: 'ช่องแปด' };

// คอลัมน์ใน QueueData (1 = A)
const QC = { NO:1, DATE:2, HN:3, NAME:4, MOD:5, TYPE:6, ROOM:7, STATUS:8, REG:9, CALLED:10, PROG:11, TOKEN:12, QA:13, DONE:14 };
const Q_HEADERS = ['QueueNo','ServiceDate','HN','PatientName','Modality','PatientType','AssignedRoom','Status',
                 'RegisteredTime','CalledTime','ExamProgressJSON','Token','QATime','DoneTime'];
const Q_TAIL = 600;          // อ่านเฉพาะแถวท้าย ๆ (คิววันนี้) ไม่อ่านทั้งชีต
const Q_ACTIVE = ['Waiting','In Progress','Waiting QA','Pick Up Doc'];

/* ---------------- ตัวช่วย ---------------- */
let Q_SS_ = null;
function qss_() {
  if (Q_SS_) return Q_SS_;
  const P = PropertiesService.getScriptProperties();
  const id = P.getProperty('QUEUE_SS_ID');
  if (id) { try { return (Q_SS_ = SpreadsheetApp.openById(id)); } catch (e) {} }
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const again = P.getProperty('QUEUE_SS_ID');
    if (again) return (Q_SS_ = SpreadsheetApp.openById(again));
    const ss = SpreadsheetApp.create(Q_SS_TITLE);
    try { const fid = P.getProperty('FOLDER_ID'); if (fid) DriveApp.getFileById(ss.getId()).moveTo(DriveApp.getFolderById(fid)); } catch (e) {}
    const first = ss.getSheets()[0];
    first.setName(QS_QUEUE); first.getRange(1, 1, 1, Q_HEADERS.length).setValues([Q_HEADERS]); first.setFrozenRows(1);
    ss.insertSheet(QS_PATIENTS).getRange(1, 1, 1, 2).setValues([['HN', 'Name']]);
    const ex = ss.insertSheet(QS_EXAMS);
    ex.getRange(1, 1, 3, 4).setValues([['ExamID', 'ExamName', 'DefaultRoom', 'ปุ่มลัด (ลำดับ)'], ['xd302', 'cxr', 'ห้องgeneral', 1], ['xp101', 'ฟัน', 'ห้องฟัน', 2]]);
    ss.insertSheet(QS_SETS).getRange(1, 1, 1, 2).setValues([['ชื่อชุด', 'รหัสการตรวจ (คั่นด้วย ,)']]);
    P.setProperty('QUEUE_SS_ID', ss.getId());
    return (Q_SS_ = ss);
  } finally { lock.releaseLock(); }
}

/** รันเองครั้งเดียวได้ (ไม่บังคับ): สร้างชีตคิว แล้วพิมพ์ลิงก์ชีตใน Log */
function queueSetup() { const ss = qss_(); qSettings_(); Logger.log('📗 ' + Q_SS_TITLE + ': ' + ss.getUrl()); }
function qToday_() { return Utilities.formatDate(new Date(), Q_TZ, 'yyyy-MM-dd'); }
function qNow_() { return Utilities.formatDate(new Date(), Q_TZ, 'HH:mm:ss'); }
function qFmtDate_(v) { return v instanceof Date ? Utilities.formatDate(v, qSheetTz_(), 'yyyy-MM-dd') : String(v || '').trim().replace(/^'/, ''); }
// เวลาเก่าในชีตเป็นค่าเวลา (ปี 1899) ต้องแปลงด้วยโซนเวลาของชีตเอง ไม่งั้นเพี้ยน ~18 นาที
let Q_SHEET_TZ_ = null;
function qSheetTz_() { if (!Q_SHEET_TZ_) Q_SHEET_TZ_ = qss_().getSpreadsheetTimeZone() || Q_TZ; return Q_SHEET_TZ_; }
function qFmtTime_(v) { return v instanceof Date ? Utilities.formatDate(v, qSheetTz_(), 'HH:mm:ss') : String(v || '').trim(); }
const qTxt_ = v => (v === '' || v == null) ? '' : "'" + String(v).replace(/^'/, '');   // เก็บเป็นข้อความ ไม่ให้ชีตแปลงเอง

function qCatOf_(roomText) {
  const t = String(roomText || '').trim().toLowerCase();
  if (t.indexOf('ฟัน') > -1 || t.indexOf('dental') > -1) return 'dental';
  if (!t || t.indexOf('general') > -1 || t.indexOf('x-ray') > -1 || t.indexOf('xray') > -1 || t.indexOf('ทั่วไป') > -1) return 'general';
  return 'other:' + String(roomText).trim();
}

function qSheet_() {
  const ss = qss_();
  let sh = ss.getSheetByName(QS_QUEUE);
  if (!sh) { sh = ss.insertSheet(QS_QUEUE); sh.appendRow(Q_HEADERS); }
  const head = sh.getRange(1, 1, 1, Q_HEADERS.length).getValues()[0];
  if (String(head[QC.TOKEN - 1]) !== 'Token') sh.getRange(1, 1, 1, Q_HEADERS.length).setValues([Q_HEADERS]);
  return sh;
}

const Q_DEFAULTS = [
  ['HOSPITAL_TITLE', 'ศูนย์รังสีวินิจฉัย รพ.ระยอง', 'ชื่อบนบัตรคิวและจอทีวี'],
  ['CALL_TEXT', 'ขอเชิญหมายเลข {คิว} ที่ {ห้อง} ค่ะ', 'เสียงตอนเรียกเข้าห้องตรวจ ใช้ {คิว} {ห้อง} แทนเลขคิว/ชื่อห้อง'],
  ['DOC_TEXT', 'ขอเชิญหมายเลข {คิว} รับเอกสารที่ {ห้อง} ค่ะ', 'เสียงตอนเรียกรับเอกสาร'],
  ['CALL_REPEAT', '2', 'ประกาศซ้ำกี่รอบ (1-3)'],
  ['CALL_RATE', '0.9', 'ความเร็วเสียง 0.6 (ช้า) - 1.2 (เร็ว)'],
  ['SAY_ห้อง 1', 'ห้องหนึ่ง เอกซเรย์ฟัน', 'คำอ่านชื่อห้อง (ขึ้นต้น SAY_ ตามด้วยชื่อห้อง)'],
  ['SAY_ห้อง 2', 'ห้องสอง', ''],
  ['SAY_ห้อง 3', 'ห้องสาม', ''],
  ['SAY_ห้อง 6', 'ห้องหก', ''],
  ['SAY_ช่อง 8', 'ช่องแปด', '']
];

function qSettings_() {
  const c = CacheService.getScriptCache();
  const hit = c.get('q_settings');
  if (hit) return JSON.parse(hit);
  const ss = qss_();
  let sh = ss.getSheetByName(QS_SETTINGS);
  if (!sh) { sh = ss.insertSheet(QS_SETTINGS); sh.getRange(1, 1, 1, 3).setValues([['Key', 'Value', 'คำอธิบาย']]); }
  const out = {};
  sh.getDataRange().getDisplayValues().slice(1).forEach(r => { if (r[0]) out[String(r[0]).trim()] = String(r[1]).trim(); });
  const missing = Q_DEFAULTS.filter(d => !(d[0] in out));
  if (missing.length) {   // เติมค่าที่ยังไม่มีลงชีตให้อัตโนมัติ
    sh.getRange(sh.getLastRow() + 1, 1, missing.length, 3).setValues(missing);
    missing.forEach(d => out[d[0]] = d[1]);
  }
  c.put('q_settings', JSON.stringify(out), 120);
  return out;
}

/** หน้าตั้งค่าของ Admin (เมนู ☰): ใช้ ID/รหัส Admin เดียวกับระบบใบลา  v = null → แค่อ่านค่า */
function queueAdminVoice(a, v) {
  const u = auth_(a);                      // อยู่ใน Leave.gs
  if (!u.admin) throw new Error('สำหรับผู้ดูแลระบบเท่านั้น');
  if (v) {
    const set = { CALL_TEXT: String(v.call || '').slice(0, 200), DOC_TEXT: String(v.doc || '').slice(0, 200),
                  CALL_REPEAT: String(Math.min(3, Math.max(1, Number(v.repeat) || 2))), CALL_RATE: String(Math.min(1.5, Math.max(0.5, Number(v.rate) || 0.9))) };
    (v.say || []).forEach(x => { if (x && x.id && String(x.say || '').trim()) set['SAY_' + String(x.id).slice(0, 30)] = String(x.say).trim().slice(0, 80); });
    qLock_(() => {
      qSettings_();
      const sh = qss_().getSheetByName(QS_SETTINGS), vals = sh.getDataRange().getValues();
      Object.keys(set).forEach(k => {
        const i = vals.findIndex((r, n) => n > 0 && String(r[0]).trim() === k);
        if (i > 0) sh.getRange(i + 1, 2).setValue("'" + set[k]); else sh.appendRow([k, "'" + set[k], '']);
      });
      CacheService.getScriptCache().remove('q_settings');
    });
  }
  const out = qVoice_();
  out.say = Q_ROOMS.map(r => ({ id: r.id, say: qRoomSay_(r.id) })).concat([{ id: Q_DOC.id, say: qRoomSay_(Q_DOC.id) }]);
  return out;
}

/** เสียงพูดภาษาไทยจากเซิร์ฟเวอร์ (ใช้เมื่อเครื่องไม่มีเสียงไทย) — คืนค่า mp3 แบบ base64, เก็บแคชไว้ 6 ชม. */
function queueTts(text) {
  text = String(text || '').trim().slice(0, 190);
  if (!text) return '';
  const key = 'qtts_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, text, Utilities.Charset.UTF_8));
  const cache = CacheService.getScriptCache(), hit = cache.get(key);
  if (hit) return hit;
  const res = UrlFetchApp.fetch('https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=th&q=' + encodeURIComponent(text),
    { muteHttpExceptions: true, headers: { 'User-Agent': 'Mozilla/5.0', 'Referer': 'https://translate.google.com/' } });
  if (res.getResponseCode() !== 200 || String(res.getHeaders()['Content-Type'] || '').indexOf('audio') < 0) return '';
  const b64 = Utilities.base64Encode(res.getContent());
  if (b64.length < 95000) cache.put(key, b64, 21600);
  return b64;
}
function queueTtsTest() { const b = queueTts('ขอเชิญหมายเลข เอ 12 ที่ ห้องสอง ค่ะ'); Logger.log(b ? '✅ ได้เสียง ' + b.length + ' ตัวอักษร' : '❌ ดึงเสียงไม่ได้'); }

/** ตั้งค่าเสียงประกาศ (ส่งให้จอทีวี) */
function qVoice_() {
  const st = qSettings_();
  return { call: st.CALL_TEXT, doc: st.DOC_TEXT, repeat: Math.min(3, Math.max(1, Number(st.CALL_REPEAT) || 2)),
           rate: Math.min(1.5, Math.max(0.5, Number(st.CALL_RATE) || 0.9)), title: st.HOSPITAL_TITLE };
}

function qCheckPin_() { /* ไม่ใช้รหัสเจ้าหน้าที่ — เปิดใช้ได้ทุกคนเหมือนส่วนอื่นของเว็บ */ }

function qLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try { const r = fn(); CacheService.getScriptCache().remove('q_today'); return r; }
  finally { lock.releaseLock(); }
}

/** อ่านคิวของวันนี้ (แคช 3 วินาที เพื่อให้หลายเครื่องดึงพร้อมกันได้ไม่หน่วง) */
function qTodayRows_(sh) {
  const cache = CacheService.getScriptCache();
  if (!sh) { const hit = cache.get('q_today'); if (hit) return JSON.parse(hit); }
  sh = sh || qSheet_();
  const last = sh.getLastRow();
  if (last < 2) return [];
  const start = Math.max(2, last - Q_TAIL + 1);
  const vals = sh.getRange(start, 1, last - start + 1, Q_HEADERS.length).getValues();
  const d = qToday_();
  const rows = [];
  vals.forEach((r, i) => {
    if (qFmtDate_(r[QC.DATE - 1]) !== d) return;
    let prog = [];
    try { prog = JSON.parse(String(r[QC.PROG - 1] || '[]')); } catch (e) { prog = []; }
    rows.push({
      row: start + i,
      queueNo: String(r[QC.NO - 1]), hn: String(r[QC.HN - 1]), name: String(r[QC.NAME - 1]),
      type: String(r[QC.TYPE - 1] || 'เดินได้'), room: String(r[QC.ROOM - 1] || ''),
      status: String(r[QC.STATUS - 1] || '').trim(), reg: qFmtTime_(r[QC.REG - 1]), called: qFmtTime_(r[QC.CALLED - 1]),
      token: String(r[QC.TOKEN - 1] || ''),
      exams: prog.map(x => ({ id: x.id || '', acc: x.acc || '', name: x.name, cat: qCatOf_(x.roomCategory),
                              roomCategory: x.roomCategory || 'General', actualRoom: x.actualRoom || '', done: !!x.done }))
    });
  });
  if (rows.length < 400) cache.put('q_today', JSON.stringify(rows), 3);
  return rows;
}

function qFindRow_(rows, row, queueNo) {
  const r = rows.filter(x => x.row === Number(row))[0];
  if (!r || r.queueNo !== String(queueNo)) throw new Error('ไม่พบคิว ' + queueNo + ' กรุณารีเฟรชหน้า');
  return r;
}

function qSaveRow_(sh, q, extra) {
  const prog = q.exams.map(x => ({ id: x.id, acc: x.acc, name: x.name, roomCategory: x.roomCategory, actualRoom: x.actualRoom, done: x.done }));
  sh.getRange(q.row, QC.ROOM, 1, 5).setValues([[q.room, q.status, qTxt_(q.reg), qTxt_(q.called), JSON.stringify(prog)]]);
  if (extra) Object.keys(extra).forEach(k => sh.getRange(q.row, QC[k]).setValue(qTxt_(extra[k])));
}

function qStatus_(q) {
  if (!q.exams.length) return 'Waiting';
  if (q.exams.every(x => x.done)) return 'Waiting QA';
  if (q.exams.some(x => !x.done && x.actualRoom)) return 'In Progress';
  return 'Waiting';
}

function qPushCall_(queueNo, place, say) {
  const props = PropertiesService.getScriptProperties();
  const seq = Number(props.getProperty('Q_CALL_SEQ') || 0) + 1;
  let list = [];
  try { list = JSON.parse(props.getProperty('Q_CALLS') || '[]'); } catch (e) {}
  list.unshift({ id: seq, queueNo: queueNo, place: place, say: say, at: qNow_(), d: qToday_() });
  props.setProperties({ Q_CALL_SEQ: String(seq), Q_CALLS: JSON.stringify(list.slice(0, 25)) });
}

function qRoomById_(id) { return Q_ROOMS.filter(r => r.id === id)[0]; }
function qRoomSay_(id) { const st = qSettings_(); if (st['SAY_' + id]) return st['SAY_' + id];
  const r = qRoomById_(id); return r ? r.say : (id === Q_DOC.id ? Q_DOC.say : id); }

/* ---------------- ข้อมูลตั้งต้น ---------------- */
function queueInit(pin) {
  qCheckPin_(pin);
  queueImportExamsOnce_();   // QueueExams.gs: รายการตรวจ XD… นำเข้าครั้งเดียว
  const ss = qss_();
  const exSh = ss.getSheetByName(QS_EXAMS);
  let exams = [];
  if (exSh) {
    exams = exSh.getDataRange().getValues().slice(1).map(r => ({
      id: String(r[0] || '').trim(), name: String(r[1] || '').trim(),
      defaultRoom: String(r[2] || 'General').trim(), fav: Number(r[3]) || 0
    })).filter(x => x.id || x.name);
  }
  let setSh = ss.getSheetByName(QS_SETS);
  if (!setSh) {
    setSh = ss.insertSheet(QS_SETS);
    setSh.getRange(1, 1, 1, 2).setValues([['ชื่อชุด', 'รหัสการตรวจ (คั่นด้วย ,)']]);
  }
  const sets = setSh.getDataRange().getValues().slice(1)
    .filter(r => r[0] && r[1])
    .map(r => ({ name: String(r[0]).trim(), ids: String(r[1]).split(/[,\s]+/).map(s => s.trim()).filter(String) }));

  // ปุ่มการตรวจที่ใช้บ่อย: ถ้าในชีต ExamList คอลัมน์ D ใส่ลำดับไว้ ใช้ตามนั้น ไม่งั้นนับจากคิวย้อนหลัง
  let favs = exams.filter(x => x.fav > 0).sort((a, b) => a.fav - b.fav).map(x => x.id);
  if (!favs.length) {
    const sh = qSheet_(), last = sh.getLastRow();
    const count = {};
    if (last >= 2) {
      const start = Math.max(2, last - 1500);
      sh.getRange(start, QC.PROG, last - start + 1, 1).getValues().forEach(r => {
        try { JSON.parse(r[0] || '[]').forEach(x => { const k = x.id || x.name; count[k] = (count[k] || 0) + 1; }); } catch (e) {}
      });
    }
    favs = exams.map(x => x.id).filter(id => id).sort((a, b) => (count[b] || 0) - (count[a] || 0)).slice(0, 10);
  }
  const st = qSettings_();
  return { exams: exams, favs: favs, sets: sets, rooms: Q_ROOMS.map(r => Object.assign({}, r, { say: qRoomSay_(r.id) })), doc: { id: Q_DOC.id, say: qRoomSay_(Q_DOC.id) },
           title: st.HOSPITAL_TITLE || 'ศูนย์รังสีวินิจฉัย', voice: qVoice_(), url: Q_PUBLIC_URL };
}

function queueLookupHN(pin, hn) {
  qCheckPin_(pin);
  const sh = qss_().getSheetByName(QS_PATIENTS);
  if (!sh) return { found: false, name: '' };
  const s = String(hn).trim().toLowerCase();
  const data = sh.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]).trim().toLowerCase() === s) return { found: true, name: String(data[i][1] || '') };
  }
  // ถ้ามี HN นี้ค้างในคิววันนี้ แจ้งกลับเพื่อกันออกคิวซ้ำ
  return { found: false, name: '' };
}

/* ---------------- ลงทะเบียน ---------------- */
function queueRegister(pin, data) {
  qCheckPin_(pin);
  if (!data || !data.examItems || !data.examItems.length) throw new Error('กรุณาเพิ่มรายการตรวจอย่างน้อย 1 รายการ');
  return qLock_(() => {
    const sh = qSheet_();
    const rows = qTodayRows_(sh);
    const hn = String(data.hn || '').trim();
    if (hn && !data.force) {
      const dup = rows.filter(r => r.hn === hn && Q_ACTIVE.indexOf(r.status) > -1)[0];
      if (dup) return { duplicate: true, queueNo: dup.queueNo };
    }
    const PREFIX = { 'ER': 'ER-', 'Ward': 'WD-', 'รถนอน': 'B-', 'รถนั่ง': 'W-' };
    const type = String(data.patientType || 'เดินได้');
    const prefix = PREFIX[type] || 'A-';
    const n = rows.filter(r => r.type === type).length + 1;
    const queueNo = prefix + String(n).padStart(3, '0');
    const token = Utilities.getUuid().replace(/-/g, '').slice(0, 20);
    const prog = data.examItems.map(x => ({ id: String(x.id || ''), acc: String(x.acc || ''), name: String(x.name),
                                            roomCategory: String(x.roomCategory || 'General'), actualRoom: '', done: false }));
    const roomList = Array.from(new Set(prog.map(x => x.roomCategory))).join(', ');
    sh.appendRow([queueNo, qTxt_(qToday_()), qTxt_(hn), String(data.name || ''), prog.map(x => x.name).join(', '), type,
                  roomList, 'Waiting', qTxt_(qNow_()), '', JSON.stringify(prog), token, '', '']);
    return { queueNo: queueNo, date: Utilities.formatDate(new Date(), Q_TZ, 'dd/MM/') + (Number(Utilities.formatDate(new Date(), Q_TZ, 'yyyy')) + 543),
             time: qNow_().slice(0, 5), name: data.name, hn: hn, patientType: type, exams: prog, token: token };
  });
}

/* ---------------- ข้อมูลคิวสำหรับเจ้าหน้าที่ ---------------- */
function queueList(pin) {
  qCheckPin_(pin);
  const rows = qTodayRows_();
  const active = rows.filter(r => Q_ACTIVE.indexOf(r.status) > -1);
  const done = rows.filter(r => r.status === 'Completed').slice(-5);
  return { queues: active.concat(done).map(r => { const o = Object.assign({}, r); delete o.token; return o; }),
           served: rows.filter(r => r.status === 'Completed').length, total: rows.length };
}

/** เรียกคิวเข้าห้อง: ทุกรายการที่ยังไม่เสร็จและเป็นประเภทเดียวกับห้องนั้นจะเข้าห้องนี้พร้อมกัน */
function queueCall(pin, row, queueNo, roomId) {
  qCheckPin_(pin);
  return qLock_(() => {
    const sh = qSheet_();
    const rows = qTodayRows_(sh);
    const q = qFindRow_(rows, row, queueNo);
    const room = qRoomById_(roomId);
    // ห้องเดียวเรียกได้หลายคิวพร้อมกัน (ไม่บล็อกถ้าห้องยังมีคิวอื่นอยู่)
    const elsewhere = q.exams.filter(x => !x.done && x.actualRoom && x.actualRoom !== roomId)[0];
    if (elsewhere) throw new Error('คิว ' + q.queueNo + ' กำลังตรวจอยู่ที่ ' + elsewhere.actualRoom);
    let n = 0;
    q.exams.forEach(x => {
      if (x.done || x.actualRoom) return;
      const ok = room ? x.cat === room.cat : x.cat === 'other:' + roomId;
      if (ok) { x.actualRoom = roomId; n++; }
    });
    if (!n && !q.exams.some(x => !x.done && x.actualRoom === roomId)) throw new Error('คิวนี้ไม่มีรายการตรวจของ ' + roomId);
    q.room = roomId; q.status = qStatus_(q); q.called = qNow_();
    qSaveRow_(sh, q);
    qPushCall_(q.queueNo, roomId, qRoomSay_(roomId));
    return true;
  });
}

function queueRecall(pin, row, queueNo) {
  qCheckPin_(pin);
  return qLock_(() => {
    const sh = qSheet_();
    const q = qFindRow_(qTodayRows_(sh), row, queueNo);
    const place = q.status === 'Pick Up Doc' ? Q_DOC.id : q.room;
    qPushCall_(q.queueNo, place, qRoomSay_(place));
    return true;
  });
}

/** คนไข้ไม่มา / เรียกผิด — คืนกลับไปรอ */
function queueUncall(pin, row, queueNo, roomId) {
  qCheckPin_(pin);
  return qLock_(() => {
    const sh = qSheet_();
    const q = qFindRow_(qTodayRows_(sh), row, queueNo);
    q.exams.forEach(x => { if (!x.done && x.actualRoom === roomId) x.actualRoom = ''; });
    q.status = qStatus_(q);
    qSaveRow_(sh, q);
    return true;
  });
}

/** ตรวจในห้องนี้เสร็จ — ถ้าครบทุกรายการ คิวจะไปรอ QA เอง */
function queueDone(pin, row, queueNo, roomId) {
  qCheckPin_(pin);
  return qLock_(() => {
    const sh = qSheet_();
    const q = qFindRow_(qTodayRows_(sh), row, queueNo);
    q.exams.forEach(x => { if (!x.done && x.actualRoom === roomId) x.done = true; });
    q.status = qStatus_(q);
    if (q.status !== 'In Progress') q.room = q.status === 'Waiting QA' ? 'QA' : '';
    qSaveRow_(sh, q);
    return { status: q.status };
  });
}

function queueQAPass(pin, row, queueNo) {
  qCheckPin_(pin);
  return qLock_(() => {
    const sh = qSheet_();
    const q = qFindRow_(qTodayRows_(sh), row, queueNo);
    q.room = Q_DOC.id; q.status = 'Pick Up Doc'; q.called = qNow_();
    qSaveRow_(sh, q, { QA: qNow_() });
    qPushCall_(q.queueNo, Q_DOC.id, Q_DOC.say);
    return true;
  });
}

/** QA ให้ถ่ายใหม่: คืนรายการนั้นกลับไปรอเข้าห้อง */
function queueRetake(pin, row, queueNo, examIndex) {
  qCheckPin_(pin);
  return qLock_(() => {
    const sh = qSheet_();
    const q = qFindRow_(qTodayRows_(sh), row, queueNo);
    const x = q.exams[Number(examIndex)];
    if (!x) throw new Error('ไม่พบรายการตรวจ');
    x.done = false; x.actualRoom = '';
    q.room = ''; q.status = qStatus_(q);
    qSaveRow_(sh, q);
    return true;
  });
}

function queueFinish(pin, row, queueNo) {
  qCheckPin_(pin);
  return qLock_(() => {
    const sh = qSheet_();
    const q = qFindRow_(qTodayRows_(sh), row, queueNo);
    q.status = 'Completed';
    qSaveRow_(sh, q, { DONE: qNow_() });
    return true;
  });
}

function queueCancel(pin, row, queueNo) {
  qCheckPin_(pin);
  return qLock_(() => {
    const sh = qSheet_();
    const q = qFindRow_(qTodayRows_(sh), row, queueNo);
    q.status = 'Cancelled'; q.exams.forEach(x => { if (!x.done) x.actualRoom = ''; });
    qSaveRow_(sh, q, { DONE: qNow_() });
    return true;
  });
}

/** ข้อมูลบัตรคิวสำหรับพิมพ์ซ้ำ (มี token สำหรับ QR) */
function queueTicket(pin, row, queueNo) {
  qCheckPin_(pin);
  const q = qFindRow_(qTodayRows_(), row, queueNo);
  const d = new Date();
  return { queueNo: q.queueNo, date: Utilities.formatDate(d, Q_TZ, 'dd/MM/') + (Number(Utilities.formatDate(d, Q_TZ, 'yyyy')) + 543),
           time: q.reg.slice(0, 5), name: q.name, hn: q.hn, patientType: q.type, exams: q.exams, token: q.token };
}

/* ---------------- จอทีวี (ไม่ต้องใช้ PIN ไม่มีชื่อ/HN) ---------------- */
function queueDisplay(sinceId) {
  const rows = qTodayRows_();
  let calls = [];
  try { calls = JSON.parse(PropertiesService.getScriptProperties().getProperty('Q_CALLS') || '[]'); } catch (e) {}
  calls = calls.filter(c => c.d === qToday_());
  const rooms = Q_ROOMS.map(r => {
    const cur = rows.filter(q => q.exams.some(x => !x.done && x.actualRoom === r.id))[0];
    const wait = rows.filter(q => q.status === 'Waiting' || q.status === 'In Progress')
      .filter(q => q.exams.some(x => !x.done && !x.actualRoom && x.cat === r.cat)).length;
    const list = rows.filter(q => q.exams.some(x => !x.done && x.actualRoom === r.id)).map(q => q.queueNo);
    return { id: r.id, sub: r.sub, cat: r.cat, now: list[0] || '', list: list, wait: wait };
  });
  return {
    lastId: calls.length ? calls[0].id : 0,
    voice: qVoice_(),
    calls: calls.filter(c => c.id > Number(sinceId || 0)).reverse(),
    recent: calls.slice(0, 6),
    rooms: rooms,
    waiting: rows.filter(q => q.status === 'Waiting').map(q => q.queueNo),
    qa: rows.filter(q => q.status === 'Waiting QA').map(q => q.queueNo),
    pickup: rows.filter(q => q.status === 'Pick Up Doc').map(q => q.queueNo)
  };
}

/* ---------------- หน้าคนไข้ (ไม่ต้องใช้ PIN) ---------------- */
function qPatientView_(rows, q, withExams) {
  const pend = q.exams.filter(x => !x.done);
  const here = pend.filter(x => x.actualRoom)[0];
  let ahead = 0, next = '';
  if (q.status === 'Waiting') {
    const cats = pend.map(x => x.cat);
    next = pend.length ? (pend[0].cat === 'dental' ? 'ห้อง 1 (เอกซเรย์ฟัน)' : (pend[0].cat === 'general' ? 'ห้องเอกซเรย์' : pend[0].roomCategory)) : '';
    const urgent = t => (t === 'ER' || t === 'Ward') ? 0 : 1;
    ahead = rows.filter(r => r.row < q.row || urgent(r.type) < urgent(q.type))
      .filter(r => r.row !== q.row && (r.status === 'Waiting' || r.status === 'In Progress'))
      .filter(r => r.exams.some(x => !x.done && !x.actualRoom && cats.indexOf(x.cat) > -1)).length;
  }
  return {
    found: true, queueNo: q.queueNo, status: q.status, room: here ? here.actualRoom : (q.status === 'Pick Up Doc' ? Q_DOC.id : ''),
    ahead: ahead, next: next, doneCount: q.exams.filter(x => x.done).length, total: q.exams.length,
    exams: withExams ? q.exams.map(x => ({ name: x.name, done: x.done })) : null
  };
}

function queuePatient(token) {
  const t = String(token || '').trim();
  if (t.length < 12) return { found: false };
  const rows = qTodayRows_();
  const q = rows.filter(r => r.token === t)[0];
  return q ? qPatientView_(rows, q, true) : { found: false };
}

function queuePatientByNo(queueNo) {
  const n = String(queueNo || '').trim().toUpperCase();
  const rows = qTodayRows_();
  const q = rows.filter(r => r.queueNo.toUpperCase() === n || r.queueNo.replace('-', '').toUpperCase() === n.replace('-', ''))[0];
  return q ? qPatientView_(rows, q, false) : { found: false };
}
