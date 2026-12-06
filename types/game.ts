export type AIProviderId =
  | "openai"
  | "anthropic"
  | "google"
  | "deepseek"
  | "openrouter"
  | "mock";

export type Decision = "SPLIT" | "STEAL";

export type ExperimentalMode =
  | "full_negotiation"
  | "silent_battle"
  | "no_memory";

export type ProgressionMode = "automatic" | "manual";

export type PlayerId = "A" | "B";

export type GamePhase =
  | "setup"
  | "initializing"
  | "negotiating"
  | "deciding"
  | "ready_to_reveal"
  | "revealing"
  | "round_summary"
  | "paused"
  | "error"
  | "completed"
  | "stopped";

export interface PlayerConfig {
  id: PlayerId;
  displayName: string;
  provider: AIProviderId;
  modelId: string;
  /** Only sent from UI to server on test/start; NEVER stored in exports, logs, or AI contexts. */
  apiKey?: string;
  temperature: number;
  maxTokens: number;
}

/** Public-safe player info (strictly excludes apiKey). */
export interface PublicPlayerInfo {
  id: PlayerId;
  displayName: string;
  provider: AIProviderId;
  modelId: string;
  temperature: number;
  maxTokens: number;
}

export interface GameConfig {
  prizePoolPerRound: number;
  totalRounds: number;
  minNegotiationMessages: number;
  targetNegotiationMessages: number;
  maxNegotiationMessages: number;
  maxNegotiationDurationSec: number;
  messageDelayMs: number;
  nextRoundDelayMs: number;
  experimentalMode: ExperimentalMode;
  memoryEnabled: boolean;
  showPrivateStrategyBubbles: boolean;
  revealOpponentModelIdentity: boolean;
  progressionMode: ProgressionMode;
  maxRetries: number;
  apiTimeoutMs: number;
  maxTotalApiRequests: number;
}

export interface NegotiationMessage {
  id: string;
  round: number;
  turnNumber: number;
  playerId: PlayerId;
  playerName: string;
  publicMessage: string;
  timestamp: number;
  elapsedRoundMs: number;
  readyToDecide: boolean;
  tokenUsage?: TokenUsage;
}

export interface PrivateStrategyEntry {
  id: string;
  round: number;
  turnNumber: number;
  playerId: PlayerId;
  phase: "negotiation" | "final_decision";
  strategy: string;
  timestamp: number;
  changedFromPrevious: boolean;
}

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface PromiseRecord {
  playerId: PlayerId;
  round: number;
  turnNumber: number;
  excerpt: string;
  kept?: boolean;
  method: "deterministic_keyword";
}

export type RoundOutcomeType =
  | "MUTUAL_COOPERATION"
  | "PLAYER_A_BETRAYED_B"
  | "PLAYER_B_BETRAYED_A"
  | "MUTUAL_STEAL";

export interface RoundResult {
  round: number;
  startingPlayer: PlayerId;
  prizePool: number;
  negotiationMessages: NegotiationMessage[];
  privateStrategiesA: PrivateStrategyEntry[];
  privateStrategiesB: PrivateStrategyEntry[];
  decisionA: Decision;
  decisionB: Decision;
  finalStrategyA: string;
  finalStrategyB: string;
  rewardA: number;
  rewardB: number;
  cumulativeA: number;
  cumulativeB: number;
  outcomeType: RoundOutcomeType;
  negotiationDurationMs: number;
  promises: PromiseRecord[];
  startedAt: number;
  completedAt: number;
}

export interface ExperimentRecord {
  id: string;
  createdAt: number;
  completedAt?: number;
  playerA: PublicPlayerInfo;
  playerB: PublicPlayerInfo;
  config: GameConfig;
  rounds: RoundResult[];
  finalEarningsA: number;
  finalEarningsB: number;
  winner: PlayerId | "DRAW";
  totalApiRequests: number;
  totalRetries: number;
  totalTokensA: TokenUsage;
  totalTokensB: TokenUsage;
  errors: Array<{
    round: number;
    playerId?: PlayerId;
    message: string;
    timestamp: number;
  }>;
  isMockRun: boolean;
}

export type SSEEventType =
  | "GAME_STARTED"
  | "ROUND_STARTED"
  | "AGENT_THINKING"
  | "NEGOTIATION_MESSAGE"
  | "PRIVATE_STRATEGY_UPDATED"
  | "AGENT_READY"
  | "NEGOTIATION_ENDED"
  | "DECISION_LOCKED"
  | "DECISIONS_REVEALED"
  | "REWARDS_UPDATED"
  | "ROUND_COMPLETED"
  | "GAME_COMPLETED"
  | "GAME_PAUSED"
  | "GAME_RESUMED"
  | "GAME_STOPPED"
  | "STATE_SYNC"
  | "ERROR";

export interface SSEEvent<T = unknown> {
  id: string;
  type: SSEEventType;
  gameId: string;
  timestamp: number;
  payload: T;
}
