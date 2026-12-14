# Smart Life Hub — ศูนย์ควบคุมบ้านอัจฉริยะ (Tuya / Smart Life Dashboard)

เว็บแอป Full-stack สำหรับดูสถานะและควบคุมอุปกรณ์ **Smart Life** ผ่าน **Tuya IoT Cloud API v2.0** สร้างด้วย **Next.js (TypeScript) + Tailwind CSS + SQLite**

## ฟีเจอร์หลัก
- **รองรับอุปกรณ์หลากหลาย (Dynamic DP Discovery + Smart Controls)**:
  - สวิตช์ไฟหลายช่อง / ปลั๊กอัจฉริยะ (พร้อมกำลังไฟ W, แรงดัน V, กระแส mA, พลังงานสะสม kWh)
  - หลอดไฟอัจฉริยะ (ความสว่าง, โทนแสง Warm–Cool, สี RGB)
  - แอร์ / รีโมท IR (อุณหภูมิ, โหมด Cool/Dry/Fan/Auto, ความเร็วพัดลม)
  - เซนเซอร์ (อุณหภูมิ, ความชื้น, ประตู/หน้าต่าง, แบตเตอรี่)
  - ม่านไฟฟ้า, กล้องวงจรปิด และตัวควบคุมอัตโนมัติ (Generic DP Fallback)
- **จัดกลุ่มตามห้อง** พร้อมค้นหาและกรองสถานะ Online / Offline / Active
- **Tap-to-Run Scenes**: กดเรียกใช้ซีนจากแอป Smart Life ได้ทันที
- **Auto-refresh**: อัปเดตสถานะอัตโนมัติตามรอบเวลาที่กำหนด
- **กราฟและประวัติย้อนหลัง (SQLite)**: กราฟกำลังไฟฟ้า (W), อุณหภูมิ/ความชื้น 24 ชม. และ Activity Log
- **ระบบ Login แยกสิทธิ์ (SQLite + JWT)**:
  - **Admin**: `admin` / `admin1234` (ตั้งค่า Tuya Cloud และจัดการสมาชิกได้)
  - **Member**: `family` / `family1234` (ดูสถานะและสั่งงานอุปกรณ์/ซีนได้)
- **โหมด Demo + คู่มือเชื่อมต่อ Tuya ภาษาไทยในตัว** พร้อมปุ่มสลับ **TH / EN** และ **Dark / Light Mode**

## วิธีติดตั้งและรันใช้งาน

```bash
npm install
npm run build
npm run start
```

หรือรันโหมดพัฒนา:
```bash
npm run dev
```

จากนั้นเปิดเบราว์เซอร์ไปที่ `http://localhost:3000`

## การเชื่อมต่อกับอุปกรณ์จริงในแอป Smart Life
1. เข้าสู่ระบบด้วยบัญชี Admin (`admin` / `admin1234`)
2. ไปที่แท็บ **ตั้งค่า & คู่มือ**
3. ทำตาม **คู่มือเชื่อมต่อ Tuya IoT Platform 5 ขั้นตอน** ในหน้าตั้งค่า
4. กรอก `Access ID`, `Access Secret`, เลือก `Data Center Region` และ `UID`
5. กด **ทดสอบการเชื่อมต่อ Tuya** แล้วสลับเป็น **โหมด Live** และกดบันทึก
