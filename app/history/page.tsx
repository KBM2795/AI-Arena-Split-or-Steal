"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Trash2, Trophy, Video } from "lucide-react";
import type { ExperimentRecord } from "@/types/game";
import { deleteExperiment, loadExperiments } from "@/lib/storage/experiments";
import { formatINR } from "@/lib/game/rules";
import { FinalScoreboard } from "@/components/scoreboard/FinalScoreboard";
import { RecordingStage } from "@/components/recording/RecordingStage";

export default function HistoryPage() {
  const [experiments, setExperiments] = useState<ExperimentRecord[]>([]);
  const [selected, setSelected] = useState<ExperimentRecord | null>(null);
  const [replayRecord, setReplayRecord] = useState<ExperimentRecord | null>(
    null
  );

  useEffect(() => {
    const loaded = loadExperiments();
    setExperiments(loaded);
    if (loaded.length > 0) setSelected(loaded[0]);
  }, []);

  const handleDelete = (id: string) => {
    deleteExperiment(id);
    const updated = loadExperiments();
    setExperiments(updated);
    if (selected?.id === id) {
      setSelected(updated[0] ?? null);
    }
  };

  if (replayRecord) {
    return (
      <RecordingStage
        playerA={replayRecord.playerA}
        playerB={replayRecord.playerB}
        rounds={replayRecord.rounds}
        revealModelIdentity={replayRecord.config.revealOpponentModelIdentity}
        onExit={() => setReplayRecord(null)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#f6f7f9] text-slate-900 px-4 py-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Setup
            </Link>
            <h1 className="text-2xl font-black text-slate-900">
              Experiment History & Replays
            </h1>
          </div>
        </div>

        {experiments.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-xs">
            <Trophy className="mx-auto h-10 w-10 text-slate-300 mb-3" />
            <p className="text-slate-500 text-sm">
              No completed matches yet. Run a battle to save results and unlock
              replays and exports.
            </p>
          </div>
        ) : (
          <div className="grid lg:grid-cols-3 gap-6">
            <div className="space-y-2.5">
              {experiments.map((exp) => (
                <div
                  key={exp.id}
                  onClick={() => setSelected(exp)}
                  className={`cursor-pointer rounded-2xl border p-4 transition-all ${
                    selected?.id === exp.id
                      ? "border-slate-900 bg-white shadow-sm"
                      : "border-slate-200 bg-white/70 hover:bg-white"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                    <span>{new Date(exp.createdAt).toLocaleString()}</span>
                    <div className="flex items-center gap-1.5">
                      {exp.isMockRun && (
                        <span className="rounded bg-slate-100 border border-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                          MOCK
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDelete(exp.id);
                        }}
                        className="text-slate-400 hover:text-red-600"
                        title="Delete experiment"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="text-sm font-bold text-slate-900">
                    {exp.playerA.displayName} vs {exp.playerB.displayName}
                  </div>
                  <div className="mt-1 text-xs text-slate-600">
                    {formatINR(exp.finalEarningsA)} —{" "}
                    {formatINR(exp.finalEarningsB)} · {exp.rounds.length} rounds
                  </div>
                </div>
              ))}
            </div>

            <div className="lg:col-span-2 space-y-4">
              {selected && (
                <>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setReplayRecord(selected)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 px-4 py-2 text-xs font-bold text-white"
                    >
                      <Video className="h-3.5 w-3.5" />
                      Replay in Reel Recording Mode
                    </button>
                  </div>
                  <FinalScoreboard record={selected} />
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
