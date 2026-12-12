# โค้ด Apps Script ของเว็บงานรังสีวิทยา (ใบลา + คลัง X-ray + Daily QA + ระบบคิว)

ไฟล์ในโฟลเดอร์นี้ = สำเนาโค้ดในโปรเจกต์ Apps Script "เว็บงานรังสีวิทยา" (บัญชี forinnovation3010)

- `*.gs`, `Nav.html`, `LeavePage.html`, `XrayPage.html`, `QAPage.html`, `QueuePage.html` → วางในโปรเจกต์ Apps Script
- ระบบคิว (`Queue.gs` + `QueuePage.html`): ชีต "ข้อมูลระบบคิวตรวจ" สร้างเองครั้งแรก (ID ใน Script Properties → QUEUE_SS_ID), ไม่ใช้รหัสเจ้าหน้าที่
  - ลิงก์ตรง: `web/queue.html?tab=register` · `?tab=station&room=ห้อง 2` · `?tab=qa` · `?view=tv` · คนไข้ `?view=check` / `?t=รหัสบัตร`
- `build_static.js` → สร้างหน้าเว็บใน `../web/` (GitHub Pages) จากไฟล์ HTML ชุดนี้: `node apps-script/build_static.js`

แก้โค้ดแล้วต้องทำ 2 อย่าง: วางโค้ดใน Apps Script + Deploy เวอร์ชันใหม่ (รายการเดิม) และรัน build_static.js แล้ว push
หมายเหตุ: ADMIN_PIN และ EDIT_PIN ใน Leave.gs ของจริงตั้งไว้ใน Apps Script — สำเนานี้ใส่ค่าแทนไว้ (ไม่มีรหัสรายคนแล้ว ใช้กด PIN: ADMIN_PIN = ผู้ดูแล, EDIT_PIN = แก้ไข/ลบใบลา)
