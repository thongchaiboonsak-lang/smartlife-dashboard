"use client";

import React, { useEffect, useState } from "react";
import {
  Cloud,
  CheckCircle2,
  AlertCircle,
  BookOpen,
  Users,
  Trash2,
  UserPlus,
  Save,
  Wifi,
  ShieldAlert,
  Radio,
  Zap,
  RefreshCw,
} from "lucide-react";
import {
  TUYA_REGION_ENDPOINTS,
  type AppSettings,
  type PulsarRuntimeStatus,
  type TuyaRegion,
  type User,
  type UserRole,
} from "@/lib/types";
import { dict, type Lang } from "@/lib/i18n";
import { apiFetch } from "@/lib/api-client";

interface SettingsViewProps {
  lang: Lang;
  currentUser: User;
  onSettingsUpdated: () => void;
}

export default function SettingsView({
  lang,
  currentUser,
  onSettingsUpdated,
}: SettingsViewProps) {
  const t = dict[lang];
  const isAdmin = currentUser.role === "admin";

  const [settings, setSettings] = useState<AppSettings>({
    tuyaMode: "demo",
    tuyaAccessId: "",
    tuyaAccessSecret: "",
    tuyaRegion: "us",
    tuyaUid: "",
    tuyaHomeId: "",
    tuyaPulsarEnabled: true,
    refreshIntervalSec: 10,
  });
  const [pulsar, setPulsar] = useState<PulsarRuntimeStatus | null>(null);
  const [pulsarBusy, setPulsarBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // User management
  const [users, setUsers] = useState<User[]>([]);
  const [newUsername, setNewUsername] = useState("");
  const [newDisplayName, setNewDisplayName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<UserRole>("member");
  const [userError, setUserError] = useState("");

  useEffect(() => {
    async function load() {
      const res = await apiFetch("/api/settings");
      if (res.ok) {
        const data = await res.json();
        setSettings(data.settings);
        if (data.pulsar) setPulsar(data.pulsar);
      }
      if (isAdmin) {
        const uRes = await apiFetch("/api/users");
        if (uRes.ok) {
          const uData = await uRes.json();
          setUsers(uData.users || []);
        }
      }
    }
    load();
  }, [isAdmin]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdmin) return;
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await apiFetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg({ ok: false, text: data.error || "บันทึกไม่สำเร็จ" });
        return;
      }
      setSettings(data.settings);
      if (data.pulsar) setPulsar(data.pulsar);
      setStatusMsg({ ok: true, text: "บันทึกการตั้งค่าเรียบร้อยแล้ว" });
      onSettingsUpdated();
    } finally {
      setSaving(false);
    }
  }

  async function handleTestConnection() {
    if (!isAdmin) return;
    setTesting(true);
    setStatusMsg(null);
    try {
      const res = await apiFetch("/api/settings/test-connection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const data = await res.json();
      setStatusMsg({ ok: Boolean(data.ok), text: data.message || data.error || "ทดสอบเสร็จสิ้น" });
    } finally {
      setTesting(false);
    }
  }

  async function handlePulsarAction(action: "restart" | "simulate") {
    if (!isAdmin) return;
    setPulsarBusy(true);
    try {
      const res = await apiFetch("/api/settings/pulsar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (data.pulsar) setPulsar(data.pulsar);
      if (data.message) {
        setStatusMsg({ ok: Boolean(data.ok), text: data.message });
      }
      if (action === "simulate" && data.ok) {
        onSettingsUpdated();
      }
    } finally {
      setPulsarBusy(false);
    }
  }

  async function handleAddUser(e: React.FormEvent) {
    e.preventDefault();
    setUserError("");
    const res = await apiFetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: newUsername,
        displayName: newDisplayName,
        password: newPassword,
        role: newRole,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setUserError(data.error || "เพิ่มสมาชิกไม่สำเร็จ");
      return;
    }
    setUsers((prev) => [...prev, data.user]);
    setNewUsername("");
    setNewDisplayName("");
    setNewPassword("");
    setNewRole("member");
  }

  async function handleDeleteUser(id: number) {
    const res = await apiFetch(`/api/users?id=${id}`, { method: "DELETE" });
    if (res.ok) {
      setUsers((prev) => prev.filter((u) => u.id !== id));
    }
  }

  return (
    <div className="space-y-6">
      {!isAdmin && (
        <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs flex items-center gap-2.5">
          <ShieldAlert className="w-5 h-5 shrink-0" />
          <span>{t.settingsMemberNotice}</span>
        </div>
      )}

      {/* Tuya Cloud Configuration */}
      <div className="glass-card rounded-2xl p-6">
        <div className="flex items-center gap-2.5 mb-5">
          <Cloud className="w-5 h-5 text-sky-400" />
          <h2 className="text-base font-bold">{t.settingsTitle}</h2>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={!isAdmin}
              onClick={() => setSettings((s) => ({ ...s, tuyaMode: "demo" }))}
              className={`p-4 rounded-2xl border text-left transition cursor-pointer disabled:opacity-60 ${
                settings.tuyaMode === "demo"
                  ? "border-sky-500 bg-sky-500/10"
                  : ""
              }`}
              style={settings.tuyaMode !== "demo" ? { borderColor: "var(--border-subtle)" } : undefined}
            >
              <div className="font-semibold text-sm">โหมด Demo (ข้อมูลจำลอง)</div>
              <div className="text-xs mt-1" style={{ color: "var(--text-secondary)" }}>
                ทดลองใช้งาน Dashboard ครบทุกอุปกรณ์และซีนโดยไม่ต้องใช้คีย์ Tuya
              </div>
            </button>

            <button
              type="button"
              disabled={!isAdmin}
              onClick={() => setSettings((s) => ({ ...s, tuyaMode: "live" }))}
              className={`p-4 rounded-2xl border text-left transition cursor-pointer disabled:opacity-60 ${
                settings.tuyaMode === "live"
                  ? "border-emerald-500 bg-emerald-500/10"
                  : ""
              }`}
              style={settings.tuyaMode !== "live" ? { borderColor: "var(--border-subtle)" } : undefined}
            >
              <div className="font-semibold text-sm">โหมด Live (เชื่อมต่อ Tuya Cloud จริง)</div>
              <div className="text-xs mt-1" style={{ color: "var(--text-secondary)" }}>
                ดึงอุปกรณ์และสั่งงานผ่านแอป Smart Life จริงด้วย Tuya OpenAPI v2.0
              </div>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
                Tuya Access ID / Client ID
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                value={settings.tuyaAccessId}
                onChange={(e) => setSettings((s) => ({ ...s, tuyaAccessId: e.target.value }))}
                placeholder="เช่น m8k9x7p2..."
                className="w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:opacity-50"
                style={{ background: "var(--bg-surface-strong)", borderColor: "var(--border-subtle)" }}
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
                Tuya Access Secret / Client Secret
              </label>
              <input
                type="password"
                disabled={!isAdmin}
                value={settings.tuyaAccessSecret}
                onChange={(e) => setSettings((s) => ({ ...s, tuyaAccessSecret: e.target.value }))}
                placeholder="กรอก Access Secret จาก Tuya IoT Platform"
                className="w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:opacity-50"
                style={{ background: "var(--bg-surface-strong)", borderColor: "var(--border-subtle)" }}
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
                Data Center Region
              </label>
              <select
                disabled={!isAdmin}
                value={settings.tuyaRegion}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, tuyaRegion: e.target.value as TuyaRegion }))
                }
                className="w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:opacity-50"
                style={{ background: "var(--bg-surface-strong)", borderColor: "var(--border-subtle)" }}
              >
                {Object.entries(TUYA_REGION_ENDPOINTS).map(([key, info]) => (
                  <option key={key} value={key}>
                    {lang === "th" ? info.nameTh : info.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
                รอบการอัปเดตสถานะอัตโนมัติ (วินาที)
              </label>
              <input
                type="number"
                min={3}
                max={300}
                disabled={!isAdmin}
                value={settings.refreshIntervalSec}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, refreshIntervalSec: Number(e.target.value) || 10 }))
                }
                className="w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:opacity-50"
                style={{ background: "var(--bg-surface-strong)", borderColor: "var(--border-subtle)" }}
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
                Smart Life User UID (แนะนำ — ใช้ดึงห้องและบ้าน)
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                value={settings.tuyaUid}
                onChange={(e) => setSettings((s) => ({ ...s, tuyaUid: e.target.value }))}
                placeholder="เช่น az1701234567890abcde (ดูจากหน้า Devices > Link Tuya App)"
                className="w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:opacity-50"
                style={{ background: "var(--bg-surface-strong)", borderColor: "var(--border-subtle)" }}
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
                Home ID (ไม่บังคับ — สำหรับเรียกใช้ Scene)
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                value={settings.tuyaHomeId}
                onChange={(e) => setSettings((s) => ({ ...s, tuyaHomeId: e.target.value }))}
                placeholder="ระบบจะดึงอัตโนมัติจาก UID หากเว้นว่าง"
                className="w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:opacity-50"
                style={{ background: "var(--bg-surface-strong)", borderColor: "var(--border-subtle)" }}
              />
            </div>
          </div>

          {statusMsg && (
            <div
              className={`p-3.5 rounded-xl text-xs flex items-center gap-2 ${
                statusMsg.ok
                  ? "bg-emerald-500/15 border border-emerald-500/30 text-emerald-400"
                  : "bg-rose-500/15 border border-rose-500/30 text-rose-400"
              }`}
            >
              {statusMsg.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{statusMsg.text}</span>
            </div>
          )}

          {isAdmin && (
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white font-semibold text-xs flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {saving ? t.saving : t.saveSettings}
              </button>
              <button
                type="button"
                onClick={handleTestConnection}
                disabled={testing}
                className="px-5 py-2.5 rounded-xl border font-semibold text-xs flex items-center gap-2 hover:border-emerald-400 transition cursor-pointer disabled:opacity-50"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <Wifi className="w-4 h-4 text-emerald-400" />
                {testing ? t.testing : t.testConnection}
              </button>
            </div>
          )}
        </form>
      </div>

      {/* Tuya Pulsar Real-time & Event Simulator */}
      <div className="glass-card rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <Radio className="w-5 h-5 text-emerald-400" />
            <div>
              <h2 className="text-base font-bold">Tuya Pulsar Real-time (WebSocket + SSE)</h2>
              <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                รับสถานะอุปกรณ์แบบทันทีเมื่อกดสวิตช์จริงหรือค่าไฟเปลี่ยน ลดการยิง Tuya Cloud API ซ้ำซ้อน
              </p>
            </div>
          </div>

          <span
            className={`px-3 py-1 rounded-full text-xs font-semibold border ${
              pulsar?.connected
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-400"
                : pulsar?.state === "connecting"
                  ? "border-amber-500/40 bg-amber-500/15 text-amber-400"
                  : pulsar?.state === "error"
                    ? "border-rose-500/40 bg-rose-500/15 text-rose-400"
                    : "border-slate-500/30 bg-slate-500/10 text-slate-400"
            }`}
          >
            {pulsar?.state || "disconnected"}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs mb-4">
          <div className="p-3 rounded-xl border" style={{ borderColor: "var(--border-subtle)" }}>
            <div style={{ color: "var(--text-muted)" }}>Endpoint</div>
            <div className="font-mono mt-1 truncate">
              {pulsar?.endpoint || TUYA_REGION_ENDPOINTS[settings.tuyaRegion]?.pulsarEndpoint}
            </div>
          </div>
          <div className="p-3 rounded-xl border" style={{ borderColor: "var(--border-subtle)" }}>
            <div style={{ color: "var(--text-muted)" }}>Events ที่รับแล้ว</div>
            <div className="font-bold text-sm mt-1 tabular-nums">{pulsar?.messagesReceived ?? 0}</div>
          </div>
          <div className="p-3 rounded-xl border" style={{ borderColor: "var(--border-subtle)" }}>
            <div style={{ color: "var(--text-muted)" }}>Event ล่าสุด</div>
            <div className="mt-1 truncate">
              {pulsar?.error || pulsar?.lastEventSummary || "ยังไม่มี Event"}
            </div>
          </div>
        </div>

        {isAdmin && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={settings.tuyaPulsarEnabled !== false}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, tuyaPulsarEnabled: e.target.checked }))
                }
                className="rounded border-slate-500"
              />
              <span>เปิดใช้ Tuya Pulsar อัตโนมัติในโหมด Live</span>
            </label>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={pulsarBusy || settings.tuyaMode !== "live"}
                onClick={() => handlePulsarAction("restart")}
                className="px-4 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 hover:border-sky-400 transition cursor-pointer disabled:opacity-40"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${pulsarBusy ? "animate-spin" : ""}`} />
                Reconnect Pulsar
              </button>
              <button
                type="button"
                disabled={pulsarBusy}
                onClick={() => handlePulsarAction("simulate")}
                className="px-4 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 text-xs font-semibold flex items-center gap-1.5 hover:bg-emerald-500/25 transition cursor-pointer disabled:opacity-40"
              >
                <Zap className="w-3.5 h-3.5" />
                Simulate Pulsar Event
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Step-by-Step Thai Tuya Setup Guide */}
      <div className="glass-card rounded-2xl p-6">
        <div className="flex items-center gap-2.5 mb-4">
          <BookOpen className="w-5 h-5 text-indigo-400" />
          <h2 className="text-base font-bold">{t.guideTitle}</h2>
        </div>

        <ol className="space-y-3 text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
          <li className="p-3.5 rounded-xl border" style={{ borderColor: "var(--border-subtle)" }}>
            <strong className="text-sky-400">ขั้นตอนที่ 1: สมัครบัญชี Tuya IoT Platform ฟรี</strong>
            <p className="mt-1">
              เข้าไปที่ <span className="font-mono text-sky-300">https://iot.tuya.com</span> แล้วสมัครบัญชี Developer (ใช้คนละบัญชีกับแอป Smart Life ก็ได้)
            </p>
          </li>
          <li className="p-3.5 rounded-xl border" style={{ borderColor: "var(--border-subtle)" }}>
            <strong className="text-sky-400">ขั้นตอนที่ 2: สร้าง Cloud Project</strong>
            <p className="mt-1">
              ไปที่เมนู <strong>Cloud → Development → Create Cloud Project</strong> ตั้งชื่อโปรเจกต์ เลือก Industry เป็น <em>Smart Home</em>, Development Method เป็น <em>Smart Home</em> และเลือก <strong>Data Center</strong> ให้ตรงกับโซนประเทศไทย (ปกติคือ <strong>Western America Data Center</strong> หรือ <strong>Singapore</strong>)
            </p>
          </li>
          <li className="p-3.5 rounded-xl border" style={{ borderColor: "var(--border-subtle)" }}>
            <strong className="text-sky-400">ขั้นตอนที่ 3: เปิดสิทธิ์ API (Authorize API Services)</strong>
            <p className="mt-1">
              ในหน้าสร้างโปรเจกต์ (หรือแท็บ Service API) ให้เลือกเปิดใช้งานฟรี: <strong>IoT Core</strong>, <strong>Authorization Token Management</strong>, <strong>Smart Home Scene Linkage</strong> และ <strong>Device Status Notification</strong>
            </p>
          </li>
          <li className="p-3.5 rounded-xl border" style={{ borderColor: "var(--border-subtle)" }}>
            <strong className="text-sky-400">ขั้นตอนที่ 4: ผูกแอป Smart Life เข้ากับโปรเจกต์</strong>
            <p className="mt-1">
              ไปที่แท็บ <strong>Devices → Link Tuya App Account → Add App Account</strong> จะมี QR Code ขึ้น → เปิดแอป <strong>Smart Life</strong> บนมือถือ กดไอคอนสแกนมุมขวาบนเพื่อสแกนยืนยัน → เมื่อผูกสำเร็จ คุณจะเห็นรายการอุปกรณ์ทั้งหมดและค่า <strong>UID</strong> ในตาราง
            </p>
          </li>
          <li className="p-3.5 rounded-xl border" style={{ borderColor: "var(--border-subtle)" }}>
            <strong className="text-sky-400">ขั้นตอนที่ 5: นำคีย์มากรอกในหน้านี้แล้วทดสอบ</strong>
            <p className="mt-1">
              คัดลอก <strong>Access ID/Client ID</strong> และ <strong>Access Secret/Client Secret</strong> จากแท็บ <em>Overview</em> พร้อม <strong>UID</strong> จากแท็บ <em>Link Tuya App Account</em> มากรอกด้านบน → กด <strong>ทดสอบการเชื่อมต่อ Tuya</strong> → เมื่อขึ้นสำเร็จ ให้เปลี่ยนเป็น <strong>โหมด Live</strong> แล้วกดบันทึกครับ!
            </p>
          </li>
        </ol>
      </div>

      {/* User Management (Admin only) */}
      {isAdmin && (
        <div className="glass-card rounded-2xl p-6">
          <div className="flex items-center gap-2.5 mb-4">
            <Users className="w-5 h-5 text-emerald-400" />
            <h2 className="text-base font-bold">{t.usersTitle}</h2>
          </div>

          <div className="space-y-2 mb-5">
            {users.map((u) => (
              <div
                key={u.id}
                className="flex items-center justify-between p-3 rounded-xl border text-xs"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div>
                  <span className="font-semibold">{u.displayName}</span>
                  <span className="ml-2 font-mono" style={{ color: "var(--text-muted)" }}>
                    @{u.username}
                  </span>
                  <span
                    className={`ml-2 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                      u.role === "admin"
                        ? "bg-sky-500/15 text-sky-400"
                        : "bg-emerald-500/15 text-emerald-400"
                    }`}
                  >
                    {u.role}
                  </span>
                </div>
                {u.id !== currentUser.id && (
                  <button
                    onClick={() => handleDeleteUser(u.id)}
                    className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15 transition cursor-pointer"
                    title={t.delete}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <form onSubmit={handleAddUser} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <input
              type="text"
              required
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              placeholder={t.username}
              className="px-3 py-2 rounded-xl border text-xs"
              style={{ background: "var(--bg-surface-strong)", borderColor: "var(--border-subtle)" }}
            />
            <input
              type="text"
              required
              value={newDisplayName}
              onChange={(e) => setNewDisplayName(e.target.value)}
              placeholder={t.displayName}
              className="px-3 py-2 rounded-xl border text-xs"
              style={{ background: "var(--bg-surface-strong)", borderColor: "var(--border-subtle)" }}
            />
            <input
              type="password"
              required
              minLength={4}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder={t.password}
              className="px-3 py-2 rounded-xl border text-xs"
              style={{ background: "var(--bg-surface-strong)", borderColor: "var(--border-subtle)" }}
            />
            <div className="flex gap-2">
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as UserRole)}
                className="flex-1 px-2.5 py-2 rounded-xl border text-xs"
                style={{ background: "var(--bg-surface-strong)", borderColor: "var(--border-subtle)" }}
              >
                <option value="member">Member</option>
                <option value="admin">Admin</option>
              </select>
              <button
                type="submit"
                className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs flex items-center gap-1 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                {t.addUser}
              </button>
            </div>
          </form>
          {userError && <p className="text-xs text-rose-400 mt-2">{userError}</p>}
        </div>
      )}
    </div>
  );
}
