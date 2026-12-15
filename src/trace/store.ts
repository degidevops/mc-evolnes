/**
 * Append-only trace store rooted at a directory (caller menentukan root;
 * extension memakai <XDG_DATA_HOME|~/.local/share>/mc-evolnes/traces/<project>-<hash>).
 *
 * Layout per run:
 *   <root>/<runId>/run.json        — RunEnvelope (rewritten atomically exactly once at finalize)
 *   <root>/<runId>/events.jsonl    — TraceEvent, satu JSON per baris, append-only
 *   <root>/<runId>/artifacts/<sha256>  — payload konten-addressed (dedup antar event)
 *   <root>/<runId>/outcome.json    — TaskOutcome, ditulis sekali saat finalize
 *
 * Semua payload melewati redact + truncate SEBELUM ditulis. Payload disimpan
 * sebagai artifact; event hanya membawa ArtifactRef — sesuai SCHEMAS.md §5.
 */

import { createHash, randomBytes } from "node:crypto";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { join, resolve, sep } from "node:path";
import {
  SCHEMA_VERSION,
  type ArtifactRef,
  type PrivacyLabel,
  type RunEnvelope,
  type RunTermination,
  type TaskOutcome,
  type TraceEvent,
  type TraceEventKind,
} from "./types.js";
import { MAX_PAYLOAD_BYTES, REDACTION_VERSION, redactValue, truncateUtf8 } from "./redact.js";

export const DEFAULT_REDACTION_VERSION = REDACTION_VERSION;

export interface BeginRunInput {
  sessionId: string;
  projectId: string;
  domain: string;
  model: { provider: string; model: string; version?: string };
  piVersion: string;
  toolVersions?: Record<string, string>;
  genomeHash: string;
  memorySnapshotHash: string;
  executionPolicyHash: string;
  environmentHash: string;
  budgets?: Record<string, number | null>;
  deploymentMode?: RunEnvelope["deploymentMode"];
  sessionFile?: string;
}

export class TraceStoreError extends Error {}

const RUN_ID_RE = /^run_[0-9a-z]+_[0-9a-f]{8}$/;

export class TraceStore {
  readonly rootDir: string;
  private seqs = new Map<string, number>();
  private finalized = new Set<string>();

  constructor(rootDir: string) {
    this.rootDir = resolve(rootDir);
    mkdirSync(this.rootDir, { recursive: true });
  }

  private runDir(runId: string): string {
    if (!RUN_ID_RE.test(runId)) {
      throw new TraceStoreError(`invalid runId: ${JSON.stringify(runId)}`);
    }
    const dir = resolve(this.rootDir, runId);
    if (!dir.startsWith(this.rootDir + sep)) {
      throw new TraceStoreError("run directory escapes trace root");
    }
    return dir;
  }

  /** Jumlah baris events.jsonl yang sudah ada; dipakai saat seq map belum ter-warm. */
  private recoverSeq(runId: string): number {
    const eventsPath = join(this.runDir(runId), "events.jsonl");
    if (!existsSync(eventsPath)) return 0;
    const content = readFileSync(eventsPath, "utf8");
    return content.split("\n").filter((l) => l.trim().length > 0).length;
  }

  beginRun(input: BeginRunInput): RunEnvelope {
    const runId = `run_${Date.now().toString(36)}_${randomBytes(4).toString("hex")}`;
    const dir = this.runDir(runId);
    mkdirSync(join(dir, "artifacts"), { recursive: true });
    const now = new Date().toISOString();
    const envelope: RunEnvelope = {
      schemaVersion: SCHEMA_VERSION,
      runId,
      sessionId: input.sessionId,
      projectId: input.projectId,
      domain: input.domain,
      arm: "baseline",
      deploymentMode: input.deploymentMode ?? "offline",
      model: input.model,
      piVersion: input.piVersion,
      toolVersions: input.toolVersions ?? {},
      genomeHash: input.genomeHash,
      memorySnapshotHash: input.memorySnapshotHash,
      executionPolicyHash: input.executionPolicyHash,
      executionResultIds: [],
      environmentHash: input.environmentHash,
      budgets: input.budgets ?? {},
      startedAt: now,
      termination: "running",
      ...(input.sessionFile ? { sessionFile: input.sessionFile } : {}),
    };
    writeFileSync(join(dir, "run.json"), JSON.stringify(envelope, null, 2) + "\n", { flag: "wx" });
    this.seqs.set(runId, 0);
    return envelope;
  }

  private writeArtifact(runId: string, payload: unknown, kind: string): ArtifactRef {
    const redacted = redactValue(payload);
    const json = JSON.stringify(redacted);
    const { text, truncated } = truncateUtf8(json, MAX_PAYLOAD_BYTES);
    const finalText = truncated
      ? JSON.stringify({ truncated: true, originalBytes: Buffer.byteLength(json), excerpt: text })
      : text;
    const hash = createHash("sha256").update(finalText).digest("hex");
    const dir = join(this.runDir(runId), "artifacts");
    mkdirSync(dir, { recursive: true });
    const artifactPath = join(dir, hash);
    if (!existsSync(artifactPath)) {
      writeFileSync(artifactPath, finalText, { flag: "wx" });
    }
    const ref: ArtifactRef = {
      artifactId: hash,
      hash: `sha256:${hash}`,
      kind,
      sizeBytes: Buffer.byteLength(finalText),
    };
    return ref;
  }

  /** Append an event. Throws if the run is already finalized or unknown. */
  appendEvent(
    runId: string,
    kind: TraceEventKind,
    payload: unknown,
    privacy: PrivacyLabel = { classification: "internal", pii: false },
    artifactKind = kind,
  ): TraceEvent {
    if (this.finalized.has(runId)) {
      throw new TraceStoreError(`run ${runId} already finalized`);
    }
    const dir = this.runDir(runId);
    if (!existsSync(join(dir, "run.json"))) {
      throw new TraceStoreError(`unknown run: ${runId}`);
    }
    let seq = this.seqs.get(runId);
    if (seq === undefined) {
      seq = this.recoverSeq(runId);
    }
    seq += 1;
    this.seqs.set(runId, seq);

    const event: TraceEvent = {
      schemaVersion: SCHEMA_VERSION,
      eventId: `evt_${randomBytes(12).toString("hex")}`,
      runId,
      seq,
      timestamp: new Date().toISOString(),
      kind,
      payloadRef: this.writeArtifact(runId, payload, artifactKind),
      privacy: { ...privacy, redactionVersion: REDACTION_VERSION },
      redactionVersion: REDACTION_VERSION,
    };
    appendFileSync(join(dir, "events.jsonl"), JSON.stringify(event) + "\n");
    return event;
  }

  /** Idempotent-ish finalize: second call is a no-op returning false. */
  finalizeRun(runId: string, termination: Exclude<RunTermination, "running">, outcome: TaskOutcome): boolean {
    if (this.finalized.has(runId)) return false;
    const dir = this.runDir(runId);
    const runJsonPath = join(dir, "run.json");
    if (!existsSync(runJsonPath)) {
      throw new TraceStoreError(`unknown run: ${runId}`);
    }
    const envelope = JSON.parse(readFileSync(runJsonPath, "utf8")) as RunEnvelope;
    if (envelope.termination !== "running") {
      this.finalized.add(runId);
      return false;
    }
    const endedAt = new Date().toISOString();
    const finalEnvelope: RunEnvelope = { ...envelope, termination, endedAt };
    const tmp = join(dir, `.run.json.${process.pid}.tmp`);
    writeFileSync(tmp, JSON.stringify(finalEnvelope, null, 2) + "\n");
    renameSync(tmp, runJsonPath);
    writeFileSync(join(dir, "outcome.json"), JSON.stringify(outcome, null, 2) + "\n", { flag: "wx" });
    this.finalized.add(runId);
    return true;
  }

  isFinalized(runId: string): boolean {
    return this.finalized.has(runId);
  }
}
