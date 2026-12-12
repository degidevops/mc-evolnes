/**
 * Gate decision tool (Fase 3) — memutuskan apakah kandidat boleh naik gate.
 *
 *   node dist/src/cli/gate-candidate.js <evaluation-report.json> \
 *     --candidate-record <candidate.json> --candidate-spec <spec.json> \
 *     [--candidate-parent <parent-spec.json>] [--protected-violations a,b] \
 *     [--apply] [--actor nama]
 *
 * Default = dry-run (tidak menulis apa pun). --apply menulis record kandidat
 * (state transition + gateDecisionIds). Promosi hanya mungkin jika split=heldout;
 * contoh publik/dev tidak pernah bisa mempromosikan kandidat.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineHarnessSpec } from "../harness/spec.js";
import { applyGateDecision, evaluateGate } from "../gate/gate.js";
import type { Candidate } from "../harness/types.js";
import type { EvaluationReport } from "../evaluate/evaluation-report.js";

function parseArgs(argv: string[]) {
  const [reportPath, ...rest] = argv;
  const opts = { record: undefined as string | undefined, spec: undefined as string | undefined, parent: undefined as string | undefined, violations: [] as string[], apply: false, actor: "gate-cli" };
  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i];
    if (arg === "--candidate-record") opts.record = resolve(String(rest[++i]));
    else if (arg === "--candidate-spec") opts.spec = resolve(String(rest[++i]));
    else if (arg === "--candidate-parent") opts.parent = resolve(String(rest[++i]));
    else if (arg === "--protected-violations") opts.violations = String(rest[++i]).split(",").map((s) => s.trim()).filter(Boolean);
    else if (arg === "--apply") opts.apply = true;
    else if (arg === "--actor") opts.actor = String(rest[++i]);
    else throw new Error(`unknown flag: ${arg}`);
  }
  if (!reportPath) throw new Error("usage: gate-candidate <evaluation-report.json> --candidate-record <c.json> --candidate-spec <spec.json> [--candidate-parent p.json] [--protected-violations a,b] [--apply]");
  if (!opts.record) throw new Error("--candidate-record wajib");
  if (!opts.spec) throw new Error("--candidate-spec wajib");
  return { reportPath: resolve(reportPath), opts: { ...opts, record: opts.record, spec: opts.spec } };
}

function main(): void {
  const { reportPath, opts } = parseArgs(process.argv.slice(2));
  const report = JSON.parse(readFileSync(reportPath, "utf8")) as EvaluationReport;
  const candidate = JSON.parse(readFileSync(opts.record, "utf8")) as Candidate;
  const specRaw = JSON.parse(readFileSync(opts.spec, "utf8")) as Record<string, unknown>;
  delete specRaw.contentHash;
  const spec = defineHarnessSpec(specRaw as never);
  const parent = opts.parent
    ? defineHarnessSpec(JSON.parse(readFileSync(opts.parent, "utf8")) as never)
    : undefined;

  const decision = evaluateGate({
    candidate,
    candidateSpec: spec,
    parentSpec: parent,
    report,
    protectedViolations: opts.violations,
  });

  console.log(`gate decision: ${decision.decision.toUpperCase()} (nextState=${decision.nextState ?? "none"})`);
  for (const c of decision.checks) {
    console.log(`  [${c.passed ? "ok " : "FAIL"}] ${c.name}: ${c.detail}`);
  }
  for (const r of decision.reasons) console.log(`  reason: ${r}`);

  if (opts.apply) {
    const updated = applyGateDecision(candidate, decision, opts.actor);
    writeFileSync(opts.record, JSON.stringify(updated, null, 2));
    console.log(`[gate] record ditulis: state=${updated.state} gateDecisionIds=${updated.gateDecisionIds.join(",") || "(none)"}`);
  } else {
    console.log("[gate] dry-run — tidak ada perubahan (tambahkan --apply untuk menulis)");
  }
}

try {
  main();
} catch (err) {
  console.error(`gate-candidate: ${(err as Error).message}`);
  process.exitCode = 2;
}
