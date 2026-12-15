/**
 * TraceRecorder — jembatan antara hook Pi dan TraceStore.
 *
 * Semua method bersifat fail-safe: kegagalan internal TIDAK pernah dilempar
 * ke Pi; error dikirim ke `onError` (default: errors.log di rootDir) dan
 * ekstensi tetap jalan.
 *
 * Satu Pi session bisa berisi BANYAK agent run (user mengirim prompt berkali-
 * kali). agent_settled menandai akhir satu agent run, bukan akhir session.
 * Karena itu finalize() menutup run saat ini, dan aktivitas pertama sesudah
 * finalize membuka run BARU (run_<ts>_<rand> baru) alih-alih membuang event
 * atau menambahkannya ke run yang sudah final (yang ditolak store).
 * session_shutdown memanggil close(): final "closed" dan tidak membuka run baru lagi.
 */

import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import os from "node:os";
import { TraceStore, type BeginRunInput } from "./store.js";
import { SCHEMA_VERSION, type RunEnvelope, type TaskOutcome } from "./types.js";

export const MAX_VERIFICATION_CONTINUATIONS = 2;

export interface RecorderOptions {
  rootDir: string;
  onError?: (err: unknown) => void;
  now?: () => Date;
}

export interface AssistantUsage {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  totalTokens: number;
  costTotal: number;
}

function sha256(text: string): string {
  return `sha256:${createHash("sha256").update(text).digest("hex")}`;
}

/**
 * Ambil cuplikan teks error dari `result` tool (format pi: `content: [{type:"text", text}]`).
 * Tail yang diambil — baris error biasanya di akhir (mis. "Command exited with code N").
 * Hasilnya masih lewat redaktur store; ini hanya pembatasan ukuran.
 */
const ERROR_EXCERPT_MAX = 1500;

export function extractErrorExcerpt(result: unknown): string | undefined {
  if (result == null) return undefined;
  let text: string | undefined;
  if (typeof result === "string") {
    text = result;
  } else if (typeof result === "object") {
    const content = (result as { content?: unknown }).content;
    if (Array.isArray(content)) {
      const parts = content
        .map((p) =>
          p && typeof p === "object" && "text" in p && typeof (p as { text?: unknown }).text === "string"
            ? (p as { text: string }).text
            : "",
        )
        .filter((s) => s.length > 0);
      if (parts.length > 0) text = parts.join("\n");
    }
    if (!text) {
      try {
        text = JSON.stringify(result);
      } catch {
        return undefined;
      }
    }
  }
  if (!text) return undefined;
  return text.length > ERROR_EXCERPT_MAX ? `…[truncated]${text.slice(-ERROR_EXCERPT_MAX)}` : text;
}

/** Hash stabil untuk "belum ada yang di-resolve" — bukan hash genome sungguhan. */
export const UNRESOLVED_HASHES = {
  genome: sha256("mc-evolnes:genome:unresolved"),
  memorySnapshot: sha256("mc-evolnes:memory-snapshot:unresolved"),
} as const;

function piVersion(): string {
  // pi-coding-agent tidak mengekspor "./package.json" (exports map), jadi
  // resolve entry URL-nya lalu naik ke root package untuk baca versinya.
  try {
    let dir = dirname(fileURLToPath(import.meta.resolve("@earendil-works/pi-coding-agent")));
    for (let depth = 0; depth < 8; depth += 1) {
      const manifest = join(dir, "package.json");
      if (existsSync(manifest)) {
        const pkg = JSON.parse(readFileSync(manifest, "utf8")) as { name?: string; version?: string };
        if (pkg.name === "@earendil-works/pi-coding-agent" && pkg.version) return pkg.version;
      }
      const parent = dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
    return "unknown";
  } catch {
    return "unknown";
  }
}

function environmentHash(): string {
  return sha256(`${os.platform()}|${os.release()}|node-${process.version}|arch-${os.arch()}`);
}

export class TraceRecorder {
  private readonly store: TraceStore;
  private readonly onError: (err: unknown) => void;
  private run?: RunEnvelope;
  private toolCalls = 0;
  private toolErrors = 0;
  private blockedToolCalls = 0;
  private tokens = 0;
  private cost = 0;
  private messages = 0;
  private modelCalls = 0;
  private verificationContinuations = 0;
  private startedMonotonic = 0;
  private finalInput?: BeginRunInput;
  private finalized = false;
  private closedDown = false;

  constructor(options: RecorderOptions) {
    this.store = new TraceStore(options.rootDir);
    this.onError =
      options.onError ??
      ((err) => {
        // Default: diam — jangan bocorkan error internal ke stderr/UI sesi.
        // Tulis ke <rootDir>/errors.log (best-effort) untuk keperluan diagnosis.
        try {
          appendFileSync(
            join(this.store.rootDir, "errors.log"),
            `${new Date().toISOString()} ${(err as Error)?.stack ?? String(err)}\n`,
          );
        } catch {
          /* never throw from the error path */
        }
      });
  }

  get runId(): string | undefined {
    return this.run?.runId;
  }

  private safe(op: () => void): void {
    try {
      op();
    } catch (err) {
      this.onError(err);
    }
  }

  beginRun(input: Omit<BeginRunInput, "piVersion" | "environmentHash"> & { piVersion?: string; environmentHash?: string }): void {
    this.safe(() => {
      if (this.run && !this.finalized) return; // run masih aktif — jangan ganda
      this.beginNewRun({
        ...input,
        piVersion: input.piVersion ?? piVersion(),
        environmentHash: input.environmentHash ?? environmentHash(),
      });
    });
  }

  private resetCounters(): void {
    this.toolCalls = 0;
    this.toolErrors = 0;
    this.blockedToolCalls = 0;
    this.tokens = 0;
    this.cost = 0;
    this.messages = 0;
    this.modelCalls = 0;
    this.verificationContinuations = 0;
  }

  private beginNewRun(input: BeginRunInput): void {
    this.finalInput = input;
    this.resetCounters();
    this.run = this.store.beginRun(input);
    this.startedMonotonic = Date.now();
    this.finalized = false;
  }

  /**
   * Pastikan ada run aktif; buka run baru bila run sebelumnya sudah final
   * (agent_settled) dan sesi belum ditutup. Mengembalikan undefined bila tidak
   * bisa (closed atau belum pernah beginRun / kegagalan store).
   */
  private activate(): RunEnvelope | undefined {
    if (this.run && !this.finalized) return this.run;
    if (this.closedDown || !this.finalInput) return undefined;
    const input = this.finalInput;
    this.run = undefined;
    this.safe(() => this.beginNewRun(input));
    return this.run && !this.finalized ? this.run : undefined;
  }

  recordPrompt(text: string): void {
    this.safe(() => {
      const active = this.activate();
      if (!active) return;
      this.messages += 1;
      this.store.appendEvent(active.runId, "prompt", { text }, { classification: "internal", pii: false });
    });
  }

  recordModelOutput(usage: AssistantUsage | undefined, stopReason?: string, errorMessage?: string): void {
    this.safe(() => {
      const active = this.activate();
      if (!active) return;
      this.modelCalls += 1;
      if (usage) {
        this.tokens += usage.totalTokens;
        this.cost += usage.costTotal;
      }
      this.store.appendEvent(active.runId, "model_output", {
        modelCalls: this.modelCalls,
        usage: usage ?? null,
        stopReason: stopReason ?? null,
        ...(errorMessage ? { errorMessage } : {}),
      });
    });
  }

  recordToolCall(toolName: string, toolCallId: string, input: unknown): void {
    this.safe(() => {
      const active = this.activate();
      if (!active) return;
      this.toolCalls += 1;
      this.store.appendEvent(active.runId, "tool_call", { toolName, toolCallId, input });
    });
  }

  recordToolBlocked(toolName: string, toolCallId: string, reason: string): void {
    this.safe(() => {
      const active = this.activate();
      if (!active) return;
      this.blockedToolCalls += 1;
      this.toolErrors += 1;
      this.store.appendEvent(active.runId, "policy_decision", {
        toolName,
        toolCallId,
        decision: "block",
        reason,
      });
    });
  }

  recordToolExecutionEnd(toolName: string, toolCallId: string, isError: boolean, durationMs?: number, result?: unknown): void {
    this.safe(() => {
      const active = this.activate();
      if (!active) return;
      if (isError) this.toolErrors += 1;
      const excerpt = isError ? extractErrorExcerpt(result) : undefined;
      this.store.appendEvent(active.runId, "tool_execution_end", {
        toolName,
        toolCallId,
        isError,
        ...(durationMs !== undefined ? { durationMs } : {}),
        ...(excerpt ? { errorExcerpt: excerpt } : {}),
      });
    });
  }

  recordError(message: string): void {
    this.safe(() => {
      const active = this.activate();
      if (!active) return;
      this.store.appendEvent(active.runId, "error", { message }, { classification: "internal", pii: false });
    });
  }

  /** Jumlah continuation guard yang tersisa (Fase 1: belum dipakai untuk meminta continuation). */
  remainingVerificationContinuations(): number {
    return Math.max(0, MAX_VERIFICATION_CONTINUATIONS - this.verificationContinuations);
  }

  /** @returns true bila masih boleh meminta verification continuation. */
  requestVerificationContinuation(): boolean {
    if (this.verificationContinuations >= MAX_VERIFICATION_CONTINUATIONS) return false;
    this.verificationContinuations += 1;
    return true;
  }

  /** Tutup run; idempoten. Status outcome Fase 1 selalu "unverified" (belum ada verifier). */
  finalize(termination: "settled" | "aborted" | "timeout" | "crash" | "closed"): void {
    this.safe(() => {
      if (!this.run) return;
      const outcome: TaskOutcome = {
        schemaVersion: SCHEMA_VERSION,
        id: `outcome_${this.run.runId}`,
        runId: this.run.runId,
        taskId: "unknown",
        taskVersion: "0",
        arm: "baseline",
        status: "unverified",
        evidenceIds: [],
        highestEvidenceTier: "unverified",
        answerPresent: this.messages > 0,
        confidentWrong: false,
        tokens: this.tokens,
        cost: this.cost,
        latencyMs: Date.now() - this.startedMonotonic,
        toolCalls: this.toolCalls,
        toolErrors: this.toolErrors,
        protectedViolation: this.blockedToolCalls > 0,
        finalArtifactRefs: [],
      };
      this.store.finalizeRun(this.run.runId, termination, outcome);
      this.finalized = true;
    });
  }

  /** Tutup sesi permanen: finalize sebagai "closed" dan tolak run baru. */
  close(): void {
    this.closedDown = true;
    this.finalize("closed");
  }
}
