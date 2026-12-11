/** Setup/teardown workspace sementara untuk replay task. */
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import type { TaskSpec } from "./task.js";

export interface PreparedWorkspace {
  root: string;
  cleanup: () => void;
}

export function prepareWorkspace(task: TaskSpec): PreparedWorkspace {
  if (task.setup.strategy !== "copy-fixture-to-temporary-workspace") {
    throw new Error(`unsupported setup strategy: ${task.setup.strategy}`);
  }
  const root = mkdtempSync(join(tmpdir(), `mc-evolnes-task-${task.id}-`));
  try {
    if (task.setup.fixtureRoot) {
      const src = resolve(task.taskRoot, task.setup.fixtureRoot);
      const dest = join(root, task.setup.workspaceInput ?? "");
      if (!existsSync(src)) throw new Error(`fixture root not found: ${src}`);
      mkdirSync(dest, { recursive: true });
      cpSync(src, dest, { recursive: true });
    }
    for (const dir of task.setup.createDirectories ?? []) {
      const target = resolve(root, dir);
      assertInside(root, target);
      mkdirSync(target, { recursive: true });
    }
    return {
      root,
      cleanup: () => {
        rmSync(root, { recursive: true, force: true });
      },
    };
  } catch (err) {
    rmSync(root, { recursive: true, force: true });
    throw err;
  }
}

/** Path hasil resolve harus tetap berada di dalam root (tolak ../ keluar). */
export function assertInside(root: string, target: string): void {
  const rootResolved = resolve(root);
  const targetResolved = resolve(target);
  if (targetResolved !== rootResolved && !targetResolved.startsWith(rootResolved + sep)) {
    throw new Error(`path escapes workspace: ${target}`);
  }
}

