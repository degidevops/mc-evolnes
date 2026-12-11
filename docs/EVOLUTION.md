# Harness evolution, promotion, code, dan training export

> **Status: draft/deferred.** Isi dokumen ini merencanakan Fase 5–7 (lihat PLAN.md). Tidak ada mekanisme di dokumen ini yang sudah berjalan; jangan perlakukan sebagai spesifikasi yang sedang diimplementasikan sebelum Fase 1–4 terbukti.

## 1. Mutation surface

| Permukaan | Contoh | Risiko awal |
|---|---|---|
| Prompt/policy | Domain instructions, verification/stopping guidance | Rendah–menengah |
| Tool descriptions | Usage guidance, examples, error recovery | Menengah |
| Declarative workflow | Retry, routing, planning, verification graph | Menengah |
| Context/retrieval | Scope filters, ranking, token budget | Menengah |
| Skill/memory | Lessons, facts, `SKILL.md`, snapshots | Menengah |
| Runtime parameters | Temperature/max tokens bila didukung provider | Menengah |
| `wasm-pure` modules | Pure parser/ranking/transform dengan ABI sempit | Tinggi; deferred |
| `node-full` code | Non-protected module, npm/native/process/fs | Tertinggi; deferred |

Protected core, model weights, sandbox/security config, gate thresholds, approvals, benchmark/verifier, watchdog, rollback, audit, dan autonomy config tidak dapat dimutasi evolver.

Skill scripts dan benchmark-generated code mengikuti execution policy walaupun mutation utamanya memory/prompt.

## 2. Candidate discipline

Satu kandidat memiliki:

- parent genome dan satu semantic mutation;
- domain/scope dan objective yang dipilih sebelum confirmatory evaluation;
- exact diff/content hashes dan execution profile;
- model/Pi/tool/memory/environment snapshots;
- evaluation/heldout/cost budgets;
- evaluation reports, gate decision, approvals, deployment/audit records;
- rollback target dan post-promotion review packet bila relevan.

Formatting/refactor yang mengubah behavior tetap semantic mutation. Jangan menggabungkan prompt, retrieval, tool, dan parameter changes dalam satu kandidat lalu mengklaim mengetahui penyebab improvement.

State machine lengkap ada di `ARCHITECTURE.md` dan typed union di `SCHEMAS.md`.

## 3. Proposer awal

Gunakan reflective single-step mutation sebelum search mahal:

1. Pilih failure cluster dari train/dev/production replay yang boleh diakses.
2. Bedakan agent, verifier, tool, dan environment failure.
3. Baca trace/evidence yang diizinkan, bukan hidden CoT atau private holdout.
4. Diagnosis satu mekanisme dan usulkan satu perubahan minimal.
5. Prediksi failure mode baru dan negative/transfer tests.
6. Bekukan kandidat sebelum dev screening/heldout.

GEPA menjadi inspirasi reflective proposal/Pareto archive; ia bukan dependency atau kompatibilitas yang sudah dibuktikan. AFlow/MCTS/workflow search dan WASM code evolution adalah draft/deferred sampai single-step mutations menghasilkan verified improvement yang melebihi biayanya.

## 4. Pareto portfolio tanpa champion-shopping

Simpan kandidat dengan trade-off berbeda:

- success/coverage/regression;
- cost/latency/tool use;
- reliability;
- scope/domain;
- safety/over-refusal;
- transfer/negative transfer.

Pareto membership bukan promotion evidence. Specialist hanya aktif pada scope dengan independent confirmatory evidence. Best-of-N selection dicatat dalam multiple-comparison/selection policy; jangan hanya menyimpan winner dan menghapus losers dari analisis.

Shared-core dan domain-local mutations memiliki independent-family requirements berbeda di `EVALUATION.md`.

## 5. Deterministic/statistical gate

Gate menerapkan protected config secara deterministic atas report dan evidence:

1. Integrity, allowed diff, dan protected boundary.
2. Execution isolation atau required human approvals.
3. Safety/capability/policy violations.
4. Verifier/oracle/negative/reset/infrastructure validity.
5. Independent-family, repetitions, domain coverage, dan heldout/cost budgets.
6. Objective: improvement atau non-regression/efficiency.
7. Paired effect, minimum effect/non-inferiority, uncertainty, dan multiple comparisons.
8. Answer coverage, confident-wrong, pass-to-pass, reliability, safety, over-refusal.
9. Cost/latency/resource constraints.
10. Canary/rollback readiness dan complete audit.

Initial thresholds dan statistical methods ada di `EVALUATION.md`; operational rollback ada di `OPERATIONS.md`. Small/noisy evidence menghasilkan `inconclusive`, bukan penurunan standar.

Gate mapping:

- `promote → gate_approved`;
- `reject → rejected`;
- `inconclusive → paused`.

`gate_approved` bukan active. Activation/canary mengikuti execution dan approval policy.

## 6. Code evolution: dua jalur

### Sandbox-enabled full-auto

Entry criteria:

- Backend `node-full` lulus acceptance tests pada target OS/CPU/runtime.
- Candidate dan active worker tetap terisolasi setelah promosi.
- Gate/canary/rollback telah terkalibrasi pada non-code cycles.
- Migration backward-compatible atau undoable.
- Capability admission dan protected process boundary terbukti.

Pipeline:

```text
one code mutation
  → protected diff/capability/dependency checks
  → static/unit/integration/security tests
  → sandboxed build + fresh fail-to-pass/pass-to-pass tests
  → behavioral negatives + hidden-test tampering checks
  → dev/heldout paired evaluation
  → deterministic/statistical gate
  → versioned isolated worker canary
  → active isolated worker
  → asynchronous human post-promotion review
```

Kode tidak pernah hot-loaded ke Pi/control process. Rollback adalah protected pointer swap ke last-known-good worker + migration recovery + sentinel checks.

### Sandbox-disabled human-in-the-loop

- Evolver boleh membuat proposal/diff dan menjalankan static non-executing analysis.
- Build/test menunggu exact-hash execution approval.
- Setelah evaluation, activation/canary/expansion menunggu activation approval sesuai scope.
- `autoExecute=false` dan `autoPromote=false` untuk kode dipaksakan control plane.
- Process separation, scrubbed env, timeout, audit, dan rollback tetap ada, tetapi tidak disebut sandbox terhadap malicious code.
- Tidak ada L5/full-auto code pada mode ini.

Detail konfigurasi dan backend ada di `EXECUTION.md`.

## 7. Stop conditions

Hentikan/tahan evolution cycle bila:

- protected violation atau capability escalation;
- backend unavailable saat sandbox enabled;
- required approval tidak ada/kedaluwarsa;
- verifier/infrastructure invalid;
- evaluation/heldout/cost/time budget habis;
- independent evidence atau uncertainty tidak mencukupi;
- repeated rollbacks/false promotions/approval replay;
- audit/approval/deployment store gagal;
- suspected data leakage atau benchmark contamination.

Evolver tidak dapat menghapus cooldown atau menaikkan budget sendiri.

## 8. Evaluasi evolver itu sendiri

Laporkan:

- proposal acceptance dan verified improvement rate;
- false promotion, missed regression, rollback, dan incident rate;
- proposal→decision→deployment latency;
- model/tool/run cost per candidate dan per independently verified improvement;
- dev/heldout/golden/monitor spend;
- inconclusive rate dan penyebabnya;
- transfer/negative-transfer rate;
- evolutionary stagnation dan benchmark saturation.

Jangan mengoptimalkan jumlah promosi sebagai target. Candidate search berhenti bila marginal verified benefit tidak membenarkan cost/risk.

## 9. Training-data export — deferred specification

Export bukan automatic training pipeline dan tidak mengubah bobot model di repo ini.

### Record families

- **SFT:** verified successful actions/observations/final artifacts; prompt dan output yang diizinkan, bukan hidden CoT.
- **Preference:** winner/loser pada paired tasks dengan evidence dan alasan; wrong-but-fluent tidak otomatis chosen.
- **RL outcome:** reward components dan outcome/evidence refs, bukan satu skor yang menghapus safety/coverage.
- **Failure/repair:** failing trajectory, repair, fail-to-pass dan regression evidence.
- **Abstention:** expected vs capability abstention diberi label berbeda.

### Required metadata

Gunakan `TrainingExportRecord` di `SCHEMAS.md`:

- task/verifier/model/Pi/genome/memory/execution versions;
- source runs/events/revisions dan dedup hash;
- evidence/outcome/preference refs;
- privacy/license/usage-basis labels;
- sanitization/decontamination reports;
- revocation source IDs/status.

### Filtering

- Dedup exact/near-duplicate dan family-aware separation.
- Periksa benchmark n-gram/embedding/content overlap dan public/production provenance.
- Private heldout/golden, secrets, sensitive raw traces, dan unverifiable judge outcomes tidak diekspor default.
- Public benchmark yang dipakai training ditandai contaminated untuk evaluasi berikutnya.
- Source revocation menyebar ke derived exports melalui tombstone/manifest baru.
- Lisensi source/dataset harus diputuskan pemilik; sistem tidak mengarang license grant.

Implementasi export menunggu Fase 0–4 dan format compatibility tests, bukan dibangun sebagai alasan mengumpulkan raw traces lebih awal.
