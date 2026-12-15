import { test } from "node:test";
import assert from "node:assert/strict";
import { buildMultiTaskEvaluationReport, type TaskRunPair } from "../src/report/multi-task.js";
import { expandTaskPaths } from "../src/cli/evaluate-candidate.js";
import type { EvidenceReport } from "../src/replay/run.js";
import { join } from "node:path";

function ev(taskId: string, decision: "pass" | "fail" | "unverified", startedAt: string): EvidenceReport {
  return {
    schemaVersion: "1",
    kind: "replay-verification",
    mode: "agent",
    taskId,
    taskVersion: "1.0.0-draft.1",
    taskRoot: ".",
    startedAt,
    endedAt: startedAt,
    workspaceKept: false,
    checks: [],
    decision,
    notes: [],
    evidencePath: `var/evidence/${taskId}-${startedAt}.json`,
  };
}

function pair(taskId: string, bDec: Array<"pass" | "fail" | "unverified">, cDec: Array<"pass" | "fail" | "unverified">): TaskRunPair {
  return {
    taskId,
    baseline: bDec.map((d, i) => ev(taskId, d, `2026-12-13T0${i}:00:00Z`)),
    candidate: cDec.map((d, i) => ev(taskId, d, `2026-12-13T0${i}:30:00Z`)),
  };
}

test("multi-task: agregasi pooled + per-task Wilson CI + verdict", () => {
  const report = buildMultiTaskEvaluationReport({
    candidateContentHash: "sha256:x",
    candidateSpecId: "cand",
    model: "m",
    runsPerArm: 2,
    pairs: [
      pair("t1", ["pass", "fail"], ["pass", "pass"]),
      pair("t2", ["pass", "pass"], ["pass", "unverified"]),
    ],
    now: () => new Date("2026-12-13T00:00:00Z"),
  });
  assert.equal(report.kind, "multi-task-candidate-evaluation");
  assert.equal(report.tasks.length, 2);
  assert.equal(report.pooled.baseline.runs, 4);
  assert.equal(report.pooled.baseline.pass, 3);
  assert.equal(report.pooled.candidate.pass, 3);
  assert.equal(report.pooled.candidate.unverified, 1);
  assert.equal(report.pooled.discordant.baselineOnly, 1);
  assert.equal(report.pooled.discordant.candidateOnly, 1);
  assert.equal(report.overallVerdict, "no-difference");
  assert.equal(report.pooled.mcnemarP, 1);
  assert.equal(report.tasks[0]!.passRate.baseline.rate, 0.5);
  const ci = report.tasks[0]!.passRate.baseline.ci95;
  assert.ok(ci[0] > 0 && ci[0] < 0.5 && ci[1] > 0.5 && ci[1] <= 1);
  assert.equal(report.tasks[1]!.passRate.candidate.rate, 0.5);
  assert.equal(report.evidenceRefs.length, 8);
  assert.equal(report.createdAt, "2026-12-13T00:00:00.000Z");
  assert.ok(report.notes.some((n) => /BUKAN gate decision/.test(n)));
});

test("multi-task: nol diskordan ⇒ insufficient-discordance; semua pass ⇒ tidak berubah", () => {
  const report = buildMultiTaskEvaluationReport({
    candidateContentHash: "sha256:x",
    candidateSpecId: "cand",
    runsPerArm: 2,
    pairs: [pair("t1", ["pass", "pass"], ["pass", "pass"])],
  });
  assert.equal(report.overallVerdict, "insufficient-discordance");
  assert.equal(report.pooled.mcnemarP, 1);
  assert.equal(report.pooled.baseline.pass, 2);
});

test("multi-task: diskordan arah candidate-only dihitung & direction", () => {
  const report = buildMultiTaskEvaluationReport({
    candidateContentHash: "sha256:x",
    candidateSpecId: "cand",
    runsPerArm: 2,
    pairs: [pair("t1", ["fail", "fail"], ["pass", "pass"])],
  });
  assert.equal(report.pooled.discordant.candidateOnly, 2);
  assert.equal(report.pooled.discordant.baselineOnly, 0);
  // p=1 (dua pasangan diskordan, semua satu arah) — tidak pernah promote.
  assert.equal(report.overallVerdict, "no-difference");
});

test("multi-task: menolak pairs kosong", () => {
  assert.throws(
    () => buildMultiTaskEvaluationReport({ candidateContentHash: "sha256:x", candidateSpecId: "cand", runsPerArm: 1, pairs: [] }),
    /minimal satu task/,
  );
});

test("multi-task: taskId yang tidak cocok dengan evidence ditolak oleh pairedCompare", () => {
  assert.throws(() => {
    buildMultiTaskEvaluationReport({
      candidateContentHash: "sha256:x",
      candidateSpecId: "cand",
      runsPerArm: 1,
      pairs: [{ taskId: "t1", baseline: [ev("t1", "pass", "a")], candidate: [ev("t2", "pass", "b")] }],
    });
  });
});

test("expandTaskPaths: satu path, glob, dan tanpa hasil", () => {
  const single = expandTaskPaths("benchmarks/examples/files-001/task.json");
  assert.equal(single.length, 1);
  assert.ok(single[0]!.endsWith(join("files-001", "task.json")));
  const many = expandTaskPaths("benchmarks/examples/*/task.json");
  assert.equal(many.length, 6);
  for (const p of many) assert.ok(p.endsWith("task.json"));
  assert.ok(many.some((p) => p.includes("dev-bugfix-intervals")));
  assert.ok(many.some((p) => p.includes("dev-bugfix-csv-escape")));
  assert.deepEqual(expandTaskPaths("no/such/dir/*/task.json"), []);
});

test("expandTaskPaths: hasil terurut deterministik", () => {
  const a = expandTaskPaths("benchmarks/examples/*/task.json");
  const b = expandTaskPaths("benchmarks/examples/*/task.json");
  assert.deepEqual(a, b);
});
