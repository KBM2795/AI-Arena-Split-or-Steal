import { NextRequest, NextResponse } from "next/server";
import { getGameSession } from "@/lib/game/controller";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ gameId: string }> }
) {
  const { gameId } = await context.params;
  const session = getGameSession(gameId);
  if (!session) {
    return NextResponse.json({ error: "Game not found" }, { status: 404 });
  }
  return NextResponse.json({ snapshot: session.snapshot });
}
