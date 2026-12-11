import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  hashFile,
  parseManifest,
  resolveWithinRoot,
  verifyManifest,
} from "../src/protected/manifest.js";

function setup() {
  const root = mkdtempSync(join(tmpdir(), "mc-evolnes-manifest-"));
  writeFileSync(join(root, "a.txt"), "alpha");
  mkdirSync(join(root, "sub"));
  writeFileSync(join(root, "sub", "b.txt"), "beta");
  return root;
}

test("hashFile produces a stable sha256", () => {
  const root = setup();
  const digest = hashFile(join(root, "a.txt"));
  assert.match(digest, /^[0-9a-f]{64}$/);
  assert.equal(digest, hashFile(join(root, "a.txt")));
});

test("verifyManifest passes on intact tree", () => {
  const root = setup();
  const manifest = parseManifest({
    version: 1,
    entries: [
      { path: "a.txt", sha256: hashFile(join(root, "a.txt")) },
      { path: "sub/b.txt", sha256: hashFile(join(root, "sub", "b.txt")) },
    ],
  });
  const result = verifyManifest(root, manifest);
  assert.equal(result.ok, true);
  assert.equal(result.checked, 2);
  assert.equal(result.violations.length, 0);
});

test("verifyManifest detects tampering", () => {
  const root = setup();
  const manifest = parseManifest({
    version: 1,
    entries: [{ path: "a.txt", sha256: hashFile(join(root, "a.txt")) }],
  });
  writeFileSync(join(root, "a.txt"), "tampered");
  const result = verifyManifest(root, manifest);
  assert.equal(result.ok, false);
  assert.deepEqual(result.violations.map((v) => v.reason), ["hash-mismatch"]);
});

test("verifyManifest reports missing files", () => {
  const root = setup();
  const manifest = parseManifest({
    version: 1,
    entries: [{ path: "nope.txt", sha256: "0".repeat(64) }],
  });
  const result = verifyManifest(root, manifest);
  assert.equal(result.ok, false);
  assert.deepEqual(result.violations.map((v) => v.reason), ["missing"]);
});

test("parseManifest rejects absolute paths and bad hashes", () => {
  assert.throws(() => parseManifest({ version: 1, entries: [{ path: "/abs", sha256: "0".repeat(64) }] }));
  assert.throws(() => parseManifest({ version: 1, entries: [{ path: "a", sha256: "zz" }] }));
  assert.throws(() => parseManifest({ version: 2, entries: [] }));
  assert.throws(() => parseManifest({ version: 1, entries: "nope" }));
});

test("resolveWithinRoot blocks traversal and escapes", () => {
  const root = setup();
  assert.equal(resolveWithinRoot(root, ".."), undefined);
  assert.equal(resolveWithinRoot(root, "/etc/passwd"), undefined);
  assert.ok(resolveWithinRoot(root, "sub/b.txt"));
  assert.ok(resolveWithinRoot(root, "does/not/exist/yet.txt"));
});
