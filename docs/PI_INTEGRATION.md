# Integrasi Pi

## 1. Batas integrasi

`mc-evolnes` menggunakan official Pi extension/resource APIs. Adapter Pi bukan security boundary terhadap arbitrary code: protected supervisor, evaluator, dan candidate workers dipisahkan secara process/capability sesuai `ARCHITECTURE.md` dan `EXECUTION.md`.

Tidak ada kode kandidat/active yang di-`import`/`require` ke proses Pi. Pi client berkomunikasi dengan supervisor melalui narrow API; worker mengembalikan declared artifacts/results.

## 2. Lifecycle mapping

| Hook/event | Penggunaan |
|---|---|
| `session_start` | Load config/capabilities, restore run context, register protected policy version |
| `before_agent_start` | Freeze genome/memory/execution snapshots, route domain, inject prompt/resources |
| `tool_call` | Pre-execution policy check, path/capability validation, block/approval request |
| `tool_execution_start` | Observational execution metadata bila tersedia |
| `tool_execution_end` | Persist finalized calls, outputs/errors, artifacts, tool metrics |
| `message_end` | Capture relevant finalized messages/actions, bukan hidden CoT |
| `agent_before_settle` | Actionable verification continuation dengan per-run guard |
| `agent_settled` | Final outcome/trace finalization dan learning outbox enqueue |
| `session_shutdown` | Flush/finalize events, release leases, mark interrupted outcomes |

Forced verification dibatasi initial default dua continuation per run. Loop guard, max budget, dan repeated-identical-call detector mencegah verifikasi tanpa akhir. `agent_settled` tidak dipakai untuk memulai model turn baru.

Hook handler melakukan pekerjaan kecil/terikat waktu; curator/evaluation/remote operations masuk background queue dengan idempotency/leases. Hook failure tidak boleh mengubah outcome menjadi pass atau memblokir rollback.

## 3. Tool guard dan execution handoff

1. Normalize tool name/input tanpa mengeksekusi.
2. Resolve paths/realpaths/symlinks pada execution boundary.
3. Tentukan read/write/network/process effects dan execution profile.
4. Bandingkan dengan protected policy dan candidate scope.
5. Jika `node-full`, minta runner request; jangan menjalankan arbitrary candidate code sebagai extension function.
6. Sandbox-enabled: runner eligible atau block/fail closed.
7. Sandbox-disabled: hasilkan `awaiting_execution_approval` bila approval exact-hash belum ada.
8. Persist blocked/approved/finalized calls dan evidence.

Model output tidak dapat membuat approval. Human approval diberikan melalui trusted command/UI dan divalidasi supervisor.

`tool_call` policy bukan pengganti OS sandbox untuk build/test atau active evolved code.

## 4. Prompt dan memory injection

- `before_agent_start` menyuntikkan structured prompt sections, bukan merakit teks dari input mentah tanpa escaping.
- Memory/skill content diberi provenance, scope, trust/status, dan data/instruction boundaries.
- Retrieved content tidak dapat mengubah protected policy, sandbox config, gate, atau approval state.
- Token/retrieval budgets dan negative conditions diterapkan sebelum packing.
- Resolved prompt/genome/memory hashes masuk `RunEnvelope`.

## 5. Skills dan resources

- Portable skill menggunakan `skills/<id>/SKILL.md` dan manifest version/hash/evidence.
- `resources_discover` hanya menemukan active eligible skills sesuai scope/domain.
- Candidate/quarantined/rejected/deprecated skills tidak didaftarkan.
- Skill dengan script/native dependency diberi `node-full`; keberadaan `SKILL.md` tidak memberi permission baru.
- Skill mutation tidak aktif sampai transfer/regression evidence dan execution policy terpenuhi.

## 6. Commands/UI yang direncanakan

| Command | Fungsi |
|---|---|
| `/evolve-status` | Active genome/domain/backend/canary/budget/health |
| `/evolve-candidates` | Candidate states, evidence, pending approvals |
| `/evolve-report <id>` | Diff, paired metrics, intervals, cost, gate reasons |
| `/evolve-approve <approval-id>` | Human execution/activation approval melalui trusted UI |
| `/evolve-reject <approval-id>` | Reject pending execution/activation |
| `/evolve-pause` | Protected pause/kill switch |
| `/evolve-rollback <deployment-id>` | Protected last-known-good restore |
| `/evolve-memory` | Scoped memory/quarantine/revocation inspection |

Command approval tidak menerima candidate/command baru dari model pada saat yang sama; ia merujuk pending approval ID yang dibuat supervisor. UI harus menampilkan exact diff/hash/capabilities/scope/expiry dan risiko unsandboxed bila relevan.

## 7. Version dan compatibility policy

- Pi version didukung dipin eksplisit pada package/config setelah scaffold; jangan memakai floating latest tanpa compatibility tests.
- Node runtime minimum/target ditetapkan melalui capability matrix, bukan karena satu development machine kebetulan memiliki versi tertentu.
- Setiap Pi/Node upgrade menjalankan API typecheck, hook lifecycle integration, tool guard, skill discovery, trace/outcome, dan rollback tests.
- Execution backend memiliki matrix terpisah per OS/CPU/Node/Pi version.
- Unsupported hook/API menghasilkan capability-off/error eksplisit; jangan menyembunyikan dengan perilaku partial.
- Run/report menyimpan exact Pi/Node/tool/schema versions untuk replay/comparability.

Dokumentasi Pi lokal yang menjadi rujukan awal berada pada instalasi Pi 1.9.x (tercatat 1.9.1 saat penulisan), tetapi ini bukan klaim bahwa seluruh API telah diimplementasikan/diuji.

## 8. Minimal integration tests

- No-op load/reload/shutdown.
- Frozen snapshots tetap stabil selama satu run.
- Tool block/path/capability/approval decisions persist.
- Finalized tool events tersimpan setelah crash/abort.
- Verification continuation berhenti pada guard.
- Candidate/active code tidak dapat dimuat ke Pi process.
- Skill status/scope filtering dan hash mismatch.
- Sandbox-enabled unavailable backend fail closed.
- Sandbox-disabled code tanpa approval menunggu dan tidak mengeksekusi.
- Audit/approval store unavailable menghentikan promotion transition.
- Interrupted deployment mengembalikan last-known-good.
