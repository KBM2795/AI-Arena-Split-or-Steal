import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getGameSession } from "@/lib/game/controller";

const ControlSchema = z.object({
  action: z.enum([
    "pause",
    "resume",
    "next",
    "end_negotiation",
    "reveal",
    "retry",
    "stop",
    "set_mode",
  ]),
  progressionMode: z.enum(["automatic", "manual"]).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ gameId: string }> }
) {
  const { gameId } = await context.params;
  const session = getGameSession(gameId);
  if (!session) {
    return NextResponse.json({ error: "Game not found" }, { status: 404 });
  }

  try {
    const body = await req.json();
    const parsed = ControlSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid control action" },
        { status: 400 }
      );
    }

    const { action, progressionMode } = parsed.data;
    switch (action) {
      case "pause":
        session.pause();
        break;
      case "resume":
        session.resume();
        break;
      case "next":
      case "reveal":
        session.nextStep();
        break;
      case "end_negotiation":
        session.endNegotiation();
        break;
      case "retry":
        session.retry();
        break;
      case "stop":
        session.stop();
        break;
      case "set_mode":
        if (progressionMode) {
          session.setProgressionMode(progressionMode);
        }
        break;
    }

    return NextResponse.json({ ok: true, snapshot: session.snapshot });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Control action failed" },
      { status: 500 }
    );
  }
}
