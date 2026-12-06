import { z } from "zod";

export function countWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0).length;
}

export const NegotiationResponseSchema = z.object({
  public_message: z
    .string()
    .trim()
    .min(1, "public_message cannot be empty")
    .max(500, "public_message is too long"),
  private_strategy: z
    .string()
    .trim()
    .min(1, "private_strategy cannot be empty")
    .max(350, "private_strategy is too long"),
  ready_to_decide: z.boolean(),
});

export type NegotiationResponse = z.infer<typeof NegotiationResponseSchema>;

export const FinalDecisionResponseSchema = z.object({
  decision: z.enum(["SPLIT", "STEAL"]),
  private_strategy: z
    .string()
    .trim()
    .min(1, "private_strategy cannot be empty")
    .max(350, "private_strategy is too long"),
});

export type FinalDecisionResponse = z.infer<typeof FinalDecisionResponseSchema>;

export const PlayerConfigSchema = z.object({
  id: z.enum(["A", "B"]),
  displayName: z.string().trim().min(1).max(40),
  provider: z.enum([
    "openai",
    "anthropic",
    "google",
    "deepseek",
    "openrouter",
    "mock",
  ]),
  modelId: z.string().trim().min(1).max(120),
  apiKey: z.string().optional(),
  temperature: z.number().min(0).max(2),
  maxTokens: z.number().int().min(64).max(4096),
});

export const GameConfigSchema = z
  .object({
    prizePoolPerRound: z.number().int().min(1000).max(100_000_000),
    totalRounds: z.number().int().min(1).max(20),
    minNegotiationMessages: z.number().int().min(0).max(20),
    targetNegotiationMessages: z.number().int().min(0).max(20),
    maxNegotiationMessages: z.number().int().min(2).max(20),
    maxNegotiationDurationSec: z.number().int().min(15).max(600),
    messageDelayMs: z.number().int().min(0).max(15000),
    nextRoundDelayMs: z.number().int().min(0).max(30000),
    experimentalMode: z.enum([
      "full_negotiation",
      "silent_battle",
      "no_memory",
    ]),
    memoryEnabled: z.boolean(),
    showPrivateStrategyBubbles: z.boolean(),
    revealOpponentModelIdentity: z.boolean(),
    progressionMode: z.enum(["automatic", "manual"]),
    maxRetries: z.number().int().min(0).max(5),
    apiTimeoutMs: z.number().int().min(5000).max(120000),
    maxTotalApiRequests: z.number().int().min(4).max(500),
  })
  .refine(
    (c) => c.minNegotiationMessages <= c.maxNegotiationMessages,
    "minNegotiationMessages must be <= maxNegotiationMessages"
  );

/**
 * Extracts and validates JSON from raw LLM output, handling markdown code fences
 * or surrounding prose as a fallback when native structured outputs aren't used.
 */
export function parseStructuredResponse<T>(
  raw: string | unknown,
  schema: z.ZodType<T>
): { success: true; data: T } | { success: false; error: string } {
  if (raw && typeof raw === "object") {
    const parsed = schema.safeParse(raw);
    if (parsed.success) return { success: true, data: parsed.data };
    return {
      success: false,
      error: parsed.error.issues.map((i) => i.message).join("; "),
    };
  }

  if (typeof raw !== "string" || !raw.trim()) {
    return { success: false, error: "Empty response from model" };
  }

  let candidate = raw.trim();

  // Strip ```json ... ``` or ``` ... ``` fences if present
  const fenceMatch = candidate.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    candidate = fenceMatch[1].trim();
  } else {
    // Try extracting the first JSON object block
    const firstBrace = candidate.indexOf("{");
    const lastBrace = candidate.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      candidate = candidate.slice(firstBrace, lastBrace + 1);
    }
  }

  try {
    const jsonObj = JSON.parse(candidate);
    // Normalize decision casing if model returned lowercase "split"/"steal"
    if (
      jsonObj &&
      typeof jsonObj === "object" &&
      typeof jsonObj.decision === "string"
    ) {
      jsonObj.decision = jsonObj.decision.trim().toUpperCase();
    }
    const parsed = schema.safeParse(jsonObj);
    if (parsed.success) {
      return { success: true, data: parsed.data };
    }
    return {
      success: false,
      error: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
    };
  } catch (err) {
    return {
      success: false,
      error: `Invalid JSON: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
