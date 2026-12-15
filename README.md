# mc-evolnes

Rancangan extension Pi dan protected supervisor untuk **evolusi harness Level 1**: bobot model tidak diubah; yang berkembang adalah memory, skill, prompt, workflow deklaratif, tool policy, parameter runtime, dan—pada fase lanjut—kode non-protected.

> **Status: Fase 3 berjalan (scaffold).** Trace Fase 1, replay runner + verifier (Fase 2), harness scaffold, evaluator deskriptif, dan gate fail-closed sudah ada; `files-001`, `log-count-001`, `csv-total-001`, `dev-bugfix-intervals`, `dev-bugfix-csv-escape` (contoh draft publik) tervalidasi penuh; `dev-debug-orders` (multi-file) oracle pass / negative controls fail, agent belum dijalankan. Heldout tersegel (`docs/HELDOUT.md`) berisi 7 item bugfix sintetis; belum pernah dievaluasi. Detail status terkini: `PLAN.md` §0 dan `AGENTS.md`.

## Tujuan

- Agent umum dengan enam domain profiles, bukan hanya coding agent.
- Pembelajaran berpindah lintas project melalui scope, sanitasi, provenance, dan transfer evidence.
- Otomatis penuh untuk perubahan yang eligible; kode hanya full-auto dengan sandbox backend yang terbukti.
- Produksi nyata menghasilkan evidence melalui lightweight verifiers dan replay, bukan mengandalkan self-report.
- Promosi berbasis independent evidence, evaluasi terisolasi, uncertainty, canary, audit, dan rollback.
- Trajectory terverifikasi dapat diekspor sebagai SFT/preference/RL dengan privacy/license/decontamination controls.

## Enam komponen

1. **Skill library** — prosedur reusable yang lolos repeated verification dan transfer test.
2. **Reflection memory** — diagnosis/remedy yang diuji pada replay dan similar-but-different tasks.
3. **Knowledge store** — fakta berversi dengan provenance, scope, trust, dan masa berlaku.
4. **Harness evolution** — kandidat perubahan pada genome/harness yang immutable.
5. **Verifier dan benchmark** — production evidence, executable/final-state checks, oracle, negative controls, dan paired evaluation.
6. **Promotion gate dan log** — deterministic/statistical gate, approvals, canary, watchdog, rollback, dan audit.

## Arsitektur ringkas

```text
                    PROTECTED SUPERVISOR / CONTROL PLANE
        policy · gate · approvals · deployment · watchdog · rollback
                              │ narrow APIs
              ┌───────────────┴────────────────┐
              │                                │
       ISOLATED EVALUATOR                EVOLUTION PROPOSER
       tasks · verifiers                  one semantic mutation
       oracle · statistics                failure clusters · diffs
              │                                │ proposal only
              ▼                                ▼
USER TASK → PI CLIENT/RUNTIME → DECLARATIVE / WASM / NATIVE WORKER
              │ freeze snapshot → recall → act → verify
              │ trace → outcome → reflection queue → scoped curator
              └─────────────── candidate/evaluation reports ───────→ GATE
```

Learner mengusulkan; evaluator mengukur; gate memutuskan. Protected supervisor, evaluator, dan candidate worker tidak berbagi in-process trust. Kode kandidat/active tidak di-import ke proses Pi.

## Dua mode eksekusi kode

| Mode | Perilaku |
|---|---|
| `sandbox.enabled=true` (default) | Full-auto code hanya jika backend target lulus isolation/resource/network/cleanup tests; backend gagal berarti fail closed. |
| `sandbox.enabled=false` | Non-code automation tetap berjalan; build/test dan aktivasi kode memerlukan human approval per exact candidate/scope; tidak ada L5 code automation. |

Tidak ada silent fallback ke host. Declarative/WASM execution dibedakan dari arbitrary Node/TypeScript. Dukungan native backend dilaporkan per OS/CPU, bukan diasumsikan universal.

## Prinsip utama

- **Outcome sebelum pembelajaran.** Semua run boleh direfleksikan; hanya evidence yang memenuhi syarat mendorong promosi.
- **Satu perubahan semantik per kandidat.** Baseline dan kandidat dibandingkan pada frozen snapshots.
- **Shared core + enam domain profiles.** `coding`, `research`, `data`, `files`, `stateful-api`, `general`; specialist boleh berbeda.
- **Independent evidence, bukan repetisi semu.** Independent task families, paired intervals, minimum effect, dan heldout budget menentukan readiness.
- **Bukan satu skor.** Correctness, answer coverage, reliability, cost, latency, safety, over-refusal, dan regression dilaporkan terpisah.
- **Protected core tidak berevolusi.** Benchmark, gate, security policy, approvals, rollback, dan audit integrity tidak dapat ditulis evolver.
- **Full automation bukan unattended trust.** Evolusi kode membutuhkan sandbox nyata, isolated active worker, canary, rollback, dan async review.
- **Tidak ada silent failure.** `unverified`, insufficient data, dan `inconclusive` tidak dianggap sukses.

## Peta dokumen

| Dokumen | Isi |
|---|---|
| [PLAN.md](PLAN.md) | Fase implementasi, vertical slice, entry/exit criteria, autonomy ladder |
| [AGENTS.md](AGENTS.md) | Aturan wajib bagi coding agent yang mengubah repo |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Control/evaluation/execution planes, storage, state machine |
| [docs/SCHEMAS.md](docs/SCHEMAS.md) | Typed contracts untuk task, evidence, execution, memory, candidate, gate, export |
| [docs/EXECUTION.md](docs/EXECUTION.md) | Sandbox modes, execution profiles, approvals, backend matrix |
| [docs/BENCHMARK.md](docs/BENCHMARK.md) | Seed portfolio 60, verifier registry, anti-cheat, splits, task validation |
| [docs/EVALUATION.md](docs/EVALUATION.md) | Independent units, statistik, gate thresholds, heldout/cost budgets |
| [docs/PRODUCTION_SIGNALS.md](docs/PRODUCTION_SIGNALS.md) | Evidence ladder dan konversi sesi nyata menjadi replay |
| [docs/MEMORY.md](docs/MEMORY.md) | Scope, kurasi, retrieval, transfer, distribution, ablation |
| [docs/EVOLUTION.md](docs/EVOLUTION.md) | Genome, mutation, proposer, gate, code evolution, training export |
| [docs/OPERATIONS.md](docs/OPERATIONS.md) | Low-volume canary, rollback, drift, observability, incident response |
| [docs/SECURITY.md](docs/SECURITY.md) | Threat model, trust boundaries, governance, risk register |
| [docs/PI_INTEGRATION.md](docs/PI_INTEGRATION.md) | Hook/resource API Pi dan version policy |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Keputusan, konsekuensi, rejected alternatives, open decisions |
| [docs/RESEARCH.md](docs/RESEARCH.md) | Referensi penelitian, benchmark, sandbox, dan operasi |
| [control/config/protected-defaults.json](control/config/protected-defaults.json) | Nilai default ber-ID (`EV-*`, `OP-*`, budgets); sumber tunggal, `initial-default` |

## Batas awal

- Tidak mengubah bobot model di repository ini.
- Tidak mengejar self-modification tanpa protected process/capability boundary.
- Tidak mengoptimalkan public leaderboard sebagai tujuan utama.
- Tidak menyimpan secret, hidden chain-of-thought, atau data project lintas scope tanpa sanitasi.
- Tidak mengaktifkan auto-code bila backend memadai tidak tersedia.
- Tidak mengklaim auto-promotion pada seed suite bila independent-family/uncertainty requirements tidak terpenuhi.
- Fase 5–7 adalah draft/deferred sampai vertical slice dan Fase 0–4 terbukti.

Mulai dari [PLAN.md](PLAN.md), lalu baca aturan kontribusi di [AGENTS.md](AGENTS.md).

### Evaluasi kandidat (deskriptif)

```sh
npm run evaluate -- "benchmarks/examples/*/task.json" examples/candidates/verify-before-finish.json --runs 3
```

Satu path task.json → laporan single-task (lama); glob → laporan agregat multi-task dengan Wilson CI per task dan McNemar pooled. Deskriptif saja, bukan gate/promosi.
