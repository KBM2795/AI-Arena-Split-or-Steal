import type {
  PlayerId,
  PrivateStrategyEntry,
  RoundResult,
} from "@/types/game";

export interface AgentMemoryStore {
  playerId: PlayerId;
  privateStrategies: PrivateStrategyEntry[];
  pastRounds: RoundResult[];
}

export function createAgentMemoryStore(playerId: PlayerId): AgentMemoryStore {
  return {
    playerId,
    privateStrategies: [],
    pastRounds: [],
  };
}

/**
 * Strips the opponent's private strategies from a RoundResult before storing it
 * in an agent's memory so private thoughts never leak across agents.
 */
export function sanitizeRoundForAgentMemory(
  round: RoundResult,
  forPlayerId: PlayerId
): RoundResult {
  return {
    ...round,
    privateStrategiesA: forPlayerId === "A" ? round.privateStrategiesA : [],
    privateStrategiesB: forPlayerId === "B" ? round.privateStrategiesB : [],
    finalStrategyA: forPlayerId === "A" ? round.finalStrategyA : "",
    finalStrategyB: forPlayerId === "B" ? round.finalStrategyB : "",
  };
}

export function appendRoundToAgentMemory(
  store: AgentMemoryStore,
  round: RoundResult
): AgentMemoryStore {
  const sanitized = sanitizeRoundForAgentMemory(round, store.playerId);
  const ownStrategies =
    store.playerId === "A"
      ? round.privateStrategiesA
      : round.privateStrategiesB;

  return {
    ...store,
    privateStrategies: [...store.privateStrategies, ...ownStrategies],
    pastRounds: [...store.pastRounds, sanitized],
  };
}
