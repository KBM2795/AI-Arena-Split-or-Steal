import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  GameConfigSchema,
  PlayerConfigSchema,
} from "@/lib/schemas/agent-response";
import { createAndStartGame } from "@/lib/game/controller";

const StartGameRequestSchema = z.object({
  playerA: PlayerConfigSchema,
  playerB: PlayerConfigSchema,
  config: GameConfigSchema,
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = StartGameRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid game configuration",
          details: parsed.error.issues.map((i) => i.message),
        },
        { status: 400 }
      );
    }

    const { playerA, playerB, config } = parsed.data;
    const session = createAndStartGame(playerA, playerB, config);

    return NextResponse.json({
      gameId: session.gameId,
      snapshot: session.snapshot,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to start game",
      },
      { status: 500 }
    );
  }
}
