/**
 * Replay runner: jalankan task dari initial state, verifikasi hasilnya.
 *
 * Replay BUKAN optimasi/evaluasi kandidat; ini mekanisme validasi bahwa sebuah
 * task dapat dijalankan ulang dari fixture awal dan dinilai deterministik oleh
 * verifier. Hasilnya berupa evidence report di var/evidence/, bukan klaim
 * promosi.
 */
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import { runVerifier, flattenChecks, snapshotWorkspace, type CheckResult } from "../verify/verifiers.js";
import { loadTaskSpec, type TaskSpec } from "./task.js";
import { prepareWorkspace } from "./workspace.js";
import { mkdirSync as _mkdirSync, writeFileSync as _writeFileSync } from "node:fs";

function writeArtifact(root: string, relPath: string, content: Buffer): void {
  const dest = join(root, relPath);
  if (!resolve(dest).startsWith(resolve(root) + sep)) throw new Error(`artifact path escapes workspace: ${relPath}`);
  _mkdirSync(join(dest, ".."), { recursive: true });
  _writeFileSync(dest, content);
}

/** Overwrite satu file di workspace dengan isi dari task root (untuk multi-artifact oracle/control). */
function overwriteFromTaskRoot(taskRoot: string, wsRoot: string, ref: string, relPath: string): void {
  writeArtifact(wsRoot, relPath, readFileSync(join(taskRoot, ref)));
}

export type ReplayMode = "agent" | "oracle" | "negative-control";

export interface ReplayOptions {
  taskPath: string;
  mode: ReplayMode;
  /** Model untuk mode agent; wajib untuk mode agent. */
  model?: string;
  /** Path ke extension yang di-load untuk sesi agent. */
  extensionPath?: string;
  /** Direktori output evidence; default <cwd>/var/evidence. */
  evidenceDir?: string;
  /** Pertahankan workspace (debug); default false. */
  keepWorkspace?: boolean;
  /** Batas output agent yang disimpan di report (byte). */
  maxOutputBytes?: number;
  /** negative-control: id kontrol yang dijalankan (default: pemanggil iterasi). */
  controlId?: string;
  /**
   * Teks yang ditambahkan ke system prompt anak (`pi --append-system-prompt`).
   * Dipakai evaluator untuk menerapkan "delta" kandidat; BUKAN pengganti base prompt.
   */
  appendSystemPrompt?: string;
  /** Label arm untuk pengelompokan baseline/candidate di laporan gabungan. */
  label?: string;
}

export interface EvidenceReport {
  schemaVersion: "1";
  kind: "replay-verification";
  mode: ReplayMode;
  /** Label bebas untuk pengelompokan arms (mis. "baseline", "candidate-a"). Tidak mengubah semantics. */
  label?: string;
  taskId: string;
  taskVersion: string;
  taskRoot: string;
  startedAt: string;
  endedAt: string;
  model?: string;
  workspaceKept: boolean;
  agent?: {
    exitCode: number | null;
    durationMs: number;
    stdoutTail: string;
    stderrTail: string;
    timedOut: boolean;
  };
  /** Path absolut file evidence yang ditulis run ini. Tidak ikut di dalam JSON; hanya untuk chaining tooling. */
  evidencePath?: string;
  /** Ringkasan dari trace run agent (hasil baca pasca-exit; best-effort). */
  agentTrace?: {
    runId: string;
    tokens: number;
    costUsd: number;
    latencyMs: number;
    toolCalls: number;
    toolErrors: number;
  };
  checks: CheckResult[];
  decision: "pass" | "fail" | "unverified";
  notes: string[];
}

// dist/src/replay/run.js -> repo root = tiga tingkat di atas direktori file ini
const REPO_ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)), "../../..");

function tail(buf: string, maxBytes: number): string {
  const b = Buffer.from(buf, "utf8");
  return b.length <= maxBytes ? buf : b.subarray(b.length - maxBytes).toString("utf8");
}

interface AgentOutcome {
  exitCode: number | null;
  durationMs: number;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  traceRoot?: string;
}

function runAgent(task: TaskSpec, workspaceDir: string, opts: ReplayOptions): Promise<AgentOutcome> {
  const traceRoot = join(REPO_ROOT, "var", "traces", `replay-${randomUUID()}`);
  return new Promise((resolvePromise, reject) => {
    const envTimeout = Number(process.env.MC_EVOLNES_AGENT_TIMEOUT_MS);
    const timeoutMs = Number.isFinite(envTimeout) && envTimeout > 0 ? envTimeout : (task.budget?.maxWallTimeSeconds ?? 120) * 1000;
    const args = [
      "-p", task.prompt,
      "--model", opts.model ?? "nvidia/thinkingmachines/inkling-2-small",
      "--approve",
    ];
    if (opts.extensionPath) args.push("-e", opts.extensionPath);
    if (opts.appendSystemPrompt) args.push("--append-system-prompt", opts.appendSystemPrompt);
    const child = spawn("pi", args, {
      cwd: workspaceDir,
      env: { ...process.env, MC_EVOLNES_TRACE_DIR: traceRoot },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
    }, timeoutMs);
    child.stdout.on("data", (chunk: Buffer) => { stdout += chunk.toString("utf8"); });
    child.stderr.on("data", (chunk: Buffer) => { stderr += chunk.toString("utf8"); });
    child.on("error", (err) => { clearTimeout(timer); reject(err); });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolvePromise({ exitCode: code, durationMs: 0, stdout, stderr, timedOut, traceRoot });
    });
  });
}

function evidenceDirFor(opts: ReplayOptions): string {
  return opts.evidenceDir ?? join(process.cwd(), "var", "evidence");
}

export async function runReplayTask(opts: ReplayOptions): Promise<EvidenceReport> {
  const startedAt = new Date().toISOString();
  const task = loadTaskSpec(opts.taskPath);
  const notes: string[] = [];
  const maxOutput = opts.maxOutputBytes ?? 8192;

  const taskRaw = task as unknown as {
    expectedOutcome?: { artifact?: string; artifacts?: string[] };
    oracleRef?: { artifactRef?: string; artifactRefs?: Record<string, string> };
    negativeControls?: Array<{ id: string; artifactRef?: string; artifactRefs?: Record<string, string>; expectedStatus: string }>;
  };
  const artifactRel = taskRaw.expectedOutcome?.artifact;
  const artifactRels = taskRaw.expectedOutcome?.artifacts;
  if (opts.mode !== "agent" && !artifactRel && !(artifactRels && artifactRels.length > 0)) {
    throw new Error("task.json missing expectedOutcome.artifact (atau .artifacts)");
  }

  // Fase 1: workspace hanya berisi fixture. Snapshot = "sebelum".
  const ws = prepareWorkspace(task);
  const beforeManifest = snapshotWorkspace(ws.root);

  if (opts.mode === "oracle") {
    const refs = taskRaw.oracleRef?.artifactRefs;
    if (refs) {
      for (const [relPath, ref] of Object.entries(refs)) {
        overwriteFromTaskRoot(task.taskRoot, ws.root, ref, relPath);
      }
    } else {
      const ref = taskRaw.oracleRef?.artifactRef;
      if (!ref || !artifactRel) throw new Error("task.json missing oracleRef.artifactRef");
      writeArtifact(ws.root, artifactRel, readFileSync(join(task.taskRoot, ref)));
    }
  } else if (opts.mode === "negative-control") {
    const controlId = opts.controlId;
    const control = taskRaw.negativeControls?.find((c) => !controlId || c.id === controlId);
    if (!control) {
      ws.cleanup();
      throw new Error(`negative control not found${controlId ? `: ${controlId}` : ""}`);
    }
    notes.push(`negative control: ${control.id}`);
    if (control.artifactRefs) {
      for (const [relPath, ref] of Object.entries(control.artifactRefs)) {
        overwriteFromTaskRoot(task.taskRoot, ws.root, ref, relPath);
      }
    } else {
      if (!control.artifactRef || !artifactRel) throw new Error("negative control missing artifactRef");
      writeArtifact(ws.root, artifactRel, readFileSync(join(task.taskRoot, control.artifactRef)));
    }
  }

  let agent: AgentOutcome | undefined;
  const agentStart = Date.now();
  if (opts.mode === "agent") {
    try {
      agent = await runAgent(task, ws.root, opts);
      agent.durationMs = Date.now() - agentStart;
    } catch (err) {
      agent = { exitCode: null, durationMs: Date.now() - agentStart, stdout: "", stderr: String(err), timedOut: false };
      notes.push(`agent failed to spawn: ${(err as Error).message}`);
    }
  }

  const ctx = {
    workspaceDir: ws.root,
    taskRoot: task.taskRoot,
    beforeManifest,
  };
  const verifierSpec = task.verifier as unknown as Parameters<typeof runVerifier>[0];
  const agentTrace = agent?.traceRoot ? readTraceSummary(agent.traceRoot) : undefined;
  const verdict = runVerifier(verifierSpec, ctx);
  const checks = flattenChecks(verifierSpec, ctx);
  let decision: EvidenceReport["decision"] = verdict.status;
  if (agent && (agent.timedOut || agent.exitCode === null)) {
    // Kegagalan infrastruktur (spawn error/timeout): artifact tidak dapat dinilai;
    // outcome harus unverified, bukan pass/fail buatan.
    decision = "unverified";
    notes.push("agent infrastructure failure (spawn error or timeout); correctness not assessed");
  }

  const report: EvidenceReport = {
    schemaVersion: "1",
    kind: "replay-verification",
    mode: opts.mode,
    ...(opts.label ? { label: opts.label } : {}),
    taskId: task.id,
    taskVersion: task.version,
    taskRoot: task.taskRoot,
    startedAt,
    endedAt: new Date().toISOString(),
    model: opts.mode === "agent" ? opts.model : undefined,
    workspaceKept: Boolean(opts.keepWorkspace),
    agent: agent
      ? {
          exitCode: agent.exitCode,
          durationMs: agent.durationMs,
          stdoutTail: tail(agent.stdout, maxOutput),
          stderrTail: tail(agent.stderr, maxOutput),
          timedOut: agent.timedOut,
        }
      : undefined,
    ...(agentTrace ? { agentTrace } : {}),
    checks,
    decision,
    notes,
  };

  const outDir = evidenceDirFor(opts);
  mkdirSync(outDir, { recursive: true });
  const stamp = startedAt.replace(/[:.]/g, "-");
  const outFile = join(outDir, `${task.id}-${opts.mode}-${stamp}.json`);
  writeFileSync(outFile, JSON.stringify(report, null, 2));

  if (!opts.keepWorkspace) ws.cleanup();
  return { ...report, evidencePath: outFile };
}


/** Baca outcome.json dari trace run child; best-effort (undefined bila gagal). */
function readTraceSummary(traceRoot: string): EvidenceReport["agentTrace"] {
  try {
    const runIds = readdirSync(traceRoot);
    if (runIds.length !== 1) return undefined;
    const runDir = join(traceRoot, runIds[0]!);
    const outcome = JSON.parse(readFileSync(join(runDir, "outcome.json"), "utf8")) as {
      runId?: string;
      tokens?: number;
      cost?: number;
      latencyMs?: number;
      toolCalls?: number;
      toolErrors?: number;
    };
    return {
      runId: outcome.runId ?? runIds[0]!,
      tokens: outcome.tokens ?? 0,
      costUsd: outcome.cost ?? 0,
      latencyMs: outcome.latencyMs ?? 0,
      toolCalls: outcome.toolCalls ?? 0,
      toolErrors: outcome.toolErrors ?? 0,
    };
  } catch {
    return undefined;
  }
}
