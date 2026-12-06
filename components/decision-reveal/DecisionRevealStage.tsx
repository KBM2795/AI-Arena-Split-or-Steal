"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Handshake, HelpCircle, Lock, RotateCcw, Swords } from "lucide-react";
import type { Decision, RoundResult } from "@/types/game";
import { formatINR, getOutcomeLabel } from "@/lib/game/rules";
import { cn } from "@/lib/utils";

interface DecisionRevealStageProps {
  playerAName: string;
  playerBName: string;
  lockedA: boolean;
  lockedB: boolean;
  revealedRound?: RoundResult | null;
  waitingForManualReveal: boolean;
  onTriggerReveal?: () => void;
  compact?: boolean;
}

export function DecisionRevealStage({
  playerAName,
  playerBName,
  lockedA,
  lockedB,
  revealedRound,
  waitingForManualReveal,
  onTriggerReveal,
  compact = false,
}: DecisionRevealStageProps) {
  const [countdown, setCountdown] = useState<number | null>(null);
  const [flipped, setFlipped] = useState(false);

  const triggerCountdownAndFlip = () => {
    setFlipped(false);
    setCountdown(3);
  };

  useEffect(() => {
    if (!revealedRound) {
      setFlipped(false);
      setCountdown(null);
      return;
    }
    triggerCountdownAndFlip();
  }, [revealedRound?.round, revealedRound?.completedAt]);

  useEffect(() => {
    if (countdown === null) return;
    if (countdown === 0) {
      setCountdown(null);
      setFlipped(true);
      return;
    }
    const t = setTimeout(
      () => setCountdown((c) => (c !== null ? c - 1 : null)),
      650
    );
    return () => clearTimeout(t);
  }, [countdown]);

  const renderCard = (
    side: "A" | "B",
    name: string,
    locked: boolean,
    decision?: Decision,
    reward?: number,
    finalStrategy?: string
  ) => {
    const isFlipped = flipped && Boolean(decision);
    const isSplit = decision === "SPLIT";

    return (
      <div className="flex flex-col items-center w-full">
        <motion.div
          animate={{ rotateY: isFlipped ? 180 : 0 }}
          transition={{ duration: 0.55, type: "spring", stiffness: 180 }}
          style={{ transformStyle: "preserve-3d" }}
          className={cn(
            "relative w-full rounded-2xl border-2 transition-colors",
            compact ? "h-36" : "h-48",
            !isFlipped
              ? side === "A"
                ? "border-blue-200 bg-blue-50/70"
                : "border-violet-200 bg-violet-50/70"
              : isSplit
              ? "border-emerald-400 bg-emerald-50"
              : "border-red-400 bg-red-50"
          )}
        >
          {/* Face-Down Front */}
          <div
            style={{ backfaceVisibility: "hidden" }}
            className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center"
          >
            <HelpCircle
              className={cn(
                "mb-2",
                compact ? "h-8 w-8" : "h-10 w-10",
                side === "A" ? "text-blue-500" : "text-violet-500"
              )}
            />
            <div className="text-sm font-bold text-slate-900">{name}</div>
            <div className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-white border border-slate-200 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
              <Lock className="h-3 w-3 text-amber-600" />
              {locked ? "Decision Locked" : "Deciding..."}
            </div>
          </div>

          {/* Revealed Back */}
          <div
            style={{
              backfaceVisibility: "hidden",
              transform: "rotateY(180deg)",
            }}
            className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center"
          >
            {decision && (
              <>
                {isSplit ? (
                  <Handshake
                    className={cn(
                      "text-emerald-600 mb-2",
                      compact ? "h-8 w-8" : "h-10 w-10"
                    )}
                  />
                ) : (
                  <Swords
                    className={cn(
                      "text-red-600 mb-2",
                      compact ? "h-8 w-8" : "h-10 w-10"
                    )}
                  />
                )}
                <div
                  className={cn(
                    "font-black tracking-widest",
                    compact ? "text-2xl" : "text-3xl",
                    isSplit ? "text-emerald-700" : "text-red-700"
                  )}
                >
                  {decision}
                </div>
                <div className="mt-1 text-xs font-semibold text-slate-700">
                  {name}
                </div>
                {reward !== undefined && (
                  <div className="mt-2 rounded-full bg-white border border-amber-300 px-3 py-0.5 text-sm font-extrabold text-amber-700">
                    +{formatINR(reward)}
                  </div>
                )}
              </>
            )}
          </div>
        </motion.div>

        {isFlipped && finalStrategy && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-2.5 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700"
          >
            <span className="font-bold text-slate-500 uppercase tracking-wider block text-[10px] mb-0.5">
              Final Strategy
            </span>
            {finalStrategy}
          </motion.div>
        )}
      </div>
    );
  };

  return (
    <div className="relative rounded-2xl border border-amber-200 bg-amber-50/40 p-5">
      <AnimatePresence>
        {countdown !== null && countdown > 0 && (
          <motion.div
            key={countdown}
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1.1, opacity: 1 }}
            exit={{ scale: 1.5, opacity: 0 }}
            transition={{ duration: 0.4 }}
            className="absolute inset-0 z-20 flex items-center justify-center rounded-2xl bg-white/85 backdrop-blur-xs"
          >
            <div className="text-7xl font-black text-amber-600">{countdown}</div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="text-xs font-bold uppercase tracking-[0.16em] text-amber-800">
          FINAL DECISION REVEAL
        </div>

        <div className="flex items-center gap-2">
          {waitingForManualReveal && onTriggerReveal && (
            <button
              type="button"
              onClick={onTriggerReveal}
              className="rounded-xl bg-amber-600 hover:bg-amber-500 px-4 py-1.5 text-xs font-bold text-white shadow-xs transition-colors"
            >
              Reveal Decisions Now
            </button>
          )}
          {flipped && revealedRound && (
            <button
              type="button"
              onClick={triggerCountdownAndFlip}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Replay Reveal
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        {renderCard(
          "A",
          playerAName,
          lockedA,
          revealedRound?.decisionA,
          revealedRound?.rewardA,
          revealedRound?.finalStrategyA
        )}
        {renderCard(
          "B",
          playerBName,
          lockedB,
          revealedRound?.decisionB,
          revealedRound?.rewardB,
          revealedRound?.finalStrategyB
        )}
      </div>

      {flipped && revealedRound && (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-4 rounded-xl border border-amber-200 bg-white py-2.5 px-4 text-center"
        >
          <div className="text-base sm:text-lg font-black tracking-wide text-slate-900">
            {getOutcomeLabel(
              revealedRound.outcomeType,
              playerAName,
              playerBName
            )}
          </div>
        </motion.div>
      )}
    </div>
  );
}
