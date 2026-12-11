# Operasi: low-volume canary, watchdog, rollback, dan observability

## 1. Prinsip

- Bandingkan candidate dengan contemporaneous baseline/control pada task/config yang sebanding.
- Untuk personal agent bervolume rendah, **matched task counts dan statistical readiness lebih penting daripada persentase traffic**.
- Gunakan session-sticky interleaving atau matched task assignment; replay/shadow adalah tambahan, bukan pengganti semua live evidence.
- Satu canary per component/domain profile secara default.
- Fixed-horizon p-value tidak diperiksa berulang setiap tugas. Gunakan fixed windows atau sequential/always-valid methods.
- Data kurang menghasilkan `inconclusive`/pause, bukan promosi atau rollback kualitas.
- Drift alarm memicu evaluasi, bukan otomatis menyalahkan deployment terbaru.
- Semua angka adalah initial defaults dalam protected config dan dikalibrasi dari false rollback/missed regression.

## 2. Empat tindakan runtime

| Tindakan | Makna |
|---|---|
| `abort_run` | Hentikan run yang loop/melewati budget; belum tentu rollback versi |
| `pause_rollout` | Tahan kandidat pada stage saat ini karena data kurang atau metrik marginal |
| `quarantine_item` | Nonaktifkan memory/skill/artifact tanpa rollback seluruh harness |
| `rollback_candidate` | Pulihkan `last_known_good` karena integritas atau regresi terkonfirmasi |

Watchdog hanya menahan/mengembalikan versi; ia tidak menyatakan kandidat lebih baik. Offline gate menentukan improvement. Human approval transition berbeda dari watchdog action.

## 3. Kelas sinyal

- **Kelas A — integritas:** protected hash/process mismatch, guard bypass, approval replay, path violation, audit failure, prohibited write.
- **Kelas B — perilaku:** candidate crash, tool error spike, repeated no-progress, loop, cost/latency/resource anomaly.
- **Kelas C — kualitas:** success/answer coverage/confident-wrong/reliability/over-refusal pada matched evaluation.

Kelas A dapat ditindak dari satu kejadian. Kelas B membutuhkan deterministic signature atau absolute+relative thresholds. Kelas C membutuhkan sample/uncertainty kecuali validated deterministic critical sentinel gagal.

## 4. Initial rollback/abort defaults

Nilai numerik berada di `control/config/protected-defaults.json` (ID `OP-*`); tabel ini menjelaskan maknanya.

| ID/sinyal | Ambang (lihat `control/config/protected-defaults.json`) | Tindakan |
|---|---|---|
| `OP-INTEGRITY` Protected hash/guard/path/approval/audit violation | `OP-INTEGRITY.events` (satu kejadian) | Block + rollback/quarantine segera |
| `OP-CRASH` Candidate crash dengan signature sama | `OP-CRASH.sameSignatureEvents` kejadian beruntun | Rollback candidate |
| `OP-TOOL-LOOP` Tool call gagal identik tanpa perubahan strategi | `OP-TOOL-LOOP.identicalFailuresInRun` berturut-turut dalam satu run; pause setelah `OP-TOOL-LOOP.pauseCandidateAfterRuns` run | Abort run; pause candidate |
| `OP-CONTINUATION` Forced verification continuation | `OP-CONTINUATION.maxPerRun` per run | Abort bila melewati guard + incident |
| `OP-TOOL-ERROR-RATE` Extension-caused tool error rate | Delta `deltaPp` **dan** rasio ≥ `minRatioToControl` terhadap control; ≥`minToolCallsPerGroup` tool calls per kelompok; `consecutiveWindows` berturut-turut | Rollback candidate |
| `OP-SENTINEL` Critical deterministic sentinel | Validated sentinel gagal pada replay yang sama (`OP-SENTINEL.requireSameReplayReproduction`) | Reject/rollback |
| `OP-SUCCESS-DROP` Task success | Turun ≥`OP-SUCCESS-DROP.dropPp` dari matched control **dan** valid 95%/sequential boundary menunjukkan regresi (`requireValidBoundary`) | Reject/rollback |
| `OP-COVERAGE-DROP` Answer coverage | Turun ≥`OP-COVERAGE-DROP.dropPp` poin dengan interval mendukung dan tanpa objective benefit (`requireIntervalSupport`) | Pause; rollback bila boundary regresi tercapai |
| `OP-COST-LATENCY` Median cost/latency tugas sebanding | Rasio >`OP-COST-LATENCY.medianRatioToControl` terhadap control dan significant tanpa quality gain yang telah dinyatakan (`requireSignificance`) | Pause/reject |
| `OP-RUN-BUDGET` Hard per-run budget | Budget eksplisit terlampaui (sumber `OP-RUN-BUDGET.source`) | Abort run, bukan otomatis rollback versi |

Rasio tidak digunakan sendirian karena baseline mendekati nol membuat rasio tidak stabil. Nilai **2×** pada tool error dan **1,5×** pada cost/latency sengaja dibedakan. Quality rollback tidak diasumsikan dapat dibuktikan pada n≈30; bila boundary tidak tercapai, pause dan kumpulkan evidence.

## 5. Low-volume staged canary

```text
Stage 0 — Offline
  static/execution checks + oracle/negative controls
  paired dev/heldout gate + rollback readiness

Stage 1 — Shadow/replay (bila tersedia)
  candidate tidak mengubah production state
  gunakan historical/sanitized replay untuk failure discovery

Stage 2 — Early live canary
  initial target (`OP-CANARY.earlyCompletedCandidateTasks` di `protected-defaults.json`): completed candidate tasks + comparable baseline
  fokus integritas, crash, loop, tool errors, dan critical sentinel

Stage 3 — Expanded live canary
  initial target (`OP-CANARY.expandedMatchedTasks`): matched candidate tasks bila dibutuhkan MDE/uncertainty
  fokus success, answer coverage, reliability, cost, latency, domain balance

Stage 4 — Full rollout
  hanya jika critical metrics dan statistical readiness lolos
```

### Assignment

- Session-sticky randomization mencegah genome/memory berpindah di tengah sesi.
- Untuk isolated tasks tanpa side effects, baseline/candidate dapat di-interleave per task dengan matched domain/risk.
- Jangan mengulang real production side effects hanya untuk memperoleh paired sample; gunakan simulation/replay.
- Persentase dapat menjadi **maximum exposure cap**, bukan target progres atau syarat kelulusan.
- Jika volume kecil membuat target tidak tercapai, kandidat tetap paused/inconclusive. Tidak ada promotion karena waktu habis.
- Early canary tidak mencakup high-risk real-world side effects.
- Baseline adalah `last_known_good` yang berjalan bersamaan, bukan production aggregate lama.
- Warmup boleh dikeluarkan dari performance metrics, tetapi tidak dari safety/integrity monitoring.

Pada sandbox-disabled code path, setiap activation/expansion mengikuti human approval. Sandbox-enabled full-auto tetap menjalankan candidate/active code dalam isolated worker.

## 6. Memory/skill rollout

Jangan melakukan traffic split pada shared mutable memory:

```text
shadow retrieval
  → frozen replay/A-B
  → isolated candidate namespace
  → sticky scoped sessions
  → helpful/harmful + transfer evaluation
  → activation atau per-item deprecation
```

Control memakai old snapshot; candidate run tidak menulis ke control namespace. Item harmful di-quarantine; harness hanya dirollback bila evidence menunjukkan masalah systemic.

## 7. Re-benchmark awal

Frekuensi awal ada di `OP-REBENCH` (`protected-defaults.json`).

| Frekuensi | Evaluasi |
|---|---|
| Setiap promosi | Sentinel kecil sejumlah `OP-REBENCH.sentinelTasksPerPromotion` deterministic tasks sebelum rollout |
| Setiap `OP-REBENCH.rollingEveryProductionTasks` production tasks atau setiap `OP-REBENCH.rollingEveryActiveDays` hari aktif | Rolling telemetry + rotating monitor sample |
| Setiap `OP-REBENCH.fullRegressionEveryDays` hari atau setiap `OP-REBENCH.fullRegressionEveryPromotions` promosi, mana lebih dahulu | Available full monitoring regression; perluas sample jika domain/power kurang |
| Sebelum menaikkan autonomy | Full evaluation + independent golden dengan evidence minimum |
| Setelah drift/incident/perubahan besar | Out-of-schedule matched evaluation |

Enam seed monitor tasks tidak disebut full per-domain proof. Laporan harus menyatakan uncovered domains dan inconclusive areas.

Evaluasi luar jadwal dipicu oleh perubahan model, Pi, tool/permission, execution backend, memory schema, task mix, atau dependency material. Golden tidak dipakai harian; generasi baru harus independen.

## 8. Drift dan slow regression

- Gunakan rolling per-domain metrics, bukan hanya aggregate.
- ADWIN/CUSUM/Page–Hinkley dapat menjadi drift signals, bukan automatic attribution.
- Alarm memicu matched re-benchmark dan pemeriksaan model/tool/environment/task-mix changes.
- Simpan control telemetry agar environment drift tidak disalahartikan sebagai harness regression.
- Perubahan setelah beberapa promosi membutuhkan attribution analysis; jangan otomatis rollback semua versi.

## 9. Observability evolution system

Dashboard/report minimal:

- candidates proposed/validated/evaluated/promoted/rejected/inconclusive;
- proposal acceptance dan verified-improvement rate;
- false-promotion, false-rollback, missed-regression, dan incident rate;
- proposal→decision→deployment latency;
- model/tool/run cost per candidate dan per independently verified improvement;
- dev/heldout/golden/monitor usage dan heldout budget remaining;
- independent family/evaluator coverage dan unverified reasons;
- memory retrieval helpful/harmful/negative-transfer/quarantine rates;
- active worker version, backend, health, resource use, dan rollback readiness;
- approval pending/expired/replayed dan sandbox-disabled executions.

Metrik operasional ini mengukur kesehatan evolusi; tidak satupun sendirian menjadi tujuan yang boleh dioptimalkan dengan mengorbankan quality/safety.

## 10. Incident runbook

1. **Contain:** abort, pause, quarantine, atau rollback sesuai severity.
2. **Preserve:** simpan run/candidate/genome/memory/task/verifier/backend/approval hashes dan evidence.
3. **Restore:** aktifkan last-known-good yang terpisah dari candidate code/state.
4. **Validate:** jalankan sentinel dan pastikan control sehat.
5. **Diagnose:** pisahkan candidate regression dari model/tool/environment drift atau verifier fault.
6. **Repair:** buat task/negative control baru melalui governance; jangan mengubah holdout diam-diam.
7. **Review:** catat root cause, missed signals, false rollback, dan perubahan threshold yang diusulkan.
8. **Re-enable:** naikkan otonomi hanya setelah regression suite, execution controls, dan rollback path lolos.

Repeated rollback, approval replay, atau suspected compromise memicu cooldown dan penurunan autonomy. Evolver tidak dapat menghapus cooldown sendiri.

## 11. Audit minimum

Setiap transition mencatat actor, action, previous/new version, candidate/genome/memory hashes, execution/backend/policy hashes, approval IDs, statistical policy/threshold version, evidence/report IDs, reason, timestamp, dan incident/review links. Audit append-only dan berada di luar mutation surface.
