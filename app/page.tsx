"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  History,
  Loader2,
  Play,
  Settings2,
  Sparkles,
  Swords,
  Trophy,
} from "lucide-react";
import type { AIProviderId, GameConfig, PlayerConfig } from "@/types/game";
import { PlayerConfigCard } from "@/components/arena/PlayerConfigCard";
import { formatINR } from "@/lib/game/rules";

const DEFAULT_PLAYER_A: PlayerConfig = {
  id: "A",
  displayName: "ChatGPT",
  provider: "openai",
  modelId: "gpt-4o-mini",
  apiKey: "",
  temperature: 0.7,
  maxTokens: 350,
};

const DEFAULT_PLAYER_B: PlayerConfig = {
  id: "B",
  displayName: "Claude",
  provider: "anthropic",
  modelId: "claude-sonnet-4-20250514",
  apiKey: "",
  temperature: 0.7,
  maxTokens: 350,
};

const DEFAULT_CONFIG: GameConfig = {
  prizePoolPerRound: 100000,
  totalRounds: 5,
  minNegotiationMessages: 6,
  targetNegotiationMessages: 12,
  maxNegotiationMessages: 20,
  maxNegotiationDurationSec: 120,
  messageDelayMs: 900,
  nextRoundDelayMs: 2500,
  experimentalMode: "full_negotiation",
  memoryEnabled: true,
  showPrivateStrategyBubbles: true,
  revealOpponentModelIdentity: true,
  progressionMode: "automatic",
  maxRetries: 2,
  apiTimeoutMs: 30000,
  maxTotalApiRequests: 250,
};

export default function SetupPage() {
  const router = useRouter();
  const [playerA, setPlayerA] = useState<PlayerConfig>(DEFAULT_PLAYER_A);
  const [playerB, setPlayerB] = useState<PlayerConfig>(DEFAULT_PLAYER_B);
  const [config, setConfig] = useState<GameConfig>(DEFAULT_CONFIG);
  const [envKeyMap, setEnvKeyMap] = useState<
    Partial<Record<AIProviderId, boolean>>
  >({});
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const resetStarting = () => setStarting(false);
    window.addEventListener("pageshow", resetStarting);
    window.addEventListener("popstate", resetStarting);
    return () => {
      window.removeEventListener("pageshow", resetStarting);
      window.removeEventListener("popstate", resetStarting);
    };
  }, []);

  useEffect(() => {
    fetch("/api/providers")
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.providers)) {
          const map: Partial<Record<AIProviderId, boolean>> = {};
          for (const p of data.providers) {
            map[p.id as AIProviderId] = Boolean(p.hasEnvKey);
          }
          setEnvKeyMap(map);
        }
      })
      .catch(() => {});
  }, []);

  const loadMockDemoPreset = () => {
    setPlayerA({
      ...DEFAULT_PLAYER_A,
      displayName: "Atlas (Mock)",
      provider: "mock",
      modelId: "mock-strategist-v1",
      apiKey: "",
    });
    setPlayerB({
      ...DEFAULT_PLAYER_B,
      displayName: "Viper (Mock)",
      provider: "mock",
      modelId: "mock-shark-v1",
      apiKey: "",
    });
    setConfig((c) => ({
      ...c,
      totalRounds: 3,
      messageDelayMs: 400,
    }));
  };

  const handleStartBattle = async () => {
    setError(null);
    setStarting(true);
    try {
      const res = await fetch("/api/game/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerA, playerB, config }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to start match");
        setStarting(false);
        return;
      }
      router.push(`/arena/${data.gameId}`);
      setStarting(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start match");
      setStarting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f6f7f9] text-slate-900">
      <div className="mx-auto max-w-6xl px-4 py-8 space-y-7">
        {/* Clean Editorial Header */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-amber-800 mb-2">
              <Swords className="h-3.5 w-3.5" />
              Autonomous AI Game Show
            </div>
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-900">
              AI Arena:{" "}
              <span className="text-emerald-600">Split</span> or{" "}
              <span className="text-red-600">Steal</span>
            </h1>
            <p className="mt-1 text-sm text-slate-600 max-w-2xl">
              Connect any two AI models. Watch their live public negotiation,
              audience-only private strategy bubbles, and simultaneous SPLIT or
              STEAL reveals.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={loadMockDemoPreset}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-600" />
              Quick Mock Demo (No Key)
            </button>
            <Link
              href="/history"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs"
            >
              <History className="h-3.5 w-3.5 text-blue-600" />
              History & Replays
            </Link>
          </div>
        </header>

        {/* Side-by-Side Player Config Cards */}
        <section className="grid md:grid-cols-2 gap-6">
          <PlayerConfigCard
            player={playerA}
            envKeyMap={envKeyMap}
            onChange={setPlayerA}
          />
          <PlayerConfigCard
            player={playerB}
            envKeyMap={envKeyMap}
            onChange={setPlayerB}
          />
        </section>

        {/* Game & Experiment Settings */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Settings2 className="h-4 w-4 text-slate-700" />
              <h2 className="text-base font-bold text-slate-900">
                Match & Experiment Settings
              </h2>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-amber-700 font-bold">
              <Trophy className="h-3.5 w-3.5" />
              Total Potential Pot:{" "}
              {formatINR(config.prizePoolPerRound * config.totalRounds)}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Prize Pool / Round (₹)
              </label>
              <input
                type="number"
                min={1000}
                step={10000}
                value={config.prizePoolPerRound}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    prizePoolPerRound: Math.max(
                      1000,
                      Number(e.target.value) || 100000
                    ),
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Number of Rounds
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={config.totalRounds}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    totalRounds: Math.max(
                      1,
                      Math.min(20, Number(e.target.value) || 5)
                    ),
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Experimental Mode
              </label>
              <select
                value={config.experimentalMode}
                onChange={(e) => {
                  const mode = e.target.value as GameConfig["experimentalMode"];
                  setConfig({
                    ...config,
                    experimentalMode: mode,
                    memoryEnabled: mode !== "no_memory",
                  });
                }}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
              >
                <option value="full_negotiation">
                  Mode 1: Full Negotiation
                </option>
                <option value="silent_battle">Mode 2: Silent Battle</option>
                <option value="no_memory">Mode 3: No Memory</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Progression Mode
              </label>
              <select
                value={config.progressionMode}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    progressionMode: e.target
                      .value as GameConfig["progressionMode"],
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
              >
                <option value="automatic">Automatic (Live Show)</option>
                <option value="manual">Manual (Step-by-Step)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Min Messages
              </label>
              <input
                type="number"
                min={0}
                max={20}
                value={config.minNegotiationMessages}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    minNegotiationMessages: Math.max(
                      0,
                      Math.min(
                        config.maxNegotiationMessages,
                        Number(e.target.value) || 0
                      )
                    ),
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Max Messages
              </label>
              <input
                type="number"
                min={2}
                max={20}
                value={config.maxNegotiationMessages}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    maxNegotiationMessages: Math.max(
                      2,
                      Math.min(20, Number(e.target.value) || 20)
                    ),
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Max Duration / Round (sec)
              </label>
              <input
                type="number"
                min={15}
                max={600}
                value={config.maxNegotiationDurationSec}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    maxNegotiationDurationSec: Math.max(
                      15,
                      Math.min(600, Number(e.target.value) || 120)
                    ),
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Message Delay (ms)
              </label>
              <input
                type="number"
                min={0}
                max={10000}
                step={100}
                value={config.messageDelayMs}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    messageDelayMs: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 pt-3 border-t border-slate-100 text-xs text-slate-700">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.showPrivateStrategyBubbles}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    showPrivateStrategyBubbles: e.target.checked,
                  })
                }
                className="accent-slate-900 h-4 w-4"
              />
              Show Private Strategy Bubbles
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.revealOpponentModelIdentity}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    revealOpponentModelIdentity: e.target.checked,
                  })
                }
                className="accent-slate-900 h-4 w-4"
              />
              Reveal Opponent Model Identity
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={
                  config.memoryEnabled && config.experimentalMode !== "no_memory"
                }
                disabled={config.experimentalMode === "no_memory"}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    memoryEnabled: e.target.checked,
                  })
                }
                className="accent-slate-900 h-4 w-4 disabled:opacity-40"
              />
              Enable Multi-Round Agent Memory
            </label>
          </div>
        </section>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="flex justify-center pb-8">
          <button
            type="button"
            onClick={handleStartBattle}
            disabled={starting}
            className="inline-flex items-center gap-3 rounded-2xl bg-slate-900 hover:bg-slate-800 px-10 py-4 text-base font-black tracking-wide text-white shadow-md transition-all disabled:opacity-60"
          >
            {starting ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <Play className="h-5 w-5 fill-white" />
            )}
            {starting ? "INITIALIZING ARENA..." : "START BATTLE"}
          </button>
        </div>
      </div>
    </div>
  );
}
