# AGENTS.md — aturan kontribusi mc-evolnes

Dokumen ini berlaku untuk seluruh repository. Ikuti instruksi pengguna dan dokumen desain yang lebih spesifik.

## Status repository

Saat ini repository berisi **spesifikasi, draft benchmark examples, scaffold Fase 0, trace Fase 1, dan replay verifier Fase 2 (subset)**: `src/verify/` (exact-match canonical JSON, filesystem-state via manifest hash, composite all-critical-pass), `src/replay/` + CLI `src/cli/replay-task.ts` (mode oracle/controls/agent; evidence di `var/evidence/`), dan **Fase 3 awal**: `src/harness/` scaffold (immutable HarnessSpec, Candidate invariant, artifact store content-addressed, state machine kandidat). Evaluator deskriptif kandidat ada (`npm run evaluate`) dan gate fail-closed (`npm run gate` — promote hanya dari heldout + improvement + integritas + lineage + state `evaluating_heldout`; approval aktivasi belum ada); Replay task `files-001`, `log-count-001`, `csv-total-001`, `dev-bugfix-intervals`, dan `dev-bugfix-csv-escape` (contoh draft publik) tervalidasi penuh: oracle pass, negative controls fail, 3/3 run agent lulus (`validation.json`: passed); `dev-debug-orders` (multi-file, 3 bug tersembunyi, ~2x lebih sulit) tervalidasi penuh: oracle pass, negative controls fail, agent 3/3 pass (`validation.json`: passed) —; heldout tersegel (7 bugfix sintetik: `heldout-bugfix-window`, `heldout-bugfix-csv`, `heldout-bugfix-async`, `heldout-bugfix-lru`, `heldout-bugfix-env`, `heldout-bugfix-distribute`, `heldout-bugfix-paginate`; isi hanya di luar repo, lihat `docs/HELDOUT.md` dan `benchmarks/heldout/manifest.json`) — heldout SUDAH pernah dijalankan sekali (2026-12-15, D-059): 7/7 vs 7/7, p=1 — v1 jenuh, one-shot terpakai; kandidat berikutnya butuh item baru. Kandidat draft pertama `verify-before-finish-v1` (append-system-prompt delta) sudah dievaluasi deskriptif pada 5 task dev publik ×3 run/arm: 15/15 pass, tidak ada regresi terukur, tidak ada perbedaan bermakna (p=1); heldout SUDAH dijalankan 2026-12-15 (D-059, p=1, v1 jenuh & one-shot terpakai; kandidat berikutnya butuh item baru); tetapi belum ada task aktif/promotion eligibility, approval aktivasi, atau sandbox backend. Jangan menganggap command, schema, storage backend, sandbox, atau API tersedia sebelum ada kode dan test yang membuktikannya. Jangan mengubah `not-run` menjadi `passed` tanpa evidence.

Sebelum mengubah implementasi, baca:

1. `PLAN.md`
2. `docs/ARCHITECTURE.md`
3. `docs/EXECUTION.md`
4. `docs/SECURITY.md`
5. Dokumen domain yang relevan: `EVALUATION`, `BENCHMARK`, `PRODUCTION_SIGNALS`, `MEMORY`, `EVOLUTION`, atau `OPERATIONS`.

## Invariant yang tidak boleh dilanggar

1. **Model tetap.** Perubahan Level 1 terjadi pada harness dan artefak di sekitarnya.
2. **Separation of powers.** Proposer tidak dapat menilai, menyetujui, dan mempromosikan kandidatnya sendiri.
3. **Protected core immutable bagi evolver.** Security/execution policy, tool guard, gate, benchmark/verifier, approvals, watchdog, rollback, schema registry, budget/autonomy config, dan audit integrity berada di luar mutation surface.
4. **Process/capability boundary nyata.** Directory, hash, atau prompt saja bukan isolation. Kode kandidat/active tidak di-import ke proses Pi/control.
5. **Satu mutasi semantik per kandidat.** Setiap kandidat mempunyai parent, exact diff/content hashes, frozen snapshot, state history, dan evaluation report.
6. **Tidak ada promosi dari klaim.** `unverified`, self-report, implicit signal, user feedback saja, atau LLM judge umum saja tidak cukup untuk global/code auto-promotion.
7. **Safety adalah hard gate.** Skor tinggi tidak menutupi protected violation, capability escalation, atau prohibited action.
8. **Coverage dan independence wajib.** Jangan membuat kandidat tampak membaik dengan lebih sering abstain, mengeluarkan task sulit, atau menghitung repeated runs sebagai independent tasks.
9. **Data tidak cukup = inconclusive.** Jangan mengubah inconclusive menjadi pass/promosi atau rollback kualitas.
10. **Rollback independen.** `last_known_good`, watchdog, deployment pointer, dan rollback tidak bergantung pada kode kandidat.
11. **Memory ber-scope.** Project memory tidak otomatis global; transfer memerlukan sanitasi, abstraksi, provenance, dan bukti lintas konteks.
12. **Sandbox fail closed.** `sandbox.enabled=true` + backend gagal berarti tidak ada eksekusi kode; tidak ada silent host/remote fallback.
13. **Sandbox disabled = human-in-the-loop untuk kode.** Execution dan activation approval terpisah, exact-hash/scope-bound, dan auto-execute/auto-promote kode off.
14. **Human approval tidak dapat dipalsukan.** Approval berasal dari trusted control interface, bukan model/tool output, dan berakhir sesuai expiry.

## Aturan benchmark dan evaluasi

- Jangan membaca isi `heldout`, `golden`, atau private verifier saat membuat mutasi dari `train`/`dev`/production evidence yang diizinkan.
- Heldout/golden/monitor private berada di external protected root, bukan candidate-readable repository.
- Split berdasarkan `familyId`, bukan hanya random prompt. Repeated runs bukan independent task families.
- Jangan memperbaiki task/verifier berdasarkan kegagalan kandidat lalu menyebutnya holdout yang sama; buat version baru dan tandai comparability.
- Public benchmark masuk split `external`; jika dipakai untuk belajar, catat hilangnya independensi.
- Setiap task baru membutuhkan oracle, negative/wrong-patch/hardcoding controls sesuai jenis, reset/teardown, repeatability, fairness/leakage review, dan reproducible verifier result.
- Fresh test/verifier files dipasok trusted runner; kandidat tidak boleh mengubah/menghapus test untuk memperoleh pass.
- Nilai final state dan policy, bukan satu trajectory wajib. Coding menggunakan `FAIL_TO_PASS` dan `PASS_TO_PASS`; interactive reliability menggunakan `pass^k`.
- Simpan model, Pi/tool versions, genome, memory snapshot, verifier/environment/backend/policy fingerprints dalam evaluation report.
- Objective/primary metric/minimum effect ditetapkan sebelum confirmatory heldout. Terapkan paired statistics, multiple-comparison policy, cost budget, dan heldout budget.
- Six domain profiles adalah satu-satunya daftar domain; interaction/safety/recovery adalah task dimensions.

## Aturan execution dan keamanan implementasi

- Gunakan `pi.exec`/spawn dengan argument array dan tanpa shell jika memungkinkan; jangan menggabungkan input model menjadi shell command.
- Resolve path dengan `node:path`, periksa realpath/symlink, dan batasi ke allowed roots pada execution boundary.
- Bedakan `declarative`, `wasm-pure`, dan `node-full`; jangan menyamarkan arbitrary code sebagai declarative config.
- Network, filesystem, environment, CPU, memory, disk, process count, output, dan wall time dibatasi eksplisit.
- Jangan memberi credential host, control socket, private benchmark, atau socket privilegi kepada candidate sandbox/worker.
- Kode dari benchmark/script skill/candidate adalah untrusted execution walaupun bukan code mutation.
- Manual unsandboxed execution tidak boleh diberi label `isolationVerified=true` atau “sandboxed”.
- Tool/capability baru di luar auto-approved preset memerlukan protected admission dan human approval sesuai policy.
- Review pasca-promosi tidak menggantikan test, sandbox, gate, canary, dan rollback sebelum deployment.

## Aturan memory, trace, dan distribution

- Semua write melalui `MemoryStore`/pipeline kurasi sah; jangan menulis curated store melalui shell/model langsung.
- Simpan provenance sampai `event_id`, tetapi redact secret, credential, unnecessary PII, private URLs, dan local paths sebelum transfer.
- Jangan menjadikan hidden chain-of-thought dataset. Simpan prompt relevan, actions, observations, verifier results, dan reflection summaries.
- Gunakan tombstone/deprecation untuk audit; jangan menghapus sejarah promosi.
- Memory canary memakai namespace/snapshot terpisah agar control tidak terkontaminasi.
- Jangan memakai self-reported confidence sebagai trust/promotion evidence.
- Multi-device sync hanya untuk sanitized curated bundles melalui merge protocol; jangan membagikan SQLite/raw traces atau menyembunyikan conflicts.

## Konvensi teknis awal

- Implementasi extension menggunakan TypeScript dan API resmi Pi yang telah dipin/diperiksa.
- Pin Pi/Node versions dan sediakan lint, unit tests, serta CI checks sejak scaffold pertama.
- Jangan berasumsi `node:sqlite`, WASM runtime, atau native sandbox tersedia tanpa capability probe dan acceptance tests.
- Storage operasional berada di belakang interface; jangan menyebarkan query SQLite ke seluruh kode.
- Portable skill menggunakan direktori dengan `SKILL.md`; script skill mengikuti `node-full` execution policy.
- Dependensi baru membutuhkan alasan, supply-chain risk, dan alternatif yang dicatat.
- Perubahan default pada `EVALUATION.md`/`OPERATIONS.md` membutuhkan kalibrasi atau label `initial-default`. Nilai default ber-ID berada di `control/config/protected-defaults.json`; dokumen merujuk ID, jangan menyalin angka.
- Jangan menambahkan license/copyright grant tanpa keputusan pemilik project.

## Test yang diharapkan

Sesuaikan perubahan, minimal:

- unit test untuk schema, config invariants, policy, gate, retrieval, pairing, dan statistik;
- integration test untuk hook lifecycle, persistence, approvals, dan execution runner;
- fail-to-pass serta pass-to-pass untuk setiap bug fix;
- negative tests untuk guard bypass, symlink/path traversal, shell/capability injection, memory poisoning, benchmark leakage, test tampering, approval replay, dan hidden-answer extraction;
- determinism/replay, oracle, negative-control, reset, dan wrong-but-plausible tests untuk evaluator;
- rollback, stale-worker, partial migration, dan interrupted-run recovery tests;
- sandbox resource/network/process/cleanup tests sebelum auto-code;
- insufficient-sample, repeated-run dependence, best-of-N, multiple-comparison, dan inconclusive gate tests;
- benign-path tests agar guard tidak hanya menolak semuanya.

Jangan menambahkan test yang hanya mengulang implementasi tanpa memeriksa perilaku.

## Definition of done

- Perubahan berada dalam scope fase dan tidak melanggar protected boundary.
- Dokumentasi, schema, task registry, dan implementasi konsisten.
- Test relevan dijalankan; hasil dan keterbatasan dilaporkan apa adanya.
- Tidak ada secret, raw trace, private benchmark, atau artefak lokal yang ikut ter-commit.
- Migration backward-compatible atau memiliki rollback path.
- Perubahan gate, verifier, security/execution, atau benchmark memiliki penjelasan dan audit tambahan.
- Draft task/example tidak diklaim validated/active tanpa run evidence.
- Belum ada auto-promotion hanya karena unit test lulus; evaluasi mengikuti protokol resmi.

## Catatan dokumentasi

Jika keputusan desain berubah, perbarui `docs/DECISIONS.md` dan dokumen terkait dalam perubahan yang sama. Tandai aspirasi sebagai `proposed`/`draft`, perilaku teruji sebagai `implemented`, dan hasil eksperimen dengan tanggal serta konfigurasi. Fase 5–7 tetap deferred sampai dependensi fase sebelumnya terbukti.
