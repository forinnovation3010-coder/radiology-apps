/****************************************************************
 * ตารางงาน + ตารางเวร + แลกเวร  (อยู่ในโปรเจกต์ "เว็บงานรังสีวิทยา")
 * เปิดหน้า:  <ลิงก์ /exec>?page=shift   หรือ GitHub: web/shift.html
 * หน้าเว็บ = ShiftPage.html
 *
 * แยก 4 ไฟล์ (ระบบสร้างให้เองในโฟลเดอร์ "ระบบงานรังสีวิทยา"):
 *   ไฟล์ "ตารางงานรังสีเทคนิค" = แท็บ "งานเทค …" · ไฟล์ "ตารางงานผู้ช่วย" = แท็บ "งานผู้ช่วย …" · ไฟล์ "ตารางเวรเที่ยง" = แท็บ "เวรเที่ยง …"
 *   ไฟล์ "ตารางเวร" = ตั้งค่า · เงื่อนไข · จับคู่ชื่อ · แทนคนลา · ประวัติแลกเวร
 * แท็บต่อเดือน:
 *   📗 "งานเทค ธ.ค. 2569"     ตารางการทำงานรังสีเทคนิค  (แถว 2 = วันที่ | Flu | X-Ray 3 | แทน 1 | …)
 *   📗 "งานผู้ช่วย ธ.ค. 2569"  ตารางการทำงานผู้ช่วย     (หัวคอลัมน์แก้เองได้)
 *        แถว 3 ลงไป = วันที่ 1–31 ช่องละ 1 ชื่อ (วันหยุดเว้นว่างทั้งแถว, "/" = ไม่มีคน)
 *        เดือนใหม่: ระบบคัดลอกหัวคอลัมน์จากเดือนก่อนให้ แล้วพิมพ์ชื่อลงชีตได้เลย
 *        แลกได้เฉพาะวันเดียวกัน (สลับจุดงาน) เพราะทุกคนต้องมีชื่อทุกวัน
 *   📗 "เวรเที่ยง ธ.ค. 2569"   วันที่ | เทค | ผู้ช่วย   (ไฟล์ "ตารางเวรเที่ยง" มีแค่เวรเที่ยง)
 *   📗 "ลงเวร ธ.ค. 2569"      (ไฟล์ "ตารางลงเวรดึก-บ่าย") วันที่ | ลงเวรดึก 1–3 + แทนลงเวรดึก 1–3 | ลงเวรบ่าย 1–3 + แทนลงเวรบ่าย 1–3 (+ ของผู้ช่วย)
 *        เวรเที่ยงแลกข้ามวันได้ หรือยกเวรให้คนอื่น
 *        กฎว่าใครห้ามอยู่จุดไหน (เช่นวันที่อยู่เวรเที่ยง) อยู่ในแท็บ "เงื่อนไข"
 *        ลงเวรดึก 1–3 (08:30–10:00) = คนลงเวรดึก 3 คน · แทนลงเวรดึก = คนดูจุดงานแทน (ช่อง "แทน") หรือ "ไม่ต้องแทน"
 *          ถ้าคนลงเวรอยู่เวรเที่ยงวันนั้นด้วย ให้แทนถึง 11:00
 *        ลงเวรบ่าย 1–3 (15:00–16:30) = คนลงเวรบ่าย 3 คน · แทนลงเวรบ่าย = คนดูจุดงานแทน (Flu / ชนกนาถ / ช่อง "แทน") หรือ "ไม่ต้องแทน"
 *   📗 "แทนคนลา"   วันที่ | คนที่ต้องมีคนแทน | คนแทน | ยืนยันโดย   (คนลา หรือคนที่ไปแทนคนอื่นแล้วจุดตัวเองว่าง · เลือกจากเว็บเท่านั้น ไม่เกี่ยวกับใบลา)
 *   📗 "จับคู่ชื่อ"   ชื่อในตาราง | ชื่อ-สกุลในระบบใบลา  (ใช้เชื่อมวันลากับชื่อในตาราง)
 *        ชื่อใหม่ที่เจอในตาราง ระบบเติมคอลัมน์ A ให้เอง
 *   📗 "ประวัติแลกเวร"  ใครแลกกับใคร เมื่อไร
 *   📗 "เงื่อนไข"  ใคร | จุด | เมื่อไร | วิธีแก้  (เช่น คนอยู่เวรเที่ยงห้ามอยู่จุดไกล, ใครไม่ไปจุดไหน) → เว็บเตือน / เสนอสลับกับช่อง "แทน" / ห้ามสลับเข้า
 *   📗 "ตั้งค่า"  จุดไกล · คอลัมน์ที่เป็นคนแทนแต่ละช่วง · เวลาช่วงลงเวร/ขึ้นเวร · จำนวนคนต่อช่วง (แก้ในชีตได้เอง)
 * ยืนยันการแลก/การรับแทน: ไม่ต้องเข้าสู่ระบบ แค่กด PIN 4 หลัก (EDIT_PIN = รหัสแก้ไขกลาง หรือ ADMIN_PIN ใน Leave.gs)
 * วันลาดึงจากระบบใบลา (เฉพาะวันลา · คนแทนในตารางเวรเลือกในเว็บนี้ ไม่ใช้ช่อง "ผู้ปฏิบัติหน้าที่แทน" ในใบลา)
 * ID ไฟล์อยู่ใน Script Properties: SHIFT_SS_ID
 ****************************************************************/

const SH_TZ = 'Asia/Bangkok';
const SH_TITLE = 'ตารางเวร';
const SH_LOG = 'ประวัติแลกเวร';
const SH_MAP = 'จับคู่ชื่อ';
const SH_TH_M = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
const SH_TH_MS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const SH_HEAD_ROW = 2, SH_FIRST_ROW = 3;
// หัวคอลัมน์เริ่มต้น (ใช้ตอนยังไม่มีเดือนก่อนหน้า) — แก้ในชีตแถว 2 ได้ตลอด
const SH_GROUPS = {
  tech: { label: 'รังสีเทคนิค', tab: 'งานเทค ', title: 'ตารางการทำงานรังสีเทคนิค กลุ่มงานรังสี',
    posts: ['Flu', 'X-Ray 3', 'แทน 1', 'P.264 เช้า / CT Pano บ่าย', 'เกาะหวาย 1', 'ER เช้า / ทะเบียน บ่าย',
      'X-Ray 2', 'แทน 2', 'QA', 'CT Pano เช้า / P.264 บ่าย', 'เกาะหวาย 2', 'แทน 3 (แทน IVR)', 'ทะเบียน เช้า / ER บ่าย',
      'X-Ray 6', 'ตะพง', 'เนินพระ', 'IVR', 'IVR', 'ชนกนาถ', 'เอกสาร'] },
  asst: { label: 'ผู้ช่วย', tab: 'งานผู้ช่วย ', title: 'ตารางการทำงานผู้ช่วย กลุ่มงานรังสี',
    posts: ['Flu (แทนเวรบ่าย)', 'X-Ray 3', 'แทนเวร 1 (ลา/ลงเวร)', '264 รส. ฉก. เช้า / ทะเบียนบ่าย', 'แทน 2', 'X-Ray 2', 'ER',
      'แทน 3 (ทะเบียน) / 264 รส. ฉก. บ่าย', 'US 3', 'US 2', 'US 1', 'Write CD'] }
};
// คอลัมน์ในแท็บเวร (หาจากคำในหัวตาราง)
// ---------- แท็บ "ตั้งค่า" (แก้ในชีตได้เอง ไม่ต้องแก้โค้ด) ----------
// คอลัมน์ A = ชื่อการตั้งค่า (ห้ามแก้), B = ค่า, C = คำอธิบาย · คำหลายคำคั่นด้วยจุลภาค (,)
// ระบบดูจาก "คำที่อยู่ในชื่อคอลัมน์" ของตารางงาน (ไม่สนตัวพิมพ์เล็ก/ใหญ่)
const SH_CFG = 'ตั้งค่า';
const SH_CFG_DEF = [
  ['farExcept', 'เงื่อนไข: ยกเว้นคอลัมน์ที่มีคำ', 'แทน', 'เช่น "แทน 3 (แทน IVR)" มีคำว่า IVR แต่กฎในแท็บเงื่อนไขไม่นับคอลัมน์นี้'],
  ['amCols', 'คนแทนช่วงลงเวรดึก: คอลัมน์ที่มีคำ', 'แทน', 'คนที่อยู่คอลัมน์เหล่านี้จะขึ้นเป็นตัวเลือกคนแทนช่วงลงเวรดึก'],
  ['pmCols', 'คนแทนช่วงลงเวรบ่าย: คอลัมน์ที่มีคำ', 'Flu, ชนกนาถ, แทน', 'คนที่อยู่คอลัมน์เหล่านี้จะขึ้นเป็นตัวเลือกคนแทนช่วงลงเวรบ่าย'],
  ['asstAmCols', 'ผู้ช่วย · คนแทนช่วงลงเวรดึก: คอลัมน์ที่มีคำ', 'แทน', 'ตารางงานผู้ช่วย: คนที่อยู่คอลัมน์เหล่านี้เป็นตัวเลือกคนแทนช่วงลงเวรดึก'],
  ['asstPmCols', 'ผู้ช่วย · คนแทนช่วงลงเวรบ่าย: คอลัมน์ที่มีคำ', 'แทน', 'ตารางงานผู้ช่วย: คนที่อยู่คอลัมน์เหล่านี้เป็นตัวเลือกคนแทนช่วงลงเวรบ่าย'],
  ['keepCols', 'จัดตารางอัตโนมัติ: คอลัมน์ที่ไม่วน', 'เนินพระ, IVR, ชนกนาถ, เอกสาร, US, Write CD', 'คอลัมน์ที่มีคำเหล่านี้ไม่เข้าวง ใช้ชื่อเดิมจากวันแรกทุกวัน (แก้รายวันได้ภายหลัง)'],
  ['leaveCols', 'คนแทนคนลา: คอลัมน์ที่มีคำ', 'แทน', 'ตัวเลือกแรก (ปุ่ม) ตอนเลือกคนแทนคนลา · คนอื่นอยู่ในเมนู "คนอื่น…"'],
  ['amTitle', 'ชื่อช่วงเช้า', 'ลงเวรดึก', ''],
  ['amTime', 'เวลาช่วงลงเวรดึก', '08:30–10:00', ''],
  ['amTimeDuty', 'เวลาช่วงลงเวรดึก ถ้าอยู่เวรเที่ยงด้วย', '08:30–11:00', 'คนลงเวรที่อยู่เวรเที่ยงวันนั้นด้วย ให้แทนถึงเวลานี้'],
  ['pmTitle', 'ชื่อช่วงบ่าย', 'ลงเวรบ่าย', ''],
  ['pmTime', 'เวลาช่วงลงเวรบ่าย', '15:00–16:30', ''],
  ['n', 'จำนวนคนลงเวรดึก/ลงเวรบ่าย ต่อช่วง', '3', 'ตัวเลข 1–6 (เพิ่มแล้วระบบเพิ่มคอลัมน์ในแท็บเวรเที่ยงให้เอง)']
];
let _shCfg = null;
function shCfg_() {
  if (_shCfg) return _shCfg;
  const ss = shSS_();
  let sh = ss.getSheetByName(SH_CFG);
  if (!sh) {
    sh = shLock_(() => {
      let t = ss.getSheetByName(SH_CFG);
      if (t) return t;
      t = ss.insertSheet(SH_CFG);
      t.getRange('A:C').setNumberFormat('@');
      t.getRange(1, 1, 1, 3).setValues([['การตั้งค่า (ห้ามแก้ช่องนี้)', 'ค่า (แก้ได้)', 'คำอธิบาย']]).setFontWeight('bold').setBackground('#efe7ff');
      t.setFrozenRows(1); t.setColumnWidth(1, 260); t.setColumnWidth(2, 320); t.setColumnWidth(3, 420);
      return t;
    });
  }
  const n = sh.getLastRow() - 1, have = {};
  if (n > 0) sh.getRange(2, 1, n, 2).getDisplayValues().forEach(r => { have[cleanStr_(r[0])] = cleanStr_(r[1]); });
  const add = SH_CFG_DEF.filter(d => !(d[1] in have));
  if (add.length) sh.getRange(sh.getLastRow() + 1, 1, add.length, 3).setValues(add.map(d => [d[1], d[2], d[3]]));
  const list = v => String(v || '').split(/[,，\n]/).map(x => x.trim()).filter(Boolean);
  const c = {};
  SH_CFG_DEF.forEach(d => { c[d[0]] = (d[1] in have && have[d[1]] !== '') ? have[d[1]] : d[2]; });
  ['farExcept', 'amCols', 'pmCols', 'asstAmCols', 'asstPmCols', 'leaveCols', 'keepCols'].forEach(k => { c[k] = list(c[k]); });
  c.n = Math.min(6, Math.max(1, parseInt(c.n, 10) || 3));
  return (_shCfg = c);
}
// ---------- แท็บ "เงื่อนไข" (1 แถว = 1 กฎ · แก้ในชีตได้เอง) ----------
// ใคร     : ชื่อตามตาราง คั่นด้วยจุลภาค หรือ ทุกคน / เทค / ผู้ช่วย  (ว่าง = ยังไม่ใช้กฎนี้)
// จุด     : คำในชื่อคอลัมน์ตารางงาน คั่นด้วยจุลภาค หรือ /  (คอลัมน์ที่มีคำในแถว "ยกเว้นคอลัมน์ที่มีคำ" ของแท็บตั้งค่า ไม่นับ)
// เมื่อไร  : ทุกวัน / วันที่อยู่เวรเที่ยง / วันที่ลงเวรดึก / วันที่ลงเวรบ่าย
// วิธีแก้  : เตือนอย่างเดียว / สลับกับช่องแทน / ห้ามสลับเข้า / อยู่ประจำทั้งเดือน (อยู่จุดเดิมทั้งเดือน ไม่ถูกสลับ ไม่ถูกเลือกไปแทน · จุดเว้นว่างได้)
//           สลับเวรเที่ยงกับคนถัดไป = วันที่อยู่จุดนี้และอยู่เวรเที่ยงด้วย → ระบบสลับเวรเที่ยงกับคนเวรเที่ยงวันทำการถัดไปให้อัตโนมัติ
// ทุกช่องเป็นตัวเลือก (เมนู) · 1 แถว = 1 คน (หรือ ทุกคน/เทค/ผู้ช่วย) · เพิ่มแถวได้
const SH_RULES = 'เงื่อนไข';
const SH_RULE_WHEN = ['ทุกวัน', 'วันที่อยู่เวรเที่ยง', 'วันที่ลงเวรดึก', 'วันที่ลงเวรบ่าย'];
const SH_RULE_ACT = ['เตือนอย่างเดียว', 'สลับกับช่องแทน', 'ห้ามสลับเข้า', 'อยู่ประจำทั้งเดือน', 'สลับเวรเที่ยงกับคนถัดไป'];
const SH_DUTY_NEXT = /เวรเที่ยงกับคนถัดไป/;
const SH_RULE_DEF = [
  ['ทุกคน', 'ตะพง, เนินพระ, เกาะหวาย, IR, IVR, ห้อง 2, X-Ray 2', 'วันที่อยู่เวรเที่ยง', 'สลับกับช่องแทน', 'คนอยู่เวรเที่ยงไม่ควรอยู่จุดไกล'],
  ['', 'ตะพง', 'ทุกวัน', 'สลับกับช่องแทน', 'ใส่ชื่อคนที่ไม่ไปตะพง ในช่อง "ใคร"'],
  ['', 'เนินพระ', 'ทุกวัน', 'สลับกับช่องแทน', 'ใส่ชื่อคนที่ไม่ไปเนินพระ'],
  ['', 'เกาะหวาย', 'ทุกวัน', 'สลับกับช่องแทน', 'ใส่ชื่อคนที่ไม่ไปเกาะหวาย'],
  ['', 'IR, IVR', 'ทุกวัน', 'สลับกับช่องแทน', 'ใส่ชื่อคนที่ไม่ไป IR'],
  ['', 'ห้อง 2, X-Ray 2', 'ทุกวัน', 'สลับกับช่องแทน', 'ใส่ชื่อคนที่ไม่ไปห้อง 2'],
  ['ทุกคน', 'X-Ray 2, ห้อง 2', 'วันที่อยู่เวรเที่ยง', 'สลับเวรเที่ยงกับคนถัดไป', 'อยู่ X-Ray 2 แล้วตรงเวรเที่ยง → สลับเวรเที่ยงกับคนถัดไปอัตโนมัติ']
];
function shRules_() {
  const ss = shSS_();
  let sh = ss.getSheetByName(SH_RULES);
  if (!sh) sh = shLock_(() => {
    let t = ss.getSheetByName(SH_RULES);
    if (t) return t;
    t = ss.insertSheet(SH_RULES);
    t.getRange('A:E').setNumberFormat('@');
    t.getRange(1, 1, 1, 5).setValues([['ใคร (ชื่อ คั่นด้วย , หรือ ทุกคน/เทค/ผู้ช่วย)', 'จุด (คำในชื่อคอลัมน์ คั่นด้วย ,)', 'เมื่อไร', 'วิธีแก้', 'หมายเหตุ']])
      .setFontWeight('bold').setBackground('#efe7ff').setWrap(true);
    t.getRange(2, 1, SH_RULE_DEF.length, 5).setValues(SH_RULE_DEF);
    t.getRange(2, 3, 200, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(SH_RULE_WHEN, true).build());
    t.getRange(2, 4, 200, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(SH_RULE_ACT, true).build());
    t.setFrozenRows(1); t.setColumnWidth(1, 260); t.setColumnWidth(2, 300); t.setColumnWidth(3, 150); t.setColumnWidth(4, 150); t.setColumnWidth(5, 260);
    return t;
  });
  // เพิ่มกฎ "สลับเวรเที่ยงกับคนถัดไป" ให้แท็บเงื่อนไขเดิมครั้งเดียว
  const PP = PropertiesService.getScriptProperties();
  if (!PP.getProperty('SH_RULE_DUTYNEXT_V1')) {
    try {
      const last = sh.getLastRow(), has = last > 1 && sh.getRange(2, 4, last - 1, 1).getDisplayValues().some(r => SH_DUTY_NEXT.test(r[0]));
      if (!has) sh.getRange(last + 1, 1, 1, 5).setNumberFormat('@').setValues([SH_RULE_DEF[SH_RULE_DEF.length - 1]]);
      PP.setProperty('SH_RULE_DUTYNEXT_V1', '1');
    } catch (e) {}
  }
  const n = sh.getLastRow() - 1;
  if (n < 1) return [];
  const list = v => String(v || '').split(/[,，\n\/]/).map(x => x.trim()).filter(Boolean);
  return sh.getRange(2, 1, n, 4).getDisplayValues().map(r => {
    const who = list(r[0]);
    return { who, all: who.includes('ทุกคน'), grp: who.includes('เทค') ? 'tech' : (who.includes('ผู้ช่วย') ? 'asst' : ''),
      w: list(r[1]), when: cleanStr_(r[2]) || 'ทุกวัน', act: cleanStr_(r[3]) || 'เตือนอย่างเดียว' };
  }).filter(x => x.who.length && (x.w.length || /อยู่ประจำ/.test(x.act)));
}
// อัปเดตตัวเลือก (เมนู) ในแท็บเงื่อนไข: ชื่อคน / จุดงาน จากตารางเดือนนี้ — ทำเฉพาะตอนรายชื่อเปลี่ยน
function shRuleMenus_(names, posts) {
  try {
    const who = ['ทุกคน', 'เทค', 'ผู้ช่วย'].concat(names.filter((n, i, a) => n && n !== '/' && a.indexOf(n) === i).sort((a, b) => a.localeCompare(b, 'th'))).slice(0, 480);
    const where = posts.filter((p, i, a) => p && a.indexOf(p) === i).slice(0, 480);
    const sig = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, who.join('|') + '#' + where.join('|') + '#' + SH_RULE_ACT.join('|')));
    const P = PropertiesService.getScriptProperties();
    if (P.getProperty('SH_RULE_SIG') === sig) return;
    const sh = shSS_().getSheetByName(SH_RULES);
    if (!sh) return;
    const dv = list => SpreadsheetApp.newDataValidation().requireValueInList(list, true).setAllowInvalid(true).build();
    sh.getRange(2, 1, 200, 1).setDataValidation(dv(who));
    if (where.length) sh.getRange(2, 2, 200, 1).setDataValidation(dv(where));
    sh.getRange(2, 3, 200, 1).setDataValidation(dv(SH_RULE_WHEN));
    sh.getRange(2, 4, 200, 1).setDataValidation(dv(SH_RULE_ACT));
    P.setProperty('SH_RULE_SIG', sig);
  } catch (e) {}
}

// คอลัมน์ในแท็บเวรเที่ยง (หาจากคำในหัวตาราง) — จำนวนคนลงเวร/ขึ้นเวรตามแท็บตั้งค่า
function shDutyCols_() {
  const cols = [{ key: 'tech', head: 'เทค', re: /^เทค\s*$/, file: 'duty' }, { key: 'asst', head: 'ผู้ช่วย', re: /^ผู้ช่วย\s*$/, file: 'duty' }], N = shCfg_().n;
  // เทค: ลงเวรดึก 1 / แทนลงเวรดึก 1 …  ·  ผู้ช่วย (key ขึ้นต้น x): ผู้ช่วยลงเวรดึก 1 / แทนผู้ช่วยลงเวรดึก 1 …
  [['am', 'ลงเวรดึก'], ['pm', 'ลงเวรบ่าย'], ['xam', 'ผู้ช่วยลงเวรดึก'], ['xpm', 'ผู้ช่วยลงเวรบ่าย']].forEach(([s, w]) => { for (let i = 1; i <= N; i++) {
    cols.push({ key: s + i + 'W', head: w + ' ' + i, re: new RegExp('^' + w + '\\s*' + i + '$'), file: 'relief' });
    cols.push({ key: s + i, head: 'แทน' + w + ' ' + i, re: new RegExp('^แทน' + w + '\\s*' + i + '$'), file: 'relief' });
  } });
  return cols;
}
const SH_NO_COVER = 'ไม่ต้องแทน';
const SH_ROLES = { tech: 'เทค', asst: 'ผู้ช่วย' };

// ล็อกกันคนกดพร้อมกัน (ถ้าถือล็อกอยู่แล้วไม่ต้องรอซ้ำ)
function shLock_(fn) {
  const lock = LockService.getScriptLock(), had = lock.hasLock();
  if (!had) lock.waitLock(15000);
  try { return fn(); } finally { if (!had) lock.releaseLock(); }
}

let _shSS = null;
function shSS_() {
  if (_shSS) return _shSS;
  _shSS = shSSOpen_();
  return _shSS;
}
function shSSOpen_() {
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

// ---------- แยกไฟล์: ตารางงานเทค / ตารางงานผู้ช่วย / เวรเที่ยง อยู่คนละไฟล์ ----------
// ไฟล์ "ตารางเวร" เดิม = ไฟล์ตั้งค่า (ตั้งค่า · เงื่อนไข · จับคู่ชื่อ · แทนคนลา · ประวัติแลกเวร)
// ครั้งแรกที่เปิด ระบบสร้างไฟล์ใหม่ให้เอง แล้วย้ายแท็บรายเดือนเดิมไปไว้ในไฟล์ใหม่
const SH_FILES = {
  tech: { prop: 'SHIFT_TECH_SS_ID', title: 'ตารางงานรังสีเทคนิค', prefix: () => SH_GROUPS.tech.tab },
  asst: { prop: 'SHIFT_ASST_SS_ID', title: 'ตารางงานผู้ช่วย', prefix: () => SH_GROUPS.asst.tab },
  duty: { prop: 'SHIFT_DUTY_SS_ID', title: 'ตารางเวรเที่ยง', prefix: () => 'เวรเที่ยง ' },
  relief: { prop: 'SHIFT_RELIEF_SS_ID', title: 'ตารางลงเวรดึก-บ่าย', prefix: () => 'ลงเวร ' }
};
const _shFile = {};
function shFileSS_(kind) {
  if (_shFile[kind]) return _shFile[kind];
  const F = SH_FILES[kind]; if (!F) throw new Error('ไม่รู้จักไฟล์: ' + kind);
  const P = PropertiesService.getScriptProperties();
  let id = P.getProperty(F.prop);
  if (id) { try { return (_shFile[kind] = SpreadsheetApp.openById(id)); } catch (e) {} }
  return (_shFile[kind] = shLock_(() => {
    id = P.getProperty(F.prop);
    if (id) { try { return SpreadsheetApp.openById(id); } catch (e) {} }
    const ss = SpreadsheetApp.create(F.title);
    ss.setSpreadsheetTimeZone(SH_TZ);
    try { DriveApp.getFileById(ss.getId()).moveTo(DriveApp.getFolderById(P.getProperty('FOLDER_ID'))); } catch (e) {}
    // ย้ายแท็บรายเดือนเดิมจากไฟล์ "ตารางเวร" มาไว้ไฟล์นี้
    const old = shSS_(), pre = F.prefix();
    const moving = old.getSheets().filter(t => t.getName().indexOf(pre) === 0);
    moving.forEach(t => { const c = t.copyTo(ss); c.setName(t.getName()); });
    if (moving.length) {
      ss.getSheets().forEach(t => { if (moving.every(m => m.getName() !== t.getName()) && ss.getSheets().length > 1) ss.deleteSheet(t); });
      moving.forEach(t => { try { old.deleteSheet(t); } catch (e) {} });
    }
    P.setProperty(F.prop, ss.getId());
    return ss;
  }));
}
// ลบแผ่นงานเปล่าที่ไฟล์ใหม่มีมาให้ (แผ่น1 / Sheet1) หลังมีแท็บจริงแล้ว
function shDropBlank_(ss) {
  ss.getSheets().forEach(t => { if (/^(Sheet|แผ่น|ชีต)\s*1$/.test(t.getName()) && ss.getSheets().length > 1 && t.getLastRow() === 0) ss.deleteSheet(t); });
}

// 'YYYY-MM' → ปี/เดือน/จำนวนวัน
function shYm_(ym) {
  const m = String(ym || '').match(/^(\d{4})-(\d{2})$/);
  const now = new Date();
  const y = m ? +m[1] : +Utilities.formatDate(now, SH_TZ, 'yyyy');
  const mo = m ? +m[2] : +Utilities.formatDate(now, SH_TZ, 'M');
  if (mo < 1 || mo > 12) throw new Error('เดือนไม่ถูกต้อง');
  return { y, mo, ym: y + '-' + ('0' + mo).slice(-2), days: new Date(y, mo, 0).getDate(), suf: SH_TH_MS[mo - 1] + ' ' + (y + 543) };
}
function shPrevYm_(M) { return shYm_(M.mo === 1 ? (M.y - 1) + '-12' : M.y + '-' + ('0' + (M.mo - 1)).slice(-2)); }
const shGroup_ = g => { if (!SH_GROUPS[g]) throw new Error('ไม่รู้จักตาราง: ' + g); return SH_GROUPS[g]; };
const shTab_ = (g, M) => shGroup_(g).tab + M.suf;
const shDutyTab_ = M => 'เวรเที่ยง ' + M.suf;
const shReliefTab_ = M => 'ลงเวร ' + M.suf;
const SH_COVER = 'แทนคนลา';

/* ---------------- ตารางงาน (เทค / ผู้ช่วย) ---------------- */
function shSheet_(M, g, create) {
  const ss = shFileSS_(g), sh = ss.getSheetByName(shTab_(g, M));
  if (sh || !create) return sh;
  return shLock_(() => { const t = shCreateTab_(ss, M, g); shDropBlank_(ss); return t; });
}

function shCreateTab_(ss, M, g) {
  let sh = ss.getSheetByName(shTab_(g, M));
  if (sh) return sh;
  const G = shGroup_(g), P = shPrevYm_(M), psh = ss.getSheetByName(shTab_(g, P));
  let posts = psh ? shRead_(psh, P).posts : [];
  if (!posts.length) posts = G.posts;
  sh = ss.insertSheet(shTab_(g, M));
  const W = posts.length + 1;
  sh.getRange(1, 1, M.days + SH_FIRST_ROW, W).setNumberFormat('@');
  sh.getRange(1, 1).setValue(G.title + ' ประจำเดือน' + SH_TH_M[M.mo - 1] + ' ' + (M.y + 543)).setFontWeight('bold');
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

// อ่านแท็บ → posts (หัวคอลัมน์) + grid[วัน-1][คอลัมน์] = ชื่อ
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

/* ---------------- ตารางเวรเที่ยง (วันที่ | เทค | ผู้ช่วย) + ตารางลงเวรดึก-บ่าย (คนละไฟล์) ---------------- */
// kind: 'duty' = แท็บ "เวรเที่ยง …" ในไฟล์ตารางเวรเที่ยง · 'relief' = แท็บ "ลงเวร …" ในไฟล์ตารางลงเวรดึก-บ่าย
function shDutySheet_(M, create, kind) {
  kind = kind || 'duty';
  const ss = shFileSS_(kind), tab = kind === 'duty' ? shDutyTab_(M) : shReliefTab_(M);
  let sh = ss.getSheetByName(tab);
  if (sh || !create) return sh;
  return shLock_(() => {
    sh = ss.getSheetByName(tab);
    if (sh) return sh;
    const COLS = shDutyCols_().filter(c => c.file === kind), W = COLS.length + 1;
    sh = ss.insertSheet(tab);
    sh.getRange(1, 1, M.days + 2, W).setNumberFormat('@');
    sh.getRange(1, 1).setValue((kind === 'duty' ? 'ตารางเวรเที่ยง ' : 'ตารางลงเวรดึก / ลงเวรบ่าย ') + SH_TH_M[M.mo - 1] + ' ' + (M.y + 543) + ' (วันทำการ)').setFontWeight('bold');
    sh.getRange(2, 1, 1, W).setValues([['วันที่'].concat(COLS.map(c => c.head))]).setFontWeight('bold')
      .setBackground('#efe7ff').setHorizontalAlignment('center').setWrap(true);
    const days = [];
    for (let d = 1; d <= M.days; d++) days.push([String(d)]);
    sh.getRange(3, 1, M.days, 1).setValues(days).setHorizontalAlignment('center');
    for (let d = 1; d <= M.days; d++) {
      const wd = new Date(M.y, M.mo - 1, d).getDay();
      if (wd === 0 || wd === 6) sh.getRange(2 + d, 1, 1, W).setBackground('#d9d9d9');
    }
    sh.setFrozenRows(2);
    for (let c = 2; c <= W; c++) sh.setColumnWidth(c, kind === 'duty' ? 140 : 100);
    shDropBlank_(ss);
    return sh;
  });
}
// อ่านหัวคอลัมน์ + แถววันที่ของแท็บหนึ่ง
function shDutyScan_(sh, M) {
  const o = { sh, head: [], rows: {}, vals: [] };
  if (!sh) return o;
  const W = Math.max(sh.getLastColumn(), 2);
  o.head = sh.getRange(2, 1, 1, W).getDisplayValues()[0].map(cleanStr_);
  if (sh.getLastRow() >= 3) sh.getRange(3, 1, sh.getLastRow() - 2, W).getDisplayValues().forEach((r, i) => {
    const d = parseInt(r[0], 10);
    if (!(d >= 1 && d <= M.days) || o.rows[d]) return;
    o.rows[d] = { row: 3 + i, v: r };
  });
  return o;
}
// แท็บเวรเที่ยงเดิมที่ยังมีคอลัมน์ลงเวรดึก/บ่าย → ย้ายไปไฟล์ตารางลงเวรดึก-บ่าย แล้วลบออกจากแท็บเวรเที่ยง
const _shSplit = {};
function shDutySplit_(M) {
  if (_shSplit[M.ym]) return;
  _shSplit[M.ym] = 1;
  const dsh = shDutySheet_(M, false, 'duty');
  if (!dsh) return;
  const RC = shDutyCols_().filter(c => c.file === 'relief');
  let D = shDutyScan_(dsh, M);
  const legacy = [];
  D.head.forEach((h, j) => { if (j > 0 && (RC.some(c => c.re.test(h)) || /ลงเวร/.test(h))) legacy.push(j); });
  if (!legacy.length) return;
  shLock_(() => {
    D = shDutyScan_(dsh, M);
    const rsh = shDutySheet_(M, true, 'relief'), R = shDutyScan_(rsh, M);
    RC.forEach(c => {
      const j = D.head.findIndex(h => c.re.test(h)), k = R.head.findIndex(h => c.re.test(h));
      if (j < 0 || k < 0) return;
      for (let d = 1; d <= M.days; d++) {
        const v = D.rows[d] ? cleanStr_(D.rows[d].v[j]) : '';
        if (v && R.rows[d] && !cleanStr_(R.rows[d].v[k])) rsh.getRange(R.rows[d].row, k + 1).setNumberFormat('@').setValue(v);
      }
    });
    legacy.sort((x, y) => y - x).forEach(j => dsh.deleteColumn(j + 1));
  });
}
// คืน { list:[{tech, asst, am1W, am1, …}], rowOf, col:{key: คอลัมน์}, put(key, day, val) }
function shReadDuty_(M, create) {
  const COLS = shDutyCols_();
  const empty = () => { const o = {}; COLS.forEach(c => { o[c.key] = ''; }); return o; };
  const list = [];
  for (let d = 0; d < M.days; d++) list.push(empty());
  if (create) shDutySplit_(M);
  const out = { list, rowOf: {}, col: {}, at: {} };
  out.put = (k, day, val) => {
    const a = out.at[k];
    if (!a || !a.rows[day]) throw new Error('เลือกช่องไม่ถูกต้อง');
    a.sh.getRange(a.rows[day], a.col).setNumberFormat('@').setValue(val);
    list[day - 1][k] = val;
  };
  ['duty', 'relief'].forEach(kind => {
    const sh = shDutySheet_(M, create, kind);
    // ยังไม่มีแท็บลงเวรของเดือนเก่า → อ่านคอลัมน์ลงเวรจากแท็บเวรเที่ยงแบบเดิม (ถ้ามี)
    const src = sh || (kind === 'relief' ? shDutySheet_(M, false, 'duty') : null);
    if (!src) return;
    const S = shDutyScan_(src, M);
    let W = S.head.length;
    COLS.filter(c => c.file === kind).forEach(c => {
      let j = S.head.findIndex(h => c.re.test(h));
      if (j < 0 && create && sh) {   // แท็บที่ยังไม่มีคอลัมน์นี้ → เพิ่มต่อท้าย
        j = W++;
        sh.getRange(2, j + 1).setValue(c.head).setFontWeight('bold').setBackground('#efe7ff');
        sh.getRange(3, j + 1, M.days, 1).setNumberFormat('@');
      }
      if (j < 0) return;
      const rows = {};
      Object.keys(S.rows).forEach(d => { rows[d] = S.rows[d].row; list[d - 1][c.key] = cleanStr_(S.rows[d].v[j]); });
      out.col[c.key] = j + 1;
      out.at[c.key] = { sh: src, col: j + 1, rows };
      if (kind === 'duty') Object.assign(out.rowOf, rows);
    });
    if (kind === 'relief' && !Object.keys(out.rowOf).length) Object.keys(S.rows).forEach(d => { out.rowOf[d] = S.rows[d].row; });
  });
  return out;
}

/* ---------------- แทนคนลา (วันที่ | คนลา | คนแทน | ยืนยันโดย) ---------------- */
function shCoverSheet_() {
  const ss = shSS_();
  let sh = ss.getSheetByName(SH_COVER);
  if (sh) return sh;
  return shLock_(() => {
    sh = ss.getSheetByName(SH_COVER);
    if (sh) return sh;
    sh = ss.insertSheet(SH_COVER);
    sh.getRange('A:D').setNumberFormat('@');
    sh.getRange(1, 1, 1, 4).setValues([['วันที่', 'คนลา', 'คนแทน', 'ยืนยันโดย']]).setFontWeight('bold').setBackground('#efe7ff');
    sh.setFrozenRows(1);
    return sh;
  });
}
// คืน { 'YYYY-MM-DD|ชื่อคนลา': 'คนแทน' } ของเดือนนี้
function shReadCovers_(M) {
  const sh = shCoverSheet_(), n = sh.getLastRow() - 1, out = {};
  if (n > 0) sh.getRange(2, 1, n, 3).getDisplayValues().forEach(r => {
    if (String(r[0]).slice(0, 7) === M.ym && cleanStr_(r[1])) out[r[0] + '|' + cleanStr_(r[1])] = cleanStr_(r[2]);
  });
  return out;
}

/* ---------------- จับคู่ชื่อ ---------------- */
// ชื่อในตาราง (ชื่อต้น/ชื่อย่อ) → ชื่อ-สกุลในระบบใบลา ตามแท็บ "จับคู่ชื่อ"
// ไม่มีในแท็บ: ใช้ชื่อต้นที่ตรงกันพอดี (ถ้าบุคลากรมีชื่อต้นนั้นคนเดียว)
const SH_PREFIX = /^(นาย|นางสาว|นาง|น\.ส\.)\s*/;
function shName_(s) { return String(s || '').replace(SH_PREFIX, '').trim().split(/\s+/)[0] || ''; }
const shFull_ = s => String(s || '').replace(SH_PREFIX, '').replace(/\s+/g, '');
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
function shMapAdd_(names, map) {
  const add = names.filter(n => n && n !== '/' && n !== '-' && !(n in map));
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
function shCanon_(s, map, names) {
  s = cleanStr_(s);
  if (!s || s === '/' || s === '-') return '';
  if (map[s]) return shFull_(map[s]);
  if (/\s/.test(s.replace(SH_PREFIX, ''))) return shFull_(s);   // ชื่อ-สกุลเต็ม
  const f = shName_(s), hit = names.filter(p => shName_(p) === f);
  return hit.length === 1 ? shFull_(hit[0]) : f;
}

// ตรวจรหัส: EDIT_PIN (รหัสแก้ไขกลาง ใช้ร่วมกันทุกคน) หรือ ADMIN_PIN — ใช้ตัวเดียวกับระบบใบลา (auth_ ใน Leave.gs)
function shWho_(pin) { return auth_({ p: pin }); }
function shAdmin_(pin) {
  if (String(pin == null ? '' : pin).trim() !== ADMIN_PIN) throw new Error('รหัสผู้ดูแลระบบไม่ถูกต้อง');
  return { admin: true, name: 'ผู้ดูแลระบบ' };
}

/* ---------------- อื่นๆ ---------------- */
function shLeaves_(M) {
  const first = M.ym + '-01', last = M.ym + '-' + ('0' + M.days).slice(-2);
  let leaves = [];
  try { leaves = JSON.parse(getData()).leaves || []; } catch (e) {}
  return leaves.filter(l => !l.cancelled && l.type !== 'cancel' && l.s && l.e && l.s <= last && l.e >= first)
    .map(l => ({ name: l.name, type: l.type, s: l.s, e: l.e }));   // คนแทนในตารางเวร ไม่เกี่ยวกับ "ผู้ปฏิบัติหน้าที่แทน" ในใบลา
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
    log.getRange(1, 1, 1, 4).setValues([['เวลา', 'เดือน', 'ยืนยันโดย', 'รายละเอียด']]).setFontWeight('bold');
    log.setFrozenRows(1);
  }
  log.appendRow([Utilities.formatDate(new Date(), SH_TZ, 'yyyy-MM-dd HH:mm'), M.ym, by, text]);
}
function shHol_() { try { return String((JSON.parse(getData()).cfg || {}).hol || ''); } catch (e) { return ''; } }

/* ================= API (เรียกจากหน้าเว็บ) ================= */

// ดูได้ทุกคน ไม่ต้องใส่รหัส
function shiftGetMonth(ym) {
  const M = shYm_(ym);
  const out = { ym: M.ym, days: M.days, groups: {} };
  const names = {};
  Object.keys(SH_GROUPS).forEach(g => {
    const d = shRead_(shSheet_(M, g, true), M);
    out.groups[g] = { label: SH_GROUPS[g].label, posts: d.posts, grid: d.grid };
    d.grid.forEach(r => r.forEach(n => { names[n] = 1; }));
  });
  out.duty = shReadDuty_(M, true).list;
  out.duty.forEach(x => { names[x.tech] = 1; names[x.asst] = 1; });
  const P = shPrevYm_(M), pd = shFileSS_('duty').getSheetByName(shDutyTab_(P)) ? shReadDuty_(P, false).list : [];
  out.prevDuty = pd.length ? pd[pd.length - 1] : null;
  out.map = shReadMap_();
  shMapAdd_(Object.keys(names), out.map);
  out.people = peopleFull_().map(p => p.name).filter(Boolean);
  out.cfg = Object.assign({}, shCfg_(), { rules: shRules_() });
  // ตัวเลือก "ใคร" = ชื่อ-สกุลบุคลากรทุกคน (ยกเว้นรังสีแพทย์) ไม่ใส่ชื่อเล่น
  const staffNames = peopleFull_().filter(p => p.name && !/^รังสีแพทย์/.test(String(p.pos || '').trim())).map(p => p.name);
  shRuleMenus_(staffNames.length ? staffNames : Object.keys(names), out.groups.tech.posts.concat(out.groups.asst.posts));
  out.leaves = shLeaves_(M);
  out.covers = shReadCovers_(M);
  out.hol = shHol_();
  return JSON.stringify(out);
}

// แลกตารางงาน: สลับจุดงานของ 2 คนในวันเดียวกัน · มีผลทันที
// r = { ym, group:'tech'|'asst', a:{day, col, name}, b:{day, col, name} }
function shiftSwap(pin, r) {
  const M = shYm_(r && r.ym), g = r.group || 'tech';
  shGroup_(g);
  return shLock_(() => {
    const sh = shSheet_(M, g, true), d = shRead_(sh, M);
    const A = r.a || {}, B = r.b || {};
    const okCell = x => x && x.day >= 1 && x.day <= M.days && x.col >= 0 && x.col < d.posts.length;
    if (!okCell(A) || !okCell(B)) throw new Error('เลือกช่องไม่ถูกต้อง');
    if (A.day !== B.day) throw new Error('ตารางงานแลกได้เฉพาะวันเดียวกัน');
    if (A.col === B.col) throw new Error('เลือก 2 ช่องที่ต่างกัน');
    [A, B].forEach(x => {
      const cur = d.grid[x.day - 1][x.col];
      if (cur !== x.name) throw new Error('ตารางเปลี่ยนไปแล้ว (วันที่ ' + x.day + ' ' + d.posts[x.col] + ' ตอนนี้เป็น "' + (cur || 'ว่าง') + '") กดรีเฟรชแล้วลองใหม่');
      if (!x.name || x.name === '/') throw new Error('ช่องที่เลือกไม่มีชื่อคน');
    });
    if (A.name === B.name) throw new Error('เป็นคนเดียวกัน');
    const u = shWho_(pin);
    if (!d.rowOf[A.day]) throw new Error('ไม่พบแถววันที่ในชีต');
    sh.getRange(d.rowOf[A.day], A.col + 2).setNumberFormat('@').setValue(B.name);
    sh.getRange(d.rowOf[B.day], B.col + 2).setNumberFormat('@').setValue(A.name);
    shLogWrite_(M, u.name, '[งาน' + SH_GROUPS[g].label + '] วันที่ ' + A.day + ': ' + A.name + ' (' + d.posts[A.col] + ') ⇄ ' + B.name + ' (' + d.posts[B.col] + ')');
    return shiftGetMonth(M.ym);
  });
}

// แลกเวร: ข้ามวัน หรือยกให้ · มีผลทันที
// r = { ym, role:'tech'|'asst', a:{day, name}, b:{day, name} }  → สลับเวร 2 วัน
// r = { ym, role, a:{day, name}, to:'ชื่อคนรับ' }               → ยกเวรวันนั้นให้คนอื่น
function dutySwap(pin, r) {
  const M = shYm_(r && r.ym), role = r.role;
  if (!SH_ROLES[role]) throw new Error('ไม่รู้จักเวร: ' + role);
  return shLock_(() => {
    const D = shReadDuty_(M, true), A = r.a || {}, B = r.b || null, to = cleanStr_(r.to);
    const okDay = x => x && x.day >= 1 && x.day <= M.days && D.rowOf[x.day];
    if (!okDay(A) || (B && !okDay(B))) throw new Error('เลือกวันไม่ถูกต้อง');
    const cur = x => D.list[x.day - 1][role];
    const stale = x => { if (cur(x) !== x.name) throw new Error('ตารางงานเปลี่ยนไปแล้ว (วันที่ ' + x.day + ' ตอนนี้เป็น "' + (cur(x) || 'ว่าง') + '") กดรีเฟรชแล้วลองใหม่'); };
    stale(A);
    if (!A.name) throw new Error('วันนั้นยังไม่มีชื่อเวร');
    const put = (day, name) => D.put(role, day, name);
    const lab = 'เวรเที่ยง' + SH_ROLES[role];
    let u, text;
    if (B) {
      stale(B);
      if (A.day === B.day) throw new Error('เลือกเวรคนละวัน');
      if (!B.name) throw new Error('วันที่ ' + B.day + ' ยังไม่มีชื่อเวร (ถ้าจะยกให้ ใช้ ยกเวรให้)');
      if (A.name === B.name) throw new Error('เป็นคนเดียวกัน');
      u = shWho_(pin);
      put(A.day, B.name); put(B.day, A.name);
      text = '[' + lab + '] ' + A.name + ' วันที่ ' + A.day + ' ⇄ ' + B.name + ' วันที่ ' + B.day;
    } else {
      if (!to) throw new Error('เลือกคนรับเวร');
      if (to === A.name) throw new Error('เป็นคนเดียวกัน');
      u = shWho_(pin);
      put(A.day, to);
      text = '[' + lab + '] ' + A.name + ' ยกเวรวันที่ ' + A.day + ' ให้ ' + to;
    }
    shLogWrite_(M, u.name, text);
    return shiftGetMonth(M.ym);
  });
}

// ช่วงเช้า/เย็น: ระบุคนลงเวรดึก / ลงเวรบ่าย (field 'who' — ไม่ต้องใส่รหัส) หรือคนแทน (field 'cover', หรือ "ไม่ต้องแทน")
// r = { ym, day, group:'tech'|'asst', slot:'am'|'pm', i:1–3, field:'who'|'cover', name (ว่าง = ล้าง), other:'ชื่ออีกฝ่าย' }
// รหัสผ่าน: ของคนที่ใส่ชื่อ / คนเดิม / อีกฝ่าย (หรือผู้ดูแล)
function reliefSet(pin, r) {
  const M = shYm_(r && r.ym), slot = r.slot, i = +r.i, pre = r.group === 'asst' ? 'x' : '';
  if ((slot !== 'am' && slot !== 'pm') || !(i >= 1 && i <= shCfg_().n)) throw new Error('ช่วงเวลาไม่ถูกต้อง');
  const k = pre + slot + i + (r.field === 'who' ? 'W' : '');
  return shLock_(() => {
    const D = shReadDuty_(M, true);
    if (!(r.day >= 1 && r.day <= M.days) || !D.at[k] || !D.at[k].rows[r.day]) throw new Error('เลือกวันไม่ถูกต้อง');
    const name = cleanStr_(r.name), old = D.list[r.day - 1][k];
    // ใส่ชื่อคนลงเวรดึก / ลงเวรบ่าย ไม่ต้องใช้รหัส · ใส่คนแทนต้องใช้รหัส
    const u = r.field === 'who' ? { name: 'ไม่ใช้รหัส' } : shWho_(pin);
    D.put(k, r.day, name);
    const lab = shDutyCols_().find(c => c.key === k).head;
    shLogWrite_(M, u.name, '[' + lab + '] วันที่ ' + r.day + ': ' + (name || 'ล้าง') + (old ? ' (เดิม ' + old + ')' : '') + (r.field !== 'who' && r.other ? ' · แทน ' + cleanStr_(r.other) : ''));
    return shiftGetMonth(M.ym);
  });
}

// ตั้งคนอยู่เวรเที่ยงวันนั้น (กดจากชื่อในตารางงาน)  r = { ym, role:'tech'|'asst', day, name (ว่าง = ล้าง) }
function dutySet(pin, r) {
  const u = shWho_(pin), M = shYm_(r && r.ym), role = r.role;
  if (!SH_ROLES[role]) throw new Error('ไม่รู้จักเวร: ' + role);
  return shLock_(() => {
    const D = shReadDuty_(M, true);
    if (!(r.day >= 1 && r.day <= M.days) || !D.rowOf[r.day]) throw new Error('เลือกวันไม่ถูกต้อง');
    const name = cleanStr_(r.name), old = D.list[r.day - 1][role];
    D.put(role, r.day, name);
    shLogWrite_(M, u.name, '[เวรเที่ยง' + SH_ROLES[role] + '] วันที่ ' + r.day + ': ' + (name || 'ล้าง') + (old ? ' (เดิม ' + old + ')' : ''));
    shDutyAutoSwap_(M, role, D);
    return shiftGetMonth(M.ym);
  });
}

// ระบุคนแทนคนลา  r = { date:'YYYY-MM-DD', leaver:'ชื่อคนลา (ตามใบลา)', name:'คนแทน' (ว่าง = ล้าง) }
// รหัสผ่าน: ของคนแทน หรือคนลา (หรือผู้ดูแล)
function leaveCoverSet(pin, r) {
  const date = String(r && r.date || ''), leaver = cleanStr_(r.leaver), name = cleanStr_(r.name);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !leaver) throw new Error('ข้อมูลไม่ครบ');
  const M = shYm_(date.slice(0, 7));
  return shLock_(() => {
    const sh = shCoverSheet_(), n = sh.getLastRow() - 1;
    let row = 0, old = '';
    if (n > 0) sh.getRange(2, 1, n, 3).getDisplayValues().forEach((x, i) => { if (x[0] === date && cleanStr_(x[1]) === leaver) { row = i + 2; old = cleanStr_(x[2]); } });
    const u = shWho_(pin);
    if (!row) row = sh.getLastRow() + 1;
    sh.getRange(row, 1, 1, 4).setNumberFormat('@').setValues([[date, leaver, name, u.name]]);
    shLogWrite_(M, u.name, '[คนแทน] วันที่ ' + (+date.slice(8)) + ': ' + (name === SH_NO_COVER ? leaver + ' ไม่ต้องแทน' : name ? name + ' แทน ' + leaver : 'ล้างคนแทน ' + leaver) + (old ? ' (เดิม ' + old + ')' : ''));
    return shiftGetMonth(M.ym);
  });
}

// แก้ช่องโดยตรง (เฉพาะผู้ดูแลระบบ) r = { ym, target:'tech'|'asst'|'duty', day, col (ตาราง) | role (เวร), val }
function shiftSetCell(pin, r) {
  const u = shAdmin_(pin);
  const M = shYm_(r && r.ym), val = cleanStr_(r.val);
  return shLock_(() => {
    let old, where;
    if (r.target === 'duty') {
      const D = shReadDuty_(M, true);
      if (!D.col[r.role] || !D.rowOf[r.day]) throw new Error('เลือกช่องไม่ถูกต้อง');
      old = D.list[r.day - 1][r.role];
      D.put(r.role, r.day, val);
      where = SH_ROLES[r.role] ? 'เวรเที่ยง' + SH_ROLES[r.role] : (shDutyCols_().find(c => c.key === r.role) || {}).head || r.role;
      if (SH_ROLES[r.role]) shDutyAutoSwap_(M, r.role, D);
    } else {
      const sh = shSheet_(M, r.target, true), d = shRead_(sh, M);
      if (!d.rowOf[r.day] || !(r.col >= 0 && r.col < d.posts.length)) throw new Error('เลือกช่องไม่ถูกต้อง');
      old = d.grid[r.day - 1][r.col];
      sh.getRange(d.rowOf[r.day], r.col + 2).setNumberFormat('@').setValue(val);
      where = 'งาน' + SH_GROUPS[r.target].label + ' ' + d.posts[r.col];
    }
    shLogWrite_(M, u.name, 'แก้ ' + where + ' วันที่ ' + r.day + ': ' + (old || 'ว่าง') + ' → ' + (val || 'ว่าง'));
    return shiftGetMonth(M.ym);
  });
}

/* ================= จัดตารางอัตโนมัติ ================= */
// วันหยุด: เสาร์-อาทิตย์ + วันหยุดตายตัว + วันที่ผู้ดูแลตั้งในเว็บใบลา (ต้องตรงกับ FIX ใน LeavePage / ShiftPage)
const SH_FIX_HOL = ['01-01', '04-06', '04-13', '04-14', '04-15', '05-01', '05-04', '06-03', '07-28', '08-12', '10-13', '10-23', '12-05', '12-10', '12-31'];
function shOffDay_(M, d, hol) {
  const k = M.ym + '-' + ('0' + d).slice(-2), t = hol.split(/\s+/), wd = new Date(M.y, M.mo - 1, d).getDay();
  if (t.indexOf('-' + k) >= 0) return false;
  return wd === 0 || wd === 6 || t.indexOf(k) >= 0 || SH_FIX_HOL.indexOf(k.slice(5)) >= 0;
}
// กฎจากแท็บเงื่อนไข (ฝั่งเซิร์ฟเวอร์ ใช้ตอนจัดตาราง): คืน act ของกฎข้อแรกที่ผิด หรือ ''
function shRuleHit_(ctx, n, d, col) {
  const p = ctx.posts[col];
  if (!n || n === '/' || !p || ctx.ex.some(x => p.toLowerCase().indexOf(x.toLowerCase()) >= 0)) return '';
  for (const r of ctx.rules) {
    if (/อยู่ประจำ/.test(r.act) || SH_DUTY_NEXT.test(r.act)) continue;
    if (!(r.all || r.grp === ctx.g || r.who.some(m => ctx.same(m, n)))) continue;
    if (!r.w.some(x => p.toLowerCase().indexOf(String(x).toLowerCase()) >= 0)) continue;
    if (/เวรเที่ยง/.test(r.when) && !ctx.same(ctx.duty[d - 1][ctx.g], n)) continue;
    if (/ลงเวร/.test(r.when)) continue;   // ลงเวรดึก/บ่าย เลือกรายวันในเว็บ — ตอนจัดตารางยังไม่รู้
    return r.act;
  }
  return '';
}
const shFixedP_ = (ctx, n, p) => !!n && ctx.rules.some(r => /อยู่ประจำ/.test(r.act) && r.who.some(m => ctx.same(m, n)) &&
  (!r.w.length || r.w.some(x => String(p).toLowerCase().indexOf(String(x).toLowerCase()) >= 0)));

// กฎ "สลับเวรเที่ยงกับคนถัดไป": คนอยู่เวรเที่ยงวันไหนแล้ววันนั้นอยู่จุดตามกฎ (เช่น X-Ray 2)
// → สลับเวรเที่ยงกับคนเวรเที่ยงวันทำการถัดไป (ข้ามไปวันถัด ๆ ไปถ้าคนนั้นก็อยู่จุดตามกฎ หรือสลับแล้วผิดกฎอีก)
// g = 'tech'|'asst' · D = shReadDuty_ (ไม่ส่ง = อ่านเอง) · grid = ตารางงานที่เพิ่งจัด (ไม่ส่ง = อ่านจากชีต)
function shDutyAutoSwap_(M, g, D, grid) {
  const res = { swapped: 0, left: [] };
  try {
    const rules = shRules_().filter(r => SH_DUTY_NEXT.test(r.act));
    if (!rules.length || !SH_GROUPS[g]) return res;
    const wsh = shSheet_(M, g, false);
    if (!wsh) return res;
    const W = shRead_(wsh, M), posts = W.posts;
    grid = grid || W.grid;
    D = D || shReadDuty_(M, true);
    const map = shReadMap_(), pn = peopleFull_().map(p => p.name);
    const same = (a, b) => { const x = shCanon_(a, map, pn); return !!x && x === shCanon_(b, map, pn); };
    const ex = shCfg_().farExcept;
    // คน n วันที่ d อยู่จุดที่กฎห้ามคู่กับเวรเที่ยงไหม
    const hit = (n, d) => {
      if (!n || n === '/') return false;
      const row = grid[d - 1] || [];
      return rules.some(r => (r.all || r.grp === g || r.who.some(m => same(m, n))) &&
        row.some((x, c) => same(x, n) && posts[c] && !ex.some(e => posts[c].toLowerCase().indexOf(e.toLowerCase()) >= 0) &&
          r.w.some(w => posts[c].toLowerCase().indexOf(String(w).toLowerCase()) >= 0)));
    };
    const hol = shHol_(), work = [];
    for (let d = 1; d <= M.days; d++) if (!shOffDay_(M, d, hol) && D.at[g] && D.at[g].rows[d]) work.push(d);
    work.forEach((d, i) => {
      const p = D.list[d - 1][g];
      if (!hit(p, d)) return;
      for (let j = i + 1; j < work.length; j++) {
        const e = work[j], q = D.list[e - 1][g];
        if (!q || same(q, p) || hit(q, d) || hit(p, e)) continue;
        D.put(g, d, q); D.put(g, e, p);
        shLogWrite_(M, 'ระบบ', '[เวรเที่ยง' + SH_ROLES[g] + '] สลับอัตโนมัติตามเงื่อนไข: ' + p + ' วันที่ ' + d + ' ⇄ ' + q + ' วันที่ ' + e);
        res.swapped++;
        return;
      }
      res.left.push('เวรเที่ยงวันที่ ' + d + ' ' + p + ' (ไม่มีคนถัดไปให้สลับ)');
    });
  } catch (e) { res.left.push('สลับเวรเที่ยงไม่สำเร็จ: ' + e.message); }
  return res;
}

// ผู้ดูแลใส่แค่วันทำการแรกของเดือน → วันถัดไปวนจุดงาน (คนในคอลัมน์ที่ k ไปคอลัมน์ k+1, คนท้ายสุดวนกลับคอลัมน์แรก)
// คอลัมน์ที่ไม่วน (แท็บตั้งค่า) และคน "อยู่ประจำทั้งเดือน" อยู่คอลัมน์เดิม · วันหยุดข้าม · แล้วแก้ตามแท็บเงื่อนไขโดยสลับกับคนในช่อง "แทน"
// วันแรกยังว่าง → ต่อจากวันทำการสุดท้ายของเดือนก่อน
// r = { ym, group:'tech'|'asst', overwrite:true = จัดใหม่ทุกวันหลังวันแรก / false = เติมเฉพาะวันที่ยังว่าง }
function shiftAutoFill(pin, r) {
  shAdmin_(pin);
  const M = shYm_(r && r.ym), g = r.group || 'tech';
  shGroup_(g);
  return shLock_(() => {
    const sh = shSheet_(M, g, true), d0 = shRead_(sh, M), hol = shHol_();
    const posts = d0.posts, W = posts.length;
    if (!W) throw new Error('ยังไม่มีหัวคอลัมน์จุดงาน');
    const work = [];
    for (let d = 1; d <= M.days; d++) if (!shOffDay_(M, d, hol)) work.push(d);
    const has = d => d0.grid[d - 1].some(n => n && n !== '/');
    // แถวต้นแบบ
    let src = work.find(has), base = null, k0 = 0;
    if (src) base = d0.grid[src - 1].slice();
    else {
      const P = shPrevYm_(M), psh = shFileSS_(g).getSheetByName(shTab_(g, P));
      if (psh) {
        const pd = shRead_(psh, P), pw = [];
        for (let d = 1; d <= P.days; d++) if (!shOffDay_(P, d, hol) && pd.grid[d - 1].some(n => n && n !== '/')) pw.push(d);
        if (pw.length && pd.posts.join('|') === posts.join('|')) { base = pd.grid[pw[pw.length - 1] - 1].slice(); k0 = 1; }
      }
      if (!base) throw new Error('ใส่ชื่อวันทำการแรกของเดือนก่อน (หรือให้เดือนก่อนมีตารางที่จุดงานเหมือนกัน)');
    }
    const map = shReadMap_(), pn = peopleFull_().map(p => p.name);
    const ctx = { g, posts, rules: shRules_(), ex: shCfg_().farExcept, duty: shReadDuty_(M, true).list,
      same: (a, b) => { const x = shCanon_(a, map, pn); return !!x && x === shCanon_(b, map, pn); } };
    // คอลัมน์ที่วน = ทุกคอลัมน์ ยกเว้นคนอยู่ประจำ
    const rot = [];
    const keep = shCfg_().keepCols;
    for (let c = 0; c < W; c++) if (!shFixedP_(ctx, base[c], posts[c]) && !(keep.some(x => posts[c].toLowerCase().indexOf(x.toLowerCase()) >= 0) && !ctx.ex.some(x => posts[c].toLowerCase().indexOf(x.toLowerCase()) >= 0))) rot.push(c);   // คอลัมน์ "แทน …" วนเสมอ
    const startIdx = src ? work.indexOf(src) + 1 : 0;
    let filled = 0, fixed = 0;
    const left = [];
    const out = d0.grid.map(row => row.slice());
    work.slice(startIdx).forEach((d, j) => {
      if (!r.overwrite && has(d)) return;
      const k = j + 1 - (src ? 0 : 1) + k0, row = base.slice();   // วันที่ j หลังต้นแบบ → เลื่อน k ช่อง
      rot.forEach((c, idx) => { row[c] = base[rot[(idx - (k % rot.length) + rot.length * 1000) % rot.length]]; });
      // แก้ตามเงื่อนไข: สลับกับคนช่อง "แทน" ที่ไม่ผิดกฎทั้งสองฝั่ง
      for (let c = 0; c < W; c++) {
        const act = shRuleHit_(ctx, row[c], d, c);
        if (!act || act === 'เตือนอย่างเดียว') continue;
        const t = rot.find(x => x !== c && /แทน/.test(posts[x]) && row[x] && row[x] !== '/' &&
          !shFixedP_(ctx, row[x], posts[x]) && !shRuleHit_(ctx, row[x], d, c) && !shRuleHit_(ctx, row[c], d, x));
        if (t != null) { const tmp = row[c]; row[c] = row[t]; row[t] = tmp; fixed++; }
        else left.push('วันที่ ' + d + ' ' + row[c] + ' (' + posts[c] + ')');
      }
      out[d - 1] = row; filled++;
    });
    // เขียนลงชีตทีละแถว (เฉพาะวันที่จัด)
    for (let d = 1; d <= M.days; d++) {
      if (out[d - 1].join('|') === d0.grid[d - 1].join('|') || !d0.rowOf[d]) continue;
      sh.getRange(d0.rowOf[d], 2, 1, W).setNumberFormat('@').setValues([out[d - 1]]);
    }
    shLogWrite_(M, 'ผู้ดูแลระบบ', '[จัดตารางอัตโนมัติ งาน' + SH_GROUPS[g].label + '] ' + filled + ' วัน · แก้ตามเงื่อนไข ' + fixed + ' จุด' + (left.length ? ' · แก้ไม่ได้ ' + left.length : ''));
    const ds = shDutyAutoSwap_(M, g, null, out);
    left.push.apply(left, ds.left);
    const res = JSON.parse(shiftGetMonth(M.ym));
    res.auto = { filled, fixed, dutySwapped: ds.swapped, left: left.slice(0, 30), from: src ? 'วันที่ ' + src : 'ต่อจากเดือนก่อน' };
    return JSON.stringify(res);
  });
}

// ตรวจรหัสผู้ดูแล + ลิงก์ชีตทุกไฟล์ (ตั้งค่า / งานเทค / งานผู้ช่วย / เวรเที่ยง)
function shiftAdmin(pin) {
  shAdmin_(pin);
  return { settings: shSS_().getUrl(), tech: shFileSS_('tech').getUrl(), asst: shFileSS_('asst').getUrl(), duty: shFileSS_('duty').getUrl(), relief: shFileSS_('relief').getUrl() };
}
