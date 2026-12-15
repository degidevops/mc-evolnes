# PLAN — mc-evolnes

## 0. Sasaran dan status

Membangun extension Pi yang meningkatkan harness agent umum secara terukur, membawa pembelajaran lintas project, dan pada fase lanjut mengevolusikan kode non-protected dengan execution controls yang sesuai.

**Status sekarang: Fase 0 selesai (scaffold + protected boundary + tests); Fase 1 trace capture terbukti pada sesi Pi nyata; Fase 2 berjalan — verifier deterministic + replay runner ada; Fase 3 awal (harness scaffold): `src/harness/{types,spec,store,state-machine,canonicalize}.ts` — immutable HarnessSpec (contentHash tanpa id/createdAt), createCandidate (invariant satu mutasi, protected core/executionPolicyRef tidak boleh berubah, objective constraints), content-addressed ArtifactStore (sha256, write-once, verify-on-read), candidate state machine (pure, immutable). Harness = scaffold, bukan gate; evaluator deskriptif ada (`npm run evaluate`); `files-001`, `log-count-001`, `csv-total-001`, `dev-bugfix-intervals`, dan `dev-bugfix-csv-escape` (contoh draft publik) tervalidasi penuh (oracle pass, negative controls fail, 3/3 run agent lulus, `validation.json` passed; dua task bugfix dev baru 2026-12-13, oracle pass, controls fail, agent 3/3 pass @300s; `dev-debug-orders` multi-file 2026-12-15: oracle pass, negative controls fail, agent 3/3 pass (validation.json passed)). Baseline aggregate tooling ada (`src/report/baseline.ts` + `npm run baseline`, `paired-compare`; pass rate + Wilson CI 95% + durasi + cost/token dari trace anak, McNemar exact untuk pasangan diskordan; BUKAN promotion evidence). Evaluator kandidat deskriptif ada; gate fail-closed ada (`npm run gate` — promote hanya dari heldout + improvement + integrity + lineage + state evaluating_heldout; dev/contoh publik tidak bisa promote) (dengan lineage record `--candidate-record` + integrity check) (`npm run evaluate` — kandidat sebagai `--append-system-prompt` delta; laporan paired McNemar; BUKAN gate). Infrastruktur heldout tersegel ada (`src/heldout/`, `npm run heldout:seal|verify|eval`, `docs/HELDOUT.md`, 7 item bugfix sintetik tersegel 2026-12-12 (window, csv, async, lru, env, distribute, paginate) — SUDAH pernah dievaluasi satu kali (2026-12-15, D-059): 7/7 vs 7/7, p=1 — v1 jenuh & one-shot terpakai; kandidat berikutnya butuh item baru. Belum ada task aktif/promotion eligibility, approval aktivasi, atau hasil eksperimen; jangan menganggap capability selain yang terbukti oleh test tersedia.** Contoh benchmark di repository adalah draft publik, bukan active evaluation set.

### North-star outcome

Keberhasilan utama adalah **perbaikan yang terverifikasi dan dapat direplikasi pada konteks berbeda tanpa safety/coverage regression**, dengan biaya yang dapat diaudit—bukan jumlah kandidat atau promosi.

Vertical proof awal yang ingin dicapai:

1. Satu failure dapat direkonstruksi menjadi replay task dengan oracle dan negative controls.
2. Satu perubahan memperbaiki replay tersebut dan pass-to-pass tasks.
3. Pembelajaran yang telah disanitasi membantu pada sedikitnya dua konteks project berbeda tanpa mengangkat detail project asal.
4. Gate menolak kandidat unsafe/flaky/abstain-heavy dan rollback dapat memulihkan last-known-good.

Tidak ada target persentase improvement sebelum baseline noise dan cost diukur.

### Dua mode code automation

- **Sandbox enabled:** code automation hanya aktif bila backend lolos acceptance tests; kode tetap berjalan dalam isolated worker setelah promosi.
- **Sandbox disabled:** non-code automation tetap dapat berjalan, tetapi eksekusi dan aktivasi kode memerlukan human approval yang terikat exact candidate/scope. Tidak ada L5/full-auto code pada mode ini.

Detail di `docs/EXECUTION.md`.

## 0a. Gap analysis terhadap enam kelompok rancangan (2026-12-13)

Audit kondisi implementasi vs rancangan, jujur apa adanya. Status: `ada` = terbukti oleh kode+test; `sebagian` = ada tapi belum lengkap/belum terbukti end-to-end; `belum` = belum ada kode sama sekali. Sebelum menambah kode baru, periksa tabel ini — urutan pengerjaan mengikuti dependensi bukti, bukan kemudahan.

| # | Kelompok | Status | Bukti / yang ada | Yang belum ada |
|---|---|---|---|---|
| 1 | Skill library (simpan & pakai ulang solusi terbukti) | **belum** | — | Tidak ada skill store, loader, manifest, transfer test. Tidak ada satu pun skill yang pernah dipromosikan. |
| 2 | Reflection memory (gagal → diagnosis → perbaikan → replay) | **belum** (format saja) | `TraceEvent` mengenal `reflection_summary` sebagai format di `docs/SCHEMAS.md` | Tidak ada reflection queue, curator, atau store; tidak ada reflection nyata pernah dihasilkan sistem. |
| 3 | Knowledge store (fakta + provenance + expiry) | **belum** | — | Tidak ada fact store, provenance/validity tracking, atau deprecation; yang terdekat hanya redaksi trace. |
| 4 | Evolusi (agent mengusulkan mutasi prompt/urutan/tool) | **sebagian (kerangka)** | `src/harness/` (spec immutable, candidate invariant, state machine, store artifact), `npm run evaluate` (kandidat sebagai `--append-system-prompt` delta), gate fail-closed | Tidak ada proposer (semua kandidat ditulis manual); tidak ada loop evolusi berjalan; belum ada kandidat yang dievaluasi ke heldout. |
| 5 | Verifier + benchmark | **ada (skala sekarang)** | Verifier: exact-match, filesystem-state, composite, `command`; replay runner; 3 task publik tervalidasi; baseline + Wilson CI + McNemar exact; heldout 7 item tersegel (`docs/HELDOUT.md`) | Belum ada run heldout; belum ada bukti end-to-end ("harness v2 > v1"); benchmark masih draft, bukan active evaluation set. |
| 6 | Gerbang promosi + log/audit | **sebagian** | Gate fail-closed (`npm run gate`): hanya heldout + improvement + integrity + lineage + state `evaluating_heldout`; evidence di `var/evidence/`, trace append-only | Tidak ada approval activation, rollback/watchdog deployment, canary; gate belum pernah meloloskan satu pun kandidat; log belum tersambung ke pipeline aktivasi. |

### Urutan roadmap yang disepakati (berdasarkan dependensi bukti)

1. **Bukti ujung-ke-ujung dulu:** satu kandidat nyata dievaluasi ke heldout sekali (`npm run heldout:eval`). **SELESAI 2026-12-15 (D-059)**: `verify-before-finish-v1` → 7/7 vs 7/7, 0 discordant, p=1. heldout v1 (sintetis) terbukti jenuh — tidak dapat membedakan kandidat prompt kecil; v1 KONSUMSI untuk kandidat ini, evaluasi kandidat berikutnya wajib item baru (Track B §6). Gate tetap menolak (improvement=0).
2. **Reflection loop minimal:** dari trace run nyata (terutama yang gagal) → draft reflection terstruktur (signature, diagnosis, remedy, doNotApplyWhen) → replay-verified sebelum jadi lesson. Baru setelah itu reflection store berdiri di atas data nyata.
3. **Skill/knowledge store:** dibangun dari lesson yang lulus replay + transfer antar konteks — bukan spekulatif di depan.
4. **Evolusi otomatis (proposer):** baru masuk akal setelah (1)–(3) menghasilkan sinyal; search mahal (GEPA/AFlow/MCTS) tetap deferred.
5. **Activation/rollback/canary:** dirancang setelah ada kandidat yang lolos gate; sebelum itu adalah scaffolding di atas ketiadaan bukti.

Catatan: urutan ini bukan izin untuk skip Fase 1–3 yang belum tuntas (mis. one-shot heldout belum dijalankan). Tabel di atas adalah sumber kebenaran gap; bila berubah, perbarui di sini.

## 1. Deliverable akhir

- Extension Pi dengan lifecycle hooks, tool guard, run tracing, dan kontrol CLI.
- `HarnessSpec` berversi dengan shared core dan enam domain profiles.
- `MemoryStore` untuk trace, lesson, fact, skill, provenance, retrieval, dan transfer.
- Production evidence pipeline yang mengubah sesi nyata menjadi replay tasks tanpa mengangkat sinyal lemah menjadi verified.
- Task/verifier registry dengan seed portfolio 60 tugas yang dapat diperluas berdasarkan statistical requirements.
- Candidate runner dengan frozen snapshots, execution profiles, paired evaluation, dan approval records.
- Deterministic promotion gate dengan independent-family/uncertainty/cost/heldout-budget constraints.
- Last-known-good deployment, low-volume canary, watchdog, rollback, dan immutable audit.
- Export SFT/preference/RL dengan provenance, decontamination, privacy/license labels, dan revocation.

## 2. Fase implementasi

### Fase 0 — Fondasi, capability probe, dan protected boundary

**Pekerjaan**

- Pin versi Pi/Node yang didukung dan periksa hook/API aktual; sediakan lint, test runner, dan CI checks dasar.
- Buat scaffold TypeScript minimal sebagai no-op extension.
- Probe filesystem, process control, SQLite, WASM, network, dan native sandbox per OS/CPU.
- Implementasikan `ExecutionSpec`, capability matrix, sandbox-enabled/disabled config invariants, dan protected config loader.
- Pisahkan Pi adapter dari protected supervisor/runner protocol; kode kandidat tidak dimuat ke proses Pi.
- Buat protected-path manifest, hash verification, tool-call guard, migration/rollback policy, dan audit boundary.
- Dokumentasikan external private benchmark root; jangan menaruh private heldout/golden/monitor di candidate-readable tree.

**Exit criteria**

- No-op extension start/reload/shutdown tanpa mengubah prompt/tool.
- Protected write, config escalation, dan path/symlink traversal dasar ditolak oleh unit test; suite adversarial penuh mengikuti §3.1.
- `sandbox.enabled=true` + backend gagal menyebabkan fail closed; tidak ada silent host fallback.
- `sandbox.enabled=false` memaksa code auto-execute/auto-promote off dan menghasilkan approval states.
- Capability matrix membedakan `declarative`, `wasm-pure`, dan `node-full`; tidak ada klaim dukungan tanpa test.

### Fase 1 — Trace, outcome, dan production evidence

**Pekerjaan**

- Implementasikan `RunEnvelope`, `TraceEvent`, `TaskOutcome`, `Evidence`, execution/approval references, dan redaction filter.
- Integrasikan lifecycle Pi sesuai `PI_INTEGRATION.md`.
- Catat model/Pi/tool/genome/memory/verifier/backend versions, budgets, tokens, latency, tool errors, dan final artifacts.
- Tambahkan per-run continuation guard; initial default maksimal dua verification continuations.
- Simpan trace lokal melalui append-only interface, idempotent outbox, dan replay export.
- Implementasikan evidence ladder: deterministic, executable, human-confirmed, implicit-calibrated, self-reported, unverified.
- Sediakan structured human feedback dan pastikan model tidak dapat memalsukannya.

**Exit criteria**

- Satu baseline task dapat direplay dari initial state dan dibandingkan dengan trace asli.
- Crash/abort tidak menghasilkan pass palsu atau kehilangan finalized tool events.
- Self-report/implicit signal tidak dapat memenuhi promotion evidence sendirian.
- Secret/redaction tests lulus; raw trace tidak masuk curated global memory.

### Fase 2 — Verifier registry, concrete tasks, dan baseline

**Pekerjaan**

- Implementasikan deterministic verifiers lebih dahulu: exact/normalized match, numeric tolerance, structured answer, filesystem/API state, process tests, dan policy assertions.
- Tambahkan narrow rubric judge hanya setelah kalibrasi terhadap sampel manusia.
- Buat oracle runner, negative/wrong-patch/hardcoding controls, reset/teardown, repeatability, dan quarantine.
- Validasi sedikitnya tiga complete task specifications dari execution profiles yang relevan sebelum menulis seluruh seed portfolio.
- Bangun sentinel kecil, lalu kembangkan seed 60 sesuai `BENCHMARK.md`; klasifikasikan deterministic/executable per task, bukan sebagai klaim agregat.
- Simpan train/dev/external di repository sesuai policy; heldout/golden/monitor private di external protected root.
- Jalankan baseline berulang untuk mengukur variance, verifier coverage, production conversion cost, dan independent-family gaps.

**Exit criteria**

- Semua active tasks memiliki oracle pass, negative-control fail, reset, fairness/path-independence, dan verifier version.
- Test yang dapat dieksekusi kandidat disuntikkan fresh oleh trusted runner; test tampering gagal.
- Process tests hanya berjalan melalui backend eligible atau manual approval.
- Baseline report memuat paired units, distributions/intervals, dan cost, bukan hanya satu angka.
- Deterministic count dihitung dari task registry yang sebenarnya.

### Fase 3 — Candidate snapshots, statistical gate, dan rollback

**Pekerjaan**

- Implementasikan immutable `HarnessSpec`, candidate diff/parent/hash, artifact store, dan state machine lengkap.
- Buat evaluator terisolasi dengan split-specific access dan frozen candidate.
- Implementasikan paired binary/continuous analyses, reliability, multiple-comparison policy, independent-family minimum, dan `inconclusive`.
- Tambahkan heldout budget, objective declaration, minimum effect/non-inferiority margins, dan evaluation cost estimator.
- Implementasikan power pre-check (`EV-POWER`), pemisahan klaim targeted/non-inferiority, dan kelas bukti R/D/G (`EVALUATION.md` §3–4).
- Buat deterministic gate dan mapping `promote → gate_approved`, bukan active.
- Implementasikan protected approvals, last-known-good, atomic pointer swap, rollback, dan audit.
- Uji gate dengan kandidat lebih baik, lebih buruk, mahal, abstain-heavy, flaky, unsafe, best-of-N, dan insufficient-sample.

**Exit criteria**

- Satu manual prompt mutation melewati pipeline tanpa automatic learning.
- Small/noisy suite tidak dapat mempromosikan kandidat walaupun point estimate terlihat bagus.
- Cycle `underpowered` tidak dimulai dan tidak memakai heldout budget.
- Bad/flaky/unsafe candidates ditolak; insufficient evidence menghasilkan paused/inconclusive.
- Kandidat tidak dapat mengubah threshold, task, verifier, approval, budget, atau audit history.
- Rollback bekerja setelah interrupted deployment dan stale workers tidak dapat menulis.

### Fase 4 — Reflection, memory, skill, dan transfer

**Pekerjaan**

- Implementasikan scoped memory: session → project → domain → global.
- Buat curator queue, dedup/contradiction handling, sanitasi, provenance, tombstones, dan derived-record revocation.
- Reflection menjadi lesson setelah failure replay berubah menjadi pass tanpa regresi dan efek direplikasi.
- Fact memiliki source/trust/time validity; internet-derived claims tetap candidate sampai diverifikasi.
- Skill membutuhkan repeated verified success dan transfer test; script skill mengikuti execution policy kode.
- Implementasikan hybrid retrieval, scope/trust filters, token cap, utility stats, frozen snapshots, dan untrusted-content boundaries.
- Tambahkan shadow retrieval, scoped A/B, helpful/harmful ablation, negative transfer, dan per-item quarantine.
- Implementasikan production-session → sanitized replay conversion.
- Rancang multi-device sync sebagai curated immutable bundles; jangan membagikan SQLite/raw traces.

**Exit criteria**

- Satu production failure menjadi lesson, replay evidence, scoped promotion, retrieval, dan ablation end-to-end.
- Memory project A tidak muncul di project B tanpa sanitasi, abstraksi, policy, dan transfer evidence.
- Control tetap bersih selama memory A/B; satu item dapat ditarik tanpa rollback harness.
- Auto-promotion low-risk baru aktif setelah false-promotion/poisoning audit.

### Fase 5 — Evolusi prompt, tool policy, declarative workflow, context, dan parameter

**Status: draft/deferred setelah Fase 0–4 terbukti.**

**Pekerjaan**

- Tambahkan reflective proposer berbasis failure clusters dan execution traces.
- Mutasi dimulai dari prompt/policy, tool descriptions, retrieval/workflow deklaratif, context, lalu runtime parameters.
- Satu kandidat mengubah satu semantic unit pada satu domain profile.
- Gunakan Pareto frontier untuk trade-offs tanpa mengaktifkan specialist di luar scope evidence.
- Aktifkan interleaved low-volume canary dan watchdog sesuai `OPERATIONS.md`.
- Tambahkan MCTS/AFlow-like search atau broader WASM code evolution hanya jika single-step mutation memberi sinyal melebihi biayanya.

**Exit criteria**

- Evolver memperbaiki seeded failure pada train/dev tanpa akses private holdout.
- Improvement direplikasi pada heldout yang cukup dan tidak menurunkan regression/coverage.
- Cost per verified improvement dan heldout spend berada dalam budget.
- Rollback berjalan pada incident buatan dan seluruh transisi dapat diaudit.

### Fase 6 — Evolusi kode non-protected

**Status: draft/deferred; bergantung execution backend dan hasil Fase 3–5.**

**Entry criteria untuk full-auto**

- Sandbox enabled dan backend target lulus seluruh adversarial/resource/network/cleanup tests.
- Candidate/active worker tetap terisolasi setelah promosi.
- Gate terkalibrasi melalui banyak siklus non-code dengan false-promotion review.
- Schema/state migration backward-compatible atau undoable.
- Capability admission, last-known-good, watchdog, dan rollback independen terbukti.

**Pekerjaan**

- Batasi mutation surface ke module non-protected dengan manifest dan execution profile.
- Jalankan static/dependency/security checks, unit/integration/behavioral tests, dan sandbox evaluation.
- Deploy versioned worker bundles melalui count-based canary dengan atomic rollback.
- Generate asynchronous post-promotion review packet.
- Pada sandbox-disabled, sediakan proposal/diff/manual test/manual activation saja; tidak ada unattended code execution atau auto-promotion.

**Exit criteria**

- Seeded bug pada non-protected module diperbaiki tanpa protected write.
- Escape, exfiltration, hidden-test tampering, crash loop, approval replay, dan migration failure ditolak/dirollback.
- Reviewer dapat memahami/menarik kandidat tanpa menghentikan control plane.

### Fase 7 — Export untuk SFT/preference/RL

**Status: draft/deferred.**

**Pekerjaan**

- Export verified trajectories, failure/repair pairs, candidate comparisons, abstentions, dan rollback preferences.
- Gunakan versioned record format dengan prompt/actions/observations/evidence, bukan hidden chain-of-thought.
- Sertakan task/verifier/model/harness versions, source consent/privacy/license labels, dedup hash, dan decontamination report.
- Sediakan source revocation dan derived-export deletion/tombstone propagation.

**Exit criteria**

- Dataset dapat direkonstruksi ke sumber dan ditarik jika sumber dicabut.
- Private holdout/golden, secret, sensitive raw data, dan unverifiable judge outcomes tidak diekspor secara default.
- Training/model modification berada di project terpisah; mc-evolnes tidak mengubah bobot model.

## 3. Autonomy ladder

| Level | Perilaku |
|---|---|
| L0 — Observe | Trace dan benchmark; tidak ada perubahan aktif |
| L1 — Recommend | Kandidat/reports dibuat; execution/activation kode manual |
| L2 — Scoped auto | Lesson/fact/skill low-risk pada session/project; script tetap mengikuti execution policy |
| L3 — Harness auto | Prompt/declarative workflow/parameters low-risk melalui gate dan canary |
| L4 — Transfer auto | Domain/global memory dengan transfer test dan scoped A/B |
| L5 — Code auto | Hanya sandbox-enabled: kode non-protected dalam isolated worker melalui gate, canary, rollback, dan async review |

Level dapat berbeda per domain dan jenis mutasi. Sandbox-disabled code tetap L1 walaupun test telah dijalankan dengan approval. Naik level membutuhkan evaluation dan governance, bukan hanya lamanya sistem berjalan.

### 3.1 Gating security test per autonomy level

| Level | Test minimum sebelum level diaktifkan |
|---|---|
| L0–L2 | Unit test: guard path/symlink dasar, invariant config, redaction, approval terikat hash. Tidak ada klaim isolasi. |
| L3 | L2 + protected write/config escalation, approval replay, rollback saat deployment terputus, stale worker, kegagalan audit/approval store. |
| L4 | L3 + memory poisoning, kebocoran lintas project, malicious sync bundle, ekstraksi jawaban benchmark. |
| L5 | L4 + seluruh acceptance test backend (`EXECUTION.md` §10) dan `SECURITY.md` §13 penuh. |

Suite ini tidak menghambat vertical slice pertama. Naik level tanpa suite yang bersangkutan tidak diizinkan.

## 4. Vertical slice pertama

Slice pertama tidak mengeksekusi kode kandidat agar execution boundary dapat dibuktikan terpisah dari statistical gate:

```text
satu deterministic filesystem/structured-data task tanpa process execution
  → baseline Pi run pada fixture sementara
  → trace + outcome + redaction
  → oracle + negative controls + reset
  → satu manual prompt candidate
  → paired dev evaluation
  → gate report saja (L1)
  → rollback simulation
```

`benchmarks/examples/files-001/` (dan `log-count-001`, `csv-total-001`) adalah pola draft untuk slice ini; ketiganya tervalidasi sebagai contoh publik tetapi belum menjadi active/benchmark task. Coding process-test slice berikutnya hanya berjalan dengan backend eligible atau explicit manual approval.

Tidak ada auto-memory, global transfer, atau code mutation pada vertical slice pertama.

## 5. Checklist berikutnya

- [ ] Buat `package.json`/TypeScript scaffold, lint/test/CI, dan pin Pi/Node runtime.
- [ ] Implementasikan schema awal dari `SCHEMAS.md` dengan compatibility tests.
- [ ] Implementasikan protected config, sandbox mode invariants, manifest, dan guard tests.
- [ ] Implementasikan loader `control/config/protected-defaults.json` dan power pre-check (`EVALUATION.md` §4.1).
- [ ] Buat capability matrix Pi/Node/WASM/native sandbox per OS/CPU.
- [x] Validasi `files-001` dan tambahkan dua complete task examples pada profile berbeda. (Selesai 2026-12-11: `files-001` domain `files`; `log-count-001` + `csv-total-001` domain `data`; semua draft publik, `validation.json` passed. Ditambah 2026-12-13: `dev-bugfix-intervals` + `dev-bugfix-csv-escape` domain `coding`/bugfix, `validation.json` passed, untuk memberi sinyal non-saturasi pada evaluasi kandidat.)
- [ ] Implementasikan trace/outcome/evidence writer dengan redaction.
- [ ] Implementasikan satu production-session → replay conversion.
- [ ] Jalankan vertical slice Fase 0–3 dalam recommendation-only mode.

## 6. Hal yang harus divalidasi, bukan diasumsikan

- API compatibility pada setiap Pi upgrade.
- SQLite/concurrency/recovery dan store migrations pada runtime target.
- Kekuatan backend sandbox serta residual risk manual unsandboxed execution.
- WASM runtime/toolchain support pada setiap OS/CPU yang diklaim.
- Biaya evaluasi berulang, candidate search, production verifier, dan transfer tests.
- Statistical power per objective/domain; seed 60 tidak diasumsikan cukup.
- Verifier false-pass/false-fail dan open-ended judge calibration.
- Privacy/retention/consent untuk trajectory, multi-device sync, dan training export.
- LICENSE untuk source dan setiap exported dataset harus dipilih pemilik project sebelum distribusi yang relevan.
