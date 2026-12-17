import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  getPulsarStatus,
  restartPulsar,
  simulatePulsarEvent,
  stopPulsar,
} from "@/lib/tuya-pulsar";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ pulsar: getPulsarStatus() });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "admin") {
    return NextResponse.json({ error: "ต้องใช้สิทธิ์ Admin" }, { status: 403 });
  }

  try {
    const body = (await request.json()) as {
      action?: "restart" | "stop" | "simulate";
      deviceId?: string;
    };

    if (body.action === "stop") {
      stopPulsar();
      return NextResponse.json({ ok: true, pulsar: getPulsarStatus() });
    }

    if (body.action === "simulate") {
      const sim = simulatePulsarEvent({ deviceId: body.deviceId });
      return NextResponse.json({
        ok: sim.ok,
        message: sim.summary,
        pulsar: getPulsarStatus(),
      });
    }

    restartPulsar();
    return NextResponse.json({ ok: true, pulsar: getPulsarStatus() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Pulsar action failed" },
      { status: 500 }
    );
  }
}
