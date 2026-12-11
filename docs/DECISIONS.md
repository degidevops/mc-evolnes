# Architecture and project decisions

Status: **Accepted** = keputusan pengguna/inti; **Baseline** = keputusan kerja yang dapat direvisi dengan ADR; **Proposed** = menunggu probe/implementasi/evidence.

| ID | Status | Keputusan | Konsekuensi |
|---|---|---|---|
| D-001 | Accepted | Evolusi Level 1; bobot model tidak diubah. | Memory, prompt, skill, workflow, tools, parameters, dan kode non-protected adalah mutation surface. Training export terpisah. |
| D-002 | Accepted | General agent dengan transfer lintas project. | Scope/sanitasi/transfer evidence wajib; local facts tidak otomatis global. |
| D-003 | Accepted | Target full automation mencakup kode **hanya pada sandbox-enabled mode** dengan backend terverifikasi. | Sandbox-disabled tetap dapat proposal/evaluasi manual, tetapi execution/activation kode memerlukan human approval dan tidak mencapai L5. |
| D-004 | Baseline | Enam komponen: skill, reflection, facts, harness evolution, verifier/benchmark, gate/audit. | Semua berada dalam frozen snapshot dan separation of powers. |
| D-005 | Accepted | Enam domain profiles: `coding`, `research`, `data`, `files`, `stateful-api`, `general`. | Satu sumber kebenaran; interaction/safety/recovery adalah task dimensions. |
| D-006 | Baseline | Trace, outcome, dan memory records berbeda. | Semua run dapat direfleksikan; promosi hanya dari evidence yang memenuhi syarat. |
| D-007 | Baseline | Scope `session → project → domain → global`. | Transfer memerlukan abstraksi, privacy controls, dan evaluasi konteks berbeda. |
| D-008 | Accepted | Outcome `pass/fail/abstain/unverified`; aggregate dapat `inconclusive`. | Unverified/data kurang bukan pass/promosi; expected abstain berbeda dari capability abstain. |
| D-009 | Baseline | Satu semantic mutation per kandidat dengan parent/diff/hash. | Attribution, rollback, dan replay lebih dapat dipercaya. |
| D-010 | Baseline | Seed benchmark 60 tasks: 24/24/12 difficulty, target ≥45 deterministic/executable. | Seed bukan sample-size guarantee; count dihitung dari actual task registry dan diperluas bila power kurang. |
| D-011 | Baseline | Seed split 24 train/12 dev/12 heldout/6 golden/6 monitor; public benchmarks `external`. | Family-disjoint; heldout budget; private splits tidak otomatis masuk training export. |
| D-012 | Accepted | Low-volume canary memakai matched counts, sticky/interleaved assignment, dan statistical readiness. | 5%/25% hanya optional exposure caps, bukan target progres atau sample requirement. |
| D-013 | Baseline | Deterministic/executable verifiers lebih dahulu; narrow judge dikalibrasi. | Judge umum/user feedback/self-report bukan satu-satunya global/code promotion evidence. |
| D-014 | Accepted | Protected core tidak berada dalam mutation surface. | Guard policy, evaluator, gate, approvals, sandbox, watchdog, rollback, schemas, dan audit di luar kendali evolver. |
| D-015 | Baseline | TypeScript melalui official Pi API yang dipin/diperiksa. | Version/capability tests pada setiap upgrade; adapter tidak dianggap process security boundary. |
| D-016 | Proposed | Git/content records untuk curated sanitized artifacts; SQLite di belakang storage interfaces. | Raw traces tidak otomatis masuk Git; `node:sqlite` harus di-probe, tidak diasumsikan. |
| D-017 | Proposed | Reflective mutation dengan Pareto portfolio sebagai proposer awal. | GEPA/AFlow/DGM adalah inspirasi, bukan dependency/kompatibilitas yang sudah dibuktikan. |
| D-018 | Accepted | Full-auto code mendapat asynchronous post-promotion review; sandbox-disabled mendapat pre-execution/activation approvals. | Review manusia tidak menggantikan gate/sandbox/canary/rollback; manual approval bukan verdict kualitas. |
| D-019 | Accepted | Config `sandbox.enabled=true` default; disabled adalah pilihan manusia. | Enabled + backend gagal = fail closed; disabled memaksa code auto-execute/auto-promote off. |
| D-020 | Accepted | Thresholds, execution/sandbox policy, budgets, dan autonomy adalah protected config. | Model/evolver tidak dapat menaikkan izin/budget/otonomi sendiri. |
| D-021 | Accepted | Protected supervisor/control plane dipisahkan secara process/capability dari candidate workers. | Directory/package separation saja tidak cukup; candidate tidak di-import ke Pi atau control process. |
| D-022 | Accepted | Tiga execution profiles: `declarative`, `wasm-pure`, `node-full`. | Portable non-code tetap berjalan; WASM bukan drop-in Node; native TS membutuhkan OS backend/manual path. |
| D-023 | Accepted | Dukungan sandbox dinyatakan per OS/CPU/backend berdasarkan acceptance tests. | Tidak ada klaim auto-code universal pada Termux/macOS/Windows tanpa bukti backend. |
| D-024 | Accepted | Production evidence ladder: deterministic/executable/human/implicit/self-report/unverified. | Sesi nyata dapat menjadi replay; sinyal lemah hanya untuk discovery/ranking/reflection. |
| D-025 | Accepted | Gate memakai independent families, paired uncertainty, minimum effect/non-inferiority, multiple comparisons, cost dan heldout budgets. | Small/noisy suite menahan promosi; repeated runs bukan independent tasks. |
| D-026 | Accepted | Heldout/golden/monitor private berada di protected external root/service. | Tidak disimpan di candidate-readable repository; train/dev/examples dipisahkan. |
| D-027 | Proposed | Multi-device sync memakai sanitized immutable curated bundles dan merge/conflict/revocation protocol. | Tidak membagikan SQLite/raw traces; project/session sync off by default. |
| D-028 | Baseline | Detail Fase 5–7 adalah draft/deferred sampai Fase 0–4 terbukti. | Hindari membangun code evolution/training export sebelum vertical slice dan gate bekerja. |
| D-029 | Accepted | Kode `node-full` tetap berada dalam isolated worker setelah automatic promotion. | Deployment menukar versioned worker bundle/pointer; tidak hot-load ke proses Pi. |
| D-030 | Accepted | Tidak ada silent fallback dari sandbox-enabled ke host atau remote unsandboxed execution. | Unsupported/gagal menghasilkan blocked/unverified, bukan eksekusi berisiko diam-diam. |
| D-031 | Accepted | Tiga konteks eksekusi: `production`, `evaluation`, `evolution`. Approval/sandbox policy `EXECUTION.md` berlaku pada `evaluation`/`evolution`; sesi `production` mengikuti izin Pi pengguna dan tool guard. | Sesi produksi boleh terhubung ke proses di mesin host tanpa approval per command; tidak ada klaim isolasi; trace tetap direkam. |
| D-032 | Accepted | Power pre-check, pemisahan klaim (targeted vs non-inferiority vs broad), dan kelas bukti R/D/G; margin berasal dari power dan ceiling kelas, bukan konstanta global. | Menggantikan default +5/−2 poin yang tidak dapat dicapai pada 20–40 family. `underpowered` → cycle tidak dimulai dan heldout budget tidak dipakai. |
| D-033 | Accepted | Suite security test digating per autonomy level, bukan syarat vertical slice. | L0–L2 cukup unit test dasar; L3+ menambah suite sesuai `PLAN.md` §3.1; L5 menuntut acceptance backend penuh. |
| D-034 | Baseline | Panggilan LLM berasal dari runtime Pi di sisi host dengan konfigurasi provider pengguna; worker kandidat tidak menerima credential. Gateway model adalah hardening yang ditunda. | Budget token/biaya per-run tetap ditegakkan runner; evaluasi dapat berjalan tanpa komponen baru. |
| D-035 | Baseline | `control/config/protected-defaults.json` adalah sumber tunggal nilai default ber-ID; dokumen merujuk ID, tidak menyalin angka. | Mengurangi drift antar dokumen; mencakup `EV-*` (EVALUATION) dan `OP-*` (OPERATIONS). |
| D-036 | Accepted | `maxModelCostPerCycle = null` berarti tanpa batas biaya model per cycle (keputusan owner). | Estimator melaporkan biaya tetapi tidak memblokir; batas non-moneter (run, wall time, worker, kandidat/minggu, heldout budget) tetap berlaku; alarm overrun non-blocking; evolver tidak dapat mengubah nilai. |
| D-037 | Accepted | Sumber tunggal untuk semantik schema detail: `docs/SCHEMAS.md` (§1a shared reference types). `canonicalJson` pada `exact-match` berarti RFC 8785 (JCS) atas struktur ter-parse, bukan byte comparison. Contoh publik (`benchmarks/examples/*`) memakai `split: "external"` dan tidak pernah menjadi heldout confirmation atau promotion evidence. `protected-defaults.json` `budgetNotes` menjelaskan komposisi `maxDevRunsPerCycle` (dev+heldout screening) dan pemisahan `maxHeldoutEvaluationsPerCycle` (per cycle) vs `EV-HELDOUT-BUDGET` (per domain per release). | Menghilangkan kontrak implisit yang harus ditebak implementor; mencegah drift angka antar dokumen (selaras D-035). |
| D-038 | Baseline | Scaffold Fase 0 (Dec 2026): TypeScript strict + ESM, Node >=22.19, Pi API dipin 1.9.1; extension `mc-evolnes` bersifat no-op (tanpa register tool/command, tanpa ubah prompt) namun memuat tool-call guard untuk `write`/`edit` di luar workspace dan segmen terproteksi; sandbox policy fail-closed (tidak ada backend → `blocked`; `sandbox.enabled=false` tidak pernah menghasilkan auto-execute/auto-promote); `sandbox.enabled=true` tidak mengklaim isolasi dan selalu menuntut approval terpisah; protected defaults divalidasi invariant saat load (D-035/D-036); protected-path manifest dikosongkan sampai deployment mengisi hash; capability probes jujur (network di-skip tanpa target, sandbox selalu unavailable sampai ada backend terbukti). | Protected boundary Fase 0 terbukti lewat unit test, bukan klaim; klaim sandbox menunggu backend + acceptance tests; `.pi/agents` tidak di-commit (perlu keputusan terpisah bila role ingin dibagikan). |

## Alternatif yang ditolak sebagai default

- Satu champion global untuk semua domain: menyembunyikan specialist trade-offs dan cross-domain regression.
- Node `vm`/worker/permission flags atau Deno permissions sebagai satu-satunya sandbox untuk kode jahat.
- `proot` sebagai security boundary Termux.
- VM/VPS/GitHub Actions sebagai default wajib: resource, biaya, latency, privacy, dan integrasi lokal; remote hanya optional opt-in.
- WASM sebagai runtime seluruh Pi/TypeScript harness: ABI/toolchain tidak cukup umum.
- Persentase traffic sebagai target utama personal agent: volume tidak menjamin sample.
- Satu weighted score/self-report/judge umum sebagai gate tunggal.
- Protected core yang dapat mengubah dirinya sendiri atau berbagi writable store dengan kandidat.

## Open owner decisions

- **LICENSE source code dan lisensi dataset/export** belum dipilih. Jangan mengarang copyright/license grant; harus diputuskan pemilik project sebelum distribusi yang relevan.
- Backend native macOS dan companion Android/Termux belum dipilih untuk implementasi; keduanya bukan komitmen roadmap dekat.
