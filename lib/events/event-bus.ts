import type { SSEEvent, SSEEventType } from "@/types/game";

type Listener = (event: SSEEvent) => void;

class GameEventBus {
  private listeners = new Map<string, Set<Listener>>();
  private history = new Map<string, SSEEvent[]>();
  private seq = 0;

  subscribe(gameId: string, listener: Listener): () => void {
    if (!this.listeners.has(gameId)) {
      this.listeners.set(gameId, new Set());
    }
    this.listeners.get(gameId)!.add(listener);

    return () => {
      const set = this.listeners.get(gameId);
      if (set) {
        set.delete(listener);
        if (set.size === 0) {
          this.listeners.delete(gameId);
        }
      }
    };
  }

  emit<T>(gameId: string, type: SSEEventType, payload: T): SSEEvent<T> {
    const event: SSEEvent<T> = {
      id: `evt_${Date.now()}_${++this.seq}`,
      type,
      gameId,
      timestamp: Date.now(),
      payload,
    };

    const hist = this.history.get(gameId) ?? [];
    hist.push(event);
    if (hist.length > 300) {
      hist.shift();
    }
    this.history.set(gameId, hist);

    const set = this.listeners.get(gameId);
    if (set) {
      for (const listener of set) {
        try {
          listener(event);
        } catch {
          // Ignore broken client stream listeners
        }
      }
    }

    return event;
  }

  getHistory(gameId: string): SSEEvent[] {
    return this.history.get(gameId) ?? [];
  }

  clear(gameId: string): void {
    this.listeners.delete(gameId);
    this.history.delete(gameId);
  }
}

const globalForBus = globalThis as unknown as {
  __aiArenaEventBus?: GameEventBus;
};

export const gameEventBus =
  globalForBus.__aiArenaEventBus ?? new GameEventBus();

if (process.env.NODE_ENV !== "production") {
  globalForBus.__aiArenaEventBus = gameEventBus;
}
