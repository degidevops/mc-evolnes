/**
 * Sandbox execution policy — Fase 0 invariants.
 *
 * Rules (see PLAN.md / EXECUTION.md / SECURITY.md):
 *  - sandbox.enabled=true + backend unavailable => NO code execution, period.
 *    There is no silent fallback to the host.
 *  - sandbox.enabled=false => code execution requires explicit human approval
 *    and auto-execute / auto-promote are forced off. Approval is a
 *    control-plane transition, never implied by this function.
 *  - Activation approval is always separate from execution approval.
 */

export interface SandboxConfig {
  /** Whether the operator asked for sandboxed execution. */
  enabled: boolean;
  /** Backend identifier, or null when none is configured. */
  backend: string | null;
  /** Whether the backend has been probed AND passed on this machine. */
  backendAvailable: boolean;
}

export interface SandboxDecision {
  codeExecution: "allowed-by-policy" | "blocked" | "requires-human-approval";
  autoExecute: false;
  autoPromote: false;
  requiresExecutionApproval: boolean;
  requiresActivationApproval: boolean;
  reason: string;
}

export class SandboxConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SandboxConfigError";
  }
}

export function decideSandboxPolicy(config: SandboxConfig): SandboxDecision {
  if (typeof config.enabled !== "boolean") {
    throw new SandboxConfigError("sandbox.enabled must be a boolean");
  }
  if (config.backend !== null && typeof config.backend !== "string") {
    throw new SandboxConfigError("sandbox.backend must be a string or null");
  }

  if (config.enabled) {
    if (!config.backend || !config.backendAvailable) {
      // Fail closed: never fall back to host execution.
      return {
        codeExecution: "blocked",
        autoExecute: false,
        autoPromote: false,
        requiresExecutionApproval: false,
        requiresActivationApproval: true,
        reason: config.backend
          ? `sandbox backend "${config.backend}" is not available; refusing to execute unsandboxed`
          : "sandbox enabled but no backend configured; refusing to execute unsandboxed",
      };
    }
    return {
      codeExecution: "allowed-by-policy",
      autoExecute: false,
      autoPromote: false,
      requiresExecutionApproval: true,
      requiresActivationApproval: true,
      reason: `sandbox backend "${config.backend}" available`,
    };
  }

  // Sandbox disabled: human-in-the-loop for all code execution.
  return {
    codeExecution: "requires-human-approval",
    autoExecute: false,
    autoPromote: false,
    requiresExecutionApproval: true,
    requiresActivationApproval: true,
    reason: "sandbox disabled; code execution requires explicit human approval per execution",
  };
}

/**
 * Validate a raw config object read from disk. Fail closed on any ambiguity.
 *
 * Availability is established by probes at runtime, never asserted by the
 * config file: `backendAvailable` is taken ONLY from the `probeResult`
 * argument (default: false). Any `backendAvailable` key inside the config
 * file is ignored on purpose — a config claim is not evidence.
 */
export function parseSandboxConfig(raw: unknown, probeResult = false): SandboxConfig {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new SandboxConfigError("sandbox config must be an object");
  }
  const obj = raw as Record<string, unknown>;
  const enabled = obj["enabled"];
  if (typeof enabled !== "boolean") {
    throw new SandboxConfigError("sandbox.enabled must be a boolean");
  }
  const backendRaw = obj["backend"];
  if (backendRaw !== undefined && backendRaw !== null && typeof backendRaw !== "string") {
    throw new SandboxConfigError("sandbox.backend must be a string, null, or absent");
  }
  const backend = (backendRaw as string | null | undefined) ?? null;
  return { enabled, backend, backendAvailable: probeResult === true };
}
