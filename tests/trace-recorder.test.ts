import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TraceRecorder, MAX_VERIFICATION_CONTINUATIONS } from "../src/trace/recorder.js";

function freshRoot(): string {
  return mkdtempSync(join(tmpdir(), "mc-evolnes-rec-"));
}

function begin(rec: TraceRecorder) {
  rec.beginRun({
    sessionId: "sess-1",
    projectId: "proj",
    domain: "general",
    model: { provider: "nvidia", model: "test-model" },
    piVersion: "1.9.1",
    genomeHash: "sha256:aaa",
    memorySnapshotHash: "sha256:bbb",
    executionPolicyHash: "sha256:ccc",
  });
}

test("records a full run lifecycle into outcome.json", () => {
  const root = freshRoot();
  try {
    const rec = new TraceRecorder({ rootDir: root });
    begin(rec);
    const runId = rec.runId;
    assert.ok(runId);

    rec.recordPrompt("hello");
    rec.recordModelOutput({ input: 10, output: 20, cacheRead: 0, cacheWrite: 0, totalTokens: 30, costTotal: 0.0002 });
    rec.recordToolCall("bash", "call-1", { command: "ls" });
    rec.recordToolExecutionEnd("bash", "call-1", false, 12);
    rec.finalize("settled");

    const outcome = JSON.parse(readFileSync(join(root, runId!, "outcome.json"), "utf8"));
    assert.equal(outcome.status, "unverified");
    assert.equal(outcome.tokens, 30);
    assert.equal(outcome.cost, 0.0002);
    assert.equal(outcome.toolCalls, 1);
    assert.equal(outcome.toolErrors, 0);
    assert.equal(outcome.answerPresent, true);
    assert.equal(outcome.protectedViolation, false);

    const envelope = JSON.parse(readFileSync(join(root, runId!, "run.json"), "utf8"));
    assert.equal(envelope.termination, "settled");
    assert.equal(envelope.model.provider, "nvidia");
    assert.equal(envelope.budgets && typeof envelope.budgets, "object");
    assert.ok(typeof envelope.environmentHash === "string");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("blocked tool call marks protectedViolation and counts toolErrors", () => {
  const root = freshRoot();
  try {
    const rec = new TraceRecorder({ rootDir: root });
    begin(rec);
    rec.recordToolBlocked("write", "call-9", "path outside workspace");
    rec.finalize("settled");
    const outcome = JSON.parse(readFileSync(join(root, rec.runId!, "outcome.json"), "utf8"));
    assert.equal(outcome.protectedViolation, true);
    assert.equal(outcome.toolErrors, 1);
    const events = readFileSync(join(root, rec.runId!, "events.jsonl"), "utf8");
    assert.match(events, /policy_decision/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("recorder never throws when the store fails", () => {
  const root = freshRoot();
  try {
    const errors: unknown[] = [];
    const rec = new TraceRecorder({ rootDir: root, onError: (e) => errors.push(e) });
    begin(rec);
    rec.finalize("settled");
    // append setelah finalize pasti melempar di dalam store; recorder harus menelan error
    rec.recordPrompt("x");
    rec.recordToolCall("bash", "c1", {});
    rec.recordModelOutput(undefined, undefined, "boom");
    assert.ok(errors.length >= 2, `expected recorded errors, got ${errors.length}`);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("verification continuation guard caps at MAX_VERIFICATION_CONTINUATIONS", () => {
  const root = freshRoot();
  try {
    const rec = new TraceRecorder({ rootDir: root });
    begin(rec);
    for (let i = 0; i < MAX_VERIFICATION_CONTINUATIONS; i += 1) {
      assert.equal(rec.requestVerificationContinuation(), true);
    }
    assert.equal(rec.requestVerificationContinuation(), false);
    assert.equal(rec.remainingVerificationContinuations(), 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("finalize is idempotent across settled then shutdown-crash", () => {
  const root = freshRoot();
  try {
    const rec = new TraceRecorder({ rootDir: root });
    begin(rec);
    rec.finalize("settled");
    rec.finalize("crash");
    const envelope = JSON.parse(readFileSync(join(root, rec.runId!, "run.json"), "utf8"));
    assert.equal(envelope.termination, "settled");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("default onError never throws and writes errors.log inside rootDir", () => {
  const root = freshRoot();
  try {
    const rec = new TraceRecorder({ rootDir: root });
    begin(rec);
    rec.finalize("settled");
    // appendEvent setelah finalize harus gagal di dalam recorder tanpa melempar
    rec.recordToolCall("bash", "t1", { command: "true" });
    const log = readFileSync(join(root, "errors.log"), "utf8");
    assert.ok(log.length > 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
