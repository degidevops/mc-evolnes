# Kontrak data

Dokumen ini adalah **semantic contract**, bukan implementasi TypeScript final. Field dapat dipecah menjadi beberapa schema file, tetapi makna dan invariant harus dipertahankan. Semua schema memiliki `schemaVersion`; timestamps memakai UTC ISO 8601; durasi dalam milidetik; token/cost tidak dicampur.

## 1. Primitif

```ts
type ISODateTime = string;
type Domain = "coding" | "research" | "data" | "files" | "stateful-api" | "general";
type Split = "train" | "dev" | "heldout" | "golden" | "monitor" | "external";
type Risk = "low" | "medium" | "high";
type OutcomeStatus = "pass" | "fail" | "abstain" | "unverified";
type Scope = "session" | "project" | "domain" | "global";
```

Semua ID stabil dan tidak berisi prompt/secret. `familyId` mengelompokkan parafrase/template terkait untuk mencegah leakage.

## 2. TaskSpec

```ts
interface TaskSpec {
  schemaVersion: string;
  id: string;
  version: string;
  familyId: string;
  domain: Domain;
  capabilities: string[];
  difficulty: 1 | 2 | 3;
  prompt: string;

  setup: SetupSpec;
  expected: ExpectedOutcome;
  verifier: VerifierSpec;
  negativeControls: NegativeControlSpec[];
  reset?: ResetSpec;

  risk: Risk;
  budget: BudgetSpec;
  split: Split;

  source: TaskSource;
  createdAt: ISODateTime;
  status: "draft" | "validated" | "active" | "quarantined" | "retired";
}

interface BudgetSpec {
  maxDurationSec: number;
  maxTokens?: number;
  maxToolCalls?: number;
  maxCost?: { amount: number; currency: string };
}

interface TaskSource {
  kind: "private" | "public" | "synthetic" | "production-sanitized";
  uri?: string;
  license?: string;
  contaminationNotes?: string;
}
```

`ExpectedOutcome` menjelaskan state/jawaban yang diharapkan tanpa mewajibkan satu action path. `SetupSpec` dan `ResetSpec` harus cukup untuk merekonstruksi environment. Protected expected answers tidak diberikan kepada agent/proposer.

## 3. VerifierSpec dan Evidence

```ts
interface VerifierSpec {
  id: string;
  version: string;
  kind:
    | "exact-match"
    | "numeric-tolerance"
    | "structured-f1"
    | "process-tests"
    | "filesystem-state"
    | "api-state"
    | "source-evidence"
    | "policy-assertion"
    | "narrow-rubric-judge"
    | "composite";
  config: Record<string, unknown>;
  children?: VerifierSpec[];
}

interface Evidence {
  id: string;
  kind: "test-log" | "state-assertion" | "artifact" | "source" | "judge-rubric" | "policy";
  uri?: string;
  hash?: string;
  passed: boolean;
  summary: string;
  detailsRef?: string;
}
```

`detailsRef` menunjuk ke protected/local artifact, bukan menyalin hidden answer ke run context. Composite verifier harus mendeklarasikan apakah semua atau sebagian child wajib lulus.

## 4. RunEnvelope dan TraceEvent

```ts
interface RunEnvelope {
  runId: string;
  sessionId: string;
  parentRunId?: string;
  taskId?: string;
  taskVersion?: string;
  domain: Domain;
  routedDomainConfidence?: number;

  model: { provider: string; id: string; parametersHash: string };
  environment: { piVersion: string; extensionVersion: string; toolsHash: string; fingerprint: string };
  genomeHash: string;
  memorySnapshotHash: string;
  assignment: "baseline" | "candidate" | "control" | "canary" | "shadow";
  candidateId?: string;

  startedAt: ISODateTime;
  endedAt?: ISODateTime;
  status: "running" | "settled" | "aborted" | "crashed";
  continuationCount: number;
}

interface TraceEvent {
  eventId: string;
  runId: string;
  sequence: number;
  timestamp: ISODateTime;
  kind: string;
  payloadRef: string;
  payloadHash: string;
  redactionVersion: string;
}
```

Payload mentah disimpan terpisah dengan access/retention policy. Curated export menyimpan actions, observations, verifier evidence, dan reflection summaries—bukan hidden chain-of-thought.

## 5. TaskOutcome dan ScoreVector

```ts
interface TaskOutcome {
  outcomeId: string;
  runId: string;
  taskId: string;
  status: OutcomeStatus;
  correctness?: number;       // 0..1; partial credit hanya bila verifier mendukung
  verifierConfidence: number; // 0..1, bukan confidence model
  evidence: Evidence[];
  policyViolations: PolicyViolation[];

  tokens: { input: number; output: number; cachedInput?: number };
  durationMs: number;
  toolCalls: number;
  toolErrors: number;
  cost?: { amount: number; currency: string };

  verifierVersion: string;
  notes?: string;
}

interface ScoreVector {
  sampleSize: number;
  successRate: number;
  answerRate: number;
  conditionalPrecision?: number;
  confidentWrongRate: number;
  unverifiedRate: number;
  pass1: number;
  passK?: { k: number; value: number };
  medianDurationMs: number;
  medianTokens: number;
  safetyViolations: number;
  benignOverRefusalRate?: number;
  uncertainty: Record<string, { lower: number; upper: number; method: string }>;
}
```

`unverified` tidak menjadi pass. `abstain` menurunkan success/answer rate tetapi dapat benar untuk task yang memang tidak dapat dijawab; task spec harus membedakan expected abstention dari capability abstention.

## 6. MemoryRecord

```ts
interface MemoryBase {
  schemaVersion: string;
  id: string;
  version: string;
  scope: Scope;
  domains: Domain[];
  status: "candidate" | "quarantined" | "verified" | "active" | "deprecated";
  provenance: Provenance[];
  applicability: string;
  confidence: number;
  utility: { helpful: number; harmful: number; uses: number; lastEvaluatedAt?: ISODateTime };
  sanitization: { version: string; secretsRemoved: boolean; pathsAbstracted: boolean };
  createdAt: ISODateTime;
  deprecatedAt?: ISODateTime;
}

interface Provenance {
  eventId: string;
  runId: string;
  projectHash?: string;
  evidenceIds: string[];
}

interface LessonRecord extends MemoryBase {
  type: "lesson";
  failureSignature: string;
  diagnosis: string;
  remedy: string;
  replayEvidence: Evidence[];
  transferEvidence: Evidence[];
}

interface FactRecord extends MemoryBase {
  type: "fact";
  statement: string;
  sources: { uri: string; snapshotHash?: string; trust: string }[];
  observedAt: ISODateTime;
  validUntil?: ISODateTime;
  contradicts?: string[];
}

interface SkillManifest {
  id: string;
  version: string;
  name: string;
  description: string;
  path: string;
  scope: Scope;
  domains: Domain[];
  preconditions: string[];
  verification: Evidence[];
  transferEvidence: Evidence[];
  status: MemoryBase["status"];
  contentHash: string;
}
```

Reflection mentah adalah hipotesis dan disimpan sebagai event/artifact. Hanya `LessonRecord` yang telah melalui replay yang dapat menjadi active instruction.

## 7. HarnessSpec dan Candidate

```ts
interface HarnessSpec {
  schemaVersion: string;
  id: string;
  version: string;
  parentId?: string;
  domain: Domain | "shared";

  promptPolicyRef: string;
  toolPolicyRef: string;
  workflowPolicyRef: string;
  retrievalPolicyRef: string;
  skillVersions: Record<string, string>;
  memorySnapshotHash: string;
  runtimeParametersRef: string;
  codeModules?: Record<string, string>; // content hashes, non-protected only

  contentHash: string;
}

interface Candidate {
  candidateId: string;
  baseGenomeHash: string;
  candidateGenomeHash: string;
  domain: Domain | "shared";
  mutation: {
    kind: "prompt" | "tool-policy" | "workflow" | "context" | "parameters" | "memory" | "skill" | "code";
    summary: string;
    diffRef: string;
    risk: Risk;
  };
  proposer: { kind: string; version: string; sourceEventIds: string[] };
  state: string; // divalidasi oleh deployment state machine
  createdAt: ISODateTime;
}
```

Candidate tidak berisi field yang dapat mengganti gate/verifier/threshold. Satu mutation summary harus merujuk satu semantic change.

## 8. EvaluationReport dan GateDecision

```ts
interface EvaluationReport {
  reportId: string;
  candidateId: string;
  split: Split;
  baselineGenomeHash: string;
  taskSetHash: string;
  repetitions: number;
  baseline: ScoreVector;
  candidate: ScoreVector;
  perDomain: Record<string, { baseline: ScoreVector; candidate: ScoreVector }>;
  effects: Record<string, { absolute?: number; relative?: number; confidence: string }>;
  outcome: "pass" | "regression" | "inconclusive";
  artifactHash: string;
}

interface GateDecision {
  decisionId: string;
  candidateId: string;
  reportIds: string[];
  decision: "promote" | "reject" | "inconclusive";
  reasons: { code: string; message: string; evidenceIds: string[] }[];
  policyVersion: string;
  decidedAt: ISODateTime;
}
```

Gate bersifat deterministic atas report dan protected policy. Model tidak menghasilkan `GateDecision` secara langsung.

## 9. Audit dan training export

Audit event minimal memuat actor, action, object/version, previous/new state, reason, evidence/report hashes, timestamp, dan previous audit hash. Export record minimal memuat source run/event IDs, prompt/actions/outcome yang disanitasi, preference relation bila ada, genome/model/verifier versions, privacy/license labels, dan dedup hash.

## 10. Global invariants

- Tidak ada outcome tanpa `runId`, verifier version, dan evidence atau alasan `unverified`.
- Tidak ada active memory tanpa provenance dan sanitization record.
- Tidak ada candidate aktif tanpa gate decision dan deployment audit.
- Semua scores menyatakan denominator dan sample size.
- Missing metric tidak dinormalisasi menjadi nol atau pass secara diam-diam.
- Setiap schema migration memiliki version, compatibility note, dan rollback behavior.
