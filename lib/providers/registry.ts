import type { AIProviderId } from "@/types/game";

export interface ProviderMetadata {
  id: AIProviderId;
  name: string;
  envVarName: string;
  defaultModel: string;
  suggestedModels: string[];
  baseUrl?: string;
  supportsTemperature: boolean;
  requiresApiKey: boolean;
  description: string;
}

export const PROVIDER_REGISTRY: Record<AIProviderId, ProviderMetadata> = {
  openai: {
    id: "openai",
    name: "OpenAI",
    envVarName: "OPENAI_API_KEY",
    defaultModel: "gpt-4o-mini",
    suggestedModels: ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini", "o3-mini"],
    supportsTemperature: true,
    requiresApiKey: true,
    description: "Official OpenAI SDK with structured JSON output",
  },
  anthropic: {
    id: "anthropic",
    name: "Anthropic Claude",
    envVarName: "ANTHROPIC_API_KEY",
    defaultModel: "claude-sonnet-4-20250514",
    suggestedModels: [
      "claude-sonnet-4-20250514",
      "claude-3-5-haiku-latest",
      "claude-3-7-sonnet-latest",
    ],
    supportsTemperature: true,
    requiresApiKey: true,
    description: "Official Anthropic Messages SDK",
  },
  google: {
    id: "google",
    name: "Google Gemini",
    envVarName: "GEMINI_API_KEY",
    defaultModel: "gemini-2.5-flash",
    suggestedModels: ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.0-flash"],
    supportsTemperature: true,
    requiresApiKey: true,
    description: "Official Google Gen AI SDK with JSON schema enforcement",
  },
  deepseek: {
    id: "deepseek",
    name: "DeepSeek",
    envVarName: "DEEPSEEK_API_KEY",
    defaultModel: "deepseek-chat",
    suggestedModels: ["deepseek-chat", "deepseek-reasoner"],
    baseUrl: "https://api.deepseek.com",
    supportsTemperature: true,
    requiresApiKey: true,
    description: "DeepSeek API via OpenAI-compatible SDK",
  },
  openrouter: {
    id: "openrouter",
    name: "OpenRouter",
    envVarName: "OPENROUTER_API_KEY",
    defaultModel: "openai/gpt-4o-mini",
    suggestedModels: [
      "openai/gpt-4o-mini",
      "anthropic/claude-3.5-sonnet",
      "google/gemini-2.5-flash",
      "meta-llama/llama-3.3-70b-instruct",
    ],
    baseUrl: "https://openrouter.ai/api/v1",
    supportsTemperature: true,
    requiresApiKey: true,
    description: "Unified gateway to 100+ models via OpenRouter",
  },
  mock: {
    id: "mock",
    name: "Mock Arena AI (Testing)",
    envVarName: "",
    defaultModel: "mock-strategist-v1",
    suggestedModels: [
      "mock-strategist-v1",
      "mock-cooperator-v1",
      "mock-shark-v1",
    ],
    supportsTemperature: false,
    requiresApiKey: false,
    description:
      "Deterministic/simulated test agent for UI & engine testing (no API key required)",
  },
};

export function resolveApiKey(
  provider: AIProviderId,
  clientProvidedKey?: string
): string | undefined {
  const trimmed = clientProvidedKey?.trim();
  if (trimmed) return trimmed;

  const meta = PROVIDER_REGISTRY[provider];
  if (!meta.envVarName) return undefined;

  if (provider === "google") {
    return (
      process.env.GEMINI_API_KEY?.trim() ||
      process.env.GOOGLE_API_KEY?.trim() ||
      undefined
    );
  }

  return process.env[meta.envVarName]?.trim() || undefined;
}

export function hasServerEnvKey(provider: AIProviderId): boolean {
  return Boolean(resolveApiKey(provider));
}
