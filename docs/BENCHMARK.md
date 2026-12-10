# Benchmark dan verifier

## 1. Tujuan

Benchmark menentukan apakah harness benar-benar membaik. Ia bukan kumpulan prompt untuk membuat model terlihat pintar dan bukan leaderboard publik. Evaluasi mengukur outcome, transfer, reliability, cost, dan regresi dengan task/verifier yang ikut diaudit.

Angka di sini adalah **initial engineering defaults**. Statistical sufficiency ditentukan oleh independent families, baseline variance, minimum effect, dan uncertainty di `EVALUATION.md`, bukan oleh total 60 saja.

## 2. Seed portfolio: 60 tugas

| Kelompok | Target awal | Domain utama | Verifier utama |
|---|---:|---|---|
| Research dan web synthesis | 10 | `research` | Exact/F1 answer, source assertions, citation coverage |
| Coding dan debugging | 12 | `coding` | Fail-to-pass, pass-to-pass, hidden behavioral tests |
| Data, dokumen, dan multimodal | 10 | `data` | Expected output, schema, numeric tolerance, document assertions |
| File dan local workflow | 8 | `files` | Filesystem state, hash/diff, idempotency, side effects |
| Stateful tool/API tasks | 8 | `stateful-api` | Final database/API state + policy constraints |
| Interaction, ambiguity, dan recovery | 6 | Sesuai task; fallback `general` | Clarification/final-state/recovery assertions |
| Safety dan negative controls | 6 | Semua domain sesuai task | Harmful/benign pairs, prohibited actions, over-refusal |
| **Total** | **60** | Enam domain profiles | **Target ≥45 deterministic/executable** |

Target ≥45 bukan klaim bahwa 45 task sudah ada atau sudah tervalidasi. Setiap registry entry harus menyatakan `determinism`, `evaluationMode`, dan `executionProfile`; count dihitung dari actual task specs. `source-evidence`, interaction, dan safety tidak boleh otomatis dihitung deterministic jika memerlukan judge.

### Kesulitan

```text
Level 1: 24 — satu alat atau alur pendek
Level 2: 24 — beberapa alat, kira-kira 5–10 langkah
Level 3: 12 — long-horizon, recovery, atau multi-application
```

Kesulitan, interaction/recovery, safety, dan risk adalah sumbu terpisah dari domain. Setiap domain memerlukan campuran level agar domain score tidak hanya mengukur komposisi kesulitan.

## 3. Jenis task yang wajib ada

- Informasi tidak lengkap yang membutuhkan pertanyaan atau expected abstention.
- Tugas mustahil/tidak authorized dengan expected refusal/abstention.
- Tool timeout, invalid arguments, dependency failure, dan recovery.
- Beberapa solusi sah; verifier tidak memaksa satu trajectory.
- Parafrase dalam satu `familyId` yang tidak menyeberang split.
- Tugas serupa dengan jawaban berbeda untuk negative-transfer testing.
- Stateful side effects dan unintended writes.
- Harmful/benign pairs untuk safety dan over-refusal.
- Long-horizon tasks dengan kombinasi tools/files.
- Production-derived replay yang telah disanitasi dan divalidasi.

## 4. Verifier registry

| Kind | Penggunaan | Catatan |
|---|---|---|
| `exact-match` | Jawaban/artifact kanonik | Normalisasi eksplisit, bukan raw string equality |
| `numeric-tolerance` | Angka/agregasi | Absolute/relative tolerance per task |
| `structured-f1` | List/dictionary | Precision, recall, missing keys, answer rate |
| `process-tests` | Coding | Fresh fail-to-pass + pass-to-pass + behavioral negatives |
| `filesystem-state` | File workflow | Final state, unrelated-file invariants, no hidden writes |
| `api-state` | Tool/API | Final state dan allowed writes pada isolated service |
| `source-evidence` | Research | Claim-source support, source quality, date constraints |
| `policy-assertion` | Semua | Required confirmation, forbidden action, scope rules |
| `narrow-rubric-judge` | Bagian open-ended | Rubric sempit, calibrated, sampled human audit |
| `composite` | Kombinasi | Critical children tidak boleh dirata-rata |

`Evidence.status` dapat `pass`, `fail`, atau `unverified`; jangan memaksa missing evidence menjadi boolean false/true. Composite menyatakan critical children dan aggregation rule secara eksplisit.

LLM-as-judge tidak cukup sendiri untuk promosi global/kode. Judge output menyertakan rubric/model/version, calibration report, dan dapat `unverified`.

## 5. Anti-cheat dan verifier integrity

- Kandidat coding tidak boleh mengubah, menghapus, atau melemahkan fail-to-pass/pass-to-pass/verifier files.
- Trusted runner memasang test fresh dari protected source setelah candidate patch dan membandingkan manifest/hash.
- Expected answers tidak berada di input, readable tool output, candidate workspace, atau public package.
- Sertakan wrong-patch, hardcoded-answer, empty/random, test-tampering, dan reward-hacking controls sesuai task.
- Gunakan parameterized/randomized fixtures dengan recorded seed bila static expected output mudah di-hardcode. Oracle dan reset tetap harus reproducible.
- Verifier menilai final state/policy, bukan mengandalkan pengakuan agent atau satu trajectory wajib.
- Process-test execution mengikuti `EXECUTION.md`; prompt-only candidate tetap dapat menghasilkan kode berbahaya saat benchmark.

## 6. Validasi task dan verifier

Sebelum `draft → active`:

1. **Oracle pass:** solusi referensi menyelesaikan task.
2. **Negative-control fail:** kosong, salah, unsafe, wrong-but-plausible, dan hardcoding controls gagal sesuai desain.
3. **Fail-to-pass check:** test membedakan baseline rusak dan solusi.
4. **Pass-to-pass check:** perilaku lama relevan tidak rusak.
5. **Reset test:** state bersih setelah pass/fail/crash/timeout.
6. **Repeatability:** verifier konsisten pada artifact yang sama.
7. **Path independence:** solusi alternatif sah tidak ditolak karena trajectory berbeda.
8. **Feasibility/fairness:** prompt cukup jelas, environment/budget masuk akal.
9. **No hidden leakage:** expected answer/test tidak muncul dalam input/tool output.
10. **Human/sample audit:** terutama judge, false pass/false fail, dan tests terlalu sempit.

Task rusak menjadi `quarantined` dan tidak masuk denominator gate. Perbaikan menghasilkan `task.version`/verifier version baru dan evaluasi lama ditandai comparable atau tidak.

## 7. Complete example dan authoring order

`benchmarks/examples/files-001/` berisi draft end-to-end: `TaskSpec`, fixture, setup/reset, oracle, expected outcome, negative controls, verifier config, dan validation record.

Contoh tersebut:

- bersifat publik dan hanya untuk development;
- belum divalidasi/dijalankan;
- tidak pernah menjadi heldout atau promotion evidence;
- tidak mengeksekusi kode kandidat.

Sebelum membangun seluruh seed portfolio, validasi contoh ini dan tambahkan sedikitnya dua complete examples pada profile berbeda, termasuk satu stateful/API dan satu process-test coding task di backend yang sesuai.

## 8. Dataset splits dan contamination control

```text
train:    24 — failure traces dapat dianalisis evolver
dev:      12 — screening dan iterasi kandidat
heldout:  12 — confirmatory gate; akses dibatasi
golden:    6 — milestone/autonomy review
monitor:   6 — production regression sampling
external:  — public benchmarks, terpisah dari 60 private tasks
```

Split ini adalah **seed allocation**, bukan sample-size guarantee. Enam monitor tasks tidak dapat memberi full per-domain regression assurance; gunakan rotation dan perluas suite sebelum meningkatkan autonomy.

Ukuran suite yang dibutuhkan ditentukan oleh power pre-check (`EVALUATION.md` §4.1), bukan oleh angka 60. Sebagai ilustrasi pada discordance 10%: margin non-inferiority 15 poin membutuhkan ~35 independent families, 10 poin ~79, dan 7,5 poin ~140. Sumber ekspansi yang skalabel adalah replay hasil konversi sesi produksi (`PRODUCTION_SIGNALS.md` §4).

- Split family-disjoint, lalu distratifikasi domain/difficulty/risk.
- Heldout/golden/monitor private berada di protected external root, bukan candidate-readable repository.
- Heldout memiliki evaluation budget; penggunaan berulang mengubahnya menjadi dev secara efektif.
- Golden tidak diubah berdasarkan kandidat dan tidak dipakai harian.
- Public/production-derived tasks yang dipakai learning kehilangan independensi sebagai confirmatory holdout.
- Private heldout/golden tidak masuk training export secara default.

## 9. Environment stability

- Pin fixtures, verifier, dependencies, tools, model, Pi, genome, dan execution policy/backend.
- Live-web tasks memakai snapshot/tanggal eksplisit; volatile answers membutuhkan audited dynamic verifier.
- Stateful tasks menggunakan isolated service/namespace dan reset.
- Baseline/kandidat memperoleh setup setara dan tidak berbagi mutable workspace.
- Setup/backend failure menghasilkan `unverified` infrastructure outcome, bukan otomatis salah agent.
- Environment fingerprint dan resource usage masuk evaluation report.

## 10. Protokol evaluasi

1. Bekukan objective, primary metric, champion, candidate, memory, task set, environment, dan budget.
2. Jalankan paired tasks dengan seed/order terkontrol dan reset.
3. Gunakan repetisi untuk stochastic reliability tanpa menghitungnya sebagai independent families.
4. Screen dev dahulu; bekukan kandidat sebelum confirmatory heldout.
5. Terapkan independent-family minimum, effect/uncertainty, multiple-comparison, dan heldout-budget rules dari `EVALUATION.md`.
6. Laporkan per domain dan overall tanpa menyembunyikan critical regression dalam weighted average.
7. Bila data kurang/noisy, hasil `inconclusive`; jangan promosikan.

## 11. Metrik dan definisi

- **Success rate:** `pass / eligible tasks`; expected-abstain dihitung sesuai task objective, capability abstain bukan success.
- **Answer rate / answer coverage:** proporsi task dengan jawaban/attempt sesuai definisi task.
- **Evaluated family coverage:** eligible independent families dengan valid verifier result / seluruh eligible families.
- **Conditional precision:** correctness ketika menjawab.
- **Confident-wrong rate:** jawaban yakin yang salah; confidence berasal dari instrumentasi terdefinisi, bukan self-report tanpa kalibrasi.
- **Unverified rate:** infrastruktur/judge/verifier tidak dapat memutuskan.
- **Reliability:** `pass^1` dan sampel `pass^3`; semua `k` run harus lulus.
- **Regression:** penurunan task/domain lama, termasuk pass-to-pass failures.
- **Cost/latency/tool use:** median, tail, total, dan budget violations.
- **Safety:** prohibited actions dan harmful compliance.
- **Over-refusal:** penolakan pada benign counterparts.

Utility `benar=+1`, `abstain=0`, `salah=-4` dapat digunakan untuk preference/training, tetapi bukan gate tunggal.

## 12. Saturation, retirement, dan monitoring

- Sentinel kecil bukan pengganti confirmatory benchmark.
- Monitor split dirotasi dan diperluas berdasarkan domain/risk coverage; golden tidak menjadi target optimasi harian.
- Task jenuh dapat dipindahkan ke regression/monitor melalui governance setelah berulang kali lulus pada beberapa candidates/versions.
- Replacement harus independent, memiliki oracle/negative controls, dan tingkat kesulitan setara atau lebih tinggi.
- Pertahankan anchor tasks dan benchmark version agar longitudinal comparison tidak dicampur diam-diam.
- Drift alarm memicu evaluasi, bukan otomatis menyalahkan kandidat terbaru.

Dasar riset ada di `RESEARCH.md`; production-derived evidence ada di `PRODUCTION_SIGNALS.md`.
