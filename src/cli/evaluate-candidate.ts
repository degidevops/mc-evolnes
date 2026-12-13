/**
 * Evaluator kandidat (draft tooling, Fase 3 — deskriptif, BUKAN gate).
 *
 *   node dist/src/cli/evaluate-candidate.js <task.json> <candidate-spec.json> [opsi]
 *   node dist/src/cli/evaluate-candidate.js <glob>       <candidate-spec.json> [opsi]
 *
 * Argumen pertama boleh satu path task.json ATAU pola glob sederhana yang
 * mengembang ke beberapa task.json (karakter *, ?, [] didukung; contoh:
 * 'benchmarks/examples/STAR/task.json' ganti STAR dengan *). Tanpa shell
 * expansion: glob ditangani internal, jadi konsisten di semua shell.
 *
 * Satu task  → laporan lama `candidate-evaluation` (backward compatible).
 * >1 task    → laporan agregat `multi-task-candidate-evaluation` (per-task +
 *              pooled diskordan + McNemar pooled + Wilson CI per task/arm).
 *
 * candidate-spec.json = HarnessSpec TANPA `contentHash` (dihitung ulang +
 * divalidasi di sini). Kandidat diterapkan sebagai '--append-system-prompt' delta.
 *
 * CATATAN: deskriptif saja, satu mesin, model tunggal, n kecil — BUKAN
 * keputusan promosi, BUKAN heldout. `--candidate-record` hanya didukung untuk
 * mode satu task (lineage single-task); pada multi-task ia ditolak.
 */
import { mkdirSync, readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { resolve, join, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { runReplayTask, type ReplayOptions } from "../replay/run.js";
import { defineHarnessSpec } from "../harness/spec.js";
import { renderPromptSections, buildCandidateEvaluationReport } from "../evaluate/report.js";
import { buildEvaluationReport } from "../evaluate/evaluation-report.js";
import { assertCandidateIntegrity, recordEvaluationReport } from "../harness/candidate.js";
import type { Candidate } from "../harness/types.js";
import { pairedCompare } from "../report/paired-compare.js";
import { buildMultiTaskEvaluationReport, type TaskRunPair } from "../report/multi-task.js";

function isGlob(p: string): boolean {
  return /[*?[]/.test(p);
}

/** Kembangkan pola glob sederhana ke daftar file task.json yang ada, terurut. */
export function expandTaskPaths(pattern: string): string[] {
  if (!isGlob(pattern)) return [resolve(pattern)];
  // Pisahkan pada segmen direktori pertama yang mengandung wildcard.
  const abs = resolve(pattern);
  const parts = abs.split(/[\\/]/);
  const wildcardIdx = parts.findIndex((p) => isGlob(p));
  if (wildcardIdx < 0) return [abs];
  const base = parts.slice(0, wildcardIdx).join("/") || "/";
  const rest = parts.slice(wildcardIdx);
  const results: string[] = [];
  const walk = (dir: string, segments: string[]): void => {
    if (segments.length === 0) {
      if (existsSync(dir)) results.push(dir);
      return;
    }
    const [head, ...tail] = segments;
    if (head === undefined) return;
    if (!isGlob(head)) {
      walk(join(dir, head), tail);
      return;
    }
    let entries: string[];
    try {
      entries = readdirSync(dir);
    } catch {
      return;
    }
    const re = new RegExp("^" + head.replace(/[.+^${}()|\\]/g, "\\$&").replace(/\*/g, "[^/]*").replace(/\?/g, "[^/]") + "$");
    for (const e of entries.sort()) {
      if (re.test(e)) walk(join(dir, e), tail);
    }
  };
  walk(base, rest);
  return results;
}

function parseArgs(argv: string[]) {
  const [taskPattern, specPath, ...rest] = argv;
  const opts = {
    runs: 2,
    model: "nvidia/thinkingmachines/inkling-2-small",
    label: undefined as string | undefined,
    candidateRecord: undefined as string | undefined,
    candidateParent: undefined as string | undefined,
  };
  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i];
    if (arg === "--runs") opts.runs = Number(rest[++i]);
    else if (arg === "--model") opts.model = String(rest[++i]);
    else if (arg === "--label") opts.label = String(rest[++i]);
    else if (arg === "--candidate-record") opts.candidateRecord = resolve(String(rest[++i]));
    else if (arg === "--candidate-parent") opts.candidateParent = resolve(String(rest[++i]));
    else throw new Error(`unknown flag: ${arg}`);
  }
  if (!taskPattern || !specPath) throw new Error("usage: evaluate-candidate <task.json|glob> <candidate-spec.json> [--runs N] [--model id] [--label teks] [--candidate-record <candidate.json>] [--candidate-parent <parent-spec.json>]");
  if (!Number.isInteger(opts.runs) || opts.runs < 1) throw new Error("--runs harus integer >= 1");
  return { taskPattern, specPath: resolve(specPath), opts };
}

async function main(): Promise<void> {
  const { taskPattern, specPath, opts } = parseArgs(process.argv.slice(2));
  const taskPaths = expandTaskPaths(taskPattern);
  if (taskPaths.length === 0) throw new Error(`tidak ada task.json yang cocok: ${taskPattern}`);
  if (taskPaths.length > 1 && opts.candidateRecord) {
    throw new Error("--candidate-record hanya didukung untuk mode satu task (lineage single-task)");
  }
  const rawSpec = JSON.parse(readFileSync(specPath, "utf8")) as Record<string, unknown>;
  delete rawSpec.contentHash; // dihitung ulang
  const spec = defineHarnessSpec(rawSpec as never);
  const prompt = renderPromptSections(spec.promptSections);
  if (!prompt.trim()) throw new Error("candidate spec tidak punya promptSections untuk dirender");
  console.log(`[evaluate] candidate ${spec.id} contentHash=${spec.contentHash}`);
  console.log(`[evaluate] prompt delta: ${prompt.length} chars; ${taskPaths.length} task × ${opts.runs} run per arm`);

  const pairs: TaskRunPair[] = [];
  for (const taskPath of taskPaths) {
    const taskId = basename(resolve(taskPath, ".."));
    console.log(`[evaluate] task ${taskId} (${taskPath})`);
    const mkOpts = (label: string, extra: Partial<ReplayOptions> = {}): ReplayOptions =>
      ({ taskPath, mode: "agent", model: opts.model, label, ...extra });
    const baseline = [] as Awaited<ReturnType<typeof runReplayTask>>[];
    const candidate = [] as Awaited<ReturnType<typeof runReplayTask>>[];
    for (let i = 0; i < opts.runs; i += 1) {
      console.log(`[evaluate] ${taskId} baseline ${i + 1}/${opts.runs}...`);
      baseline.push(await runReplayTask(mkOpts("baseline")));
      console.log(`[evaluate] ${taskId} baseline ${i + 1}: ${baseline[i]!.decision}`);
      console.log(`[evaluate] ${taskId} candidate ${i + 1}/${opts.runs}...`);
      candidate.push(await runReplayTask(mkOpts(opts.label ?? "candidate", { appendSystemPrompt: prompt })));
      console.log(`[evaluate] ${taskId} candidate ${i + 1}: ${candidate[i]!.decision}`);
    }
    pairs.push({ taskId, baseline, candidate });
  }

  const outDir = resolve("var", "evidence");
  mkdirSync(outDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");

  if (pairs.length === 1) {
    // Mode lama (satu task) — laporan & perilaku backward compatible.
    const p = pairs[0]!;
    const paired = pairedCompare(p.baseline, p.candidate);
    const report = buildCandidateEvaluationReport({
      candidateContentHash: spec.contentHash,
      candidateSpecId: spec.id,
      model: opts.model,
      runsPerArm: opts.runs,
      paired,
    });
    const evidenceRefs = [...p.baseline, ...p.candidate].map((r) => r.evidencePath).filter((x): x is string => Boolean(x));

    let evalReport: ReturnType<typeof buildEvaluationReport> | undefined;
    if (opts.candidateRecord) {
      const candidate = JSON.parse(readFileSync(opts.candidateRecord, "utf8")) as Candidate;
      const parentSpec = opts.candidateParent
        ? defineHarnessSpec(JSON.parse(readFileSync(opts.candidateParent, "utf8")) as never)
        : undefined;
      assertCandidateIntegrity(candidate, spec, parentSpec);
      evalReport = buildEvaluationReport({ candidate, candidateSpecId: spec.id, paired, evidenceRefs });
      const reportPath = join(outDir, `eval-report-${candidate.id}-${stamp}.json`);
      writeFileSync(reportPath, JSON.stringify(evalReport, null, 2));
      const updated = recordEvaluationReport(candidate, evalReport.id);
      writeFileSync(opts.candidateRecord, JSON.stringify(updated, null, 2));
      console.log(`[evaluate] candidate record diperbarui: ${opts.candidateRecord} (+${evalReport.id}, total ${updated.evaluationReportIds.length})`);
      console.log(`[evaluate] evaluation report: ${reportPath}`);
    }

    const outPath = join(outDir, `evaluation-${spec.id}-${stamp}.json`);
    writeFileSync(outPath, JSON.stringify({ ...report, evidenceRefs, ...(evalReport ? { evaluationReportId: evalReport.id } : {}) }, null, 2));
    console.log(`[evaluate] verdict(deskriptif): ${report.verdict}`);
    console.log(`[evaluate] discordant: baselineOnly=${paired.discordant.baselineOnly} candidateOnly=${paired.discordant.candidateOnly} p=${paired.mcnemarP}`);
    console.log(`[evaluate] report: ${outPath}`);
  } else {
    const report = buildMultiTaskEvaluationReport({
      candidateContentHash: spec.contentHash,
      candidateSpecId: spec.id,
      model: opts.model,
      runsPerArm: opts.runs,
      pairs,
    });
    const outPath = join(outDir, `multi-task-evaluation-${spec.id}-${stamp}.json`);
    writeFileSync(outPath, JSON.stringify(report, null, 2));
    console.log(`[evaluate] overall verdict(deskriptif): ${report.overallVerdict}`);
    console.log(`[evaluate] pooled discordant: baselineOnly=${report.pooled.discordant.baselineOnly} candidateOnly=${report.pooled.discordant.candidateOnly} p=${report.pooled.mcnemarP}`);
    for (const t of report.tasks) {
      console.log(`[evaluate] ${t.taskId}: baseline ${t.paired.baseline.pass}/${t.paired.baseline.runs} candidate ${t.paired.candidate.pass}/${t.paired.candidate.runs} verdict=${t.verdict}`);
    }
    console.log(`[evaluate] report: ${outPath}`);
  }
  console.log("[evaluate] CATATAN: deskriptif saja — BUKAN gate decision, BUKAN bukti korektifitas kandidat.");
}

const invokedDirectly = (() => {
  try {
    return process.argv[1] ? resolve(process.argv[1]) === fileURLToPath(import.meta.url) : true;
  } catch {
    return true;
  }
})();

if (invokedDirectly) {
  main().catch((err) => {
    console.error(`evaluate-candidate: ${(err as Error).message}`);
    process.exitCode = 2;
  });
}
