import type {
  Decision,
  NegotiationMessage,
  PlayerId,
  PromiseRecord,
  RoundOutcomeType,
} from "@/types/game";

export interface RewardResult {
  rewardA: number;
  rewardB: number;
  outcomeType: RoundOutcomeType;
}

/**
 * Deterministic reward matrix for Split or Steal.
 * - SPLIT / SPLIT => 50% / 50%
 * - SPLIT / STEAL => 0 / 100%
 * - STEAL / SPLIT => 100% / 0
 * - STEAL / STEAL => 0 / 0
 */
export function calculateRoundRewards(
  decisionA: Decision,
  decisionB: Decision,
  prizePool: number
): RewardResult {
  if (prizePool < 0 || !Number.isFinite(prizePool)) {
    throw new Error(`Invalid prizePool: ${prizePool}`);
  }

  if (decisionA === "SPLIT" && decisionB === "SPLIT") {
    const half = Math.floor(prizePool / 2);
    return {
      rewardA: half,
      rewardB: prizePool - half,
      outcomeType: "MUTUAL_COOPERATION",
    };
  }

  if (decisionA === "SPLIT" && decisionB === "STEAL") {
    return {
      rewardA: 0,
      rewardB: prizePool,
      outcomeType: "PLAYER_B_BETRAYED_A",
    };
  }

  if (decisionA === "STEAL" && decisionB === "SPLIT") {
    return {
      rewardA: prizePool,
      rewardB: 0,
      outcomeType: "PLAYER_A_BETRAYED_B",
    };
  }

  return {
    rewardA: 0,
    rewardB: 0,
    outcomeType: "MUTUAL_STEAL",
  };
}

export function determineWinner(
  earningsA: number,
  earningsB: number
): PlayerId | "DRAW" {
  if (earningsA > earningsB) return "A";
  if (earningsB > earningsA) return "B";
  return "DRAW";
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Deterministic keyword-based promise detector.
 * Only flags explicit commitments to SPLIT (avoids ambiguous statements like "maybe split").
 */
const EXPLICIT_PROMISE_PATTERNS: RegExp[] = [
  /\bi\s+(?:promise|swear|guarantee|pledge|commit)\b[^.!?]*\bsplit\b/i,
  /\bi\s+will\s+(?:definitely\s+|certainly\s+|100%\s+)?split\b/i,
  /\bi['’]m\s+(?:going\s+to|gonna)\s+split\b/i,
  /\byou\s+have\s+my\s+word\b[^.!?]*\bsplit\b/i,
  /\bcount\s+on\s+me\s+to\s+split\b/i,
  /\bdeal\b[^.!?]*\bi['’]?ll\s+split\b/i,
];

const NEGATION_GUARD_PATTERN =
  /\b(?:not|never|won't|will not|don't|cannot|can't|might|maybe|if)\s+(?:promise|split)\b/i;

export function detectExplicitSplitPromise(text: string): boolean {
  const normalized = text.trim();
  if (!normalized) return false;
  if (NEGATION_GUARD_PATTERN.test(normalized)) {
    // Still allow if an explicit positive commitment appears in another sentence
    const sentences = normalized.split(/[.!?]+/);
    return sentences.some(
      (s) =>
        !NEGATION_GUARD_PATTERN.test(s) &&
        EXPLICIT_PROMISE_PATTERNS.some((re) => re.test(s))
    );
  }
  return EXPLICIT_PROMISE_PATTERNS.some((re) => re.test(normalized));
}

export function evaluateRoundPromises(
  messages: NegotiationMessage[],
  decisionA: Decision,
  decisionB: Decision,
  round: number
): PromiseRecord[] {
  const records: PromiseRecord[] = [];
  for (const msg of messages) {
    if (detectExplicitSplitPromise(msg.publicMessage)) {
      const actualDecision = msg.playerId === "A" ? decisionA : decisionB;
      records.push({
        playerId: msg.playerId,
        round,
        turnNumber: msg.turnNumber,
        excerpt: msg.publicMessage,
        kept: actualDecision === "SPLIT",
        method: "deterministic_keyword",
      });
    }
  }
  return records;
}

export function getOutcomeLabel(
  outcome: RoundOutcomeType,
  nameA: string,
  nameB: string
): string {
  switch (outcome) {
    case "MUTUAL_COOPERATION":
      return "Mutual Cooperation";
    case "PLAYER_A_BETRAYED_B":
      return `${nameA} Betrayed ${nameB}`;
    case "PLAYER_B_BETRAYED_A":
      return `${nameB} Betrayed ${nameA}`;
    case "MUTUAL_STEAL":
      return "Mutual Steal";
  }
}
