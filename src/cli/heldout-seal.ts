/**
 * Heldout seal/verify tooling.
 *
 *   node dist/src/cli/heldout-seal.js seal --src <dir> --id <id> [--notes "..."] [--force]
 *   node dist/src/cli/heldout-seal.js verify        # cek manifest vs file (deep: coba dekripsi)
 *   node dist/src/cli/heldout-seal.js list          # daftar id + hash, BUKAN isi
 *
 * Kunci di: $MC_EVOLNES_HELDOUT_KEY atau ~/.local/share/mc-evolnes/heldout.key
 * Item di:  $MC_EVOLNES_HELDOUT_DIR atau ~/.local/share/mc-evolnes/heldout/<id>.heldout
 * Manifest di repo: benchmarks/heldout/manifest.json (hanya hash).
 */
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";
import { sealTaskDir, verifySealedStoreDeep, MANIFEST_RELPATH } from "../heldout/seal.js";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

function parseArgs(argv: string[]) {
  const [cmd, ...rest] = argv;
  const opts: Record<string, string | boolean> = {};
  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i]!;
    if (arg === "--force") opts.force = true;
    else if (arg.startsWith("--")) opts[arg.slice(2)] = String(rest[++i]);
    else throw new Error(`arg tak dikenal: ${arg}`);
  }
  if (cmd !== "seal" && cmd !== "verify" && cmd !== "list") {
    throw new Error("usage: heldout-seal.js <seal|verify|list> [--src dir --id id] [--notes teks] [--force]");
  }
  return { cmd, opts };
}

function main(): void {
  const { cmd, opts } = parseArgs(process.argv.slice(2));
  if (cmd === "seal") {
    const src = opts.src;
    const id = opts.id;
    if (typeof src !== "string" || typeof id !== "string") {
      throw new Error("seal membutuhkan --src <dir> dan --id <id>");
    }
    const result = sealTaskDir(resolve(src), id, REPO_ROOT, {
      force: opts.force === true,
      ...(typeof opts.notes === "string" ? { notes: opts.notes } : {}),
    });
    console.log(`[heldout] sealed ${result.id}`);
    console.log(`[heldout] sha256: ${result.sha256}`);
    console.log(`[heldout] item: ${result.itemPath}`);
    console.log(`[heldout] manifest: ${result.manifestPath} (hash saja; isi task tidak tercetak)`);
    return;
  }
  if (cmd === "verify") {
    const r = verifySealedStoreDeep(REPO_ROOT);
    if (r.ok) {
      console.log("[heldout] OK: semua item lolos verifikasi (hash + dekripsi)");
      return;
    }
    console.error(`[heldout] GAGAL:\n - ${r.problems.join("\n - ")}`);
    process.exitCode = 2;
    return;
  }
  // list
  const manifestPath = join(REPO_ROOT, MANIFEST_RELPATH);
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as { items: Array<{ id: string; sha256: string; sealedAt: string }> };
  if (manifest.items.length === 0) {
    console.log("[heldout] manifest kosong (belum ada item tersegel)");
    return;
  }
  for (const item of manifest.items) {
    console.log(`${item.id}\t${item.sha256.slice(0, 16)}…\t${item.sealedAt}`);
  }
}

try {
  main();
} catch (err) {
  console.error(`heldout-seal: ${(err as Error).message}`);
  process.exitCode = 2;
}
