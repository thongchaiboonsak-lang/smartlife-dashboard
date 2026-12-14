import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createUser, deleteUser, findUserByUsername, listUsers } from "@/lib/db";
import type { UserRole } from "@/lib/types";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "admin") {
    return NextResponse.json({ error: "ต้องใช้สิทธิ์ Admin" }, { status: 403 });
  }
  return NextResponse.json({ users: listUsers() });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "admin") {
    return NextResponse.json({ error: "ต้องใช้สิทธิ์ Admin" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const username = String(body.username || "").trim().toLowerCase();
    const displayName = String(body.displayName || "").trim();
    const password = String(body.password || "");
    const role: UserRole = body.role === "admin" ? "admin" : "member";

    if (!username || !displayName || password.length < 4) {
      return NextResponse.json(
        { error: "กรุณากรอกชื่อผู้ใช้ ชื่อแสดงผล และรหัสผ่านอย่างน้อย 4 ตัวอักษร" },
        { status: 400 }
      );
    }

    if (findUserByUsername(username)) {
      return NextResponse.json({ error: "ชื่อผู้ใช้นี้มีอยู่แล้วในระบบ" }, { status: 409 });
    }

    const created = createUser(username, displayName, password, role);
    return NextResponse.json({ user: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create user" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "admin") {
    return NextResponse.json({ error: "ต้องใช้สิทธิ์ Admin" }, { status: 403 });
  }

  const url = new URL(request.url);
  const id = Number(url.searchParams.get("id"));
  if (!Number.isFinite(id)) {
    return NextResponse.json({ error: "Invalid user id" }, { status: 400 });
  }
  if (id === user.id) {
    return NextResponse.json({ error: "ไม่สามารถลบบัญชีที่กำลังใช้งานอยู่ได้" }, { status: 400 });
  }

  const deleted = deleteUser(id);
  return NextResponse.json({ ok: deleted });
}
