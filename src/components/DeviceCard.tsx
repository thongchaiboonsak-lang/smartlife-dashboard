"use client";

import React, { useState } from "react";
import {
  Power,
  Zap,
  Lightbulb,
  Fan,
  Thermometer,
  Droplets,
  Battery,
  DoorClosed,
  DoorOpen,
  Blinds,
  Camera,
  Sliders,
  WifiOff,
  Minus,
  Plus,
  Square,
  ChevronUp,
  ChevronDown,
  Activity,
} from "lucide-react";
import type { DeviceStatusItem, SmartDevice } from "@/lib/types";
import { dict, type Lang } from "@/lib/i18n";
import { AnimatedNumber, TactileToggle } from "./MotionPrimitives";

interface DeviceCardProps {
  device: SmartDevice;
  lang: Lang;
  index?: number;
  onSendCommands: (device: SmartDevice, commands: DeviceStatusItem[]) => Promise<void>;
}

const RGB_PRESETS = [
  { name: "Warm", h: 32, s: 900, v: 900, hex: "#fb923c" },
  { name: "Sky", h: 205, s: 850, v: 900, hex: "#38bdf8" },
  { name: "Violet", h: 265, s: 900, v: 850, hex: "#a78bfa" },
  { name: "Emerald", h: 155, s: 850, v: 850, hex: "#34d399" },
  { name: "Rose", h: 340, s: 850, v: 900, hex: "#fb7185" },
  { name: "Gold", h: 48, s: 900, v: 950, hex: "#facc15" },
];

const FAN_DURATION: Record<string, string> = {
  low: "3.2s",
  auto: "2.2s",
  mid: "1.5s",
  high: "0.85s",
};

function getStatusVal<T = unknown>(device: SmartDevice, code: string): T | undefined {
  const found = device.status.find((s) => s.code === code);
  return found?.value as T | undefined;
}

export function isDeviceActive(device: SmartDevice): boolean {
  if (!device.online) return false;
  return device.status.some(
    (s) =>
      (s.code === "switch" ||
        s.code === "switch_1" ||
        s.code === "switch_2" ||
        s.code === "switch_led" ||
        s.code.startsWith("switch_")) &&
      s.value === true
  );
}

function getLightGlowHex(device: SmartDevice): string {
  const workMode = String(getStatusVal<string>(device, "work_mode") || "white");
  if (workMode === "colour") {
    const rawColour = getStatusVal<string | { h?: number }>(device, "colour_data_v2");
    try {
      const parsed = typeof rawColour === "string" ? JSON.parse(rawColour) : rawColour;
      if (parsed && typeof parsed.h === "number") {
        return `hsl(${parsed.h}, 85%, 62%)`;
      }
    } catch {
      // fallback
    }
    return "#a78bfa";
  }
  const tempRaw = Number(
    getStatusVal<number>(device, "temp_value_v2") ??
      getStatusVal<number>(device, "temp_value") ??
      500
  );
  // Warm amber (0) -> Neutral white -> Cool sky-white (1000)
  return tempRaw < 400 ? "#fbbf24" : tempRaw > 700 ? "#bae6fd" : "#fde68a";
}

export default function DeviceCard({ device, lang, index = 0, onSendCommands }: DeviceCardProps) {
  const t = dict[lang];
  const [busy, setBusy] = useState(false);

  const active = isDeviceActive(device);

  async function send(commands: DeviceStatusItem[]) {
    if (!device.online || busy) return;
    setBusy(true);
    try {
      await onSendCommands(device, commands);
    } finally {
      setBusy(false);
    }
  }

  function renderCategoryIcon() {
    const cls = `w-5 h-5 transition-colors duration-300 ${active ? "text-sky-400" : "text-slate-400"}`;
    switch (device.smartType) {
      case "plug":
        return <Zap className={`w-5 h-5 transition-colors duration-300 ${active ? "text-amber-400" : "text-slate-400"}`} />;
      case "switch":
        return <Power className={cls} />;
      case "light": {
        const glowColor = getLightGlowHex(device);
        const brightRaw = Number(
          getStatusVal<number>(device, "bright_value_v2") ??
            getStatusVal<number>(device, "bright_value") ??
            600
        );
        const glowOpacity = active ? Math.max(0.22, Math.min(0.75, brightRaw / 1100)) : 0;
        return (
          <div className="relative flex items-center justify-center">
            <span
              className={`absolute inset-0 rounded-full blur-md transition-all duration-500 ${
                active ? "gentle-breath" : ""
              }`}
              style={{
                backgroundColor: glowColor,
                opacity: glowOpacity,
                transform: active ? "scale(1.5)" : "scale(0.6)",
              }}
            />
            <Lightbulb
              className="w-5 h-5 relative z-10 transition-colors duration-300"
              style={{ color: active ? glowColor : "#94a3b8" }}
            />
          </div>
        );
      }
      case "ac": {
        const fan = String(getStatusVal<string>(device, "fan_speed_enum") || "auto");
        const dur = FAN_DURATION[fan] || "2.2s";
        return (
          <Fan
            className={`w-5 h-5 transition-colors duration-300 ${
              active ? "text-cyan-400 fan-spinning" : "text-slate-400"
            }`}
            style={active ? ({ "--fan-duration": dur } as React.CSSProperties) : undefined}
          />
        );
      }
      case "sensor":
        return <Thermometer className="w-5 h-5 text-emerald-400" />;
      case "curtain":
        return <Blinds className="w-5 h-5 text-indigo-400" />;
      case "camera":
        return <Camera className="w-5 h-5 text-rose-400" />;
      default:
        return <Sliders className={cls} />;
    }
  }

  function renderPlugControls() {
    const sw = Boolean(
      getStatusVal<boolean>(device, "switch_1") ?? getStatusVal<boolean>(device, "switch")
    );
    const swCode = device.status.some((s) => s.code === "switch_1") ? "switch_1" : "switch";
    const rawPower = Number(getStatusVal<number>(device, "cur_power") ?? 0);
    const rawVoltage = Number(getStatusVal<number>(device, "cur_voltage") ?? 0);
    const rawCurrent = Number(getStatusVal<number>(device, "cur_current") ?? 0);
    const rawEle = Number(getStatusVal<number>(device, "add_ele") ?? 0);

    const wattsNum = rawPower > 500 ? rawPower / 10 : rawPower;
    const volts = rawVoltage > 500 ? (rawVoltage / 10).toFixed(1) : rawVoltage.toFixed(1);
    const kwh = rawEle > 100 ? (rawEle / 100).toFixed(2) : rawEle.toFixed(2);
    const loadPct = Math.min(100, Math.max(0, (wattsNum / 500) * 100));

    return (
      <div className="space-y-3 mt-3">
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl p-2 text-center border" style={{ borderColor: "var(--border-subtle)" }}>
            <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>กำลังไฟ</div>
            <div className="text-sm font-bold text-amber-400">
              <AnimatedNumber value={wattsNum} decimals={1} suffix=" W" />
            </div>
          </div>
          <div className="rounded-xl p-2 text-center border" style={{ borderColor: "var(--border-subtle)" }}>
            <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>แรงดัน</div>
            <div className="text-sm font-semibold tabular-nums">{volts} V</div>
          </div>
          <div className="rounded-xl p-2 text-center border" style={{ borderColor: "var(--border-subtle)" }}>
            <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>กระแส</div>
            <div className="text-sm font-semibold tabular-nums">{rawCurrent} mA</div>
          </div>
        </div>

        {/* Subtle live power load bar */}
        <div
          className="h-1.5 w-full rounded-full overflow-hidden"
          style={{ background: "var(--border-subtle)" }}
        >
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              sw && wattsNum > 0 ? "bg-amber-400/80 power-flow-bar" : "bg-slate-600/40"
            }`}
            style={{ width: `${sw ? Math.max(6, loadPct) : 0}%` }}
          />
        </div>

        <div className="flex items-center justify-between text-xs" style={{ color: "var(--text-secondary)" }}>
          <span>
            พลังงานสะสม: <strong className="text-sky-400 tabular-nums">{kwh} kWh</strong>
          </span>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium">{sw ? t.on : t.off}</span>
            <TactileToggle
              checked={sw}
              accent="amber"
              disabled={!device.online || busy}
              label={device.name}
              onChange={() => send([{ code: swCode, value: !sw }])}
            />
          </div>
        </div>
      </div>
    );
  }

  function renderSwitchControls() {
    const switches = device.status
      .filter(
        (s) =>
          typeof s.value === "boolean" &&
          (s.code === "switch" || /^switch_\d+$/.test(s.code) || s.code === "switch_1")
      )
      .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));

    const rawPower = getStatusVal<number>(device, "cur_power");
    const wattsNum =
      typeof rawPower === "number" ? (rawPower > 500 ? rawPower / 10 : rawPower) : null;

    return (
      <div className="space-y-2 mt-4">
        {wattsNum !== null && (
          <div
            className="flex items-center justify-between px-3 py-1.5 rounded-xl border text-xs"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <span style={{ color: "var(--text-secondary)" }}>กำลังไฟรวม</span>
            <span className="font-bold text-amber-400">
              <AnimatedNumber value={wattsNum} decimals={1} suffix=" W" />
            </span>
          </div>
        )}
        {switches.map((sw, idx) => {
          const isOn = Boolean(sw.value);
          return (
            <div
              key={sw.code}
              className="flex items-center justify-between px-3 py-2 rounded-xl border transition-colors duration-200"
              style={{
                borderColor: isOn ? "var(--border-active)" : "var(--border-subtle)",
                background: isOn ? "rgba(56, 189, 248, 0.06)" : "transparent",
              }}
            >
              <span className="text-xs font-medium">
                {switches.length > 1 ? `สวิตช์ช่อง ${idx + 1}` : isOn ? t.on : t.off}
              </span>
              <TactileToggle
                checked={isOn}
                accent="sky"
                disabled={!device.online || busy}
                label={`${device.name} ${idx + 1}`}
                onChange={() => send([{ code: sw.code, value: !isOn }])}
              />
            </div>
          );
        })}
      </div>
    );
  }

  function renderLightControls() {
    const swCode = device.status.some((s) => s.code === "switch_led") ? "switch_led" : "switch";
    const isOn = Boolean(getStatusVal<boolean>(device, swCode));
    const workMode = String(getStatusVal<string>(device, "work_mode") || "white");
    const brightCode = device.status.some((s) => s.code === "bright_value_v2")
      ? "bright_value_v2"
      : "bright_value";
    const brightRaw = Number(getStatusVal<number>(device, brightCode) ?? 500);
    const brightPct = Math.round((brightRaw / 1000) * 100);
    const tempCode = device.status.some((s) => s.code === "temp_value_v2")
      ? "temp_value_v2"
      : "temp_value";
    const tempRaw = Number(getStatusVal<number>(device, tempCode) ?? 500);

    return (
      <div className="space-y-3 mt-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex rounded-lg p-0.5 border text-[11px]" style={{ borderColor: "var(--border-subtle)" }}>
            <button
              onClick={() => send([{ code: "work_mode", value: "white" }])}
              disabled={!device.online || busy}
              className={`px-2.5 py-1 rounded-md transition-all duration-200 cursor-pointer tactile-press ${
                workMode === "white" ? "bg-amber-500/20 text-amber-400 font-semibold" : ""
              }`}
            >
              {t.modeWhite}
            </button>
            <button
              onClick={() => send([{ code: "work_mode", value: "colour" }])}
              disabled={!device.online || busy}
              className={`px-2.5 py-1 rounded-md transition-all duration-200 cursor-pointer tactile-press ${
                workMode === "colour" ? "bg-purple-500/20 text-purple-400 font-semibold" : ""
              }`}
            >
              {t.modeColour}
            </button>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium" style={{ color: "var(--text-secondary)" }}>
              {isOn ? t.on : t.off}
            </span>
            <TactileToggle
              checked={isOn}
              accent="amber"
              disabled={!device.online || busy}
              label={device.name}
              onChange={() => send([{ code: swCode, value: !isOn }])}
            />
          </div>
        </div>

        <div>
          <div className="flex justify-between text-[11px] mb-1" style={{ color: "var(--text-secondary)" }}>
            <span>{t.brightness}</span>
            <AnimatedNumber value={brightPct} suffix="%" className="font-semibold" />
          </div>
          <input
            type="range"
            min={10}
            max={1000}
            step={10}
            defaultValue={brightRaw}
            key={`${device.id}-bright-${brightRaw}`}
            onMouseUp={(e) => send([{ code: brightCode, value: Number(e.currentTarget.value) }])}
            onTouchEnd={(e) => send([{ code: brightCode, value: Number(e.currentTarget.value) }])}
            disabled={!device.online || busy}
            className="w-full h-1.5 rounded-lg cursor-pointer"
          />
        </div>

        {workMode === "white" ? (
          <div>
            <div className="flex justify-between text-[11px] mb-1" style={{ color: "var(--text-secondary)" }}>
              <span>{t.colorTemp}</span>
              <span>Warm ↔ Cool</span>
            </div>
            <input
              type="range"
              min={0}
              max={1000}
              step={20}
              defaultValue={tempRaw}
              key={`${device.id}-temp-${tempRaw}`}
              onMouseUp={(e) => send([{ code: tempCode, value: Number(e.currentTarget.value) }])}
              onTouchEnd={(e) => send([{ code: tempCode, value: Number(e.currentTarget.value) }])}
              disabled={!device.online || busy}
              className="w-full h-1.5 rounded-lg cursor-pointer"
            />
          </div>
        ) : (
          <div className="flex items-center justify-between gap-1.5 pt-1">
            {RGB_PRESETS.map((preset) => (
              <button
                key={preset.name}
                title={preset.name}
                onClick={() =>
                  send([
                    { code: "work_mode", value: "colour" },
                    {
                      code: "colour_data_v2",
                      value: JSON.stringify({ h: preset.h, s: preset.s, v: preset.v }),
                    },
                  ])
                }
                disabled={!device.online || busy}
                className="w-7 h-7 rounded-full border-2 border-white/25 hover:scale-110 active:scale-95 transition-transform duration-200 cursor-pointer"
                style={{ backgroundColor: preset.hex }}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  function renderAcControls() {
    const swCode = device.status.some((s) => s.code === "power") ? "power" : "switch";
    const tempCode = device.status.some((s) => s.code === "temp") ? "temp" : "temp_set";
    const fanCode = device.status.some((s) => s.code === "wind") ? "wind" : "fan_speed_enum";

    const isOn = Boolean(getStatusVal<boolean | string | number>(device, swCode));
    const tempSet = Number(getStatusVal<number>(device, tempCode) ?? 25);
    const tempCur = getStatusVal<number>(device, "temp_current");
    const mode = String(getStatusVal<string>(device, "mode") || "cool");
    const fan = String(getStatusVal<string>(device, fanCode) || "auto");

    return (
      <div className="space-y-3 mt-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              onClick={() => send([{ code: tempCode, value: Math.max(16, tempSet - 1) }])}
              disabled={!device.online || busy || !isOn}
              className="w-8 h-8 rounded-xl border flex items-center justify-center hover:border-cyan-400 disabled:opacity-40 cursor-pointer tactile-press"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <Minus className="w-4 h-4" />
            </button>
            <div className="text-center min-w-[68px]">
              <div className="text-2xl font-bold text-cyan-400 leading-none">
                <AnimatedNumber value={tempSet} suffix="°C" durationMs={260} />
              </div>
              {tempCur !== undefined && (
                <div className="text-[10px] mt-1" style={{ color: "var(--text-muted)" }}>
                  ห้อง {tempCur}°C
                </div>
              )}
            </div>
            <button
              onClick={() => send([{ code: tempCode, value: Math.min(30, tempSet + 1) }])}
              disabled={!device.online || busy || !isOn}
              className="w-8 h-8 rounded-xl border flex items-center justify-center hover:border-cyan-400 disabled:opacity-40 cursor-pointer tactile-press"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium" style={{ color: "var(--text-secondary)" }}>
              {isOn ? t.on : t.off}
            </span>
            <TactileToggle
              checked={isOn}
              accent="cyan"
              disabled={!device.online || busy}
              label={device.name}
              onChange={() => send([{ code: swCode, value: !isOn }])}
            />
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1">
          {["cool", "dry", "fan", "auto"].map((m) => (
            <button
              key={m}
              onClick={() => send([{ code: "mode", value: m }])}
              disabled={!device.online || busy || !isOn}
              className={`py-1 rounded-lg text-[11px] uppercase font-medium transition-all duration-200 cursor-pointer disabled:opacity-40 tactile-press ${
                mode === m ? "bg-cyan-500/20 text-cyan-400 border border-cyan-500/40" : "border"
              }`}
              style={mode !== m ? { borderColor: "var(--border-subtle)" } : undefined}
            >
              {m}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-4 gap-1">
          {["auto", "low", "mid", "high"].map((f) => (
            <button
              key={f}
              onClick={() => send([{ code: fanCode, value: f }])}
              disabled={!device.online || busy || !isOn}
              className={`py-1 rounded-lg text-[10px] uppercase transition-all duration-200 cursor-pointer disabled:opacity-40 tactile-press ${
                fan === f ? "bg-indigo-500/20 text-indigo-400 border border-indigo-500/40" : "border"
              }`}
              style={fan !== f ? { borderColor: "var(--border-subtle)" } : undefined}
            >
              Fan {f}
            </button>
          ))}
        </div>
      </div>
    );
  }

  function renderSensorControls() {
    const rawTemp = getStatusVal<number>(device, "va_temperature");
    const humidity = getStatusVal<number>(device, "va_humidity");
    const door = getStatusVal<boolean>(device, "doorcontact_state");
    const battery = getStatusVal<number>(device, "battery_percentage");

    return (
      <div className="space-y-2.5 mt-3">
        <div className="grid grid-cols-2 gap-2">
          {rawTemp !== undefined && (
            <div className="rounded-xl p-2.5 border flex items-center gap-2" style={{ borderColor: "var(--border-subtle)" }}>
              <Thermometer className="w-4 h-4 text-rose-400 shrink-0" />
              <div>
                <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>อุณหภูมิ</div>
                <div className="text-base font-bold">
                  <AnimatedNumber
                    value={rawTemp > 100 ? rawTemp / 10 : rawTemp}
                    decimals={1}
                    suffix="°C"
                  />
                </div>
              </div>
            </div>
          )}
          {humidity !== undefined && (
            <div className="rounded-xl p-2.5 border flex items-center gap-2" style={{ borderColor: "var(--border-subtle)" }}>
              <Droplets className="w-4 h-4 text-sky-400 shrink-0" />
              <div>
                <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>ความชื้น</div>
                <div className="text-base font-bold">
                  <AnimatedNumber value={humidity} suffix="%" />
                </div>
              </div>
            </div>
          )}
          {door !== undefined && (
            <div
              className={`col-span-2 rounded-xl p-2.5 border flex items-center justify-between transition-colors duration-300 ${
                door ? "bg-amber-500/15 border-amber-500/40" : "bg-emerald-500/10 border-emerald-500/30"
              }`}
            >
              <div className="flex items-center gap-2">
                {door ? (
                  <DoorOpen className="w-4 h-4 text-amber-400" />
                ) : (
                  <DoorClosed className="w-4 h-4 text-emerald-400" />
                )}
                <span className="text-xs font-semibold">
                  {door ? t.doorOpen : t.doorClosed}
                </span>
              </div>
              <span className="text-[10px] uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                Contact
              </span>
            </div>
          )}
        </div>
        {battery !== undefined && (
          <div className="flex items-center justify-end gap-1 text-[11px]" style={{ color: "var(--text-muted)" }}>
            <Battery className="w-3.5 h-3.5 text-emerald-400" />
            <span>แบตเตอรี่ {battery}%</span>
          </div>
        )}
      </div>
    );
  }

  function renderCurtainControls() {
    const pct = Number(
      getStatusVal<number>(device, "percent_control") ??
        getStatusVal<number>(device, "percent_state") ??
        0
    );
    // Visual curtain fabric width per side: 0% open => 50% width each; 100% open => 6% folded at edges
    const panelWidthPct = Math.max(6, ((100 - pct) / 100) * 50);

    return (
      <div className="space-y-3 mt-3">
        {/* Animated dual-panel curtain visual */}
        <div
          className="relative h-9 rounded-xl overflow-hidden border flex items-center justify-center"
          style={{
            borderColor: "var(--border-subtle)",
            background: "linear-gradient(180deg, rgba(56,189,248,0.14), rgba(99,102,241,0.06))",
          }}
        >
          <div
            className="absolute left-0 top-0 bottom-0 bg-indigo-500/45 border-r border-indigo-400/50 transition-all duration-500"
            style={{ width: `${panelWidthPct}%`, transitionTimingFunction: "var(--ease-calm)" }}
          />
          <div
            className="absolute right-0 top-0 bottom-0 bg-indigo-500/45 border-l border-indigo-400/50 transition-all duration-500"
            style={{ width: `${panelWidthPct}%`, transitionTimingFunction: "var(--ease-calm)" }}
          />
          <span className="relative z-10 text-[11px] font-bold text-indigo-300">
            <AnimatedNumber value={pct} suffix="%" durationMs={350} />
          </span>
        </div>

        <input
          type="range"
          min={0}
          max={100}
          step={5}
          defaultValue={pct}
          key={`${device.id}-curtain-${pct}`}
          onMouseUp={(e) => send([{ code: "percent_control", value: Number(e.currentTarget.value) }])}
          onTouchEnd={(e) => send([{ code: "percent_control", value: Number(e.currentTarget.value) }])}
          disabled={!device.online || busy}
          className="w-full h-1.5 rounded-lg cursor-pointer"
        />

        <div className="grid grid-cols-3 gap-1.5">
          <button
            onClick={() => send([{ code: "control", value: "open" }])}
            disabled={!device.online || busy}
            className="py-1.5 rounded-xl border text-xs font-medium flex items-center justify-center gap-1 hover:border-indigo-400 cursor-pointer tactile-press"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <ChevronUp className="w-3.5 h-3.5" /> {t.open}
          </button>
          <button
            onClick={() => send([{ code: "control", value: "stop" }])}
            disabled={!device.online || busy}
            className="py-1.5 rounded-xl border text-xs font-medium flex items-center justify-center gap-1 hover:border-amber-400 cursor-pointer tactile-press"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <Square className="w-3 h-3" /> {t.stop}
          </button>
          <button
            onClick={() => send([{ code: "control", value: "close" }])}
            disabled={!device.online || busy}
            className="py-1.5 rounded-xl border text-xs font-medium flex items-center justify-center gap-1 hover:border-indigo-400 cursor-pointer tactile-press"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <ChevronDown className="w-3.5 h-3.5" /> {t.close}
          </button>
        </div>
      </div>
    );
  }

  function renderCameraControls() {
    const motion = Boolean(getStatusVal<boolean>(device, "motion_switch"));
    const indicator = Boolean(getStatusVal<boolean>(device, "basic_indicator"));
    const night = String(getStatusVal<string>(device, "basic_nightvision") || "auto");
    const sd = Number(getStatusVal<number>(device, "sd_status") ?? 0);

    return (
      <div className="space-y-2.5 mt-3">
        <div className="flex items-center justify-between text-xs">
          <span style={{ color: "var(--text-secondary)" }}>{t.motionDetect}</span>
          <TactileToggle
            checked={motion}
            accent="emerald"
            disabled={!device.online || busy}
            label={t.motionDetect}
            onChange={() => send([{ code: "motion_switch", value: !motion }])}
          />
        </div>
        <div className="flex items-center justify-between text-xs">
          <span style={{ color: "var(--text-secondary)" }}>{t.statusLed}</span>
          <TactileToggle
            checked={indicator}
            accent="sky"
            disabled={!device.online || busy}
            label={t.statusLed}
            onChange={() => send([{ code: "basic_indicator", value: !indicator }])}
          />
        </div>
        <div className="flex items-center justify-between text-xs">
          <span style={{ color: "var(--text-secondary)" }}>{t.nightVision}</span>
          <div className="flex gap-1">
            {["auto", "on", "off"].map((v) => (
              <button
                key={v}
                onClick={() => send([{ code: "basic_nightvision", value: v }])}
                disabled={!device.online || busy}
                className={`px-2 py-0.5 rounded-md text-[10px] uppercase cursor-pointer tactile-press ${
                  night === v ? "bg-rose-500/20 text-rose-400 font-semibold" : "border"
                }`}
                style={night !== v ? { borderColor: "var(--border-subtle)" } : undefined}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
        {sd === 1 && (
          <div className="text-[11px] text-emerald-400 flex items-center gap-1 pt-1">
            <Activity className="w-3 h-3" /> {t.sdCardOk}
          </div>
        )}
      </div>
    );
  }

  function renderGenericControls() {
    return (
      <div className="space-y-2.5 mt-3">
        {device.status.map((st) => {
          const spec = device.functions?.find((f) => f.code === st.code);
          if (typeof st.value === "boolean") {
            return (
              <div key={st.code} className="flex items-center justify-between text-xs">
                <span className="capitalize" style={{ color: "var(--text-secondary)" }}>
                  {st.code.replace(/_/g, " ")}
                </span>
                <TactileToggle
                  checked={st.value}
                  accent="sky"
                  disabled={!device.online || busy}
                  label={st.code}
                  onChange={() => send([{ code: st.code, value: !st.value }])}
                />
              </div>
            );
          }

          if (spec?.type === "Enum" && spec.values) {
            try {
              const parsed = JSON.parse(spec.values) as { range?: string[] };
              if (Array.isArray(parsed.range)) {
                return (
                  <div key={st.code} className="space-y-1">
                    <div className="text-[11px] capitalize" style={{ color: "var(--text-secondary)" }}>
                      {st.code.replace(/_/g, " ")}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {parsed.range.map((opt) => (
                        <button
                          key={opt}
                          onClick={() => send([{ code: st.code, value: opt }])}
                          disabled={!device.online || busy}
                          className={`px-2 py-0.5 rounded-md text-[10px] uppercase cursor-pointer tactile-press ${
                            st.value === opt
                              ? "bg-sky-500/20 text-sky-400 border border-sky-500/40 font-semibold"
                              : "border"
                          }`}
                          style={st.value !== opt ? { borderColor: "var(--border-subtle)" } : undefined}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              }
            } catch {
              // ignore invalid JSON
            }
          }

          return (
            <div key={st.code} className="flex items-center justify-between text-xs">
              <span className="capitalize" style={{ color: "var(--text-secondary)" }}>
                {st.code.replace(/_/g, " ")}
              </span>
              <span className="font-semibold text-emerald-400 tabular-nums">
                {String(st.value)}
                {st.code === "pm25" ? " µg/m³" : ""}
              </span>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className={`stagger-item rounded-2xl p-4 flex flex-col justify-between hover:-translate-y-0.5 ${
        active ? "glass-card-active shadow-lg shadow-sky-500/8" : "glass-card"
      } ${!device.online ? "opacity-65" : ""}`}
      style={{ "--stagger-index": index } as React.CSSProperties}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors duration-300 ${
                active ? "bg-sky-500/15" : "bg-slate-500/10"
              }`}
            >
              {renderCategoryIcon()}
            </div>
            <div className="min-w-0">
              <h3 className="font-semibold text-sm truncate" title={device.name}>
                {device.name}
              </h3>
              <p className="text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
                {device.room} • {device.productName}
              </p>
            </div>
          </div>

          <span
            className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-medium flex items-center gap-1 ${
              device.online
                ? "bg-emerald-500/15 text-emerald-400"
                : "bg-slate-500/20 text-slate-400"
            }`}
          >
            {device.online ? (
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 gentle-breath" />
            ) : (
              <WifiOff className="w-2.5 h-2.5" />
            )}
            {device.online ? t.online : t.offline}
          </span>
        </div>

        {device.smartType === "plug" && renderPlugControls()}
        {device.smartType === "switch" && renderSwitchControls()}
        {device.smartType === "light" && renderLightControls()}
        {device.smartType === "ac" && renderAcControls()}
        {device.smartType === "sensor" && renderSensorControls()}
        {device.smartType === "curtain" && renderCurtainControls()}
        {device.smartType === "camera" && renderCameraControls()}
        {device.smartType === "other" && renderGenericControls()}
      </div>
    </div>
  );
}
