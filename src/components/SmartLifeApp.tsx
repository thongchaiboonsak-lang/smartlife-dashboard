"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Home,
  LayoutGrid,
  BarChart3,
  Settings,
  LogOut,
  RefreshCw,
  Sun,
  Moon,
  Globe,
  Search,
  Sparkles,
  Zap,
  Thermometer,
  Wifi,
  Power,
  Shield,
  Film,
  Pause,
  Play,
  AlertTriangle,
} from "lucide-react";
import type { DeviceStatusItem, PulsarRuntimeStatus, SmartDevice, SmartScene, User } from "@/lib/types";
import { dict, type Lang } from "@/lib/i18n";
import { apiFetch, clearStoredToken, getStoredToken } from "@/lib/api-client";
import LoginView from "./LoginView";
import DeviceCard, { isDeviceActive } from "./DeviceCard";
import AnalyticsView from "./AnalyticsView";
import SettingsView from "./SettingsView";
import { AnimatedNumber, CircularGauge } from "./MotionPrimitives";
import AiChatDrawer from "./AiChatDrawer";

type TabKey = "dashboard" | "analytics" | "settings";
type StatusFilter = "all" | "online" | "offline" | "active";

interface SmartLifeAppProps {
  initialUser: User | null;
}

export default function SmartLifeApp({ initialUser }: SmartLifeAppProps) {
  const [lang, setLang] = useState<Lang>("th");
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [user, setUser] = useState<User | null>(initialUser);

  const [tab, setTab] = useState<TabKey>("dashboard");
  const [mode, setMode] = useState<"demo" | "live">("demo");
  const [devices, setDevices] = useState<SmartDevice[]>([]);
  const [scenes, setScenes] = useState<SmartScene[]>([]);
  const [warning, setWarning] = useState<string | null>(null);
  const [refreshIntervalSec, setRefreshIntervalSec] = useState(10);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [pulsarStatus, setPulsarStatus] = useState<PulsarRuntimeStatus | null>(null);
  const [sseConnected, setSseConnected] = useState(false);
  const [loadingDevices, setLoadingDevices] = useState(false);

  const [selectedRoom, setSelectedRoom] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [toast, setToast] = useState<string | null>(null);

  const t = dict[lang];

  // Sync light/dark class on <html>
  useEffect(() => {
    const html = document.documentElement;
    if (theme === "light") {
      html.classList.add("light");
    } else {
      html.classList.remove("light");
    }
  }, [theme]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3000);
  }, []);

  // If SSR had no cookie (e.g. iframe), silently try stored Bearer token without blocking UI
  useEffect(() => {
    if (user) return;
    if (!getStoredToken()) return;
    apiFetch("/api/auth/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.user) setUser(data.user);
        else clearStoredToken();
      })
      .catch(() => {
        // ignore network error
      });
  }, [user]);

  const loadData = useCallback(async (silent = false, force = false) => {
    if (!silent) setLoadingDevices(true);
    try {
      const [devRes, sceneRes] = await Promise.all([
        apiFetch(`/api/devices${force ? "?force=1" : ""}`),
        apiFetch("/api/scenes"),
      ]);
      if (devRes.status === 401) {
        clearStoredToken();
        setUser(null);
        return;
      }
      if (devRes.ok) {
        const d = await devRes.json();
        setMode(d.mode || "demo");
        setDevices(d.devices || []);
        setWarning(d.warning || null);
        if (d.refreshIntervalSec) setRefreshIntervalSec(d.refreshIntervalSec);
        if (d.pulsar) setPulsarStatus(d.pulsar);
      }
      if (sceneRes.ok) {
        const s = await sceneRes.json();
        setScenes(s.scenes || []);
      }
    } finally {
      if (!silent) setLoadingDevices(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    const id = setTimeout(() => {
      void loadData(false, false);
    }, 0);
    return () => clearTimeout(id);
  }, [user, loadData]);

  // Real-time SSE stream (Tuya Pulsar + live command updates)
  useEffect(() => {
    if (!user) return;
    const es = new EventSource("/api/devices/stream");
    es.onopen = () => setSseConnected(true);
    es.onerror = () => setSseConnected(false);
    es.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data) as {
          type: string;
          devices?: SmartDevice[];
          status?: PulsarRuntimeStatus;
        };
        if (msg.type === "devices_patch" && Array.isArray(msg.devices)) {
          const patchMap = new Map(msg.devices.map((d) => [d.id, d]));
          setDevices((prev) => {
            if (prev.length === 0) return msg.devices || prev;
            const next = prev.map((d) => patchMap.get(d.id) || d);
            for (const d of msg.devices || []) {
              if (!prev.some((p) => p.id === d.id)) next.push(d);
            }
            return next;
          });
        } else if (msg.type === "pulsar_status" && msg.status) {
          setPulsarStatus(msg.status);
        }
      } catch {
        // ignore malformed SSE payload
      }
    };
    return () => {
      setSseConnected(false);
      es.close();
    };
  }, [user]);

  // Auto-refresh interval (60s fallback when Pulsar is connected)
  useEffect(() => {
    if (!user || !autoRefresh || tab !== "dashboard") return;
    const effectiveSec = pulsarStatus?.connected ? 60 : Math.max(3, refreshIntervalSec);
    const timer = setInterval(() => {
      loadData(true, false);
    }, effectiveSec * 1000);
    return () => clearInterval(timer);
  }, [user, autoRefresh, refreshIntervalSec, pulsarStatus?.connected, tab, loadData]);

  async function handleLogout() {
    clearStoredToken();
    await apiFetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    setUser(null);
    setDevices([]);
    setScenes([]);
  }

  async function handleSendCommands(device: SmartDevice, commands: DeviceStatusItem[]) {
    const res = await apiFetch(`/api/devices/${encodeURIComponent(device.id)}/command`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceName: device.name, commands }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(`❌ ${data.error || "สั่งงานไม่สำเร็จ"}`);
      return;
    }
    if (data.device) {
      setDevices((prev) => prev.map((d) => (d.id === device.id ? data.device : d)));
    } else {
      await loadData(true);
    }
  }

  async function handleTriggerScene(scene: SmartScene) {
    const res = await apiFetch("/api/scenes/trigger", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        homeId: scene.homeId,
        sceneId: scene.id,
        sceneName: scene.name,
      }),
    });
    if (res.ok) {
      showToast(`✨ ${t.sceneTriggered}: ${lang === "en" && scene.nameEn ? scene.nameEn : scene.name}`);
      await loadData(true);
    } else {
      const data = await res.json();
      showToast(`❌ ${data.error || "เรียกใช้ซีนไม่สำเร็จ"}`);
    }
  }

  const rooms = useMemo(() => {
    const set = new Set<string>();
    for (const d of devices) set.add(d.room);
    return Array.from(set);
  }, [devices]);

  const filteredDevices = useMemo(() => {
    return devices.filter((d) => {
      if (selectedRoom !== "ALL" && d.room !== selectedRoom) return false;
      if (statusFilter === "online" && !d.online) return false;
      if (statusFilter === "offline" && d.online) return false;
      if (statusFilter === "active" && !isDeviceActive(d)) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = `${d.name} ${d.room} ${d.productName} ${d.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [devices, selectedRoom, statusFilter, searchQuery]);

  // KPI calculations
  const onlineCount = devices.filter((d) => d.online).length;
  const activeCount = devices.filter((d) => isDeviceActive(d)).length;
  const totalPowerW = devices.reduce((sum, d) => {
    if (!d.online) return sum;
    const p = d.status.find((s) => s.code === "cur_power");
    if (!p || typeof p.value !== "number") return sum;
    return sum + (p.value > 500 ? p.value / 10 : p.value);
  }, 0);

  const temps = devices
    .filter((d) => d.online)
    .map((d) => {
      const tp = d.status.find((s) => s.code === "va_temperature" || s.code === "temp_current");
      if (!tp || typeof tp.value !== "number") return null;
      return tp.value > 100 ? tp.value / 10 : tp.value;
    })
    .filter((v): v is number => v !== null);
  const avgTempNum =
    temps.length > 0 ? temps.reduce((a, b) => a + b, 0) / temps.length : null;

  const onlinePct = devices.length > 0 ? (onlineCount / devices.length) * 100 : 0;
  const activePct = onlineCount > 0 ? (activeCount / onlineCount) * 100 : 0;
  const powerPct = Math.min(100, (totalPowerW / 1200) * 100);
  const tempPct = avgTempNum !== null ? Math.min(100, Math.max(0, ((avgTempNum - 16) / 20) * 100)) : 0;

  if (!user) {
    return (
      <LoginView
        lang={lang}
        theme={theme}
        onToggleLang={() => setLang((l) => (l === "th" ? "en" : "th"))}
        onToggleTheme={() => setTheme((th) => (th === "dark" ? "light" : "dark"))}
        onSuccess={(loggedInUser) => setUser(loggedInUser)}
      />
    );
  }

  function renderSceneIcon(icon: string, color: string) {
    const style = { color };
    switch (icon) {
      case "home":
        return <Home className="w-4 h-4" style={style} />;
      case "moon":
        return <Moon className="w-4 h-4" style={style} />;
      case "shield":
        return <Shield className="w-4 h-4" style={style} />;
      case "film":
        return <Film className="w-4 h-4" style={style} />;
      default:
        return <Sparkles className="w-4 h-4" style={style} />;
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 glass-card border-x-0 border-t-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-400 to-indigo-600 flex items-center justify-center shrink-0 shadow-md shadow-sky-500/20">
              <Home className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm sm:text-base truncate">{t.appName}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${
                    mode === "live"
                      ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                      : "bg-amber-500/15 text-amber-400 border border-amber-500/30"
                  }`}
                >
                  {mode === "live" ? t.liveMode : t.demoMode}
                </span>
              </div>
              <p className="text-[11px] hidden sm:block" style={{ color: "var(--text-muted)" }}>
                {t.appSubtitle}
              </p>
            </div>
          </div>

          {/* Center Nav */}
          <nav className="hidden md:flex items-center gap-1 p-1 rounded-xl border" style={{ borderColor: "var(--border-subtle)" }}>
            {(
              [
                { key: "dashboard", label: t.tabDashboard, icon: LayoutGrid },
                { key: "analytics", label: t.tabAnalytics, icon: BarChart3 },
                { key: "settings", label: t.tabSettings, icon: Settings },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const isCurrent = tab === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => setTab(item.key)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all duration-250 cursor-pointer tactile-press ${
                    isCurrent
                      ? "bg-sky-500 text-white shadow-sm shadow-sky-500/30"
                      : "hover:bg-sky-500/10"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              onClick={() => setLang((l) => (l === "th" ? "en" : "th"))}
              className="p-2 rounded-xl border text-xs font-semibold flex items-center gap-1 hover:border-sky-400 cursor-pointer tactile-press"
              style={{ borderColor: "var(--border-subtle)" }}
              title="Switch Language"
            >
              <Globe className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{lang.toUpperCase()}</span>
            </button>

            <button
              onClick={() => setTheme((th) => (th === "dark" ? "light" : "dark"))}
              className="p-2 rounded-xl border hover:border-sky-400 cursor-pointer tactile-press"
              style={{ borderColor: "var(--border-subtle)" }}
              title="Toggle Theme"
            >
              {theme === "dark" ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-indigo-500" />
              )}
            </button>

            <div className="hidden sm:flex items-center gap-2 pl-2 ml-1 border-l" style={{ borderColor: "var(--border-subtle)" }}>
              <div className="text-right leading-tight">
                <div className="text-xs font-semibold">{user.displayName}</div>
                <div className="text-[10px] uppercase text-sky-400">{user.role}</div>
              </div>
              <button
                onClick={handleLogout}
                className="p-2 rounded-xl border text-rose-400 hover:bg-rose-500/15 cursor-pointer tactile-press"
                style={{ borderColor: "var(--border-subtle)" }}
                title={t.logout}
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Nav */}
        <div className="md:hidden flex items-center justify-around border-t px-2 py-1.5" style={{ borderColor: "var(--border-subtle)" }}>
          {(
            [
              { key: "dashboard", label: t.tabDashboard, icon: LayoutGrid },
              { key: "analytics", label: t.tabAnalytics, icon: BarChart3 },
              { key: "settings", label: t.tabSettings, icon: Settings },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                onClick={() => setTab(item.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all duration-200 ${
                  tab === item.key ? "bg-sky-500/20 text-sky-400" : ""
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
          <button
            onClick={handleLogout}
            className="px-2.5 py-1.5 rounded-lg text-xs text-rose-400 flex items-center gap-1"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {tab === "dashboard" && (
          <div key="tab-dashboard" className="space-y-6 calm-enter">
            {warning && (
              <div className="p-4 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2.5">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <span>{warning}</span>
              </div>
            )}

            {/* Animated KPI Summary Row with Circular Gauges */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="glass-card rounded-2xl p-4 flex items-center gap-3.5 hover:-translate-y-0.5">
                <CircularGauge percent={onlinePct} color="#34d399">
                  <Wifi className="w-4 h-4 text-emerald-400" />
                </CircularGauge>
                <div>
                  <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>{t.kpiOnline}</div>
                  <div className="text-xl font-bold">
                    <AnimatedNumber value={onlineCount} />{" "}
                    <span className="text-xs font-normal" style={{ color: "var(--text-muted)" }}>
                      / {devices.length}
                    </span>
                  </div>
                </div>
              </div>

              <div className="glass-card rounded-2xl p-4 flex items-center gap-3.5 hover:-translate-y-0.5">
                <CircularGauge percent={activePct} color="#38bdf8">
                  <Power className="w-4 h-4 text-sky-400" />
                </CircularGauge>
                <div>
                  <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>{t.kpiActive}</div>
                  <div className="text-xl font-bold text-sky-400">
                    <AnimatedNumber value={activeCount} />
                  </div>
                </div>
              </div>

              <div className="glass-card rounded-2xl p-4 flex items-center gap-3.5 hover:-translate-y-0.5">
                <CircularGauge percent={powerPct} color="#fbbf24">
                  <Zap className="w-4 h-4 text-amber-400" />
                </CircularGauge>
                <div>
                  <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>{t.kpiPower}</div>
                  <div className="text-xl font-bold text-amber-400">
                    <AnimatedNumber value={totalPowerW} suffix=" W" />
                  </div>
                </div>
              </div>

              <div className="glass-card rounded-2xl p-4 flex items-center gap-3.5 hover:-translate-y-0.5">
                <CircularGauge percent={tempPct} color="#22d3ee">
                  <Thermometer className="w-4 h-4 text-cyan-400" />
                </CircularGauge>
                <div>
                  <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>{t.kpiTemp}</div>
                  <div className="text-xl font-bold text-cyan-400">
                    {avgTempNum !== null ? (
                      <AnimatedNumber value={avgTempNum} decimals={1} suffix="°C" />
                    ) : (
                      "--"
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Tap-to-Run Scenes */}
            {scenes.length > 0 && (
              <section>
                <div className="flex items-center justify-between mb-2.5">
                  <h2 className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5" style={{ color: "var(--text-secondary)" }}>
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    {t.scenesTitle}
                  </h2>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {scenes.map((scene) => (
                    <button
                      key={scene.id}
                      onClick={() => handleTriggerScene(scene)}
                      className="glass-card rounded-2xl p-3.5 text-left hover:border-sky-400/60 hover:-translate-y-0.5 cursor-pointer group tactile-press"
                    >
                      <div className="flex items-center gap-2.5">
                        <div
                          className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-110"
                          style={{ backgroundColor: `${scene.color}22` }}
                        >
                          {renderSceneIcon(scene.icon, scene.color)}
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-xs sm:text-sm truncate group-hover:text-sky-400 transition-colors">
                            {lang === "en" && scene.nameEn ? scene.nameEn : scene.name}
                          </div>
                          <div className="text-[10px] truncate" style={{ color: "var(--text-muted)" }}>
                            {lang === "en" && scene.descriptionEn ? scene.descriptionEn : scene.description}
                          </div>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Filter Toolbar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* Room Tabs */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                <button
                  onClick={() => setSelectedRoom("ALL")}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer tactile-press ${
                    selectedRoom === "ALL"
                      ? "bg-sky-500 text-white shadow-sm shadow-sky-500/25"
                      : "glass-card hover:border-sky-400/50"
                  }`}
                >
                  {t.allRooms} ({devices.length})
                </button>
                {rooms.map((room) => (
                  <button
                    key={room}
                    onClick={() => setSelectedRoom(room)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer tactile-press ${
                      selectedRoom === room
                        ? "bg-sky-500 text-white shadow-sm shadow-sky-500/25"
                        : "glass-card hover:border-sky-400/50"
                    }`}
                  >
                    {room} ({devices.filter((d) => d.room === room).length})
                  </button>
                ))}
              </div>

              {/* Search, Status Filter & Refresh */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 sm:flex-initial">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t.searchPlaceholder}
                    className="w-full sm:w-56 pl-8 pr-3 py-1.5 rounded-xl border text-xs focus:outline-none focus:ring-2 focus:ring-sky-500"
                    style={{
                      background: "var(--bg-surface-strong)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                </div>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                  className="px-2.5 py-1.5 rounded-xl border text-xs"
                  style={{
                    background: "var(--bg-surface-strong)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <option value="all">{t.filterAll}</option>
                  <option value="online">{t.filterOnline}</option>
                  <option value="offline">{t.filterOffline}</option>
                  <option value="active">{t.filterActive}</option>
                </select>

                <button
                  onClick={() => setAutoRefresh((v) => !v)}
                  className={`px-2.5 py-1.5 rounded-xl border text-xs flex items-center gap-1 cursor-pointer tactile-press ${
                    autoRefresh ? "border-emerald-500/40 text-emerald-400" : ""
                  }`}
                  style={!autoRefresh ? { borderColor: "var(--border-subtle)" } : undefined}
                  title={
                    pulsarStatus?.connected
                      ? "Pulsar Real-time เชื่อมต่ออยู่ (Fallback Poll 60s)"
                      : autoRefresh
                        ? t.autoRefreshOn
                        : t.autoRefreshOff
                  }
                >
                  {autoRefresh ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                  <span>{pulsarStatus?.connected ? "Live" : `${refreshIntervalSec}s`}</span>
                </button>

                {sseConnected && (
                  <span
                    className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-medium ${
                      pulsarStatus?.connected
                        ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
                        : "border-sky-500/30 bg-sky-500/10 text-sky-400"
                    }`}
                    title={pulsarStatus?.lastEventSummary || "SSE Stream Connected"}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                        pulsarStatus?.connected ? "bg-emerald-400" : "bg-sky-400"
                      }`}
                    />
                    {pulsarStatus?.connected ? "Pulsar" : "SSE"}
                  </span>
                )}

                <button
                  onClick={() => loadData(false, true)}
                  disabled={loadingDevices}
                  className="px-3 py-1.5 rounded-xl glass-card text-xs font-medium flex items-center gap-1.5 hover:border-sky-400 cursor-pointer tactile-press"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingDevices ? "animate-spin" : ""}`} />
                  <span className="hidden sm:inline">{t.refresh}</span>
                </button>
              </div>
            </div>

            {/* Staggered Devices Grid */}
            {filteredDevices.length === 0 ? (
              <div className="glass-card rounded-2xl p-12 text-center text-sm calm-enter" style={{ color: "var(--text-muted)" }}>
                {t.noDevices}
              </div>
            ) : (
              <div
                key={`${selectedRoom}-${statusFilter}`}
                className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
              >
                {filteredDevices.map((device, idx) => (
                  <DeviceCard
                    key={device.id}
                    device={device}
                    lang={lang}
                    index={idx}
                    onSendCommands={handleSendCommands}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {tab === "analytics" && (
          <div key="tab-analytics" className="calm-enter">
            <AnalyticsView lang={lang} />
          </div>
        )}

        {tab === "settings" && (
          <div key="tab-settings" className="calm-enter">
            <SettingsView
              lang={lang}
              currentUser={user}
              onSettingsUpdated={() => {
                loadData();
                showToast("✅ อัปเดตการตั้งค่าเรียบร้อย");
              }}
            />
          </div>
        )}
      </main>

      {/* AI Smart Home Assistant Drawer */}
      <AiChatDrawer lang={lang} onDevicesChanged={() => void loadData(true)} />

      {/* Toast Notification */}
      {toast && (
        <div className="toast-enter fixed bottom-20 right-5 z-50 px-4 py-3 rounded-2xl bg-slate-900/95 border border-sky-500/40 text-white text-xs font-medium shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  );
}
