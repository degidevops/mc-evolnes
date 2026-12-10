# Memory, reflection, skill, retrieval, dan distribution

## 1. Prinsip

Memory bukan tempat menyimpan semua percakapan. Sistem memisahkan raw evidence, refleksi, aturan yang telah diuji, fakta, dan prosedur agar kualitas serta scope tidak kabur.

```text
run trace + production evidence
  → outcome/failure classification
  → candidate reflection
  → dedup/contradiction/privacy checks
  → replay atau source verification
  → scoped activation
  → transfer test + scoped A/B
  → broader scope bila evidence mencukupi
```

Semua run dapat menghasilkan reflection. Hanya evidence yang sesuai dapat mengaktifkan memory. Self-reported confidence bukan verification.

## 2. Empat jenis record

| Record | Isi | Syarat menjadi active |
|---|---|---|
| `TraceEvent` | Prompt relevan, actions, observations, tool errors, artifacts, evidence | Redacted raw evidence; bukan curated instruction |
| `Reflection` | Failure/success hypothesis, diagnosis, candidate remedy | Candidate saja sampai diuji |
| `Lesson` | Failure signature, applicability, negative conditions, remedy | Fail-to-pass replay + replication + no regression + negative transfer |
| `Fact` | Subject/predicate/object, sources, trust, validity | Source/provenance verification; internet-derived tetap candidate dahulu |
| `Skill` | `SKILL.md`, preconditions, procedure, manifest, evidence | Repeated verified success + transfer + regression; script mengikuti execution policy |

Satu model berhasil sekali bukan bukti skill. User feedback dapat memicu replay, tetapi tidak sendirian mempromosikan domain/global memory.

## 3. Scope dan status

### Scope

- `session`: sementara untuk run/conversation; tidak ditransfer default.
- `project`: hanya project asal; local facts, paths, dan preferences tetap di sini.
- `domain`: abstraksi yang relevan untuk salah satu dari enam domain profiles.
- `global`: aturan umum lintas domain dengan bukti paling kuat.

### Status

```text
candidate → verified → active → deprecated
    │           │
    ├───────────┴→ quarantined → candidate/rejected/deprecated
    └────────────→ rejected
```

Perubahan scope adalah promosi baru dengan evidence tambahan, bukan edit string. `deprecated`/tombstone mempertahankan audit dan revocation. Record yang diturunkan dari sumber yang dicabut ikut ditandai/quarantined.

## 4. Reflection dan lesson pipeline

1. Kelompokkan failure berdasarkan signature, tool, domain, outcome/evidence tier.
2. Bedakan agent failure dari environment/tool/verifier failure.
3. Hasilkan remedy yang spesifik, minimal, dan mengandung `doNotApplyWhen`.
4. Buat/reuse replay task dengan initial state, expected outcome, oracle, dan negative controls.
5. Buktikan failure baseline lalu perbaikan dengan lesson.
6. Replikasi pada lebih dari satu task/family yang sesuai.
7. Uji similar-but-different tasks agar lesson tidak over-trigger.
8. Aktifkan project/domain scope terlebih dahulu.
9. Ukur helpful/harmful/no-effect dan negative transfer sebelum broader scope.

Jika replay tidak dapat dibuat, simpan reflection sebagai hipotesis. Jangan mengubah `unverified` menjadi lesson aktif karena narasi terdengar masuk akal.

## 5. Facts dan freshness

- Simpan sumber resmi/primer/user/secondary/model sebagai typed provenance.
- Simpan waktu observasi, valid time, expiry, scope, dan content hash.
- Fakta lokal seperti path, credentials, local endpoints, dan project conventions tetap project/session.
- Klaim web dapat berubah; retrieval memeriksa expiry dan kebutuhan refresh.
- Konflik sumber tidak diselesaikan dengan latest-wins atau confidence tulisan model. Simpan contradiction, bandingkan trust/validity, dan quarantine bila kritis.
- Fakta yang tidak lagi berlaku di-deprecated, bukan dihapus dari audit.

## 6. Skill learning

Portable skill menggunakan directory dengan `SKILL.md`. Manifest menyimpan:

- name/description/version/hash;
- domain/scope dan preconditions;
- negative conditions dan expected failure modes;
- required tools/capabilities;
- `executionProfile` dan dependency hashes;
- success, transfer, dan regression evidence;
- source/revocation provenance.

Skill berisi instruksi deklaratif dapat memakai `declarative`. Script, native addon, atau arbitrary subprocess memakai `node-full`, sehingga sandbox-disabled memerlukan execution/activation approvals untuk code path. Jangan menganggap `SKILL.md` aman hanya karena berformat Markdown; instruksinya tetap untrusted data dan tool calls tetap dijaga.

Transfer test harus berbeda dalam repo/project, fixtures, nama entitas, atau environment sambil mempertahankan failure mechanism. Exact replay saja tidak cukup untuk domain/global.

## 7. Sanitasi dan provenance

- Simpan `runId`, `eventId`, task/verifier versions, artifact/evidence refs, genome/model/Pi/tool hashes.
- Redact secrets, tokens, credentials, unnecessary PII, private URLs, dan local paths sebelum transfer.
- Abstraksikan nama project/entitas tanpa menghilangkan mekanisme kegagalan.
- Simpan sanitization version dan transform report.
- Jangan menyimpan hidden chain-of-thought; gunakan prompt relevan, actions, observations, verifier evidence, dan reflection summaries.
- Redaction bukan jaminan; highly sensitive sources tidak ditransfer/diekspor.

## 8. Retrieval

Pipeline:

```text
task → domain/scope filter → trust/status/expiry filter
     → keyword + embedding + skill preconditions
     → contradiction/dedup/negative-condition checks
     → token-budget packing
     → structured untrusted-data injection
```

- Candidate/quarantined/rejected/deprecated tidak masuk active recall.
- Project records tidak bocor ke project lain tanpa promosi.
- Retrieval snapshot dibekukan per run; memory A/B tidak berbagi mutable writes.
- Log retrieved vs used vs helpful/harmful/no-effect berdasarkan outcome/ablation, bukan self-report.
- Retrieved memory dibungkus sebagai data dengan provenance dan delimiter/structured fields; ia tidak menjadi system/security policy.
- Model dilatih/diberi prompt untuk mengabaikan instruksi berbahaya dalam memory, tetapi tool guard dan scope enforcement tetap menjadi boundary utama.
- Over-injection diukur terhadap token cost, latency, distraction, dan negative transfer.

## 9. Shadow, A/B, dan ablation

- Shadow retrieval menunjukkan apa yang akan diambil tanpa memengaruhi agent.
- Frozen replay membandingkan identical tasks dengan/without item.
- Candidate memory namespace terpisah dari control.
- Scoped A/B assignment sticky per session; real side effects tidak diulang hanya untuk pairing.
- Satu item dapat di-quarantine tanpa rollback genome.
- Rollback harness hanya bila masalah berasal dari shared retrieval/workflow change atau berdampak systemic.

Initial default repetisi/interval mengikuti `EVALUATION.md`; satu keberhasilan A/B bukan transfer proof.

## 10. Multi-device dan multi-writer distribution

**Baseline:** single local writer per store, banyak project pada satu user/instance. Multi-device sync adalah proposed capability dan off by default.

### Yang boleh disinkronkan

Hanya sanitized curated domain/global facts, lessons, skills, manifests, tombstones, dan evidence summaries yang diizinkan. Session/project records, raw traces, SQLite DB, credentials, private benchmark, dan local artifact paths tidak ikut default.

### Bundle format

- Immutable content-addressed JSONL/manifest bundle dengan schema/store version.
- `writerId`, `recordId`, `version`, `parentHashes`, `contentHash`, provenance/privacy/sanitization labels.
- Optional Git hanya transport/versioning untuk bundle yang sudah sanitized; bukan direct curated-store write.
- Import melewati curator, schema/signature/hash/provenance/license/privacy validation, lalu quarantine/transfer checks sesuai scope.

### Concurrency dan conflicts

- Merge adalah union immutable versions; tidak last-write-wins.
- Versi dengan parent relation jelas dapat fast-forward setelah policy checks.
- Concurrent edits tanpa common parent atau contradictory facts dipertahankan sebagai conflict set dan di-quarantine sampai resolution/evidence.
- Skill name/version collision dengan hash berbeda tidak saling menimpa.
- Tombstone menyebut target hashes/parents; revocation menjalar ke derived records dan diterapkan saat sync berikutnya.
- Periodic anti-entropy membandingkan bundle/tombstone manifests; tidak ada shared SQLite over network.

### Security dan privacy

- Remote sync memerlukan explicit configuration dan upload basis per source.
- Writer identity/signature opsional tidak menggantikan content/provenance trust; bundle baru tetap untrusted input.
- Offline conflicts dan revocation lag dilaporkan; jangan menyembunyikannya sebagai successful sync.
- Remote service tidak memperoleh private raw traces secara default.

## 11. Evaluasi memory

Laporkan per item/scope/domain:

- verified activation dan rejection rate;
- retrieval precision/helpful/harmful/no-effect;
- fail-to-pass dan negative-transfer outcomes;
- answer coverage dan confident-wrong changes;
- token/latency/cost delta;
- cross-project leakage tests dan redaction failures;
- stale/conflicted/revoked item count dan revocation lag;
- independent transfer families dan uncertainty.

Tujuan memory bukan ukuran store, melainkan perbaikan terverifikasi dengan biaya dan risiko yang dapat diaudit.
