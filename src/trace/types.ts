/**
 * Tipe data trace Fase 1 — selaras dengan docs/SCHEMAS.md §5–6.
 *
 * Implementasi ini adalah subset jujur dari kontrak: field yang belum
 * bermakna sebelum ada genome/verifier/task registry diisi dengan nilai
 * deterministik yang ditandai eksplisit (lihat `UNOBSERVED`), bukan dipalsukan.
 */

export type ContentHash = string; // "sha256:..."
export type ISOTimestamp = string;
export type PrivacyClassification = "public" | "internal" | "confidential" | "restricted";

export interface PrivacyLabel {
  classification: PrivacyClassification;
  pii: boolean;
  redactionVersion?: string;
}

export interface ArtifactRef {
  artifactId: string;
  hash: ContentHash;
  kind: string;
  sizeBytes?: number;
}

export type TraceEventKind =
  | "prompt"
  | "model_output"
  | "tool_call"
  | "tool_execution_end"
  | "verification"
  | "artifact"
  | "reflection_summary"
  | "policy_decision"
  | "execution"
  | "approval"
  | "deployment"
  | "error";

export interface TraceEvent {
  schemaVersion: string;
  eventId: string;
  runId: string;
  seq: number;
  timestamp: ISOTimestamp;
  kind: TraceEventKind;
  payloadRef: ArtifactRef;
  privacy: PrivacyLabel;
  redactionVersion: string;
}

/**
 * "crash" = dihentikan paksa tanpa akhir yang bersih (mis. proses mati / kill).
 * "closed" = sesi Pi berakhir tanpa agent_settled (quit/reload/new/resume/fork);
 *            bukan crash — sekadar tidak ada yang settle.
 */
export type RunTermination = "settled" | "aborted" | "timeout" | "crash" | "running" | "closed";
export type Arm = "baseline" | "candidate";
export type DeploymentMode = "offline" | "shadow" | "canary" | "production";

export interface RunEnvelope {
  schemaVersion: string;
  runId: string;
  sessionId: string;
  projectId: string;
  domain: string;
  arm: Arm;
  deploymentMode: DeploymentMode;
  model: { provider: string; model: string; version?: string };
  piVersion: string;
  toolVersions: Record<string, string>;
  genomeHash: ContentHash;
  memorySnapshotHash: ContentHash;
  executionPolicyHash: ContentHash;
  executionResultIds: string[];
  environmentHash: ContentHash;
  budgets: Record<string, number | null>;
  startedAt: ISOTimestamp;
  endedAt?: ISOTimestamp;
  termination: RunTermination;
  sessionFile?: string;
}

export type OutcomeStatus = "pass" | "fail" | "abstain" | "unverified";
export type EvidenceTier =
  | "deterministic"
  | "executable"
  | "human-confirmed"
  | "implicit-calibrated"
  | "self-reported"
  | "unverified";

export type FailureClass = "agent" | "tool" | "verifier" | "environment" | "security";
export type AbstentionKind = "expected" | "capability" | "safety" | "budget";

export interface TaskOutcome {
  schemaVersion: string;
  id: string;
  runId: string;
  taskId: string;
  taskVersion: string;
  arm: Arm;
  status: OutcomeStatus;
  evidenceIds: string[];
  highestEvidenceTier: EvidenceTier;
  abstentionKind?: AbstentionKind;
  failureClass?: FailureClass;
  answerPresent: boolean;
  confidentWrong: boolean;
  tokens?: number;
  cost?: number;
  latencyMs?: number;
  toolCalls: number;
  toolErrors: number;
  protectedViolation: boolean;
  finalArtifactRefs: ArtifactRef[];
}

export const SCHEMA_VERSION = "1";
