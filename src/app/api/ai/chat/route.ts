import { NextResponse } from "next/server";
import { cookies, headers } from "next/headers";
import { getCurrentUser, SESSION_COOKIE_NAME } from "@/lib/auth";
import { fetchAllDevices } from "@/lib/smartlife-service";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let message = "";
  try {
    const body = await request.json();
    message = String(body.message || "").trim();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!message) {
    return NextResponse.json({ error: "กรุณาพิมพ์ข้อความ" }, { status: 400 });
  }

  // Forward caller's token so the agent acts with the user's own role/permissions
  const headerStore = await headers();
  const authHeader = headerStore.get("authorization");
  let token =
    authHeader && authHeader.toLowerCase().startsWith("bearer ")
      ? authHeader.slice(7).trim()
      : "";
  if (!token) {
    const cookieStore = await cookies();
    token = cookieStore.get(SESSION_COOKIE_NAME)?.value || "";
  }

  const agentUrl = (process.env.AI_AGENT_URL || "http://127.0.0.1:8001").replace(/\/$/, "");

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30_000);
    const res = await fetch(`${agentUrl}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, token }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.ok) {
      const data = await res.json();
      return NextResponse.json({
        ok: Boolean(data.ok),
        reply: data.reply || "ไม่สามารถประมวลผลคำตอบได้",
        agentOnline: true,
      });
    }
  } catch {
    // AI Agent container/service is not running — return graceful live summary fallback
  }

  const { devices, mode } = await fetchAllDevices();
  const online = devices.filter((d) => d.online);
  const totalPowerW = online.reduce((sum, d) => {
    const p = d.status.find((s) => s.code === "cur_power");
    if (!p || typeof p.value !== "number") return sum;
    return sum + (p.value > 500 ? p.value / 10 : p.value);
  }, 0);

  return NextResponse.json({
    ok: false,
    agentOnline: false,
    reply:
      `ขณะนี้บริการ Google Antigravity AI Agent (${agentUrl}) ยังไม่ได้เปิดทำงานครับ\n\n` +
      `📊 สรุปสถานะบ้านตอนนี้ (${mode.toUpperCase()}): อุปกรณ์ออนไลน์ ${online.length}/${devices.length} ชิ้น • กำลังไฟรวม ${totalPowerW.toFixed(0)} W\n\n` +
      `💡 วิธีเปิดใช้งาน AI สั่งงานด้วยภาษาไทย: ใส่ GEMINI_API_KEY ในไฟล์ .env แล้วรัน docker compose up -d --build (ดูคู่มือใน DEPLOY.md)`,
  });
}
