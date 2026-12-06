"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  PlugZap,
  XCircle,
} from "lucide-react";
import type { AIProviderId, PlayerConfig } from "@/types/game";
import { PROVIDER_REGISTRY } from "@/lib/providers/registry";
import { ProviderLogo } from "@/components/players/ProviderLogo";
import { cn } from "@/lib/utils";

interface PlayerConfigCardProps {
  player: PlayerConfig;
  envKeyMap: Partial<Record<AIProviderId, boolean>>;
  onChange: (updated: PlayerConfig) => void;
}

export function PlayerConfigCard({
  player,
  envKeyMap,
  onChange,
}: PlayerConfigCardProps) {
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
    latencyMs: number;
  } | null>(null);

  const isA = player.id === "A";
  const meta = PROVIDER_REGISTRY[player.provider];
  const hasServerEnv = Boolean(envKeyMap[player.provider]);

  const handleProviderChange = (provider: AIProviderId) => {
    const nextMeta = PROVIDER_REGISTRY[provider];
    setTestResult(null);
    onChange({
      ...player,
      provider,
      modelId: nextMeta.defaultModel,
    });
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/providers/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: player.provider,
          modelId: player.modelId,
          apiKey: player.apiKey,
        }),
      });
      const data = await res.json();
      setTestResult(data);
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : "Network error",
        latencyMs: 0,
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div
      className={cn(
        "rounded-2xl border bg-white p-5 shadow-xs transition-all",
        isA ? "border-blue-200" : "border-violet-200"
      )}
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <ProviderLogo provider={player.provider} size="md" />
          <div>
            <div
              className={cn(
                "text-[11px] font-bold uppercase tracking-widest",
                isA ? "text-blue-600" : "text-violet-600"
              )}
            >
              Player {player.id}
            </div>
            <h3 className="text-base font-bold text-slate-900">
              {player.displayName || `Player ${player.id}`}
            </h3>
          </div>
        </div>

        <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
          {meta.name}
        </span>
      </div>

      <div className="space-y-3.5 text-sm">
        {/* Display Name */}
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Display Name
          </label>
          <input
            type="text"
            value={player.displayName}
            onChange={(e) =>
              onChange({ ...player, displayName: e.target.value })
            }
            placeholder={`Player ${player.id}`}
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
          />
        </div>

        {/* AI Provider */}
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            AI Provider
          </label>
          <select
            value={player.provider}
            onChange={(e) =>
              handleProviderChange(e.target.value as AIProviderId)
            }
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
          >
            {(Object.keys(PROVIDER_REGISTRY) as AIProviderId[]).map((id) => (
              <option key={id} value={id}>
                {PROVIDER_REGISTRY[id].name}
              </option>
            ))}
          </select>
        </div>

        {/* Model ID */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-semibold text-slate-600">
              Model ID (custom allowed)
            </label>
            <span className="text-[10px] text-slate-400">
              Preset or type any ID
            </span>
          </div>
          <input
            type="text"
            value={player.modelId}
            onChange={(e) => onChange({ ...player, modelId: e.target.value })}
            placeholder={meta.defaultModel}
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
          />
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {meta.suggestedModels.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onChange({ ...player, modelId: m })}
                className={cn(
                  "rounded-lg border px-2 py-0.5 text-[11px] font-mono transition-colors",
                  player.modelId === m
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                )}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        {/* API Key */}
        {meta.requiresApiKey && (
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="flex items-center gap-1 text-xs font-semibold text-slate-600">
                <KeyRound className="h-3 w-3" />
                API Key
              </label>
              {hasServerEnv && (
                <span className="text-[10px] font-semibold text-emerald-700">
                  Server .env key detected
                </span>
              )}
            </div>
            <div className="relative">
              <input
                type={showKey ? "text" : "password"}
                value={player.apiKey ?? ""}
                onChange={(e) =>
                  onChange({ ...player, apiKey: e.target.value })
                }
                placeholder={
                  hasServerEnv
                    ? "Using server .env key (or paste override)"
                    : `Paste ${meta.name} API key`
                }
                autoComplete="off"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-3 pr-10 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                title={showKey ? "Hide API key" : "Show API key"}
              >
                {showKey ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            <p className="mt-1 text-[10px] text-slate-500">
              Kept server-side for this match only. Never logged or exported.
            </p>
          </div>
        )}

        {/* Temperature & Max Tokens */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Temperature ({player.temperature.toFixed(1)})
            </label>
            <input
              type="range"
              min={0}
              max={1.5}
              step={0.1}
              disabled={!meta.supportsTemperature}
              value={player.temperature}
              onChange={(e) =>
                onChange({ ...player, temperature: Number(e.target.value) })
              }
              className="w-full accent-slate-900 disabled:opacity-40"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Max Output Tokens
            </label>
            <input
              type="number"
              min={64}
              max={4096}
              step={32}
              value={player.maxTokens}
              onChange={(e) =>
                onChange({
                  ...player,
                  maxTokens: Math.max(
                    64,
                    Math.min(4096, Number(e.target.value) || 350)
                  ),
                })
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs font-mono text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {/* Test Connection */}
        <div className="pt-1">
          <button
            type="button"
            onClick={handleTestConnection}
            disabled={testing || !player.modelId.trim()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 py-2 text-xs font-bold text-slate-800 transition-colors disabled:opacity-50"
          >
            {testing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <PlugZap className="h-3.5 w-3.5 text-amber-600" />
            )}
            {testing ? "Testing Connection..." : "Test Connection"}
          </button>

          {testResult && (
            <div
              className={cn(
                "mt-2 flex items-start gap-2 rounded-xl border px-3 py-2 text-xs",
                testResult.ok
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-red-200 bg-red-50 text-red-800"
              )}
            >
              {testResult.ok ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
              ) : (
                <XCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
              )}
              <div className="min-w-0 flex-1 break-words">
                {testResult.message}
                {testResult.latencyMs > 0 && (
                  <span className="ml-1.5 opacity-75">
                    ({testResult.latencyMs}ms)
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
