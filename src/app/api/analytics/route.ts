import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getActivityLogs, getTelemetryHistory } from "@/lib/db";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const hours = Math.max(1, Math.min(168, Number(url.searchParams.get("hours") || "24")));

  return NextResponse.json({
    powerHistory: getTelemetryHistory("power_w", hours),
    temperatureHistory: getTelemetryHistory("temperature_c", hours),
    humidityHistory: getTelemetryHistory("humidity_pct", hours),
    logs: getActivityLogs(60),
  });
}
