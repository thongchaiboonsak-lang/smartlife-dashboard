import { addActivityLog, getAppSettings } from "./db";
import {
  applyDevicePatch,
  captureDeviceTelemetry,
  getCachedDevices,
  setCachedDevices,
} from "./device-stream";
import { listMockDevices, listMockScenes, sendMockCommands, triggerMockScene } from "./mock-tuya";
import { TuyaCloudClient } from "./tuya";
import { ensurePulsarRunning, getPulsarStatus } from "./tuya-pulsar";
import type { DeviceStatusItem, PulsarRuntimeStatus, SmartDevice, SmartScene, User } from "./types";

const LIVE_CACHE_TTL_PULSAR_MS = 60_000;
const LIVE_CACHE_TTL_POLL_MS = 15_000;

export async function fetchAllDevices(options?: { forceRefresh?: boolean }): Promise<{
  mode: "demo" | "live";
  devices: SmartDevice[];
  cached?: boolean;
  pulsar?: PulsarRuntimeStatus;
  warning?: string;
}> {
  const settings = getAppSettings();
  const forceRefresh = Boolean(options?.forceRefresh);

  if (settings.tuyaMode === "live" && settings.tuyaAccessId && settings.tuyaAccessSecret) {
    ensurePulsarRunning();
    const pulsar = getPulsarStatus();
    const ttlMs = pulsar.connected ? LIVE_CACHE_TTL_PULSAR_MS : LIVE_CACHE_TTL_POLL_MS;
    const cached = getCachedDevices("live");

    if (!forceRefresh && cached && Date.now() - cached.updatedAt < ttlMs) {
      return { mode: "live", devices: cached.devices, cached: true, pulsar };
    }

    try {
      const client = new TuyaCloudClient(settings);
      const devices = await client.listDevices();
      captureDeviceTelemetry(devices);
      setCachedDevices(devices, "live", "sync");
      return { mode: "live", devices, cached: false, pulsar: getPulsarStatus() };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (cached && cached.devices.length > 0) {
        return {
          mode: "live",
          devices: cached.devices,
          cached: true,
          pulsar,
          warning: `ใช้ข้อมูลแคชชั่วคราว (Tuya Cloud: ${msg})`,
        };
      }
      return {
        mode: "live",
        devices: [],
        pulsar,
        warning: `เชื่อมต่อ Tuya Cloud ไม่สำเร็จ: ${msg}`,
      };
    }
  }

  const cachedDemo = getCachedDevices("demo");
  if (!forceRefresh && cachedDemo) {
    return { mode: "demo", devices: cachedDemo.devices, cached: true, pulsar: getPulsarStatus() };
  }

  const devices = listMockDevices();
  captureDeviceTelemetry(devices);
  setCachedDevices(devices, "demo", "sync");
  return { mode: "demo", devices, cached: false, pulsar: getPulsarStatus() };
}

export async function controlDevice(
  deviceId: string,
  deviceName: string,
  commands: DeviceStatusItem[],
  user: User
): Promise<{ ok: boolean; device?: SmartDevice }> {
  const settings = getAppSettings();

  const summary = commands
    .map((c) => `${c.code} = ${typeof c.value === "object" ? JSON.stringify(c.value) : String(c.value)}`)
    .join(", ");

  if (settings.tuyaMode === "live" && settings.tuyaAccessId && settings.tuyaAccessSecret) {
    const client = new TuyaCloudClient(settings);
    const ok = await client.sendCommands(deviceId, commands);
    if (ok) {
      applyDevicePatch(deviceId, { statusUpdates: commands }, "live", "command");
    }
    addActivityLog({
      userId: user.id,
      username: user.username,
      deviceId,
      deviceName: deviceName || deviceId,
      action: "สั่งงานอุปกรณ์",
      details: summary,
      source: "web",
    });
    return { ok };
  }

  const updated = sendMockCommands(deviceId, commands);
  applyDevicePatch(deviceId, { statusUpdates: updated.status }, "demo", "command");
  addActivityLog({
    userId: user.id,
    username: user.username,
    deviceId,
    deviceName: updated.name,
    action: "สั่งงานอุปกรณ์",
    details: summary,
    source: "web",
  });
  return { ok: true, device: updated };
}

export async function fetchAllScenes(): Promise<{
  mode: "demo" | "live";
  scenes: SmartScene[];
}> {
  const settings = getAppSettings();
  if (settings.tuyaMode === "live" && settings.tuyaAccessId && settings.tuyaAccessSecret) {
    const client = new TuyaCloudClient(settings);
    const scenes = await client.listScenes();
    return { mode: "live", scenes };
  }
  return { mode: "demo", scenes: listMockScenes() };
}

export async function runScene(
  homeId: string,
  sceneId: string,
  sceneName: string,
  user: User
): Promise<{ ok: boolean }> {
  const settings = getAppSettings();

  if (settings.tuyaMode === "live" && settings.tuyaAccessId && settings.tuyaAccessSecret) {
    const client = new TuyaCloudClient(settings);
    const ok = await client.triggerScene(homeId, sceneId);
    addActivityLog({
      userId: user.id,
      username: user.username,
      deviceId: sceneId,
      deviceName: `ซีน: ${sceneName || sceneId}`,
      action: "เรียกใช้ซีน",
      details: `Home ID: ${homeId || settings.tuyaHomeId || "-"}`,
      source: "scene",
    });
    return { ok };
  }

  const scene = triggerMockScene(sceneId);
  addActivityLog({
    userId: user.id,
    username: user.username,
    deviceId: scene.id,
    deviceName: `ซีน: ${scene.name}`,
    action: "เรียกใช้ซีน",
    details: scene.description,
    source: "scene",
  });
  return { ok: true };
}
