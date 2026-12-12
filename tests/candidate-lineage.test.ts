import { test } from "node:test";
import assert from "node:assert/strict";
import { defineHarnessSpec } from "../src/harness/spec.js";
import { createCandidate } from "../src/harness/spec.js";
import { assertCandidateIntegrity, recordEvaluationReport } from "../src/harness/candidate.js";
import { buildEvaluationReport } from "../src/evaluate/evaluation-report.js";
import type { Candidate } from "../src/harness/types.js";
import { sha256HexPlaceholder } from "./helpers.js";

const base = () => ({
  schemaVersion: "1",
  id: "base-spec",
  version: "0.1.0",
  domain: "general" as const,
  promptSections: [{ id: "core", role: "system" as const, template: "base" }],
  toolPolicy: { allowedTools: ["read"] },
  workflow: { steps: [{ id: "s1", action: "interpret" }], maxSteps: 40 },
  contextPolicy: { maxContextTokens: 32768 },
  skillRefs: [],
  memorySnapshot: { id: "memory", version: "1.0.0" },
  runtimeParameters: { temperature: 0.2 },
  executionPolicyRef: { id: "exec-policy", hash: "sha256:" + "a".repeat(64) },
  codeModules: [],
  protectedCoreHash: "sha256:" + "b".repeat(64),
  createdAt: "2026-12-12T00:00:00.000Z",
});

function makeCandidate() {
  const parent = defineHarnessSpec(base());
  const diff = Buffer.from("delta");
  const diffRef = { artifactId: "x", hash: sha256HexPlaceholder(diff), kind: "candidate-diff" };
  const candidateSpec = defineHarnessSpec({
    ...base(),
    parentHash: parent.contentHash,
    promptSections: [
      { id: "core", role: "system" as const, template: "base" },
      { id: "extra", role: "instruction" as const, template: "jawab singkat" },
    ],
  });
  const candidate = createCandidate({
    parent,
    candidateSpec,
    mutation: { kind: "prompt-section", target: "extra", semanticUnit: "tambah section ringkas", diffRef, rationale: "uji" },
    objective: { kind: "non-regression", evidenceClass: "D", primaryMetric: "passRate", nonInferiorityMargin: 2 },
    executionProfile: "declarative",
    evaluationBudget: { maxDevRuns: 4, maxHeldoutEvaluations: 1 },
    diffBytes: diff,
    actor: "test",
  });
  return { parent, candidate, candidateSpec };
}

test("assertCandidateIntegrity lolos untuk kandidat konsisten, menolak hash salah", () => {
  const { parent, candidate, candidateSpec } = makeCandidate();
  const r = assertCandidateIntegrity(candidate, candidateSpec, parent);
  assert.equal(r.candidateGenomeHashMatches, true);
  assert.equal(r.parentGenomeHashMatches, true);
  assert.throws(() => assertCandidateIntegrity(candidate, { ...candidateSpec, contentHash: "sha256:" + "0".repeat(64) }), /candidateGenomeHash/);
  const badParent = { ...parent, contentHash: "sha256:" + "1".repeat(64) };
  assert.throws(() => assertCandidateIntegrity(candidate, candidateSpec, badParent), /parentGenomeHash/);
});

test("recordEvaluationReport: append immutable, dedupe, tolak terminal", () => {
  const { candidate } = makeCandidate();
  const c1 = recordEvaluationReport(candidate, "eval_1");
  const c2 = recordEvaluationReport(c1, "eval_2");
  assert.deepEqual(candidate.evaluationReportIds, []);
  assert.deepEqual(c1.evaluationReportIds, ["eval_1"]);
  assert.deepEqual(c2.evaluationReportIds, ["eval_1", "eval_2"]);
  const dup = recordEvaluationReport(c2, "eval_2");
  assert.equal(dup.evaluationReportIds.length, 2);
  const rejected: Candidate = { ...c2, state: "rejected" };
  assert.throws(() => recordEvaluationReport(rejected, "eval_3"), /terminal/);
});

test("buildEvaluationReport: outcome mapping + refs + split label", () => {
  const { candidate } = makeCandidate();
  const paired = {
    schemaVersion: "1" as const,
    kind: "paired-comparison" as const,
    taskId: "t",
    taskVersion: "1.0.0",
    baseline: { label: "baseline", runs: 4, pass: 4, fail: 0, unverified: 0, meanCostUsd: 0, meanDurationMs: 1000 },
    candidate: { label: "candidate", runs: 4, pass: 4, fail: 0, unverified: 0 },
    discordant: { baselineOnly: 0, candidateOnly: 0 },
    mcnemarP: 1,
    notes: [],
  };
  const report = buildEvaluationReport({
    candidate,
    candidateSpecId: "spec-x",
    paired,
    evidenceRefs: ["var/evidence/a.json"],
    now: () => new Date("2026-12-12T00:00:00.000Z"),
  });
  assert.equal(report.outcome, "inconclusive");
  assert.equal(report.split, "dev-public-example");
  assert.deepEqual(report.evidenceRefs, ["var/evidence/a.json"]);
  assert.equal(report.pairing.matchedRunPairs, 4);
  assert.equal(report.candidateId, candidate.id);
  assert.match(report.id, /^eval_/);
});
