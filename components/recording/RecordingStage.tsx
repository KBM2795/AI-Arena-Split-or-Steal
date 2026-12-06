"use client";

import React, { useEffect, useState } from "react";
import { Play, Pause, RotateCcw, Swords, X } from "lucide-react";
import type { RoundResult, PublicPlayerInfo } from "@/types/game";
import { formatINR } from "@/lib/game/rules";
import { PrivateStrategyCloud } from "@/components/thought-bubble/PrivateStrategyCloud";
import { PlayerStageCard } from "@/components/players/PlayerStageCard";
import { DecisionRevealStage } from "@/components/decision-reveal/DecisionRevealStage";
import { cn } from "@/lib/utils";

type AspectRatio = "9:16" | "16:9" | "1:1";

interface RecordingStageProps {
  playerA: PublicPlayerInfo;
  playerB: PublicPlayerInfo;
  rounds: RoundResult[];
  revealModelIdentity: boolean;
  onExit: () => void;
}

export function RecordingStage({
  playerA,
  playerB,
  rounds,
  revealModelIdentity,
  onExit,
}: RecordingStageProps) {
  const [aspect, setAspect] = useState<AspectRatio>("9:16");
  const [selectedRoundIdx, setSelectedRoundIdx] = useState(
    Math.max(0, rounds.length - 1)
  );
  const [stepIndex, setStepIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<number>(1);

  const round = rounds[selectedRoundIdx];
  const totalSteps = round ? round.negotiationMessages.length + 1 : 0;

  useEffect(() => {
    setStepIndex(0);
    setPlaying(true);
  }, [selectedRoundIdx]);

  useEffect(() => {
    if (!playing || !round) return;
    if (stepIndex >= totalSteps) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => {
      setStepIndex((s) => s + 1);
    }, Math.round(1800 / speed));
    return () => clearTimeout(timer);
  }, [playing, stepIndex, totalSteps, speed, round]);

  if (!round) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#f6f7f9] text-slate-900 p-6">
        <p className="text-slate-600 mb-4">
          Complete at least one round to use Recording Replay Mode.
        </p>
        <button
          type="button"
          onClick={onExit}
          className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white"
        >
          Back to Arena
        </button>
      </div>
    );
  }

  const visibleMessages = round.negotiationMessages.slice(0, stepIndex);
  const latestA = [...visibleMessages].reverse().find((m) => m.playerId === "A");
  const latestB = [...visibleMessages].reverse().find((m) => m.playerId === "B");

  const stratA = round.privateStrategiesA.find(
    (s) => s.turnNumber === latestA?.turnNumber
  );
  const stratB = round.privateStrategiesB.find(
    (s) => s.turnNumber === latestB?.turnNumber
  );

  const showReveal = stepIndex >= totalSteps;

  const frameClass =
    aspect === "9:16"
      ? "w-[390px] h-[693px] sm:w-[420px] sm:h-[746px]"
      : aspect === "1:1"
      ? "w-[540px] h-[540px]"
      : "w-full max-w-5xl aspect-video";

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-200 p-3 overflow-auto">
      {/* Floating Control Strip */}
      <div className="mb-3 flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white px-3 py-2 text-xs shadow-sm">
        {(["9:16", "16:9", "1:1"] as AspectRatio[]).map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setAspect(r)}
            className={cn(
              "rounded-lg px-2.5 py-1 font-bold",
              aspect === r
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-700"
            )}
          >
            {r}
          </button>
        ))}

        <select
          value={selectedRoundIdx}
          onChange={(e) => setSelectedRoundIdx(Number(e.target.value))}
          className="rounded-lg bg-slate-100 px-2 py-1 text-slate-800"
        >
          {rounds.map((r, i) => (
            <option key={r.round} value={i}>
              Round {r.round}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-slate-800 font-semibold"
        >
          {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {playing ? "Pause" : "Play"}
        </button>

        <button
          type="button"
          onClick={() => {
            setStepIndex(0);
            setPlaying(true);
          }}
          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-slate-800 font-semibold"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Restart
        </button>

        <select
          value={speed}
          onChange={(e) => setSpeed(Number(e.target.value))}
          className="rounded-lg bg-slate-100 px-2 py-1 text-slate-800"
        >
          <option value={0.75}>0.75x</option>
          <option value={1}>1x</option>
          <option value={1.5}>1.5x</option>
          <option value={2}>2x</option>
        </select>

        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1 rounded-lg bg-red-50 text-red-700 border border-red-200 px-2.5 py-1 font-semibold"
        >
          <X className="h-3.5 w-3.5" />
          Exit
        </button>
      </div>

      {/* Clean Light Recording Frame */}
      <div
        className={cn(
          "relative flex flex-col justify-between overflow-hidden rounded-3xl border border-slate-200 bg-white px-5 py-8 shadow-xl",
          frameClass
        )}
      >
        <div className="text-center">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-slate-500">
            <Swords className="h-3.5 w-3.5 text-amber-600" />
            AI ARENA · ROUND {round.round}
          </div>
          <div className="text-3xl font-black text-amber-600 mt-0.5 tabular-nums">
            {formatINR(round.prizePool)}
          </div>
        </div>

        {showReveal ? (
          <DecisionRevealStage
            playerAName={playerA.displayName}
            playerBName={playerB.displayName}
            lockedA={true}
            lockedB={true}
            revealedRound={round}
            waitingForManualReveal={false}
            compact
          />
        ) : (
          <div className="grid grid-cols-2 gap-3 my-auto">
            <div className="space-y-1">
              <PrivateStrategyCloud
                playerId="A"
                playerName={playerA.displayName}
                currentStrategy={stratA}
                history={[]}
                isThinking={false}
                visible={true}
                compact
              />
              <PlayerStageCard
                player={playerA}
                earnings={round.cumulativeA - round.rewardA}
                previousDecisions={[]}
                latestPublicMessage={latestA?.publicMessage}
                isThinking={false}
                isReady={Boolean(latestA?.readyToDecide)}
                isDecisionLocked={false}
                revealModelIdentity={revealModelIdentity}
                compact
              />
            </div>

            <div className="space-y-1">
              <PrivateStrategyCloud
                playerId="B"
                playerName={playerB.displayName}
                currentStrategy={stratB}
                history={[]}
                isThinking={false}
                visible={true}
                compact
              />
              <PlayerStageCard
                player={playerB}
                earnings={round.cumulativeB - round.rewardB}
                previousDecisions={[]}
                latestPublicMessage={latestB?.publicMessage}
                isThinking={false}
                isReady={Boolean(latestB?.readyToDecide)}
                isDecisionLocked={false}
                revealModelIdentity={revealModelIdentity}
                compact
              />
            </div>
          </div>
        )}

        <div className="text-center text-[11px] font-semibold tracking-wider text-slate-400">
          SPLIT OR STEAL · AUTONOMOUS AI
        </div>
      </div>
    </div>
  );
}
