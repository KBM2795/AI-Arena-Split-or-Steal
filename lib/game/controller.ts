import type {
  ExperimentRecord,
  GameConfig,
  GamePhase,
  NegotiationMessage,
  PlayerConfig,
  PlayerId,
  PrivateStrategyEntry,
  PublicPlayerInfo,
  RoundResult,
  TokenUsage,
} from "@/types/game";
import {
  createSplitOrStealGraph,
  registerGraphHooks,
  unregisterGraphHooks,
} from "@/lib/graph/split-or-steal-graph";
import { gameEventBus } from "@/lib/events/event-bus";
import { createAgentMemoryStore } from "@/lib/memory/agent-memory";

export class GameStoppedError extends Error {
  constructor() {
    super("Game stopped by user");
    this.name = "GameStoppedError";
  }
}

export interface LiveGameSnapshot {
  gameId: string;
  phase: GamePhase;
  currentRound: number;
  totalRounds: number;
  prizePool: number;
  earningsA: number;
  earningsB: number;
  playerA: PublicPlayerInfo;
  playerB: PublicPlayerInfo;
  config: GameConfig;
  currentMessages: NegotiationMessage[];
  currentStrategiesA: PrivateStrategyEntry[];
  currentStrategiesB: PrivateStrategyEntry[];
  readyA: boolean;
  readyB: boolean;
  decisionLockedA: boolean;
  decisionLockedB: boolean;
  thinkingPlayer: PlayerId | null;
  rounds: RoundResult[];
  winner: PlayerId | "DRAW" | null;
  totalApiRequests: number;
  totalRetries: number;
  totalTokensA: TokenUsage;
  totalTokensB: TokenUsage;
  errorMessage: string | null;
  paused: boolean;
  waitingForStep:
    | "before_message"
    | "before_reveal"
    | "before_next_round"
    | null;
  roundStartedAt: number;
  pausedAccumulatedMs: number;
}

class GameSession {
  public readonly gameId: string;
  public snapshot: LiveGameSnapshot;
  private abortController = new AbortController();
  private pausedAt: number | null = null;
  private endNegotiationRequested = false;
  private stepResolvers: Array<() => void> = [];
  private resumeResolvers: Array<() => void> = [];
  private retryResolvers: Array<() => void> = [];
  private playerAWithKey: PlayerConfig;
  private playerBWithKey: PlayerConfig;
  private createdAt = Date.now();
  private errors: ExperimentRecord["errors"] = [];

  constructor(
    gameId: string,
    playerA: PlayerConfig,
    playerB: PlayerConfig,
    config: GameConfig
  ) {
    this.gameId = gameId;
    this.playerAWithKey = playerA;
    this.playerBWithKey = playerB;

    const toPublic = (p: PlayerConfig): PublicPlayerInfo => ({
      id: p.id,
      displayName: p.displayName,
      provider: p.provider,
      modelId: p.modelId,
      temperature: p.temperature,
      maxTokens: p.maxTokens,
    });

    this.snapshot = {
      gameId,
      phase: "initializing",
      currentRound: 0,
      totalRounds: config.totalRounds,
      prizePool: config.prizePoolPerRound,
      earningsA: 0,
      earningsB: 0,
      playerA: toPublic(playerA),
      playerB: toPublic(playerB),
      config,
      currentMessages: [],
      currentStrategiesA: [],
      currentStrategiesB: [],
      readyA: false,
      readyB: false,
      decisionLockedA: false,
      decisionLockedB: false,
      thinkingPlayer: null,
      rounds: [],
      winner: null,
      totalApiRequests: 0,
      totalRetries: 0,
      totalTokensA: { inputTokens: 0, outputTokens: 0, totalTokens: 0 },
      totalTokensB: { inputTokens: 0, outputTokens: 0, totalTokens: 0 },
      errorMessage: null,
      paused: false,
      waitingForStep: null,
      roundStartedAt: Date.now(),
      pausedAccumulatedMs: 0,
    };
  }

  public start(): void {
    gameEventBus.emit(this.gameId, "GAME_STARTED", this.snapshot);
    this.runGraph().catch((err) => {
      if (err instanceof GameStoppedError || this.abortController.signal.aborted) {
        this.snapshot.phase = "stopped";
        this.emitSync("GAME_STOPPED", { reason: "Stopped by user" });
        return;
      }
      const message = err instanceof Error ? err.message : String(err);
      this.snapshot.phase = "error";
      this.snapshot.errorMessage = message;
      this.snapshot.thinkingPlayer = null;
      this.errors.push({
        round: this.snapshot.currentRound,
        message,
        timestamp: Date.now(),
      });
      this.emitSync("ERROR", { message });
    });
  }

  private emitSync<T>(
    type: Parameters<typeof gameEventBus.emit>[1],
    payload: T
  ): void {
    gameEventBus.emit(this.gameId, type, payload);
  }

  private async waitIfPaused(): Promise<void> {
    if (this.abortController.signal.aborted) {
      throw new GameStoppedError();
    }
    if (!this.snapshot.paused) return;
    await new Promise<void>((resolve) => {
      this.resumeResolvers.push(resolve);
    });
    if (this.abortController.signal.aborted) {
      throw new GameStoppedError();
    }
  }

  private async waitForManualOrDelay(
    stage: "before_message" | "before_reveal" | "before_next_round"
  ): Promise<void> {
    await this.waitIfPaused();

    const { progressionMode, messageDelayMs, nextRoundDelayMs } =
      this.snapshot.config;

    if (progressionMode === "manual" || stage === "before_reveal") {
      // In automatic mode, auto-reveal after a short 900ms suspense beat;
      // in manual mode, wait for explicit Reveal Decisions click.
      if (progressionMode === "automatic" && stage === "before_reveal") {
        await this.interruptibleDelay(900);
        await this.waitIfPaused();
        return;
      }

      this.snapshot.waitingForStep = stage;
      this.emitSync("STATE_SYNC", this.snapshot);

      await new Promise<void>((resolve) => {
        this.stepResolvers.push(resolve);
      });
      this.snapshot.waitingForStep = null;
      await this.waitIfPaused();
      return;
    }

    const delay =
      stage === "before_message"
        ? this.snapshot.currentMessages.length > 0
          ? messageDelayMs
          : 0
        : nextRoundDelayMs;

    if (delay > 0) {
      await this.interruptibleDelay(delay);
      await this.waitIfPaused();
    }
  }

  private async interruptibleDelay(ms: number): Promise<void> {
    if (ms <= 0) return;
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, ms);
      const onAbort = () => {
        clearTimeout(timer);
        resolve();
      };
      this.abortController.signal.addEventListener("abort", onAbort, {
        once: true,
      });
    });
    if (this.abortController.signal.aborted) {
      throw new GameStoppedError();
    }
  }

  public pause(): void {
    if (this.snapshot.paused) return;
    this.snapshot.paused = true;
    this.pausedAt = Date.now();
    this.emitSync("GAME_PAUSED", { pausedAt: this.pausedAt });
    this.emitSync("STATE_SYNC", this.snapshot);
  }

  public resume(): void {
    if (!this.snapshot.paused) return;
    if (this.pausedAt) {
      this.snapshot.pausedAccumulatedMs += Date.now() - this.pausedAt;
      this.pausedAt = null;
    }
    this.snapshot.paused = false;
    const resolvers = this.resumeResolvers.splice(0);
    for (const r of resolvers) r();
    this.emitSync("GAME_RESUMED", {});
    this.emitSync("STATE_SYNC", this.snapshot);
  }

  public nextStep(): void {
    const resolvers = this.stepResolvers.splice(0);
    for (const r of resolvers) r();
  }

  public endNegotiation(): void {
    this.endNegotiationRequested = true;
    if (this.snapshot.paused) {
      this.resume();
    }
    this.nextStep();
  }

  public retry(): void {
    if (this.snapshot.phase !== "error") return;
    this.snapshot.errorMessage = null;
    this.snapshot.phase =
      this.snapshot.config.experimentalMode === "silent_battle" ||
      this.snapshot.decisionLockedA ||
      this.snapshot.decisionLockedB
        ? "deciding"
        : "negotiating";
    this.emitSync("STATE_SYNC", this.snapshot);
    const resolvers = this.retryResolvers.splice(0);
    for (const r of resolvers) r();
  }

  public setProgressionMode(mode: "automatic" | "manual"): void {
    this.snapshot.config.progressionMode = mode;
    if (mode === "automatic") {
      this.nextStep();
    }
    this.emitSync("STATE_SYNC", this.snapshot);
  }

  public stop(): void {
    this.abortController.abort();
    this.snapshot.phase = "stopped";
    this.snapshot.paused = false;
    this.snapshot.thinkingPlayer = null;
    this.snapshot.waitingForStep = null;
    for (const r of this.resumeResolvers.splice(0)) r();
    for (const r of this.stepResolvers.splice(0)) r();
    for (const r of this.retryResolvers.splice(0)) r();
    this.emitSync("GAME_STOPPED", { reason: "Stopped by user" });
    this.emitSync("STATE_SYNC", this.snapshot);
  }

  private async runGraph(): Promise<void> {
    registerGraphHooks(this.gameId, {
      onRoundStarted: (round, startingPlayer) => {
        this.endNegotiationRequested = false;
        this.snapshot.currentRound = round;
        this.snapshot.phase =
          this.snapshot.config.experimentalMode === "silent_battle"
            ? "deciding"
            : "negotiating";
        this.snapshot.currentMessages = [];
        this.snapshot.currentStrategiesA = [];
        this.snapshot.currentStrategiesB = [];
        this.snapshot.readyA = false;
        this.snapshot.readyB = false;
        this.snapshot.decisionLockedA = false;
        this.snapshot.decisionLockedB = false;
        this.snapshot.roundStartedAt = Date.now();
        this.snapshot.pausedAccumulatedMs = 0;

        this.emitSync("ROUND_STARTED", { round, startingPlayer });
      },
      onAgentThinking: (playerId, phase, round) => {
        this.snapshot.thinkingPlayer = playerId;
        this.emitSync("AGENT_THINKING", { playerId, phase, round });
      },
      onNegotiationMessage: (message, strategy) => {
        this.snapshot.thinkingPlayer = null;
        this.snapshot.currentMessages = [
          ...this.snapshot.currentMessages,
          message,
        ];
        if (message.playerId === "A") {
          this.snapshot.currentStrategiesA = [
            ...this.snapshot.currentStrategiesA,
            strategy,
          ];
          this.snapshot.readyA = message.readyToDecide;
        } else {
          this.snapshot.currentStrategiesB = [
            ...this.snapshot.currentStrategiesB,
            strategy,
          ];
          this.snapshot.readyB = message.readyToDecide;
        }
        this.emitSync("NEGOTIATION_MESSAGE", message);
        this.emitSync("PRIVATE_STRATEGY_UPDATED", strategy);
      },
      onAgentReady: (playerId, round) => {
        this.emitSync("AGENT_READY", { playerId, round });
      },
      onNegotiationEnded: (round, reason) => {
        this.snapshot.phase = "deciding";
        this.snapshot.thinkingPlayer = null;
        this.emitSync("NEGOTIATION_ENDED", { round, reason });
      },
      onDecisionLocked: (playerId, round) => {
        if (playerId === "A") this.snapshot.decisionLockedA = true;
        else this.snapshot.decisionLockedB = true;

        if (this.snapshot.decisionLockedA && this.snapshot.decisionLockedB) {
          this.snapshot.thinkingPlayer = null;
          this.snapshot.phase = "ready_to_reveal";
        }
        this.emitSync("DECISION_LOCKED", { playerId, round });
      },
      onDecisionsRevealed: (result) => {
        this.snapshot.phase = "revealing";
        this.snapshot.earningsA = result.cumulativeA;
        this.snapshot.earningsB = result.cumulativeB;
        this.snapshot.rounds = [...this.snapshot.rounds, result];
        this.emitSync("DECISIONS_REVEALED", result);
        this.emitSync("REWARDS_UPDATED", {
          round: result.round,
          rewardA: result.rewardA,
          rewardB: result.rewardB,
          cumulativeA: result.cumulativeA,
          cumulativeB: result.cumulativeB,
        });
      },
      onRoundCompleted: (result) => {
        this.snapshot.phase = "round_summary";
        this.emitSync("ROUND_COMPLETED", result);
      },
      onGameCompleted: (summary) => {
        this.snapshot.phase = "completed";
        this.snapshot.winner = summary.winner;
        const record: ExperimentRecord = {
          id: this.gameId,
          createdAt: this.createdAt,
          completedAt: Date.now(),
          playerA: this.snapshot.playerA,
          playerB: this.snapshot.playerB,
          config: this.snapshot.config,
          rounds: summary.rounds,
          finalEarningsA: summary.earningsA,
          finalEarningsB: summary.earningsB,
          winner: summary.winner,
          totalApiRequests: this.snapshot.totalApiRequests,
          totalRetries: this.snapshot.totalRetries,
          totalTokensA: this.snapshot.totalTokensA,
          totalTokensB: this.snapshot.totalTokensB,
          errors: this.errors,
          isMockRun:
            this.snapshot.playerA.provider === "mock" ||
            this.snapshot.playerB.provider === "mock",
        };
        this.emitSync("GAME_COMPLETED", record);
      },
      waitBeforeTurn: async (stage) => {
        await this.waitForManualOrDelay(stage);
      },
      shouldEndNegotiationEarly: () => this.endNegotiationRequested,
      getActiveNegotiationElapsedMs: (roundStartMs) => {
        const currentPaused = this.pausedAt ? Date.now() - this.pausedAt : 0;
        return (
          Date.now() -
          roundStartMs -
          this.snapshot.pausedAccumulatedMs -
          currentPaused
        );
      },
      getAbortSignal: () => this.abortController.signal,
      runWithRetry: async (playerId, phase, fn) => {
        while (true) {
          if (this.abortController.signal.aborted) {
            throw new GameStoppedError();
          }
          try {
            this.snapshot.thinkingPlayer = playerId;
            this.snapshot.errorMessage = null;
            this.emitSync("AGENT_THINKING", {
              playerId,
              phase,
              round: this.snapshot.currentRound,
            });
            return await fn();
          } catch (err) {
            if (
              err instanceof GameStoppedError ||
              this.abortController.signal.aborted
            ) {
              throw new GameStoppedError();
            }
            const message = err instanceof Error ? err.message : String(err);
            this.snapshot.phase = "error";
            this.snapshot.errorMessage = message;
            this.snapshot.thinkingPlayer = null;
            this.errors.push({
              round: this.snapshot.currentRound,
              playerId,
              message,
              timestamp: Date.now(),
            });
            this.emitSync("ERROR", { message, playerId });
            this.emitSync("STATE_SYNC", this.snapshot);

            await new Promise<void>((resolve) => {
              this.retryResolvers.push(resolve);
            });
          }
        }
      },
      incrementApiUsage: (playerId, usage, retries) => {
        this.snapshot.totalApiRequests += 1 + retries;
        this.snapshot.totalRetries += retries;

        if (
          this.snapshot.totalApiRequests >
          this.snapshot.config.maxTotalApiRequests
        ) {
          this.abortController.abort();
          throw new Error(
            `Exceeded maxTotalApiRequests (${this.snapshot.config.maxTotalApiRequests})`
          );
        }

        const bucket =
          playerId === "A"
            ? this.snapshot.totalTokensA
            : this.snapshot.totalTokensB;
        bucket.inputTokens += usage.inputTokens;
        bucket.outputTokens += usage.outputTokens;
        bucket.totalTokens += usage.totalTokens;
      },
    });

    try {
      const graph = createSplitOrStealGraph();
      await graph.invoke(
        {
          gameId: this.gameId,
          playerA: this.playerAWithKey,
          playerB: this.playerBWithKey,
          config: this.snapshot.config,
          currentRound: 0,
          startingPlayer: "A",
          currentTurnPlayer: "A",
          roundStartedAt: Date.now(),
          messages: [],
          privateStrategiesA: [],
          privateStrategiesB: [],
          readyA: false,
          readyB: false,
          negotiationEndReason: "",
          contextA: null,
          contextB: null,
          decisionA: null,
          decisionB: null,
          finalStrategyA: "",
          finalStrategyB: "",
          earningsA: 0,
          earningsB: 0,
          memoryA: createAgentMemoryStore("A"),
          memoryB: createAgentMemoryStore("B"),
          rounds: [],
          latestRoundResult: null,
          winner: null,
        },
        { recursionLimit: 200 }
      );
    } finally {
      unregisterGraphHooks(this.gameId);
    }
  }
}

const globalForSessions = globalThis as unknown as {
  __aiArenaSessions?: Map<string, GameSession>;
};

const sessions =
  globalForSessions.__aiArenaSessions ?? new Map<string, GameSession>();

if (process.env.NODE_ENV !== "production") {
  globalForSessions.__aiArenaSessions = sessions;
}

export function createAndStartGame(
  playerA: PlayerConfig,
  playerB: PlayerConfig,
  config: GameConfig
): GameSession {
  const gameId = `game_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const session = new GameSession(gameId, playerA, playerB, config);
  sessions.set(gameId, session);
  session.start();
  return session;
}

export function getGameSession(gameId: string): GameSession | undefined {
  return sessions.get(gameId);
}
