import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getAppSettings } from "@/lib/db";
import { fetchAllDevices } from "@/lib/smartlife-service";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const url = new URL(request.url);
    const forceRefresh = url.searchParams.get("force") === "1" || url.searchParams.get("force") === "true";
    const result = await fetchAllDevices({ forceRefresh });
    const settings = getAppSettings();
    return NextResponse.json({
      ...result,
      refreshIntervalSec: settings.refreshIntervalSec,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch devices" },
      { status: 500 }
    );
  }
}
