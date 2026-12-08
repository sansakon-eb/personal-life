# คู่มือเชื่อมต่อ Personal Life OS กับ Google Sheets, Google Drive และ Google Calendar

ระบบ **Personal Life OS** ออกแบบให้ใช้งานได้ทั้งแบบเปิดใช้งานทันที (บันทึกในเครื่องอัตโนมัติ) และเชื่อมต่อเข้ากับบัญชี Google ของคุณโดยตรงผ่าน **Google Apps Script** ฟรี 100% โดยไม่ต้องเช่าเซิร์ฟเวอร์

## ขั้นตอนการติดตั้ง (ใช้เวลาประมาณ 2 นาที)

1. **สร้าง Google Sheet ของคุณ**
   - เปิด [Google Sheets](https://sheets.new) แล้วตั้งชื่อไฟล์ เช่น `Personal Life OS Database`
   - ไปที่เมนูด้านบน **ส่วนขยาย (Extensions)** > **Apps Script**

2. **วางโค้ดหลังบ้าน (`Code.gs`)**
   - ลบโค้ดเริ่มต้น `function myFunction() {}` ออกทั้งหมด
   - คัดลอกโค้ดทั้งหมดจากไฟล์ `Code.gs` (หรือกดคัดลอกจากปุ่ม **"ตั้งค่าเชื่อมต่อ Google"** ในหน้าเว็บแอป) ไปวาง แล้วกดไอคอนบันทึก (Save)
   - *(ทางเลือกเสริม)* หากต้องการเปิดใช้งานเว็บแอปผ่านลิงก์ของ Google บนมือถือและคอมพิวเตอร์ทุกเครื่อง ให้กดปุ่ม `+` เพิ่มไฟล์ **HTML** ตั้งชื่อว่า `Index` (ตัว I ใหญ่ ไม่ต้องใส่นามสกุล .html) แล้ววางโค้ดจากไฟล์ `Index.html` ลงไป

3. **Deploy เป็น Web App และอนุญาตสิทธิ์**
   - กดปุ่มสีน้ำเงินด้านขวาบน **การทำให้ใช้งานได้ (Deploy)** > **การทำให้ใช้งานได้รายการใหม่ (New deployment)**
   - คลิกไอคอนฟันเฟือง เลือกประเภท **เว็บแอป (Web app)**
   - ตั้งค่าดังนี้:
     - **ดำเนินการในฐานะ (Execute as):** `ฉัน (Me)`
     - **ผู้ที่มีสิทธิ์เข้าถึง (Who has access):** `ทุกคน (Anyone)`
   - กด **Deploy** แล้วกด **Authorize access** (หากขึ้นหน้าเตือน Google hasn't verified this app ให้กด *Advanced* > *Go to Untitled project (unsafe)* > *Allow* เพื่ออนุญาตให้สคริปต์ของคุณเขียน Sheet, Drive และ Calendar ของคุณเอง)

4. **นำ Web App URL มาเชื่อมต่อ**
   - คัดลอก **Web App URL** ที่ลงท้ายด้วย `/exec`
   - เปิดแอป Personal Life OS กดปุ่ม **"เชื่อมต่อ Google"** มุมขวาบน วาง URL ลงไป แล้วกด **"บันทึกและซิงค์ข้อมูลตอนนี้"**

## สิ่งที่ระบบจัดการให้อัตโนมัติเมื่อกดซิงค์
- **Google Sheets:** สร้างแท็บแยกหมวดหมู่อัตโนมัติ 8 แท็บ (`Payments_Rules`, `Payments_Status`, `Transactions`, `Maintenance`, `Discipline_Rules`, `Discipline_Logs`, `Meal_MonthlyPlan`, `Custom_Recipes`)
- **Google Drive:** สร้างโฟลเดอร์ `LifeOS_Uploads/Slips` (เก็บรูปสลิปโอนเงินแต่ละงวด) และ `LifeOS_Uploads/Receipts` (เก็บรูปใบเสร็จรายจ่าย) พร้อมบันทึกลิงก์รูปลงใน Google Sheet แถวนั้นทันที
- **Google Calendar:** ซิงค์วันครบกำหนดเช็คระยะรถ ต่อใบขับขี่ ล้างแอร์ ซักโซฟา และรายการอื่นๆ ลงปฏิทิน Google Calendar พร้อมตั้งแจ้งเตือนล่วงหน้า 7 วัน และ 1 วันให้อัตโนมัติ
