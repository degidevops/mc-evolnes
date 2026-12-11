/**
 * HarnessSpec: validasi + content hashing + pembuatan Candidate (Fase 3 awal).
 *
 * Invariant yang ditegakkan di sini:
 * - Satu kandidat = satu mutasi semantik (Candidate.mutation tunggal, wajib
 *   berisi kind/target/semanticUnit/diffRef/rationale).
 * - contentHash spec dihitung dari konten kanonik (mencakup parentHash, BUKAN id/createdAt).
 * - Objective constraints sesuai docs/SCHEMAS.md (targeted ⇒ clusterFamilyIds,
 *   broad-improvement ⇒ minimumEffect, non-regression ⇒ nonInferiorityMargin).
 * - executionPolicyRef wajib ada (protected ref); codeModules hanya declarative/wasm-pure/node-full.
 *
 * BUKAN gate, BUKAN approval — modul murni data. Transition engine di ./state-machine.ts.
 */
import { createHash, randomBytes } from "node:crypto";
import { canonicalize, contentHashOf } from "./canonicalize.js";
import type {
  Candidate,
  Domain,
  HarnessSpec,
  HarnessSpecInput,
  MutationDescriptor,
  ObjectiveSpec,
  EvaluationBudget,
} from "./types.js";

const DOMAINS: Domain[] = ["coding", "research", "data", "files", "stateful-api", "general"];

function fail(msg: string): never {
  throw new Error(`harness-spec: ${msg}`);
}

function assertString(v: unknown, name: string): asserts v is string {
  if (typeof v !== "string" || v.length === 0) fail(`${name} must be a non-empty string`);
}

function assertHash(v: unknown, name: string): asserts v is string {
  assertString(v, name);
  if (!/^sha256:[0-9a-f]{64}$/.test(v as string)) fail(`${name} must be "sha256:<64hex>"`);
}

export function computeSpecContentHash(spec: Omit<HarnessSpec, "contentHash">): string {
  // contentHash mencakup semua field semantik; id/createdAt tidak termasuk supaya
  // re-serialisasi identik tidak menghasilkan hash berbeda.
  const { id: _id, createdAt: _createdAt, ...semantic } = spec;
  return contentHashOf(semantic);
}

export function defineHarnessSpec(input: HarnessSpecInput): HarnessSpec {
  assertString(input.schemaVersion, "schemaVersion");
  assertString(input.id, "id");
  assertString(input.version, "version");
  if (!DOMAINS.includes(input.domain)) fail(`domain tidak valid: ${String(input.domain)}`);
  if (input.parentHash !== undefined) assertHash(input.parentHash, "parentHash");

  if (!Array.isArray(input.promptSections) || input.promptSections.length === 0) {
    fail("promptSections must contain at least one section");
  }
  for (const s of input.promptSections) {
    assertString(s.id, "promptSections[].id");
    assertString(s.template, `promptSections[${s.id}].template`);
    if (!["system", "instruction", "context", "safety"].includes(s.role)) {
      fail(`promptSections[${s.id}].role invalid`);
    }
  }
  if (!input.toolPolicy || !Array.isArray(input.toolPolicy.allowedTools)) {
    fail("toolPolicy.allowedTools must be an array");
  }
  if (!input.workflow || typeof input.workflow.maxSteps !== "number" || input.workflow.maxSteps < 1) {
    fail("workflow.maxSteps must be a positive number (hard limit)");
  }
  if (!Array.isArray(input.workflow.steps)) fail("workflow.steps must be an array");
  if (!input.contextPolicy || typeof input.contextPolicy.maxContextTokens !== "number") {
    fail("contextPolicy.maxContextTokens must be a number");
  }
  if (!input.memorySnapshot || typeof input.memorySnapshot.id !== "string") {
    fail("memorySnapshot (VersionedRef) is required");
  }
  if (!input.executionPolicyRef) fail("executionPolicyRef (protected) wajib ada");
  assertString(input.executionPolicyRef.id, "executionPolicyRef.id");
  assertHash(input.executionPolicyRef.hash, "executionPolicyRef.hash");
  assertHash(input.protectedCoreHash, "protectedCoreHash");
  for (const m of input.codeModules ?? []) {
    assertString(m.path, "codeModules[].path");
    assertHash(m.hash, "codeModules[].hash");
    if (!["declarative", "wasm-pure", "node-full"].includes(m.profile)) {
      fail(`codeModules[${m.path}].profile invalid`);
    }
  }
  const draft: Omit<HarnessSpec, "contentHash"> = { ...input };
  const contentHash = computeSpecContentHash(draft);
  return { ...draft, contentHash };
}

function validateObjective(o: ObjectiveSpec): void {
  if (!["targeted-improvement", "non-regression", "efficiency", "broad-improvement"].includes(o.kind)) {
    fail(`objective.kind invalid: ${o.kind}`);
  }
  if (!["R", "D", "G"].includes(o.evidenceClass)) fail("objective.evidenceClass must be R|D|G");
  assertString(o.primaryMetric, "objective.primaryMetric");
  if (o.kind === "targeted-improvement") {
    if (!o.clusterFamilyIds?.length) fail("targeted-improvement requires clusterFamilyIds");
  }
  if (o.kind === "broad-improvement" && typeof o.minimumEffect !== "number") {
    fail("broad-improvement requires minimumEffect");
  }
  if (o.kind === "non-regression" && typeof o.nonInferiorityMargin !== "number") {
    fail("non-regression requires nonInferiorityMargin");
  }
}

function validateMutation(m: MutationDescriptor): void {
  if (!["prompt-section", "tool-policy", "workflow", "context-policy", "runtime-parameter", "skill", "code-module"].includes(m.kind)) {
    fail(`mutation.kind invalid: ${m.kind}`);
  }
  assertString(m.target, "mutation.target");
  assertString(m.semanticUnit, "mutation.semanticUnit (one semantic mutation per candidate)");
  assertString(m.rationale, "mutation.rationale");
  if (!m.diffRef || typeof m.diffRef.artifactId !== "string") fail("mutation.diffRef (ArtifactRef) wajib ada");
  assertHash(m.diffRef.hash, "mutation.diffRef.hash");
}

function validateBudget(b: EvaluationBudget): void {
  if (!Number.isInteger(b.maxHeldoutEvaluations) || b.maxHeldoutEvaluations < 0) {
    fail("evaluationBudget.maxHeldoutEvaluations must be a non-negative integer");
  }
  if (b.maxDevRuns !== undefined && (!Number.isInteger(b.maxDevRuns) || b.maxDevRuns < 0)) {
    fail("evaluationBudget.maxDevRuns must be a non-negative integer");
  }
  if (b.maxModelCost != null && (typeof b.maxModelCost !== "number" || b.maxModelCost < 0)) {
    fail("evaluationBudget.maxModelCost must be >= 0 or null");
  }
}

export interface CreateCandidateInput {
  parent: HarnessSpec;
  /** Spec kandidat lengkap (hasil mutasi parent). */
  candidateSpec: HarnessSpec;
  mutation: MutationDescriptor;
  objective: ObjectiveSpec;
  executionProfile: Candidate["executionProfile"];
  evaluationBudget: EvaluationBudget;
  diffBytes: Buffer;
  actor: string;
}

/**
 * Membuat Candidate state=draft. TIDAK menulis file; pemanggil menyimpan diffRef
 * ke artifact store (lihat src/harness/store.ts) sebelum/bersamaan.
 */
export function createCandidate(input: CreateCandidateInput): Candidate {
  const { parent, candidateSpec, diffBytes } = input;
  if (candidateSpec.parentHash !== parent.contentHash) {
    fail("candidateSpec.parentHash must equal parent.contentHash (frozen lineage)");
  }
  if (candidateSpec.protectedCoreHash !== parent.protectedCoreHash) {
    fail("protectedCoreHash berubah — kandidat tidak boleh menyentuh protected core");
  }
  if (candidateSpec.executionPolicyRef.id !== parent.executionPolicyRef.id ||
      candidateSpec.executionPolicyRef.hash !== parent.executionPolicyRef.hash) {
    fail("executionPolicyRef berubah — execution policy adalah protected (D-005)");
  }
  validateMutation(input.mutation);
  validateObjective(input.objective);
  validateBudget(input.evaluationBudget);

  const contentDiffHash = `sha256:${createHash("sha256").update(diffBytes).digest("hex")}`;
  if (input.mutation.diffRef.hash !== contentDiffHash) {
    fail("mutation.diffRef.hash must equal sha256(diffBytes) — content-addressed diff");
  }
  const now = new Date().toISOString();
  return {
    schemaVersion: "1",
    id: `cand_${randomBytes(8).toString("hex")}`,
    domain: parent.domain,
    parentGenomeHash: parent.contentHash,
    candidateGenomeHash: candidateSpec.contentHash,
    diffRef: input.mutation.diffRef,
    contentDiffHash,
    objective: input.objective,
    mutation: input.mutation,
    executionProfile: input.executionProfile,
    evaluationBudget: input.evaluationBudget,
    state: "draft",
    stateHistory: [],
    evaluationReportIds: [],
    gateDecisionIds: [],
    approvalIds: [],
    createdAt: now,
  };
}

export { canonicalize };
