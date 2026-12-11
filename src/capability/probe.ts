/**
 * Capability probes for the target machine.
 *
 * Probes are honest: if something cannot be verified, it reports `available:
 * false` with a reason — never a guess. Network probing is opt-in only and
 * never runs by default. Native sandbox backends are reported as unavailable
 * until a backend is actually implemented and tested; there is no fallback.
 */

import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export interface ProbeResult {
  name: string;
  available: boolean;
  detail?: string;
}

export interface CapabilityReport {
  node: string;
  platform: string;
  arch: string;
  probes: ProbeResult[];
}

export async function probeFilesystem(root: string = tmpdir()): Promise<ProbeResult> {
  let dir: string | undefined;
  try {
    dir = mkdtempSync(join(root, "mc-evolnes-probe-"));
    const file = join(dir, "probe.txt");
    writeFileSync(file, "mc-evolnes", "utf8");
    const readBack = readFileSync(file, "utf8");
    if (readBack !== "mc-evolnes") {
      return { name: "filesystem", available: false, detail: "read-back mismatch" };
    }
    return { name: "filesystem", available: true };
  } catch (error) {
    return { name: "filesystem", available: false, detail: String(error) };
  } finally {
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
}

export async function probeProcessControl(timeoutMs = 5000): Promise<ProbeResult> {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(process.execPath, ["-e", "process.exit(0)"], { stdio: "ignore" });
    } catch (error) {
      resolve({ name: "process-control", available: false, detail: String(error) });
      return;
    }
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      resolve({ name: "process-control", available: false, detail: `timed out after ${timeoutMs}ms` });
    }, timeoutMs);
    child.on("error", (error) => {
      clearTimeout(timer);
      resolve({ name: "process-control", available: false, detail: String(error) });
    });
    child.on("exit", (code) => {
      clearTimeout(timer);
      resolve(
        code === 0
          ? { name: "process-control", available: true }
          : { name: "process-control", available: false, detail: `exit code ${String(code)}` },
      );
    });
  });
}

interface SqliteModule {
  DatabaseSync: new (path: string) => { close(): void };
}

export async function probeSqlite(): Promise<ProbeResult> {
  try {
    const mod = (await import("node:sqlite")) as unknown as SqliteModule;
    const db = new mod.DatabaseSync(":memory:");
    db.close();
    return { name: "sqlite", available: true };
  } catch (error) {
    return { name: "sqlite", available: false, detail: String(error) };
  }
}

export async function probeWasm(): Promise<ProbeResult> {
  const wasm = (globalThis as { WebAssembly?: { compile(bytes: Uint8Array): Promise<unknown> } }).WebAssembly;
  if (!wasm) {
    return { name: "wasm", available: false, detail: "WebAssembly not present in this runtime" };
  }
  try {
    // Minimal valid WASM module (empty module).
    const bytes = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);
    await wasm.compile(bytes);
    return { name: "wasm", available: true };
  } catch (error) {
    return { name: "wasm", available: false, detail: String(error) };
  }
}

/**
 * Network probe is OFF unless a target URL is explicitly supplied by the
 * caller. Never auto-detect connectivity; a probe must be a deliberate act.
 */
export async function probeNetwork(targetUrl: string | undefined, timeoutMs = 3000): Promise<ProbeResult> {
  if (!targetUrl) {
    return { name: "network", available: false, detail: "skipped: no target supplied" };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      await fetch(targetUrl, { method: "HEAD", signal: controller.signal });
      return { name: "network", available: true, detail: `reachable: ${targetUrl}` };
    } finally {
      clearTimeout(timer);
    }
  } catch (error) {
    return { name: "network", available: false, detail: String(error) };
  }
}

/**
 * Native sandbox backends are NOT implemented yet. This probe reports that
 * fact honestly instead of implying a backend exists. When a backend lands,
 * this function must actually exercise it (start, run, cleanup) before
 * reporting available: true.
 */
export async function probeSandbox(): Promise<ProbeResult> {
  return {
    name: "sandbox",
    available: false,
    detail: "no native sandbox backend implemented; fail closed",
  };
}

export async function runCapabilityProbes(options?: {
  fsRoot?: string;
  networkTarget?: string;
}): Promise<CapabilityReport> {
  const probes = await Promise.all([
    probeFilesystem(options?.fsRoot),
    probeProcessControl(),
    probeSqlite(),
    probeWasm(),
    probeNetwork(options?.networkTarget),
    probeSandbox(),
  ]);
  return {
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    probes,
  };
}
