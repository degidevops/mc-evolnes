/**
 * mc-evolnes — Fase 0 no-op extension.
 *
 * Exit criterion (PLAN.md Fase 0): extension starts/reloads/shuts down
 * without changing the prompt or the tool set. Accordingly this extension
 * registers NO tools and NO commands, and never mutates the prompt.
 *
 * It does wire the Fase 0 guard in observe-and-block mode for file writes:
 * write/edit outside the workspace root or into protected segments are
 * blocked with a reason. This is defense in depth, not a sandbox.
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { resolve } from "node:path";
import { guardToolCall, DEFAULT_PROTECTED_SEGMENTS } from "../../src/protected/tool-call-guard.js";

export default function mcEvolnes(pi: ExtensionAPI) {
  pi.on("session_start", async (_event, ctx) => {
    ctx.ui.setStatus("mc-evolnes", "fase-0 scaffold (no-op)");
  });

  pi.on("session_shutdown", async () => {
    // Nothing to release yet; required so later phases can register cleanup.
  });

  pi.on("tool_call", async (event) => {
    const args = (event as { input?: Record<string, unknown> }).input ?? {};
    const decision = guardToolCall(
      { toolName: event.toolName, args },
      { workspaceRoot: resolve(process.cwd()), protectedSegments: DEFAULT_PROTECTED_SEGMENTS },
    );
    if (decision.action === "block") {
      return { block: true, reason: decision.reason };
    }
    return undefined;
  });
}
