/**
 * Evaluasi heldout RESMI (oleh gate / manusia) — bukan untuk development.
 *
 *   node dist/src/cli/heldout-eval.js <candidate-spec.json> [--runs N] [--model id] [--label teks] [--candidate-record c.json] [--candidate-parent parent.json]
 *
 * Prasyarat: `heldout-seal.js verify` sukses (integritas item + kunci).
 * Laporan ditulis ke var/evidence/heldout-eval-*.json dengan split="heldout".
 * Satu kali pakai per kandidat: hasil ini dimasukkan sebagai input Gate (G2).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { runReplayTask, type ReplayOptions } from "../replay/run.js";
import { defineHarnessSpec } from "../harness/spec.js";
import { renderPromptSections } from "../evaluate/report.js";
import { buildEvaluationReport } from "../evaluate/evaluation-report.js";
import { assertCandidateIntegrity, recordEvaluationReport } from "../harness/candidate.js";
import type { Candidate } from "../harness/types.js";
import { pairHeldoutRuns, type ArmObservation } from "../heldout/eval.js";
import { verifySealedStoreDeep, unsealToTemp, MANIFEST_RELPATH } from "../heldout/seal.js";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

interface HeldoutManifest {
  items: Array<{ id: string; sha256: string; sealedAt: string }>;
}

function parseArgs(argv: string[]) {
  const [specPath, ...rest] = argv;
  const opts = {
    runs: 1,
    model: "nvidia/thinkingmachines/inkling-2-small",
    label: undefined as string | undefined,
    candidateRecord: undefined as string | undefined,
    candidateParent: undefined as string | undefined,
  };
  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i]!;
    if (arg === "--runs") opts.runs = Number(rest[++i]);
    else if (arg === "--model") opts.model = String(rest[++i]);
    else if (arg === "--label") opts.label = String(rest[++i]);
    else if (arg === "--candidate-record") opts.candidateRecord = resolve(String(rest[++i]));
    else if (arg === "--candidate-parent") opts.candidateParent = resolve(String(rest[++i]));
    else throw new Error(`unknown flag: ${arg}`);
  }
  if (!specPath) throw new Error("usage: heldout-eval.js <candidate-spec.json> [--runs N] [--model id] [--label teks] [--candidate-record c.json] [--candidate-parent p.json]");
  if (!Number.isInteger(opts.runs) || opts.runs < 1) throw new Error("--runs harus integer >= 1");
  return { specPath: resolve(specPath), opts };
}

async function main(): Promise<void> {
  const { specPath, opts } = parseArgs(process.argv.slice(2));

  // 1) Integritas dulu — fail closed.
  const verify = verifySealedStoreDeep(REPO_ROOT);
  if (!verify.ok) {
    throw new Error(`heldout store gagal verifikasi:\n - ${verify.problems.join("\n - ")}`);
  }
  const manifest = JSON.parse(readFileSync(join(REPO_ROOT, MANIFEST_RELPATH), "utf8")) as HeldoutManifest;
  if (manifest.items.length === 0) throw new Error("manifest heldout kosong — tidak ada yang bisa dievaluasi");

  // 2) Kandidat.
  const rawSpec = JSON.parse(readFileSync(specPath, "utf8")) as Record<string, unknown>;
  delete rawSpec.contentHash;
  const spec = defineHarnessSpec(rawSpec as never);
  const prompt = renderPromptSections(spec.promptSections);
  if (!prompt.trim()) throw new Error("candidate spec tidak punya promptSections untuk dirender");
  console.log(`[heldout-eval] candidate ${spec.id} contentHash=${spec.contentHash}`);
  console.log(`[heldout-eval] ${manifest.items.length} item tersegel; ${opts.runs} run per arm per item`);

  const baselineObs: ArmObservation[] = [];
  const candidateObs: ArmObservation[] = [];
  const evidenceRefs: string[] = [];

  for (const item of manifest.items) {
    const unsealed = unsealToTemp(item.id);
    try {
      const taskPath = join(unsealed.dir, "task.json");
      for (const arm of ["baseline", "candidate"] as const) {
        for (let i = 0; i < opts.runs; i += 1) {
          const mk: ReplayOptions = {
            taskPath,
            mode: "agent",
            model: opts.model,
            label: arm === "baseline" ? "heldout-baseline" : opts.label ?? "heldout-candidate",
            ...(arm === "candidate" ? { appendSystemPrompt: prompt } : {}),
          };
          console.log(`[heldout-eval] ${item.id} ${arm} ${i + 1}/${opts.runs}...`);
          const r = await runReplayTask(mk);
          const obs: ArmObservation = {
            itemId: item.id,
            decision: r.decision,
            ...(r.agentTrace?.costUsd !== undefined ? { costUsd: r.agentTrace.costUsd } : {}),
            ...(r.agent?.durationMs !== undefined ? { durationMs: r.agent.durationMs } : {}),
          };
          (arm === "baseline" ? baselineObs : candidateObs).push(obs);
          if (r.evidencePath) evidenceRefs.push(r.evidencePath);
          console.log(`[heldout-eval] ${item.id} ${arm}: ${r.decision}`);
        }
      }
    } finally {
      unsealed.cleanup();
    }
  }

  const { paired, perItem } = pairHeldoutRuns(baselineObs, candidateObs);
  console.log(`[heldout-eval] discordant: baselineOnly=${paired.discordant.baselineOnly} candidateOnly=${paired.discordant.candidateOnly} p=${paired.mcnemarP}`);

  const outDir = resolve(REPO_ROOT, "var", "evidence");
  mkdirSync(outDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");

  let evalReport: ReturnType<typeof buildEvaluationReport> | undefined;
  if (opts.candidateRecord) {
    const candidate = JSON.parse(readFileSync(opts.candidateRecord, "utf8")) as Candidate;
    const parentSpec = opts.candidateParent
      ? defineHarnessSpec(JSON.parse(readFileSync(opts.candidateParent, "utf8")) as never)
      : undefined;
    assertCandidateIntegrity(candidate, spec, parentSpec);
    evalReport = buildEvaluationReport({ candidate, candidateSpecId: spec.id, paired, evidenceRefs, split: "heldout" });
    const reportPath = join(outDir, `heldout-eval-report-${candidate.id}-${stamp}.json`);
    writeFileSync(reportPath, JSON.stringify(evalReport, null, 2));
    const updated = recordEvaluationReport(candidate, evalReport.id);
    writeFileSync(opts.candidateRecord, JSON.stringify(updated, null, 2));
    console.log(`[heldout-eval] evaluation report (split=heldout): ${reportPath}`);
    console.log(`[heldout-eval] candidate record diperbarui: ${opts.candidateRecord}`);
  }

  const outPath = join(outDir, `heldout-eval-${spec.id}-${stamp}.json`);
  writeFileSync(outPath, JSON.stringify({
    schemaVersion: "1",
    kind: "heldout-evaluation",
    candidateSpecId: spec.id,
    ...(evalReport ? { evaluationReportId: evalReport.id } : {}),
    split: "heldout",
    perItem,
    paired,
    evidenceRefs,
    notes: [
      "SATU KALI PAKAI per kandidat. Jangan pakai hasil ini untuk mengiterasi kandidat.",
      "Isi item tidak dicetak; hanya id + keputusan.",
    ],
    createdAt: new Date().toISOString(),
  }, null, 2));
  console.log(`[heldout-eval] report: ${outPath}`);
  console.log("[heldout-eval] CATATAN: satu kali pakai; BUKAN izin aktivasi. Gate + approval tetap diperlukan.");
}

main().catch((err) => {
  console.error(`heldout-eval: ${(err as Error).message}`);
  process.exitCode = 2;
});
