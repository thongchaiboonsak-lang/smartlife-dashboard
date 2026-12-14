import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { fetchAllScenes } from "@/lib/smartlife-service";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await fetchAllScenes();
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch scenes" },
      { status: 500 }
    );
  }
}
