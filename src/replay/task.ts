/** Pembaca task spec minimal (draft). Validasi ketat schema penuh belum ada;
 * field yang tidak dipakai diabaikan dengan sengaja. */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

export interface TaskSpec {
  schemaVersion: string;
  id: string;
  version: string;
  familyId?: string;
  split?: string;
  domain?: string;
  status?: string;
  prompt: string;
  setup: {
    strategy: string;
    fixtureRoot?: string;
    workspaceInput?: string;
    createDirectories?: string[];
  };
  reset: { strategy: string };
  verifier: { id: string; version?: string; kind: string; config?: unknown; aggregation?: string; children?: unknown[] };
  budget?: { maxWallTimeSeconds?: number; maxToolCalls?: number };
  /** direktori root task (tempat file task.json berada) */
  taskRoot: string;
}

export function loadTaskSpec(taskJsonPath: string): TaskSpec {
  const abs = resolve(taskJsonPath);
  if (!existsSync(abs)) throw new Error(`task file not found: ${abs}`);
  const raw = JSON.parse(readFileSync(abs, "utf8")) as Record<string, unknown>;
  for (const field of ["schemaVersion", "id", "version", "prompt"] as const) {
    if (typeof raw[field] !== "string") {
      throw new Error(`task.json missing required string field: ${field}`);
    }
  }
  const setup = raw["setup"] as TaskSpec["setup"] | undefined;
  const reset = raw["reset"] as TaskSpec["reset"] | undefined;
  const verifier = raw["verifier"] as TaskSpec["verifier"] | undefined;
  if (!setup || typeof setup.strategy !== "string") throw new Error("task.json missing setup.strategy");
  if (!reset || typeof reset.strategy !== "string") throw new Error("task.json missing reset.strategy");
  if (!verifier || typeof verifier.kind !== "string") throw new Error("task.json missing verifier.kind");
  return {
    ...(raw as unknown as TaskSpec),
    setup,
    reset,
    verifier,
    taskRoot: resolve(abs, ".."),
  };
}
