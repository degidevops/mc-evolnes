import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TraceStore, TraceStoreError } from "../src/trace/store.js";
import type { TaskOutcome } from "../src/trace/types.js";

function freshRoot(): string {
  return mkdtempSync(join(tmpdir(), "mc-evolnes-trace-"));
}

function beginInput() {
  return {
    sessionId: "sess-1",
    projectId: "proj",
    domain: "general",
    model: { provider: "nvidia", model: "test-model" },
    piVersion: "1.9.1",
    genomeHash: "sha256:aaa",
    memorySnapshotHash: "sha256:bbb",
    executionPolicyHash: "sha256:ccc",
    environmentHash: "sha256:ddd",
  };
}

function makeOutcome(runId: string): TaskOutcome {
  return {
    schemaVersion: "1",
    id: `outcome_${runId}`,
    runId,
    taskId: "unknown",
    taskVersion: "0",
    arm: "baseline",
    status: "unverified",
    evidenceIds: [],
    highestEvidenceTier: "unverified",
    answerPresent: true,
    confidentWrong: false,
    tokens: 123,
    cost: 0.001,
    latencyMs: 42,
    toolCalls: 2,
    toolErrors: 0,
    protectedViolation: false,
    finalArtifactRefs: [],
  };
}

test("begin/append/finalize writes envelope, events, artifact and outcome", () => {
  const root = freshRoot();
  try {
    const store = new TraceStore(root);
    const run = store.beginRun(beginInput());
    assert.equal(run.termination, "running");
    assert.match(run.runId, /^run_[0-9a-z]+_[0-9a-f]{8}$/);

    const e1 = store.appendEvent(run.runId, "prompt", { text: "hello" });
    const e2 = store.appendEvent(run.runId, "tool_call", { toolName: "bash", input: { cmd: "ls" } });
    assert.equal(e1.seq, 1);
    assert.equal(e2.seq, 2);
    assert.notEqual(e1.payloadRef.artifactId, e2.payloadRef.artifactId);

    const ok = store.finalizeRun(run.runId, "settled", makeOutcome(run.runId));
    assert.equal(ok, true);

    const dir = join(root, run.runId);
    const envelope = JSON.parse(readFileSync(join(dir, "run.json"), "utf8"));
    assert.equal(envelope.termination, "settled");
    assert.ok(envelope.endedAt);

    const lines = readFileSync(join(dir, "events.jsonl"), "utf8").trim().split("\n");
    assert.equal(lines.length, 2);
    const first = JSON.parse(lines[0] ?? "{}");
    assert.equal(first.kind, "prompt");
    assert.equal(first.payloadRef.kind, "prompt");
    assert.equal(first.redactionVersion, "1");

    const outcome = JSON.parse(readFileSync(join(dir, "outcome.json"), "utf8"));
    assert.equal(outcome.status, "unverified");
    assert.equal(outcome.tokens, 123);

    // artifact isi sudah di-redact & parseable
    const artifact = JSON.parse(readFileSync(join(dir, "artifacts", first.payloadRef.artifactId), "utf8"));
    assert.equal(artifact.text, "hello");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("secrets are redacted before hitting disk", () => {
  const root = freshRoot();
  try {
    const store = new TraceStore(root);
    const run = store.beginRun(beginInput());
    store.appendEvent(run.runId, "prompt", { text: "my key is sk-abcdefghijklmnopqrstuvwxyz123456" });
    const dir = join(root, run.runId);
    const raw = readFileSync(join(dir, "events.jsonl"), "utf8");
    assert.ok(!raw.includes("sk-abcdefghijklmnopqrstuvwxyz123456"));
    for (const f of ["run.json"]) assert.ok(!readFileSync(join(dir, f), "utf8").includes("sk-"));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("append after finalize throws", () => {
  const root = freshRoot();
  try {
    const store = new TraceStore(root);
    const run = store.beginRun(beginInput());
    store.finalizeRun(run.runId, "settled", makeOutcome(run.runId));
    assert.throws(() => store.appendEvent(run.runId, "prompt", {}), TraceStoreError);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("finalize is idempotent (second call is a no-op)", () => {
  const root = freshRoot();
  try {
    const store = new TraceStore(root);
    const run = store.beginRun(beginInput());
    assert.equal(store.finalizeRun(run.runId, "settled", makeOutcome(run.runId)), true);
    assert.equal(store.finalizeRun(run.runId, "crash", makeOutcome(run.runId)), false);
    const envelope = JSON.parse(readFileSync(join(root, run.runId, "run.json"), "utf8"));
    assert.equal(envelope.termination, "settled");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("unknown runId is rejected", () => {
  const root = freshRoot();
  try {
    const store = new TraceStore(root);
    assert.throws(() => store.appendEvent("run_aaaaaaaa_deadbeef", "prompt", {}), TraceStoreError);
    assert.throws(() => store.finalizeRun("run_aaaaaaaa_deadbeef", "settled", makeOutcome("run_aaaaaaaa_deadbeef")), TraceStoreError);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("runId path traversal is rejected", () => {
  const root = freshRoot();
  try {
    const store = new TraceStore(root);
    assert.throws(() => store.appendEvent("../escape", "prompt", {}), TraceStoreError);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("artifacts are content-addressed and deduplicated", () => {
  const root = freshRoot();
  try {
    const store = new TraceStore(root);
    const run = store.beginRun(beginInput());
    const e1 = store.appendEvent(run.runId, "prompt", { text: "same payload" });
    const e2 = store.appendEvent(run.runId, "prompt", { text: "same payload" });
    assert.equal(e1.payloadRef.artifactId, e2.payloadRef.artifactId);
    const artifactPath = join(root, run.runId, "artifacts", e1.payloadRef.artifactId);
    assert.ok(existsSync(artifactPath));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
