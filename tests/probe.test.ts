import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  probeFilesystem,
  probeProcessControl,
  probeSqlite,
  probeWasm,
  probeNetwork,
  probeSandbox,
  runCapabilityProbes,
} from "../src/capability/probe.js";
import { isExecutionProfile, capabilitiesFor, EXECUTION_PROFILES } from "../src/capability/matrix.js";

test("filesystem probe succeeds in a writable temp dir", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mc-evolnes-probe-"));
  const result = await probeFilesystem(dir);
  assert.equal(result.available, true);
});

test("process control probe can spawn and reap a child", async () => {
  const result = await probeProcessControl();
  assert.equal(result.available, true);
});

test("sqlite probe reports honestly (available or explicit reason)", async () => {
  const result = await probeSqlite();
  if (!result.available) assert.ok(result.detail, "failure must carry a reason");
});

test("wasm probe compiles a minimal module", async () => {
  const result = await probeWasm();
  assert.equal(result.available, true);
});

test("network probe is skipped without an explicit target", async () => {
  const result = await probeNetwork(undefined);
  assert.equal(result.available, false);
  assert.match(result.detail ?? "", /skipped/);
});

test("sandbox probe fails closed: no backend implemented yet", async () => {
  const result = await probeSandbox();
  assert.equal(result.available, false);
});

test("full report lists all probes", async () => {
  const report = await runCapabilityProbes();
  assert.equal(report.probes.length, 6);
  const names = report.probes.map((p) => p.name).sort();
  assert.deepEqual(names, ["filesystem", "network", "process-control", "sandbox", "sqlite", "wasm"]);
});

test("profile matrix: unknown profiles are rejected, known ones report capabilities", () => {
  assert.equal(isExecutionProfile("node-full"), true);
  assert.equal(isExecutionProfile("root"), false);
  for (const profile of EXECUTION_PROFILES) {
    const caps = capabilitiesFor(profile);
    assert.equal(caps.network, "none");
  }
  assert.equal(capabilitiesFor("declarative").executesCode, false);
  assert.equal(capabilitiesFor("node-full").mayRunWithoutSandbox, false);
});
