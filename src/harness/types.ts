/**
 * Tipe-tipe harness/candidate yang diimplementasikan (subset dari docs/SCHEMAS.md §9).
 * Field yang belum dipakai tetap dideklarasikan agar dokumen dan kode sinkron.
 */

export type ContentHash = string; // "sha256:..."
export type ISOTimestamp = string;
export type Domain = "coding" | "research" | "data" | "files" | "stateful-api" | "general";
export type ExecutionProfile = "declarative" | "wasm-pure" | "node-full";

export interface VersionedRef { id: string; version: string; hash?: ContentHash }
export interface ProtectedRef { id: string; hash: ContentHash }
export interface ArtifactRef {
  artifactId: string;
  hash: ContentHash;
  kind: string;
  sizeBytes?: number;
}

export interface PromptSection {
  id: string;
  role: "system" | "instruction" | "context" | "safety";
  template: string;
  tokenBudget?: number;
}
export interface ToolPolicy {
  allowedTools: string[];
  deniedTools?: string[];
  networkAllowlist?: string[];
  writeScopes?: string[];
  maxToolCalls?: number;
  requireApproval?: string[];
}
export interface DeclarativeWorkflow {
  steps: Array<{ id: string; action: string; onSuccess?: string; onFailure?: string }>;
  maxSteps: number;
}
export interface ContextPolicy {
  maxContextTokens: number;
  retrieval?: { enabled: boolean; topK: number; tokenBudget: number };
  pinnedSections?: string[];
}
export interface RuntimeParameters {
  temperature?: number;
  topP?: number;
  maxOutputTokens?: number;
  seed?: number;
  [key: string]: unknown;
}
export interface CodeModuleRef { path: string; hash: ContentHash; profile: ExecutionProfile }

export interface HarnessSpec {
  schemaVersion: string;
  id: string;
  version: string;
  parentHash?: ContentHash;
  contentHash: ContentHash;
  domain: Domain;
  promptSections: PromptSection[];
  toolPolicy: ToolPolicy;
  workflow: DeclarativeWorkflow;
  contextPolicy: ContextPolicy;
  skillRefs: VersionedRef[];
  memorySnapshot: VersionedRef;
  runtimeParameters: RuntimeParameters;
  executionPolicyRef: ProtectedRef;
  codeModules: CodeModuleRef[];
  protectedCoreHash: ContentHash;
  createdAt: ISOTimestamp;
}

/** Subset tervalidasi dari SCHEMAS.md — input pembuat spec. */
export type HarnessSpecInput = Omit<HarnessSpec, "contentHash"> & { contentHash?: never };

export type CandidateState =
  | "draft"
  | "validating"
  | "awaiting_execution_approval"
  | "evaluating_dev"
  | "evaluating_heldout"
  | "gate_approved"
  | "awaiting_activation_approval"
  | "canary_early"
  | "canary_expanded"
  | "active"
  | "rejected"
  | "paused"
  | "quarantined"
  | "rolled_back"
  | "deprecated";

export interface StateTransition {
  from: CandidateState;
  to: CandidateState;
  at: ISOTimestamp;
  actor: string;
  reason: string;
  approvalId?: string;
  evidenceRefs?: string[];
}

export type MutationKind =
  | "prompt-section"
  | "tool-policy"
  | "workflow"
  | "context-policy"
  | "runtime-parameter"
  | "skill"
  | "code-module";

export interface MutationDescriptor {
  kind: MutationKind;
  target: string;
  /** Satu mutasi semantik per kandidat (invariant AGENTS.md #5). */
  semanticUnit: string;
  diffRef: ArtifactRef;
  rationale: string;
}

export interface ObjectiveSpec {
  kind: "targeted-improvement" | "non-regression" | "efficiency" | "broad-improvement";
  evidenceClass: "R" | "D" | "G";
  primaryMetric: string;
  clusterFamilyIds?: string[];
  minimumEffect?: number;
  nonInferiorityMargin?: number;
}

export interface EvaluationBudget {
  maxDevRuns?: number;
  maxHeldoutEvaluations: number;
  maxCandidatesPerRelease?: number;
  maxModelCost?: number | null;
  maxWallTimeMs?: number;
}

export interface Candidate {
  schemaVersion: string;
  id: string;
  domain: Domain;
  parentGenomeHash: ContentHash;
  candidateGenomeHash: ContentHash;
  diffRef: ArtifactRef;
  contentDiffHash: ContentHash;
  objective: ObjectiveSpec;
  mutation: MutationDescriptor;
  executionProfile: ExecutionProfile;
  evaluationBudget: EvaluationBudget;
  state: CandidateState;
  stateHistory: StateTransition[];
  evaluationReportIds: string[];
  gateDecisionIds: string[];
  approvalIds: string[];
  deploymentId?: string;
  createdAt: ISOTimestamp;
}
