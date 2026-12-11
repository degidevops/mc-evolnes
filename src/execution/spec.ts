/**
 * ExecutionSpec — structural slice for Fase 0.
 *
 * Full semantics live in docs/SCHEMAS.md (ExecutionSpec) and docs/EXECUTION.md.
 * This module validates the parts that must never be malformed when they
 * cross the pi -> protected boundary: profile, limits (ms/bytes), determinism
 * knobs. It does NOT check semantic correctness of a run.
 *
 * Unit convention: limits here are milliseconds / bytes. task.json budgets
 * (seconds) are converted explicitly at the boundary; see SCHEMAS.md §1a.
 */

import { isExecutionProfile, type ExecutionProfile } from "../capability/matrix.js";

export interface ExecutionLimits {
  wallTimeMs: number;
  memoryBytes: number;
}

export type Determinism = "deterministic" | "seeded" | "nondeterministic";

export interface ExecutionSpecInput {
  profile: unknown;
  limits: unknown;
  determinism?: unknown;
}

export interface ExecutionSpec {
  profile: ExecutionProfile;
  limits: ExecutionLimits;
  determinism: Determinism;
}

export class ExecutionSpecError extends Error {
  constructor(
    message: string,
    readonly issues: string[],
  ) {
    super(message);
    this.name = "ExecutionSpecError";
  }
}

const DETERMINISM: readonly Determinism[] = ["deterministic", "seeded", "nondeterministic"];

export function parseExecutionSpec(input: ExecutionSpecInput): ExecutionSpec {
  const issues: string[] = [];

  if (!isExecutionProfile(input.profile)) {
    issues.push(`profile must be one of declarative|wasm-pure|node-full, got ${JSON.stringify(input.profile)}`);
  }

  let limits: ExecutionLimits | undefined;
  if (typeof input.limits !== "object" || input.limits === null || Array.isArray(input.limits)) {
    issues.push("limits must be an object");
  } else {
    const raw = input.limits as Record<string, unknown>;
    const wallTimeMs = raw["wallTimeMs"];
    const memoryBytes = raw["memoryBytes"];
    if (typeof wallTimeMs !== "number" || !Number.isFinite(wallTimeMs) || wallTimeMs <= 0) {
      issues.push("limits.wallTimeMs must be a positive finite number (milliseconds)");
    }
    if (typeof memoryBytes !== "number" || !Number.isFinite(memoryBytes) || memoryBytes <= 0) {
      issues.push("limits.memoryBytes must be a positive finite number (bytes)");
    }
    if (typeof wallTimeMs === "number" && wallTimeMs > 0 && typeof memoryBytes === "number" && memoryBytes > 0) {
      limits = { wallTimeMs, memoryBytes };
    }
  }

  let determinism: Determinism = "nondeterministic";
  if (input.determinism !== undefined) {
    if (typeof input.determinism !== "string" || !DETERMINISM.includes(input.determinism as Determinism)) {
      issues.push(`determinism must be one of ${DETERMINISM.join("|")}`);
    } else {
      determinism = input.determinism as Determinism;
    }
  }

  if (issues.length > 0 || !limits || !isExecutionProfile(input.profile)) {
    throw new ExecutionSpecError(`invalid ExecutionSpec: ${issues.join("; ")}`, issues);
  }
  return { profile: input.profile, limits, determinism };
}
