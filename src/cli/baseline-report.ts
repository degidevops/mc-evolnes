/**
 * Baseline report CLI (draft tooling, Fase 2 / milestone B).
 *
 *   node dist/src/cli/baseline-report.js <task.json> [--runs N] [--model <id>]
 *
 * Menjalankan agent Pi sungguhan N kali terhadap SATU task, lalu menulis
 * ringkasan statistik (pass rate + Wilson CI 95%, durasi, sebaran keputusan)
 * ke <cwd>/var/evidence/baseline-<taskId>-<timestamp>.json.
 *
 * Ini pengukuran baseline, BUKAN promotion evidence: tidak ada heldout,
 * tidak ada kandidat pembanding, n kecil. Jangan pakai sebagai gate.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { runReplayTask } from "../replay/run.js";
import { summarizeBaseline } from "../report/baseline.js";

async function main(): Promise<void> {
  const [taskPath, ...rest] = process.argv.slice(2);
  if (!taskPath) {
    console.error("usage: baseline-report <task.json> [--runs N] [--model <id>] [--label name]");
    process.exit(2);
  }
  let runs = 3;
  let model = "nvidia/thinkingmachines/inkling-2-small";
  let label: string | undefined;
  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i];
    if (arg === "--runs") {
      const n = Number(rest[++i]);
      if (!Number.isInteger(n) || n < 1 || n > 50) throw new Error("--runs harus integer 1..50");
      runs = n;
    } else if (arg === "--model") {
      model = rest[++i]!;
    } else if (arg === "--label") {
      label = rest[++i];
    } else {
      throw new Error(`unknown flag: ${arg}`);
    }
  }
  const resolved = resolve(taskPath);
  const started = Date.now();
  const reports = [];
  for (let i = 1; i <= runs; i += 1) {
    console.error(`[baseline] run ${i}/${runs}...`);
    reports.push(await runReplayTask({ taskPath: resolved, mode: "agent", model, label }));
  }
  const report = summarizeBaseline(reports, model);
  const outDir = join(process.cwd(), "var", "evidence");
  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, `baseline-${report.taskId}-${Date.now()}.json`);
  writeFileSync(outPath, JSON.stringify(report, null, 2) + "\n");
  console.log(`runs=${report.runs} pass=${report.decisions.pass} fail=${report.decisions.fail} unverified=${report.decisions.unverified}`);
  console.log(`passRate=${(report.passRate * 100).toFixed(1)}% CI95=[${(report.passRateCI95[0] * 100).toFixed(1)}%, ${(report.passRateCI95[1] * 100).toFixed(1)}%]`);
  console.log(`durationMs min=${report.durationMs.min} mean=${report.durationMs.mean.toFixed(0)} max=${report.durationMs.max}`);
  if (report.costUsd) {
    console.log(`costUsd total=${report.costUsd.total.toFixed(6)} mean=${report.costUsd.mean.toFixed(6)} (trace n=${report.traceRunsCounted}) tokens mean=${report.tokens?.mean.toFixed(0)}`);
  } else {
    console.log("costUsd: n/a (no agent traces extracted)");
  }
  console.log(`report: ${outPath} (${((Date.now() - started) / 1000).toFixed(1)}s)`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
