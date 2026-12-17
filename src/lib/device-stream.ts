import {
  getCachedDevicesFromDb,
  recordTelemetry,
  saveCachedDevicesToDb,
  upsertCachedDeviceInDb,
} from "./db";
import type { DeviceStatusItem, PulsarRuntimeStatus, SmartDevice } from "./types";

export type DeviceStreamEvent =
  | { type: "devices_patch"; devices: SmartDevice[]; source: "pulsar" | "command" | "sync" | "simulator" }
  | { type: "pulsar_status"; status: PulsarRuntimeStatus }
  | { type: "heartbeat"; ts: number };

interface DeviceCacheState {
  devices: SmartDevice[];
  updatedAt: number;
  mode: "demo" | "live";
}

declare global {
  var __smartlifeDeviceCache: DeviceCacheState | undefined;
  var __smartlifeSseListeners: Set<(event: DeviceStreamEvent) => void> | undefined;
}

function getListeners(): Set<(event: DeviceStreamEvent) => void> {
  if (!globalThis.__smartlifeSseListeners) {
    globalThis.__smartlifeSseListeners = new Set();
  }
  return globalThis.__smartlifeSseListeners;
}

export function subscribeDeviceStream(listener: (event: DeviceStreamEvent) => void): () => void {
  const listeners = getListeners();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function broadcastStreamEvent(event: DeviceStreamEvent): void {
  for (const listener of getListeners()) {
    try {
      listener(event);
    } catch {
      // ignore broken stream listener
    }
  }
}

export function captureDeviceTelemetry(devices: SmartDevice[]): void {
  for (const d of devices) {
    if (!d.online) continue;
    for (const s of d.status) {
      if (s.code === "cur_power" && typeof s.value === "number") {
        const watts = s.value > 500 ? Number((s.value / 10).toFixed(1)) : s.value;
        recordTelemetry(d.id, d.name, "power_w", watts);
      } else if (s.code === "va_temperature" && typeof s.value === "number") {
        const tempC = s.value > 100 ? Number((s.value / 10).toFixed(1)) : s.value;
        recordTelemetry(d.id, d.name, "temperature_c", tempC);
      } else if (s.code === "va_humidity" && typeof s.value === "number") {
        recordTelemetry(d.id, d.name, "humidity_pct", s.value);
      }
    }
  }
}

export function getCachedDevices(mode: "demo" | "live"): DeviceCacheState | null {
  const mem = globalThis.__smartlifeDeviceCache;
  if (mem && mem.mode === mode) {
    return mem;
  }
  if (mode === "live") {
    const dbCache = getCachedDevicesFromDb();
    if (dbCache) {
      const state: DeviceCacheState = {
        devices: dbCache.devices,
        updatedAt: dbCache.updatedAt,
        mode: "live",
      };
      globalThis.__smartlifeDeviceCache = state;
      return state;
    }
  }
  return null;
}

export function setCachedDevices(
  devices: SmartDevice[],
  mode: "demo" | "live",
  source: "sync" | "command" = "sync"
): void {
  const now = Date.now();
  globalThis.__smartlifeDeviceCache = {
    devices,
    updatedAt: now,
    mode,
  };
  if (mode === "live") {
    saveCachedDevicesToDb(devices);
  }
  broadcastStreamEvent({ type: "devices_patch", devices, source });
}

export function invalidateDeviceCache(): void {
  globalThis.__smartlifeDeviceCache = undefined;
}

export function applyDevicePatch(
  deviceId: string,
  patch: {
    statusUpdates?: DeviceStatusItem[];
    online?: boolean;
    name?: string;
  },
  mode: "demo" | "live",
  source: "pulsar" | "command" | "simulator"
): SmartDevice | null {
  const cache = getCachedDevices(mode);
  if (!cache) return null;

  const idx = cache.devices.findIndex((d) => d.id === deviceId);
  if (idx === -1) return null;

  const current = cache.devices[idx];
  const nextStatus = [...current.status];

  if (patch.statusUpdates && patch.statusUpdates.length > 0) {
    for (const upd of patch.statusUpdates) {
      const existingIdx = nextStatus.findIndex((s) => s.code === upd.code);
      if (existingIdx >= 0) {
        nextStatus[existingIdx] = { code: upd.code, value: upd.value };
      } else {
        nextStatus.push({ code: upd.code, value: upd.value });
      }
    }
  }

  const updated: SmartDevice = {
    ...current,
    online: patch.online !== undefined ? patch.online : current.online,
    name: patch.name !== undefined ? patch.name : current.name,
    status: nextStatus,
    updatedAt: Date.now(),
  };

  cache.devices[idx] = updated;
  cache.updatedAt = Date.now();

  if (mode === "live") {
    upsertCachedDeviceInDb(updated);
  }
  captureDeviceTelemetry([updated]);
  broadcastStreamEvent({ type: "devices_patch", devices: [updated], source });

  return updated;
}
