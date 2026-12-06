import { NextRequest } from "next/server";
import { gameEventBus } from "@/lib/events/event-bus";
import { getGameSession } from "@/lib/game/controller";
import type { SSEEvent } from "@/types/game";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ gameId: string }> }
) {
  const { gameId } = await context.params;
  const session = getGameSession(gameId);

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      const sendEvent = (evt: SSEEvent) => {
        try {
          const payload = `event: ${evt.type}\ndata: ${JSON.stringify(evt)}\n\n`;
          controller.enqueue(encoder.encode(payload));
        } catch {
          // Stream closed
        }
      };

      // Send immediate state sync on connection
      if (session) {
        sendEvent({
          id: `sync_${Date.now()}`,
          type: "STATE_SYNC",
          gameId,
          timestamp: Date.now(),
          payload: session.snapshot,
        });
      }

      const unsubscribe = gameEventBus.subscribe(gameId, sendEvent);

      const heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": keepalive\n\n"));
        } catch {
          clearInterval(heartbeat);
        }
      }, 15000);

      req.signal.addEventListener("abort", () => {
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // Ignore already closed
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
