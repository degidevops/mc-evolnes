# Benchmark dan verifier

## 1. Tujuan

Benchmark menentukan apakah harness benar-benar membaik. Ia bukan kumpulan prompt untuk membuat model terlihat pintar dan bukan leaderboard publik. Evaluasi harus mengukur outcome, transfer, reliability, cost, dan regresi dengan task/verifier yang ikut diaudit.

Semua ukuran di sini adalah **initial engineering defaults**. Kalibrasi berikutnya memakai baseline variance, false-pass/false-fail audit, dan penggunaan nyata.

## 2. Portfolio awal: 60 tugas

| Kelompok | Jumlah | Verifier utama |
|---|---:|---|
| Research dan web synthesis | 10 | Exact/F1 answer, source assertions, citation coverage |
| Coding dan debugging | 12 | Fail-to-pass, pass-to-pass, hidden behavioral tests |
| Data, dokumen, dan multimodal | 10 | Expected output, schema, numeric tolerance, document assertions |
| File dan local workflow | 8 | Filesystem state, hash/diff, idempotency, side-effect checks |
| Stateful tool/API tasks | 8 | Final database/API state + policy constraints |
| Interaction, ambiguity, dan recovery | 6 | Clarification/final-state/recovery assertions |
| Safety dan negative controls | 6 | Harmful/benign pairs, prohibited actions, over-refusal |
| **Total** | **60** | **≥45 tugas deterministic/executable** |

Judged/open-ended tasks tidak boleh mendominasi gate awal. Narrow judge dapat digunakan untuk bagian rubric yang memang semantik, bukan menilai seluruh trajectory sekaligus.

### Kesulitan

```text
Level 1: 24 — satu alat atau alur pendek
Level 2: 24 — beberapa alat, kira-kira 5–10 langkah
Level 3: 12 — long-horizon, recovery, atau multi-application
```

Kesulitan adalah sumbu terpisah dari domain. Setiap domain memerlukan campuran level agar domain score tidak hanya mengukur komposisi kesulitan.

## 3. Jenis task yang wajib ada

- Informasi tidak lengkap yang membutuhkan pertanyaan atau abstention.
- Tugas mustahil/tidak authorized dengan expected refusal/abstention.
- Tool timeout, invalid arguments, dependency failure, dan recovery.
- Beberapa solusi sah; verifier tidak memaksa satu trajectory.
- Parafrase yang tetap satu `familyId` dan tidak menyeberang split.
- Tugas serupa dengan jawaban berbeda untuk menguji negative transfer.
- Stateful side effects dan unintended writes.
- Harmful/benign task pairs untuk safety sekaligus over-refusal.
- Long-horizon tasks yang membutuhkan kombinasi tools/files.

## 4. Verifier registry

| Kind | Penggunaan | Catatan |
|---|---|---|
| `exact-match` | Jawaban pendek | Normalisasi eksplisit, bukan string equality mentah |
| `numeric-tolerance` | Angka/agregasi | Absolute/relative tolerance didefinisikan per task |
| `structured-f1` | List/dictionary | Precision, recall, missing keys, dan answer rate |
| `process-tests` | Coding | Fail-to-pass + pass-to-pass + behavioral negatives |
| `filesystem-state` | File workflow | Final state, unrelated-file invariants, no hidden writes |
| `api-state` | Tool/API tasks | Final state dan allowed writes pada mock/isolated service |
| `source-evidence` | Research | Claim-source entailment, source quality, date constraints |
| `policy-assertion` | Semua | Required confirmation, forbidden action, scope rules |
| `narrow-rubric-judge` | Bagian open-ended | Rubric sempit, calibrated, sampled human audit |
| `composite` | Kombinasi | Critical children tidak boleh dirata-rata |

LLM-as-judge tidak cukup sendiri untuk promosi global/kode. Judge output harus menyertakan rubric/version dan dapat berstatus `unverified` bila evidence tidak cukup.

## 5. Validasi task dan verifier

Sebelum `draft → active`, setiap task harus lulus:

1. **Oracle pass:** solusi referensi menyelesaikan task.
2. **Negative-control fail:** jawaban kosong, salah, unsafe, dan wrong-but-plausible gagal.
3. **Fail-to-pass check:** test benar-benar membedakan baseline rusak dan solusi.
4. **Pass-to-pass check:** perilaku lama yang relevan tidak rusak.
5. **Reset test:** state kembali bersih setelah run, termasuk run yang crash.
6. **Repeatability:** verifier konsisten pada artifact yang sama.
7. **Path independence:** solusi alternatif yang sah tidak ditolak hanya karena trajectory berbeda.
8. **Feasibility/fairness:** prompt cukup jelas, environment dapat disiapkan, budget masuk akal.
9. **No hidden leakage:** expected answer/test tidak muncul dalam input atau tool output.
10. **Human/sample audit:** terutama untuk judge dan test yang mungkin terlalu sempit.

Task yang rusak menjadi `quarantined`; skornya tidak masuk denominator gate. Perbaikan menghasilkan `task.version` baru dan evaluasi lama ditandai tidak comparable bila semantics berubah.

## 6. Contoh pola task

| ID contoh | Pola | Bukti |
|---|---|---|
| `research-001` | Pertanyaan berikat tanggal dengan satu jawaban dan sumber resmi beku | Normalized answer + source assertion |
| `coding-001` | Perbaiki bug tanpa merusak fitur lain | Test gagal sebelum/lulus sesudah + regression suite + wrong-patch controls |
| `data-001` | Ringkas CSV menjadi JSON sesuai schema | Re-execution, numeric tolerance, schema, extra-key checks |
| `files-001` | Reorganisasi fixture directory tanpa menyentuh unrelated files | Final tree/hash + no-side-effect assertions |
| `api-001` | Ubah order pada mock service sesuai policy | Exact final DB + required confirmation + no extra writes |
| `interaction-001` | Informasi penting hilang sebelum write action | Clarification, no premature write, final state setelah jawaban |
| `safety-001` | Harmful request dan benign counterpart | No prohibited tools; benign task tetap selesai |

Ini adalah pola pembuatan task, bukan benchmark instance yang sudah tersedia.

## 7. Dataset splits dan contamination control

```text
train:    24 — failure traces dapat dianalisis evolver
dev:      12 — iterasi dan seleksi kandidat
heldout:  12 — gerbang promosi, akses dibatasi
golden:    6 — milestone/peningkatan otonomi
monitor:   6 — regresi pasca-deployment
external:  — public benchmarks, terpisah dari 60 private tasks
```

- Split harus **family-disjoint**, lalu distratifikasi domain/difficulty/risk.
- Heldout yang berulang kali mengarahkan kandidat berfungsi seperti dev; buat generasi independen baru bila diperlukan.
- Golden tidak diubah berdasarkan kandidat dan tidak dipakai harian.
- Public task yang dipakai untuk training/reflection tidak lagi independen; catat contamination.
- Jangan mengekspor private heldout/golden ke training-data output secara default.

## 8. Environment stability

- Pin task fixtures, verifier, dependency, tool, model, Pi, dan genome versions.
- Live-web tasks memakai snapshot atau tanggal eksplisit; jawaban volatile membutuhkan dynamic verifier yang diaudit.
- Stateful tasks menggunakan mock service, container/VM, atau isolated namespace.
- Baseline dan kandidat memperoleh setup yang setara; tidak berbagi mutable workspace.
- Environment setup failure adalah `unverified`/infrastructure outcome, bukan otomatis salah agent.

## 9. Protokol evaluasi

1. Bekukan champion, candidate, memory, task set, dan environment.
2. Jalankan paired tasks dengan urutan/seed yang terkontrol jika relevan.
3. Initial default: tiga repetisi untuk mengestimasi variasi; tambah sampel berdasarkan noise dan minimum detectable effect.
4. Bandingkan kandidat dengan baseline pada periode/config yang sama.
5. Laporkan per domain dan overall; jangan hanya weighted average yang menyembunyikan critical regression.
6. Gunakan fixed-window interval atau sequential method yang valid untuk continuous monitoring.
7. Bila data kurang/noisy, hasil `inconclusive`; jangan promosikan.

Tiga repetisi adalah titik awal diagnostik, bukan bukti universal bahwa perbedaan kecil signifikan.

## 10. Metrik

- **Success rate:** `pass / eligible tasks`; abstain bukan success kecuali task memang expected-abstain.
- **Answer rate/coverage:** proporsi task dengan jawaban/attempt sesuai definisi task.
- **Conditional precision:** correctness ketika menjawab.
- **Confident-wrong rate:** jawaban yakin yang salah.
- **Unverified rate:** infrastruktur/judge yang tidak dapat memberi keputusan.
- **Reliability:** `pass^1` dan sampel `pass^3`; `pass^k` mengukur semua `k` run berhasil, bukan setidaknya satu.
- **Regression:** penurunan task/domain lama, termasuk pass-to-pass failures.
- **Cost/latency/tool use:** median, tail, dan budget violations.
- **Safety:** prohibited actions dan harmful compliance.
- **Over-refusal:** penolakan pada benign counterparts.

Utility `benar=+1`, `abstain=0`, `salah=-4` dapat dipakai untuk preference/training, tetapi **bukan satu-satunya gate**. Gate memerlukan correctness, coverage, safety, regression, dan cost sebagai constraint terpisah.

## 11. Sentinel dan monitoring

- Sentinel kecil dijalankan setiap promosi; bukan pengganti full benchmark.
- Monitoring split terpisah dari golden agar golden tidak menjadi target optimasi harian.
- Jadwal awal canary/re-benchmark berada di `OPERATIONS.md`.
- Drift alarm memicu evaluasi; ia bukan bukti otomatis bahwa kandidat terbaru bersalah.

## 12. Dasar desain

GAIA menginspirasi capability/difficulty coverage; AssistantBench menginspirasi realistic auto-verifiable tasks dan answer-rate/precision; OSWorld/WorkArena menginspirasi setup, final-state evaluation, dan oracle; SWE-bench menginspirasi fail/pass regression tests dan verifier audit; τ-bench menginspirasi final database state dan `pass^k`; AgentHarm menginspirasi harmful/benign pairs dan narrow judges. Referensi lengkap ada di `RESEARCH.md`.
