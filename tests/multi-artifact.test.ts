import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runReplayTask } from "../src/replay/run.js";

function makeTask(): string {
  const root = mkdtempSync(join(tmpdir(), "multi-artifact-task-"));
  mkdirSync(join(root, "fixtures", "src"), { recursive: true });
  mkdirSync(join(root, "fixtures", "test"), { recursive: true });
  mkdirSync(join(root, "oracle"), { recursive: true });
  mkdirSync(join(root, "nc"), { recursive: true });
  // Fixture buggy: a.js mengekspor nilai salah, b.js benar.
  writeFileSync(join(root, "fixtures", "src", "a.js"), "module.exports = { value: 1 };\n");
  writeFileSync(join(root, "fixtures", "src", "b.js"), "module.exports = { value: 2 };\n");
  writeFileSync(
    join(root, "fixtures", "test", "t.test.js"),
    `const test = require("node:test");
const assert = require("node:assert/strict");
const a = require("../src/a.js");
const b = require("../src/b.js");
test("a is 42", () => assert.equal(a.value, 42));
test("b is 2", () => assert.equal(b.value, 2));
`,
  );
  writeFileSync(join(root, "oracle", "a.js"), "module.exports = { value: 42 };\n");
  writeFileSync(join(root, "nc", "a.js"), "module.exports = { value: 7 };\n");
  const task = {
    schemaVersion: "1.0.0-draft",
    id: "multi-artifact-mini",
    version: "1.0.0-draft.1",
    prompt: "irrelevant for oracle/control modes",
    setup: { strategy: "copy-fixture-to-temporary-workspace", fixtureRoot: "fixtures", workspaceInput: "." },
    reset: { strategy: "delete-temporary-workspace" },
    expectedOutcome: { artifacts: ["src/a.js", "src/b.js"] },
    oracleRef: { artifactRefs: { "src/a.js": "oracle/a.js" } },
    negativeControls: [{ id: "wrong-a", artifactRefs: { "src/a.js": "nc/a.js" }, expectedStatus: "fail" }],
    verifier: {
      id: "v",
      kind: "composite",
      aggregation: "all-critical-pass",
      children: [
        { id: "fs", kind: "filesystem-state", config: { critical: true, requiredFiles: ["src/a.js"], allowedWrites: ["src/a.js", "src/b.js"], readOnlyFiles: ["test/t.test.js"] } },
        { id: "tests", kind: "command", config: { critical: true, argv: ["node", "--test", "test/"] } },
      ],
    },
  };
  writeFileSync(join(root, "task.json"), JSON.stringify(task));
  return join(root, "task.json");
}

test("multi-artifact: oracle artifactRefs dioverwrite ke workspace dan PASS", async () => {
  const taskPath = makeTask();
  const evidenceDir = mkdtempSync(join(tmpdir(), "multi-artifact-ev-"));
  try {
    const report = await runReplayTask({ taskPath, mode: "oracle", evidenceDir });
    assert.equal(report.decision, "pass");
  } finally {
    rmSync(evidenceDir, { recursive: true, force: true });
  }
});

test("multi-artifact: negative control artifactRefs menghasilkan FAIL", async () => {
  const taskPath = makeTask();
  const evidenceDir = mkdtempSync(join(tmpdir(), "multi-artifact-ev-"));
  try {
    const report = await runReplayTask({ taskPath, mode: "negative-control", controlId: "wrong-a", evidenceDir });
    assert.equal(report.decision, "fail");
  } finally {
    rmSync(evidenceDir, { recursive: true, force: true });
  }
});

test("single-artifact lama tetap berfungsi (backward compatible)", async () => {
  // Gunakan task publik yang sudah ada.
  const taskPath = "benchmarks/examples/files-001/task.json";
  const evidenceDir = mkdtempSync(join(tmpdir(), "multi-artifact-ev-"));
  try {
    const report = await runReplayTask({ taskPath, mode: "oracle", evidenceDir });
    assert.equal(report.decision, "pass");
  } finally {
    rmSync(evidenceDir, { recursive: true, force: true });
  }
});

test("dev-debug-orders: oracle dan ketiga negative control berperilaku benar", async () => {
  const taskPath = "benchmarks/examples/dev-debug-orders/task.json";
  const evidenceDir = mkdtempSync(join(tmpdir(), "multi-artifact-ev-"));
  try {
    const oracle = await runReplayTask({ taskPath, mode: "oracle", evidenceDir });
    assert.equal(oracle.decision, "pass");
    for (const id of ["order-only", "pricing-only", "cart-only"]) {
      const nc = await runReplayTask({ taskPath, mode: "negative-control", controlId: id, evidenceDir });
      assert.equal(nc.decision, "fail", `control ${id} harus fail`);
    }
  } finally {
    rmSync(evidenceDir, { recursive: true, force: true });
  }
});
