/**
 * EvaluationReport (subset jujur dari docs/SCHEMAS.md §10) untuk arm dev.
 *
 * Laporan ini DESKRIPTIF: satu task, satu mesin, model tunggal, n kecil.
 * `outcome` bersifat indikatif (dari McNemar exact) dan BUKAN keputusan gate.
 * Promotion hanya lewat gate + heldout + approval (Fase 3 penuh).
 */
import { randomBytes } from "node:crypto";
import type { Candidate } from "../harness/types.js";
import type { PairedCompareReport } from "../report/paired-compare.js";
import { descriptiveVerdict } from "./report.js";

export type EvaluationOutcome = "improvement" | "regression" | "no-difference" | "inconclusive";

export interface ArmScoreVector {
  pass: number;
  fail: number;
  unverified: number;
  meanCostUsd?: number;
  meanDurationMs?: number;
}

export interface EvaluationReport {
  schemaVersion: "1";
  id: string;
  kind: "evaluation-report";
  candidateId: string;
  candidateGenomeHash: string;
  parentGenomeHash: string;
  candidateSpecId: string;
  domain: Candidate["domain"];
  /** Split label evaluasi ini. Contoh publik = "dev-public-example", BUKAN heldout. */
  split: string;
  pairing: {
    method: "startedAt-order";
    matchedRunPairs: number;
    discordantPairs: { baselineOnly: number; candidateOnly: number };
  };
  baseline: ArmScoreVector;
  candidate: ArmScoreVector;
  mcnemarP: number | null;
  outcome: EvaluationOutcome;
  verdict: string;
  evidenceRefs: string[];
  notes: string[];
  createdAt: string;
}

export interface BuildEvaluationReportInput {
  candidate: Candidate;
  candidateSpecId: string;
  paired: PairedCompareReport;
  evidenceRefs: string[];
  /** Default: "dev-public-example". Heldout hanya dengan protokol terpisah. */
  split?: string;
  now?: () => Date;
}

const VERDICT_TO_OUTCOME: Record<string, EvaluationOutcome> = {
  "candidate-better": "improvement",
  "candidate-worse": "regression",
  "no-difference": "no-difference",
  "insufficient-discordance": "inconclusive",
};

export function buildEvaluationReport(input: BuildEvaluationReportInput): EvaluationReport {
  const verdict = descriptiveVerdict(input.paired);
  const paired = input.paired;
  const arm = (src: typeof paired.baseline): ArmScoreVector => ({
    pass: src.pass,
    fail: src.fail,
    unverified: src.unverified,
    ...(src.meanCostUsd !== undefined ? { meanCostUsd: src.meanCostUsd } : {}),
    ...(src.meanDurationMs !== undefined ? { meanDurationMs: src.meanDurationMs } : {}),
  });
  const a = arm(paired.baseline);
  const b = arm(paired.candidate);
  return {
    schemaVersion: "1",
    id: `eval_${randomBytes(8).toString("hex")}`,
    kind: "evaluation-report",
    candidateId: input.candidate.id,
    candidateGenomeHash: input.candidate.candidateGenomeHash,
    parentGenomeHash: input.candidate.parentGenomeHash,
    candidateSpecId: input.candidateSpecId,
    domain: input.candidate.domain,
    split: input.split ?? "dev-public-example",
    pairing: {
      method: "startedAt-order",
      matchedRunPairs: Math.min(paired.baseline.runs, paired.candidate.runs),
      discordantPairs: { ...paired.discordant },
    },
    baseline: a,
    candidate: b,
    mcnemarP: paired.mcnemarP,
    outcome: VERDICT_TO_OUTCOME[verdict] ?? "inconclusive",
    verdict,
    evidenceRefs: [...input.evidenceRefs],
    notes: [
      "Deskriptif saja — BUKAN gate decision, BUKAN bukti korektifitas kandidat, BUKAN dasar promosi.",
      (input.split ?? "dev-public-example") === "heldout"
        ? "split=heldout: evaluasi satu-kali-pakai per kandidat; jangan dipakai untuk iterasi development."
        : `split=${input.split ?? "dev-public-example"}: task contoh publik; bukan heldout dan bukan estimasi deployment.`,
      "Pairing menurut urutan startedAt; n kecil ⇒ p-value hanya indikatif.",
      "Kandidat diterapkan sebagai '--append-system-prompt' delta di atas base prompt agent.",
    ],
    createdAt: (input.now?.() ?? new Date()).toISOString(),
  };
}
