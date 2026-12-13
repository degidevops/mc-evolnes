/**
 * Agregasi evaluasi kandidat LINTAS beberapa task publik (dev).
 *
 * Satu laporan per task diproduksi oleh `pairedCompare` (pairing startedAt-order).
 * Laporan agregat ini menambahkan ringkasan deskriptif: total run, diskordan
 * gabungan, McNemar pooled, dan Wilson CI pass-rate per task/arm.
 *
 * BUKAN gate decision, BUKAN bukti korektifitas, BUKAN heldout. Pemeringkatan
 * per task tetap yang utama; angka pooled hanya ringkasan kasar lintas task
 * (task tidak setara kesulitannya — jangan baca pooled sebagai estimasi
 * deployment).
 */
import type { EvidenceReport } from "../replay/run.js";
import { pairedCompare, type PairedCompareReport } from "./paired-compare.js";
import { wilsonInterval } from "./baseline.js";
import { mcnemarExact } from "../stats/binomial.js";
import { descriptiveVerdict, type EvaluationVerdict } from "../evaluate/report.js";

export interface TaskEvaluation {
  taskId: string;
  taskVersion: string;
  paired: PairedCompareReport;
  verdict: EvaluationVerdict;
  passRate: {
    baseline: { rate: number; ci95: [number, number] };
    candidate: { rate: number; ci95: [number, number] };
  };
  evidenceRefs: string[];
}

export interface MultiTaskEvaluationReport {
  schemaVersion: "1";
  kind: "multi-task-candidate-evaluation";
  candidateContentHash: string;
  candidateSpecId: string;
  model?: string;
  runsPerArm: number;
  tasks: TaskEvaluation[];
  /** Agregat kasar lintas task — bukan estimasi deployment. */
  pooled: {
    baseline: { runs: number; pass: number; fail: number; unverified: number };
    candidate: { runs: number; pass: number; fail: number; unverified: number };
    discordant: { baselineOnly: number; candidateOnly: number };
    mcnemarP: number | null;
  };
  /** Verdict kasar dari diskordan pooled; per-task verdict di atas tetap utama. */
  overallVerdict: EvaluationVerdict;
  evidenceRefs: string[];
  notes: string[];
  createdAt: string;
}

export interface TaskRunPair {
  taskId: string;
  baseline: EvidenceReport[];
  candidate: EvidenceReport[];
}

export function buildMultiTaskEvaluationReport(input: {
  candidateContentHash: string;
  candidateSpecId: string;
  model?: string;
  runsPerArm: number;
  pairs: TaskRunPair[];
  now?: () => Date;
}): MultiTaskEvaluationReport {
  if (input.pairs.length === 0) throw new Error("multi-task: minimal satu task");
  const tasks: TaskEvaluation[] = input.pairs.map((p) => {
    const paired = pairedCompare(p.baseline, p.candidate);
    const rate = (arm: PairedCompareReport["baseline"]) => ({
      rate: arm.runs ? arm.pass / arm.runs : 0,
      ci95: wilsonInterval(arm.pass, arm.runs),
    });
    return {
      taskId: p.taskId,
      taskVersion: paired.taskVersion,
      paired,
      verdict: descriptiveVerdict(paired),
      passRate: { baseline: rate(paired.baseline), candidate: rate(paired.candidate) },
      evidenceRefs: [...p.baseline, ...p.candidate]
        .map((r) => r.evidencePath)
        .filter((x): x is string => Boolean(x)),
    };
  });

  const pooled = tasks.reduce(
    (acc, t) => {
      for (const key of ["baseline", "candidate"] as const) {
        acc[key].runs += t.paired[key].runs;
        acc[key].pass += t.paired[key].pass;
        acc[key].fail += t.paired[key].fail;
        acc[key].unverified += t.paired[key].unverified;
      }
      acc.discordant.baselineOnly += t.paired.discordant.baselineOnly;
      acc.discordant.candidateOnly += t.paired.discordant.candidateOnly;
      return acc;
    },
    {
      baseline: { runs: 0, pass: 0, fail: 0, unverified: 0 },
      candidate: { runs: 0, pass: 0, fail: 0, unverified: 0 },
      discordant: { baselineOnly: 0, candidateOnly: 0 },
    },
  );

  const pooledAsPaired: PairedCompareReport = {
    schemaVersion: "1",
    kind: "paired-comparison",
    taskId: "multi-task-set",
    taskVersion: "dev-public",
    baseline: { label: "baseline", ...pooled.baseline },
    candidate: { label: "candidate", ...pooled.candidate },
    discordant: { ...pooled.discordant },
    mcnemarP: mcnemarExact(pooled.discordant.baselineOnly, pooled.discordant.candidateOnly),
    notes: [],
  };

  return {
    schemaVersion: "1",
    kind: "multi-task-candidate-evaluation",
    candidateContentHash: input.candidateContentHash,
    candidateSpecId: input.candidateSpecId,
    ...(input.model ? { model: input.model } : {}),
    runsPerArm: input.runsPerArm,
    tasks,
    pooled: { ...pooled, mcnemarP: pooledAsPaired.mcnemarP },
    overallVerdict: descriptiveVerdict(pooledAsPaired),
    evidenceRefs: tasks.flatMap((t) => t.evidenceRefs),
    notes: [
      "Deskriptif saja — BUKAN gate decision, BUKAN bukti korektifitas kandidat, BUKAN dasar promosi.",
      "Pooled McNemar adalah agregat kasar lintas task; per-task verdict tetap utama. Task tidak setara kesulitannya.",
      "Pairing per task menurut urutan startedAt; n kecil ⇒ p-value hanya indikatif.",
      "Kandidat diterapkan sebagai '--append-system-prompt' delta di atas base prompt agent.",
      "Promotion membutuhkan heldout terkontrol + gate + approval (Fase 3 penuh).",
    ],
    createdAt: (input.now?.() ?? new Date()).toISOString(),
  };
}
