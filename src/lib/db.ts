import Database from "better-sqlite3";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import type {
  ActivityLog,
  AppSettings,
  SmartDevice,
  TelemetryPoint,
  TuyaRegion,
  User,
  UserRole,
} from "./types";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "smartlife.db");

declare global {
  var __smartlifeDb: Database.Database | undefined;
}

function initDatabase(): Database.Database {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      display_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'member')),
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS telemetry (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id TEXT NOT NULL,
      device_name TEXT NOT NULL,
      metric TEXT NOT NULL,
      value REAL NOT NULL,
      recorded_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_telemetry_metric_time
      ON telemetry(metric, recorded_at DESC);

    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      username TEXT NOT NULL,
      device_id TEXT NOT NULL,
      device_name TEXT NOT NULL,
      action TEXT NOT NULL,
      details TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'web',
      created_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_activity_logs_time
      ON activity_logs(created_at DESC);

    CREATE TABLE IF NOT EXISTS device_cache (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `);

  seedInitialData(db);
  return db;
}

function seedInitialData(db: Database.Database) {
  const now = Date.now();

  // Seed default settings
  const defaultSettings: Record<string, string> = {
    tuya_mode: "demo",
    tuya_access_id: "",
    tuya_access_secret: "",
    tuya_region: "us",
    tuya_uid: "",
    tuya_home_id: "",
    tuya_pulsar_enabled: "true",
    refresh_interval_sec: "10",
    jwt_secret: crypto.randomBytes(32).toString("hex"),
  };

  const insertSetting = db.prepare(
    `INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES (?, ?, ?)`
  );
  for (const [k, v] of Object.entries(defaultSettings)) {
    insertSetting.run(k, v, now);
  }

  // Seed default users if table is empty
  const userCount = (db.prepare(`SELECT COUNT(*) as cnt FROM users`).get() as { cnt: number }).cnt;
  if (userCount === 0) {
    const insertUser = db.prepare(
      `INSERT INTO users (username, display_name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)`
    );
    insertUser.run(
      "admin",
      "ผู้ดูแลระบบ (Admin)",
      bcrypt.hashSync("admin1234", 10),
      "admin",
      now
    );
    insertUser.run(
      "family",
      "สมาชิกในบ้าน (Member)",
      bcrypt.hashSync("family1234", 10),
      "member",
      now
    );
  }

  // Seed 24h realistic telemetry if empty
  const telemetryCount = (
    db.prepare(`SELECT COUNT(*) as cnt FROM telemetry`).get() as { cnt: number }
  ).cnt;
  if (telemetryCount === 0) {
    const insertTelemetry = db.prepare(
      `INSERT INTO telemetry (device_id, device_name, metric, value, recorded_at) VALUES (?, ?, ?, ?, ?)`
    );
    const tx = db.transaction(() => {
      for (let h = 23; h >= 0; h--) {
        const ts = now - h * 60 * 60 * 1000;
        const hourOfDay = new Date(ts).getHours();

        // Realistic home power curve (higher in evening 18-23, lower overnight 1-6)
        const basePower =
          hourOfDay >= 18 && hourOfDay <= 23
            ? 920 + Math.sin(h) * 180
            : hourOfDay >= 11 && hourOfDay <= 17
              ? 640 + Math.cos(h) * 140
              : 240 + Math.sin(h * 0.7) * 60;
        const powerW = Math.round(Math.max(120, basePower));

        // Realistic Thailand indoor temperature & humidity
        const tempC = Number(
          (
            24.5 +
            Math.sin(((hourOfDay - 9) / 24) * Math.PI * 2) * 2.4 +
            (h % 3 === 0 ? 0.2 : -0.1)
          ).toFixed(1)
        );
        const humidityPct = Math.round(
          58 - Math.sin(((hourOfDay - 9) / 24) * Math.PI * 2) * 8
        );

        insertTelemetry.run("demo-plug-1", "ปลั๊กทีวีและเครื่องเสียง", "power_w", powerW, ts);
        insertTelemetry.run("demo-sensor-th-1", "เซนเซอร์อุณหภูมิ ห้องนั่งเล่น", "temperature_c", tempC, ts);
        insertTelemetry.run("demo-sensor-th-1", "เซนเซอร์อุณหภูมิ ห้องนั่งเล่น", "humidity_pct", humidityPct, ts);
      }
    });
    tx();
  }

  // Seed sample activity logs if empty
  const logCount = (
    db.prepare(`SELECT COUNT(*) as cnt FROM activity_logs`).get() as { cnt: number }
  ).cnt;
  if (logCount === 0) {
    const insertLog = db.prepare(
      `INSERT INTO activity_logs (user_id, username, device_id, device_name, action, details, source, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertLog.run(
      1,
      "admin",
      "demo-ac-1",
      "แอร์ห้องนั่งเล่น (IR)",
      "ตั้งอุณหภูมิ 24°C",
      "โหมด Cool • พัดลม Auto",
      "web",
      now - 45 * 60 * 1000
    );
    insertLog.run(
      2,
      "family",
      "demo-light-1",
      "ไฟเพดาน RGB ห้องนั่งเล่น",
      "เปิดไฟ",
      "ความสว่าง 80% • โทนแสง Warm",
      "web",
      now - 25 * 60 * 1000
    );
    insertLog.run(
      1,
      "admin",
      "scene-home",
      "ซีน: กลับถึงบ้าน (Welcome Home)",
      "เรียกใช้ซีน",
      "เปิดไฟห้องนั่งเล่น, เปิดแอร์ 24°C, เปิดม่าน",
      "scene",
      now - 10 * 60 * 1000
    );
  }
}

export function getDb(): Database.Database {
  if (!globalThis.__smartlifeDb) {
    globalThis.__smartlifeDb = initDatabase();
  }
  return globalThis.__smartlifeDb;
}

// --- Settings helpers ---

export function getSetting(key: string): string | null {
  const db = getDb();
  const row = db.prepare(`SELECT value FROM settings WHERE key = ?`).get(key) as
    | { value: string }
    | undefined;
  return row ? row.value : null;
}

export function setSetting(key: string, value: string): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).run(key, value, Date.now());
}

export function getAppSettings(): AppSettings {
  return {
    tuyaMode: (getSetting("tuya_mode") as "demo" | "live") || "demo",
    tuyaAccessId: getSetting("tuya_access_id") || "",
    tuyaAccessSecret: getSetting("tuya_access_secret") || "",
    tuyaRegion: (getSetting("tuya_region") as TuyaRegion) || "us",
    tuyaUid: getSetting("tuya_uid") || "",
    tuyaHomeId: getSetting("tuya_home_id") || "",
    tuyaPulsarEnabled: getSetting("tuya_pulsar_enabled") !== "false",
    refreshIntervalSec: Number(getSetting("refresh_interval_sec") || "10") || 10,
  };
}

export function updateAppSettings(partial: Partial<AppSettings>): AppSettings {
  if (partial.tuyaMode !== undefined) setSetting("tuya_mode", partial.tuyaMode);
  if (partial.tuyaAccessId !== undefined) setSetting("tuya_access_id", partial.tuyaAccessId.trim());
  if (partial.tuyaAccessSecret !== undefined && partial.tuyaAccessSecret !== "••••••••") {
    setSetting("tuya_access_secret", partial.tuyaAccessSecret.trim());
  }
  if (partial.tuyaRegion !== undefined) setSetting("tuya_region", partial.tuyaRegion);
  if (partial.tuyaUid !== undefined) setSetting("tuya_uid", partial.tuyaUid.trim());
  if (partial.tuyaHomeId !== undefined) setSetting("tuya_home_id", partial.tuyaHomeId.trim());
  if (partial.tuyaPulsarEnabled !== undefined) {
    setSetting("tuya_pulsar_enabled", partial.tuyaPulsarEnabled ? "true" : "false");
  }
  if (partial.refreshIntervalSec !== undefined) {
    setSetting("refresh_interval_sec", String(Math.max(3, Math.min(300, partial.refreshIntervalSec))));
  }
  return getAppSettings();
}

// --- Users helpers ---

interface DbUserRow {
  id: number;
  username: string;
  display_name: string;
  password_hash: string;
  role: UserRole;
  created_at: number;
}

export function findUserByUsername(username: string): (User & { passwordHash: string }) | null {
  const db = getDb();
  const row = db
    .prepare(`SELECT * FROM users WHERE username = ?`)
    .get(username.trim().toLowerCase()) as DbUserRow | undefined;
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role,
    createdAt: row.created_at,
    passwordHash: row.password_hash,
  };
}

export function findUserById(id: number): User | null {
  const db = getDb();
  const row = db
    .prepare(`SELECT id, username, display_name, role, created_at FROM users WHERE id = ?`)
    .get(id) as Omit<DbUserRow, "password_hash"> | undefined;
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role,
    createdAt: row.created_at,
  };
}

export function listUsers(): User[] {
  const db = getDb();
  const rows = db
    .prepare(`SELECT id, username, display_name, role, created_at FROM users ORDER BY id ASC`)
    .all() as Omit<DbUserRow, "password_hash">[];
  return rows.map((r) => ({
    id: r.id,
    username: r.username,
    displayName: r.display_name,
    role: r.role,
    createdAt: r.created_at,
  }));
}

export function createUser(
  username: string,
  displayName: string,
  password: string,
  role: UserRole
): User {
  const db = getDb();
  const now = Date.now();
  const hash = bcrypt.hashSync(password, 10);
  const cleanUsername = username.trim().toLowerCase();
  const result = db
    .prepare(
      `INSERT INTO users (username, display_name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)`
    )
    .run(cleanUsername, displayName.trim(), hash, role, now);
  return {
    id: Number(result.lastInsertRowid),
    username: cleanUsername,
    displayName: displayName.trim(),
    role,
    createdAt: now,
  };
}

export function deleteUser(id: number): boolean {
  const db = getDb();
  const res = db.prepare(`DELETE FROM users WHERE id = ?`).run(id);
  return res.changes > 0;
}

// --- Telemetry & Activity Logs helpers ---

export function recordTelemetry(
  deviceId: string,
  deviceName: string,
  metric: TelemetryPoint["metric"],
  value: number
): void {
  const db = getDb();
  // Avoid spamming identical readings within 5 minutes
  const latest = db
    .prepare(
      `SELECT recorded_at FROM telemetry WHERE device_id = ? AND metric = ? ORDER BY recorded_at DESC LIMIT 1`
    )
    .get(deviceId, metric) as { recorded_at: number } | undefined;
  const now = Date.now();
  if (latest && now - latest.recorded_at < 5 * 60 * 1000) {
    return;
  }
  db.prepare(
    `INSERT INTO telemetry (device_id, device_name, metric, value, recorded_at) VALUES (?, ?, ?, ?, ?)`
  ).run(deviceId, deviceName, metric, value, now);
}

export function getTelemetryHistory(
  metric: TelemetryPoint["metric"],
  hours = 24
): TelemetryPoint[] {
  const db = getDb();
  const since = Date.now() - hours * 60 * 60 * 1000;
  const rows = db
    .prepare(
      `SELECT id, device_id, device_name, metric, value, recorded_at
       FROM telemetry
       WHERE metric = ? AND recorded_at >= ?
       ORDER BY recorded_at ASC`
    )
    .all(metric, since) as Array<{
    id: number;
    device_id: string;
    device_name: string;
    metric: TelemetryPoint["metric"];
    value: number;
    recorded_at: number;
  }>;

  return rows.map((r) => ({
    id: r.id,
    deviceId: r.device_id,
    deviceName: r.device_name,
    metric: r.metric,
    value: r.value,
    recordedAt: r.recorded_at,
  }));
}

export function addActivityLog(entry: {
  userId: number | null;
  username: string;
  deviceId: string;
  deviceName: string;
  action: string;
  details: string;
  source?: "web" | "scene" | "system";
}): ActivityLog {
  const db = getDb();
  const now = Date.now();
  const source = entry.source || "web";
  const res = db
    .prepare(
      `INSERT INTO activity_logs (user_id, username, device_id, device_name, action, details, source, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      entry.userId,
      entry.username,
      entry.deviceId,
      entry.deviceName,
      entry.action,
      entry.details,
      source,
      now
    );

  return {
    id: Number(res.lastInsertRowid),
    userId: entry.userId,
    username: entry.username,
    deviceId: entry.deviceId,
    deviceName: entry.deviceName,
    action: entry.action,
    details: entry.details,
    source,
    createdAt: now,
  };
}

export function getActivityLogs(limit = 50): ActivityLog[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, user_id, username, device_id, device_name, action, details, source, created_at
       FROM activity_logs
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .all(limit) as Array<{
    id: number;
    user_id: number | null;
    username: string;
    device_id: string;
    device_name: string;
    action: string;
    details: string;
    source: "web" | "scene" | "system";
    created_at: number;
  }>;

  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    username: r.username,
    deviceId: r.device_id,
    deviceName: r.device_name,
    action: r.action,
    details: r.details,
    source: r.source,
    createdAt: r.created_at,
  }));
}

// --- Device Cache helpers ---

export function getCachedDevicesFromDb(): { devices: SmartDevice[]; updatedAt: number } | null {
  const db = getDb();
  const rows = db
    .prepare(`SELECT data, updated_at FROM device_cache ORDER BY id ASC`)
    .all() as Array<{ data: string; updated_at: number }>;
  if (rows.length === 0) return null;

  const devices: SmartDevice[] = [];
  let latest = 0;
  for (const row of rows) {
    try {
      devices.push(JSON.parse(row.data) as SmartDevice);
      if (row.updated_at > latest) latest = row.updated_at;
    } catch {
      // skip malformed cache row
    }
  }
  return devices.length > 0 ? { devices, updatedAt: latest } : null;
}

export function saveCachedDevicesToDb(devices: SmartDevice[]): void {
  const db = getDb();
  const now = Date.now();
  const upsert = db.prepare(
    `INSERT INTO device_cache (id, data, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`
  );
  const tx = db.transaction(() => {
    const ids = devices.map((d) => d.id);
    if (ids.length === 0) {
      db.prepare(`DELETE FROM device_cache`).run();
      return;
    }
    const placeholders = ids.map(() => "?").join(",");
    db.prepare(`DELETE FROM device_cache WHERE id NOT IN (${placeholders})`).run(...ids);
    for (const d of devices) {
      upsert.run(d.id, JSON.stringify(d), now);
    }
  });
  tx();
}

export function upsertCachedDeviceInDb(device: SmartDevice): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO device_cache (id, data, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`
  ).run(device.id, JSON.stringify(device), Date.now());
}
