# PLAN — mc-evolnes

## 0. Sasaran dan status

Membangun extension Pi yang dapat meningkatkan harness agent umum secara otomatis dan terukur, membawa pembelajaran lintas project, serta pada fase akhir mengevolusikan kode non-protected dengan sandbox, canary, rollback, dan review pasca-promosi.

**Status sekarang: Fase 0 / dokumentasi.** Belum ada implementation code atau hasil benchmark.

Urutan dependensinya sengaja konservatif:

```text
spesifikasi + guard
  → trace + outcome
  → verifier + benchmark + baseline
  → gate + snapshot + rollback
  → memory/reflection/skill
  → prompt/tool/workflow evolution
  → code evolution
  → training-data export
```

Jangan membangun self-modifying code sebelum evaluator dan rollback terbukti dapat menolak kandidat buruk.

## 1. Deliverable akhir

- Extension Pi dengan lifecycle hooks, tool guard, run tracing, dan kontrol CLI.
- `HarnessSpec` berversi dengan shared core dan domain profiles.
- `MemoryStore` untuk trace, lesson, fact, skill, provenance, retrieval, dan transfer.
- Task/verifier registry serta private benchmark portfolio awal 60 tugas.
- Candidate runner dengan frozen snapshots, sandbox, repeated evaluation, dan paired comparison.
- Deterministic promotion gate, last-known-good deployment, canary, watchdog, dan rollback.
- Immutable audit trail dan post-promotion code review queue.
- Export SFT/preference/RL yang mengandung provenance dan filtering privacy.

## 2. Fase implementasi

### Fase 0 — Fondasi, capability probe, dan protected boundary

**Pekerjaan**

- Pin versi Pi yang didukung dan periksa signature hook terhadap dokumentasi/API aktual.
- Buat scaffold TypeScript minimal yang dapat dimuat sebagai no-op extension.
- Probe Node runtime, `node:sqlite`, filesystem, process isolation, network controls, dan sandbox options.
- Tetapkan path layout, config loader, schema versioning, dan error policy.
- Buat protected-path manifest, hash verification, dan tool-call guard fail-closed.
- Tulis threat model awal serta migration/rollback policy.
- Tambahkan test runner dan CI checks dasar.

**Exit criteria**

- No-op extension dapat start/reload/shutdown tanpa mengubah prompt atau tool.
- Protected write dan path/symlink traversal ditolak oleh test.
- Capability matrix didokumentasikan; fitur yang tidak didukung dinonaktifkan secara eksplisit.
- Tidak ada auto-evolution yang aktif secara default.

### Fase 1 — Trace, run envelope, dan outcome contract

**Pekerjaan**

- Implementasikan `RunEnvelope`, `TraceEvent`, `TaskOutcome`, `Evidence`, dan redaction filter.
- Integrasikan `session_start`, `before_agent_start`, `tool_call`, `tool_execution_end`, `agent_before_settle`, `agent_settled`, dan `session_shutdown`.
- Catat model/Pi/tool/genome/memory/verifier versions, budget, token, latency, tool errors, dan final artifacts.
- Tambahkan per-run continuation guard; initial default maksimal dua verification continuations.
- Simpan trace lokal melalui append-only event interface dan sediakan export replay.
- Pastikan aborted/interrupted run tetap menghasilkan outcome yang jujur.

**Exit criteria**

- Satu baseline task dapat direplay dari initial state dan dibandingkan dengan trace asli.
- Crash/abort tidak menghasilkan `pass` palsu atau kehilangan finalized tool events.
- Secret/redaction tests lulus; raw trace tidak masuk curated global memory.

### Fase 2 — Verifier registry, benchmark, dan baseline

**Pekerjaan**

- Implementasikan deterministic verifiers lebih dahulu: exact/normalized match, numeric tolerance, structured answer, process tests, filesystem state, database/API state, policy assertions.
- Tambahkan narrow rubric judge hanya setelah ada kalibrasi terhadap sampel manusia.
- Buat task lifecycle, oracle runner, negative controls, reset/teardown, dan quarantine mekanism.
- Bangun sentinel suite kecil untuk development, lalu lengkapi portfolio awal sesuai `docs/BENCHMARK.md`.
- Buat family-disjoint `train/dev/heldout/golden/monitor`; simpan public benchmark sebagai `external`.
- Jalankan baseline berulang pada frozen snapshot; initial default tiga repetisi untuk mengestimasi variasi.
- Ukur correctness, answer/coverage, conditional precision, wrong rate, reliability, cost, latency, safety, dan over-refusal per domain.

**Exit criteria**

- Semua active tasks memiliki oracle pass, negative-control fail, reset yang bekerja, dan verifier version.
- Verifier yang flaky/terlalu sempit masuk quarantine dan tidak ikut gate.
- Baseline report memuat distribusi dan interval, bukan hanya satu angka.
- Benchmark/verifier tidak dapat ditulis evolver.

### Fase 3 — Candidate snapshots, evaluation, gate, dan rollback

**Pekerjaan**

- Implementasikan immutable `HarnessSpec`, candidate diff, parent relation, content hash, dan artifact store.
- Buat evaluator terisolasi yang hanya menerima task inputs yang diizinkan per split.
- Jalankan champion dan challenger pada task/environment yang sebanding; gunakan contemporaneous control untuk canary.
- Implementasikan multi-objective/Pareto report, minimum effect, uncertainty, dan `inconclusive`.
- Buat deterministic gate, protected threshold config, `last_known_good`, atomic pointer swap, dan rollback.
- Tambahkan audit log untuk proposal, evaluasi, promosi, penolakan, canary, review, dan rollback.
- Uji gate dengan kandidat yang sengaja lebih baik, lebih buruk, mahal, abstain-heavy, flaky, dan berbahaya.

**Exit criteria**

- Satu manual prompt mutation dapat melewati seluruh pipeline tanpa learning otomatis.
- Bad/flaky/unsafe candidates ditolak; old behavior dapat dipulihkan setelah interrupted deployment.
- Kandidat tidak dapat mengubah threshold, task, verifier, atau audit history.
- Hasil yang tidak cukup data menahan rollout, bukan mempromosikan.

### Fase 4 — Reflection, memory, dan skill learning

**Pekerjaan**

- Implementasikan scoped memory: session → project → domain → global.
- Buat curator queue, deduplication, sanitasi, trust labels, provenance, dan tombstones.
- Reflection menghasilkan kandidat diagnosis/remedy; tidak langsung menjadi instruksi aktif.
- Lesson dipromosikan setelah replay kegagalan menjadi lulus tanpa regresi; fact internet masuk quarantine terlebih dahulu.
- Skill diverifikasi pada lebih dari satu keberhasilan dan transfer test pada konteks berbeda.
- Implementasikan hybrid retrieval dengan domain/scope filter, token cap, utility stats, dan frozen retrieval snapshot.
- Tambahkan shadow retrieval, scoped A/B, helpful/harmful labels, ablation, dan per-item quarantine.

**Exit criteria**

- Satu failure dapat menghasilkan lesson, replay evidence, scoped promotion, retrieval, dan ablation end-to-end.
- Memory dari project A tidak muncul di project B tanpa policy dan transfer evidence.
- Control tetap bersih selama memory A/B; satu item dapat ditarik tanpa rollback harness.
- Auto-promotion low-risk baru diaktifkan setelah false-promotion audit.

### Fase 5 — Evolusi prompt, tool policy, workflow, context, dan parameter

**Pekerjaan**

- Tambahkan reflective proposer berbasis failure clusters dan execution traces.
- Mutasi dimulai dari prompt/policy, lalu tool descriptions, retrieval/workflow, context, dan runtime parameters.
- Satu kandidat hanya mengubah satu semantic unit pada satu domain profile.
- Gunakan Pareto frontier untuk mempertahankan kandidat dengan trade-off berbeda.
- Tambahkan search yang lebih mahal (misalnya MCTS/AFlow-like) hanya jika single-step reflective mutation memberi sinyal yang cukup.
- Aktifkan canary otomatis dan watchdog sesuai `docs/OPERATIONS.md`.

**Exit criteria**

- Evolver dapat memperbaiki seeded failure pada train/dev tanpa akses holdout.
- Improvement direplikasi pada heldout dan tidak menurunkan protected regression/coverage.
- Repeated-run reliability dan cost dilaporkan; rollback berjalan pada incident buatan.
- Keputusan promosi/penolakan dapat diaudit dari diff sampai deployment.

### Fase 6 — Evolusi kode non-protected

**Entry criteria**

- Sandbox nyata dan rollback telah lulus adversarial/resource tests.
- Gate telah terkalibrasi melalui banyak siklus non-kode dengan false-promotion review.
- Schema/state migration memiliki backward compatibility atau undo path.
- Tidak ada protected write yang bergantung pada kerja sama kandidat.

**Pekerjaan**

- Batasi mutation surface ke module non-protected yang dinyatakan dalam manifest.
- Jalankan static checks, unit/integration/behavioral tests, dependency audit, dan sandbox evaluation sebelum scoring.
- Deploy melalui staged canary dengan last-known-good process/code, bukan hot-swap yang tidak dapat dipulihkan.
- Generate post-promotion review packet: diff, alasan, evidence, residual risks, migration, dan rollback.
- Sediakan automatic rollback serta asynchronous review/kill switch di luar candidate code.

**Exit criteria**

- Seeded bug pada module non-protected dapat diperbaiki otomatis tanpa mengubah protected hash.
- Sandbox escape, network exfiltration, protected write, crash loop, dan migration failure ditolak/dirollback.
- Reviewer dapat memahami dan menarik kandidat tanpa menghentikan control plane.

### Fase 7 — Export untuk SFT/preference/RL

**Pekerjaan**

- Export verified successful trajectories, failure/repair pairs, candidate comparisons, abstentions, dan rollback preferences.
- Sertakan task/verifier/model/harness versions, evidence, scope, license/privacy labels, dan dedup hash.
- Pisahkan demonstrasi outcome dari reasoning summary; jangan mengekspor hidden chain-of-thought.
- Sediakan filtering untuk wrong-but-passed, contaminated holdout, sensitive data, dan unverifiable judge outcomes.

**Exit criteria**

- Dataset dapat direkonstruksi ke sumber dan dibuang jika sumber ditarik.
- Tidak ada private holdout/secret yang bocor ke training export secara default.
- Evaluasi model/training berada di project terpisah; mc-evolnes tidak mengubah bobot model.

## 3. Autonomy ladder

| Level | Perilaku |
|---|---|
| L0 — Observe | Trace dan benchmark; tidak ada perubahan aktif |
| L1 — Recommend | Kandidat dan reports dibuat; activation manual |
| L2 — Scoped auto | Lesson/fact/skill low-risk pada session/project |
| L3 — Harness auto | Prompt/workflow/parameters low-risk melalui gate dan canary |
| L4 — Transfer auto | Domain/global memory dengan transfer test dan scoped A/B |
| L5 — Code auto | Kode non-protected melalui sandbox, gate, canary, rollback, dan async review |

Level dapat berbeda per domain dan jenis mutasi. Naik level membutuhkan full evaluation, bukan hanya lamanya sistem berjalan.

## 4. Vertical slice pertama

Implementasi pertama sengaja kecil:

```text
satu deterministic coding task
  → baseline Pi run
  → trace + outcome
  → oracle + negative control
  → satu manual prompt candidate
  → paired dev evaluation
  → reject/promote dalam report saja (L1)
  → rollback simulation
```

Tidak ada auto-memory, global transfer, atau code mutation pada vertical slice ini.

## 5. Checklist berikutnya

- [ ] Buat `package.json`/TypeScript scaffold dan pin runtime.
- [ ] Implementasikan schema awal dari `docs/SCHEMAS.md`.
- [ ] Implementasikan protected manifest dan guard tests.
- [ ] Buat capability matrix Pi/Node/sandbox.
- [ ] Buat satu task end-to-end beserta oracle dan negative control.
- [ ] Implementasikan trace/outcome writer dengan redaction.
- [ ] Jalankan vertical slice Fase 0–3 dalam mode recommendation-only.

## 6. Hal yang harus divalidasi, bukan diasumsikan

- API kompatibilitas pada setiap Pi upgrade.
- SQLite/concurrency/recovery pada runtime target.
- Kekuatan sandbox pada Termux dan environment deployment lain.
- Biaya evaluasi berulang dan anggaran model.
- Verifier coverage untuk open-ended tasks.
- Kebisingan baseline per domain dan sample size yang sebenarnya dibutuhkan.
- Kebijakan privacy/retensi untuk trajectory lintas project.
