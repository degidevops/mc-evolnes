import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  sealTaskDir,
  unsealToTemp,
  verifySealedStore,
  verifySealedStoreDeep,
  MANIFEST_RELPATH,
} from "../src/heldout/seal.js";
import { runVerifier } from "../src/verify/verifiers.js";

function makeFixture(): string {
  const dir = mkdtempSync(join(tmpdir(), "heldout-test-"));
  writeFileSync(join(dir, "task.json"), JSON.stringify({ schemaVersion: "1.0.0-draft", id: "t", version: "1", prompt: "p" }));
  mkdirSync(join(dir, "sub"));
  writeFileSync(join(dir, "sub", "file.txt"), "hello");
  return dir;
}

test("command verifier: exit 0 = pass, non-zero = fail", () => {
  const ctx = { workspaceDir: process.cwd(), taskRoot: process.cwd(), beforeManifest: null };
  const ok = runVerifier({ id: "v", kind: "command", config: { argv: ["node", "-e", "process.exit(0)"] } }, ctx);
  assert.equal(ok.status, "pass");
  const bad = runVerifier({ id: "v", kind: "command", config: { argv: ["node", "-e", "process.exit(3)"] } }, ctx);
  assert.equal(bad.status, "fail");
  const empty = runVerifier({ id: "v", kind: "command", config: { argv: [] } }, ctx);
  assert.equal(empty.status, "unverified");
});

test("seal → verify roundtrip; unseal mengembalikan isi persis", () => {
  const src = makeFixture();
  const repoRoot = mkdtempSync(join(tmpdir(), "heldout-repo-"));
  const outDir = join(repoRoot, "store");
  const keyPath = join(repoRoot, "k", "test.key");
  const sealed = sealTaskDir(src, "demo-item-1", repoRoot, { outDir, keyPath });
  assert.match(sealed.sha256, /^[0-9a-f]{64}$/);
  const raw = JSON.parse(readFileSync(join(repoRoot, MANIFEST_RELPATH), "utf8"));
  assert.equal(raw.items.length, 1);
  assert.equal(raw.items[0].id, "demo-item-1");
  assert.equal(raw.items[0].sha256, sealed.sha256);

  const deep = verifySealedStoreDeep(repoRoot, { outDir, keyPath });
  assert.equal(deep.ok, true, deep.problems.join("; "));

  const u = unsealToTemp("demo-item-1", { outDir, keyPath });
  assert.equal(readFileSync(join(u.dir, "sub", "file.txt"), "utf8"), "hello");
  assert.deepEqual(JSON.parse(readFileSync(join(u.dir, "task.json"), "utf8")).id, "t");
  u.cleanup();
  rmSync(src, { recursive: true, force: true });
  rmSync(repoRoot, { recursive: true, force: true });
});

test("verify mendeteksi tamper pada file .heldout", () => {
  const src = makeFixture();
  const repoRoot = mkdtempSync(join(tmpdir(), "heldout-repo-"));
  const outDir = join(repoRoot, "store");
  const keyPath = join(repoRoot, "k", "test.key");
  sealTaskDir(src, "demo-item-2", repoRoot, { outDir, keyPath });
  const blobPath = join(outDir, "demo-item-2.heldout");
  const blob = JSON.parse(readFileSync(blobPath, "utf8"));
  blob.sha256 = "0".repeat(64); // klaim hash palsu
  writeFileSync(blobPath, JSON.stringify(blob));
  const shallow = verifySealedStore(repoRoot, { outDir });
  assert.equal(shallow.ok, false);
  const deep = verifySealedStoreDeep(repoRoot, { outDir, keyPath });
  assert.equal(deep.ok, false);
  rmSync(src, { recursive: true, force: true });
  rmSync(repoRoot, { recursive: true, force: true });
});

test("unseal dengan key salah gagal (fail closed)", () => {
  const src = makeFixture();
  const repoRoot = mkdtempSync(join(tmpdir(), "heldout-repo-"));
  const outDir = join(repoRoot, "store");
  const keyPath = join(repoRoot, "k", "test.key");
  sealTaskDir(src, "demo-item-3", repoRoot, { outDir, keyPath });
  writeFileSync(keyPath, Buffer.alloc(32, 7).toString("base64"), { mode: 0o600 });
  assert.throws(() => unsealToTemp("demo-item-3", { outDir, keyPath }));
  rmSync(src, { recursive: true, force: true });
  rmSync(repoRoot, { recursive: true, force: true });
});

test("seal menolak overwrite tanpa force", () => {
  const src = makeFixture();
  const repoRoot = mkdtempSync(join(tmpdir(), "heldout-repo-"));
  const outDir = join(repoRoot, "store");
  const keyPath = join(repoRoot, "k", "test.key");
  sealTaskDir(src, "demo-item-4", repoRoot, { outDir, keyPath });
  assert.throws(() => sealTaskDir(src, "demo-item-4", repoRoot, { outDir, keyPath }), /sudah ada/);
  rmSync(src, { recursive: true, force: true });
  rmSync(repoRoot, { recursive: true, force: true });
});
