import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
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

test("tool_execution_end with isError stores redacted errorExcerpt in artifact", () => {
  const root = freshRoot();
  try {
    const rec = new TraceRecorder({ rootDir: root });
    begin(rec);
    rec.recordToolCall("bash", "call-err", { command: "false" });
    rec.recordToolExecutionEnd("bash", "call-err", true, 42, {
      content: [{ type: "text", text: "sk-abcdefghijklmnopqrstuvwxyz123456 boom\nCommand exited with code 2" }],
    });
    rec.finalize("settled");
    const events = readFileSync(join(root, rec.runId!, "events.jsonl"), "utf8")
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l));
    const end = events.find((e) => e.kind === "tool_execution_end");
    assert.ok(end, "tool_execution_end event exists");
    const artifact = JSON.parse(
      readFileSync(join(root, rec.runId!, "artifacts", end.payloadRef.artifactId), "utf8"),
    );
    assert.equal(artifact.isError, true);
    assert.equal(artifact.durationMs, 42);
    assert.ok(typeof artifact.errorExcerpt === "string");
    assert.match(artifact.errorExcerpt, /Command exited with code 2/);
    assert.ok(!artifact.errorExcerpt.includes("sk-abcdefghijklmnopqrstuvwxyz123456"));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("tool_execution_end without isError stores no errorExcerpt", () => {
  const root = freshRoot();
  try {
    const rec = new TraceRecorder({ rootDir: root });
    begin(rec);
    rec.recordToolExecutionEnd("bash", "call-ok", false, 10, {
      content: [{ type: "text", text: "fine" }],
    });
    rec.finalize("closed");
    const events = readFileSync(join(root, rec.runId!, "events.jsonl"), "utf8")
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l));
    const end = events.find((e) => e.kind === "tool_execution_end");
    const artifact = JSON.parse(
      readFileSync(join(root, rec.runId!, "artifacts", end.payloadRef.artifactId), "utf8"),
    );
    assert.equal(artifact.errorExcerpt, undefined);
    const envelope = JSON.parse(readFileSync(join(root, rec.runId!, "run.json"), "utf8"));
    assert.equal(envelope.termination, "closed");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("agent_settled finalizes the run; the next prompt opens a NEW run instead of dropping events", () => {
  const root = freshRoot();
  try {
    const rec = new TraceRecorder({ rootDir: root });
    begin(rec);
    const firstRun = rec.runId;
    rec.recordPrompt("prompt pertama");
    rec.recordToolCall("bash", "c1", { command: "true" });
    rec.finalize("settled"); // == agent_settled
    rec.recordPrompt("prompt kedua"); // sesi yang sama, agent jalan lagi
    rec.recordToolCall("bash", "c2", { command: "true" });
    rec.finalize("settled");
    const runs = readdirSync(root).filter((f) => f.startsWith("run_"));
    assert.equal(runs.length, 2, "satu sesi Pi menghasilkan dua run (satu per agent run)");
    assert.ok(firstRun);
    const firstArtifacts = readdirSync(join(root, firstRun!, "artifacts")).map((f) =>
      readFileSync(join(root, firstRun!, "artifacts", f), "utf8"),
    ).join("\n");
    assert.ok(firstArtifacts.includes("prompt pertama"), "run pertama memuat prompt pertama");
    const second = runs.find((r) => r !== firstRun)!;
    const secondArtifacts = readdirSync(join(root, second, "artifacts")).map((f) =>
      readFileSync(join(root, second, "artifacts", f), "utf8"),
    ).join("\n");
    assert.ok(secondArtifacts.includes("prompt kedua"), "prompt setelah settle harus terekam di run baru");
    assert.equal(
      JSON.parse(readFileSync(join(root, second, "run.json"), "utf8")).termination,
      "settled",
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("close() finalizes as closed and never reopens a run", () => {
  const root = freshRoot();
  try {
    const rec = new TraceRecorder({ rootDir: root });
    begin(rec);
    rec.recordPrompt("hello");
    rec.close();
    rec.recordPrompt("after close");
    const runs = readdirSync(root).filter((f) => f.startsWith("run_"));
    assert.equal(runs.length, 1);
    const envelope = JSON.parse(readFileSync(join(root, runs[0]!, "run.json"), "utf8"));
    assert.equal(envelope.termination, "closed");
    const events = readFileSync(join(root, runs[0]!, "events.jsonl"), "utf8");
    assert.ok(!events.includes("after close"));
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
    rec.recordPrompt("prompt pertama");
    // Paksa kegagalan store: hapus direktori run, lalu append lagi.
    rmSync(join(root, rec.runId!), { recursive: true, force: true });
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
    rec.recordPrompt("prompt pertama");
    // appendEvent gagal di dalam recorder (run dir dihapus) tanpa melempar
    rmSync(join(root, rec.runId!), { recursive: true, force: true });
    rec.recordToolCall("bash", "t1", { command: "true" });
    const log = readFileSync(join(root, "errors.log"), "utf8");
    assert.ok(log.length > 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
