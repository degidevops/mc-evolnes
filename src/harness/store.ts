/**
 * Artifact store content-addressed (sha256). Write-once: konten yang sama →
 * ref yang sama; konten berbeda tidak pernah menimpa path yang sama (nama
 * path diturunkan dari hash). Diverifikasi saat read (deteksi korupsi/tamper).
 */
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import type { ArtifactRef } from "./types.js";

export class ArtifactStore {
  constructor(private readonly root: string) {}

  private pathFor(hash: string): string {
    const hex = hash.replace(/^sha256:/, "");
    return join(this.root, "sha256", hex.slice(0, 2), hex.slice(2));
  }

  put(bytes: Buffer, kind: string): ArtifactRef {
    const hash = `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
    const dest = this.pathFor(hash);
    if (!existsSync(dest)) {
      mkdirSync(dirname(dest), { recursive: true });
      const tmp = `${dest}.tmp-${randomBytes(6).toString("hex")}`;
      writeFileSync(tmp, bytes);
      renameSync(tmp, dest); // atomic dalam filesystem yang sama
    }
    return { artifactId: hash, hash, kind, sizeBytes: bytes.byteLength };
  }

  read(ref: ArtifactRef): Buffer {
    const buf = readFileSync(this.pathFor(ref.hash));
    const actual = `sha256:${createHash("sha256").update(buf).digest("hex")}`;
    if (actual !== ref.hash) {
      throw new Error(`artifact integrity mismatch: expected ${ref.hash}, got ${actual}`);
    }
    return buf;
  }
}
