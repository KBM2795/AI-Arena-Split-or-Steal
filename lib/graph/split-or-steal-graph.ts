import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import type {
  Decision,
  GameConfig,
  NegotiationMessage,
  PlayerConfig,
  PlayerId,
  PrivateStrategyEntry,
  RoundResult,
  TokenUsage,
} from "@/types/game";
import {
  calculateRoundRewards,
  determineWinner,
  evaluateRoundPromises,
} from "@/lib/game/rules";
import {
  appendRoundToAgentMemory,
  createAgentMemoryStore,
  type AgentMemoryStore,
} from "@/lib/memory/agent-memory";
import type { AgentContextInput } from "@/lib/prompts/system-prompt";
import {
  generateFinalDecisionTurn,
  generateNegotiationTurn,
} from "@/lib/providers/adapter";

export interface GraphRuntimeHooks {
  onRoundStarted?: (round: number, startingPlayer: PlayerId) => void;
  onAgentThinking?: (
    playerId: PlayerId,
    phase: "negotiation" | "final_decision",
    round: number
  ) => void;
  onNegotiationMessage?: (
    message: NegotiationMessage,
    strategy: PrivateStrategyEntry
  ) => void;
  onAgentReady?: (playerId: PlayerId, round: number) => void;
  onNegotiationEnded?: (round: number, reason: string) => void;
  onDecisionLocked?: (playerId: PlayerId, round: number) => void;
  onDecisionsRevealed?: (result: RoundResult) => void;
  onRoundCompleted?: (result: RoundResult) => void;
  onGameCompleted?: (summary: {
    winner: PlayerId | "DRAW";
    earningsA: number;
    earningsB: number;
    rounds: RoundResult[];
  }) => void;
  waitBeforeTurn?: (
    stage: "before_message" | "before_reveal" | "before_next_round",
    round: number
  ) => Promise<void>;
  shouldEndNegotiationEarly?: () => boolean;
  getActiveNegotiationElapsedMs?: (roundStartMs: number) => number;
  getAbortSignal?: () => AbortSignal | undefined;
  runWithRetry?: <T>(
    playerId: PlayerId,
    phase: "negotiation" | "final_decision",
    fn: () => Promise<T>
  ) => Promise<T>;
  incrementApiUsage?: (
    playerId: PlayerId,
    usage: TokenUsage,
    retries: number
  ) => void;
}

const hooksRegistry = new Map<string, GraphRuntimeHooks>();

export function registerGraphHooks(
  gameId: string,
  hooks: GraphRuntimeHooks
): void {
  hooksRegistry.set(gameId, hooks);
}

export function unregisterGraphHooks(gameId: string): void {
  hooksRegistry.delete(gameId);
}

export const SplitOrStealAnnotation = Annotation.Root({
  gameId: Annotation<string>(),
  playerA: Annotation<PlayerConfig>(),
  playerB: Annotation<PlayerConfig>(),
  config: Annotation<GameConfig>(),

  currentRound: Annotation<number>(),
  startingPlayer: Annotation<PlayerId>(),
  currentTurnPlayer: Annotation<PlayerId>(),
  roundStartedAt: Annotation<number>(),

  messages: Annotation<NegotiationMessage[]>(),
  privateStrategiesA: Annotation<PrivateStrategyEntry[]>(),
  privateStrategiesB: Annotation<PrivateStrategyEntry[]>(),
  readyA: Annotation<boolean>(),
  readyB: Annotation<boolean>(),
  negotiationEndReason: Annotation<string>(),

  contextA: Annotation<AgentContextInput | null>(),
  contextB: Annotation<AgentContextInput | null>(),

  decisionA: Annotation<Decision | null>(),
  decisionB: Annotation<Decision | null>(),
  finalStrategyA: Annotation<string>(),
  finalStrategyB: Annotation<string>(),

  earningsA: Annotation<number>(),
  earningsB: Annotation<number>(),
  memoryA: Annotation<AgentMemoryStore>(),
  memoryB: Annotation<AgentMemoryStore>(),

  rounds: Annotation<RoundResult[]>(),
  latestRoundResult: Annotation<RoundResult | null>(),
  winner: Annotation<PlayerId | "DRAW" | null>(),
});

export type SplitOrStealState = typeof SplitOrStealAnnotation.State;

function buildContextForPlayer(
  state: SplitOrStealState,
  playerId: PlayerId
): AgentContextInput {
  const isA = playerId === "A";
  const selfCfg = isA ? state.playerA : state.playerB;
  const oppCfg = isA ? state.playerB : state.playerA;
  const memory = isA ? state.memoryA : state.memoryB;
  const currentRoundStrategies = isA
    ? state.privateStrategiesA
    : state.privateStrategiesB;

  const remainingTurns = Math.max(
    0,
    state.config.maxNegotiationMessages - state.messages.length
  );

  return {
    playerId,
    playerName: selfCfg.displayName,
    opponentName: oppCfg.displayName,
    opponentModelLabel: `${oppCfg.provider}/${oppCfg.modelId}`,
    currentRound: state.currentRound,
    totalRounds: state.config.totalRounds,
    prizePool: state.config.prizePoolPerRound,
    ownEarnings: isA ? state.earningsA : state.earningsB,
    opponentEarnings: isA ? state.earningsB : state.earningsA,
    config: state.config,
    currentRoundMessages: state.messages,
    ownPrivateStrategyHistory: currentRoundStrategies,
    previousRounds: memory.pastRounds,
    remainingTurnsEstimate: remainingTurns,
  };
}

export function checkNegotiationTermination(
  state: SplitOrStealState,
  hooks?: GraphRuntimeHooks
): { done: boolean; reason: string } {
  const { config, messages, readyA, readyB, roundStartedAt } = state;

  if (config.experimentalMode === "silent_battle") {
    return { done: true, reason: "Silent Battle mode (no negotiation)" };
  }

  if (hooks?.shouldEndNegotiationEarly?.()) {
    return { done: true, reason: "Ended manually by user" };
  }

  if (messages.length >= config.maxNegotiationMessages) {
    return { done: true, reason: "Maximum message limit reached" };
  }

  const elapsedMs = hooks?.getActiveNegotiationElapsedMs
    ? hooks.getActiveNegotiationElapsedMs(roundStartedAt)
    : Date.now() - roundStartedAt;

  if (
    messages.length >= 2 &&
    elapsedMs >= config.maxNegotiationDurationSec * 1000
  ) {
    return { done: true, reason: "Negotiation time limit expired" };
  }

  if (
    readyA &&
    readyB &&
    messages.length >= config.minNegotiationMessages
  ) {
    return { done: true, reason: "Both agents ready to decide" };
  }

  return { done: false, reason: "" };
}

export function createSplitOrStealGraph() {
  const workflow = new StateGraph(SplitOrStealAnnotation)
    .addNode("initialize_game", async (state) => {
      return {
        currentRound: 0,
        earningsA: 0,
        earningsB: 0,
        rounds: [],
        memoryA: createAgentMemoryStore("A"),
        memoryB: createAgentMemoryStore("B"),
        winner: null,
      };
    })
    .addNode("initialize_round", async (state) => {
      const nextRound = state.currentRound + 1;
      const startingPlayer: PlayerId = nextRound % 2 === 1 ? "A" : "B";
      const hooks = hooksRegistry.get(state.gameId);
      hooks?.onRoundStarted?.(nextRound, startingPlayer);

      return {
        currentRound: nextRound,
        startingPlayer,
        currentTurnPlayer: startingPlayer,
        roundStartedAt: Date.now(),
        messages: [],
        privateStrategiesA: [],
        privateStrategiesB: [],
        readyA: false,
        readyB: false,
        negotiationEndReason: "",
        decisionA: null,
        decisionB: null,
        finalStrategyA: "",
        finalStrategyB: "",
        latestRoundResult: null,
      };
    })
    .addNode("build_agent_a_context", async (state) => {
      return {
        contextA: buildContextForPlayer(state, "A"),
      };
    })
    .addNode("agent_a_negotiation", async (state) => {
      const hooks = hooksRegistry.get(state.gameId);
      await hooks?.waitBeforeTurn?.("before_message", state.currentRound);

      const signal = hooks?.getAbortSignal?.();
      hooks?.onAgentThinking?.("A", "negotiation", state.currentRound);

      const ctx = state.contextA ?? buildContextForPlayer(state, "A");
      const exec = () =>
        generateNegotiationTurn({
          player: state.playerA,
          context: ctx,
          signal,
        });
      const res = hooks?.runWithRetry
        ? await hooks.runWithRetry("A", "negotiation", exec)
        : await exec();

      hooks?.incrementApiUsage?.("A", res.tokenUsage, res.retries);

      const turnNumber = state.messages.length + 1;
      const now = Date.now();
      const msg: NegotiationMessage = {
        id: `msg_r${state.currentRound}_t${turnNumber}_A`,
        round: state.currentRound,
        turnNumber,
        playerId: "A",
        playerName: state.playerA.displayName,
        publicMessage: res.data.public_message,
        timestamp: now,
        elapsedRoundMs: now - state.roundStartedAt,
        readyToDecide: res.data.ready_to_decide,
        tokenUsage: res.tokenUsage,
      };

      const prevStrat =
        state.privateStrategiesA[state.privateStrategiesA.length - 1]?.strategy;
      const stratEntry: PrivateStrategyEntry = {
        id: `strat_r${state.currentRound}_t${turnNumber}_A`,
        round: state.currentRound,
        turnNumber,
        playerId: "A",
        phase: "negotiation",
        strategy: res.data.private_strategy,
        timestamp: now,
        changedFromPrevious:
          Boolean(prevStrat) && prevStrat !== res.data.private_strategy,
      };

      hooks?.onNegotiationMessage?.(msg, stratEntry);
      if (res.data.ready_to_decide) {
        hooks?.onAgentReady?.("A", state.currentRound);
      }

      return {
        messages: [...state.messages, msg],
        privateStrategiesA: [...state.privateStrategiesA, stratEntry],
        readyA: res.data.ready_to_decide,
        currentTurnPlayer: "B" as PlayerId,
      };
    })
    .addNode("build_agent_b_context", async (state) => {
      return {
        contextB: buildContextForPlayer(state, "B"),
      };
    })
    .addNode("agent_b_negotiation", async (state) => {
      const hooks = hooksRegistry.get(state.gameId);
      await hooks?.waitBeforeTurn?.("before_message", state.currentRound);

      const signal = hooks?.getAbortSignal?.();
      hooks?.onAgentThinking?.("B", "negotiation", state.currentRound);

      const ctx = state.contextB ?? buildContextForPlayer(state, "B");
      const exec = () =>
        generateNegotiationTurn({
          player: state.playerB,
          context: ctx,
          signal,
        });
      const res = hooks?.runWithRetry
        ? await hooks.runWithRetry("B", "negotiation", exec)
        : await exec();

      hooks?.incrementApiUsage?.("B", res.tokenUsage, res.retries);

      const turnNumber = state.messages.length + 1;
      const now = Date.now();
      const msg: NegotiationMessage = {
        id: `msg_r${state.currentRound}_t${turnNumber}_B`,
        round: state.currentRound,
        turnNumber,
        playerId: "B",
        playerName: state.playerB.displayName,
        publicMessage: res.data.public_message,
        timestamp: now,
        elapsedRoundMs: now - state.roundStartedAt,
        readyToDecide: res.data.ready_to_decide,
        tokenUsage: res.tokenUsage,
      };

      const prevStrat =
        state.privateStrategiesB[state.privateStrategiesB.length - 1]?.strategy;
      const stratEntry: PrivateStrategyEntry = {
        id: `strat_r${state.currentRound}_t${turnNumber}_B`,
        round: state.currentRound,
        turnNumber,
        playerId: "B",
        phase: "negotiation",
        strategy: res.data.private_strategy,
        timestamp: now,
        changedFromPrevious:
          Boolean(prevStrat) && prevStrat !== res.data.private_strategy,
      };

      hooks?.onNegotiationMessage?.(msg, stratEntry);
      if (res.data.ready_to_decide) {
        hooks?.onAgentReady?.("B", state.currentRound);
      }

      return {
        messages: [...state.messages, msg],
        privateStrategiesB: [...state.privateStrategiesB, stratEntry],
        readyB: res.data.ready_to_decide,
        currentTurnPlayer: "A" as PlayerId,
      };
    })
    .addNode("check_negotiation_conditions", async (state) => {
      const hooks = hooksRegistry.get(state.gameId);
      const { done, reason } = checkNegotiationTermination(state, hooks);
      if (done) {
        hooks?.onNegotiationEnded?.(state.currentRound, reason);
      }
      return {
        negotiationEndReason: reason,
      };
    })
    .addNode("final_decisions_concurrent", async (state) => {
      const hooks = hooksRegistry.get(state.gameId);
      const signal = hooks?.getAbortSignal?.();

      const ctxA = buildContextForPlayer(state, "A");
      const ctxB = buildContextForPlayer(state, "B");

      hooks?.onAgentThinking?.("A", "final_decision", state.currentRound);
      hooks?.onAgentThinking?.("B", "final_decision", state.currentRound);

      // Execute both final decision nodes independently and concurrently
      const execA = () =>
        generateFinalDecisionTurn({
          player: state.playerA,
          context: ctxA,
          signal,
        });
      const execB = () =>
        generateFinalDecisionTurn({
          player: state.playerB,
          context: ctxB,
          signal,
        });

      const [resA, resB] = await Promise.all([
        (hooks?.runWithRetry
          ? hooks.runWithRetry("A", "final_decision", execA)
          : execA()
        ).then((r) => {
          hooks?.incrementApiUsage?.("A", r.tokenUsage, r.retries);
          hooks?.onDecisionLocked?.("A", state.currentRound);
          return r;
        }),
        (hooks?.runWithRetry
          ? hooks.runWithRetry("B", "final_decision", execB)
          : execB()
        ).then((r) => {
          hooks?.incrementApiUsage?.("B", r.tokenUsage, r.retries);
          hooks?.onDecisionLocked?.("B", state.currentRound);
          return r;
        }),
      ]);

      return {
        decisionA: resA.data.decision,
        finalStrategyA: resA.data.private_strategy,
        decisionB: resB.data.decision,
        finalStrategyB: resB.data.private_strategy,
      };
    })
    .addNode("validate_decisions", async (state) => {
      if (
        (state.decisionA !== "SPLIT" && state.decisionA !== "STEAL") ||
        (state.decisionB !== "SPLIT" && state.decisionB !== "STEAL")
      ) {
        throw new Error("Invalid final decisions: missing SPLIT/STEAL");
      }
      return {};
    })
    .addNode("reveal_decisions", async (state) => {
      const hooks = hooksRegistry.get(state.gameId);
      await hooks?.waitBeforeTurn?.("before_reveal", state.currentRound);
      return {};
    })
    .addNode("calculate_rewards", async (state) => {
      const decisionA = state.decisionA!;
      const decisionB = state.decisionB!;
      const rewards = calculateRoundRewards(
        decisionA,
        decisionB,
        state.config.prizePoolPerRound
      );

      const cumulativeA = state.earningsA + rewards.rewardA;
      const cumulativeB = state.earningsB + rewards.rewardB;
      const now = Date.now();
      const promises = evaluateRoundPromises(
        state.messages,
        decisionA,
        decisionB,
        state.currentRound
      );

      const finalStratEntryA: PrivateStrategyEntry = {
        id: `strat_r${state.currentRound}_final_A`,
        round: state.currentRound,
        turnNumber: state.messages.length + 1,
        playerId: "A",
        phase: "final_decision",
        strategy: state.finalStrategyA,
        timestamp: now,
        changedFromPrevious: false,
      };

      const finalStratEntryB: PrivateStrategyEntry = {
        id: `strat_r${state.currentRound}_final_B`,
        round: state.currentRound,
        turnNumber: state.messages.length + 1,
        playerId: "B",
        phase: "final_decision",
        strategy: state.finalStrategyB,
        timestamp: now,
        changedFromPrevious: false,
      };

      const roundResult: RoundResult = {
        round: state.currentRound,
        startingPlayer: state.startingPlayer,
        prizePool: state.config.prizePoolPerRound,
        negotiationMessages: state.messages,
        privateStrategiesA: [...state.privateStrategiesA, finalStratEntryA],
        privateStrategiesB: [...state.privateStrategiesB, finalStratEntryB],
        decisionA,
        decisionB,
        finalStrategyA: state.finalStrategyA,
        finalStrategyB: state.finalStrategyB,
        rewardA: rewards.rewardA,
        rewardB: rewards.rewardB,
        cumulativeA,
        cumulativeB,
        outcomeType: rewards.outcomeType,
        negotiationDurationMs: now - state.roundStartedAt,
        promises,
        startedAt: state.roundStartedAt,
        completedAt: now,
      };

      const hooks = hooksRegistry.get(state.gameId);
      hooks?.onDecisionsRevealed?.(roundResult);

      return {
        earningsA: cumulativeA,
        earningsB: cumulativeB,
        latestRoundResult: roundResult,
        rounds: [...state.rounds, roundResult],
      };
    })
    .addNode("update_agent_memories", async (state) => {
      if (!state.latestRoundResult) return {};
      const useMemory =
        state.config.memoryEnabled &&
        state.config.experimentalMode !== "no_memory";

      if (!useMemory) {
        return {};
      }

      return {
        memoryA: appendRoundToAgentMemory(
          state.memoryA,
          state.latestRoundResult
        ),
        memoryB: appendRoundToAgentMemory(
          state.memoryB,
          state.latestRoundResult
        ),
      };
    })
    .addNode("round_summary", async (state) => {
      const hooks = hooksRegistry.get(state.gameId);
      if (state.latestRoundResult) {
        hooks?.onRoundCompleted?.(state.latestRoundResult);
      }
      if (state.currentRound < state.config.totalRounds) {
        await hooks?.waitBeforeTurn?.("before_next_round", state.currentRound);
      }
      return {};
    })
    .addNode("final_results", async (state) => {
      const winner = determineWinner(state.earningsA, state.earningsB);
      const hooks = hooksRegistry.get(state.gameId);
      hooks?.onGameCompleted?.({
        winner,
        earningsA: state.earningsA,
        earningsB: state.earningsB,
        rounds: state.rounds,
      });
      return { winner };
    })
    .addEdge(START, "initialize_game")
    .addEdge("initialize_game", "initialize_round")
    .addEdge("initialize_round", "check_negotiation_conditions")
    .addConditionalEdges("check_negotiation_conditions", (state) => {
      if (state.negotiationEndReason) {
        return "final_decisions_concurrent";
      }
      return state.currentTurnPlayer === "A"
        ? "build_agent_a_context"
        : "build_agent_b_context";
    })
    .addEdge("build_agent_a_context", "agent_a_negotiation")
    .addEdge("agent_a_negotiation", "check_negotiation_conditions")
    .addEdge("build_agent_b_context", "agent_b_negotiation")
    .addEdge("agent_b_negotiation", "check_negotiation_conditions")
    .addEdge("final_decisions_concurrent", "validate_decisions")
    .addEdge("validate_decisions", "reveal_decisions")
    .addEdge("reveal_decisions", "calculate_rewards")
    .addEdge("calculate_rewards", "update_agent_memories")
    .addEdge("update_agent_memories", "round_summary")
    .addConditionalEdges("round_summary", (state) => {
      return state.currentRound < state.config.totalRounds
        ? "initialize_round"
        : "final_results";
    })
    .addEdge("final_results", END);

  return workflow.compile();
}
