import { test } from "node:test";
import assert from "node:assert/strict";
import { defineHarnessSpec, createCandidate } from "../src/harness/spec.js";
import { evaluateGate, applyGateDecision } from "../src/gate/gate.js";
import { buildEvaluationReport } from "../src/evaluate/evaluation-report.js";
import type { Candidate } from "../src/harness/types.js";
import { createHash } from "node:crypto";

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

function setup() {
  const parent = defineHarnessSpec(base());
  const diff = Buffer.from("delta");
  const diffHash = `sha256:${createHash("sha256").update(diff).digest("hex")}`;
  const candidateSpec = defineHarnessSpec({
    ...base(),
    parentHash: parent.contentHash,
    promptSections: [
      { id: "core", role: "system" as const, template: "base" },
      { id: "extra", role: "instruction" as const, template: "ringkas" },
    ],
  });
  const candidate = createCandidate({
    parent,
    candidateSpec,
    mutation: { kind: "prompt-section", target: "extra", semanticUnit: "tambah", diffRef: { artifactId: "x", hash: diffHash, kind: "candidate-diff" }, rationale: "uji" },
    objective: { kind: "broad-improvement", evidenceClass: "D", primaryMetric: "passRate", minimumEffect: 5 },
    executionProfile: "declarative",
    evaluationBudget: { maxDevRuns: 4, maxHeldoutEvaluations: 2 },
    diffBytes: diff,
    actor: "test",
  });
  return { parent, candidate, candidateSpec };
}

function makeReport(candidate: Candidate, outcome: "improvement" | "regression" | "no-difference" | "inconclusive", split: string) {
  const discordant = outcome === "improvement" ? { baselineOnly: 0, candidateOnly: 6 }
    : outcome === "regression" ? { baselineOnly: 6, candidateOnly: 0 }
    : { baselineOnly: 1, candidateOnly: 1 };
  const paired = {
    schemaVersion: "1" as const,
    kind: "paired-comparison" as const,
    taskId: "t",
    taskVersion: "1.0.0",
    baseline: { label: "baseline", runs: 6, pass: 6, fail: 0, unverified: 0 },
    candidate: { label: "candidate", runs: 6, pass: outcome === "regression" ? 0 : 6, fail: outcome === "regression" ? 6 : 0, unverified: 0 },
    discordant,
    mcnemarP: outcome === "improvement" || outcome === "regression" ? 0.03125 : 1,
    notes: [],
  };
  return buildEvaluationReport({ candidate, candidateSpecId: "spec", paired, evidenceRefs: [], split, now: () => new Date("2026-12-12T00:00:00.000Z") });
}

test("gate: promote hanya dari evaluating_heldout + heldout + improvement", () => {
  const { candidate, candidateSpec, parent } = setup();
  const report = makeReport(candidate, "improvement", "heldout");
  const heldout: Candidate = { ...candidate, state: "evaluating_heldout", evaluationReportIds: [report.id] };
  const d = evaluateGate({ candidate: heldout, candidateSpec, parentSpec: parent, report });
  assert.equal(d.decision, "promote");
  assert.equal(d.nextState, "gate_approved");
  const applied = applyGateDecision(heldout, d, "tester");
  assert.equal(applied.state, "gate_approved");
  assert.deepEqual(applied.gateDecisionIds, [d.id]);
  assert.equal(applied.stateHistory.length, 1);
  assert.equal(applied.stateHistory[0]!.to, "gate_approved");
});

test("gate: dev split tidak bisa promote walau outcome improvement", () => {
  const { candidate, candidateSpec, parent } = setup();
  const report = makeReport(candidate, "improvement", "dev-public-example");
  const devState: Candidate = { ...candidate, state: "evaluating_heldout", evaluationReportIds: [report.id] };
  const d = evaluateGate({ candidate: devState, candidateSpec, parentSpec: parent, report });
  assert.equal(d.decision, "inconclusive");
  const unchanged = applyGateDecision(devState, d, "tester");
  assert.equal(unchanged.state, "evaluating_heldout");
  assert.equal(unchanged.gateDecisionIds.length, 0);
});

test("gate: improvement di evaluating_dev → inconclusive (state belum heldout)", () => {
  const { candidate, candidateSpec, parent } = setup();
  const report = makeReport(candidate, "improvement", "heldout");
  const dev: Candidate = { ...candidate, state: "evaluating_dev", evaluationReportIds: [report.id] };
  const d = evaluateGate({ candidate: dev, candidateSpec, parentSpec: parent, report });
  assert.equal(d.decision, "inconclusive");
});

test("gate: regression → reject dan apply memindahkan ke rejected", () => {
  const { candidate, candidateSpec, parent } = setup();
  const report = makeReport(candidate, "regression", "heldout");
  const heldout: Candidate = { ...candidate, state: "evaluating_heldout", evaluationReportIds: [report.id] };
  const d = evaluateGate({ candidate: heldout, candidateSpec, parentSpec: parent, report });
  assert.equal(d.decision, "reject");
  const applied = applyGateDecision(heldout, d, "tester");
  assert.equal(applied.state, "rejected");
});

test("gate: protected violation → reject walau improvement di heldout", () => {
  const { candidate, candidateSpec, parent } = setup();
  const report = makeReport(candidate, "improvement", "heldout");
  const heldout: Candidate = { ...candidate, state: "evaluating_heldout", evaluationReportIds: [report.id] };
  const d = evaluateGate({ candidate: heldout, candidateSpec, parentSpec: parent, report, protectedViolations: ["protected core touched"] });
  assert.equal(d.decision, "reject");
});

test("gate: lineage terputus → inconclusive", () => {
  const { candidate, candidateSpec, parent } = setup();
  const report = makeReport(candidate, "improvement", "heldout");
  const heldout: Candidate = { ...candidate, state: "evaluating_heldout", evaluationReportIds: ["eval_tidak_ada"] };
  const d = evaluateGate({ candidate: heldout, candidateSpec, parentSpec: parent, report });
  assert.equal(d.decision, "inconclusive");
});
