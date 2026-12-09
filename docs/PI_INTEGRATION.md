# Integrasi dengan Pi

## 1. Prinsip integrasi

Gunakan API resmi Pi dan pin versi yang telah diuji. Signature hook harus diperiksa ulang saat upgrade; dokumen ini memetakan desain, bukan menggantikan dokumentasi Pi versi runtime.

Jangan menjalankan evaluasi/evolusi berat secara re-entrant di notification hooks. Gunakan persistent queue dan worker yang dimulai setelah session/run aman.

## 2. Lifecycle hooks

| Hook/API | Tanggung jawab mc-evolnes |
|---|---|
| `session_start` | Init stores, restore run/session state, sticky assignment, active snapshot, workers/resources |
| `resources_discover` | Expose hanya active skill/prompt paths sesuai snapshot |
| `before_agent_start` | Route/check domain, freeze effective run config, inject recall dan structured prompt changes |
| `tool_execution_start` | Observe tool call/args untuk tracing; bukan satu-satunya security boundary |
| `tool_call` | Security/policy guard yang dapat block; audit alasan dan candidate version |
| `tool_execution_update` | Optional progress/resource telemetry |
| `tool_execution_end` | Finalized result/error/duration untuk semua call, termasuk blocked/error |
| `message_end`/turn events | Trace projection dan redaction sesuai API yang dipin |
| `agent_before_settle` | Verification reminder/continuation terbatas berdasarkan outcome evidence |
| `agent_settled` | Finalize run/outcome, persist audit, enqueue learning; tidak menganggap `agent_end` sebagai final idle |
| `session_shutdown` | Close resources, flush safe writes, release leases, stop session workers |
| model/settings events | Tandai perubahan yang membuat baseline tidak comparable; jangan mencampur evaluasi |

Aborted run dapat melewati `agent_before_settle` dan tetap menuju `agent_settled`; outcome harus mencatat `aborted`, bukan menunggu verifier continuation selamanya.

## 3. Prompt dan tool configuration

`before_agent_start` dapat mengubah system prompt/options dan inject message. Prefer structured options seperti sections, selected tools, tool guidelines, dan prompt guidelines bila sesuai:

- lebih mudah menyimpan genome diff;
- mengurangi full prompt replacement;
- menjaga prompt/cache behavior lebih terkontrol;
- memudahkan per-domain policy.

Full `systemPrompt`/`forceSystemPrompt` dapat mengganti seluruh prompt dan memengaruhi cache; penggunaannya harus eksplisit dalam genome dan evaluation.

Tool selection/description/permission bukan sekadar teks prompt. Resolved executable tools dan prompt declarations harus dicatat dalam `toolsHash` agar evaluasi benar-benar reproducible.

## 4. Verification continuation

Initial default maksimal **dua** verification continuations per user task/run scope yang ditetapkan implementasi. Guard harus bertahan across retries/compaction sesuai lifecycle dan tidak reset tanpa sengaja pada setiap handler call.

Continuation hanya diminta bila ada actionable missing evidence, bukan refleksi tanpa batas. Loop guard meliputi:

- continuation count;
- repeated identical failed tool calls;
- no-progress detection;
- token/tool/time budgets;
- abort handling.

`agent_settled` bersifat final notification-only dalam lifecycle Pi; jangan meminta continuation dari sana. Queue work yang membutuhkan run baru sesuai aturan host.

## 5. Skill resources

Portable skill menggunakan:

```text
skills/<skill-id>/
├── SKILL.md
├── manifest.json       # mc-evolnes metadata/evidence
├── references/
└── scripts/            # executable risk bila ada
```

Pi menemukan nama/description dan memuat full instructions saat skill digunakan. Karena model dapat gagal memilih skill, evaluation harus membedakan:

- skill tersedia tetapi tidak dipilih;
- skill dipilih tetapi tidak diikuti;
- skill diikuti tetapi outcome gagal;
- retrieval/routing memilih skill yang salah.

`resources_discover` hanya mengekspos versi active untuk snapshot. Candidate skills tidak boleh masuk control resource path.

## 6. Commands dan observability

Command names bersifat proposed sampai implementasi:

| Command | Fungsi |
|---|---|
| `/evolve-status` | Active genome, scope, canary, worker, dan health |
| `/evolve-trace` | Outcome/evidence run terakhir dengan redaction |
| `/evolve-candidates` | Candidate state dan evaluation summaries |
| `/evolve-benchmark` | Menjalankan suite yang diizinkan dalam worker |
| `/evolve-review` | Review packet pasca-promosi |
| `/evolve-pause` | Pause rollout/evolution sesuai protected policy |
| `/evolve-rollback` | Restore last-known-good dengan confirmation/policy |

Command adalah control interface, bukan mekanisme bagi model untuk menaikkan otonomi. Model-facing tools hanya memanggil API read-only atau scoped actions yang diizinkan policy.

## 7. Storage lifecycle

- Buka database/store idempotently pada `session_start` atau saat pertama dibutuhkan.
- Tutup pada `session_shutdown`; reload/new/resume/fork dapat mengganti extension instance.
- Hindari shared connection tanpa transaction/concurrency policy.
- Finalization dan queue memakai idempotency key/outbox.
- Restore in-memory counters/snapshots pada resume; jangan mengandalkan module globals.
- Raw trace dan runtime DB berada di `var/` lokal, bukan curated Git memory.

## 8. Model dan perubahan runtime

Model/provider/parameter changes harus tercatat. Evaluasi candidate tidak boleh mencampur baseline dari model berbeda tanpa desain eksperimen khusus.

Saat Pi upgrade:

1. Bekukan last-known-good.
2. Bandingkan API/hook capability matrix.
3. Jalankan extension lifecycle dan guard integration tests.
4. Jalankan sentinel regression.
5. Baru lanjutkan canary/evolution.

## 9. Capability probe Fase 0

| Capability | Yang harus dibuktikan |
|---|---|
| Pi API | Hook signatures, block behavior, resource discovery, commands, background work |
| Node | Supported version, module format, test runner, SQLite availability/recovery |
| Filesystem | Atomic writes, locks, realpath/symlink behavior, storage paths |
| Process | Spawn tanpa shell, process groups, timeout/cleanup |
| Sandbox | Network/filesystem/resource isolation yang nyata |
| Model metadata | Provider/model/parameter/cost/token availability |
| Persistence | Crash recovery, resume/fork/reload, migrations |

Development probe saat dokumentasi dibuat menemukan Node `v26.14.0`; ini **bukan** keputusan minimum supported runtime atau bukti bahwa semua capability telah diuji.

## 10. Failure behavior di hook

- Guard/security errors: fail closed dan audit.
- Telemetry noncritical errors: degraded mode yang terlihat; jangan mengklaim outcome lengkap.
- Verifier unavailable: `unverified`, tahan promosi.
- Snapshot unavailable: gunakan explicit safe baseline atau hentikan run sesuai policy; jangan mencampur versi diam-diam.
- Queue failure: task tetap dapat selesai dalam observe-only/degraded mode, tetapi learning/promotion tidak berjalan.
- Audit/deployment failure: hentikan transition.
