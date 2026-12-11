/**
 * CLI replay task (draft tooling, Fase 2 / milestone B).
 *
 *   node dist/src/cli/replay-task.js <task.json> oracle
 *   node dist/src/cli/replay-task.js <task.json> controls
 *   node dist/src/cli/replay-task.js <task.json> agent [--model <id>] [--keep]
 *   node dist/src/cli/replay-task.js <task.json> all   [--model <id>]
 *
 * oracle    : verifikasi bahwa oracle/expected artifact LULUS verifier (kalibrasi).
 * controls  : semua negative control HARUS gagal (task valid).
 * agent     : jalankan agent Pi sungguhan terhadap task, lalu verifikasi.
 * all       : oracle + controls + agent.
 *
 * Exit code 0 = semua ekspektasi terpenuhi; 1 = ada yang tidak; 2 = error pemakaian.
 * Tooling ini TIDAK menandai task sebagai validated; itu butuh prosedur validasi penuh.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runReplayTask, type ReplayOptions } from "../replay/run.js";

function parseArgs(argv: string[]) {
  const [taskPath, command, ...rest] = argv;
  const opts: Partial<ReplayOptions> = {};
  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i];
    if (arg === "--model") opts.model = rest[++i];
    else if (arg === "--keep") opts.keepWorkspace = true;
    else if (arg === "--label") opts.label = rest[++i];
    else if (arg === "--evidence-dir") opts.evidenceDir = rest[++i];
    else throw new Error(`unknown flag: ${arg}`);
  }
  if (!taskPath || !command) throw new Error("usage: replay-task <task.json> <oracle|controls|agent|all> [--model id] [--keep]");
  return { taskPath: resolve(taskPath), command, opts };
}

function loadNegativeControlIds(taskPath: string): string[] {
  const raw = JSON.parse(readFileSync(taskPath, "utf8")) as { negativeControls?: Array<{ id: string }> };
  return (raw.negativeControls ?? []).map((c) => c.id);
}

async function main(): Promise<void> {
  const { taskPath, command, opts } = parseArgs(process.argv.slice(2));
  let failures = 0;

  const run = async (mode: ReplayOptions["mode"], extra: Partial<ReplayOptions> = {}, expect?: "pass" | "fail") => {
    const report = await runReplayTask({ taskPath, mode, ...opts, ...extra });
    const line = `[${mode}${extra.controlId ? ":" + extra.controlId : ""}] decision=${report.decision} checks=${report.checks.map((c) => `${c.id}:${c.status}`).join(",")}`;
    console.log(line);
    if (expect && report.decision !== expect) {
      failures += 1;
      console.log(`  !! expected ${expect}`);
    }
    return report;
  };

  if (command === "oracle") {
    await run("oracle", {}, "pass");
  } else if (command === "controls") {
    for (const id of loadNegativeControlIds(taskPath)) {
      await run("negative-control", { controlId: id }, "fail");
    }
  } else if (command === "agent") {
    await run("agent");
  } else if (command === "all") {
    await run("oracle", {}, "pass");
    for (const id of loadNegativeControlIds(taskPath)) {
      await run("negative-control", { controlId: id }, "fail");
    }
    await run("agent");
  } else {
    throw new Error(`unknown command: ${command}`);
  }

  process.exitCode = failures === 0 ? 0 : 1;
}

main().catch((err) => {
  console.error(`replay-task: ${(err as Error).message}`);
  process.exitCode = 2;
});
