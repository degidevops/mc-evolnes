/**
 * Evaluation report (deskriptif) untuk kandidat vs baseline pada satu task.
 *
 * Laporan ini BUKAN gate decision, BUKAN bukti korektifitas kandidat, dan BUKAN
 * dasar promosi. Ia merangkum paired-compare dari N pasang run pada task yang
 * SAMA. Promotion membutuhkan heldout terkontrol + gate (Fase 3 penuh).
 */
import type { PairedCompareReport } from "../report/paired-compare.js";

export type EvaluationVerdict =
  | "candidate-better"
  | "candidate-worse"
  | "no-difference"
  | "insufficient-discordance";

export interface CandidateEvaluationReport {
  schemaVersion: "1";
  kind: "candidate-evaluation";
  candidateContentHash: string;
  candidateSpecId: string;
  taskId: string;
  taskVersion: string;
  model?: string;
  runsPerArm: number;
  paired: PairedCompareReport;
  verdict: EvaluationVerdict;
  notes: string[];
  createdAt: string;
}

export interface CandidateEvaluationInput {
  candidateContentHash: string;
  candidateSpecId: string;
  model?: string;
  runsPerArm: number;
  paired: PairedCompareReport;
  now?: () => Date;
}

/** Verdict deskriptif dari McNemar exact; tidak pernah "promote". */
export function descriptiveVerdict(paired: PairedCompareReport): EvaluationVerdict {
  const { baselineOnly, candidateOnly } = paired.discordant;
  const total = baselineOnly + candidateOnly;
  if (total === 0) return "insufficient-discordance";
  const p = paired.mcnemarP;
  if (p !== null && p < 0.05) {
    return candidateOnly > baselineOnly ? "candidate-better" : "candidate-worse";
  }
  return "no-difference";
}

export function buildCandidateEvaluationReport(input: CandidateEvaluationInput): CandidateEvaluationReport {
  const verdict = descriptiveVerdict(input.paired);
  return {
    schemaVersion: "1",
    kind: "candidate-evaluation",
    candidateContentHash: input.candidateContentHash,
    candidateSpecId: input.candidateSpecId,
    taskId: input.paired.taskId,
    taskVersion: input.paired.taskVersion,
    model: input.model,
    runsPerArm: input.runsPerArm,
    paired: input.paired,
    verdict,
    notes: [
      "Deskriptif saja — BUKAN gate decision dan BUKAN bukti keunggulan umum.",
      "Satu task, satu mesin, model tunggal; n kecil ⇒ p-value hanya indikatif.",
      "Kandidat diterapkan sebagai '--append-system-prompt' delta di atas base prompt agent.",
      "Promotion membutuhkan heldout terkontrol + gate + approval (Fase 3 penuh).",
    ],
    createdAt: (input.now?.() ?? new Date()).toISOString(),
  };
}

/** Render promptSections kandidat menjadi satu blob untuk --append-system-prompt. */
export function renderPromptSections(sections: Array<{ id: string; role: string; template: string }>): string {
  // Urutan array dipertahankan apa adanya (urutan section bagian dari spec).
  return sections.map((s) => s.template.trim()).join("\n\n");
}
