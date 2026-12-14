import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getAppSettings } from "@/lib/db";
import { TuyaCloudClient } from "@/lib/tuya";
import type { AppSettings, TuyaRegion } from "@/lib/types";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "admin") {
    return NextResponse.json({ error: "ต้องใช้สิทธิ์ Admin" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const saved = getAppSettings();
    const candidate: AppSettings = {
      tuyaMode: "live",
      tuyaAccessId:
        typeof body.tuyaAccessId === "string" && body.tuyaAccessId.trim()
          ? body.tuyaAccessId.trim()
          : saved.tuyaAccessId,
      tuyaAccessSecret:
        typeof body.tuyaAccessSecret === "string" &&
        body.tuyaAccessSecret.trim() &&
        body.tuyaAccessSecret !== "••••••••"
          ? body.tuyaAccessSecret.trim()
          : saved.tuyaAccessSecret,
      tuyaRegion: (body.tuyaRegion as TuyaRegion) || saved.tuyaRegion,
      tuyaUid:
        typeof body.tuyaUid === "string" ? body.tuyaUid.trim() : saved.tuyaUid,
      tuyaHomeId:
        typeof body.tuyaHomeId === "string" ? body.tuyaHomeId.trim() : saved.tuyaHomeId,
      refreshIntervalSec: saved.refreshIntervalSec,
    };

    const client = new TuyaCloudClient(candidate);
    const result = await client.testConnection();
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({
      ok: false,
      message: err instanceof Error ? err.message : "เชื่อมต่อไม่สำเร็จ",
    });
  }
}
