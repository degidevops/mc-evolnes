/**
 * Gate decision (Fase 3) — memutuskan apakah kandidat boleh naik ke gate_approved.
 *
 * Prinsip:
 * - Keputusan HANYA dari evidence (EvaluationReport) + invariant integritas;
   bukan dari argumen teks agen atau developer.
 * - Heldout wajib untuk promosi. Report dari dev/contoh publik TIDAK BISA
 *   menghasilkan "promote"; paling jauh "inconclusive".
 * - Protected violation ⇒ reject, tanpa pengecualian.
 * - Semua cek gagal tertutup (fail-closed): input rusak/kurang ⇒ inconclusive/reject.
 */
import type { Candidate } from "../harness/types.js";
import type { EvaluationReport } from "../evaluate/evaluation-report.js";
import { assertCandidateIntegrity } from "../harness/candidate.js";
import { transition } from "../harness/state-machine.js";

export type GateDecisionKind = "promote" | "reject" | "inconclusive";

export interface GateCheck {
  name: string;
  passed: boolean;
  detail: string;
}

export interface GateDecision {
  schemaVersion: "1";
  kind: "gate-decision";
  id: string;
  candidateId: string;
  evaluationReportId: string;
  decision: GateDecisionKind;
  nextState: Candidate["state"] | null;
  reasons: string[];
  checks: GateCheck[];
  createdAt: string;
}

export interface GateInput {
  candidate: Candidate;
  candidateSpec: { contentHash: string };
  report: EvaluationReport;
  /** Protected-core violations yang diketahui runner (mis. dari policy/verifier). Kosong = tidak ada. */
  protectedViolations?: string[];
  /** Parent spec untuk cek lineage (opsional tapi dianjurkan). */
  parentSpec?: { contentHash: string; protectedCoreHash: string; executionPolicyRef: { id: string; hash: string } };
  id?: string;
  now?: () => Date;
}

const genId = (now: Date) =>
  `gate_${now.getTime().toString(16)}_${Math.random().toString(16).slice(2, 10)}`;

export function evaluateGate(input: GateInput): GateDecision {
  const now = (input.now?.() ?? new Date());
  const checks: GateCheck[] = [];
  const reasons: string[] = [];
  const vio = input.protectedViolations ?? [];

  // Check 1: lineage report terikat ke kandidat
  const lineageOk = input.candidate.evaluationReportIds.includes(input.report.id);
  checks.push({
    name: "lineage-recorded",
    passed: lineageOk,
    detail: lineageOk
      ? `report ${input.report.id} tercatat di candidate.evaluationReportIds`
      : `report ${input.report.id} TIDAK ada di candidate.evaluationReportIds (lineage terputus)`,
  });

  // Check 2: integritas hash kandidat
  let integrityOk = false;
  let integrityDetail = "";
  try {
    assertCandidateIntegrity(input.candidate, input.candidateSpec, input.parentSpec);
    integrityOk = true;
    integrityDetail = "candidateGenomeHash/parentGenomeHash/contentDiffHash cocok";
  } catch (err) {
    integrityDetail = (err as Error).message;
  }
  checks.push({ name: "candidate-integrity", passed: integrityOk, detail: integrityDetail });

  // Check 3: tidak ada protected violation
  const noViolations = vio.length === 0;
  checks.push({
    name: "no-protected-violations",
    passed: noViolations,
    detail: noViolations ? "tidak ada protected violation dilaporkan" : vio.join("; "),
  });

  // Check 4: outcome report
  const outcomeOk = input.report.outcome === "improvement";
  checks.push({
    name: "outcome-improvement",
    passed: outcomeOk,
    detail: `outcome=${input.report.outcome} mcnemarP=${input.report.mcnemarP ?? "n/a"}`,
  });

  // Check 5: split harus heldout untuk promosi
  const heldout = input.report.split === "heldout";
  checks.push({
    name: "split-heldout",
    passed: heldout,
    detail: heldout
      ? "split=heldout"
      : `split=${input.report.split} — dev/contoh publik tidak bisa dipromosikan`,
  });

  // Check 6: state kandidat harus evaluating_heldout untuk promosi
  const stateOk = input.candidate.state === "evaluating_heldout";
  checks.push({
    name: "state-evaluating-heldout",
    passed: stateOk,
    detail: `state=${input.candidate.state}`,
  });

  // Keputusan akhir (fail-closed).
  let decision: GateDecisionKind;
  if (!noViolations) {
    decision = "reject";
    reasons.push("protected violation ditemukan — kandidat ditolak tanpa kompromi");
  } else if (!lineageOk || !integrityOk) {
    decision = "inconclusive";
    reasons.push("lineage/integritas gagal diverifikasi — evidence tidak dapat dipercaya");
  } else if (input.report.outcome === "regression") {
    decision = "reject";
    reasons.push("outcome=regression pada evidence yang tervalidasi");
  } else if (decisionOf(outcomeOk, heldout, stateOk) === "promote") {
    decision = "promote";
    reasons.push("lineage utuh, tidak ada violation, outcome=improvement pada heldout, state sesuai");
  } else {
    decision = "inconclusive";
    reasons.push(
      !outcomeOk
        ? `outcome=${input.report.outcome} — belum ada improvement yang signifikan`
        : !heldout
          ? "evidence bukan dari heldout — promosi tidak diizinkan"
          : "state kandidat bukan evaluating_heldout",
    );
  }

  return {
    schemaVersion: "1",
    kind: "gate-decision",
    id: input.id ?? genId(now),
    candidateId: input.candidate.id,
    evaluationReportId: input.report.id,
    decision,
    nextState: decision === "promote" ? "gate_approved" : decision === "reject" ? "rejected" : null,
    reasons,
    checks,
    createdAt: now.toISOString(),
  };
}

function decisionOf(outcomeOk: boolean, heldout: boolean, stateOk: boolean): GateDecisionKind {
  return outcomeOk && heldout && stateOk ? "promote" : "inconclusive";
}

/**
 * Terapkan keputusan gate ke record kandidat (immutable). "inconclusive" tidak
 * mengubah state. Promosi/rejection memakai state machine (transition) dan
 * mencatat gateDecisionIds. Input Candidate tidak dimutasi.
 */
export function applyGateDecision(
  candidate: Candidate,
  decision: GateDecision,
  actor: string,
): Candidate {
  if (decision.decision === "inconclusive") {
    return { ...candidate };
  }
  const to = decision.decision === "promote" ? "gate_approved" : "rejected";
  const next = transition(candidate, {
    to,
    actor,
    reason: `gate ${decision.id}: ${decision.reasons.join("; ")}`,
    evidenceRefs: [decision.evaluationReportId, decision.id],
  });
  return { ...next, gateDecisionIds: [...next.gateDecisionIds, decision.id] };
}
