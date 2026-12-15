/**
 * mc-evolnes — Fase 1 (trace) extension.
 *
 * Exit criterion (PLAN.md Fase 1): trace per run tersimpan secara
 * append-only di <XDG_DATA_HOME|~/.local/share>/mc-evolnes/traces/<project>-<hash>/<runId>/
 * (override via MC_EVOLNES_TRACE_DIR). Tidak menulis apa pun ke cwd project.
 * Verifikasi belum ada: outcome ditandai "unverified" dan tidak ada
 * auto-promotion; continuation guard tersedia tetapi belum dipakai.
 *
 * Yang tetap seperti Fase 0: extension mendaftarkan NOL tool dan NOL command,
 * tidak mengubah prompt; satu-satunya side effect selain trace adalah tool-call
 * guard (observe-and-block) untuk write/edit di luar workspace atau ke segmen
 * terproteksi. Ini defense in depth, bukan sandbox.
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { homedir } from "node:os";
import { guardToolCall, DEFAULT_PROTECTED_SEGMENTS } from "../../src/protected/tool-call-guard.js";
import { TraceRecorder, UNRESOLVED_HASHES } from "../../src/trace/recorder.js";

/** Trace default: global dir per project (bukan <cwd>/var/traces yang menabur ke setiap repo). */
function defaultTraceRoot(cwd: string): string {
  const dataHome = process.env["XDG_DATA_HOME"] ?? join(homedir(), ".local", "share");
  const resolved = resolve(cwd);
  const hash = createHash("sha256").update(resolved).digest("hex").slice(0, 16);
  const slug = basename(resolved).replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 40) || "root";
  return join(dataHome, "mc-evolnes", "traces", `${slug}-${hash}`);
}

function executionPolicyHash(cwd: string): string {
  try {
    const raw = readFileSync(join(cwd, "control", "config", "protected-defaults.json"));
    return `sha256:${createHash("sha256").update(raw).digest("hex")}`;
  } catch {
    return `sha256:${createHash("sha256").update("mc-evolnes:execution-policy:unavailable").digest("hex")}`;
  }
}

function extractUserText(content: unknown): string | undefined {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    const parts = content
      .map((p) => (p && typeof p === "object" && "text" in p ? String((p as { text?: unknown }).text ?? "") : ""))
      .filter((s) => s.length > 0);
    return parts.length > 0 ? parts.join("\n") : undefined;
  }
  return undefined;
}

export default function mcEvolnes(pi: ExtensionAPI) {
  let recorder: TraceRecorder | undefined;

  pi.on("session_start", async (_event, ctx) => {
    const root = process.env["MC_EVOLNES_TRACE_DIR"] ?? defaultTraceRoot(ctx.cwd);
    recorder = new TraceRecorder({ rootDir: root });
    const model = ctx.model
      ? { provider: ctx.model.provider, model: ctx.model.id }
      : { provider: "unknown", model: "unknown" };
    recorder.beginRun({
      sessionId: ctx.sessionManager.getSessionId(),
      projectId: basename(resolve(ctx.cwd)),
      domain: "general",
      model,
      sessionFile: ctx.sessionManager.getSessionFile(),
      genomeHash: UNRESOLVED_HASHES.genome,
      memorySnapshotHash: UNRESOLVED_HASHES.memorySnapshot,
      executionPolicyHash: executionPolicyHash(resolve(ctx.cwd)),
      budgets: {},
    });
    // Tidak ada indikator UI secara default: perekaman trace harus berjalan
    // di latar belakang tanpa mengganggu. Tampilkan HANYA bila diminta eksplisit
    // via MC_EVOLNES_DEBUG_STATUS=1.
    if (process.env["MC_EVOLNES_DEBUG_STATUS"] === "1") {
      ctx.ui.setStatus("mc-evolnes", `fase-1 trace ${recorder.runId?.slice(0, 16) ?? "?"}`);
    }
  });

  pi.on("session_shutdown", async () => {
    // agent_settled seharusnya sudah finalize; finalize() idempoten.
    // Sesi berakhir tanpa settle (quit/reload/new/resume/fork) BUKAN crash —
    // tandai "closed" agar metrik tidak terkontaminasi sesi yang berakhir normal.
    recorder?.finalize("closed");
  });

  pi.on("tool_call", async (event) => {
    const args = (event as { input?: Record<string, unknown> }).input ?? {};
    const decision = guardToolCall(
      { toolName: event.toolName, args },
      { workspaceRoot: resolve(process.cwd()), protectedSegments: DEFAULT_PROTECTED_SEGMENTS },
    );
    if (decision.action === "block") {
      recorder?.recordToolBlocked(event.toolName, event.toolCallId, decision.reason);
      return { block: true, reason: decision.reason };
    }
    recorder?.recordToolCall(event.toolName, event.toolCallId, args);
    return undefined;
  });

  pi.on("tool_execution_end", async (event) => {
    const e = event as { toolCallId: string; toolName: string; isError: boolean; durationMs?: number; result?: unknown };
    recorder?.recordToolExecutionEnd(e.toolName, e.toolCallId, Boolean(e.isError), e.durationMs, e.result);
  });

  pi.on("message_end", async (event) => {
    const message = (event as { message?: Record<string, unknown> }).message;
    if (!message || typeof message !== "object") return;
    const role = message["role"];
    if (role === "user") {
      const text = extractUserText(message["content"]);
      if (text) recorder?.recordPrompt(text);
      return;
    }
    if (role === "assistant") {
      const usage = message["usage"] as
        | { totalTokens?: number; input?: number; output?: number; cacheRead?: number; cacheWrite?: number; cost?: { total?: number } }
        | undefined;
      recorder?.recordModelOutput(
        usage
          ? {
              input: Number(usage.input ?? 0),
              output: Number(usage.output ?? 0),
              cacheRead: Number(usage.cacheRead ?? 0),
              cacheWrite: Number(usage.cacheWrite ?? 0),
              totalTokens: Number(usage.totalTokens ?? 0),
              costTotal: Number(usage.cost?.total ?? 0),
            }
          : undefined,
        typeof message["stopReason"] === "string" ? message["stopReason"] : undefined,
        typeof message["errorMessage"] === "string" ? message["errorMessage"] : undefined,
      );
    }
  });

  pi.on("agent_settled", async (event) => {
    const aborted = Boolean((event as { aborted?: boolean }).aborted);
    recorder?.finalize(aborted ? "aborted" : "settled");
  });
}
