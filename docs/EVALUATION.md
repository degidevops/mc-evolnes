# Evaluation, statistik, promotion gate, dan cost model

## 1. Tujuan

Gate harus mampu menjawab “apakah perubahan ini cukup terbukti untuk scope dan risiko yang diminta?”, bukan hanya “apakah skor kandidat lebih tinggi?”.

Portfolio awal 60 tugas adalah **seed suite**, bukan jaminan statistical power. Dua belas heldout tasks, enam golden, dan enam monitor tidak cukup untuk klaim regresi kecil per enam domain. Sistem harus menahan promosi ketika evidence tidak memadai, bukan menurunkan standar agar angka seed tersebut tampak cukup.

## 2. Unit analisis dan denominator

- Unit independen utama adalah **task family**, bukan prompt atau repeated run.
- Parafrase/template dalam satu `familyId` tidak dihitung sebagai bukti independen tambahan.
- Repetisi mengukur stochastic reliability, tetapi tiga run pada task yang sama bukan tiga task independen.
- Paired comparison menjalankan baseline dan kandidat pada family, fixture, model, Pi, tool, memory-control snapshot, dan environment yang sebanding.
- `answerRate` adalah satu-satunya metrik yang disebut **coverage jawaban**. Cakupan evaluasi ditulis `evaluatedFamilyCoverage`; keduanya tidak boleh disingkat sama tanpa qualifier.
- Safety/integrity events memakai denominator event/run yang jelas dan tidak dapat dirata-rata dengan quality score.

Semua report menyatakan eligible, attempted, passed, abstained, unverified, excluded/quarantined, dan alasan exclusion sebelum hasil dihitung.

## 3. Klaim yang ditetapkan sebelum evaluasi

Tiga klaim berbeda; kandidat menyatakan klaimnya sebelum melihat heldout dan tidak boleh mencampurnya. Nilai default ada di `control/config/protected-defaults.json` (ID `EV-*`); dokumen ini menjelaskan maknanya.

### 3.1 Targeted improvement (klaim sempit)

Untuk kandidat yang memperbaiki satu failure cluster.

- Cluster, primary metric, dan replay tasks ditetapkan sebelum evaluasi confirmatory.
- Bukti: pada minimal `EV-TARGETED` family cluster (default 3, dengan minimal 1 family yang bukan sumber lesson/replay asal), baseline gagal pada seluruh repetisi dan kandidat lulus `pass^3`, dengan verifier deterministic/executable.
- Efek besar pada cluster sempit dapat dibuktikan dengan n kecil; ini klaim *perbaikan*, bukan klaim *tidak ada regresi*.

### 3.2 Non-inferiority (klaim luas, wajib untuk semua kandidat)

Menunjukkan bahwa kandidat tidak lebih buruk dari baseline di luar cluster.

- Margin dideklarasikan sebelum evaluasi. Margin tidak boleh lebih longgar dari *ceiling* kelas bukti (§4.2) dan tidak boleh lebih ketat dari yang dapat dicapai power pre-check (§4.1).
- Lolos bila lower bound 95% paired success difference > −margin dan lower bound answer-coverage difference > −margin.
- Cost (`EV-COST`): kandidat efisiensi harus memiliki upper bound 95% cost ratio ≤ **0,80×**; kandidat lain tidak boleh melebihi **1,25×** baseline tanpa manfaat yang dinyatakan sebelumnya.
- Answer coverage, confident-wrong, safety, over-refusal, dan regression constraints tetap harus lolos.

### 3.3 Broad improvement (opsional, jarang)

Klaim "lebih baik secara umum": lower bound paired improvement > 0 dan efek ≥ `minimumEffect`. Hanya diizinkan bila power pre-check lolos untuk `minimumEffect` tersebut (untuk 5 poin itu berarti ratusan independent family; lihat tabel §4.1). Bila tidak, kandidat hanya boleh mengklaim 3.1 + 3.2.

Semua angka adalah initial protected defaults, bukan konstanta ilmiah.

> Catatan revisi: default sebelumnya (+5 poin improvement, margin −2 poin) tidak dapat dicapai pada 20–40 family. Dengan exact McNemar dan nol kekalahan, 20 family membutuhkan menang di 6 family (30 poin); margin −2 poin membutuhkan ratusan hingga ribuan family. Lihat D-032.

## 4. Power pre-check, kelas bukti, dan minimum evidence

### 4.1 Power pre-check (`EV-POWER`)

Sebelum cycle dimulai, dan sebelum heldout budget dipakai, estimator menghitung (pendekatan normal untuk beda proporsi berpasangan; hanya untuk perencanaan, analisis akhir memakai metode §5):

```text
z       = z(1 − α/2) + z(power)            # default α=0,05, power=0,80 → z ≈ 2,80
n_req   = d0 × (z / margin)²               # independent families yang dibutuhkan
MDE(n)  = z × sqrt(d0 / n)                 # efek minimum yang dapat dideteksi
```

`d0` adalah fraksi family yang hasilnya berbeda antara baseline dan kandidat (discordance). Ukur dari A/A atau repeated baseline; bila belum terukur, pakai **0,20** (konservatif).

| Margin | d0 = 5% | d0 = 10% | d0 = 20% |
|---:|---:|---:|---:|
| 20 poin | 10 | 20 | 40 |
| 15 poin | 18 | 35 | 70 |
| 10 poin | 40 | 79 | 157 |
| 7,5 poin | 70 | 140 | 280 |
| 5 poin | 157 | 314 | 628 |

Bila `independentFamilies` yang tersedia < `n_req`, hasilnya **`underpowered`**: cycle tidak dimulai, gate menghasilkan `inconclusive` dengan alasan `EV-POWER`, heldout budget tidak berkurang, dan kebutuhan ekspansi benchmark dicatat. Ini bukan penurunan standar; ini penolakan untuk menjalankan evaluasi yang tidak mungkin menjawab pertanyaannya.

### 4.2 Kelas bukti (`EV-CLASS`)

| Kelas | Cakupan | Floor families | Ceiling margin | Tambahan |
|---|---|---:|---:|---|
| **R** reversible-scoped | Session/project memory, skill atau prompt deklaratif pada scope project; item dapat di-quarantine tanpa rollback harness | 20 | 15 poin | Canary count-based dengan rollback siap |
| **D** domain | Prompt/workflow/tool policy/retrieval untuk satu domain profile | 40 | 10 poin | Konfirmasi heldout dengan budget |
| **G** shared/global/code | Shared-core, global memory, `wasm-pure`, `node-full` | 40 | 7,5 poin | Setiap affected critical domain terwakili; kode tunduk pada `EXECUTION.md` |

Family yang berlaku adalah `max(floor, n_req)`. *Ceiling* adalah margin terlonggar yang boleh dideklarasikan; margin lebih ketat diperbolehkan bila n mendukung. Untuk kelas R, promosi berarti "regresi lebih besar dari margin dikesampingkan"; sisa risiko ditangkap canary dan rollback, bukan dijanjikan oleh gate.

### 4.3 Default lain

Nilai aktual setiap default ada di `control/config/protected-defaults.json`; ringkasan makna (bukan salinan angka):

| ID | Makna |
|---|---|
| `EV-REPETITIONS` | run per arm untuk task stochastic; deterministic tasks boleh 1 setelah repeatability terbukti |
| `EV-INTERVAL` | two-sided 95% paired interval atau valid sequential equivalent |
| `EV-HELDOUT-BUDGET` | maks. confirmatory candidate evaluations per domain per release/generation |
| `EV-JUDGE-AUDIT` | audit manusia per verifier/release; fraksi dan minimum artifact di config |
| `EV-POWER` | α, power, dan fallback discordance di config |
| `EV-TARGETED` | minimum cluster families + transfer requirement; baseline gagal semua repetisi; kandidat pass^k sesuai konfigurasi |

Floor jumlah family per kelas (R=20, D=40, G=40) ada di `EV-CLASS` (§4.2); ID lama `EV-INDEPENDENT-PROFILE`/`EV-INDEPENDENT-SHARED` dipensiunkan karena tumpang tindih. Kelas G mewajibkan setiap affected critical domain terwakili.

Minimum count hanya syarat untuk membuka gate; **tidak cukup untuk promote** bila interval terlalu lebar atau power pre-check gagal. Repetisi tidak boleh dipakai untuk mengakali independent-family minimum.

Pada evidence rendah, gate boleh `reject` karena deterministic failure/safety/regression, tetapi tidak boleh `promote` hanya karena tidak menemukan masalah.

## 5. Metode statistik

### Binary paired outcomes

- Untuk pass/fail pada family yang sama, gunakan McNemar/exact paired analysis atau paired cluster bootstrap yang sesuai.
- Laporkan discordant pairs (`baseline-only pass`, `candidate-only pass`), bukan hanya dua success rates yang dianggap independen.
- Repeated runs dianalisis dengan cluster pada family atau model reliability eksplisit; jangan memperlakukannya sebagai independent Bernoulli samples.

### Continuous/cost outcomes

- Gunakan paired bootstrap untuk median/quantile atau metode paired distribution-free yang dipilih sebelum evaluasi.
- Mann–Whitney U adalah unpaired rank test dan **bukan default** untuk paired task comparison.
- Latency/cost tails dan budget violations dilaporkan terpisah dari median.

### Reliability

`pass^k` berarti seluruh `k` run pada family/snapshot yang sama lulus. Initial `pass^3` dihitung dari tiga repetisi terjadwal dengan reset; partial pass tidak dihitung sukses. Report menyebut seed policy, environment resets, dan effective family count.

### Sequential monitoring

Continuous monitoring memakai predeclared group-sequential boundaries atau always-valid/confidence-sequence methods. Fixed-horizon p-value tidak diperiksa setiap task sampai hasilnya disukai.

## 6. Multiple comparisons dan candidate selection

- Satu primary metric per klaim ditetapkan sebelum confirmatory heldout; klaim targeted dan non-inferiority dihitung sebagai dua klaim dengan multiplicity policy yang dinyatakan.
- Secondary metric families memakai Holm correction atau metode family-wise error control yang dinyatakan.
- Exploratory per-domain/tool/failure-signature findings adalah hypothesis generation, bukan confirmatory proof.
- Enam domain tidak boleh diumumkan sebagai enam keberhasilan independen tanpa domain evidence dan multiplicity policy.
- Candidate archive mencatat semua proposals/evaluations, termasuk rejected dan inconclusive, agar best-of-N selection tidak hilang dari analisis.
- Pareto portfolio boleh mempertahankan specialist, tetapi auto-activation tetap memerlukan scope-specific confirmatory evidence.

## 7. Dev, heldout, golden, dan adaptive overfitting

1. **Train:** failure analysis, reflection, dan proposer input.
2. **Dev:** screening dan iterasi; tidak memberi final promotion approval sendirian.
3. **Heldout:** confirmatory evaluation untuk kandidat yang telah dibekukan.
4. **Golden:** independent milestone/autonomy review; tidak untuk seleksi harian.
5. **Monitor:** production regression dan drift; bukan pengganti heldout.

Heldout/golden/monitor private berada di protected external root, bukan candidate-readable repository. Proposer hanya menerima report agregat minimum yang diizinkan, bukan task content, hidden expected output, atau verifier source.

Setiap heldout evaluation mengurangi `heldoutBudget`. Setelah budget habis, pilihan yang sah adalah menahan promosi atau membuat **generasi benchmark independen baru** melalui governance. Mengganti expected output berdasarkan kandidat tidak menghasilkan holdout yang sama.

Golden tidak digunakan untuk mengisi kekurangan sampel harian. Public `external` benchmarks adalah anchor tambahan; penggunaannya untuk learning menandai contamination dan menghilangkan independensinya.

## 8. Deterministic gate

Urutan gate:

1. Candidate schema, parent/diff hash, protected integrity, dan allowed mutation surface.
2. Human approval requirements bila sandbox disabled.
3. Safety/security/policy violations dan prohibited capability changes.
4. Execution isolation, verifier validity, reset, dan infrastructure coverage.
5. Power pre-check (`EV-POWER`), independent-family, repetition, domain, heldout-budget, dan cost-budget requirements.
6. Primary objective dan paired effect/uncertainty.
7. Answer coverage, confident-wrong, over-refusal, pass-to-pass, reliability, dan critical-domain constraints.
8. Cost/latency/tool/resource budgets.
9. Canary/rollback readiness dan evidence completeness.
10. Multiple-comparison/report consistency checks.

`GateDecision.promote` berarti **layak memasuki deployment pipeline**, bukan langsung active. State mapping:

- `promote → gate_approved`;
- `reject → rejected`;
- `inconclusive → paused`.

Dari `gate_approved`, kandidat menuju canary hanya jika execution/activation policy mengizinkan. Sandbox-disabled menuju `awaiting_activation_approval`.

## 9. Cost model dan stop conditions

Perkiraan run minimum:

```text
evaluation_runs =
  candidates × arms × independent_tasks × repetitions
  + oracle/negative-control runs
  + reliability/replay runs
  + canary runs
```

Satu kandidat pada 12 dev + 12 heldout tasks, dua arms, tiga repetisi ≈ **144 model runs**, sebelum oracle/canary. Shared-core 60 tasks dengan dua arms dan tiga repetisi ≈ **360 runs**. Ini ilustrasi biaya, bukan target evaluasi rutin.

Batas protected per evolution cycle (nilai di `control/config/protected-defaults.json`, status `initial-default`):

- maximum dev/heldout runs per cycle (`budgets.maxDevRunsPerCycle`) dan maximum candidates per week (`budgets.maxCandidatesPerWeek`);
- maximum wall time dan concurrent workers (`budgets.maxWallTimeHoursPerCycle`, `budgets.maxConcurrentWorkers`);
- maximum heldout evaluations per cycle (`budgets.maxHeldoutEvaluationsPerCycle`) di samping `EV-HELDOUT-BUDGET` (per domain per release);
- maximum model cost per cycle (`budgets.maxModelCostPerCycle`; `null` = tanpa batas biaya — D-036).

`maxModelCostPerCycle = null` berarti **tanpa batas biaya model** (keputusan owner, D-036). Konsekuensinya:

- Estimator tetap menghitung dan melaporkan proyeksi serta biaya aktual per kandidat dan per domain; ia tidak memblokir berdasarkan biaya.
- Batas non-moneter tetap berlaku dan menjadi pembatas praktis: jumlah run, wall time, worker konkuren, kandidat per minggu, dan heldout budget.
- Alarm non-blocking menyala bila biaya aktual melebihi `costOverrunAlertRatio` × proyeksi, agar lonjakan terlihat tanpa menghentikan cycle.
- Evolver tidak dapat mengubah nilai ini; hanya owner melalui protected config.

Estimator menghitung proyeksi biaya dan menahan cycle hanya berdasarkan batas non-moneter dan heldout budget; ia tidak memblokir berdasarkan biaya model (D-036). Actual cost dicatat per candidate dan per domain. Evolver tidak dapat menaikkan budget sendiri.

Observability wajib: proposal acceptance rate, verified improvement rate, false-promotion/rollback rate, time-to-decision, cost per evaluated/promoted candidate, cost per independently verified improvement, heldout spend, dan inconclusive rate.

## 10. Evaluator quality dan benchmark saturation

- Oracle pass, negative controls, wrong-patch/hardcoding controls, reset, dan repeatability adalah syarat task activation.
- Judge calibration menyimpan human labels, agreement/false-pass/false-fail rates, rubric/model/version, dan audit date.
- Judge umum tidak menjadi satu-satunya bukti global/code promotion.
- Verifier yang berubah mendapat version baru; old reports ditandai comparable/tidak secara eksplisit.
- Task yang jenuh tidak dihapus diam-diam. Pindahkan ke regression/monitor setelah governance, tambahkan independent replacement, dan pertahankan anchor tasks untuk longitudinal comparison.
- Saturasi diteliti bila champion dan beberapa kandidat berbeda berulang kali lulus; jangan mengganti task hanya karena satu model lulus sekali.

Tidak ada promosi berdasarkan benchmark yang sudah bocor, verifier yang gagal audit, atau data yang tidak cukup.
