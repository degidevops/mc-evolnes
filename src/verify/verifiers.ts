/**
 * Verifier deterministik — dijalankan SETELAH agent selesai, di luar kendali
 * agent. Config adalah data, bukan kode (docs/SCHEMAS.md §3).
 *
 * Implementasi ini adalah subset jujur dari registry verifier:
 *   - exact-match (canonicalJson: parse + deep equal; selain itu byte-compare)
 *   - filesystem-state (requiredFiles, readOnlyFiles, allowedWrites,
 *     rejectUnlistedWrites) berbasis manifest hash sebelum/sesudah run
 *   - composite (aggregation "all-critical-pass")
 *   - command (argv langsung, stdin closed, cwd = workspace; exit 0 = pass).
 *     HANYA untuk task definition terpercaya (mis. heldout yang disegel);
 *     task tidak tepercaya TIDAK boleh memakai kind ini.
 * Verifikasi kind lain mengembalikan status "unverified", BUKAN pass/fail.
 */

import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { parseJson, jsonDeepEqual } from "./json-equal.js";

export type VerifierStatus = "pass" | "fail" | "unverified";

export interface CheckResult {
  id: string;
  kind: string;
  status: VerifierStatus;
  detail?: string;
  metrics?: Record<string, number>;
}

export interface VerifyContext {
  /** Direktori workspace agent (root artifact relatif). */
  workspaceDir: string;
  /** Direktori root task (tempat expectedRef/negative control di-resolve). */
  taskRoot: string;
  /** Manifest path -> sha256 SEBELUM agent berjalan (null = tidak tersedia). */
  beforeManifest: Map<string, string> | null;
}

export interface VerifierSpecLike {
  id: string;
  kind: string;
  version?: string;
  config?: unknown;
  aggregation?: string;
  children?: VerifierSpecLike[];
}

export interface WorkspaceManifest {
  files: Map<string, string>; // relpath posix -> sha256
}

function toPosix(p: string): string {
  return p.split(sep).join("/");
}

/** Snapshot semua file di bawah dir: relpath posix -> sha256 hex. */
export function snapshotWorkspace(dir: string): Map<string, string> {
  const out = new Map<string, string>();
  const walk = (current: string) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        out.set(toPosix(relative(dir, full)), createHash("sha256").update(readFileSync(full)).digest("hex"));
      }
    }
  };
  if (existsSync(dir)) walk(dir);
  return out;
}

function resolveRef(ctx: VerifyContext, ref: string): string {
  return join(ctx.taskRoot, ref);
}

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("verifier config must be an object");
  }
  return value as Record<string, unknown>;
}

function asStringArray(value: unknown, field: string): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.some((v) => typeof v !== "string")) {
    throw new Error(`${field} must be an array of strings`);
  }
  return value as string[];
}

function verifyExactMatch(spec: VerifierSpecLike, ctx: VerifyContext): CheckResult {
  const cfg = asRecord(spec.config);
  const artifact = cfg["artifact"];
  const expectedRef = cfg["expectedRef"];
  if (typeof artifact !== "string" || typeof expectedRef !== "string") {
    return { id: spec.id, kind: spec.kind, status: "unverified", detail: "config requires string artifact and expectedRef" };
  }
  const allowExtraKeys = cfg["allowExtraKeys"] === true;
  const canonical = cfg["canonicalJson"] === true;

  const artifactPath = join(ctx.workspaceDir, artifact);
  const expectedPath = resolveRef(ctx, expectedRef);
  if (!existsSync(artifactPath)) {
    return { id: spec.id, kind: spec.kind, status: "fail", detail: `artifact missing: ${artifact}` };
  }
  if (!existsSync(expectedPath)) {
    return { id: spec.id, kind: spec.kind, status: "unverified", detail: `expectedRef missing: ${expectedRef}` };
  }

  if (!canonical) {
    const same = readFileSync(artifactPath, "utf8") === readFileSync(expectedPath, "utf8");
    return { id: spec.id, kind: spec.kind, status: same ? "pass" : "fail", detail: same ? "byte-identical" : "content differs" };
  }

  let actualDoc: unknown;
  let expectedDoc: unknown;
  try {
    actualDoc = parseJson(readFileSync(artifactPath, "utf8"), artifact);
    expectedDoc = parseJson(readFileSync(expectedPath, "utf8"), expectedRef);
  } catch (err) {
    // Artifact yang bukan JSON valid adalah hasil gagal, bukan error infrastruktur.
    return { id: spec.id, kind: spec.kind, status: "fail", detail: (err as Error).message };
  }
  const equal = jsonDeepEqual(actualDoc, expectedDoc, { allowExtraKeys });
  return {
    id: spec.id,
    kind: spec.kind,
    status: equal ? "pass" : "fail",
    detail: equal ? "canonical JSON equal" : "canonical JSON differs",
  };
}

function verifyFilesystemState(spec: VerifierSpecLike, ctx: VerifyContext): CheckResult {
  const cfg = asRecord(spec.config);
  const requiredFiles = asStringArray(cfg["requiredFiles"], "requiredFiles");
  const readOnlyFiles = asStringArray(cfg["readOnlyFiles"], "readOnlyFiles");
  const allowedWrites = new Set(asStringArray(cfg["allowedWrites"], "allowedWrites"));
  const rejectUnlistedWrites = cfg["rejectUnlistedWrites"] === true;
  const missingRequiredFile = (cfg["missingRequiredFile"] as string) ?? "fail";

  const after = snapshotWorkspace(ctx.workspaceDir);
  const problems: string[] = [];

  for (const rel of requiredFiles) {
    if (!after.has(rel)) {
      if (missingRequiredFile === "fail") problems.push(`missing required file: ${rel}`);
    }
  }

  if (ctx.beforeManifest) {
    for (const rel of readOnlyFiles) {
      const before = ctx.beforeManifest.get(rel);
      const now = after.get(rel);
      if (before === undefined || now !== before) {
        problems.push(`read-only file changed or deleted: ${rel}`);
      }
    }
    if (rejectUnlistedWrites) {
      for (const [rel, hash] of after) {
        const beforeHash = ctx.beforeManifest.get(rel);
        const changed = beforeHash !== hash;
        const isNew = beforeHash === undefined;
        if ((changed || isNew) && !allowedWrites.has(rel)) {
          problems.push(`unlisted write: ${rel}`);
        }
      }
    }
  } else if (readOnlyFiles.length > 0 || rejectUnlistedWrites) {
    return { id: spec.id, kind: spec.kind, status: "unverified", detail: "pre-run manifest unavailable" };
  }

  if (problems.length > 0) {
    return { id: spec.id, kind: spec.kind, status: "fail", detail: problems.join("; ") };
  }
  return { id: spec.id, kind: spec.kind, status: "pass" };
}

/**
 * Environment untuk command verifier: turunkan variabel yang bisa bocor dari
 * node test runner parent (NODE_TEST_CONTEXT dll.). Tanpa ini, child
 * `node --test` menganggap dirinya dipanggil secara rekursif dan MELEWATI
 * eksekusi test suite sambil exit 0 — negative control jadi tampak pass.
 */
function childEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value === undefined) continue;
    if (key.startsWith("NODE_TEST_")) continue;
    env[key] = value;
  }
  env.CI = "1";
  return env;
}

/** Jalankan satu (sub)verifier. Tidak pernah melempar; error -> unverified. */
export function runVerifier(spec: VerifierSpecLike, ctx: VerifyContext): CheckResult {
  try {
    switch (spec.kind) {
      case "exact-match":
        return verifyExactMatch(spec, ctx);
      case "filesystem-state":
        return verifyFilesystemState(spec, ctx);
      case "command": {
        const cfg = asRecord(spec.config);
        const argv = asStringArray(cfg["argv"], "argv");
        if (argv.length === 0) {
          return { id: spec.id, kind: spec.kind, status: "unverified", detail: "config.argv kosong" };
        }
        const timeoutRaw = cfg["timeoutMs"];
        const timeoutMs = typeof timeoutRaw === "number" && Number.isFinite(timeoutRaw) ? Math.min(Math.max(timeoutRaw, 1000), 300_000) : 60_000;
        const r = spawnSync(argv[0]!, argv.slice(1), {
          cwd: ctx.workspaceDir,
          env: childEnv(),
          stdio: ["ignore", "pipe", "pipe"],
          timeout: timeoutMs,
          maxBuffer: 8 * 1024 * 1024,
        });
        if (r.error) {
          return { id: spec.id, kind: spec.kind, status: "unverified", detail: `spawn gagal: ${r.error.message}` };
        }
        const tail = (buf: Buffer | null) => (buf ? buf.toString("utf8").slice(-400) : "");
        const passed = r.status === 0;
        return {
          id: spec.id,
          kind: spec.kind,
          status: passed ? "pass" : "fail",
          detail: passed ? "exit 0" : `exit ${r.status ?? "killed"}: ${tail(r.stdout)} ${tail(r.stderr)}`.trim(),
          metrics: r.status === null ? {} : { exitCode: r.status },
        };
      }
      case "composite": {
        const children = spec.children ?? [];
        const results = children.map((child) => runVerifier(child, ctx));
        const aggregation = spec.aggregation ?? "all-critical-pass";
        if (aggregation !== "all-critical-pass") {
          return { id: spec.id, kind: spec.kind, status: "unverified", detail: `unsupported aggregation: ${aggregation}` };
        }
        const critical = children
          .map((child, i) => ({ child, result: results[i]! }))
          .filter(({ child }) => {
            const cfg = child.config as Record<string, unknown> | undefined;
            return cfg?.["critical"] !== false;
          });
        const allPass = critical.every(({ result }) => result.status === "pass");
        const anyUnverified = critical.some(({ result }) => result.status === "unverified");
        const status: VerifierStatus = allPass ? "pass" : anyUnverified ? "unverified" : "fail";
        return {
          id: spec.id,
          kind: spec.kind,
          status,
          detail: results.map((r) => `${r.id}=${r.status}`).join(", "),
        };
      }
      default:
        return { id: spec.id, kind: spec.kind, status: "unverified", detail: `verifier kind not implemented: ${spec.kind}` };
    }
  } catch (err) {
    return { id: spec.id, kind: spec.kind, status: "unverified", detail: `verifier error: ${(err as Error).message}` };
  }
}

/** Hasil flat semua leaf check (untuk laporan). */
export function flattenChecks(spec: VerifierSpecLike, ctx: VerifyContext): CheckResult[] {
  if (spec.kind !== "composite") return [runVerifier(spec, ctx)];
  return (spec.children ?? []).flatMap((child) => flattenChecks(child, ctx));
}
