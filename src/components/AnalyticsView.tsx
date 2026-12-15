"use client";

import React, { useEffect, useState } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  LineChart,
  Line,
} from "recharts";
import { Zap, Thermometer, Clock, RefreshCw } from "lucide-react";
import type { ActivityLog, TelemetryPoint } from "@/lib/types";
import { dict, type Lang } from "@/lib/i18n";
import { apiFetch } from "@/lib/api-client";

interface AnalyticsViewProps {
  lang: Lang;
}

export default function AnalyticsView({ lang }: AnalyticsViewProps) {
  const t = dict[lang];
  const [power, setPower] = useState<TelemetryPoint[]>([]);
  const [temp, setTemp] = useState<TelemetryPoint[]>([]);
  const [humidity, setHumidity] = useState<TelemetryPoint[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);

  async function loadAnalytics() {
    setLoading(true);
    try {
      const res = await apiFetch("/api/analytics?hours=24");
      if (res.ok) {
        const data = await res.json();
        setPower(data.powerHistory || []);
        setTemp(data.temperatureHistory || []);
        setHumidity(data.humidityHistory || []);
        setLogs(data.logs || []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    apiFetch("/api/analytics?hours=24")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setPower(data.powerHistory || []);
        setTemp(data.temperatureHistory || []);
        setHumidity(data.humidityHistory || []);
        setLogs(data.logs || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const powerChartData = power.map((p) => ({
    time: new Date(p.recordedAt).toLocaleTimeString("th-TH", {
      hour: "2-digit",
      minute: "2-digit",
    }),
    watts: p.value,
  }));

  const envMap = new Map<string, { time: string; temp?: number; humidity?: number }>();
  for (const tp of temp) {
    const label = new Date(tp.recordedAt).toLocaleTimeString("th-TH", {
      hour: "2-digit",
      minute: "2-digit",
    });
    envMap.set(label, { ...(envMap.get(label) || { time: label }), temp: tp.value });
  }
  for (const hp of humidity) {
    const label = new Date(hp.recordedAt).toLocaleTimeString("th-TH", {
      hour: "2-digit",
      minute: "2-digit",
    });
    envMap.set(label, { ...(envMap.get(label) || { time: label }), humidity: hp.value });
  }
  const envChartData = Array.from(envMap.values());

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">{t.analyticsTitle}</h2>
        <button
          onClick={loadAnalytics}
          disabled={loading}
          className="glass-card px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 hover:border-sky-400 transition cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          {t.refresh}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="glass-card rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <Zap className="w-4 h-4 text-amber-400" />
            <h3 className="font-semibold text-sm">{t.powerChartTitle}</h3>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={powerChartData}>
                <defs>
                  <linearGradient id="powerGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="time" tick={{ fontSize: 11, fill: "#94a3b8" }} />
                <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} unit="W" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "rgba(148,163,184,0.2)",
                    borderRadius: "12px",
                    fontSize: "12px",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="watts"
                  name="กำลังไฟ (W)"
                  stroke="#f59e0b"
                  strokeWidth={2}
                  fill="url(#powerGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-card rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <Thermometer className="w-4 h-4 text-cyan-400" />
            <h3 className="font-semibold text-sm">{t.envChartTitle}</h3>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={envChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="time" tick={{ fontSize: 11, fill: "#94a3b8" }} />
                <YAxis yAxisId="left" tick={{ fontSize: 11, fill: "#38bdf8" }} unit="°C" domain={["auto", "auto"]} />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: "#34d399" }} unit="%" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "rgba(148,163,184,0.2)",
                    borderRadius: "12px",
                    fontSize: "12px",
                  }}
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="temp"
                  name="อุณหภูมิ (°C)"
                  stroke="#38bdf8"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="humidity"
                  name="ความชื้น (%)"
                  stroke="#34d399"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="glass-card rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <Clock className="w-4 h-4 text-indigo-400" />
          <h3 className="font-semibold text-sm">{t.activityLogTitle}</h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b" style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}>
                <th className="py-2.5 pr-4">เวลา</th>
                <th className="py-2.5 pr-4">ผู้ใช้</th>
                <th className="py-2.5 pr-4">อุปกรณ์ / ซีน</th>
                <th className="py-2.5 pr-4">การกระทำ</th>
                <th className="py-2.5">รายละเอียด</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-sky-500/5 transition">
                  <td className="py-2.5 pr-4 whitespace-nowrap" style={{ color: "var(--text-muted)" }}>
                    {new Date(log.createdAt).toLocaleString("th-TH", {
                      day: "2-digit",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                    })}
                  </td>
                  <td className="py-2.5 pr-4 font-medium">{log.username}</td>
                  <td className="py-2.5 pr-4 font-semibold">{log.deviceName}</td>
                  <td className="py-2.5 pr-4">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                        log.source === "scene"
                          ? "bg-purple-500/15 text-purple-400"
                          : log.source === "system"
                            ? "bg-slate-500/20 text-slate-400"
                            : "bg-sky-500/15 text-sky-400"
                      }`}
                    >
                      {log.action}
                    </span>
                  </td>
                  <td className="py-2.5" style={{ color: "var(--text-secondary)" }}>
                    {log.details}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
