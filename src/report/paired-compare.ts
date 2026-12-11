/**
 * Perbandingan berpasangan dua arm (baseline vs candidate) pada verifier
 * deterministik yang sama. Pairing berdasarkan urutan start time; HANYA
 * report ini yang menghasilkan statistik — tidak ada keputusan promosi di sini.
 */
import type { EvidenceReport } from "../replay/run.js";
import { mcnemarExact } from "../stats/binomial.js";

export interface ArmSummary {
  label: string;
  runs: number;
  pass: number;
  fail: number;
  unverified: number;
  meanCostUsd?: number;
  meanDurationMs?: number;
}

export interface PairedCompareReport {
  schemaVersion: "1";
  kind: "paired-comparison";
  taskId: string;
  taskVersion: string;
  baseline: ArmSummary;
  candidate: ArmSummary;
  discordant: { baselineOnly: number; candidateOnly: number };
  mcnemarP: number | null;
  notes: string[];
}

function summarize(label: string, reports: EvidenceReport[]): ArmSummary {
  const decisions = { pass: 0, fail: 0, unverified: 0 };
  const costs: number[] = [];
  const durations: number[] = [];
  for (const r of reports) {
    decisions[r.decision] += 1;
    if (r.agentTrace) costs.push(r.agentTrace.costUsd);
    if (r.agent?.durationMs !== undefined) durations.push(r.agent.durationMs);
  }
  return {
    label,
    runs: reports.length,
    ...decisions,
    ...(costs.length ? { meanCostUsd: costs.reduce((a, b) => a + b, 0) / costs.length } : {}),
    ...(durations.length ? { meanDurationMs: durations.reduce((a, b) => a + b, 0) / durations.length } : {}),
  };
}

/** Pair runs berpasangan menurut (taskId, taskVersion, urutan startedAt). */
export function pairedCompare(baseline: EvidenceReport[], candidate: EvidenceReport[]): PairedCompareReport {
  if (baseline.length === 0 || candidate.length === 0) {
    throw new Error("paired-compare: kedua arm harus memiliki >= 1 run");
  }
  const first = baseline[0]!;
  for (const r of [...baseline, ...candidate]) {
    if (r.taskId !== first.taskId || r.taskVersion !== first.taskVersion) {
      throw new Error("paired-compare: semua evidence harus untuk task/versi yang sama");
    }
  }
  const n = Math.min(baseline.length, candidate.length);
  const sort = (xs: EvidenceReport[]) => [...xs].sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  const pairs = Array.from({ length: n }, (_, i) => [sort(baseline)[i]!, sort(candidate)[i]!] as const);
  let baselineOnly = 0;
  let candidateOnly = 0;
  for (const [a, b] of pairs) {
    const aPass = a.decision === "pass";
    const bPass = b.decision === "pass";
    if (aPass && !bPass) baselineOnly += 1;
    else if (!aPass && bPass) candidateOnly += 1;
  }
  return {
    schemaVersion: "1",
    kind: "paired-comparison",
    taskId: first.taskId,
    taskVersion: first.taskVersion,
    baseline: summarize(baseline[0]!.label ?? "baseline", baseline),
    candidate: summarize(candidate[0]!.label ?? "candidate", candidate),
    discordant: { baselineOnly, candidateOnly },
    mcnemarP: mcnemarExact(baselineOnly, candidateOnly),
    notes: [
      "Pairing menurut urutan startedAt; bukan evaluasi heldout. n kecil → p-value hanya indikatif.",
      "Ini laporan deskriptif, BUKAN putusan promosi. Gate promosi adalah komponen terpisah (Fase 3).",
      baseline.length !== candidate.length
        ? `Arm sizes berbeda (${baseline.length} vs ${candidate.length}); hanya ${n} pasangan pertama yang dipakai untuk McNemar.`
        : "Arm sizes sama.",
    ],
  };
}
