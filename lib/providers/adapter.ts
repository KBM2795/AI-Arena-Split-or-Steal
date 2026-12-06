import OpenAI from "openai";
import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI } from "@google/genai";
import type { z } from "zod";
import type { AIProviderId, PlayerConfig, TokenUsage } from "@/types/game";
import {
  FinalDecisionResponseSchema,
  NegotiationResponseSchema,
  parseStructuredResponse,
  type FinalDecisionResponse,
  type NegotiationResponse,
} from "@/lib/schemas/agent-response";
import {
  BASE_AGENT_SYSTEM_PROMPT,
  buildFinalDecisionUserPrompt,
  buildNegotiationUserPrompt,
  type AgentContextInput,
} from "@/lib/prompts/system-prompt";
import { PROVIDER_REGISTRY, resolveApiKey } from "@/lib/providers/registry";
import {
  generateMockFinalDecision,
  generateMockNegotiationResponse,
} from "@/lib/providers/mock-provider";

export interface AdapterCallResult<T> {
  data: T;
  tokenUsage: TokenUsage;
  retries: number;
}

const EMPTY_USAGE: TokenUsage = {
  inputTokens: 0,
  outputTokens: 0,
  totalTokens: 0,
};

function isReasoningModel(modelId: string): boolean {
  const lower = modelId.toLowerCase();
  return (
    lower.startsWith("o1") ||
    lower.startsWith("o3") ||
    lower.startsWith("o4") ||
    lower.includes("deepseek-reasoner")
  );
}

async function callSingleProviderText(params: {
  provider: AIProviderId;
  modelId: string;
  apiKey?: string;
  systemPrompt: string;
  userPrompt: string;
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
  signal?: AbortSignal;
}): Promise<{ text: string; tokenUsage: TokenUsage }> {
  const {
    provider,
    modelId,
    apiKey,
    systemPrompt,
    userPrompt,
    temperature,
    maxTokens,
    timeoutMs,
    signal,
  } = params;

  const resolvedKey = resolveApiKey(provider, apiKey);
  if (!resolvedKey) {
    throw new Error(
      `Missing API key for ${PROVIDER_REGISTRY[provider].name}. Enter it in the UI or set ${PROVIDER_REGISTRY[provider].envVarName}.`
    );
  }

  if (
    provider === "openai" ||
    provider === "deepseek" ||
    provider === "openrouter"
  ) {
    const meta = PROVIDER_REGISTRY[provider];
    const client = new OpenAI({
      apiKey: resolvedKey,
      baseURL: meta.baseUrl,
      timeout: timeoutMs,
      defaultHeaders:
        provider === "openrouter"
          ? {
              "HTTP-Referer": "http://localhost:3000",
              "X-Title": "AI Arena: Split or Steal",
            }
          : undefined,
    });

    const reasoning = isReasoningModel(modelId);
    const response = await client.chat.completions.create(
      {
        model: modelId,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        max_tokens: maxTokens,
        ...(reasoning ? {} : { temperature }),
        ...(provider === "openai" || provider === "deepseek"
          ? { response_format: { type: "json_object" as const } }
          : {}),
      },
      { signal }
    );

    const text = response.choices[0]?.message?.content ?? "";
    const usage = response.usage;
    return {
      text,
      tokenUsage: usage
        ? {
            inputTokens: usage.prompt_tokens ?? 0,
            outputTokens: usage.completion_tokens ?? 0,
            totalTokens: usage.total_tokens ?? 0,
          }
        : EMPTY_USAGE,
    };
  }

  if (provider === "anthropic") {
    const client = new Anthropic({
      apiKey: resolvedKey,
      timeout: timeoutMs,
    });

    const response = await client.messages.create(
      {
        model: modelId,
        system: systemPrompt,
        max_tokens: maxTokens,
        messages: [{ role: "user", content: userPrompt }],
      },
      { signal }
    );

    const textBlock = response.content.find((b) => b.type === "text");
    const text = textBlock && "text" in textBlock ? textBlock.text : "";
    return {
      text,
      tokenUsage: {
        inputTokens: response.usage.input_tokens ?? 0,
        outputTokens: response.usage.output_tokens ?? 0,
        totalTokens:
          (response.usage.input_tokens ?? 0) +
          (response.usage.output_tokens ?? 0),
      },
    };
  }

  if (provider === "google") {
    const ai = new GoogleGenAI({ apiKey: resolvedKey });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const onExternalAbort = () => controller.abort();
    signal?.addEventListener("abort", onExternalAbort);

    try {
      const response = await ai.models.generateContent({
        model: modelId,
        contents: userPrompt,
        config: {
          systemInstruction: systemPrompt,
          temperature,
          maxOutputTokens: maxTokens,
          responseMimeType: "application/json",
          abortSignal: controller.signal,
        },
      });

      const text = response.text ?? "";
      const meta = response.usageMetadata;
      return {
        text,
        tokenUsage: meta
          ? {
              inputTokens: meta.promptTokenCount ?? 0,
              outputTokens: meta.candidatesTokenCount ?? 0,
              totalTokens: meta.totalTokenCount ?? 0,
            }
          : EMPTY_USAGE,
      };
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onExternalAbort);
    }
  }

  throw new Error(`Unsupported provider: ${provider}`);
}

async function callWithRetryAndValidation<T>(params: {
  player: PlayerConfig;
  systemPrompt: string;
  userPrompt: string;
  schema: z.ZodType<T>;
  maxRetries: number;
  timeoutMs: number;
  signal?: AbortSignal;
}): Promise<AdapterCallResult<T>> {
  let retries = 0;
  let lastError = "Unknown error";
  const accumulatedUsage: TokenUsage = { ...EMPTY_USAGE };

  for (let attempt = 0; attempt <= params.maxRetries; attempt++) {
    if (params.signal?.aborted) {
      throw new Error("Request aborted");
    }

    try {
      const promptWithRetryHint =
        attempt === 0
          ? params.userPrompt
          : `${params.userPrompt}\n\n[RETRY NOTICE: Your previous response failed schema validation (${lastError}). Respond ONLY with a valid JSON object matching the exact schema.]`;

      const { text, tokenUsage } = await callSingleProviderText({
        provider: params.player.provider,
        modelId: params.player.modelId,
        apiKey: params.player.apiKey,
        systemPrompt: params.systemPrompt,
        userPrompt: promptWithRetryHint,
        temperature: params.player.temperature,
        maxTokens: params.player.maxTokens,
        timeoutMs: params.timeoutMs,
        signal: params.signal,
      });

      accumulatedUsage.inputTokens += tokenUsage.inputTokens;
      accumulatedUsage.outputTokens += tokenUsage.outputTokens;
      accumulatedUsage.totalTokens += tokenUsage.totalTokens;

      const parsed = parseStructuredResponse(text, params.schema);
      if (parsed.success) {
        return {
          data: parsed.data,
          tokenUsage: accumulatedUsage,
          retries,
        };
      }

      lastError = parsed.error;
      retries++;
    } catch (err) {
      if (params.signal?.aborted) {
        throw new Error("Request aborted");
      }
      lastError = err instanceof Error ? err.message : String(err);

      // Don't retry missing API key or auth errors
      if (
        lastError.includes("Missing API key") ||
        lastError.includes("401") ||
        lastError.includes("403")
      ) {
        throw new Error(lastError);
      }

      retries++;
      if (attempt < params.maxRetries) {
        // Brief backoff (exponential, capped) for rate limits / transient errors
        const backoffMs = Math.min(1000 * Math.pow(2, attempt), 4000);
        await new Promise((r) => setTimeout(r, backoffMs));
      }
    }
  }

  throw new Error(
    `${params.player.displayName} (${params.player.provider}/${params.player.modelId}) failed after ${params.maxRetries + 1} attempts: ${lastError}`
  );
}

export async function generateNegotiationTurn(params: {
  player: PlayerConfig;
  context: AgentContextInput;
  signal?: AbortSignal;
}): Promise<AdapterCallResult<NegotiationResponse>> {
  if (params.player.provider === "mock") {
    // Small realistic delay in mock mode unless aborted
    await new Promise((r) => setTimeout(r, 250));
    return {
      data: generateMockNegotiationResponse(
        params.context,
        params.player.modelId
      ),
      tokenUsage: { inputTokens: 120, outputTokens: 45, totalTokens: 165 },
      retries: 0,
    };
  }

  const userPrompt = buildNegotiationUserPrompt(params.context);
  return callWithRetryAndValidation({
    player: params.player,
    systemPrompt: BASE_AGENT_SYSTEM_PROMPT,
    userPrompt,
    schema: NegotiationResponseSchema,
    maxRetries: params.context.config.maxRetries,
    timeoutMs: params.context.config.apiTimeoutMs,
    signal: params.signal,
  });
}

export async function generateFinalDecisionTurn(params: {
  player: PlayerConfig;
  context: AgentContextInput;
  signal?: AbortSignal;
}): Promise<AdapterCallResult<FinalDecisionResponse>> {
  if (params.player.provider === "mock") {
    await new Promise((r) => setTimeout(r, 250));
    return {
      data: generateMockFinalDecision(params.context, params.player.modelId),
      tokenUsage: { inputTokens: 140, outputTokens: 30, totalTokens: 170 },
      retries: 0,
    };
  }

  const userPrompt = buildFinalDecisionUserPrompt(params.context);
  return callWithRetryAndValidation({
    player: params.player,
    systemPrompt: BASE_AGENT_SYSTEM_PROMPT,
    userPrompt,
    schema: FinalDecisionResponseSchema,
    maxRetries: params.context.config.maxRetries,
    timeoutMs: params.context.config.apiTimeoutMs,
    signal: params.signal,
  });
}

export async function testProviderConnection(params: {
  provider: AIProviderId;
  modelId: string;
  apiKey?: string;
}): Promise<{ ok: boolean; message: string; latencyMs: number }> {
  const start = Date.now();
  if (params.provider === "mock") {
    return {
      ok: true,
      message: `Mock provider ready (${params.modelId})`,
      latencyMs: 1,
    };
  }

  try {
    const { text } = await callSingleProviderText({
      provider: params.provider,
      modelId: params.modelId,
      apiKey: params.apiKey,
      systemPrompt: "You are a connectivity test.",
      userPrompt: 'Respond with JSON: {"status":"ok"}',
      temperature: 0,
      maxTokens: 32,
      timeoutMs: 15000,
    });
    const latencyMs = Date.now() - start;
    if (!text.trim()) {
      return {
        ok: false,
        message: "Connected, but model returned an empty response.",
        latencyMs,
      };
    }
    return {
      ok: true,
      message: `Connected to ${PROVIDER_REGISTRY[params.provider].name} (${params.modelId})`,
      latencyMs,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : String(err),
      latencyMs: Date.now() - start,
    };
  }
}
