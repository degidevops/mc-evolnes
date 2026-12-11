/**
 * Baseline report: agregasi N eksekusi replay (agent) pada satu task menjadi
 * ringkasan statistik sederhana. Ini BUKAN promotion evidence: tidak ada
 * heldout, tidak ada perbandingan kandidat — hanya pengukuran variance dan cost
 * baseline untuk SATU konfigurasi pada SATU task.
 */
import type { EvidenceReport } from "../replay/run.js";

export interface BaselineReport {
  schemaVersion: "1";
  kind: "baseline-report";
  taskId: string;
  taskVersion: string;
  model?: string;
  generatedAt: string;
  runs: number;
  decisions: { pass: number; fail: number; unverified: number };
  passRate: number;
  /** Wilson score interval 95% untuk pass rate. */
  passRateCI95: [number, number];
  durationMs: { min: number; mean: number; max: number; total: number };
  /** Agregasi dari agentTrace (hanya run yang berhasil diekstrak tracenya). */
  costUsd?: { min: number; mean: number; max: number; total: number };
  tokens?: { mean: number; total: number };
  toolErrorsTotal: number;
  traceRunsCounted: number;
  evidenceFiles: string[];
  notes: string[];
}

/** Wilson score interval (dua sisi) untuk proporsi binomial. */
export function wilsonInterval(k: number, n: number, z = 1.959963984540054): [number, number] {
  if (n === 0) return [0, 1];
  const p = k / n;
  const denom = 1 + (z * z) / n;
  const centre = p + (z * z) / (2 * n);
  const margin = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [Math.max(0, (centre - margin) / denom), Math.min(1, (centre + margin) / denom)];
}

export function summarizeBaseline(reports: EvidenceReport[], model?: string): BaselineReport {
  if (reports.length === 0) throw new Error("baseline: no runs to summarize");
  const first = reports[0]!;
  for (const r of reports) {
    if (r.taskId !== first.taskId || r.taskVersion !== first.taskVersion) {
      throw new Error("baseline: mixed tasks in aggregation");
    }
  }
  const decisions = { pass: 0, fail: 0, unverified: 0 };
  const durations: number[] = [];
  for (const r of reports) {
    decisions[r.decision] += 1;
    if (r.agent?.durationMs !== undefined) durations.push(r.agent.durationMs);
  }
  const n = reports.length;
  const mean = durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : 0;
  const traces = reports.map((r) => r.agentTrace).filter((t): t is NonNullable<typeof t> => !!t);
  const costs = traces.map((t) => t.costUsd);
  const tokens = traces.map((t) => t.tokens);
  const toolErrorsTotal = traces.reduce((sum, t) => sum + t.toolErrors, 0);
  return {
    schemaVersion: "1",
    kind: "baseline-report",
    taskId: first.taskId,
    taskVersion: first.taskVersion,
    model,
    generatedAt: new Date().toISOString(),
    runs: n,
    decisions,
    passRate: decisions.pass / n,
    passRateCI95: wilsonInterval(decisions.pass, n),
    durationMs: {
      min: durations.length ? Math.min(...durations) : 0,
      mean,
      max: durations.length ? Math.max(...durations) : 0,
      total: durations.reduce((a, b) => a + b, 0),
    },
    ...(traces.length
      ? {
          costUsd: {
            min: Math.min(...costs),
            mean: costs.reduce((a, b) => a + b, 0) / costs.length,
            max: Math.max(...costs),
            total: costs.reduce((a, b) => a + b, 0),
          },
          tokens: {
            mean: tokens.reduce((a, b) => a + b, 0) / tokens.length,
            total: tokens.reduce((a, b) => a + b, 0),
          },
        }
      : {}),
    toolErrorsTotal,
    traceRunsCounted: traces.length,
    evidenceFiles: [],
    notes: [
      "Evidence JSON per run lives in var/evidence/ (gitignored); this report does not enumerate it.",
      "Baseline measurement only; not promotion evidence and not a heldout result.",
      "passRateCI95 is a Wilson score interval; small n yields wide intervals — treat as unknown, not as a precise rate.",
      "Cost and token usage live in var/traces/<runId>/run.json; they are not yet aggregated here.",
    ],
  };
}
