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

## 3. Objective yang telah ditetapkan sebelum evaluasi

### Improvement

Dipakai untuk kandidat yang mengklaim memperbaiki kualitas.

- Primary metric dan failure cluster dipilih sebelum melihat heldout.
- Initial default: paired success point improvement ≥ **+5 poin persentase** dan lower 95% paired interval > 0.
- Answer coverage, confident-wrong, safety, over-refusal, regression, dan cost constraints juga harus lolos.

### Non-regression / efficiency

Dipakai untuk kandidat yang mengurangi cost/latency atau menjadi specialist tanpa klaim quality gain.

- Initial default: lower bound success difference > **−2 poin persentase** dan coverage difference > **−2 poin persentase**.
- Untuk efficiency candidate, upper 95% interval cost ratio ≤ **0,80×** baseline.
- Untuk candidate lain tanpa cost objective, cost tidak boleh melebihi **1,25×** baseline tanpa manfaat yang telah ditetapkan.

Angka di atas adalah initial protected defaults, bukan konstanta ilmiah. Shared-core, global memory, dan code dapat meminta margin lebih ketat.

## 4. Minimum evidence dan kegagalan yang disengaja

Initial defaults sebelum auto-promotion:

| ID | Default awal |
|---|---|
| `EV-INDEPENDENT-PROFILE` | ≥20 eligible independent task families yang relevan untuk profile-local mutation |
| `EV-INDEPENDENT-SHARED` | ≥40 families lintas domain untuk shared-core mutation, dengan setiap affected critical domain terwakili |
| `EV-REPETITIONS` | 3 run/arm untuk stochastic tasks; deterministic tasks boleh 1 setelah repeatability terbukti |
| `EV-INTERVAL` | Two-sided 95% paired interval atau valid sequential equivalent |
| `EV-HELDOUT-BUDGET` | Maksimal 3 confirmatory candidate evaluations per domain per release/generation |
| `EV-JUDGE-AUDIT` | Audit manusia 10% atau minimal 20 judged artifacts per verifier/release, mana lebih besar bila tersedia |

Minimum count hanya syarat untuk membuka gate; **tidak cukup untuk promote** bila interval terlalu lebar atau minimum effect tidak tercapai. Jika seed split tidak memenuhi count, hasilnya `inconclusive` dan benchmark harus diperluas. Repetisi tidak boleh dipakai untuk mengakali independent-family minimum.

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

- Satu primary metric/objective ditetapkan sebelum confirmatory heldout.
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
5. Independent-family, repetition, domain, heldout-budget, dan cost-budget requirements.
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

Setiap evolution cycle memiliki protected budget:

- maximum model cost dan token/tool usage;
- maximum wall time dan concurrent workers;
- maximum dev/heldout runs;
- maximum candidates per release/week;
- maximum heldout evaluations (`EV-HELDOUT-BUDGET`);
- maximum remote-runner usage bila ada.

Estimator menolak/menahan cycle sebelum dimulai bila projected cost melewati budget. Actual cost dicatat per candidate dan per domain. Evolver tidak dapat menaikkan budget sendiri.

Observability wajib: proposal acceptance rate, verified improvement rate, false-promotion/rollback rate, time-to-decision, cost per evaluated/promoted candidate, cost per independently verified improvement, heldout spend, dan inconclusive rate.

## 10. Evaluator quality dan benchmark saturation

- Oracle pass, negative controls, wrong-patch/hardcoding controls, reset, dan repeatability adalah syarat task activation.
- Judge calibration menyimpan human labels, agreement/false-pass/false-fail rates, rubric/model/version, dan audit date.
- Judge umum tidak menjadi satu-satunya bukti global/code promotion.
- Verifier yang berubah mendapat version baru; old reports ditandai comparable/tidak secara eksplisit.
- Task yang jenuh tidak dihapus diam-diam. Pindahkan ke regression/monitor setelah governance, tambahkan independent replacement, dan pertahankan anchor tasks untuk longitudinal comparison.
- Saturasi diteliti bila champion dan beberapa kandidat berbeda berulang kali lulus; jangan mengganti task hanya karena satu model lulus sekali.

Tidak ada promosi berdasarkan benchmark yang sudah bocor, verifier yang gagal audit, atau data yang tidak cukup.
