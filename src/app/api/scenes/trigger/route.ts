import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { runScene } from "@/lib/smartlife-service";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const homeId = String(body.homeId || "");
    const sceneId = String(body.sceneId || "");
    const sceneName = String(body.sceneName || sceneId);

    if (!sceneId) {
      return NextResponse.json({ error: "กรุณาระบุ sceneId" }, { status: 400 });
    }

    const result = await runScene(homeId, sceneId, sceneName, user);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to trigger scene" },
      { status: 400 }
    );
  }
}
