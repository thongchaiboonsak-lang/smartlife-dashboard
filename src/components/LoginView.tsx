"use client";

import React, { useState } from "react";
import { Home, Lock, User as UserIcon, ShieldCheck, Users, Sun, Moon, Globe } from "lucide-react";
import type { User } from "@/lib/types";
import { dict, type Lang } from "@/lib/i18n";
import { setStoredToken } from "@/lib/api-client";

interface LoginViewProps {
  lang: Lang;
  theme: "dark" | "light";
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onSuccess: (user: User) => void;
}

export default function LoginView({
  lang,
  theme,
  onToggleLang,
  onToggleTheme,
  onSuccess,
}: LoginViewProps) {
  const t = dict[lang];
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("admin1234");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const rawText = await res.text();
      let data: { user?: User; token?: string; error?: string } = {};
      try {
        data = JSON.parse(rawText);
      } catch {
        // non-JSON response
      }
      if (!res.ok) {
        setError(
          data.error || `HTTP ${res.status}: ${rawText.slice(0, 120) || "เข้าสู่ระบบไม่สำเร็จ"}`
        );
        return;
      }
      if (data.token) {
        setStoredToken(data.token);
      }
      if (data.user) {
        onSuccess(data.user);
      }
    } catch (err) {
      setError(`ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ (${err instanceof Error ? err.message : "network"})`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 relative">
      <div className="absolute top-4 right-4 flex items-center gap-2">
        <button
          onClick={onToggleLang}
          className="glass-card px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 hover:opacity-80 transition cursor-pointer"
        >
          <Globe className="w-3.5 h-3.5" />
          {lang.toUpperCase()}
        </button>
        <button
          onClick={onToggleTheme}
          className="glass-card p-2 rounded-xl hover:opacity-80 transition cursor-pointer"
          aria-label="Toggle theme"
        >
          {theme === "dark" ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-500" />}
        </button>
      </div>

      <div className="glass-card w-full max-w-md rounded-3xl p-8 shadow-2xl">
        <div className="flex flex-col items-center text-center mb-8">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-sky-400 to-indigo-600 flex items-center justify-center shadow-lg shadow-sky-500/25 mb-4">
            <Home className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">{t.loginTitle}</h1>
          <p className="text-sm mt-1.5" style={{ color: "var(--text-secondary)" }}>
            {t.loginSubtitle}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
              {t.username}
            </label>
            <div className="relative">
              <UserIcon className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                style={{
                  background: "var(--bg-surface-strong)",
                  borderColor: "var(--border-subtle)",
                }}
                placeholder="admin"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
              {t.password}
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                style={{
                  background: "var(--bg-surface-strong)",
                  borderColor: "var(--border-subtle)",
                }}
                placeholder="••••••••"
              />
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 text-xs">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-400 hover:to-indigo-500 text-white font-semibold text-sm shadow-lg shadow-sky-500/20 transition disabled:opacity-50 cursor-pointer"
          >
            {loading ? t.signingIn : t.signIn}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t" style={{ borderColor: "var(--border-subtle)" }}>
          <p className="text-xs text-center mb-3" style={{ color: "var(--text-muted)" }}>
            {t.quickLogin}
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setUsername("admin");
                setPassword("admin1234");
              }}
              className="p-2.5 rounded-xl border text-left hover:border-sky-500/50 transition cursor-pointer"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-400">
                <ShieldCheck className="w-3.5 h-3.5" />
                Admin
              </div>
              <div className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                admin / admin1234
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                setUsername("family");
                setPassword("family1234");
              }}
              className="p-2.5 rounded-xl border text-left hover:border-emerald-500/50 transition cursor-pointer"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                <Users className="w-3.5 h-3.5" />
                Member
              </div>
              <div className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                family / family1234
              </div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
