"use client";

import React, { useEffect, useRef, useState } from "react";

interface AnimatedNumberProps {
  value: number;
  decimals?: number;
  durationMs?: number;
  suffix?: string;
  className?: string;
}

export function AnimatedNumber({
  value,
  decimals = 0,
  durationMs = 450,
  suffix = "",
  className = "",
}: AnimatedNumberProps) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const startVal = prevRef.current;
    const endVal = value;
    prevRef.current = endVal;

    if (startVal === endVal || !Number.isFinite(endVal)) {
      return;
    }

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const effectiveDuration = reducedMotion ? 0 : durationMs;

    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const progress =
        effectiveDuration <= 0 ? 1 : Math.min(1, (now - startTime) / effectiveDuration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(startVal + (endVal - startVal) * eased);
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [value, durationMs]);

  const formatted = Number.isFinite(display) ? display.toFixed(decimals) : "--";
  return (
    <span className={`tabular-nums ${className}`}>
      {formatted}
      {suffix}
    </span>
  );
}

interface CircularGaugeProps {
  percent: number;
  size?: number;
  strokeWidth?: number;
  color: string;
  trackColor?: string;
  children?: React.ReactNode;
}

export function CircularGauge({
  percent,
  size = 44,
  strokeWidth = 3.5,
  color,
  trackColor = "rgba(148, 163, 184, 0.16)",
  children,
}: CircularGaugeProps) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{
            transition: "stroke-dashoffset 600ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
}

interface TactileToggleProps {
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
  accent?: "sky" | "amber" | "cyan" | "emerald";
  label?: string;
}

const ACCENT_BG: Record<NonNullable<TactileToggleProps["accent"]>, string> = {
  sky: "bg-sky-500 shadow-sky-500/30",
  amber: "bg-amber-500 shadow-amber-500/30",
  cyan: "bg-cyan-500 shadow-cyan-500/30",
  emerald: "bg-emerald-500 shadow-emerald-500/30",
};

export function TactileToggle({
  checked,
  onChange,
  disabled = false,
  accent = "sky",
  label,
}: TactileToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors duration-250 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
        checked ? `${ACCENT_BG[accent]} shadow-md` : "bg-slate-600/50"
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transform transition-transform duration-300 ${
          checked ? "translate-x-5" : "translate-x-0"
        }`}
        style={{ transitionTimingFunction: "cubic-bezier(0.34, 1.56, 0.64, 1)" }}
      />
    </button>
  );
}
