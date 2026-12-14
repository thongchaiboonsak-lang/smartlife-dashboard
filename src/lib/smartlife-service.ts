import { addActivityLog, getAppSettings, recordTelemetry } from "./db";
import { listMockDevices, listMockScenes, sendMockCommands, triggerMockScene } from "./mock-tuya";
import { TuyaCloudClient } from "./tuya";
import type { DeviceStatusItem, SmartDevice, SmartScene, User } from "./types";

export async function fetchAllDevices(): Promise<{
  mode: "demo" | "live";
  devices: SmartDevice[];
  warning?: string;
}> {
  const settings = getAppSettings();

  if (settings.tuyaMode === "live" && settings.tuyaAccessId && settings.tuyaAccessSecret) {
    try {
      const client = new TuyaCloudClient(settings);
      const devices = await client.listDevices();
      captureDeviceTelemetry(devices);
      return { mode: "live", devices };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        mode: "live",
        devices: [],
        warning: `เชื่อมต่อ Tuya Cloud ไม่สำเร็จ: ${msg}`,
      };
    }
  }

  const devices = listMockDevices();
  captureDeviceTelemetry(devices);
  return { mode: "demo", devices };
}

function captureDeviceTelemetry(devices: SmartDevice[]) {
  for (const d of devices) {
    if (!d.online) continue;
    for (const s of d.status) {
      if (s.code === "cur_power" && typeof s.value === "number") {
        // Tuya cur_power is commonly scaled by 10 (e.g. 1850 => 185.0W)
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
