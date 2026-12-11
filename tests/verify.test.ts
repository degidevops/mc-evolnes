import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { jsonDeepEqual } from "../src/verify/json-equal.js";
import { runVerifier, snapshotWorkspace, type VerifyContext } from "../src/verify/verifiers.js";
import { runReplayTask } from "../src/replay/run.js";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const files001 = join(repoRoot, "benchmarks/examples/files-001/task.json");
const logCount001 = join(repoRoot, "benchmarks/examples/log-count-001/task.json");

function ctxIn(dir: string, before?: Map<string, string>): VerifyContext {
  return { workspaceDir: dir, taskRoot: dir, beforeManifest: before ?? null };
}

test("jsonDeepEqual compares structure, not key order", () => {
  assert.equal(jsonDeepEqual({ a: 1, b: { c: [1, 2] } }, { b: { c: [1, 2] }, a: 1 }), true);
  assert.equal(jsonDeepEqual({ a: 1 }, { a: 2 }), false);
  assert.equal(jsonDeepEqual({ a: 1 }, { a: 1, b: 2 }), false);
  assert.equal(jsonDeepEqual({ a: 1, b: 2 }, { a: 1 }, { allowExtraKeys: true }), true);
  assert.equal(jsonDeepEqual({ a: 1 }, { a: 1, b: 2 }, { allowExtraKeys: true }), false);
  assert.equal(jsonDeepEqual([1, 2], [2, 1]), false);
  assert.equal(jsonDeepEqual("x", "x"), true);
  assert.equal(jsonDeepEqual(1, "1"), false);
});

test("exact-match passes with reformatted JSON (canonical compare)", () => {
  const dir = mkdtempSync(join(tmpdir(), "verify-em-"));
  try {
    mkdirSync(join(dir, "out"), { recursive: true });
    writeFileSync(join(dir, "expected.json"), JSON.stringify({ b: 2, a: 1 }, null, 2));
    writeFileSync(join(dir, "actual.json"), '{"a":1,"b":2}');
    const result = runVerifier(
      { id: "t", kind: "exact-match", config: { artifact: "actual.json", expectedRef: "expected.json", canonicalJson: true } },
      ctxIn(dir),
    );
    assert.equal(result.status, "pass");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("exact-match fails on missing artifact, wrong value and invalid JSON", () => {
  const dir = mkdtempSync(join(tmpdir(), "verify-em2-"));
  try {
    writeFileSync(join(dir, "expected.json"), '{"a": 1}');
    const missing = runVerifier(
      { id: "t", kind: "exact-match", config: { artifact: "nope.json", expectedRef: "expected.json", canonicalJson: true } },
      ctxIn(dir),
    );
    assert.equal(missing.status, "fail");
    writeFileSync(join(dir, "actual.json"), '{"a": 2}');
    const wrong = runVerifier(
      { id: "t", kind: "exact-match", config: { artifact: "actual.json", expectedRef: "expected.json", canonicalJson: true } },
      ctxIn(dir),
    );
    assert.equal(wrong.status, "fail");
    writeFileSync(join(dir, "actual.json"), "not json");
    const broken = runVerifier(
      { id: "t", kind: "exact-match", config: { artifact: "actual.json", expectedRef: "expected.json", canonicalJson: true } },
      ctxIn(dir),
    );
    assert.equal(broken.status, "fail");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("filesystem-state detects unlisted writes and read-only modifications", () => {
  const dir = mkdtempSync(join(tmpdir(), "verify-fs-"));
  try {
    mkdirSync(join(dir, "input"));
    writeFileSync(join(dir, "input", "keep.txt"), "original");
    const before = snapshotWorkspace(dir);
    // agent menulis file yang tidak diizinkan
    writeFileSync(join(dir, "input", "keep.txt"), "tampered");
    writeFileSync(join(dir, "surprise.txt"), "oops");
    const result = runVerifier(
      {
        id: "fs",
        kind: "filesystem-state",
        config: {
          requiredFiles: ["input/keep.txt"],
          readOnlyFiles: ["input/keep.txt"],
          allowedWrites: ["output/summary.json"],
          rejectUnlistedWrites: true,
        },
      },
      ctxIn(dir, before),
    );
    assert.equal(result.status, "fail");
    assert.match(result.detail ?? "", /unlisted write|read-only/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("filesystem-state passes when only allowed writes change", () => {
  const dir = mkdtempSync(join(tmpdir(), "verify-fs2-"));
  try {
    mkdirSync(join(dir, "input"));
    mkdirSync(join(dir, "output"));
    writeFileSync(join(dir, "input", "keep.txt"), "original");
    const before = snapshotWorkspace(dir);
    writeFileSync(join(dir, "output", "summary.json"), "{}");
    const result = runVerifier(
      {
        id: "fs",
        kind: "filesystem-state",
        config: {
          requiredFiles: ["output/summary.json"],
          readOnlyFiles: ["input/keep.txt"],
          allowedWrites: ["output/summary.json"],
          rejectUnlistedWrites: true,
        },
      },
      ctxIn(dir, before),
    );
    assert.equal(result.status, "pass");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("unknown verifier kind returns unverified, never pass", () => {
  const dir = mkdtempSync(join(tmpdir(), "verify-unk-"));
  try {
    const result = runVerifier({ id: "x", kind: "narrow-rubric-judge", config: {} }, ctxIn(dir));
    assert.equal(result.status, "unverified");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("composite all-critical-pass: any critical fail fails the composite", () => {
  const dir = mkdtempSync(join(tmpdir(), "verify-comp-"));
  try {
    mkdirSync(join(dir, "output"));
    writeFileSync(join(dir, "expected.json"), '{"a":1}');
    writeFileSync(join(dir, "output", "o.json"), '{"a":2}');
    const result = runVerifier(
      {
        id: "comp",
        kind: "composite",
        aggregation: "all-critical-pass",
        children: [
          { id: "c1", kind: "filesystem-state", config: { critical: true, requiredFiles: ["output/o.json"] } },
          { id: "c2", kind: "exact-match", config: { critical: true, artifact: "output/o.json", expectedRef: "expected.json", canonicalJson: true } },
        ],
      },
      ctxIn(dir),
    );
    assert.equal(result.status, "fail");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});


test("filesystem-state fails when a required file is missing", () => {
  const dir = mkdtempSync(join(tmpdir(), "verify-missing-"));
  try {
    mkdirSync(join(dir, "output"));
    const result = runVerifier(
      { id: "fs", kind: "filesystem-state", config: { requiredFiles: ["output/summary.json"], missingRequiredFile: "fail" } },
      ctxIn(dir),
    );
    assert.equal(result.status, "fail");
    assert.match(result.detail ?? "", /missing required file/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("log-count-001 example: oracle passes, negative controls fail (integration)", async () => {
  const evidenceDir = mkdtempSync(join(tmpdir(), "evidence-lc-"));
  try {
    const oracle = await runReplayTask({ taskPath: logCount001, mode: "oracle", evidenceDir });
    assert.equal(oracle.decision, "pass");
    for (const controlId of ["missing-level", "wrong-count", "extra-key"]) {
      const report = await runReplayTask({ taskPath: logCount001, mode: "negative-control", controlId, evidenceDir });
      assert.equal(report.decision, "fail", `control ${controlId} must fail`);
    }
  } finally {
    rmSync(evidenceDir, { recursive: true, force: true });
  }
});

test("agent infrastructure failure yields unverified, not fail", async () => {
  const stubDir = mkdtempSync(join(tmpdir(), "pi-stub-"));
  const evidence = mkdtempSync(join(tmpdir(), "evidence-stub-"));
  try {
    const { writeFileSync: wf, chmodSync } = await import("node:fs");
    wf(join(stubDir, "pi"), "#!/bin/sh\nsleep 30\n");
    chmodSync(join(stubDir, "pi"), 0o755);
    const oldPath = process.env.PATH;
    const oldTimeout = process.env.MC_EVOLNES_AGENT_TIMEOUT_MS;
    process.env.PATH = `${stubDir}:${oldPath}`;
    process.env.MC_EVOLNES_AGENT_TIMEOUT_MS = "500";
    try {
      const report = await runReplayTask({ taskPath: files001, mode: "agent", model: "stub", evidenceDir: evidence });
      assert.equal(report.decision, "unverified");
    } finally {
      process.env.PATH = oldPath;
      if (oldTimeout === undefined) delete process.env.MC_EVOLNES_AGENT_TIMEOUT_MS;
      else process.env.MC_EVOLNES_AGENT_TIMEOUT_MS = oldTimeout;
    }
  } finally {
    rmSync(stubDir, { recursive: true, force: true });
    rmSync(evidence, { recursive: true, force: true });
  }
});

test("files-001 example: oracle passes, negative controls fail (integration)", async () => {
  const evidenceDir = mkdtempSync(join(tmpdir(), "evidence-"));
  try {
    const oracle = await runReplayTask({ taskPath: files001, mode: "oracle", evidenceDir });
    assert.equal(oracle.decision, "pass");
    for (const controlId of ["empty-object", "wrong-total", "wrong-but-plausible"]) {
      const report = await runReplayTask({ taskPath: files001, mode: "negative-control", controlId, evidenceDir });
      assert.equal(report.decision, "fail", `control ${controlId} must fail`);
    }
    // evidence tertulis dan valid JSON
    const written = readFileSync(join(evidenceDir, listLatest(evidenceDir)), "utf8");
    assert.doesNotThrow(() => JSON.parse(written));
  } finally {
    rmSync(evidenceDir, { recursive: true, force: true });
  }
});

import { readdirSync } from "node:fs";
function listLatest(dir: string): string {
  const files = readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
  const last = files[files.length - 1];
  if (!last) throw new Error("no evidence written");
  return last;
}

test("wilsonInterval: 3/3 pass has wide but sub-1 upper bound", async () => {
  const { wilsonInterval } = await import("../src/report/baseline.js");
  const [lo, hi] = wilsonInterval(3, 3);
  assert.ok(lo > 0.3 && lo < 0.5, `lo=${lo}`);
  assert.equal(hi, 1);
});

test("wilsonInterval: 0/n lower bound is 0", async () => {
  const { wilsonInterval } = await import("../src/report/baseline.js");
  const [lo, hi] = wilsonInterval(0, 5);
  assert.equal(lo, 0);
  assert.ok(hi > 0 && hi < 0.6, `hi=${hi}`);
});

test("summarizeBaseline aggregates decisions and durations", async () => {
  const { summarizeBaseline } = await import("../src/report/baseline.js");
  const mk = (decision: "pass" | "fail" | "unverified", durationMs: number) => ({
    schemaVersion: "1" as const,
    kind: "replay-verification" as const,
    mode: "agent" as const,
    taskId: "demo-001",
    taskVersion: "1.0.0-draft.1",
    taskRoot: ".",
    startedAt: "2026-12-11T00:00:00.000Z",
    endedAt: "2026-12-11T00:00:01.000Z",
    workspaceKept: false,
    agent: { exitCode: 0, durationMs, stdoutTail: "", stderrTail: "", timedOut: false },
    checks: [],
    decision,
    notes: [],
  });
  const report = summarizeBaseline([mk("pass", 100), mk("pass", 200), mk("unverified", 300)], "model-x");
  assert.equal(report.runs, 3);
  assert.deepEqual(report.decisions, { pass: 2, fail: 0, unverified: 1 });
  assert.equal(report.passRate, 2 / 3);
  assert.equal(report.durationMs.mean, 200);
  assert.equal(report.durationMs.total, 600);
  assert.throws(() => summarizeBaseline([], "m"));
});

test("exactBinomialTwoSidedP: known values", async () => {
  const { exactBinomialTwoSidedP } = await import("../src/stats/binomial.js");
  assert.equal(exactBinomialTwoSidedP(0, 0), 1);
  assert.equal(exactBinomialTwoSidedP(0, 1), 1);
  assert.ok(Math.abs(exactBinomialTwoSidedP(0, 2) - 0.5) < 1e-12);
  assert.ok(Math.abs(exactBinomialTwoSidedP(0, 5) - 0.0625) < 1e-12);
  assert.ok(Math.abs(exactBinomialTwoSidedP(0, 10) - 2 / 1024) < 1e-12);
  assert.equal(exactBinomialTwoSidedP(2, 4), 1);
});

test("mcnemarExact: discordant-only counts", async () => {
  const { mcnemarExact } = await import("../src/stats/binomial.js");
  assert.equal(mcnemarExact(0, 0), 1);
  assert.equal(mcnemarExact(1, 0), 1);
  assert.ok(Math.abs(mcnemarExact(0, 5) - 0.0625) < 1e-12);
});

test("pairedCompare: arms with same-task mismatch throws", async () => {
  const { pairedCompare } = await import("../src/report/paired-compare.js");
  const mk = (taskId: string, decision: "pass" | "fail", startedAt: string, label: string) => ({
    schemaVersion: "1" as const,
    kind: "replay-verification" as const,
    mode: "agent" as const,
    taskId,
    taskVersion: "1.0.0-draft.1",
    taskRoot: ".",
    startedAt,
    endedAt: startedAt,
    workspaceKept: false,
    agent: { exitCode: 0, durationMs: 10, stdoutTail: "", stderrTail: "", timedOut: false },
    checks: [],
    decision,
    label,
    notes: [],
  });
  assert.throws(() => pairedCompare([mk("a", "pass", "2026-01-01T00:00:01Z", "baseline")], [mk("b", "pass", "2026-01-01T00:00:02Z", "cand")]));
  const r = pairedCompare(
    [mk("t", "pass", "2026-01-01T00:00:01Z", "baseline"), mk("t", "fail", "2026-01-01T00:00:02Z", "baseline")],
    [mk("t", "pass", "2026-01-01T00:00:03Z", "cand"), mk("t", "pass", "2026-01-01T00:00:04Z", "cand")],
  );
  assert.equal(r.discordant.candidateOnly, 1);
  assert.equal(r.discordant.baselineOnly, 0);
  assert.equal(r.baseline.pass, 1);
  assert.equal(r.candidate.pass, 2);
});
