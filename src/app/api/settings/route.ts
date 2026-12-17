import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { addActivityLog, getAppSettings, updateAppSettings } from "@/lib/db";
import { invalidateDeviceCache } from "@/lib/device-stream";
import { getPulsarStatus, restartPulsar } from "@/lib/tuya-pulsar";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const settings = getAppSettings();
  return NextResponse.json({
    settings: {
      ...settings,
      tuyaAccessSecret: settings.tuyaAccessSecret ? "••••••••" : "",
      hasSecret: Boolean(settings.tuyaAccessSecret),
    },
    pulsar: getPulsarStatus(),
  });
}

export async function PUT(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "admin") {
    return NextResponse.json({ error: "ต้องใช้สิทธิ์ Admin ในการแก้ไขการตั้งค่า" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const updated = updateAppSettings({
      tuyaMode: body.tuyaMode === "live" ? "live" : "demo",
      tuyaAccessId: typeof body.tuyaAccessId === "string" ? body.tuyaAccessId : undefined,
      tuyaAccessSecret:
        typeof body.tuyaAccessSecret === "string" ? body.tuyaAccessSecret : undefined,
      tuyaRegion: body.tuyaRegion,
      tuyaUid: typeof body.tuyaUid === "string" ? body.tuyaUid : undefined,
      tuyaHomeId: typeof body.tuyaHomeId === "string" ? body.tuyaHomeId : undefined,
      tuyaPulsarEnabled:
        typeof body.tuyaPulsarEnabled === "boolean" ? body.tuyaPulsarEnabled : undefined,
      refreshIntervalSec:
        body.refreshIntervalSec !== undefined ? Number(body.refreshIntervalSec) : undefined,
    });

    invalidateDeviceCache();
    restartPulsar();

    addActivityLog({
      userId: user.id,
      username: user.username,
      deviceId: "system-settings",
      deviceName: "การตั้งค่าระบบ",
      action: "อัปเดตการตั้งค่า Tuya",
      details: `โหมด: ${updated.tuyaMode.toUpperCase()} • Region: ${updated.tuyaRegion.toUpperCase()} • รีเฟรชทุก ${updated.refreshIntervalSec}s`,
      source: "system",
    });

    return NextResponse.json({
      settings: {
        ...updated,
        tuyaAccessSecret: updated.tuyaAccessSecret ? "••••••••" : "",
        hasSecret: Boolean(updated.tuyaAccessSecret),
      },
      pulsar: getPulsarStatus(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save settings" },
      { status: 500 }
    );
  }
}
