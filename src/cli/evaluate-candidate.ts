/**
 * Evaluator kandidat (draft tooling, Fase 3 — deskriptif, BUKAN gate).
 *
 *   node dist/src/cli/evaluate-candidate.js <task.json> <candidate-spec.json> [--runs N] [--model id] [--label teks]
 *
 * candidate-spec.json = HarnessSpec TANPA `contentHash` (dihitung ulang + divalidasi
 * di sini). Kandidat diterapkan sebagai '--append-system-prompt' delta.
 *
 * Menulis satu laporan gabungan ke var/evidence/evaluation-*.json; masing-masing run
 * juga menulis evidence replay-nya sendiri. CATATAN: satu task, satu mesin, model
 * tunggal, n kecil — hasil deskriptif, bukan keputusan promosi.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { readFileSync as readFile, writeFileSync as writeFile } from "node:fs";
import { runReplayTask, type ReplayOptions } from "../replay/run.js";
import { defineHarnessSpec } from "../harness/spec.js";
import { renderPromptSections, buildCandidateEvaluationReport } from "../evaluate/report.js";
import { buildEvaluationReport } from "../evaluate/evaluation-report.js";
import { assertCandidateIntegrity, recordEvaluationReport } from "../harness/candidate.js";
import type { Candidate } from "../harness/types.js";
import { pairedCompare } from "../report/paired-compare.js";

function parseArgs(argv: string[]) {
  const [taskPath, specPath, ...rest] = argv;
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
  if (!taskPath || !specPath) throw new Error("usage: evaluate-candidate <task.json> <candidate-spec.json> [--runs N] [--model id] [--label teks] [--candidate-record <candidate.json>] [--candidate-parent <parent-spec.json>]");
  if (!Number.isInteger(opts.runs) || opts.runs < 1) throw new Error("--runs harus integer >= 1");
  return { taskPath: resolve(taskPath), specPath: resolve(specPath), opts };
}

async function main(): Promise<void> {
  const { taskPath, specPath, opts } = parseArgs(process.argv.slice(2));
  const rawSpec = JSON.parse(readFileSync(specPath, "utf8")) as Record<string, unknown>;
  delete rawSpec.contentHash; // dihitung ulang
  const spec = defineHarnessSpec(rawSpec as never);
  const prompt = renderPromptSections(spec.promptSections);
  if (!prompt.trim()) throw new Error("candidate spec tidak punya promptSections untuk dirender");
  console.log(`[evaluate] candidate ${spec.id} contentHash=${spec.contentHash}`);
  console.log(`[evaluate] prompt delta: ${prompt.length} chars; menjalankan ${opts.runs} run per arm...`);

  const mkOpts = (label: string, extra: Partial<ReplayOptions> = {}): ReplayOptions =>
    ({ taskPath, mode: "agent", model: opts.model, label, ...extra });
  const baseline = [] as Awaited<ReturnType<typeof runReplayTask>>[];
  const candidate = [] as Awaited<ReturnType<typeof runReplayTask>>[];
  for (let i = 0; i < opts.runs; i += 1) {
    console.log(`[evaluate] baseline ${i + 1}/${opts.runs}...`);
    baseline.push(await runReplayTask(mkOpts("baseline")));
    console.log(`[evaluate] baseline ${i + 1}: ${baseline[i]!.decision}`);
    console.log(`[evaluate] candidate ${i + 1}/${opts.runs}...`);
    candidate.push(await runReplayTask(mkOpts(opts.label ?? "candidate", { appendSystemPrompt: prompt })));
    console.log(`[evaluate] candidate ${i + 1}: ${candidate[i]!.decision}`);
  }

  const paired = pairedCompare(baseline, candidate);
  const report = buildCandidateEvaluationReport({
    candidateContentHash: spec.contentHash,
    candidateSpecId: spec.id,
    model: opts.model,
    runsPerArm: opts.runs,
    paired,
  });
  const evidenceRefs = [...baseline, ...candidate].map((r) => r.evidencePath).filter((p): p is string => Boolean(p));
  const outDir = resolve("var", "evidence");
  mkdirSync(outDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");

  // Optional: kaitkan hasil ke record kandidat (lineage) — diverifikasi integritasnya dulu.
  let evalReport: ReturnType<typeof buildEvaluationReport> | undefined;
  if (opts.candidateRecord) {
    const candidate = JSON.parse(readFile(opts.candidateRecord, "utf8")) as Candidate;
    const parentSpec = opts.candidateParent
      ? defineHarnessSpec(JSON.parse(readFile(opts.candidateParent, "utf8")) as never)
      : undefined;
    assertCandidateIntegrity(candidate, spec, parentSpec);
    evalReport = buildEvaluationReport({
      candidate,
      candidateSpecId: spec.id,
      paired,
      evidenceRefs,
    });
    const reportPath = join(outDir, `eval-report-${candidate.id}-${stamp}.json`);
    writeFile(reportPath, JSON.stringify(evalReport, null, 2));
    const updated = recordEvaluationReport(candidate, evalReport.id);
    writeFile(opts.candidateRecord, JSON.stringify(updated, null, 2));
    console.log(`[evaluate] candidate record diperbarui: ${opts.candidateRecord} (+${evalReport.id}, total ${updated.evaluationReportIds.length})`);
    console.log(`[evaluate] evaluation report: ${reportPath}`);
  }

  const outPath = join(outDir, `evaluation-${spec.id}-${stamp}.json`);
  writeFileSync(outPath, JSON.stringify({ ...report, evidenceRefs, ...(evalReport ? { evaluationReportId: evalReport.id } : {}) }, null, 2));
  console.log(`[evaluate] verdict(deskriptif): ${report.verdict}`);
  console.log(`[evaluate] discordant: baselineOnly=${paired.discordant.baselineOnly} candidateOnly=${paired.discordant.candidateOnly} p=${paired.mcnemarP}`);
  console.log(`[evaluate] report: ${outPath}`);
  console.log("[evaluate] CATATAN: deskriptif saja — BUKAN gate decision, BUKAN bukti korektifitas kandidat.");
}

main().catch((err) => {
  console.error(`evaluate-candidate: ${(err as Error).message}`);
  process.exitCode = 2;
});
