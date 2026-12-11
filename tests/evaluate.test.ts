import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCandidateEvaluationReport, descriptiveVerdict, renderPromptSections } from "../src/evaluate/report.js";
import type { PairedCompareReport } from "../src/report/paired-compare.js";

const mkPaired = (baselineOnly: number, candidateOnly: number, p: number | null): PairedCompareReport => ({
  schemaVersion: "1",
  kind: "paired-comparison",
  taskId: "t",
  taskVersion: "1.0.0",
  baseline: { label: "baseline", runs: 4, pass: 4 - baselineOnly, fail: baselineOnly, unverified: 0 },
  candidate: { label: "candidate", runs: 4, pass: 4 - candidateOnly, fail: candidateOnly, unverified: 0 },
  discordant: { baselineOnly, candidateOnly },
  mcnemarP: p,
  notes: [],
});

test("descriptiveVerdict: tidak ada discordant → insufficient-discordance", () => {
  assert.equal(descriptiveVerdict(mkPaired(0, 0, 1)), "insufficient-discordance");
});

test("descriptiveVerdict: p>=0.05 → no-difference", () => {
  assert.equal(descriptiveVerdict(mkPaired(1, 2, 0.5)), "no-difference");
});

test("descriptiveVerdict: arah dan signifikansi", () => {
  assert.equal(descriptiveVerdict(mkPaired(0, 6, 0.03125)), "candidate-better");
  assert.equal(descriptiveVerdict(mkPaired(6, 0, 0.03125)), "candidate-worse");
});

test("buildCandidateEvaluationReport membawa hash + catatan non-gate", () => {
  const r = buildCandidateEvaluationReport({
    candidateContentHash: "sha256:" + "a".repeat(64),
    candidateSpecId: "cand-1",
    model: "m",
    runsPerArm: 2,
    paired: mkPaired(0, 0, 1),
    now: () => new Date("2026-12-12T00:00:00.000Z"),
  });
  assert.equal(r.kind, "candidate-evaluation");
  assert.equal(r.verdict, "insufficient-discordance");
  assert.ok(r.notes.some((n) => n.includes("BUKAN gate decision")));
});

test("renderPromptSections mempertahankan urutan array", () => {
  const out = renderPromptSections([
    { id: "b", role: "system", template: "DUA" },
    { id: "a", role: "system", template: "SATU" },
  ]);
  assert.deepEqual(out.split("\n\n"), ["DUA", "SATU"]);
});
