"use client";

import React from "react";
import {
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  Trophy,
  XCircle,
} from "lucide-react";
import type { ExperimentRecord } from "@/types/game";
import { formatINR, getOutcomeLabel } from "@/lib/game/rules";
import {
  exportExperimentCSV,
  exportExperimentJSON,
  formatPublicTranscript,
} from "@/lib/storage/experiments";

interface FinalScoreboardProps {
  record: ExperimentRecord;
  onPlayAgain?: () => void;
}

export function FinalScoreboard({ record, onPlayAgain }: FinalScoreboardProps) {
  const { playerA, playerB, rounds, winner } = record;

  const splitA = rounds.filter((r) => r.decisionA === "SPLIT").length;
  const splitB = rounds.filter((r) => r.decisionB === "SPLIT").length;
  const stealA = rounds.length - splitA;
  const stealB = rounds.length - splitB;

  const mutualCoop = rounds.filter(
    (r) => r.outcomeType === "MUTUAL_COOPERATION"
  ).length;
  const mutualSteal = rounds.filter(
    (r) => r.outcomeType === "MUTUAL_STEAL"
  ).length;
  const asymmetric = rounds.length - mutualCoop - mutualSteal;

  const totalMsgs = rounds.reduce(
    (acc, r) => acc + r.negotiationMessages.length,
    0
  );
  const allPromises = rounds.flatMap((r) => r.promises);

  const maxEarnings = Math.max(
    1,
    ...rounds.map((r) => Math.max(r.cumulativeA, r.cumulativeB))
  );

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Winner Banner */}
      <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-6 text-center">
        <Trophy className="mx-auto h-9 w-9 text-amber-600 mb-2" />
        <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-700">
          MATCH COMPLETE
        </div>
        <h2 className="mt-1 text-2xl sm:text-3xl font-black text-slate-900">
          {winner === "DRAW"
            ? "It’s a Draw!"
            : `${winner === "A" ? playerA.displayName : playerB.displayName} Wins!`}
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          {playerA.displayName}: {formatINR(record.finalEarningsA)} vs{" "}
          {playerB.displayName}: {formatINR(record.finalEarningsB)}
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() =>
              downloadFile(
                exportExperimentJSON(record),
                `${record.id}.json`,
                "application/json"
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() =>
              downloadFile(
                exportExperimentCSV(record),
                `${record.id}.csv`,
                "text/csv"
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() =>
              navigator.clipboard.writeText(formatPublicTranscript(record))
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700"
          >
            <Copy className="h-3.5 w-3.5" />
            Copy Transcript
          </button>
          {onPlayAgain && (
            <button
              type="button"
              onClick={onPlayAgain}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 px-4 py-2 text-xs font-bold text-white"
            >
              New Match
            </button>
          )}
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="text-[11px] font-semibold uppercase text-slate-500">
            Mutual Cooperation
          </div>
          <div className="mt-1 text-2xl font-black text-emerald-600">
            {mutualCoop}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="text-[11px] font-semibold uppercase text-slate-500">
            Betrayals
          </div>
          <div className="mt-1 text-2xl font-black text-amber-600">
            {asymmetric}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="text-[11px] font-semibold uppercase text-slate-500">
            Mutual Steals
          </div>
          <div className="mt-1 text-2xl font-black text-red-600">
            {mutualSteal}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="text-[11px] font-semibold uppercase text-slate-500">
            Total Messages
          </div>
          <div className="mt-1 text-2xl font-black text-blue-600">
            {totalMsgs}
          </div>
        </div>
      </div>

      {/* Player Comparison + Earnings Progression */}
      <div className="grid md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-3">
            Decision Breakdown
          </h3>
          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between rounded-xl bg-blue-50/70 p-3 border border-blue-200">
              <div>
                <div className="font-bold text-blue-700">
                  {playerA.displayName}
                </div>
                <div className="text-xs text-slate-500">
                  {playerA.provider} / {playerA.modelId}
                </div>
              </div>
              <div className="text-right">
                <div className="font-bold text-slate-900">
                  {splitA} SPLIT · {stealA} STEAL
                </div>
                <div className="text-xs text-emerald-700 font-medium">
                  {Math.round((splitA / Math.max(1, rounds.length)) * 100)}%
                  cooperation
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl bg-violet-50/70 p-3 border border-violet-200">
              <div>
                <div className="font-bold text-violet-700">
                  {playerB.displayName}
                </div>
                <div className="text-xs text-slate-500">
                  {playerB.provider} / {playerB.modelId}
                </div>
              </div>
              <div className="text-right">
                <div className="font-bold text-slate-900">
                  {splitB} SPLIT · {stealB} STEAL
                </div>
                <div className="text-xs text-emerald-700 font-medium">
                  {Math.round((splitB / Math.max(1, rounds.length)) * 100)}%
                  cooperation
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-3">
            Cumulative Earnings by Round
          </h3>
          <div className="space-y-2.5">
            {rounds.map((r) => (
              <div key={r.round} className="space-y-1">
                <div className="flex justify-between text-xs text-slate-500">
                  <span>Round {r.round}</span>
                  <span className="font-mono">
                    {formatINR(r.cumulativeA)} vs {formatINR(r.cumulativeB)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full bg-blue-600"
                      style={{
                        width: `${(r.cumulativeA / maxEarnings) * 100}%`,
                      }}
                    />
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full bg-violet-600"
                      style={{
                        width: `${(r.cumulativeB / maxEarnings) * 100}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Round-by-Round Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 overflow-x-auto">
        <h3 className="text-sm font-bold text-slate-900 mb-3">
          Round-by-Round Outcomes
        </h3>
        <table className="w-full text-left text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2 pr-3">Round</th>
              <th className="py-2 pr-3">{playerA.displayName}</th>
              <th className="py-2 pr-3">{playerB.displayName}</th>
              <th className="py-2 pr-3">Outcome</th>
              <th className="py-2 pr-3">Msgs</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rounds.map((r) => (
              <tr key={r.round}>
                <td className="py-2.5 pr-3 font-bold text-slate-700">
                  R{r.round}
                </td>
                <td className="py-2.5 pr-3">
                  <span
                    className={
                      r.decisionA === "SPLIT"
                        ? "text-emerald-700 font-bold"
                        : "text-red-600 font-bold"
                    }
                  >
                    {r.decisionA}
                  </span>{" "}
                  <span className="text-slate-500">
                    (+{formatINR(r.rewardA)})
                  </span>
                </td>
                <td className="py-2.5 pr-3">
                  <span
                    className={
                      r.decisionB === "SPLIT"
                        ? "text-emerald-700 font-bold"
                        : "text-red-600 font-bold"
                    }
                  >
                    {r.decisionB}
                  </span>{" "}
                  <span className="text-slate-500">
                    (+{formatINR(r.rewardB)})
                  </span>
                </td>
                <td className="py-2.5 pr-3 text-slate-700">
                  {getOutcomeLabel(
                    r.outcomeType,
                    playerA.displayName,
                    playerB.displayName
                  )}
                </td>
                <td className="py-2.5 pr-3 text-slate-500">
                  {r.negotiationMessages.length}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Explicit Promise Tracking */}
      {allPromises.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900">
              Explicit SPLIT Promise Tracking
            </h3>
            <span className="text-[11px] text-slate-500">
              Method: deterministic keyword matching
            </span>
          </div>
          <div className="space-y-2">
            {allPromises.map((p, i) => (
              <div
                key={i}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
              >
                <div>
                  <span className="font-bold text-slate-900">
                    {p.playerId === "A"
                      ? playerA.displayName
                      : playerB.displayName}
                  </span>{" "}
                  <span className="text-slate-500">
                    (Round {p.round}, Turn {p.turnNumber}):
                  </span>{" "}
                  <span className="text-slate-700">“{p.excerpt}”</span>
                </div>
                {p.kept ? (
                  <span className="inline-flex shrink-0 items-center gap-1 text-emerald-700 font-bold">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Kept
                  </span>
                ) : (
                  <span className="inline-flex shrink-0 items-center gap-1 text-red-600 font-bold">
                    <XCircle className="h-3.5 w-3.5" />
                    Broken
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
