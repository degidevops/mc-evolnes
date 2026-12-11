/**
 * Loader + invariant checks for the protected defaults config.
 *
 * The protected config is human-maintained; the loader fails closed:
 * malformed JSON, missing sections, or violated invariants are hard errors,
 * never silently repaired.
 */

import { readFileSync } from "node:fs";

export interface ProtectedDefaults {
  schemaVersion: string;
  status: string;
  evaluation: Record<string, unknown>;
  budgets: Record<string, unknown>;
  operations: Record<string, unknown>;
  budgetNotes?: Record<string, unknown>;
}

export class ProtectedConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProtectedConfigError";
  }
}

function requireRecord(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new ProtectedConfigError(`${path} must be an object`);
  }
  return value as Record<string, unknown>;
}

function requireNumber(value: unknown, path: string, { min, allowNull = false }: { min?: number; allowNull?: boolean } = {}): number | null {
  if (value === null && allowNull) return null;
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new ProtectedConfigError(`${path} must be a finite number${allowNull ? " or null" : ""}`);
  }
  if (min !== undefined && value < min) {
    throw new ProtectedConfigError(`${path} must be >= ${min}`);
  }
  return value;
}

/** Validate the parsed protected-defaults object. Throws ProtectedConfigError on any violation. */
export function assertProtectedDefaultsInvariants(raw: unknown): ProtectedDefaults {
  const root = requireRecord(raw, "$");
  if (typeof root["schemaVersion"] !== "string") {
    throw new ProtectedConfigError("$.schemaVersion must be a string");
  }
  if (typeof root["status"] !== "string") {
    throw new ProtectedConfigError("$.status must be a string");
  }
  const evaluation = requireRecord(root["evaluation"], "$.evaluation");
  const budgets = requireRecord(root["budgets"], "$.budgets");
  const operations = requireRecord(root["operations"], "$.operations");

  for (const key of [
    "maxCandidatesPerWeek",
    "maxDevRunsPerCycle",
    "maxHeldoutEvaluationsPerCycle",
    "maxWallTimeHoursPerCycle",
    "maxConcurrentWorkers",
  ]) {
    requireNumber(budgets[key], `$.budgets.${key}`, { min: 1 });
  }
  // null = "no model cost limit" (D-036); a negative number is never valid.
  requireNumber(budgets["maxModelCostPerCycle"], "$.budgets.maxModelCostPerCycle", { min: 0, allowNull: true });
  requireNumber(budgets["costOverrunAlertRatio"], "$.budgets.costOverrunAlertRatio", { min: 1 });

  const evHeldout = requireRecord(evaluation["EV-HELDOUT-BUDGET"], "$.evaluation.EV-HELDOUT-BUDGET");
  requireNumber(evHeldout["maxConfirmatoryPerDomainPerRelease"], "$.evaluation.EV-HELDOUT-BUDGET.maxConfirmatoryPerDomainPerRelease", { min: 1 });

  const opToolLoop = requireRecord(operations["OP-TOOL-LOOP"], "$.operations.OP-TOOL-LOOP");
  requireNumber(opToolLoop["identicalFailuresInRun"], "$.operations.OP-TOOL-LOOP.identicalFailuresInRun", { min: 1 });

  return root as unknown as ProtectedDefaults;
}

export function loadProtectedDefaults(path: string): ProtectedDefaults {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch (error) {
    throw new ProtectedConfigError(`cannot read protected config at ${path}: ${String(error)}`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new ProtectedConfigError(`protected config at ${path} is not valid JSON: ${String(error)}`);
  }
  return assertProtectedDefaultsInvariants(parsed);
}
