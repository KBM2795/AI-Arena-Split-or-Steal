"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { History, Lock, Sparkles, X } from "lucide-react";
import type { PlayerId, PrivateStrategyEntry } from "@/types/game";
import { cn } from "@/lib/utils";

interface PrivateStrategyCloudProps {
  playerId: PlayerId;
  playerName: string;
  currentStrategy?: PrivateStrategyEntry;
  history: PrivateStrategyEntry[];
  isThinking: boolean;
  visible: boolean;
  compact?: boolean;
}

export function PrivateStrategyCloud({
  playerId,
  playerName,
  currentStrategy,
  history,
  isThinking,
  visible,
  compact = false,
}: PrivateStrategyCloudProps) {
  const [displayedText, setDisplayedText] = useState("");
  const [showHistoryModal, setShowHistoryModal] = useState(false);

  const fullText = currentStrategy?.strategy ?? "";

  useEffect(() => {
    if (!fullText) {
      setDisplayedText("");
      return;
    }

    let index = 0;
    setDisplayedText("");
    const interval = setInterval(() => {
      index += 1;
      setDisplayedText(fullText.slice(0, index));
      if (index >= fullText.length) {
        clearInterval(interval);
      }
    }, 16);

    return () => clearInterval(interval);
  }, [fullText, currentStrategy?.id]);

  if (!visible) return null;

  const isA = playerId === "A";
  const bubbleStyle = isA
    ? "border-blue-200 bg-blue-50/75"
    : "border-violet-200 bg-violet-50/75";
  const labelColor = isA ? "text-blue-700" : "text-violet-700";
  const dotBorder = isA
    ? "border-blue-300 bg-blue-50"
    : "border-violet-300 bg-violet-50";
  const dotPulse = isA ? "bg-blue-500" : "bg-violet-500";

  return (
    <div className="relative flex flex-col items-center w-full">
      {/* Clean Pill-Cloud Strategy Bubble */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className={cn(
          "relative w-full rounded-3xl border px-5 py-3.5 transition-colors",
          bubbleStyle,
          compact ? "min-h-[84px] px-4 py-3" : "min-h-[100px]"
        )}
      >
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <div className="flex items-center gap-1.5">
            <Lock className={cn("h-3 w-3", labelColor)} />
            <span
              className={cn(
                "text-[11px] font-bold tracking-[0.08em] uppercase",
                labelColor
              )}
            >
              PRIVATE STRATEGY
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {currentStrategy?.changedFromPrevious && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-300 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                <Sparkles className="h-2.5 w-2.5" />
                Shifted
              </span>
            )}
            {!compact && history.length > 0 && (
              <button
                type="button"
                onClick={() => setShowHistoryModal(true)}
                className="inline-flex items-center gap-1 rounded-full bg-white/80 hover:bg-white border border-slate-200 px-2 py-0.5 text-[10px] font-medium text-slate-600 transition-colors"
                title="View strategy history"
              >
                <History className="h-2.5 w-2.5" />
                {history.length}
              </button>
            )}
          </div>
        </div>

        <div className="min-h-[40px] flex items-center">
          {isThinking && !fullText ? (
            <div className="flex items-center gap-2 text-slate-500 text-sm">
              <span>Formulating strategy</span>
              <span className="flex gap-1">
                {[0, 1, 2].map((i) => (
                  <motion.span
                    key={i}
                    className={cn("h-1.5 w-1.5 rounded-full", dotPulse)}
                    animate={{ y: [0, -3, 0], opacity: [0.35, 1, 0.35] }}
                    transition={{
                      repeat: Infinity,
                      duration: 0.9,
                      delay: i * 0.15,
                    }}
                  />
                ))}
              </span>
            </div>
          ) : fullText ? (
            <p
              className={cn(
                "text-slate-800 leading-snug font-medium",
                compact ? "text-xs sm:text-sm" : "text-sm"
              )}
            >
              {displayedText}
            </p>
          ) : (
            <p className="text-xs text-slate-400 italic">
              Waiting for {playerName}&apos;s strategy...
            </p>
          )}
        </div>
      </motion.div>

      {/* Descending Circular Thought Dots */}
      <div className="flex flex-col items-center gap-1 my-1.5">
        <div className={cn("h-2.5 w-2.5 rounded-full border", dotBorder)} />
        <div className={cn("h-1.5 w-1.5 rounded-full border", dotBorder)} />
      </div>

      {/* Strategy History Modal */}
      <AnimatePresence>
        {showHistoryModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4"
            onClick={() => setShowHistoryModal(false)}
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Lock className={cn("h-4 w-4", labelColor)} />
                  <h3 className="font-bold text-slate-900">
                    {playerName} — Private Strategy Timeline
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowHistoryModal(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="max-h-80 overflow-y-auto space-y-2.5 pr-1">
                {history.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3"
                  >
                    <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                      <span>
                        Round {item.round} ·{" "}
                        {item.phase === "final_decision"
                          ? "Final Decision"
                          : `Turn ${item.turnNumber}`}
                      </span>
                      {item.changedFromPrevious && (
                        <span className="text-amber-700 font-semibold">
                          Strategy Shifted
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-slate-800">{item.strategy}</p>
                  </div>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
