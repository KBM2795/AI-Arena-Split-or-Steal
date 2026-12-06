"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Clock,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Square,
  Swords,
  Video,
} from "lucide-react";
import type { LiveGameSnapshot } from "@/lib/game/controller";
import type {
  ExperimentRecord,
  NegotiationMessage,
  PrivateStrategyEntry,
  RoundResult,
} from "@/types/game";
import { formatINR } from "@/lib/game/rules";
import { saveExperiment } from "@/lib/storage/experiments";
import { PrivateStrategyCloud } from "@/components/thought-bubble/PrivateStrategyCloud";
import { PlayerStageCard } from "@/components/players/PlayerStageCard";
import { ConversationFeed } from "@/components/conversation/ConversationFeed";
import { DecisionRevealStage } from "@/components/decision-reveal/DecisionRevealStage";
import { FinalScoreboard } from "@/components/scoreboard/FinalScoreboard";
import { RecordingStage } from "@/components/recording/RecordingStage";
import { cn } from "@/lib/utils";

interface LiveArenaProps {
  initialSnapshot: LiveGameSnapshot;
}

export function LiveArena({ initialSnapshot }: LiveArenaProps) {
  const [snap, setSnap] = useState<LiveGameSnapshot>(initialSnapshot);
  const [completedRecord, setCompletedRecord] =
    useState<ExperimentRecord | null>(null);
  const [recordingMode, setRecordingMode] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [controlBusy, setControlBusy] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const es = new EventSource(`/api/events/${initialSnapshot.gameId}`);

    es.addEventListener("STATE_SYNC", (e) => {
      const parsed = JSON.parse((e as MessageEvent).data);
      setSnap(parsed.payload);
    });

    es.addEventListener("GAME_STARTED", (e) => {
      const parsed = JSON.parse((e as MessageEvent).data);
      setSnap(parsed.payload);
    });

    es.addEventListener("ROUND_STARTED", (e) => {
      const { payload } = JSON.parse((e as MessageEvent).data);
      setSnap((prev) => ({
        ...prev,
        currentRound: payload.round,
        phase:
          prev.config.experimentalMode === "silent_battle"
            ? "deciding"
            : "negotiating",
        currentMessages: [],
        currentStrategiesA: [],
        currentStrategiesB: [],
        readyA: false,
        readyB: false,
        decisionLockedA: false,
        decisionLockedB: false,
        thinkingPlayer: null,
        roundStartedAt: Date.now(),
        pausedAccumulatedMs: 0,
      }));
    });

    es.addEventListener("AGENT_THINKING", (e) => {
      const { payload } = JSON.parse((e as MessageEvent).data);
      setSnap((prev) => ({
        ...prev,
        thinkingPlayer: payload.playerId,
      }));
    });

    es.addEventListener("NEGOTIATION_MESSAGE", (e) => {
      const { payload } = JSON.parse((e as MessageEvent).data) as {
        payload: NegotiationMessage;
      };
      setSnap((prev) => {
        if (prev.currentMessages.some((m) => m.id === payload.id)) return prev;
        return {
          ...prev,
          thinkingPlayer: null,
          currentMessages: [...prev.currentMessages, payload],
          readyA:
            payload.playerId === "A" ? payload.readyToDecide : prev.readyA,
          readyB:
            payload.playerId === "B" ? payload.readyToDecide : prev.readyB,
        };
      });
    });

    es.addEventListener("PRIVATE_STRATEGY_UPDATED", (e) => {
      const { payload } = JSON.parse((e as MessageEvent).data) as {
        payload: PrivateStrategyEntry;
      };
      setSnap((prev) => {
        if (payload.playerId === "A") {
          if (prev.currentStrategiesA.some((s) => s.id === payload.id))
            return prev;
          return {
            ...prev,
            currentStrategiesA: [...prev.currentStrategiesA, payload],
          };
        } else {
          if (prev.currentStrategiesB.some((s) => s.id === payload.id))
            return prev;
          return {
            ...prev,
            currentStrategiesB: [...prev.currentStrategiesB, payload],
          };
        }
      });
    });

    es.addEventListener("NEGOTIATION_ENDED", () => {
      setSnap((prev) => ({
        ...prev,
        phase: "deciding",
        thinkingPlayer: null,
      }));
    });

    es.addEventListener("DECISION_LOCKED", (e) => {
      const { payload } = JSON.parse((e as MessageEvent).data);
      setSnap((prev) => {
        const lockedA =
          payload.playerId === "A" ? true : prev.decisionLockedA;
        const lockedB =
          payload.playerId === "B" ? true : prev.decisionLockedB;
        return {
          ...prev,
          decisionLockedA: lockedA,
          decisionLockedB: lockedB,
          thinkingPlayer: lockedA && lockedB ? null : prev.thinkingPlayer,
          phase: lockedA && lockedB ? "ready_to_reveal" : prev.phase,
        };
      });
    });

    es.addEventListener("DECISIONS_REVEALED", (e) => {
      const { payload } = JSON.parse((e as MessageEvent).data) as {
        payload: RoundResult;
      };
      setSnap((prev) => {
        const exists = prev.rounds.some((r) => r.round === payload.round);
        return {
          ...prev,
          phase: "revealing",
          earningsA: payload.cumulativeA,
          earningsB: payload.cumulativeB,
          rounds: exists ? prev.rounds : [...prev.rounds, payload],
        };
      });
    });

    es.addEventListener("ROUND_COMPLETED", () => {
      setSnap((prev) => ({
        ...prev,
        phase: "round_summary",
      }));
    });

    es.addEventListener("GAME_COMPLETED", (e) => {
      const { payload } = JSON.parse((e as MessageEvent).data) as {
        payload: ExperimentRecord;
      };
      saveExperiment(payload);
      setCompletedRecord(payload);
      setSnap((prev) => ({
        ...prev,
        phase: "completed",
        winner: payload.winner,
      }));
    });

    es.addEventListener("GAME_PAUSED", () => {
      setSnap((prev) => ({ ...prev, paused: true }));
    });

    es.addEventListener("GAME_RESUMED", () => {
      setSnap((prev) => ({ ...prev, paused: false }));
    });

    es.addEventListener("GAME_STOPPED", () => {
      setSnap((prev) => ({
        ...prev,
        phase: "stopped",
        paused: false,
        thinkingPlayer: null,
      }));
    });

    es.addEventListener("ERROR", (e) => {
      const { payload } = JSON.parse((e as MessageEvent).data);
      setSnap((prev) => ({
        ...prev,
        phase: "error",
        errorMessage: payload.message,
        thinkingPlayer: null,
      }));
    });

    return () => {
      es.close();
    };
  }, [initialSnapshot.gameId]);

  useEffect(() => {
    if (snap.phase !== "negotiating" || snap.paused) return;
    const interval = setInterval(() => {
      const activeMs =
        Date.now() - snap.roundStartedAt - snap.pausedAccumulatedMs;
      setElapsedSec(Math.max(0, Math.floor(activeMs / 1000)));
    }, 500);
    return () => clearInterval(interval);
  }, [snap.phase, snap.paused, snap.roundStartedAt, snap.pausedAccumulatedMs]);

  const snapRef = useRef<LiveGameSnapshot>(initialSnapshot);
  useEffect(() => {
    snapRef.current = snap;
  }, [snap]);

  const stopMatchOnLeave = () => {
    const phase = snapRef.current.phase;
    if (phase !== "completed" && phase !== "stopped") {
      fetch(`/api/game/${initialSnapshot.gameId}/control`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "stop" }),
        keepalive: true,
      }).catch(() => {});
    }
  };

  // Stop only on actual tab close / hard unload (not React StrictMode unmount)
  useEffect(() => {
    window.addEventListener("beforeunload", stopMatchOnLeave);
    return () => {
      window.removeEventListener("beforeunload", stopMatchOnLeave);
    };
  }, [initialSnapshot.gameId]);

  const sendControl = async (
    action:
      | "pause"
      | "resume"
      | "next"
      | "end_negotiation"
      | "reveal"
      | "retry"
      | "stop"
      | "set_mode",
    progressionMode?: "automatic" | "manual"
  ) => {
    if (controlBusy && action !== "stop" && action !== "retry") return;
    setControlBusy(true);
    try {
      const res = await fetch(`/api/game/${snap.gameId}/control`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, progressionMode }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.snapshot) setSnap(data.snapshot);
      }
    } finally {
      setControlBusy(false);
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  };

  const latestMsgA = [...snap.currentMessages]
    .reverse()
    .find((m) => m.playerId === "A")?.publicMessage;
  const latestMsgB = [...snap.currentMessages]
    .reverse()
    .find((m) => m.playerId === "B")?.publicMessage;

  const latestStratA =
    snap.currentStrategiesA[snap.currentStrategiesA.length - 1];
  const latestStratB =
    snap.currentStrategiesB[snap.currentStrategiesB.length - 1];

  const allStratsA = [
    ...snap.rounds.flatMap((r) => r.privateStrategiesA),
    ...snap.currentStrategiesA,
  ];
  const allStratsB = [
    ...snap.rounds.flatMap((r) => r.privateStrategiesB),
    ...snap.currentStrategiesB,
  ];

  const revealedCurrentRound = snap.rounds.find(
    (r) => r.round === snap.currentRound
  );

  const remainingSec = Math.max(
    0,
    snap.config.maxNegotiationDurationSec - elapsedSec
  );

  const progressPct = Math.min(
    100,
    (snap.currentMessages.length /
      Math.max(1, snap.config.maxNegotiationMessages)) *
      100
  );

  const showRevealStage =
    snap.phase === "deciding" ||
    snap.phase === "ready_to_reveal" ||
    snap.phase === "revealing" ||
    snap.phase === "round_summary";

  if (recordingMode) {
    return (
      <RecordingStage
        playerA={snap.playerA}
        playerB={snap.playerB}
        rounds={snap.rounds}
        revealModelIdentity={snap.config.revealOpponentModelIdentity}
        onExit={() => setRecordingMode(false)}
      />
    );
  }

  return (
    <div
      ref={containerRef}
      className="min-h-screen bg-[#f6f7f9] text-slate-900"
    >
      <div className="mx-auto max-w-5xl px-4 py-5 space-y-5">
        {/* Clean Editorial Arena Card Container (matches reference proportions) */}
        <div className="rounded-3xl border border-slate-200 bg-white shadow-sm p-5 sm:p-7 space-y-6">
          {/* Top Bar */}
          <header className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Link
                href="/"
                onClick={stopMatchOnLeave}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Setup
              </Link>
              <div className="flex items-center gap-1.5 font-black tracking-tight text-slate-900 text-sm sm:text-base">
                <Swords className="h-4 w-4 text-amber-600" />
                AI ARENA
              </div>
            </div>

            <div className="flex items-center gap-3">
              {snap.phase === "negotiating" && (
                <span className="inline-flex items-center gap-1 text-xs font-mono text-slate-500">
                  <Clock className="h-3.5 w-3.5 text-amber-600" />
                  {remainingSec}s
                </span>
              )}
              <span className="text-xs sm:text-sm font-bold tracking-wider uppercase text-slate-500">
                ROUND {snap.currentRound || 1} / {snap.totalRounds}
              </span>
            </div>
          </header>

          {/* Hero Prize Pool + Progress Bar */}
          <div className="text-center space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-slate-400">
              SPLIT OR STEAL
            </div>
            <div className="text-4xl sm:text-5xl font-black tracking-tight text-amber-600 tabular-nums">
              {formatINR(snap.prizePool)}
            </div>
            <div className="text-xs sm:text-sm font-medium text-slate-500">
              {snap.paused
                ? "Paused"
                : snap.phase === "negotiating"
                ? `Negotiation · Message ${snap.currentMessages.length} / ${snap.config.maxNegotiationMessages}`
                : snap.phase.replace(/_/g, " ").toUpperCase()}
            </div>

            {/* Clean Progress Bar */}
            <div className="pt-2">
              <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-amber-500 transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Error Banner with Retry & Stop */}
          {snap.phase === "error" && snap.errorMessage && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              <div className="flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 shrink-0 text-red-600 mt-0.5" />
                <div>
                  <div className="font-bold">Provider Error — Match Paused</div>
                  <p className="mt-0.5 text-xs text-red-700">
                    {snap.errorMessage}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => sendControl("retry")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 px-3.5 py-2 text-xs font-bold text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Retry AI Call
                </button>
                <button
                  type="button"
                  onClick={() => sendControl("stop")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-300 bg-white hover:bg-red-100 px-3 py-2 text-xs font-semibold text-red-700"
                >
                  <Square className="h-3.5 w-3.5" />
                  Stop Match
                </button>
              </div>
            </div>
          )}

          {/* Stopped Banner */}
          {snap.phase === "stopped" && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-800">
              <div>
                <div className="font-bold">Match Stopped</div>
                <p className="text-xs text-slate-500">
                  All pending AI requests were cancelled cleanly.
                </p>
              </div>
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 px-4 py-2 text-xs font-bold text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Setup
              </Link>
            </div>
          )}

          {/* Completed Scoreboard OR Live Face-Off */}
          {snap.phase === "completed" && completedRecord ? (
            <FinalScoreboard
              record={completedRecord}
              onPlayAgain={() => (window.location.href = "/")}
            />
          ) : (
            <>
              {/* Side-by-Side Face-Off Stage */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                {/* Player A */}
                <div className="flex flex-col items-center">
                  <PrivateStrategyCloud
                    playerId="A"
                    playerName={snap.playerA.displayName}
                    currentStrategy={latestStratA}
                    history={allStratsA}
                    isThinking={snap.thinkingPlayer === "A"}
                    visible={snap.config.showPrivateStrategyBubbles}
                  />
                  <PlayerStageCard
                    player={snap.playerA}
                    earnings={snap.earningsA}
                    previousDecisions={snap.rounds.map((r) => r.decisionA)}
                    latestPublicMessage={latestMsgA}
                    isThinking={snap.thinkingPlayer === "A"}
                    isReady={snap.readyA}
                    isDecisionLocked={snap.decisionLockedA}
                    revealModelIdentity={
                      snap.config.revealOpponentModelIdentity
                    }
                  />
                </div>

                {/* Player B */}
                <div className="flex flex-col items-center">
                  <PrivateStrategyCloud
                    playerId="B"
                    playerName={snap.playerB.displayName}
                    currentStrategy={latestStratB}
                    history={allStratsB}
                    isThinking={snap.thinkingPlayer === "B"}
                    visible={snap.config.showPrivateStrategyBubbles}
                  />
                  <PlayerStageCard
                    player={snap.playerB}
                    earnings={snap.earningsB}
                    previousDecisions={snap.rounds.map((r) => r.decisionB)}
                    latestPublicMessage={latestMsgB}
                    isThinking={snap.thinkingPlayer === "B"}
                    isReady={snap.readyB}
                    isDecisionLocked={snap.decisionLockedB}
                    revealModelIdentity={
                      snap.config.revealOpponentModelIdentity
                    }
                  />
                </div>
              </div>

              {/* Decision Reveal Stage */}
              {showRevealStage && (
                <DecisionRevealStage
                  playerAName={snap.playerA.displayName}
                  playerBName={snap.playerB.displayName}
                  lockedA={snap.decisionLockedA}
                  lockedB={snap.decisionLockedB}
                  revealedRound={revealedCurrentRound}
                  waitingForManualReveal={snap.waitingForStep === "before_reveal"}
                  onTriggerReveal={() => sendControl("reveal")}
                />
              )}

              {/* Live Negotiation Transcript */}
              {snap.config.experimentalMode !== "silent_battle" && (
                <ConversationFeed
                  messages={snap.currentMessages}
                  thinkingPlayer={snap.thinkingPlayer}
                  playerAName={snap.playerA.displayName}
                  playerBName={snap.playerB.displayName}
                  maxMessages={snap.config.maxNegotiationMessages}
                  currentRound={snap.currentRound || 1}
                />
              )}
            </>
          )}
        </div>

        {/* Clean Controls Strip Below Stage */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs shadow-xs">
          <div className="flex flex-wrap items-center gap-2">
            {snap.phase !== "completed" && snap.phase !== "stopped" && (
              <>
                {snap.paused ? (
                  <button
                    type="button"
                    onClick={() => sendControl("resume")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 font-bold text-white"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Resume
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => sendControl("pause")}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 py-1.5 font-semibold text-slate-700"
                  >
                    <Pause className="h-3.5 w-3.5" />
                    Pause
                  </button>
                )}

                {snap.waitingForStep === "before_message" && (
                  <button
                    type="button"
                    onClick={() => sendControl("next")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 px-3 py-1.5 font-bold text-white"
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                    Next Message
                  </button>
                )}

                {snap.phase === "negotiating" && (
                  <button
                    type="button"
                    onClick={() => sendControl("end_negotiation")}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 px-3 py-1.5 font-semibold text-amber-800"
                  >
                    <Swords className="h-3.5 w-3.5" />
                    End Negotiation
                  </button>
                )}

                {snap.waitingForStep === "before_next_round" && (
                  <button
                    type="button"
                    onClick={() => sendControl("next")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 px-3.5 py-1.5 font-bold text-white"
                  >
                    Next Round
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    sendControl(
                      "set_mode",
                      snap.config.progressionMode === "automatic"
                        ? "manual"
                        : "automatic"
                    )
                  }
                  className="rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 py-1.5 font-semibold text-slate-700"
                >
                  Mode:{" "}
                  <span className="text-slate-900 uppercase">
                    {snap.config.progressionMode}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => sendControl("stop")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 px-3 py-1.5 font-semibold text-red-700"
                >
                  <Square className="h-3.5 w-3.5" />
                  Stop
                </button>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRecordingMode(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 py-1.5 font-semibold text-slate-700"
            >
              <Video className="h-3.5 w-3.5 text-violet-600" />
              Reel Recording Mode
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 py-1.5 text-slate-700"
              title="Toggle Fullscreen"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
