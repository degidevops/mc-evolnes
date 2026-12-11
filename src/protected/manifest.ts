/**
 * Protected-path manifest: a list of files that must never change without a
 * release process. Verification resolves real paths (symlink-safe) and
 * compares SHA-256 content hashes.
 *
 * The manifest protects integrity at rest; it does not replace the process
 * boundary, and it never weakens if a check cannot be performed — every
 * failure mode is a violation, not a pass.
 */

import { createHash } from "node:crypto";
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

export interface ManifestEntry {
  /** Path relative to the protected root. */
  path: string;
  /** Expected lowercase hex SHA-256 of the file content. */
  sha256: string;
}

export interface ProtectedPathManifest {
  version: 1;
  entries: ManifestEntry[];
}

export interface ManifestViolation {
  path: string;
  reason: "missing" | "hash-mismatch" | "escapes-root" | "not-a-file" | "unreadable";
  detail?: string;
}

export interface ManifestVerification {
  ok: boolean;
  checked: number;
  violations: ManifestViolation[];
}

export function hashFile(path: string): string {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

/** Parse and structurally validate a manifest. Throws on malformed input. */
export function parseManifest(raw: unknown): ProtectedPathManifest {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new Error("manifest must be an object");
  }
  const root = raw as Record<string, unknown>;
  if (root["version"] !== 1) {
    throw new Error("manifest.version must be 1");
  }
  const entries = root["entries"];
  if (!Array.isArray(entries)) {
    throw new Error("manifest.entries must be an array");
  }
  const parsed: ManifestEntry[] = entries.map((entry, i) => {
    const e = entry as Record<string, unknown>;
    if (typeof e?.["path"] !== "string" || e["path"].length === 0) {
      throw new Error(`manifest.entries[${i}].path must be a non-empty string`);
    }
    if (isAbsolute(e["path"])) {
      throw new Error(`manifest.entries[${i}].path must be relative: ${e["path"]}`);
    }
    if (typeof e?.["sha256"] !== "string" || !/^[0-9a-f]{64}$/.test(e["sha256"])) {
      throw new Error(`manifest.entries[${i}].sha256 must be a lowercase hex SHA-256`);
    }
    return { path: e["path"], sha256: e["sha256"] };
  });
  return { version: 1, entries: parsed };
}

/**
 * Resolve `candidate` strictly inside `root`. Returns the resolved path, or
 * undefined if it escapes (absolute input, `..` traversal, or symlink escape).
 */
export function resolveWithinRoot(root: string, candidate: string): string | undefined {
  const rootReal = realpathSync(root);
  const resolved = resolve(rootReal, candidate);
  const rel = relative(rootReal, resolved);
  if (rel.startsWith("..") || isAbsolute(rel)) return undefined;
  // If the target itself exists, its realpath must also stay within root.
  if (existsSync(resolved)) {
    const targetReal = realpathSync(resolved);
    const relReal = relative(rootReal, targetReal);
    if (relReal.startsWith("..") || isAbsolute(relReal)) return undefined;
    return targetReal;
  }
  // For non-existent targets, also check the nearest existing ancestor, so a
  // symlinked directory cannot be used to smuggle a path outside the root.
  let ancestor = resolved;
  const tail: string[] = [];
  while (!existsSync(ancestor)) {
    const parent = resolve(ancestor, "..");
    if (parent === ancestor) break;
    tail.unshift(ancestor.slice(parent.length + 1));
    ancestor = parent;
  }
  const ancestorReal = realpathSync(ancestor);
  const rebuilt = join(ancestorReal, ...tail);
  const relRebuilt = relative(rootReal, rebuilt);
  if (relRebuilt.startsWith("..") || isAbsolute(relRebuilt) || relRebuilt.split(sep).includes("..")) {
    return undefined;
  }
  return rebuilt;
}

export function verifyManifest(root: string, manifest: ProtectedPathManifest): ManifestVerification {
  const violations: ManifestViolation[] = [];
  for (const entry of manifest.entries) {
    const resolved = resolveWithinRoot(root, entry.path);
    if (!resolved) {
      violations.push({ path: entry.path, reason: "escapes-root" });
      continue;
    }
    if (!existsSync(resolved)) {
      violations.push({ path: entry.path, reason: "missing" });
      continue;
    }
    let stat;
    try {
      stat = statSync(resolved);
    } catch (error) {
      violations.push({ path: entry.path, reason: "unreadable", detail: String(error) });
      continue;
    }
    if (!stat.isFile()) {
      violations.push({ path: entry.path, reason: "not-a-file" });
      continue;
    }
    let digest: string;
    try {
      digest = hashFile(resolved);
    } catch (error) {
      violations.push({ path: entry.path, reason: "unreadable", detail: String(error) });
      continue;
    }
    if (digest !== entry.sha256) {
      violations.push({ path: entry.path, reason: "hash-mismatch", detail: `expected ${entry.sha256}, got ${digest}` });
    }
  }
  return { ok: violations.length === 0, checked: manifest.entries.length, violations };
}
