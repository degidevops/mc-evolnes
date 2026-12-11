/**
 * Capability matrix for the three execution profiles.
 *
 * Region of truth for what each profile is allowed to do. Fase 0: constants
 * and pure checks only; enforcement lives behind the protected boundary.
 * A profile not listed here does not exist.
 */

export const EXECUTION_PROFILES = ["declarative", "wasm-pure", "node-full"] as const;
export type ExecutionProfile = (typeof EXECUTION_PROFILES)[number];

export interface ProfileCapabilities {
  /** Whether the profile may execute code at all (vs. interpreting config). */
  executesCode: boolean;
  /** Filesystem access granted to the profile. */
  filesystem: "none" | "workspace-scoped";
  /** Network is deny-by-default in every profile; nothing here opens it. */
  network: "none";
  /** Whether a human approval is required before code runs. */
  requiresExecutionApproval: boolean;
  /** Whether activation (making it the default) requires separate approval. */
  requiresActivationApproval: boolean;
  /** Whether the profile may run without a sandbox backend. */
  mayRunWithoutSandbox: boolean;
}

export const EXECUTION_PROFILE_MATRIX: Readonly<Record<ExecutionProfile, ProfileCapabilities>> = {
  declarative: {
    executesCode: false,
    filesystem: "none",
    network: "none",
    requiresExecutionApproval: false,
    requiresActivationApproval: true,
    mayRunWithoutSandbox: true,
  },
  "wasm-pure": {
    executesCode: true,
    filesystem: "none",
    network: "none",
    requiresExecutionApproval: true,
    requiresActivationApproval: true,
    mayRunWithoutSandbox: false,
  },
  "node-full": {
    executesCode: true,
    filesystem: "workspace-scoped",
    network: "none",
    requiresExecutionApproval: true,
    requiresActivationApproval: true,
    mayRunWithoutSandbox: false,
  },
};

export function isExecutionProfile(value: unknown): value is ExecutionProfile {
  return typeof value === "string" && (EXECUTION_PROFILES as readonly string[]).includes(value);
}

export function capabilitiesFor(profile: ExecutionProfile): ProfileCapabilities {
  return EXECUTION_PROFILE_MATRIX[profile];
}
