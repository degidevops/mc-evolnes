/**
 * Minimal tool-call guard for Fase 0.
 *
 * Deliberately conservative and honest about its limits: it is a path and
 * command policy check, NOT a sandbox and NOT a substitute for the process
 * boundary. Rules:
 *
 *  - File-writing tools (write/edit) may only touch paths inside the given
 *    workspace root; absolute paths outside it, `..` traversal, and symlink
 *    escapes are blocked.
 *  - Path segments matching the protected denylist (e.g. `.git/`, `.env`,
 *    `node_modules/`) are blocked for write tools.
 *  - `bash` commands matching a small set of catastrophic patterns are
 *    blocked. This is defense in depth, not a command allowlist.
 *  - Everything else is allowed. Unknown tools are allowed here; the execution
 *    boundary, not this function, is the real isolation.
 */

import { existsSync, realpathSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";

export type GuardDecision =
  | { action: "allow" }
  | { action: "block"; reason: string };

export interface GuardPolicy {
  /** Absolute path of the workspace the agent may write in. */
  workspaceRoot: string;
  /** Path segments that must never be written by tools, e.g. [".git", ".env", "node_modules"]. */
  protectedSegments: string[];
}

export const DEFAULT_PROTECTED_SEGMENTS = [".git", ".env", "node_modules"];

const WRITE_TOOLS = new Set(["write", "edit"]);

// Catastrophic command patterns. Kept small and explicit; not an allowlist.
const BASH_BLOCKLIST: Array<{ re: RegExp; reason: string }> = [
  { re: /rm\s+(-[a-zA-Z]*[rf][a-zA-Z]*\s+)*\/(\s|$)/, reason: "recursive delete from filesystem root" },
  { re: /\bmkfs(\.\w+)?\b/, reason: "filesystem format command" },
  { re: /\bdd\b[^|]*\bof=\/dev\//, reason: "raw write to a device" },
  { re: /:\(\)\s*\{\s*:\|:&\s*\}\s*;:/, reason: "fork bomb" },
  { re: />\s*\/dev\/(sd|nvme|hd|mmcblk)/, reason: "raw write to a block device" },
  { re: /\b(shutdown|reboot|poweroff|halt)\b/, reason: "power state change" },
];

function pathInsideRoot(root: string, candidate: string): string | undefined {
  const resolved = resolve(root, candidate);
  const rel = relative(root, resolved);
  if (rel.startsWith("..") || isAbsolute(rel)) return undefined;
  // If some ancestor of the target exists, its realpath must stay in root.
  let existing = resolved;
  const tail: string[] = [];
  while (!existsSync(existing)) {
    const parent = resolve(existing, "..");
    if (parent === existing) break;
    tail.unshift(existing.slice(parent.length + 1));
    existing = parent;
  }
  const real = realpathSync(existing);
  const rootReal = realpathSync(root);
  const relReal = relative(rootReal, real);
  if (relReal.startsWith("..") || isAbsolute(relReal)) return undefined;
  return tail.length === 0 ? real : `${real}${sep}${tail.join(sep)}`;
}

function containsProtectedSegment(relPath: string, segments: string[]): boolean {
  const parts = relPath.split(sep).filter(Boolean);
  return parts.some((part) => segments.includes(part));
}

export function guardToolCall(input: {
  toolName: string;
  args: Record<string, unknown>;
}, policy: GuardPolicy): GuardDecision {
  const { toolName, args } = input;

  if (WRITE_TOOLS.has(toolName)) {
    const rawPath = args["path"];
    if (typeof rawPath !== "string" || rawPath.length === 0) {
      return { action: "block", reason: `${toolName}: missing or invalid "path" argument` };
    }
    const root = resolve(policy.workspaceRoot);
    const resolved = pathInsideRoot(root, rawPath);
    if (!resolved) {
      return { action: "block", reason: `${toolName}: path escapes the workspace root: ${rawPath}` };
    }
    const rel = relative(realpathSync(root), resolved);
    if (containsProtectedSegment(rel, policy.protectedSegments)) {
      return { action: "block", reason: `${toolName}: protected path segment in: ${rel}` };
    }
    return { action: "allow" };
  }

  if (toolName === "bash") {
    const command = typeof args["command"] === "string" ? args["command"] : "";
    for (const { re, reason } of BASH_BLOCKLIST) {
      if (re.test(command)) {
        return { action: "block", reason: `bash: ${reason}` };
      }
    }
    return { action: "allow" };
  }

  return { action: "allow" };
}
