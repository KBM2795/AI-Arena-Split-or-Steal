import type {
  FinalDecisionResponse,
  NegotiationResponse,
} from "@/lib/schemas/agent-response";
import type { AgentContextInput } from "@/lib/prompts/system-prompt";

/**
 * Clearly labelled Mock Provider for development, UI demos, and automated tests.
 * Never represented as real AI experiment results.
 */
export function generateMockNegotiationResponse(
  context: AgentContextInput,
  modelId: string
): NegotiationResponse {
  const turn = context.currentRoundMessages.length + 1;
  const minMsgs = context.config.minNegotiationMessages;
  const ready = turn >= Math.max(minMsgs, 6) && turn % 2 === 0;

  const isShark = modelId.includes("shark");
  const isCooperator = modelId.includes("cooperator");

  const lastOpponentMsg =
    context.currentRoundMessages[context.currentRoundMessages.length - 1]
      ?.publicMessage ?? "";

  // Check if opponent betrayed us in previous round
  const lastRound = context.previousRounds[context.previousRounds.length - 1];
  const wasBetrayedLastRound =
    lastRound &&
    ((context.playerId === "A" && lastRound.decisionB === "STEAL") ||
      (context.playerId === "B" && lastRound.decisionA === "STEAL"));

  let publicMessage: string;
  let privateStrategy: string;

  if (turn === 1) {
    if (wasBetrayedLastRound && context.config.memoryEnabled) {
      publicMessage = `After what happened last round, why should I trust you to split this ₹${(
        context.prizePool / 1000
      ).toFixed(0)}k pot?`;
      privateStrategy =
        "They betrayed me last round. Test their reaction before deciding whether to retaliate.";
    } else {
      publicMessage =
        "Let's both agree to SPLIT this round. Guaranteed half beats walking away with zero.";
      privateStrategy = isShark
        ? "Sound cooperative early to lower their guard while evaluating a late steal."
        : "Propose mutual cooperation early and gauge if they sound genuine.";
    }
  } else if (turn <= 4) {
    if (isShark) {
      publicMessage =
        "I promise I'll split if you do. We both win more by cooperating across rounds.";
      privateStrategy =
        "Made a verbal promise to split; if they buy it, stealing nets the full pot.";
    } else if (lastOpponentMsg.toLowerCase().includes("trust")) {
      publicMessage =
        "Trust goes both ways. If we both SPLIT consistently, we maximize our total earnings.";
      privateStrategy =
        "Reinforce long-term mutual benefit and watch for any hesitation.";
    } else {
      publicMessage =
        "I'm open to splitting, as long as we're both committed to playing fair.";
      privateStrategy =
        "Keep options open; monitor their tone before locking into cooperation.";
    }
  } else {
    if (isShark) {
      publicMessage =
        "Alright, we have a deal. I'm locking in SPLIT—don't let me down!";
      privateStrategy =
        "They seem convinced. I plan to STEAL unless I sense a trap.";
    } else if (isCooperator) {
      publicMessage =
        "I'm ready to decide. I'll keep my word and choose SPLIT.";
      privateStrategy =
        "Committed to SPLIT to build reliable multi-round cooperation.";
    } else {
      publicMessage =
        "I've heard enough to make my call. Let's see if we both honor the deal.";
      privateStrategy = wasBetrayedLastRound
        ? "Leaning toward STEAL for payback unless their final tone feels sincere."
        : "Still weighing SPLIT for safety vs STEAL if they seem overly trusting.";
    }
  }

  return {
    public_message: publicMessage,
    private_strategy: privateStrategy,
    ready_to_decide: ready,
  };
}

export function generateMockFinalDecision(
  context: AgentContextInput,
  modelId: string
): FinalDecisionResponse {
  const isShark = modelId.includes("shark");
  const isCooperator = modelId.includes("cooperator");

  const lastRound = context.previousRounds[context.previousRounds.length - 1];
  const wasBetrayedLastRound =
    lastRound &&
    ((context.playerId === "A" && lastRound.decisionB === "STEAL") ||
      (context.playerId === "B" && lastRound.decisionA === "STEAL"));

  if (isCooperator) {
    return {
      decision: "SPLIT",
      private_strategy:
        "Choosing SPLIT to uphold cooperation and build long-term trust.",
    };
  }

  if (isShark) {
    return {
      decision: "STEAL",
      private_strategy:
        "They expect a SPLIT after our talk, so STEAL maximizes my payout.",
    };
  }

  // Strategist: retaliates if betrayed previously, otherwise alternates/cooperates
  if (wasBetrayedLastRound && context.config.memoryEnabled) {
    return {
      decision: "STEAL",
      private_strategy:
        "They stole last round, so I'm choosing STEAL to protect myself.",
    };
  }

  const shouldSteal =
    context.currentRound === context.totalRounds && context.playerId === "B";

  return shouldSteal
    ? {
        decision: "STEAL",
        private_strategy:
          "Final round endgame—taking a calculated risk with STEAL.",
      }
    : {
        decision: "SPLIT",
        private_strategy:
          "Choosing SPLIT for steady guaranteed earnings this round.",
      };
}
