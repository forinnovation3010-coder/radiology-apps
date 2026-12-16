/****************************************************************
 * แจ้งเตือนอัตโนมัติทุกวันเข้ากลุ่ม LINE + สำรองข้อมูลรายเดือน
 *
 * ติดตั้งครั้งเดียว: เปิด Apps Script → เลือกฟังก์ชัน setupDailyAlert → ▶ Run → อนุญาตสิทธิ์
 *   (ตั้งเวลาให้ dailyAlert ทำงานทุกวันประมาณ 11:00 น. และลองส่งข้อความทดสอบ 1 ครั้ง)
 *
 * ตั้งค่าที่หน้า Admin (เมนู ☰ > Admin > แจ้งเตือน LINE & สำรองข้อมูล):
 *   - Channel access token ของ LINE OA (เก็บใน Script Properties: LINE_TOKEN — ไม่อยู่ใน GitHub)
 *   - Group ID ของกลุ่ม (พิมพ์ #groupid ในกลุ่มที่มีบอทอยู่ บอทจะตอบ ID ให้)
 *
 * ข้อความจะส่งเฉพาะวันที่มีเรื่องต้องแจ้ง:
 *   📦 คลัง X-ray: หมดอายุแล้ว / ของหมด / ใกล้หมดอายุ / ใกล้หมด
 *   ✅ Daily QA: ห้องที่ยังไม่เช็กวันนี้ (เฉพาะวันทำการ) + ข้อไม่ผ่านที่ยังไม่แก้
 *   🚑 รถ Emergency: ยังไม่เช็กเดือนนี้ (เตือนตั้งแต่วันที่ 20 ของเดือน)
 *
 * สำรองข้อมูล: วันแรกที่ dailyAlert ทำงานในแต่ละเดือน จะคัดลอก Google Sheet ทุกไฟล์ในโฟลเดอร์
 *   "ระบบงานรังสีวิทยา" ไปไว้ที่ "ระบบงานรังสีวิทยา › สำรองข้อมูลอัตโนมัติ › yyyy-MM" (เก็บ 12 เดือนล่าสุด)
 ****************************************************************/

const ALERT_HOUR = 11;
const ALERT_EMER_FROM_DAY = 20;      // เตือนรถ Emergency ยังไม่เช็ก ตั้งแต่วันที่เท่านี้ของเดือน
const ALERT_LIST_MAX = 6;            // แสดงชื่อรายการไม่เกินกี่ชื่อต่อหัวข้อ
const BACKUP_FOLDER_NAME = 'สำรองข้อมูลอัตโนมัติ';
const BACKUP_KEEP = 12;

/** รันครั้งเดียวจากหน้า Apps Script: ตั้งเวลาส่งทุกวัน ~11:00 + ลองส่งทดสอบ */
function setupDailyAlert() {
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'dailyAlert') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('dailyAlert').timeBased().everyDays(1).atHour(ALERT_HOUR).nearMinute(0).inTimezone('Asia/Bangkok').create();
  Logger.log('✅ ตั้งเวลาแจ้งเตือนทุกวัน ~' + ALERT_HOUR + ':00 น. แล้ว');
  try {
    const r = alertRun_(true);
    Logger.log(r.sent ? '📨 ส่งข้อความทดสอบเข้ากลุ่มแล้ว' : 'ℹ️ ยังไม่ได้ส่ง: ' + r.reason);
  } catch (e) { Logger.log('⚠️ ' + e.message); }
}

function alertTriggerOn_() {
  try { return ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'dailyAlert'); }
  catch (e) { return false; }
}

/** ทริกเกอร์รายวัน */
function dailyAlert() {
  try { autoBackup_(false); } catch (e) { console.error('backup: ' + e.message); }
  alertRun_(false);
}

/** หน้า Admin: ส่งทดสอบตอนนี้ (ส่งแม้ไม่มีเรื่องต้องแจ้ง) */
function alertTestNow(pin) {
  xAdmin_(pin);
  const r = alertRun_(true);
  if (!r.sent) throw new Error(r.reason);
  return { success: true, text: r.text };
}

/** หน้า Admin: สำรองข้อมูลตอนนี้ */
function backupNow(pin) {
  xAdmin_(pin);
  return autoBackup_(true);
}

/** หน้า Admin: ตั้งเวลาแจ้งเตือน (ใช้ได้หลังอนุญาตสิทธิ์ใน Apps Script แล้ว) */
function alertInstall(pin) {
  xAdmin_(pin);
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'dailyAlert') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('dailyAlert').timeBased().everyDays(1).atHour(ALERT_HOUR).nearMinute(0).inTimezone('Asia/Bangkok').create();
  return { success: true };
}

/* ---------------- สร้างข้อความ ---------------- */
function alertRun_(force) {
  const c = xCfg_(), P = PropertiesService.getScriptProperties();
  if (!force && c.alertOn === false) return { sent: false, reason: 'ปิดแจ้งเตือนไว้' };
  const token = P.getProperty('LINE_TOKEN');
  if (!token) return { sent: false, reason: 'ยังไม่ได้ใส่ LINE Channel access token (หน้า Admin)' };
  if (!c.line) return { sent: false, reason: 'ยังไม่ได้ใส่ Group ID ของกลุ่ม LINE (หน้า Admin)' };

  const now = new Date(), tz = 'Asia/Bangkok';
  const today = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  const parts = [];
  const sec = (title, list, fmt) => {
    if (!list.length) return;
    const shown = list.slice(0, ALERT_LIST_MAX).map(fmt);
    parts.push(title + ' ' + list.length + '\n' + shown.map(s => '• ' + s).join('\n') + (list.length > ALERT_LIST_MAX ? '\n• …และอีก ' + (list.length - ALERT_LIST_MAX) + ' รายการ' : ''));
  };

  // 📦 คลัง X-ray
  try {
    const g = alertStock_(c.warn);
    const before = parts.length;
    sec('⛔ หมดอายุแล้ว', g.exp, o => o.name + ' (' + o.room + ') ' + o.n + ' ชิ้น');
    sec('🚫 ของหมด', g.out, o => o.name + ' (' + o.room + ')');
    sec('⏰ ใกล้หมดอายุใน ' + c.warn + ' วัน', g.soon, o => o.name + ' (' + o.room + ') อีก ' + o.dl + ' วัน');
    sec('⚠️ ใกล้หมด', g.low, o => o.name + ' (' + o.room + ') เหลือ ' + o.qty + '/' + o.min);
    if (parts.length > before) parts.splice(before, 0, '📦 คลังสินค้า X-ray');
  } catch (e) { parts.push('📦 คลัง X-ray: อ่านข้อมูลไม่ได้ (' + e.message + ')'); }

  // ✅ Daily QA
  try {
    const qaLines = [];
    const cfg = qaConfig_();
    const d = now, M = { ym: today.slice(0, 7), y: d.getFullYear(), mo: d.getMonth() + 1 };
    let off = false;
    try { off = shOffDay_(M, d.getDate(), shHol_()); } catch (e) { off = d.getDay() === 0 || d.getDay() === 6; }
    if (!off) {
      const done = qaTodayStore_(today);
      const miss = cfg.rooms.filter(r => !done[r]);
      if (miss.length) qaLines.push('ยังไม่เช็กวันนี้ ' + miss.length + ' ห้อง: ' + miss.join(', '));
    }
    const iss = qaOpenIssues_();
    if (iss.length) qaLines.push('🔧 ข้อไม่ผ่านที่ยังไม่แก้ ' + iss.length + ' รายการ\n' +
      iss.slice(0, ALERT_LIST_MAX).map(i => '• ' + i.room + ': ' + i.item + (i.status !== 'รอแก้ไข' ? ' (' + i.status + ')' : '')).join('\n') +
      (iss.length > ALERT_LIST_MAX ? '\n• …และอีก ' + (iss.length - ALERT_LIST_MAX) + ' รายการ' : ''));
    if (qaLines.length) parts.push('✅ Daily QA\n' + qaLines.join('\n'));
  } catch (e) { console.error('qa alert: ' + e.message); }

  // 🚑 รถ Emergency
  try {
    if (now.getDate() >= ALERT_EMER_FROM_DAY) {
      const ym = today.slice(0, 7), sh = xss_().getSheetByName('EmergencyChecks');
      let done = false;
      if (sh && sh.getLastRow() > 1) done = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getDisplayValues().some(r => String(r[0]).slice(0, 7) === ym);
      if (!done) parts.push('🚑 รถ Emergency ยังไม่ได้เช็กประจำเดือน ' + X_TH_M[now.getMonth()] + ' ' + (now.getFullYear() + 543));
    }
  } catch (e) { console.error('emer alert: ' + e.message); }

  if (!parts.length && !force) return { sent: false, reason: 'ไม่มีเรื่องต้องแจ้ง' };
  const head = '🔔 แจ้งเตือนประจำวัน ' + now.getDate() + ' ' + X_TH_M[now.getMonth()] + ' ' + String(now.getFullYear() + 543).slice(-2) + (force ? ' (ทดสอบ)' : '');
  let text = head + '\n\n' + (parts.length ? parts.join('\n\n') : 'ไม่มีรายการต้องแจ้งวันนี้ 🎉') +
    '\n\n🔗 https://forinnovation3010-coder.github.io/radiology-apps/web/xray.html';
  if (text.length > 4900) text = text.slice(0, 4880) + '\n…';
  linePush_(token, c.line, text);
  P.setProperty('ALERT_LAST', Utilities.formatDate(now, tz, 'yyyy-MM-dd HH:mm'));
  return { sent: true, text: text };
}

// สถานะของในคลัง (ตรรกะเดียวกับหน้าเว็บ)
function alertStock_(warn) {
  const inv = getAppData().inventory || [];
  const g = {};
  const t0 = new Date(); t0.setHours(0, 0, 0, 0);
  inv.forEach(i => {
    const k = i.name + '\u0001' + i.room;
    const o = g[k] || (g[k] = { name: i.name, room: i.room, qty: 0, min: 0, exp: 0, expDl: null, soonDl: null });
    const q = parseInt(i.qty) || 0;
    o.qty += Math.max(0, q);
    if (i.minQty && !o.min) o.min = i.minQty;
    if (q > 0) {
      const dt = emerParseDate_(i.exp);
      if (dt) {
        const dl = Math.round((dt - t0) / 86400000);
        if (dl < 0) o.exp += q;
        else if (dl <= warn && (o.soonDl === null || dl < o.soonDl)) o.soonDl = dl;
      }
    }
  });
  const exp = [], out = [], soon = [], low = [];
  Object.keys(g).forEach(k => {
    const o = g[k]; o.min = o.min || 2;
    if (o.exp) exp.push({ name: o.name, room: o.room, n: o.exp });
    if (o.qty <= 0) out.push(o);
    else if (o.qty <= o.min) low.push(o);
    if (o.soonDl !== null) soon.push({ name: o.name, room: o.room, dl: o.soonDl });
  });
  soon.sort((a, b) => a.dl - b.dl);
  return { exp: exp, out: out, soon: soon, low: low };
}

function linePush_(token, to, text) {
  const res = UrlFetchApp.fetch('https://api.line.me/v2/bot/message/push', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + token },
    payload: JSON.stringify({ to: to, messages: [{ type: 'text', text: text }] })
  });
  const code = res.getResponseCode();
  if (code >= 300) {
    let m = res.getContentText();
    try { m = JSON.parse(m).message || m; } catch (e) {}
    if (code === 429) throw new Error('ส่ง LINE ไม่ได้: โควตาข้อความของเดือนนี้หมดแล้ว (' + m + ')');
    if (code === 401) throw new Error('ส่ง LINE ไม่ได้: token ไม่ถูกต้อง');
    throw new Error('ส่ง LINE ไม่ได้ (' + code + '): ' + m);
  }
}

/* ---------------- สำรองข้อมูลรายเดือน ---------------- */
function autoBackup_(force) {
  const P = PropertiesService.getScriptProperties(), tz = 'Asia/Bangkok';
  const ym = Utilities.formatDate(new Date(), tz, 'yyyy-MM');
  if (!force && P.getProperty('BACKUP_YM') === ym) return { success: true, skipped: true };
  const fid = P.getProperty('FOLDER_ID');
  if (!fid) throw new Error('ไม่พบโฟลเดอร์ระบบ (FOLDER_ID) — รัน setupAll ก่อน');
  const root = DriveApp.getFolderById(fid);
  const bk = alertSub_(root, BACKUP_FOLDER_NAME);
  const stamp = force ? Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HHmm') : ym;
  const dest = alertSub_(bk, stamp);

  let n = 0;
  const walk = (folder, prefix) => {
    const files = folder.getFilesByType(MimeType.GOOGLE_SHEETS);
    while (files.hasNext()) {
      const f = files.next();
      f.makeCopy(prefix + f.getName(), dest);
      n++;
    }
    const subs = folder.getFolders();
    while (subs.hasNext()) {
      const s = subs.next();
      if (s.getId() === bk.getId()) continue;
      walk(s, prefix + s.getName() + ' › ');
    }
  };
  walk(root, '');

  // เก็บแค่ BACKUP_KEEP ชุดล่าสุด
  const all = [];
  const it = bk.getFolders();
  while (it.hasNext()) all.push(it.next());
  all.sort((a, b) => b.getName().localeCompare(a.getName()));
  all.slice(BACKUP_KEEP).forEach(f => { try { f.setTrashed(true); } catch (e) {} });

  if (!force) P.setProperty('BACKUP_YM', ym);
  P.setProperty('BACKUP_LAST', Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm') + ' (' + n + ' ไฟล์)');
  return { success: true, files: n, url: dest.getUrl() };
}

function alertSub_(parent, name) {
  const it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}
