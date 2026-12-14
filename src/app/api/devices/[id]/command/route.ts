import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { controlDevice } from "@/lib/smartlife-service";
import type { DeviceStatusItem } from "@/lib/types";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const body = await request.json();
    const commands = body.commands as DeviceStatusItem[];
    const deviceName = String(body.deviceName || id);

    if (!Array.isArray(commands) || commands.length === 0) {
      return NextResponse.json({ error: "กรุณาระบุคำสั่งอุปกรณ์" }, { status: 400 });
    }

    const result = await controlDevice(id, deviceName, commands, user);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to send command" },
      { status: 400 }
    );
  }
}
