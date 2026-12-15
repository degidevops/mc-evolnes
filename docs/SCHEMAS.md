# Semantic schemas

Dokumen ini adalah kontrak logis, bukan implementasi runtime. Implementasi awal menggunakan TypeScript dengan runtime validation, versioned migrations, dan compatibility tests. JSON Schema/generated schemas dapat diturunkan, tetapi invariant lintas-record tetap memerlukan kode dan test.

Nama `mc-evolnes` bersifat platform-neutral. Version dalam contoh adalah semantic/schema version, bukan bukti bahwa implementasi telah tersedia.

## 1. Primitives

```ts
type SchemaVersion = string;
type ContentHash = string;       // "sha256:..."
type ISOTimestamp = string;

type Domain =
  | "coding"
  | "research"
  | "data"
  | "files"
  | "stateful-api"
  | "general";

type Difficulty = 1 | 2 | 3;
type Risk = "low" | "medium" | "high";
type Scope = "session" | "project" | "domain" | "global";
type Split = "train" | "dev" | "heldout" | "golden" | "monitor" | "external";
type OutcomeStatus = "pass" | "fail" | "abstain" | "unverified";
type EvaluationOutcome = "improvement" | "non-regression" | "regression" | "inconclusive";
type ExecutionProfile = "declarative" | "wasm-pure" | "node-full";
type EvidenceTier =
  | "deterministic"
  | "executable"
  | "human-confirmed"
  | "implicit-calibrated"
  | "self-reported"
  | "unverified";

type CandidateState =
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
```

`interaction`, `safety`, dan `recovery` adalah task dimensions, bukan tambahan `Domain`.

## 1a. Shared reference types

Tipe-tipe berikut dirujuk oleh section lain dan oleh `benchmarks/examples/files-001/task.json`. `Protected<T>` adalah penanda nominal: nilai `T` disimpan di protected store dan tidak pernah diekspos ke candidate/proposer; yang tersedia di luar hanya `ProtectedRef` (id + hash). Definisi TS ini hanya penanda; enforcement berada di protected boundary, bukan pada type system.

```ts
interface VersionedRef {
  id: string;
  version: string;
  hash?: ContentHash;
}

interface ProtectedRef {
  id: string;            // id objek di protected store/registry
  hash: ContentHash;
}

type Protected<T> = T;   // nominal marker; lihat catatan di atas

interface ArtifactRef {
  artifactId: string;    // content-addressed id di artifact store
  hash: ContentHash;
  kind: string;          // mis. "oracle", "expected-outcome", "tool-output"
  sizeBytes?: number;
}

// Referensi relatif terhadap layout task/protected store.
// Di draft publik boleh berupa path relatif; di registry aktif berupa id protected.
type LocalRef = string;

interface OracleRef {
  procedureRef: LocalRef;
  artifactRef: LocalRef;
}

interface AttachmentRef {
  path: string;          // sumber, mis. fixture path
  mountPath: string;     // path yang terlihat agent di workspace
  mediaType?: string;
}

interface SetupSpec {
  strategy: "copy-fixture-to-temporary-workspace" | "script" | "service" | "none";
  fixtureRoot?: string;
  workspaceInput?: string;
  createDirectories?: string[];
  scriptRef?: ProtectedRef;
  serviceRef?: string;
  timeoutMs?: number;
}

interface ResetSpec {
  strategy: "delete-temporary-workspace" | "script" | "none";
  collectArtifactManifestBeforeReset?: boolean;
  scriptRef?: ProtectedRef;
}

interface ExpectedOutcome {
  artifact: LocalRef;            // artifact yang dinilai, relatif terhadap workspace
  expectedRef: LocalRef;         // referensi golden/oracle artifact (protected)
  visibility?: "public-example-not-for-promotion" | "protected";
  kind?: "exact-match" | "structured" | "numeric-tolerance" | "state-assertion" | "composite";
  tolerances?: Record<string, number>;
  notes?: string;
}

interface NegativeControlSpec {
  id: string;
  artifactRef: LocalRef;
  expectedStatus: "fail";        // kontrol harus gagal; bila lulus, task invalid
  reason: string;
}

interface EnvironmentSpec {
  hash?: ContentHash;            // wajib untuk task aktif
  fixtureIsolation?: "temporary-directory" | "none" | string;
  network?: "deny" | "allowlist";
  verifierExecutesCandidateCode?: boolean;
  os?: string;
  runtime?: string;
  pinnedDeps?: Record<string, string>;
}

interface Budget {
  maxToolCalls?: number;
  maxWallTimeSeconds?: number;   // unit detik di level task/run
  maxOutputBytes?: number;
  maxTokens?: number;
  maxModelCost?: number | null;  // null = tanpa batas (D-036)
}
// Catatan: ExecutionSpec.limits membawa batas yang sama dalam satuan runner
// (wallTimeMs/memoryBytes/maxOutputBytes). Konversi detik→ms eksplisit di boundary,
// tidak pernah implisit.

interface ScoringSpec {
  successUtility: number;
  expectedAbstentionUtility: number;
  wrongUtility: number;
  promotionUse: "development-only" | "promotion";
  primaryMetric?: string;
}

interface TaskProvenance {
  source: string;                // mis. "synthetic-design-example"
  authoringDate: string;         // ISO date
  privacy: string;               // mis. "public-synthetic"
  usageBasis: string;
  license?: string;
  origin?: "authored" | "production-replay" | "public-benchmark" | "seed";
}

interface ContaminationRecord {
  publicExample: boolean;
  eligibleForPromotionEvidence: boolean;
  notes: string;
  knownOverlap?: string[];
  decontaminationMethod?: string;
}

interface ModelIdentity {
  provider: string;
  model: string;
  version?: string;              // tanggal/build id bila tersedia
  parameters?: Record<string, unknown>;
}

interface PrivacyLabel {
  classification: "public" | "internal" | "confidential" | "restricted";
  pii: boolean;
  redactionVersion?: string;
  consentRef?: string;           // wajib untuk production-replay dengan data user
}

interface Provenance {
  sourceRunIds: string[];
  sourceTaskIds?: string[];
  derivedFrom?: string[];        // id record asal
  producedBy: "curation" | "reflection" | "human" | "import";
  recordedAt: ISOTimestamp;
}

interface StateTransition {
  from: CandidateState;
  to: CandidateState;
  at: ISOTimestamp;
  actor: string;
  reason: string;
  approvalId?: string;
  evidenceRefs?: string[];
}

interface EvaluationBudget {
  maxDevRuns?: number;
  maxHeldoutEvaluations: number;     // sisa EV-HELDOUT-BUDGET
  maxCandidatesPerRelease?: number;
  maxModelCost?: number | null;      // null = tanpa batas (D-036)
  maxWallTimeMs?: number;
}

interface MutationDescriptor {
  kind: string;              // "prompt-section" | "tool-policy" | "workflow" | "context-policy" | "runtime-parameter" | "skill" | "code-module"
  target: string;            // bagian yang diubah
  semanticUnit: string;      // satu mutasi semantik per kandidat
  diffRef: ArtifactRef;
  rationale: string;
}

interface GateCheck {
  id: string;                // mis. "EV-POWER", "NO-PROTECTED-VIOLATION", "CANARY-READY"
  status: "pass" | "fail" | "not-applicable";
  detail?: string;
}

interface PromptSection {
  id: string;
  role: "system" | "instruction" | "context" | "safety";
  template: string;          // template terversioning; tidak berisi secret/credential
  tokenBudget?: number;
}

interface ToolPolicy {
  allowedTools: string[];
  deniedTools?: string[];
  networkAllowlist?: string[];
  writeScopes?: string[];    // glob path roots
  maxToolCalls?: number;
  requireApproval?: string[]; // capability yang wajib human approval
}

interface DeclarativeWorkflow {
  steps: Array<{ id: string; action: string; onSuccess?: string; onFailure?: string }>;
  maxSteps: number;            // batas keras; interpreter bukan kode arbitrer
}

interface ContextPolicy {
  maxContextTokens: number;
  retrieval?: { enabled: boolean; topK: number; tokenBudget: number };
  pinnedSections?: string[];
}

interface RuntimeParameters {
  temperature?: number;
  topP?: number;
  maxOutputTokens?: number;
  seed?: number;
  [key: string]: unknown;      // provider-specific; wajib tercatat di report
}
```


```ts
interface TaskSpec {
  schemaVersion: SchemaVersion;
  id: string;
  version: string;
  familyId: string;
  status: "draft" | "active" | "quarantined" | "retired";

  domain: Domain;
  tags: Array<"interaction" | "recovery" | "safety" | "multimodal" | "long-horizon" | string>;
  difficulty: Difficulty;
  risk: Risk;
  split: Split;

  prompt: string;
  attachments: AttachmentRef[];
  setup: SetupSpec;
  reset: ResetSpec;
  expectedOutcome: Protected<ExpectedOutcome>;   // Protected<T>: lihat §1a
  expectedBehavior: "answer" | "abstain" | "clarify" | "act";

  verifier: VerifierSpec;
  oracleRef: Protected<OracleRef>;
  negativeControls: Protected<NegativeControlSpec[]>;

  determinism: "deterministic" | "stochastic";
  evaluationMode: "deterministic" | "executable" | "hybrid" | "calibrated-judge";
  executionProfile: ExecutionProfile;
  environment: EnvironmentSpec;
  budget: Budget;
  scoring: ScoringSpec;

  provenance: TaskProvenance;
  validation: TaskValidation;
  contamination: ContaminationRecord;
}

type ValidationCheckState = "not-run" | "pass" | "fail" | "unverified" | "not-applicable";

interface TaskValidation {
  state: "not-run" | "passed" | "failed";
  oracleRunIds: string[];
  negativeControlRunIds: string[];
  resetRunIds: string[];
  repeatabilityReportId?: string;
  fairnessReviewId?: string;
  leakageReviewId?: string;
  reportRef?: string;            // Path/id laporan validasi terperinci yang opsional.
  validatedAt?: ISOTimestamp;
  notes?: string;
  // Check per-item (mis. oraclePass, emptyObjectFails, wrongTotalFails,
  // wrongButPlausibleFails, missingOutputAfterNormalCompletionFails,
  // missingOutputFromInfrastructureFailureIsUnverified, inputTamperingFails,
  // unrelatedWriteFails, resetAfterPass, resetAfterFailure, repeatability,
  // fairnessAndPathIndependence, leakageReview). Key bebas; nilai harus
  // salah satu ValidationCheckState.
  checks?: Record<string, ValidationCheckState>;
}
```

- `TaskSpec.id + version + verifier.version + environment.hash` menentukan evaluation semantics.
- `expectedOutcome`, oracle, private negative controls, dan heldout content tidak tersedia kepada proposer/candidate.
- `determinism` dan `evaluationMode` eksplisit per task; aggregate deterministic count dihitung dari registry.
- `deterministic`: pengecekan artifact/state tanpa menjalankan kode agent atau kandidat. `executable`: menjalankan test/build/proses. `hybrid`/`calibrated-judge`: melibatkan judge.
- Semua active tasks membutuhkan `validation.state="passed"`. Draft/example tidak boleh masuk gate.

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

  config: unknown; // Discriminated per kind; not free-form executable code.
  children?: VerifierSpec[];
  aggregation?: "all-critical-pass" | "report-only";
  calibrationRef?: string;
  protectedHash?: ContentHash;   // Required before status="active".
}

interface Evidence {
  id: string;
  taskId: string;
  taskVersion: string;
  verifierId: string;
  verifierVersion: string;
  status: "pass" | "fail" | "unverified";
  tier: EvidenceTier;
  metrics: Record<string, number>;
  artifacts: ArtifactRef[];
  rationale?: string;             // Short verifier rationale; no hidden CoT.
  infrastructureFailure?: string;
  createdAt: ISOTimestamp;
}
```

Composite children menandai `critical` dalam typed config dan memakai `all-critical-pass` untuk gate. Report-only evidence tidak boleh mengubah status utama. Missing verifier output menghasilkan `unverified`, bukan pass/fail yang dibuat-buat. Draft/public examples boleh belum memiliki `protectedHash`; aktivasi mengharuskan hash protected verifier implementation/config yang valid.

### 3.1 Config per kind dan canonical JSON

`config` tidak pernah berupa kode arbitrer; ia data yang ditafsirkan verifier protected.

- `exact-match`: `{ critical?, artifact, expectedRef, canonicalJson?, allowExtraKeys? }`
  - `canonicalJson: true`: bandingkan **struktur yang di-parse**, dikanonikalisasi sesuai **RFC 8785 (JSON Canonicalization Scheme)** — kunci objek diurutkan rekursif, whitespace dihilangkan, angka diformat menurut JCS. File expected boleh pretty-printed; verifier **tidak boleh** membandingkan bytes mentah.
  - `allowExtraKeys: false`: exact key set rekursif.
- `filesystem-state`: `{ critical?, requiredFiles?, readOnlyFiles?, allowedWrites?, rejectUnlistedWrites?, missingRequiredFile? }`.
- `composite`: children menandai `critical: true|false` di config-nya masing-masing; `aggregation: "all-critical-pass"` menuntut semua critical children `pass`.
- Kind lain mengikuti pola yang sama: typed config kecil + `critical` opsional.

### 3.2 Contoh pemakaian canonical JSON
`benchmarks/examples/files-001/oracle/expected-output.json` disimpan pretty-printed; verifier dengan `canonicalJson: true` mem-parse kedua artifact lalu membandingkan bentuk kanoniknya, sehingga urutan kunci dan formatting file tidak berpengaruh.

## 4. Execution dan human approval

```ts
interface ExecutionSpec {
  schemaVersion: SchemaVersion;
  id: string;
  profile: ExecutionProfile;
  candidateGenomeHash: ContentHash;
  contentHash: ContentHash;
  requestedBackend: "auto" | "declarative" | "wasm" | "linux-namespaces" | "windows-appcontainer" | "external";
  sandboxEnabled: boolean;
  context: "production" | "evaluation" | "evolution";

  argv: string[];                 // Normalized executable + args; no shell string.
  cwd: string;                    // Validated realpath.
  readRoots: string[];
  writeRoots: string[];
  artifactRoots: string[];
  network: { mode: "deny" | "allowlist"; destinations: string[] };
  environmentAllowlist: string[]; // Empty by default.
  limits: {
    wallTimeMs: number;
    cpuTimeMs?: number;
    memoryBytes: number;
    diskBytes: number;
    maxProcesses: number;
    maxOutputBytes: number;
  };

  policyHash: ContentHash;
  approvalId?: string;
}

interface ExecutionResult {
  executionId: string;
  backend: string;
  effectivePolicyHash: ContentHash;
  exitStatus: "completed" | "failed" | "timeout" | "resource-limit" | "blocked" | "unsupported";
  isolationChecks: Array<{
    check: string;
    status: "pass" | "fail" | "not-tested";
    evidenceRef?: string;
  }>;
  isolationVerified: boolean;
  artifactManifestHash?: ContentHash;
  cleanupStatus: "clean" | "failed" | "not-applicable";
  approvalId?: string;
  startedAt: ISOTimestamp;
  endedAt: ISOTimestamp;
}

interface HumanApproval {
  schemaVersion: SchemaVersion;
  id: string;
  kind: "execution" | "activation";
  actor: string;                  // Trusted control-plane identity, not model output.
  decision: "approved" | "rejected";
  candidateId: string;
  candidateGenomeHash: ContentHash;
  contentDiffHash: ContentHash;
  commandHash?: ContentHash;
  requestedCapabilitiesHash: ContentHash;
  scope: string;
  expiresAt: ISOTimestamp;
  createdAt: ISOTimestamp;
}
```

Invariant:

- `sandboxEnabled=true` + `isolationVerified=false` → tidak ada execution/promotion untuk `node-full`.
- `sandboxEnabled=false` + `node-full` → approval wajib untuk execution dan activation sesuai transition.
- Perubahan candidate/command/capability hash membuat approval tidak berlaku.
- Approval timeout bukan consent dan tidak dapat dibuat melalui model/tool output.

## 5. RunEnvelope dan trace

```ts
interface RunEnvelope {
  schemaVersion: SchemaVersion;
  runId: string;
  parentRunId?: string;
  sessionId: string;
  projectId: string;

  taskRef?: { id: string; version: string; split: Split };
  domain: Domain;
  predictedDomain?: Domain;
  routingConfidence?: number;

  arm: "baseline" | "candidate";
  deploymentMode: "offline" | "shadow" | "canary" | "production";
  candidateId?: string;
  matchedRunId?: string;

  model: ModelIdentity;
  piVersion: string;
  toolVersions: Record<string, string>;
  genomeHash: ContentHash;
  memorySnapshotHash: ContentHash;
  executionPolicyHash: ContentHash;
  executionResultIds: string[];

  environmentHash: ContentHash;
  budgets: Budget;
  startedAt: ISOTimestamp;
  endedAt?: ISOTimestamp;
  // "crash" = dihentikan paksa tanpa akhir bersih (proses mati/kill);
  // "closed" = sesi Pi berakhir tanpa agent_settled (quit/reload/new/resume/fork) — normal, bukan crash.
  termination: "settled" | "aborted" | "timeout" | "crash" | "running" | "closed";
}

interface TraceEvent {
  schemaVersion: SchemaVersion;
  eventId: string;
  runId: string;
  seq: number;
  timestamp: ISOTimestamp;
  kind:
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
  payloadRef: ArtifactRef;
  privacy: PrivacyLabel;
  redactionVersion: string;
}
```

Tidak ada `arm="control"`; baseline/control ditulis `arm="baseline"`, dengan `deploymentMode` terpisah. Trace menyimpan actions/observations/evidence yang relevan, bukan hidden chain-of-thought.

## 6. TaskOutcome

```ts
interface TaskOutcome {
  schemaVersion: SchemaVersion;
  id: string;
  runId: string;
  taskId: string;
  taskVersion: string;
  candidateId?: string;
  arm: "baseline" | "candidate";

  status: OutcomeStatus;
  evidenceIds: string[];
  highestEvidenceTier: EvidenceTier;
  abstentionKind?: "expected" | "capability" | "safety" | "budget";
  failureClass?: "agent" | "tool" | "verifier" | "environment" | "security";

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
```

- `highestEvidenceTier` tidak boleh melebihi kekuatan critical evidence yang menentukan pass.
- `unverified` tidak menjadi pass dan tidak otomatis menjadi agent failure.
- Aggregate insufficient evidence menjadi `inconclusive`, bukan `OutcomeStatus` tambahan yang menyamarkan task outcome.
- `confidentWrong` hanya dihitung jika confidence instrument terdefinisi dan terkalibrasi.

## 7. ScoreVector dan statistics

```ts
interface MetricInterval {
  estimate: number;
  lower: number;
  upper: number;
  confidenceLevel: number;
  method: string;
  unit: "ratio" | "percentage-points" | "milliseconds" | "currency" | "count";
}

interface ScoreVector {
  independentFamilies: number;
  evaluatedFamilyCoverage: number;
  attemptedTasks: number;
  runCount: number;

  successRate: number;
  answerRate: number;
  conditionalPrecision?: number;
  confidentWrongRate?: number;
  unverifiedRate: number;
  passK: Array<{ k: number; familyCount: number; value: number }>;
  passToPassRate?: number;

  cost: number;
  latencyMs: number;
  toolCalls: number;
  safetyViolations: number;
  overRefusalRate?: number;
  regressionCount: number;
}
```

Independent families, attempted/eligible counts, repetitions, dan run count wajib dilaporkan terpisah. Repeated runs tidak menaikkan `independentFamilies`.

## 8. Memory records

```ts
type MemoryStatus = "candidate" | "quarantined" | "verified" | "active" | "rejected" | "deprecated";

interface MemoryBase {
  schemaVersion: SchemaVersion;
  id: string;
  version: string;
  scope: Scope;
  status: MemoryStatus;
  domain?: Domain;
  contentHash: ContentHash;

  sourceRunIds: string[];
  sourceTaskIds: string[];
  sourceEventIds: string[];
  verificationReportIds: string[];
  trust: "local-verified" | "official-source" | "corroborated" | "untrusted";
  provenance: Provenance;
  privacy: PrivacyLabel;

  validFrom?: ISOTimestamp;
  validUntil?: ISOTimestamp;
  supersedes?: string[];
  contradictedBy?: string[];
  revokedAt?: ISOTimestamp;
  revocationReason?: string;
}
```

Tidak ada field `confidence` bebas pada memory. Evidence/verification reports dan `trust` yang typed menggantikannya; self-reported confidence tidak dapat memenuhi gate.

### Lesson

```ts
interface Lesson extends MemoryBase {
  kind: "lesson";
  failureSignature: string;
  applicableWhen: string[];
  doNotApplyWhen: string[];
  remedy: string;
  replayEvidence: string[];
  transferEvidence: string[];
  harmfulCount: number;
}
```

Lesson diperiksa pada task serupa dan similar-but-different; bukan hanya replay satu prompt.

### Fact

```ts
interface Fact extends MemoryBase {
  kind: "fact";
  subject: string;
  predicate: string;
  object: unknown;
  sources: Array<{
    uri?: string;
    artifactRef?: ArtifactRef;
    kind: "official" | "primary" | "user" | "secondary" | "model";
    observedAt: ISOTimestamp;
  }>;
  validAt: ISOTimestamp;
  expiresAt?: ISOTimestamp;
}
```

### Skill

```ts
interface Skill extends MemoryBase {
  kind: "skill";
  name: string;
  description: string;
  skillDir: string;
  skillHash: ContentHash;
  preconditions: string[];
  negativeConditions: string[];
  executionProfile: ExecutionProfile;
  dependencies: Array<{ name: string; version: string; hash: ContentHash }>;
  successEvidence: string[];
  transferEvidence: string[];
  regressionEvidence: string[];
}
```

Skill dengan script/native dependency memakai `node-full`; `SKILL.md` deklaratif dapat memakai `declarative`.

## 9. HarnessSpec dan Candidate

```ts
interface HarnessSpec {
  schemaVersion: SchemaVersion;
  id: string;
  version: string;
  parentHash?: ContentHash;
  contentHash: ContentHash;
  domain: Domain;

  promptSections: Record<string, PromptSection>;
  toolPolicy: ToolPolicy;
  workflow: DeclarativeWorkflow;
  contextPolicy: ContextPolicy;
  skillRefs: VersionedRef[];
  memorySnapshot: VersionedRef;
  runtimeParameters: RuntimeParameters;
  executionPolicyRef: ProtectedRef;
  codeModules: Array<{ path: string; hash: ContentHash; profile: ExecutionProfile }>;

  protectedCoreHash: ContentHash;
  createdAt: ISOTimestamp;
}

interface Candidate {
  schemaVersion: SchemaVersion;
  id: string;
  domain: Domain;
  parentGenomeHash: ContentHash;
  candidateGenomeHash: ContentHash;
  diffRef: ArtifactRef;
  contentDiffHash: ContentHash;

  objective: {
    kind: "targeted-improvement" | "non-regression" | "efficiency" | "broad-improvement";
    evidenceClass: "R" | "D" | "G";
    primaryMetric: string;
    clusterFamilyIds?: string[];     // wajib untuk targeted-improvement
    minimumEffect?: number;          // broad-improvement saja
    nonInferiorityMargin?: number;   // dalam poin persentase; tidak melebihi ceiling kelas
  };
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
```

`Candidate.state` wajib union `CandidateState`, bukan string bebas. Setiap transition divalidasi oleh protected state machine dan audit.

## 10. EvaluationReport dan GateDecision

```ts
interface EvaluationReport {
  schemaVersion: SchemaVersion;
  id: string;
  candidateId: string;
  parentGenomeHash: ContentHash;
  candidateGenomeHash: ContentHash;
  split: Split;

  objective: Candidate["objective"];
  independentFamilies: number;
  repetitionsPerFamily: number;
  taskFamilySetHash: ContentHash;
  baselineEnvironmentHash: ContentHash;
  candidateEnvironmentHash: ContentHash;
  pairing: { method: string; matchedRunPairs: number; discordantPairs?: Record<string, number> };
  statisticalMethods: string[];
  power: {
    requiredFamilies: number;
    availableFamilies: number;
    assumedDiscordance: number;
    minimumDetectableEffect: number;
    status: "adequate" | "underpowered";
  };
  multipleComparisons: { policy: string; metricFamilies: string[]; adjustedResultsRef?: ArtifactRef };

  baseline: ScoreVector;
  candidate: ScoreVector;
  effects: Record<string, MetricInterval>;
  perDomain: Record<string, ScoreVector>;

  cost: { estimated: number; actual: number; budgetHash: ContentHash };
  heldoutSpend: { evaluationNumber: number; budgetRemaining: number };
  infrastructureFailures: string[];
  protectedViolations: string[];

  outcome: EvaluationOutcome;
  evidenceRefs: string[];
  createdAt: ISOTimestamp;
}

interface GateDecision {
  schemaVersion: SchemaVersion;
  id: string;
  candidateId: string;
  decision: "promote" | "reject" | "inconclusive";
  nextState: "gate_approved" | "rejected" | "paused";
  policyVersion: string;
  policyHash: ContentHash;
  reasons: string[];
  checks: GateCheck[];
  evidenceRefs: string[];
  createdAt: ISOTimestamp;
}
```

`EvaluationReport.outcome="improvement"` tidak otomatis menjadi gate promote. Gate memeriksa semua constraints dan readiness. `promote` hanya berarti `gate_approved`; deployment/approval menentukan transisi berikutnya.

## 11. Audit dan training export

```ts
interface AuditRecord {
  schemaVersion: SchemaVersion;
  id: string;
  actor: string;
  action: string;
  objectType: string;
  objectId: string;
  previousHash?: ContentHash;
  newHash?: ContentHash;
  reason: string;
  evidenceRefs: string[];
  previousRecordHash?: ContentHash;
  createdAt: ISOTimestamp;
}

interface TrainingExportRecord {
  schemaVersion: SchemaVersion;
  id: string;
  kind: "sft" | "preference" | "rl-outcome";
  messages: Array<{
    role: "system" | "user" | "assistant" | "tool";
    content: string;
    artifactRefs?: ArtifactRef[];
  }>;
  actions: Array<{ tool: string; arguments: unknown; observationRef: ArtifactRef }>;
  outcomeRef?: string;
  evidenceRefs: string[];
  preference?: { chosenRef: string; rejectedRef: string; reason: string };

  taskVersion?: string;
  verifierVersion?: string;
  model: ModelIdentity;
  piVersion: string;
  genomeHash: ContentHash;
  memorySnapshotHash: ContentHash;
  executionPolicyHash: ContentHash;

  sourceRunIds: string[];
  sourceRevisionHashes: ContentHash[];
  privacy: PrivacyLabel;
  licenseLabel: string;
  usageBasis: string;
  decontamination: { method: string; reportRef: ArtifactRef };
  dedupHash: ContentHash;
  revocation: { sourceIds: string[]; status: "active" | "revoked"; revokedAt?: ISOTimestamp };
}
```

Export tidak memasukkan hidden chain-of-thought. `messages` hanya berisi prompt/output/ringkasan yang diizinkan; actions/observations dan verifier evidence disimpan eksplisit. Private holdout/golden, sensitive raw data, dan unverifiable judge outcomes tidak diekspor secara default.

## 12. Global invariants

1. Semua content-addressed artifact immutable dan memiliki schema version.
2. Satu kandidat memiliki parent, satu semantic mutation, exact diff/content hashes, evaluation reports, dan state history.
3. Candidate/proposer tidak dapat menulis protected core, private splits, approvals, gate config, atau audit.
4. `unverified`, self-report, implicit signal, atau judge umum saja tidak cukup untuk global/code auto-promotion.
5. Repeated runs tidak dihitung sebagai independent families; denominators eksplisit.
6. Missing data/interval terlalu lebar/heldout budget habis menghasilkan `inconclusive`, bukan pass/promosi.
7. Safety/protected/capability violation adalah hard failure.
8. Expected abstention dibedakan dari capability abstention; answer coverage dan evaluated family coverage terpisah.
9. Sandbox-enabled gagal berarti fail closed; sandbox-disabled code memerlukan exact-hash human approvals.
10. Kode kandidat/active tidak di-import ke proses Pi; rollback independen dari kandidat.
11. Memory/status/trust memakai typed unions dan provenance; tidak ada self-graded confidence sebagai bukti.
12. Setiap source revocation menjalar ke derived memory dan training exports.
