import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { defineHarnessSpec } from "../src/harness/spec.js";
import { ArtifactStore } from "../src/harness/store.js";
import { createCandidate } from "../src/harness/spec.js";
import { transition, canTransition } from "../src/harness/state-machine.js";
import { canonicalize, contentHashOf } from "../src/harness/canonicalize.js";

const baseSpecInput = () => ({
  schemaVersion: "1",
  id: "harness-core",
  version: "0.1.0",
  domain: "general" as const,
  promptSections: [
    { id: "core", role: "system" as const, template: "Anda agent harness." },
    { id: "safety", role: "safety" as const, template: "Patuhi protected core." },
  ],
  toolPolicy: { allowedTools: ["read", "edit", "bash"] },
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

test("canonicalize: key order tidak mempengaruhi hash", () => {
  assert.equal(canonicalize({ b: 2, a: { d: 4, c: 3 } }), canonicalize({ a: { c: 3, d: 4 }, b: 2 }));
  assert.notEqual(contentHashOf({ a: 1 }), contentHashOf({ a: 2 }));
});

test("defineHarnessSpec: hash stabil dan validasi gagal dengan jelas", () => {
  const a = defineHarnessSpec(baseSpecInput());
  const b = defineHarnessSpec(baseSpecInput());
  assert.equal(a.contentHash, b.contentHash);
  assert.match(a.contentHash, /^sha256:[0-9a-f]{64}$/);
  const changed = defineHarnessSpec({
    ...baseSpecInput(),
    promptSections: [{ id: "core", role: "system", template: "Beda." }],
  });
  assert.notEqual(a.contentHash, changed.contentHash);
  assert.throws(() => defineHarnessSpec({ ...baseSpecInput(), protectedCoreHash: "zzz" }), /protectedCoreHash/);
  // @ts-expect-error domain tidak valid
  assert.throws(() => defineHarnessSpec({ ...baseSpecInput(), domain: "nope" }));
  assert.throws(() => defineHarnessSpec({ ...baseSpecInput(), promptSections: [] }));
});

test("ArtifactStore: roundtrip dan deteksi tamper", () => {
  const dir = mkdtempSync(join(tmpdir(), "artifact-store-"));
  try {
    const store = new ArtifactStore(dir);
    const bytes = Buffer.from("diff --git a/f b/f\n+baris baru\n");
    const ref = store.put(bytes, "candidate-diff");
    assert.equal(readFileSync(join(dir, "sha256", ref.hash.slice(7, 9), ref.hash.slice(9))).equals(bytes), true);
    // put kedua dengan konten sama → ref identik, tidak error
    assert.equal(store.put(bytes, "candidate-diff").hash, ref.hash);
    const back = store.read(ref);
    assert.equal(back.equals(bytes), true);
    // tamper: balik satu byte di file, read harus menolak
    const p = join(dir, "sha256", ref.hash.slice(7, 9), ref.hash.slice(9));
    const buf = readFileSync(p);
    buf[0] = buf[0]! ^ 0xff;
    writeFileSync(p, buf);
    assert.throws(() => store.read(ref), /integrity mismatch/);
    assert.equal(readdirSync(join(dir, "sha256")).length > 0, true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

function diffRefFor(bytes: Buffer): { artifactId: string; hash: string; kind: string } {
  const hash = `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
  return { artifactId: hash, hash, kind: "candidate-diff" };
}

test("createCandidate: lineage + invariant satu-mutasi + protected core tidak boleh berubah", () => {
  const parent = defineHarnessSpec(baseSpecInput());
  const diff = Buffer.from("--- a\n+++ b\n");
  const diffRef = diffRefFor(diff);
  const candidateSpec = defineHarnessSpec({
    ...baseSpecInput(),
    parentHash: parent.contentHash,
    toolPolicy: { allowedTools: ["read"] },
  });
  const cand = createCandidate({
    parent,
    candidateSpec,
    mutation: { kind: "tool-policy", target: "toolPolicy.allowedTools", semanticUnit: "kurangi tool ke read-only", diffRef, rationale: "uji read-only" },
    objective: { kind: "non-regression", evidenceClass: "D", primaryMetric: "passRate", nonInferiorityMargin: 2 },
    executionProfile: "declarative",
    evaluationBudget: { maxDevRuns: 10, maxHeldoutEvaluations: 2 },
    diffBytes: diff,
    actor: "test",
  });
  assert.equal(cand.state, "draft");
  assert.equal(cand.parentGenomeHash, parent.contentHash);
  assert.equal(cand.candidateGenomeHash, candidateSpec.contentHash);
  assert.equal(cand.contentDiffHash, diffRef.hash);
  assert.deepEqual(cand.stateHistory, []);

  // protected core berubah → ditolak
  const bad = defineHarnessSpec({
    ...baseSpecInput(),
    parentHash: parent.contentHash,
    protectedCoreHash: "sha256:" + "c".repeat(64),
  });
  assert.throws(() =>
    createCandidate({
      parent,
      candidateSpec: bad,
      mutation: { kind: "tool-policy", target: "x", semanticUnit: "y", diffRef, rationale: "z" },
      objective: { kind: "non-regression", evidenceClass: "D", primaryMetric: "passRate", nonInferiorityMargin: 2 },
      executionProfile: "declarative",
      evaluationBudget: { maxHeldoutEvaluations: 1 },
      diffBytes: diff,
      actor: "test",
    }),
  );

  // executionPolicyRef berubah → ditolak
  const bad2 = defineHarnessSpec({
    ...baseSpecInput(),
    parentHash: parent.contentHash,
    executionPolicyRef: { id: "exec-policy", hash: "sha256:" + "d".repeat(64) },
  });
  assert.throws(() =>
    createCandidate({
      parent,
      candidateSpec: bad2,
      mutation: { kind: "tool-policy", target: "x", semanticUnit: "y", diffRef, rationale: "z" },
      objective: { kind: "non-regression", evidenceClass: "D", primaryMetric: "passRate", nonInferiorityMargin: 2 },
      executionProfile: "declarative",
      evaluationBudget: { maxHeldoutEvaluations: 1 },
      diffBytes: diff,
      actor: "test",
    }),
  );

  // objective constraints
  for (const objective of [
    { kind: "targeted-improvement", evidenceClass: "R" as const, primaryMetric: "passRate" },
    { kind: "broad-improvement", evidenceClass: "D" as const, primaryMetric: "passRate" },
    { kind: "non-regression", evidenceClass: "D" as const, primaryMetric: "passRate" },
  ]) {
    assert.throws(() =>
      createCandidate({
        parent,
        candidateSpec,
        mutation: { kind: "tool-policy", target: "x", semanticUnit: "y", diffRef, rationale: "z" },
        objective: objective as never,
        executionProfile: "declarative",
        evaluationBudget: { maxHeldoutEvaluations: 1 },
        diffBytes: diff,
        actor: "test",
      }),
    );
  }

  // diffRef.hash tidak cocok dengan bytes → ditolak
  assert.throws(() =>
    createCandidate({
      parent,
      candidateSpec,
      mutation: { kind: "tool-policy", target: "x", semanticUnit: "y", diffRef: diffRefFor(Buffer.from("lain")), rationale: "z" },
      objective: { kind: "non-regression", evidenceClass: "D", primaryMetric: "passRate", nonInferiorityMargin: 2 },
      executionProfile: "declarative",
      evaluationBudget: { maxHeldoutEvaluations: 1 },
      diffBytes: diff,
      actor: "test",
    }),
  );
});

test("state machine: transisi legal/illegal dan immutability", () => {
  const parent = defineHarnessSpec(baseSpecInput());
  const diff = Buffer.from("x");
  const diffRef = diffRefFor(diff);
  const candidateSpec = defineHarnessSpec({ ...baseSpecInput(), parentHash: parent.contentHash });
  const cand = createCandidate({
    parent,
    candidateSpec,
    mutation: { kind: "prompt-section", target: "core", semanticUnit: "satu edit", diffRef, rationale: "r" },
    objective: { kind: "non-regression", evidenceClass: "D", primaryMetric: "passRate", nonInferiorityMargin: 2 },
    executionProfile: "declarative",
    evaluationBudget: { maxHeldoutEvaluations: 1 },
    diffBytes: diff,
    actor: "test",
  });
  const s1 = transition(cand, { to: "validating", actor: "tester", reason: "unit test" });
  assert.equal(s1.state, "validating");
  assert.equal(cand.state, "draft", "input tidak boleh termutasi");
  assert.equal(s1.stateHistory.length, 1);
  assert.equal(s1.stateHistory[0]!.from, "draft");
  const s2 = transition(s1, { to: "evaluating_dev", actor: "tester", reason: "validasi lolos" });
  assert.equal(s2.state, "evaluating_dev");
  assert.ok(canTransition("evaluating_heldout", "gate_approved"));
  assert.throws(() => transition(cand, { to: "active", actor: "t", reason: "lompat" }));
  assert.throws(() => transition(s1, { to: "gate_approved", actor: "t", reason: "lompat" }));
  assert.throws(() => transition(s1, { to: "evaluating_dev", actor: "", reason: "x" }));
  const rej = transition(s1, { to: "rejected", actor: "t", reason: "nope" });
  assert.throws(() => transition(rej, { to: "evaluating_dev", actor: "t", reason: "resurrect" }));
});
