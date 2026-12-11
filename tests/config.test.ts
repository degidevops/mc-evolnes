import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { loadProtectedDefaults, assertProtectedDefaultsInvariants, ProtectedConfigError } from "../src/protected/config.js";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

test("the repository protected-defaults.json loads and passes invariants", () => {
  const config = loadProtectedDefaults(join(repoRoot, "control", "config", "protected-defaults.json"));
  assert.equal(config.schemaVersion, "1.0.0-draft");
  assert.equal(config.status, "initial-default");
});

test("missing budgets are rejected", () => {
  assert.throws(
    () => assertProtectedDefaultsInvariants({ schemaVersion: "x", status: "y", evaluation: {}, budgets: {}, operations: {} }),
    ProtectedConfigError,
  );
});

test("negative budget values are rejected", () => {
  const valid = loadProtectedDefaults(join(repoRoot, "control", "config", "protected-defaults.json"));
  const broken = structuredClone(valid) as unknown as Record<string, unknown>;
  (broken["budgets"] as Record<string, unknown>)["maxConcurrentWorkers"] = -1;
  assert.throws(() => assertProtectedDefaultsInvariants(broken), ProtectedConfigError);
});

test("null maxModelCostPerCycle is allowed (D-036)", () => {
  const valid = loadProtectedDefaults(join(repoRoot, "control", "config", "protected-defaults.json"));
  assert.doesNotThrow(() => assertProtectedDefaultsInvariants(valid));
  assert.equal((valid.budgets as Record<string, unknown>)["maxModelCostPerCycle"], null);
});

test("negative maxModelCostPerCycle is rejected", () => {
  const valid = loadProtectedDefaults(join(repoRoot, "control", "config", "protected-defaults.json"));
  const broken = structuredClone(valid) as unknown as Record<string, unknown>;
  (broken["budgets"] as Record<string, unknown>)["maxModelCostPerCycle"] = -5;
  assert.throws(() => assertProtectedDefaultsInvariants(broken), ProtectedConfigError);
});
