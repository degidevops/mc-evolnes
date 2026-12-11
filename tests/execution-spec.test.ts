import { test } from "node:test";
import assert from "node:assert/strict";
import { parseExecutionSpec, ExecutionSpecError } from "../src/execution/spec.js";

test("accepts a valid spec", () => {
  const spec = parseExecutionSpec({
    profile: "wasm-pure",
    limits: { wallTimeMs: 5000, memoryBytes: 64 * 1024 * 1024 },
    determinism: "seeded",
  });
  assert.equal(spec.profile, "wasm-pure");
  assert.equal(spec.limits.wallTimeMs, 5000);
  assert.equal(spec.determinism, "seeded");
});

test("rejects unknown profile", () => {
  assert.throws(
    () => parseExecutionSpec({ profile: "root", limits: { wallTimeMs: 1, memoryBytes: 1 } }),
    ExecutionSpecError,
  );
});

test("rejects non-positive or non-finite limits", () => {
  for (const limits of [
    { wallTimeMs: 0, memoryBytes: 1000 },
    { wallTimeMs: 1000, memoryBytes: -1 },
    { wallTimeMs: Number.NaN, memoryBytes: 1000 },
    { wallTimeMs: 1000, memoryBytes: Number.POSITIVE_INFINITY },
  ]) {
    assert.throws(() => parseExecutionSpec({ profile: "node-full", limits }), ExecutionSpecError);
  }
});

test("rejects missing limits object", () => {
  assert.throws(() => parseExecutionSpec({ profile: "declarative", limits: undefined }), ExecutionSpecError);
});

test("collects multiple issues in one error", () => {
  try {
    parseExecutionSpec({ profile: "nope", limits: { wallTimeMs: -1, memoryBytes: -1 } });
    assert.fail("should have thrown");
  } catch (error) {
    assert.ok(error instanceof ExecutionSpecError);
    assert.ok(error.issues.length >= 3, `expected >=3 issues, got: ${error.issues.join("; ")}`);
  }
});
