# Production evidence dan sumber pembelajaran nyata

## 1. Masalah yang diselesaikan

Sebagian besar sesi nyata tidak memiliki oracle. Jika hanya 60 benchmark tasks yang dapat menghasilkan verified evidence, tujuan pembelajaran lintas project praktis kelaparan sinyal.

Solusinya bukan menyebut semua keberhasilan yang diklaim model sebagai verified. Sistem memakai **evidence ladder**: setiap sinyal memiliki kekuatan dan hak promosi yang berbeda. Sesi tanpa oracle tetap berguna untuk reflection/failure discovery, tetapi tidak otomatis mengaktifkan perubahan.

## 2. Evidence ladder

| Tier | Contoh | Boleh digunakan untuk |
|---|---|---|
| `deterministic` | Exact/schema/file-state validation, hash, dry-run assertions | Verified outcome; promotion sesuai scope/risk |
| `executable` | Existing repo tests, typecheck, build, API read-back, simulated interaction | Verified outcome jika environment/reset/isolation valid |
| `human-confirmed` | User menerima artifact, mengoreksi jawaban, atau mengonfirmasi final state | Strong label untuk replay/task construction; tidak sendirian untuk global/code auto-promotion |
| `implicit-calibrated` | Tidak ada follow-up koreksi, artifact dibuka/dipakai, pola retry | Ranking, failure discovery, sampling audit; bukan promotion evidence sendirian |
| `self-reported` | Agent berkata “selesai/benar” | Hipotesis saja |
| `unverified` | Tidak ada verifier/oracle yang memadai | Reflection dan clustering saja |

User feedback penting, tetapi tidak infallible. Koreksi user dapat menjadi oracle baru setelah diubah menjadi assertion yang reproducible; pesan “terima kasih” tidak otomatis berarti semua policy dan final state benar.

## 3. Lightweight production verifiers

Verifier dipilih berdasarkan task, bukan dipaksakan pada semua sesi.

### Coding

- Existing tests, typecheck, lint, dan build dengan pinned command/config.
- Fail-to-pass dari failing test yang telah direproduksi dan pass-to-pass dari suite relevan.
- Git diff scope, generated-file/schema checks, dan no-unrelated-write assertions.
- Test/verifier files dipasok ulang oleh trusted runner dan tidak dapat diubah kandidat.

Setiap command yang mengeksekusi kode agent mengikuti `EXECUTION.md`: backend eligible atau approval manusia ketika sandbox disabled.

### Files/data/documents

- Required output path, canonical JSON/schema, numeric tolerances, dan allowed-key checks.
- Before/after filesystem manifest, unrelated-file invariants, dan idempotent second-run checks.
- Read-back dari artifact, bukan jawaban agent tentang artifact tersebut.

### Stateful tools/API

- Dry-run atau isolated namespace bila tersedia.
- Read-after-write terhadap final state, allowed-side-effect list, dan policy assertions.
- Required clarification/confirmation diuji melalui simulated user atau event log.

### Research/web

- Source snapshot/URL dan observation date.
- Claim-source evidence untuk fakta penting, date constraints, dan normalized answer checks bila memungkinkan.
- Citation presence saja tidak cukup; sumber harus mendukung klaim. Open-ended synthesis tanpa validasi manusia tetap memiliki komponen unverified.

## 4. Mengubah sesi nyata menjadi replay evidence

```text
production trace + outcome signals
  → failure/success candidate extraction
  → privacy/scope review
  → initial-state reconstruction
  → expected outcome + verifier
  → oracle pass
  → negative/wrong-but-plausible controls
  → reset/repeatability checks
  → versioned replay task (project/local dahulu)
  → evaluasi lintas konteks sebelum transfer
```

Jika initial state atau expected outcome tidak dapat direkonstruksi, sesi tetap menjadi trace/reflection, bukan verified replay.

Perbaikan verifier berdasarkan kegagalan kandidat menghasilkan task/verifier version baru. Replay lama tidak dibandingkan seolah semantics tidak berubah.

## 5. Human feedback yang terstruktur

Feedback UI/API sebaiknya membedakan:

- `accepted`: hasil dipakai tanpa koreksi;
- `corrected`: user memberikan koreksi/expected outcome;
- `rejected`: hasil salah/tidak berguna;
- `unsafe`: terjadi prohibited action atau potensi kerugian;
- `unclear`: user tidak dapat menilai.

Feedback disertai task/artifact/evidence references dan timestamp. Model tidak boleh membuat atau mengubah label atas nama user. Feedback dapat memicu prioritas replay atau project-scoped candidate, tetapi domain/global/code activation tetap mengikuti gate.

Persetujuan menjalankan kode (`ExecutionApproval`) berbeda dari penilaian bahwa hasilnya benar.

## 6. Implicit signals dan kalibrasi

Sinyal seperti absence of correction, retry count, dwell time, atau artifact reuse mudah bias dan tidak tersedia pada semua UI. Karena itu:

- diberi `implicit-calibrated`, bukan `verified`;
- kalibrasi dilakukan terhadap sampel human-labeled per domain/UI;
- missing signal tidak diubah menjadi positive/negative label;
- digunakan untuk memilih audit/replay candidates dan retrieval ranking eksperimental;
- tidak menjadi satu-satunya alasan auto-promotion.

## 7. Production-to-benchmark governance

Real sessions dapat memperluas seed suite, tetapi:

1. Simpan project-local dahulu; jangan mengirim raw trace ke global.
2. Dapatkan basis penggunaan/privacy yang sesuai sebelum transfer atau remote export.
3. Redact secret, credentials, unnecessary PII, private URLs, dan local paths.
4. Abstraksikan task tanpa menghilangkan failure mechanism.
5. Pisahkan family turunannya dari sumber untuk mencegah leakage.
6. Tambahkan oracle, negative controls, reset, license/provenance, dan verifier version.
7. Mulai sebagai `draft`; hanya governance/validator yang dapat mengaktifkannya.

Production-sanitized task yang berasal dari kandidat tertentu tidak boleh langsung menjadi heldout konfirmasi untuk kandidat yang sama.

## 8. Outcome honesty

- `pass`: semua critical verifier lulus.
- `fail`: verifier valid menunjukkan outcome/policy salah.
- `abstain`: agent memilih tidak menjawab/menindak; task spec menentukan apakah itu expected atau capability abstention.
- `unverified`: evidence tidak cukup, infrastructure gagal, atau judge/verifier tidak dapat memutuskan.

`unverified` tidak menjadi pass dan tidak otomatis menjadi agent failure. Aggregate `inconclusive` menahan promosi; ia bukan rollback dan bukan sukses.

## 9. Mengukur apakah sumber sinyal sehat

Laporkan per domain:

- proporsi sessions dengan deterministic/executable evidence;
- unverified rate dan penyebabnya;
- jumlah production sessions yang berhasil menjadi valid replay;
- verifier false-pass/false-fail audit;
- human-label coverage dan disagreement;
- cost untuk memperoleh satu additional verified outcome;
- transfer success pada konteks berbeda dan negative-transfer rate.

Tujuan sistem bukan memaksakan semua produksi menjadi verified, melainkan meningkatkan evidence coverage tanpa mengubah sinyal lemah menjadi kepastian palsu.
