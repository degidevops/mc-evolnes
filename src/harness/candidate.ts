/**
 * Operasi pada Candidate di luar pembuatan: verifikasi integritas lineage
 * dan pencatatan EvaluationReport ke record kandidat (tanpa memutar state).
 */
import type { Candidate } from "./types.js";
import { isTerminal } from "./state-machine.js";

export interface IntegrityCheck {
  candidateGenomeHashMatches: boolean;
  parentGenomeHashMatches: boolean | null; // null = parent tidak disediakan
  contentDiffHashMatches: boolean;
}

/** Verifikasi silang Candidate vs spec (dan parent spec opsional). Lempar error bila mismatch. */
export function assertCandidateIntegrity(
  candidate: Candidate,
  candidateSpec: { contentHash: string },
  parentSpec?: { contentHash: string; protectedCoreHash: string; executionPolicyRef: { id: string; hash: string } },
): IntegrityCheck {
  const result: IntegrityCheck = {
    candidateGenomeHashMatches: candidate.candidateGenomeHash === candidateSpec.contentHash,
    parentGenomeHashMatches:
      parentSpec === undefined ? null : candidate.parentGenomeHash === parentSpec.contentHash,
    contentDiffHashMatches: candidate.contentDiffHash === candidate.mutation.diffRef.hash,
  };
  const failures: string[] = [];
  if (!result.candidateGenomeHashMatches) {
    failures.push(`candidateGenomeHash ${candidate.candidateGenomeHash} != spec.contentHash ${candidateSpec.contentHash}`);
  }
  if (result.parentGenomeHashMatches === false) failures.push("parentGenomeHash != parent spec contentHash");
  if (!result.contentDiffHashMatches) failures.push("contentDiffHash != mutation.diffRef.hash");
  if (failures.length) throw new Error(`Integritas kandidat ${candidate.id} gagal: ${failures.join("; ")}`);
  return result;
}

/** Terminal states di mana report baru tidak boleh disambungkan. */
// (isTerminal berasal dari state-machine)

/**
 * Lampirkan id evaluation report ke kandidat. Murni (input tidak dimutasi).
 * Menolak bila kandidat berada di state terminal atau id sudah tercatat.
 */
export function recordEvaluationReport(candidate: Candidate, reportId: string): Candidate {
  if (!reportId || typeof reportId !== "string") throw new Error("reportId wajib string non-kosong");
  if (isTerminal(candidate.state)) {
    throw new Error(`kandidat ${candidate.id} berada di state terminal (${candidate.state}); report tidak dapat dilampirkan`);
  }
  if (candidate.evaluationReportIds.includes(reportId)) return candidate;
  return { ...candidate, evaluationReportIds: [...candidate.evaluationReportIds, reportId] };
}
