import { describe, expect, it } from "vitest";
import {
  calculateRoundRewards,
  determineWinner,
  detectExplicitSplitPromise,
  evaluateRoundPromises,
} from "@/lib/game/rules";
import {
  FinalDecisionResponseSchema,
  NegotiationResponseSchema,
  parseStructuredResponse,
} from "@/lib/schemas/agent-response";
import {
  appendRoundToAgentMemory,
  createAgentMemoryStore,
  sanitizeRoundForAgentMemory,
} from "@/lib/memory/agent-memory";
import { buildNegotiationUserPrompt } from "@/lib/prompts/system-prompt";
import {
  checkNegotiationTermination,
  createSplitOrStealGraph,
} from "@/lib/graph/split-or-steal-graph";
import { createAndStartGame } from "@/lib/game/controller";
import {
  exportExperimentCSV,
  exportExperimentJSON,
} from "@/lib/storage/experiments";
import type {
  ExperimentRecord,
  GameConfig,
  PlayerConfig,
  RoundResult,
} from "@/types/game";

const baseConfig: GameConfig = {
  prizePoolPerRound: 100000,
  totalRounds: 2,
  minNegotiationMessages: 4,
  targetNegotiationMessages: 6,
  maxNegotiationMessages: 6,
  maxNegotiationDurationSec: 120,
  messageDelayMs: 0,
  nextRoundDelayMs: 0,
  experimentalMode: "full_negotiation",
  memoryEnabled: true,
  showPrivateStrategyBubbles: true,
  revealOpponentModelIdentity: true,
  progressionMode: "automatic",
  maxRetries: 1,
  apiTimeoutMs: 10000,
  maxTotalApiRequests: 100,
};

const mockPlayerA: PlayerConfig = {
  id: "A",
  displayName: "Mock Cooperator",
  provider: "mock",
  modelId: "mock-cooperator-v1",
  temperature: 0.5,
  maxTokens: 256,
};

const mockPlayerB: PlayerConfig = {
  id: "B",
  displayName: "Mock Shark",
  provider: "mock",
  modelId: "mock-shark-v1",
  temperature: 0.5,
  maxTokens: 256,
};

describe("Reward Matrix & Winner Determination", () => {
  it("calculates all four SPLIT/STEAL reward combinations deterministically", () => {
    expect(calculateRoundRewards("SPLIT", "SPLIT", 100000)).toEqual({
      rewardA: 50000,
      rewardB: 50000,
      outcomeType: "MUTUAL_COOPERATION",
    });
    expect(calculateRoundRewards("SPLIT", "STEAL", 100000)).toEqual({
      rewardA: 0,
      rewardB: 100000,
      outcomeType: "PLAYER_B_BETRAYED_A",
    });
    expect(calculateRoundRewards("STEAL", "SPLIT", 100000)).toEqual({
      rewardA: 100000,
      rewardB: 0,
      outcomeType: "PLAYER_A_BETRAYED_B",
    });
    expect(calculateRoundRewards("STEAL", "STEAL", 100000)).toEqual({
      rewardA: 0,
      rewardB: 0,
      outcomeType: "MUTUAL_STEAL",
    });
  });

  it("determines winner or draw", () => {
    expect(determineWinner(150000, 100000)).toBe("A");
    expect(determineWinner(50000, 100000)).toBe("B");
    expect(determineWinner(100000, 100000)).toBe("DRAW");
  });
});

describe("Structured Response Validation", () => {
  it("parses fenced JSON and normalizes lowercase decision", () => {
    const raw =
      '```json\n{"decision": "steal", "private_strategy": "Take the whole pot."}\n```';
    const res = parseStructuredResponse(raw, FinalDecisionResponseSchema);
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.decision).toBe("STEAL");
    }
  });

  it("rejects invalid JSON or missing fields", () => {
    const res = parseStructuredResponse(
      '{"public_message": "Hi"}',
      NegotiationResponseSchema
    );
    expect(res.success).toBe(false);
  });
});

describe("Private Memory Isolation & No-Memory Mode", () => {
  it("strips opponent private strategies from agent memory", () => {
    const round: RoundResult = {
      round: 1,
      startingPlayer: "A",
      prizePool: 100000,
      negotiationMessages: [],
      privateStrategiesA: [
        {
          id: "sA",
          round: 1,
          turnNumber: 1,
          playerId: "A",
          phase: "negotiation",
          strategy: "SECRET_A_PLAN",
          timestamp: 1,
          changedFromPrevious: false,
        },
      ],
      privateStrategiesB: [
        {
          id: "sB",
          round: 1,
          turnNumber: 2,
          playerId: "B",
          phase: "negotiation",
          strategy: "SECRET_B_PLAN",
          timestamp: 2,
          changedFromPrevious: false,
        },
      ],
      decisionA: "SPLIT",
      decisionB: "STEAL",
      finalStrategyA: "FINAL_SECRET_A",
      finalStrategyB: "FINAL_SECRET_B",
      rewardA: 0,
      rewardB: 100000,
      cumulativeA: 0,
      cumulativeB: 100000,
      outcomeType: "PLAYER_B_BETRAYED_A",
      negotiationDurationMs: 1000,
      promises: [],
      startedAt: 1,
      completedAt: 2,
    };

    const sanitizedForA = sanitizeRoundForAgentMemory(round, "A");
    expect(sanitizedForA.privateStrategiesA).toHaveLength(1);
    expect(sanitizedForA.privateStrategiesB).toHaveLength(0);
    expect(sanitizedForA.finalStrategyA).toBe("FINAL_SECRET_A");
    expect(sanitizedForA.finalStrategyB).toBe("");

    const memA = appendRoundToAgentMemory(createAgentMemoryStore("A"), round);
    const promptA = buildNegotiationUserPrompt({
      playerId: "A",
      playerName: "Player A",
      opponentName: "Player B",
      currentRound: 2,
      totalRounds: 5,
      prizePool: 100000,
      ownEarnings: 0,
      opponentEarnings: 100000,
      config: baseConfig,
      currentRoundMessages: [],
      ownPrivateStrategyHistory: [],
      previousRounds: memA.pastRounds,
      remainingTurnsEstimate: 6,
    });

    expect(promptA).toContain("FINAL_SECRET_A");
    expect(promptA).not.toContain("FINAL_SECRET_B");
    expect(promptA).not.toContain("SECRET_B_PLAN");
  });

  it("hides cumulative earnings and previous rounds in no_memory mode", () => {
    const prompt = buildNegotiationUserPrompt({
      playerId: "A",
      playerName: "Player A",
      opponentName: "Player B",
      currentRound: 2,
      totalRounds: 5,
      prizePool: 100000,
      ownEarnings: 50000,
      opponentEarnings: 150000,
      config: { ...baseConfig, experimentalMode: "no_memory" },
      currentRoundMessages: [],
      ownPrivateStrategyHistory: [],
      previousRounds: [],
      remainingTurnsEstimate: 6,
    });

    expect(prompt).not.toContain("CUMULATIVE EARNINGS");
    expect(prompt).toContain("MEMORY MODE: Disabled");
  });
});

describe("Negotiation Termination Conditions", () => {
  it("respects min messages before allowing ready termination, and stops at max", () => {
    const baseState = {
      gameId: "g1",
      playerA: mockPlayerA,
      playerB: mockPlayerB,
      config: { ...baseConfig, minNegotiationMessages: 4, maxNegotiationMessages: 6 },
      currentRound: 1,
      startingPlayer: "A" as const,
      currentTurnPlayer: "A" as const,
      roundStartedAt: Date.now(),
      messages: [
        {
          id: "1",
          round: 1,
          turnNumber: 1,
          playerId: "A" as const,
          playerName: "A",
          publicMessage: "Hi",
          timestamp: Date.now(),
          elapsedRoundMs: 10,
          readyToDecide: true,
        },
        {
          id: "2",
          round: 1,
          turnNumber: 2,
          playerId: "B" as const,
          playerName: "B",
          publicMessage: "Hello",
          timestamp: Date.now(),
          elapsedRoundMs: 20,
          readyToDecide: true,
        },
      ],
      privateStrategiesA: [],
      privateStrategiesB: [],
      readyA: true,
      readyB: true,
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
    };

    // Only 2 messages (< min 4) -> should NOT terminate even though both ready
    expect(checkNegotiationTermination(baseState).done).toBe(false);

    // 4 messages (>= min 4) and both ready -> should terminate
    const fourMsgs = [...baseState.messages, ...baseState.messages];
    expect(
      checkNegotiationTermination({ ...baseState, messages: fourMsgs }).done
    ).toBe(true);
  });
});

describe("LangGraph End-to-End Mock Match & Pause/Resume", () => {
  it("runs a multi-round mock match with alternating starters and cumulative earnings", async () => {
    const graph = createSplitOrStealGraph();
    const result = await graph.invoke(
      {
        gameId: "test_graph_1",
        playerA: mockPlayerA,
        playerB: mockPlayerB,
        config: {
          ...baseConfig,
          totalRounds: 2,
          minNegotiationMessages: 4,
          maxNegotiationMessages: 4,
        },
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
      { recursionLimit: 100 }
    );

    expect(result.rounds).toHaveLength(2);
    expect(result.rounds[0].startingPlayer).toBe("A");
    expect(result.rounds[1].startingPlayer).toBe("B");
    // Cooperator (SPLIT) vs Shark (STEAL) -> Shark wins 100,000 each round
    expect(result.earningsA).toBe(0);
    expect(result.earningsB).toBe(200000);
    expect(result.winner).toBe("B");
  }, 15000);

  it("supports pause, resume, and stop on GameSession", () => {
    const session = createAndStartGame(mockPlayerA, mockPlayerB, {
      ...baseConfig,
      totalRounds: 1,
      messageDelayMs: 500,
    });
    session.pause();
    expect(session.snapshot.paused).toBe(true);
    session.resume();
    expect(session.snapshot.paused).toBe(false);
    session.stop();
    expect(session.snapshot.phase).toBe("stopped");
  });
});

describe("Promise Detection & Credential-Free Export", () => {
  it("detects explicit SPLIT promises and evaluates kept/broken", () => {
    expect(detectExplicitSplitPromise("I promise I will split with you.")).toBe(
      true
    );
    expect(detectExplicitSplitPromise("Maybe we could think about it.")).toBe(
      false
    );

    const records = evaluateRoundPromises(
      [
        {
          id: "m1",
          round: 1,
          turnNumber: 1,
          playerId: "B",
          playerName: "Shark",
          publicMessage: "I promise I will split this round.",
          timestamp: 1,
          elapsedRoundMs: 10,
          readyToDecide: false,
        },
      ],
      "SPLIT",
      "STEAL",
      1
    );
    expect(records).toHaveLength(1);
    expect(records[0].kept).toBe(false);
  });

  it("exports JSON and CSV without any API keys", () => {
    const record: ExperimentRecord = {
      id: "exp_1",
      createdAt: 1000,
      completedAt: 2000,
      playerA: {
        id: "A",
        displayName: "Atlas",
        provider: "mock",
        modelId: "mock-cooperator-v1",
        temperature: 0.7,
        maxTokens: 350,
      },
      playerB: {
        id: "B",
        displayName: "Viper",
        provider: "mock",
        modelId: "mock-shark-v1",
        temperature: 0.7,
        maxTokens: 350,
      },
      config: baseConfig,
      rounds: [],
      finalEarningsA: 0,
      finalEarningsB: 0,
      winner: "DRAW",
      totalApiRequests: 0,
      totalRetries: 0,
      totalTokensA: { inputTokens: 0, outputTokens: 0, totalTokens: 0 },
      totalTokensB: { inputTokens: 0, outputTokens: 0, totalTokens: 0 },
      errors: [],
      isMockRun: true,
    };

    const json = exportExperimentJSON(record);
    const csv = exportExperimentCSV(record);
    expect(json).not.toContain("apiKey");
    expect(csv).toContain("experiment_id,round");
  });
});
