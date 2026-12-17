# คู่มือนำ Smart Life Hub ไปใช้งานจริง (Production Deployment Guide)

คู่มือนี้ครอบคลุมการรัน **Smart Life Hub** + **Google Antigravity SDK AI Agent** บน Home Server (PC / Mini PC / Raspberry Pi / NAS) ด้วย Docker Compose พร้อมการเข้าถึงจากนอกบ้านอย่างปลอดภัย

---

## ขั้นตอนที่ 1: เตรียมเครื่อง Server และติดตั้ง Docker

1. บน Ubuntu / Debian / Raspberry Pi OS ให้ติดตั้ง Docker และ Docker Compose:
   ```bash
   curl -fsSL https://get.docker.com | sh
   sudo usermod -aG docker $USER
   ```
   *(ออกจากระบบแล้ว Login ใหม่เพื่อให้สิทธิ์ `docker` ทำงาน)*

2. ดึงโปรเจกต์ลงเครื่อง:
   ```bash
   git clone https://github.com/thongchaiboonsak-lang/smartlife-dashboard.git
   cd smartlife-dashboard
   ```

---

## ขั้นตอนที่ 2: ตั้งค่าไฟล์ `.env`

1. คัดลอกไฟล์ตัวอย่าง:
   ```bash
   cp .env.production.example .env
   ```

2. สร้าง `JWT_SECRET` แบบสุ่ม:
   ```bash
   openssl rand -hex 32
   ```

3. ขอ **Gemini API Key** (ฟรี) เพื่อเปิดใช้งาน AI Assistant (Google Antigravity SDK):
   - เข้าไปที่: https://aistudio.google.com/app/api-keys
   - กด **Create API Key** แล้วนำมาใส่ใน `GEMINI_API_KEY=...`

4. แก้ไขไฟล์ `.env`:
   ```env
   WEB_PORT=3000
   JWT_SECRET=ใส่ค่าที่สุ่มได้จาก_openssl
   GEMINI_API_KEY=ใส่คีย์จาก_Google_AI_Studio
   SMARTLIFE_AGENT_USER=admin
   SMARTLIFE_AGENT_PASS=รหัสผ่านใหม่ของคุณ
   MONITOR_INTERVAL_SEC=300
   ```

---

## ขั้นตอนที่ 3: สั่งรันระบบด้วย Docker Compose

```bash
docker compose up -d --build
```

ตรวจสอบสถานะคอนเทนเนอร์:
```bash
docker compose ps
```
เมื่อทั้ง `smartlife-hub-web` และ `smartlife-hub-agent` ขึ้นสถานะ `healthy` / `running` ให้เปิดเบราว์เซอร์ไปที่:
- `http://<IP-ของ-Server>:3000`

> **สำคัญ:** เข้าสู่ระบบด้วย `admin` / `admin1234` จากนั้นไปที่ **ตั้งค่า & คู่มือ** เพื่อสร้างบัญชีใหม่ที่มีรหัสผ่านแข็งแรงและลบบัญชีเริ่มต้นหรือเปลี่ยนรหัสผ่านใน `SMARTLIFE_AGENT_PASS` ให้ตรงกัน

---

## ขั้นตอนที่ 4: เชื่อมต่ออุปกรณ์ Smart Life จริง (Tuya Cloud)

1. ไปที่แท็บ **ตั้งค่า & คู่มือ** ในหน้าเว็บ
2. ทำตาม **คู่มือ 5 ขั้นตอน** ในหน้าจอเพื่อผูกแอป Smart Life กับ `https://iot.tuya.com`
3. กรอก `Access ID`, `Access Secret`, เลือก `Region` (`Western America` หรือ `Singapore`) และกรอก `UID`
4. กด **ทดสอบการเชื่อมต่อ Tuya** → เมื่อสำเร็จ ให้สลับเป็น **โหมด Live** แล้วกดบันทึก

---

## ขั้นตอนที่ 5: เข้าถึงจากนอกบ้านอย่างปลอดภัย (เลือก 1 วิธี)

### วิธี A: Cloudflare Tunnel (แนะนำ — ได้ HTTPS ฟรี ไม่ต้องเปิด Port Router)
1. สมัครและเข้า **Cloudflare Zero Trust** → **Networks → Tunnels → Create a tunnel**
2. ตั้งชื่อ Tunnel แล้วคัดลอก **Token** มาใส่ใน `.env` (`CLOUDFLARE_TUNNEL_TOKEN=...`)
3. ในหน้า Public Hostname ของ Cloudflare ชี้โดเมนของคุณไปยัง:
   - Type: `HTTP`
   - URL: `web:3000`
4. สั่งรันพร้อมโปรไฟล์ Cloudflare:
   ```bash
   docker compose --profile cloudflare up -d
   ```

### วิธี B: Tailscale VPN (ส่วนตัว 100% ไม่ต้องมีโดเมน)
1. ติดตั้ง Tailscale บน Home Server และบนมือถือของคุณ
2. เข้าใช้งานได้ทันทีจากทุกที่ผ่าน `http://<tailscale-ip>:3000`

---

## ขั้นตอนที่ 6: ตั้งเวลาสำรองฐานข้อมูล SQLite อัตโนมัติ

ข้อมูลผู้ใช้ การตั้งค่า Tuya กราฟพลังงาน และ Activity Log เก็บอยู่ใน `./data/smartlife.db`

ตั้ง Cron Job ให้สำรองข้อมูลทุกวันเวลา 03:00 น. (เก็บย้อนหลัง 14 วัน):
```bash
chmod +x scripts/backup-db.sh
(crontab -l 2>/dev/null; echo "0 3 * * * /bin/bash $(pwd)/scripts/backup-db.sh") | crontab -
```
