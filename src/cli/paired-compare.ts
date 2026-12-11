/**
 * Perbandingan berpasangan dua arm dari evidence replay (Fase 2 tooling).
 *
 *   node dist/src/cli/pairwise-compare.js <task.json> --baseline <label> --candidate <label> [--dir <evidence-dir>]
 *
 * Membaca semua evidence JSON di <dir> (default var/evidence) yang cocok dengan
 * taskId/version dari task.json dan label, lalu menulis laporan ke
 * <dir>/paired-compare-<taskId>-<timestamp>.json. BUKAN keputusan promosi.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { loadTaskSpec } from "../replay/task.js";
import { pairedCompare } from "../report/paired-compare.js";
import type { EvidenceReport } from "../replay/run.js";

async function main(): Promise<void> {
  const [taskPath, ...rest] = process.argv.slice(2);
  if (!taskPath) {
    console.error("usage: paired-compare <task.json> --baseline <label> --candidate <label> [--dir <evidence-dir>]");
    process.exit(2);
  }
  let baselineLabel = "baseline";
  let candidateLabel = "candidate";
  let dir = join(process.cwd(), "var", "evidence");
  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i];
    if (arg === "--baseline") baselineLabel = rest[++i]!;
    else if (arg === "--candidate") candidateLabel = rest[++i]!;
    else if (arg === "--dir") dir = rest[++i]!;
    else throw new Error(`unknown flag: ${arg}`);
  }
  const task = loadTaskSpec(resolve(taskPath));
  const match = (r: EvidenceReport) =>
    r.kind === "replay-verification" && r.taskId === task.id && r.taskVersion === task.version;
  const load = (label: string): EvidenceReport[] =>
    readdirSync(dir)
      .filter((f) => f.endsWith(".json"))
      .map((f) => {
        try {
          return JSON.parse(readFileSync(join(dir, f), "utf8")) as EvidenceReport;
        } catch {
          return null;
        }
      })
      .filter((r): r is EvidenceReport => r !== null && match(r) && r.label === label && r.mode === "agent");
  const baseline = load(baselineLabel);
  const candidate = load(candidateLabel);
  if (baseline.length === 0 || candidate.length === 0) {
    console.error(`Tidak ada evidence untuk arm "${baselineLabel}" (${baseline.length}) atau "${candidateLabel}" (${candidate.length}) di ${dir}.`);
    console.error("Jalankan dulu: npm run replay -- <task.json> agent --label " + baselineLabel + " (dan --label " + candidateLabel + " untuk arm lain).");
    process.exit(2);
  }
  const report = pairedCompare(baseline, candidate);
  mkdirSync(dir, { recursive: true });
  const out = join(dir, `paired-compare-${task.id}-${Date.now()}.json`);
  writeFileSync(out, JSON.stringify(report, null, 2) + "\n");
  console.log(`baseline(${report.baseline.label}): pass=${report.baseline.pass}/${report.baseline.runs} candidate(${report.candidate.label}): pass=${report.candidate.pass}/${report.candidate.runs}`);
  console.log(`discordant: baselineOnly=${report.discordant.baselineOnly} candidateOnly=${report.discordant.candidateOnly} mcnemarP=${report.mcnemarP?.toFixed(4)}`);
  console.log(`report: ${out}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
