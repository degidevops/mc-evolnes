/**
 * Agregasi paired McNemar lintas item heldout.
 * Pairing: per item (baseline[i] vs candidate[i] pada item yang sama) —
 * BUKAN startedAt-order. Dipakai oleh CLI heldout-eval.
 */
import { mcnemarExact } from "../stats/binomial.js";
import type { PairedCompareReport, ArmSummary } from "../report/paired-compare.js";

export interface ArmObservation {
  itemId: string;
  decision: "pass" | "fail" | "unverified";
  costUsd?: number;
  durationMs?: number;
}

export interface HeldoutPairResult {
  paired: PairedCompareReport;
  perItem: Array<{ itemId: string; baseline: ArmObservation["decision"]; candidate: ArmObservation["decision"] }>;
}

function summarize(label: string, obs: ArmObservation[]): ArmSummary {
  const counts = { pass: 0, fail: 0, unverified: 0 };
  const costs: number[] = [];
  const durations: number[] = [];
  for (const o of obs) {
    counts[o.decision] += 1;
    if (o.costUsd !== undefined) costs.push(o.costUsd);
    if (o.durationMs !== undefined) durations.push(o.durationMs);
  }
  return {
    label,
    runs: obs.length,
    ...counts,
    ...(costs.length ? { meanCostUsd: costs.reduce((a, b) => a + b, 0) / costs.length } : {}),
    ...(durations.length ? { meanDurationMs: durations.reduce((a, b) => a + b, 0) / durations.length } : {}),
  };
}

export function pairHeldoutRuns(baseline: ArmObservation[], candidate: ArmObservation[]): HeldoutPairResult {
  if (baseline.length === 0 || baseline.length !== candidate.length) {
    throw new Error("heldout: arm baseline/candidate harus punya jumlah run yang sama (1 run per item per arm)");
  }
  const candByItem = new Map(candidate.map((o) => [o.itemId, o]));
  const perItem = baseline.map((b) => {
    const c = candByItem.get(b.itemId);
    if (!c) throw new Error(`heldout: item ${b.itemId} tidak ada di arm candidate`);
    return { itemId: b.itemId, baseline: b.decision, candidate: c.decision };
  });
  let baselineOnly = 0;
  let candidateOnly = 0;
  for (const p of perItem) {
    const bPass = p.baseline === "pass";
    const cPass = p.candidate === "pass";
    if (bPass && !cPass) baselineOnly += 1;
    else if (!bPass && cPass) candidateOnly += 1;
  }
  return {
    paired: {
      schemaVersion: "1",
      kind: "paired-comparison",
      taskId: "heldout-set",
      taskVersion: "sealed",
      baseline: summarize("baseline", baseline),
      candidate: summarize("candidate", candidate),
      discordant: { baselineOnly, candidateOnly },
      mcnemarP: mcnemarExact(baselineOnly, candidateOnly),
      notes: [
        "Pairing per item heldout (bukan startedAt-order).",
        "Laporan heldout: satu kali pakai per kandidat; BUKAN untuk iterasi development.",
        "n kecil; p-value hanya indikatif. Ini screening, bukan bukti final.",
      ],
    },
    perItem,
  };
}
