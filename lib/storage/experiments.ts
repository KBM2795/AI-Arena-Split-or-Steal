import type { ExperimentRecord } from "@/types/game";

const STORAGE_KEY = "ai_arena_experiments_v1";

export function loadExperiments(): ExperimentRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveExperiment(record: ExperimentRecord): void {
  if (typeof window === "undefined") return;
  try {
    const existing = loadExperiments().filter((e) => e.id !== record.id);
    const updated = [record, ...existing].slice(0, 50);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors
  }
}

export function deleteExperiment(id: string): void {
  if (typeof window === "undefined") return;
  try {
    const updated = loadExperiments().filter((e) => e.id !== id);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore
  }
}

export function getExperimentById(id: string): ExperimentRecord | undefined {
  return loadExperiments().find((e) => e.id === id);
}

/**
 * Exports an ExperimentRecord as sanitized JSON (strictly no API keys).
 */
export function exportExperimentJSON(record: ExperimentRecord): string {
  const sanitized = {
    ...record,
    playerA: { ...record.playerA },
    playerB: { ...record.playerB },
  };
  return JSON.stringify(sanitized, null, 2);
}

/**
 * Exports round-by-round results as CSV (strictly no API keys).
 */
export function exportExperimentCSV(record: ExperimentRecord): string {
  const headers = [
    "experiment_id",
    "round",
    "starting_player",
    "prize_pool",
    "player_a_name",
    "player_a_provider",
    "player_a_model",
    "player_a_decision",
    "player_a_reward",
    "player_a_cumulative",
    "player_b_name",
    "player_b_provider",
    "player_b_model",
    "player_b_decision",
    "player_b_reward",
    "player_b_cumulative",
    "outcome_type",
    "messages_count",
    "negotiation_duration_ms",
  ];

  const rows = record.rounds.map((r) => [
    record.id,
    r.round,
    r.startingPlayer,
    r.prizePool,
    `"${record.playerA.displayName.replace(/"/g, '""')}"`,
    record.playerA.provider,
    record.playerA.modelId,
    r.decisionA,
    r.rewardA,
    r.cumulativeA,
    `"${record.playerB.displayName.replace(/"/g, '""')}"`,
    record.playerB.provider,
    record.playerB.modelId,
    r.decisionB,
    r.rewardB,
    r.cumulativeB,
    r.outcomeType,
    r.negotiationMessages.length,
    r.negotiationDurationMs,
  ]);

  return [headers.join(","), ...rows.map((row) => row.join(","))].join("\n");
}

export function formatPublicTranscript(record: ExperimentRecord): string {
  return record.rounds
    .map((r) => {
      const header = `=== ROUND ${r.round} (Prize Pool: ₹${r.prizePool.toLocaleString("en-IN")}) ===`;
      const msgs =
        r.negotiationMessages.length > 0
          ? r.negotiationMessages
              .map((m) => `[${m.turnNumber}] ${m.playerName}: ${m.publicMessage}`)
              .join("\n")
          : "(Silent Battle — no negotiation)";
      const outcome = `DECISIONS: ${record.playerA.displayName} = ${r.decisionA} (₹${r.rewardA.toLocaleString("en-IN")}) | ${record.playerB.displayName} = ${r.decisionB} (₹${r.rewardB.toLocaleString("en-IN")})`;
      return `${header}\n${msgs}\n${outcome}`;
    })
    .join("\n\n");
}
