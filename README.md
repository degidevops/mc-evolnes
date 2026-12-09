# mc-evolnes

Rancangan extension Pi untuk **evolusi harness Level 1**: bobot model tidak diubah; yang berkembang adalah memory, skill, prompt, workflow, tool policy, parameter runtime, dan—pada tahap lanjut—kode extension di luar protected core.

> **Status: desain awal.** Belum ada implementation source, benchmark runner, atau evaluator yang berjalan. Angka ambang dan ukuran portfolio di dokumen adalah engineering defaults yang harus dikalibrasi, bukan klaim hasil eksperimen.

## Tujuan

- Agent umum, bukan hanya coding agent.
- Pembelajaran dapat dipindahkan lintas project melalui scope yang eksplisit.
- Otomatis penuh di dalam batas keamanan, termasuk evolusi kode pada fase akhir.
- Semua promosi berbasis bukti, evaluasi terisolasi, canary, audit, dan rollback.
- Trajectory yang terverifikasi dapat diekspor sebagai bahan SFT/preference/RL di masa depan.

## Enam komponen

1. **Skill library** — prosedur reusable yang telah melewati verifikasi dan transfer test.
2. **Reflection memory** — diagnosis kegagalan dan perbaikan yang diuji melalui replay.
3. **Knowledge store** — fakta berversi dengan provenance, scope, trust, dan masa berlaku.
4. **Harness evolution** — kandidat perubahan pada genome/harness yang immutable.
5. **Verifier dan benchmark** — bukti outcome, bukan sekadar penilaian bahasa.
6. **Promotion gate dan log** — gerbang deterministik, canary, watchdog, dan audit.

## Arsitektur ringkas

```text
                         PROTECTED CONTROL PLANE
             policy · verifier registry · gate · watchdog · rollback
                                      │
USER TASK                             │
   │                                  │
   ▼                                  ▼
INNER LOOP                       OUTER LOOP
route domain                     propose one mutation
   → freeze snapshot                → static + sandbox checks
   → recall memory                  → dev/heldout evaluation
   → act with tools                 → deterministic gate
   → verify outcome                 → scoped canary
   → persist trace                  → promote / reject / rollback
   → queue reflection               → post-promotion review
   → candidate memory/skill         → monitor + audit
```

Learner/evolver mengusulkan; evaluator mengukur; gate memutuskan. Tidak ada komponen yang boleh menjadi proposer, judge, dan promoter untuk perubahannya sendiri.

## Prinsip utama

- **Outcome sebelum pembelajaran.** Semua run boleh direfleksikan; hanya outcome terverifikasi yang dapat mendorong promosi.
- **Satu perubahan semantik per kandidat.** Baseline dan kandidat dibandingkan pada snapshot yang beku.
- **Shared core + domain profiles.** Tidak ada satu champion global yang dipaksa unggul untuk semua tugas.
- **Bukan satu skor.** Correctness, coverage, reliability, cost, latency, safety, dan over-refusal dilaporkan terpisah.
- **Protected core tidak berevolusi.** Benchmark, gate, security policy, rollback, dan integrity log tidak dapat ditulis evolver.
- **Full automation bukan unattended trust.** Evolusi kode membutuhkan sandbox nyata, canary, last-known-good, dan review pasca-promosi.
- **Tidak ada silent failure.** `unverified`, data tidak cukup, dan hasil statistik `inconclusive` tidak dianggap sukses.

## Peta dokumen

| Dokumen | Isi |
|---|---|
| [PLAN.md](PLAN.md) | Fase implementasi, entry/exit criteria, dan autonomy ladder |
| [AGENTS.md](AGENTS.md) | Aturan wajib bagi coding agent yang mengubah repo |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Komponen, data plane, state machine, dan layout yang direncanakan |
| [docs/SCHEMAS.md](docs/SCHEMAS.md) | Kontrak task, outcome, memory, candidate, dan evaluation |
| [docs/BENCHMARK.md](docs/BENCHMARK.md) | Portfolio 60 tugas, verifier, split, dan metrik |
| [docs/MEMORY.md](docs/MEMORY.md) | Scope, kurasi, retrieval, transfer, dan ablation |
| [docs/EVOLUTION.md](docs/EVOLUTION.md) | Genome, mutation operators, proposer, gate, dan evolusi kode |
| [docs/OPERATIONS.md](docs/OPERATIONS.md) | Canary, rollback, drift, re-benchmark, dan incident response |
| [docs/SECURITY.md](docs/SECURITY.md) | Threat model, sandbox, protected paths, dan privacy |
| [docs/PI_INTEGRATION.md](docs/PI_INTEGRATION.md) | Pemetaan ke hook dan resource API Pi |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Keputusan desain dan konsekuensinya |
| [docs/RESEARCH.md](docs/RESEARCH.md) | Referensi penelitian dan praktik produksi |

## Batas awal

- Tidak mengubah bobot model di repository ini.
- Tidak mengejar self-modification tanpa protected boundary.
- Tidak mengoptimalkan public leaderboard sebagai tujuan utama.
- Tidak menyimpan secret, hidden chain-of-thought, atau data project lintas scope tanpa sanitasi.
- Tidak mengaktifkan auto-promotion kode jika sandbox yang memadai belum tersedia.

Mulai dari [PLAN.md](PLAN.md), lalu baca aturan kontribusi di [AGENTS.md](AGENTS.md).
