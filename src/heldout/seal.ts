/**
 * Heldout seal/unseal — mengenkripsi task benchmark ke luar repo, dengan manifest
 * ter-hash di repo. Isi task TIDAK PERNAH disimpan di repo; repo hanya menyimpan
 * hash + kebijakan. Kunci berada di luar repo (default ~/.local/share/mc-evolnes/heldout.key).
 *
 * Properti:
 * - Sealing bersifat one-way untuk pemakai: setelah disegel, konten hanya bisa
 *   dibuka dengan kunci (mis. saat evaluasi resmi oleh manusia/CI dengan key).
 * - Manifest mendeteksi tamper/perubahan file (hash plaintext task bundle).
 * - Tidak ada "peek" mode — API publik hanya: seal, verify, unsealToTemp (untuk eval).
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { existsSync, readFileSync, readdirSync, mkdirSync, writeFileSync, chmodSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join, relative, sep } from "node:path";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { canonicalize } from "../harness/canonicalize.js";

export const MANIFEST_RELPATH = join("benchmarks", "heldout", "manifest.json");

export interface HeldoutManifestItem {
  id: string;
  sha256: string;
  sealedAt: string;
  notes?: string;
}

export interface HeldoutManifest {
  schemaVersion: 1;
  sealedAt: string | null;
  policy: {
    rule: string;
    oneTimeUse: boolean;
    developmentAccessForbidden: boolean;
  };
  items: HeldoutManifestItem[];
}

export function defaultHeldoutDir(): string {
  return process.env.MC_EVOLNES_HELDOUT_DIR ?? join(homedir(), ".local", "share", "mc-evolnes", "heldout");
}

export function defaultKeyPath(): string {
  return process.env.MC_EVOLNES_HELDOUT_KEY ?? join(defaultHeldoutDir(), "heldout.key");
}

function loadOrCreateKey(keyPath: string): Buffer {
  if (existsSync(keyPath)) {
    const raw = readFileSync(keyPath, "utf8").trim();
    const key = Buffer.from(raw, "base64");
    if (key.length !== 32) throw new Error(`kunci heldout tidak valid (${key.length} byte, harus 32): ${keyPath}`);
    return key;
  }
  mkdirSync(join(keyPath, ".."), { recursive: true });
  const key = randomBytes(32);
  writeFileSync(keyPath, key.toString("base64"), { mode: 0o600 });
  try { chmodSync(keyPath, 0o600); } catch { /* best effort non-posix */ }
  return key;
}

function readBundleDir(dir: string): Record<string, string> {
  const files: Record<string, string> = {};
  const walk = (current: string) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== "node_modules" && entry.name !== ".git") walk(full);
        continue;
      }
      if (!entry.isFile()) continue;
      const rel = relative(dir, full).split(sep).join("/");
      files[rel] = readFileSync(full).toString("base64");
    }
  };
  walk(dir);
  return files;
}

export function canonicalBundleBytes(files: Record<string, string>): Buffer {
  return Buffer.from(canonicalize({ schemaVersion: 1, files }), "utf8");
}

export function sha256Hex(buf: Buffer): string {
  return createHash("sha256").update(buf).digest("hex");
}

export interface SealResult {
  id: string;
  sha256: string;
  itemPath: string;
  manifestPath: string;
}

/** Segel satu direktori task menjadi file .heldout terenkripsi + update manifest. */
export function sealTaskDir(srcDir: string, id: string, repoRoot: string, opts: { outDir?: string; keyPath?: string; force?: boolean; notes?: string } = {}): SealResult {
  if (!/^[a-z0-9][a-z0-9-]{1,62}$/.test(id)) throw new Error(`id heldout tidak valid: ${id}`);
  const taskJson = join(srcDir, "task.json");
  if (!existsSync(taskJson)) throw new Error(`tidak ada task.json di ${srcDir}`);
  const outDir = opts.outDir ?? defaultHeldoutDir();
  const keyPath = opts.keyPath ?? defaultKeyPath();
  const key = loadOrCreateKey(keyPath);
  const files = readBundleDir(srcDir);
  const plain = canonicalBundleBytes(files);
  const hash = sha256Hex(plain);

  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, `${id}.heldout`);
  if (existsSync(outPath) && !opts.force) {
    throw new Error(`item heldout sudah ada: ${outPath} (gunakan --force untuk menimpa)`);
  }
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  writeFileSync(outPath, JSON.stringify({ v: 1, alg: "aes-256-gcm", iv: iv.toString("base64"), tag: tag.toString("base64"), sha256: hash, data: encrypted.toString("base64") }));

  const manifestPath = join(repoRoot, MANIFEST_RELPATH);
  const manifest: HeldoutManifest = existsSync(manifestPath)
    ? JSON.parse(readFileSync(manifestPath, "utf8")) as HeldoutManifest
    : {
        schemaVersion: 1,
        sealedAt: null,
        policy: {
          rule: "Heldout hanya dibuka saat evaluasi resmi gate; tidak pernah dibaca saat pengembangan kandidat; satu kali pakai per kandidat.",
          oneTimeUse: true,
          developmentAccessForbidden: true,
        },
        items: [],
      };
  const now = new Date().toISOString();
  manifest.items = manifest.items.filter((it) => it.id !== id);
  manifest.items.push({ id, sha256: hash, sealedAt: now, ...(opts.notes ? { notes: opts.notes } : {}) });
  manifest.sealedAt = now;
  mkdirSync(join(manifestPath, ".."), { recursive: true });
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
  return { id, sha256: hash, itemPath: outPath, manifestPath };
}

export interface UnsealedItem {
  id: string;
  dir: string;
  cleanup: () => void;
}

/** Dekripsi item ke direktori temp. Pemanggil WAJIB cleanup() setelah selesai. */
export function unsealToTemp(id: string, opts: { outDir?: string; keyPath?: string } = {}): UnsealedItem {
  const outDir = opts.outDir ?? defaultHeldoutDir();
  const keyPath = opts.keyPath ?? defaultKeyPath();
  const itemPath = join(outDir, `${id}.heldout`);
  if (!existsSync(itemPath)) throw new Error(`item heldout tidak ditemukan: ${itemPath}`);
  const key = loadOrCreateKey(keyPath);
  const blob = JSON.parse(readFileSync(itemPath, "utf8")) as { iv: string; tag: string; data: string; sha256: string };
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(blob.iv, "base64"));
  decipher.setAuthTag(Buffer.from(blob.tag, "base64"));
  const plain = Buffer.concat([decipher.update(Buffer.from(blob.data, "base64")), decipher.final()]);
  const hash = sha256Hex(plain);
  if (hash !== blob.sha256) throw new Error(`hash mismatch setelah dekripsi: ${id}`);
  const bundle = JSON.parse(plain.toString("utf8")) as { schemaVersion: number; files: Record<string, string> };
  const dir = mkdtempSync(join(tmpdir(), `heldout-${id}-`));
  for (const [rel, b64] of Object.entries(bundle.files)) {
    const target = join(dir, rel);
    if (!target.startsWith(dir)) throw new Error(`path traversal dalam bundle: ${rel}`);
    mkdirSync(join(target, ".."), { recursive: true });
    writeFileSync(target, Buffer.from(b64, "base64"));
  }
  return { id, dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

/** Verifikasi manifest vs file terenkripsi yang ada; tidak mendekripsi. */
export function verifySealedStore(repoRoot: string, opts: { outDir?: string } = {}): { ok: boolean; problems: string[] } {
  const manifestPath = join(repoRoot, MANIFEST_RELPATH);
  const problems: string[] = [];
  if (!existsSync(manifestPath)) return { ok: false, problems: [`manifest tidak ada: ${manifestPath}`] };
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as HeldoutManifest;
  const outDir = opts.outDir ?? defaultHeldoutDir();
  for (const item of manifest.items) {
    const p = join(outDir, `${item.id}.heldout`);
    if (!existsSync(p)) { problems.push(`item hilang: ${item.id}`); continue; }
    try {
      const blob = JSON.parse(readFileSync(p, "utf8")) as { sha256: string };
      if (blob.sha256 !== item.sha256) problems.push(`hash mismatch di header: ${item.id}`);
    } catch {
      problems.push(`file rusak/tidak terbaca: ${item.id}`);
    }
  }
  return { ok: problems.length === 0, problems };
}

/** Verifikasi penuh termasuk dekripsi (butuh key). Dipakai sebelum eval resmi. */
export function verifySealedStoreDeep(repoRoot: string, opts: { outDir?: string; keyPath?: string } = {}): { ok: boolean; problems: string[] } {
  const shallow = verifySealedStore(repoRoot, opts);
  if (!shallow.ok) return shallow;
  const manifestPath = join(repoRoot, MANIFEST_RELPATH);
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as HeldoutManifest;
  const problems: string[] = [];
  for (const item of manifest.items) {
    try {
      const s = unsealToTemp(item.id, opts);
      s.cleanup();
    } catch (err) {
      problems.push(`dekripsi gagal untuk ${item.id}: ${(err as Error).message}`);
    }
  }
  return { ok: problems.length === 0, problems };
}

export function emptyManifest(): HeldoutManifest {
  return {
    schemaVersion: 1,
    sealedAt: null,
    policy: {
      rule: "Heldout hanya dibuka saat evaluasi resmi gate; tidak pernah dibaca saat pengembangan kandidat; satu kali pakai per kandidat.",
      oneTimeUse: true,
      developmentAccessForbidden: true,
    },
    items: [],
  };
}
