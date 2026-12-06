"use client";

import React from "react";
import { motion } from "motion/react";
import { CheckCircle2, Lock } from "lucide-react";
import type { Decision, PublicPlayerInfo } from "@/types/game";
import { formatINR } from "@/lib/game/rules";
import { ProviderLogo } from "@/components/players/ProviderLogo";
import { cn } from "@/lib/utils";

interface PlayerStageCardProps {
  player: PublicPlayerInfo;
  earnings: number;
  previousDecisions: Decision[];
  latestPublicMessage?: string;
  isThinking: boolean;
  isReady: boolean;
  isDecisionLocked: boolean;
  revealModelIdentity: boolean;
  compact?: boolean;
}

export function PlayerStageCard({
  player,
  earnings,
  previousDecisions,
  latestPublicMessage,
  isThinking,
  isReady,
  isDecisionLocked,
  revealModelIdentity,
  compact = false,
}: PlayerStageCardProps) {
  const isA = player.id === "A";

  const earningsColor = isA ? "text-blue-600" : "text-violet-600";
  const publicBoxStyle = isA
    ? "border-blue-200/90 bg-blue-50/55"
    : "border-violet-200/90 bg-violet-50/55";
  const publicLabelColor = isA ? "text-blue-700" : "text-violet-700";

  return (
    <div className="flex flex-col items-center w-full gap-3">
      {/* Centered Avatar + Identity + Earnings (matches reference layout) */}
      <div className="flex flex-col items-center text-center py-1">
        <motion.div
          animate={isThinking ? { scale: [1, 1.04, 1] } : { scale: 1 }}
          transition={{ repeat: isThinking ? Infinity : 0, duration: 1.3 }}
          className={cn(
            "rounded-2xl p-0.5 transition-shadow",
            isThinking &&
              (isA
                ? "ring-2 ring-blue-400 ring-offset-2 ring-offset-[#f6f7f9]"
                : "ring-2 ring-violet-400 ring-offset-2 ring-offset-[#f6f7f9]")
          )}
        >
          <ProviderLogo
            provider={player.provider}
            size={compact ? "md" : "lg"}
          />
        </motion.div>

        <h2 className="mt-2.5 text-base sm:text-lg font-bold text-slate-900">
          {player.displayName}
        </h2>

        <div
          className={cn(
            "mt-0.5 text-xl sm:text-2xl font-extrabold tracking-tight tabular-nums",
            earningsColor
          )}
        >
          {formatINR(earnings)}
        </div>

        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
          <span>Player {player.id}</span>
          {revealModelIdentity && (
            <>
              <span>·</span>
              <span className="font-mono text-[11px] truncate max-w-[140px]">
                {player.modelId}
              </span>
            </>
          )}
        </div>

        {/* Status / Previous Decisions */}
        <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5 min-h-[22px]">
          {isDecisionLocked ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-300 px-2 py-0.5 text-[10px] font-bold text-amber-800">
              <Lock className="h-2.5 w-2.5" />
              Locked
            </span>
          ) : isReady ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-300 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
              <CheckCircle2 className="h-2.5 w-2.5" />
              Ready
            </span>
          ) : null}

          {previousDecisions.map((d, idx) => (
            <span
              key={idx}
              title={`Round ${idx + 1}: ${d}`}
              className={cn(
                "rounded-md px-1.5 py-0.5 text-[10px] font-bold",
                d === "SPLIT"
                  ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                  : "bg-red-100 text-red-800 border border-red-200"
              )}
            >
              R{idx + 1}:{d === "SPLIT" ? "SP" : "ST"}
            </span>
          ))}
        </div>
      </div>

      {/* Public Message Box */}
      <div
        className={cn(
          "w-full rounded-2xl border px-4 py-3 text-left transition-all",
          publicBoxStyle,
          compact ? "min-h-[72px]" : "min-h-[84px]"
        )}
      >
        <div
          className={cn(
            "text-[11px] font-bold uppercase tracking-[0.08em] mb-1",
            publicLabelColor
          )}
        >
          PUBLIC MESSAGE
        </div>
        {latestPublicMessage ? (
          <p className="text-sm leading-snug text-slate-900 font-medium">
            {latestPublicMessage}
          </p>
        ) : (
          <p className="text-xs text-slate-400 italic">
            No public message yet this round.
          </p>
        )}
      </div>
    </div>
  );
}
