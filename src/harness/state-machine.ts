/**
 * Candidate lifecycle state machine (subset OPERATIONS.md/SCHEMAS.md §9).
 * Transition ilegal melempar error — tidak ada "permissive fallback".
 * Tidak ada efek samping: fungsi murni, caller yang mencatat/persist.
 */
import type { Candidate, CandidateState, StateTransition } from "./types.js";

const TRANSITIONS: Readonly<Record<CandidateState, readonly CandidateState[]>> = {
  draft: ["validating", "rejected"],
  validating: ["evaluating_dev", "rejected"],
  awaiting_execution_approval: ["evaluating_dev", "rejected"],
  evaluating_dev: ["evaluating_heldout", "paused", "rejected", "quarantined"],
  evaluating_heldout: ["gate_approved", "paused", "rejected", "quarantined"],
  gate_approved: ["awaiting_activation_approval", "rejected"],
  awaiting_activation_approval: ["canary_early", "paused", "rejected"],
  canary_early: ["canary_expanded", "rolled_back", "paused", "quarantined"],
  canary_expanded: ["active", "rolled_back", "paused", "quarantined"],
  active: ["paused", "rolled_back", "deprecated"],
  paused: ["evaluating_dev", "evaluating_heldout", "awaiting_activation_approval", "rejected"],
  quarantined: ["rolled_back", "rejected"],
  rejected: [],
  rolled_back: ["deprecated"],
  deprecated: [],
};

export function allowedTransitions(from: CandidateState): readonly CandidateState[] {
  return TRANSITIONS[from];
}

export function canTransition(from: CandidateState, to: CandidateState): boolean {
  return TRANSITIONS[from].includes(to);
}

/** Terminal states menghasilkan rekaman permanen; tidak ada jalan kembali. */
export function isTerminal(state: CandidateState): boolean {
  return TRANSITIONS[state].length === 0;
}

export interface TransitionInput {
  to: CandidateState;
  actor: string;
  reason: string;
  at?: string;
  approvalId?: string;
  evidenceRefs?: string[];
}

/** Mengembalikan Candidate BARU dengan stateHistory diperpanjang; input tidak dimutasi. */
export function transition(candidate: Candidate, input: TransitionInput): Candidate {
  if (!canTransition(candidate.state, input.to)) {
    throw new Error(
      `illegal state transition ${candidate.state} -> ${input.to} for candidate ${candidate.id}`,
    );
  }
  if (!input.actor.trim() || !input.reason.trim()) {
    throw new Error("transition requires non-empty actor and reason");
  }
  const record: StateTransition = {
    from: candidate.state,
    to: input.to,
    at: input.at ?? new Date().toISOString(),
    actor: input.actor,
    reason: input.reason,
    ...(input.approvalId ? { approvalId: input.approvalId } : {}),
    ...(input.evidenceRefs ? { evidenceRefs: input.evidenceRefs } : {}),
  };
  return {
    ...candidate,
    state: input.to,
    stateHistory: [...candidate.stateHistory, record],
  };
}
