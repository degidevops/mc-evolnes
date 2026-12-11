import { test } from "node:test";
import assert from "node:assert/strict";
import { decideSandboxPolicy, parseSandboxConfig, SandboxConfigError } from "../src/sandbox/policy.js";

test("sandbox enabled + backend unavailable fails closed", () => {
  const d = decideSandboxPolicy({ enabled: true, backend: "docker", backendAvailable: false });
  assert.equal(d.codeExecution, "blocked");
  assert.equal(d.autoExecute, false);
  assert.equal(d.autoPromote, false);
});

test("sandbox enabled + no backend configured fails closed", () => {
  const d = decideSandboxPolicy({ enabled: true, backend: null, backendAvailable: false });
  assert.equal(d.codeExecution, "blocked");
});

test("sandbox enabled + backend available still requires approvals, never auto-promote", () => {
  const d = decideSandboxPolicy({ enabled: true, backend: "docker", backendAvailable: true });
  assert.equal(d.codeExecution, "allowed-by-policy");
  assert.equal(d.requiresExecutionApproval, true);
  assert.equal(d.requiresActivationApproval, true);
  assert.equal(d.autoExecute, false);
  assert.equal(d.autoPromote, false);
});

test("sandbox disabled requires explicit human approval, never auto", () => {
  const d = decideSandboxPolicy({ enabled: false, backend: null, backendAvailable: false });
  assert.equal(d.codeExecution, "requires-human-approval");
  assert.equal(d.requiresExecutionApproval, true);
  assert.equal(d.requiresActivationApproval, true);
  assert.equal(d.autoExecute, false);
  assert.equal(d.autoPromote, false);
});

test("config parser rejects garbage", () => {
  assert.throws(() => parseSandboxConfig(null), SandboxConfigError);
  assert.throws(() => parseSandboxConfig({ enabled: "yes" }), SandboxConfigError);
  assert.throws(() => parseSandboxConfig({ enabled: true, backend: 42 }), SandboxConfigError);
});

test("config file cannot grant itself backend availability", () => {
  // Even if the file claims availability, without a probe result it stays unavailable.
  const parsed = parseSandboxConfig({ enabled: true, backend: "docker", backendAvailable: true });
  assert.equal(parsed.backendAvailable, false);
  const probed = parseSandboxConfig({ enabled: true, backend: "docker" }, true);
  assert.equal(probed.backendAvailable, true);
});
