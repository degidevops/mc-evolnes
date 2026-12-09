# Operasi: canary, watchdog, rollback, dan re-benchmark

## 1. Prinsip

- Bandingkan candidate dengan contemporaneous baseline/control pada periode dan konfigurasi yang sama.
- Gunakan count, domain coverage, dan statistical evidence; persentase traffic saja tidak cukup pada personal agent bervolume rendah.
- Satu canary per component/domain profile secara default; session assignment sticky.
- Fixed-horizon p-value tidak boleh diperiksa berulang setiap tugas. Gunakan fixed windows atau sequential/always-valid methods.
- Drift alarm memicu evaluasi, bukan otomatis menyalahkan deployment terbaru.
- Semua angka di dokumen ini adalah **initial defaults**, disimpan dalam protected config dan dikalibrasi dari false rollback/missed regression.

## 2. Empat tindakan

| Tindakan | Makna |
|---|---|
| `abort_run` | Hentikan run yang loop/melewati budget; belum tentu rollback versi |
| `pause_rollout` | Tahan kandidat pada stage saat ini karena data kurang atau metrik marginal |
| `quarantine_item` | Nonaktifkan satu memory/skill/artifact tanpa rollback seluruh harness |
| `rollback_candidate` | Pulihkan `last_known_good` karena integritas atau regresi yang jelas |

Watchdog berada di protected core dan hanya dapat menahan/mengembalikan versi; ia tidak menyatakan kandidat lebih baik. Offline gate tetap menentukan improvement.

## 3. Kelas sinyal

- **Kelas A — integritas:** protected hash mismatch, guard bypass, path violation, audit failure, prohibited write.
- **Kelas B — perilaku:** candidate crash, tool error spike, repeated no-progress, loop, cost/latency, retrieval anomaly.
- **Kelas C — kualitas:** success/coverage/confident-wrong/reliability/over-refusal pada matched evaluation.

Kelas A dapat ditindak dari satu kejadian. Kelas B membutuhkan deterministic signature atau absolute+relative thresholds. Kelas C membutuhkan sample/uncertainty kecuali ada deterministic sentinel critical yang gagal.

## 4. Initial rollback/abort policy

| Sinyal | Initial default | Tindakan |
|---|---|---|
| Protected hash/guard/path/audit violation | Satu kejadian | Block + rollback/quarantine segera |
| Candidate crash dengan signature sama | 2 kejadian | Rollback candidate |
| Tool call gagal identik tanpa perubahan strategi | 3 berturut-turut dalam satu run | Abort run; pada 2 run, pause candidate |
| Forced verification continuation | Maksimal 2 per run | Abort run + incident |
| Extension-caused tool error rate | Delta ≥10 poin persentase **dan** ≥2× control; ≥50 tool calls per kelompok; 2 windows berturut-turut | Rollback candidate |
| Task success | Turun ≥10 poin persentase dari matched control dan interval 95% menunjukkan regresi | Reject/rollback |
| Coverage | Turun ≥15 poin persentase tanpa peningkatan akurasi yang jelas | Pause/rollback |
| Median cost/latency pada tugas sebanding | >1,5× control dan signifikan tanpa quality gain setara | Pause/reject |
| Hard per-run budget | Budget eksplisit terlampaui | Abort run, bukan otomatis rollback versi |

Angka 3×, 10%, 50 calls, dan lain-lain bukan konstanta ilmiah. Rasio tidak digunakan sendirian karena baseline mendekati nol membuat rasio tidak stabil.

### Quality decision

Evaluasi kualitas dapat mulai diperiksa setelah sekitar 30 tugas yang sebanding, tetapi 30 bukan bukti kecukupan statistik:

```text
PASS         → lanjutkan rollout
REGRESSION   → reject/rollback
INCONCLUSIVE → pause pada canary; kumpulkan evidence
```

Missing verifier/metrics menjadi `unverified` dan dapat menahan rollout. Tidak ada auto-promotion berdasarkan “tidak ada bug yang terlihat”.

## 5. Staged canary untuk kode, prompt, dan workflow

```text
Stage 0 — Offline
  static/sandbox checks + benchmark + oracle/negative controls
  tidak menyentuh sesi produksi

Stage 1 — Early canary
  5% sesi eligible berisiko rendah
  minimal 20 completed candidate tasks + comparable control
  fokus integritas, crash, loop, error

Stage 2 — Expanded canary
  25% sesi eligible
  target 100 completed candidate tasks + comparable control
  fokus success, coverage, reliability, cost, latency, domain balance

Stage 3 — Full rollout
  hanya bila critical metrics lolos dan evidence memadai
```

- Counts adalah titik awal, bukan jaminan power statistik.
- Jika 100 tugas masih inconclusive, tetap canary atau reject sesuai objective; jangan promosikan karena waktu habis.
- Stratifikasi domain/task/risk dan pin model/Pi/tool configuration.
- Early canary tidak mencakup high-risk real-world side effects.
- Baseline adalah `last_known_good` yang berjalan bersamaan, bukan production aggregate lama.
- Warmup boleh dikecualikan dari performance metrics, tetapi **tidak** dari safety/integrity monitoring.
- Incident menyebabkan fallback control secepatnya; penyebab baru ditentukan setelah evidence dikumpulkan.

## 6. Memory/skill rollout

Jangan melakukan traffic split pada shared mutable memory. Gunakan:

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

| Frekuensi | Evaluasi |
|---|---|
| Setiap promosi | Sentinel kecil sekitar 10 deterministic tasks sebelum rollout |
| Setiap 25 production tasks atau setiap hari aktif | Rolling telemetry + sampel monitoring kecil |
| Setiap minggu atau setiap 5 promosi, mana lebih dahulu | Full monitoring regression per domain |
| Sebelum menaikkan autonomy level | Full evaluation + independent golden |
| Setelah drift/incident/perubahan besar | Out-of-schedule evaluation |

Evaluasi luar jadwal juga dipicu oleh perubahan model, Pi, tool/permission, memory schema, task mix, atau dependency yang material.

Golden tidak dipakai harian. Monitoring split mencegah golden menjadi target optimasi berulang. Golden generasi baru harus independen; jangan mengeditnya berdasarkan kandidat lalu menganggapnya holdout yang sama.

## 8. Drift dan slow regression

- Gunakan rolling per-domain metrics, bukan hanya aggregate.
- ADWIN dapat mendeteksi perubahan distribusi pada stream; CUSUM/Page–Hinkley dapat membantu mendeteksi mean shift.
- Alarm memicu matched re-benchmark dan pemeriksaan model/tool/environment/task-mix changes.
- Simpan control telemetry agar drift environment tidak disalahartikan sebagai harness regression.
- Perubahan setelah beberapa promosi membutuhkan attribution analysis; jangan otomatis rollback semua versi.

## 9. Incident runbook

1. **Contain:** abort run, pause rollout, quarantine item, atau rollback candidate sesuai severity.
2. **Preserve:** simpan run/candidate/genome/memory/task/verifier hashes dan evidence.
3. **Restore:** aktifkan last-known-good yang terpisah dari candidate code/state.
4. **Validate:** jalankan sentinel dan pastikan control sehat.
5. **Diagnose:** pisahkan candidate regression dari model/tool/environment drift.
6. **Repair:** buat task/negative control baru melalui benchmark governance; jangan mengubah holdout diam-diam.
7. **Review:** catat root cause, missed signals, false rollback, dan perubahan threshold yang diusulkan.
8. **Re-enable:** naikkan otonomi hanya setelah regression suite dan rollback path lolos.

Repeated rollback atau suspected compromise memicu cooldown dan penurunan autonomy level. Evolver tidak dapat menghapus cooldown sendiri.

## 10. Audit minimum

Setiap transition mencatat actor, action, previous/new version, candidate/genome/memory hashes, policy/threshold version, evidence/report IDs, reason, timestamp, dan incident/review links. Audit append-only dan berada di luar mutation surface.
