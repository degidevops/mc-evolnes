import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, realpathSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { guardToolCall, DEFAULT_PROTECTED_SEGMENTS } from "../src/protected/tool-call-guard.js";

const root = realpathSync(mkdtempSync(join(tmpdir(), "mc-evolnes-guard-")));
const policy = { workspaceRoot: root, protectedSegments: DEFAULT_PROTECTED_SEGMENTS };

test("allows a normal write inside the workspace", () => {
  const decision = guardToolCall({ toolName: "write", args: { path: join(root, "src/ok.ts") } }, policy);
  assert.equal(decision.action, "allow");
});

test("blocks path traversal outside the workspace", () => {
  const decision = guardToolCall({ toolName: "write", args: { path: join(root, "../escape.txt") } }, policy);
  assert.equal(decision.action, "block");
});

test("blocks absolute path outside the workspace", () => {
  const decision = guardToolCall({ toolName: "edit", args: { path: "/etc/passwd" } }, policy);
  assert.equal(decision.action, "block");
});

test("blocks writes into .git", () => {
  mkdirSync(join(root, ".git"), { recursive: true });
  const decision = guardToolCall({ toolName: "write", args: { path: join(root, ".git/config") } }, policy);
  assert.equal(decision.action, "block");
});

test("blocks writes into .env", () => {
  const decision = guardToolCall({ toolName: "write", args: { path: join(root, ".env") } }, policy);
  assert.equal(decision.action, "block");
});

test("blocks writes into node_modules", () => {
  mkdirSync(join(root, "node_modules"), { recursive: true });
  const decision = guardToolCall({ toolName: "write", args: { path: join(root, "node_modules/pkg/index.js") } }, policy);
  assert.equal(decision.action, "block");
});

test("blocks symlink escape from the workspace", () => {
  const outside = mkdtempSync(join(tmpdir(), "mc-evolnes-outside-"));
  writeFileSync(join(outside, "secret.txt"), "secret");
  const linkDir = join(root, "linkdir");
  try {
    mkdirSync(linkDir);
  } catch {
    /* exists */
  }
  // create symlink inside workspace pointing outside
  try {
    symlinkSync(outside, join(root, "escape-link"), "dir");
  } catch {
    // platform without symlink permissions: skip silently but keep rest green
    return;
  }
  const decision = guardToolCall({ toolName: "write", args: { path: join(root, "escape-link", "pwned.txt") } }, policy);
  assert.equal(decision.action, "block");
});

test("blocks catastrophic bash commands", () => {
  for (const command of ["rm -rf /", "rm -rf / --no-preserve-root", "mkfs.ext4 /dev/sda1", "dd if=/dev/zero of=/dev/sda", ":(){ :|:& };:", "shutdown -h now"]) {
    const decision = guardToolCall({ toolName: "bash", args: { command } }, policy);
    assert.equal(decision.action, "block", command);
  }
});

test("allows ordinary bash commands", () => {
  for (const command of ["ls -la", "git status", "npm test", "rm -rf dist"]) {
    const decision = guardToolCall({ toolName: "bash", args: { command } }, policy);
    assert.equal(decision.action, "allow", command);
  }
});

test("non-write tools pass through", () => {
  const decision = guardToolCall({ toolName: "read", args: { path: "/etc/passwd" } }, policy);
  assert.equal(decision.action, "allow");
});

test("write without a path is blocked", () => {
  const decision = guardToolCall({ toolName: "write", args: {} }, policy);
  assert.equal(decision.action, "block");
});
