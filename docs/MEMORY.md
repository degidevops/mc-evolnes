# Memory, reflection, dan skill learning

## 1. Empat hal yang berbeda

| Jenis | Isi | Boleh aktif sebagai instruksi? |
|---|---|---|
| Trace | Rekaman prompt/action/observation/outcome | Tidak; sumber evidence |
| Reflection | Hipotesis penyebab dan perbaikan | Belum; harus dikurasi/diuji |
| Lesson/fact | Diagnosis reusable atau fakta deklaratif | Setelah status/scope mengizinkan |
| Skill | Prosedur terstruktur dengan preconditions dan verification | Setelah verification dan transfer sesuai scope |

Satu run berhasil tidak otomatis menghasilkan skill. Satu kegagalan tidak otomatis membuktikan diagnosis. Semua run boleh menghasilkan reflection, tetapi hanya outcome/evidence yang menentukan promosi.

## 2. Scope

```text
session → project → domain → global
```

- **Session:** working context dan hipotesis sementara; hilang/retensi pendek.
- **Project:** fakta repo, conventions, failure dan prosedur lokal.
- **Domain:** prosedur coding/research/data/files yang diabstraksi dari project.
- **Global:** invariant umum yang telah menunjukkan transfer, bukan detail project.

Promosi scope bukan copy-paste. Ia memerlukan sanitasi, abstraksi, applicability, deduplication, dan evaluasi pada scope tujuan.

## 3. Status lifecycle

```text
candidate ─┬→ verified → active → deprecated
           ├→ quarantined → (revalidated atau deprecated)
           └→ rejected/deprecated
```

- **Candidate:** belum dapat memengaruhi run control secara default.
- **Quarantined:** sumber tidak dipercaya, kontradiktif, atau menunggu pemeriksaan.
- **Verified:** evidence/replay/transfer sesuai policy telah lolos.
- **Active:** tersedia untuk retrieval pada scope tertentu.
- **Deprecated:** tombstone; tidak di-retrieve, tetapi provenance dipertahankan.

Setiap transition mencatat actor, evidence, policy version, dan waktu. Satu item berbahaya dapat di-quarantine tanpa rollback seluruh harness.

## 4. Write pipeline

```text
trace/outcome
  → candidate extraction
  → secret/PII/path sanitization
  → abstraction + applicability
  → dedup/contradiction check
  → provenance + evidence attachment
  → scoped verification/replay
  → shadow retrieval
  → scoped A/B atau transfer test
  → activation
```

Semua writes melalui `MemoryStore`. Model/evolver tidak menulis curated records melalui shell atau direct DB access.

### Provenance wajib

- source `event_id` dan `run_id`;
- project/scope asal dalam bentuk yang tidak membocorkan identitas;
- task/outcome/verifier/evidence versions;
- waktu observasi dan berlaku;
- sanitization version;
- evaluation/transfer reports untuk promosi.

## 5. Reflection menjadi lesson

Reflection minimal memisahkan:

```text
failure_signature → diagnosis → remedy → expected evidence
```

Lesson dapat diverifikasi melalui:

1. Replay initial failure pada frozen environment.
2. Baseline tetap gagal atau failure signature terkonfirmasi.
3. Lesson-enabled run memperbaiki outcome.
4. Pass-to-pass/related tasks tidak regres.
5. Efek direplikasi; bukan satu lucky run.
6. Untuk domain/global, transfer pada konteks berbeda berhasil.

Jika replay tidak dapat direproduksi, lesson tetap candidate/quarantined, bukan active fact.

## 6. Fact store

Fact memiliki statement, source URI/snapshot, observed time, trust, scope, applicability, dan optional expiry/contradictions.

Trust hierarchy awal:

1. Verified local state dan explicit user/project configuration.
2. Primary/official documentation atau source artifact.
3. Reputable secondary sources dengan corroboration.
4. Uncorroborated web/model-generated claims.

Internet-derived fact masuk quarantine/candidate sampai source dan relevance diperiksa. Jangan mengubah factual conflict menjadi satu jawaban tanpa menyimpan konflik dan waktu observasi. Fact volatile tidak boleh diajarkan sebagai kebenaran global permanen.

## 7. Skill learning

Portable skill adalah direktori dengan `SKILL.md`, manifest, dan supporting files bila perlu.

Skill manifest menjelaskan:

- apa yang dilakukan dan kapan digunakan;
- preconditions/applicability dan kapan tidak digunakan;
- input/output dan tool requirements;
- verification procedure;
- source episodes dan abstractions;
- version/content hash;
- transfer evidence dan status/scope.

Promosi awal membutuhkan lebih dari satu verified success serta transfer test pada task/project berbeda untuk scope domain/global. Script yang dibundel diperlakukan sebagai executable code: review, static checks, dan sandbox sesuai risk.

## 8. Retrieval

Retrieval awal tidak membutuhkan vector database. Gunakan:

```text
hard filters: scope + status + domain + trust + applicability + expiry
ranking:      lexical/BM25 + utility + task affinity + controlled recency
budget:       max items + max tokens + diversity/dedup
output:       item IDs + versions + relevance + injection snapshot hash
```

- High-scope memory tidak boleh melewati scope filter hanya karena similarity tinggi.
- Harmful utility atau repeated negative transfer menurunkan/menonaktifkan item.
- Retrieval policy berada dalam genome; perubahan retrieval dievaluasi sebagai kandidat.
- Setiap run menyimpan item mana yang tersedia, dipilih, diinjeksi, dan benar-benar terkait outcome.
- Jangan membuang seluruh memory ke prompt; token cap adalah hard budget.

## 9. Memory canary dan attribution

Memory bersifat stateful, sehingga tidak memakai traffic split pada satu shared mutable store.

```text
candidate namespace
  → shadow retrieval (log apa yang akan diinjeksi)
  → replay/A-B pada frozen snapshots
  → scoped activation hanya untuk candidate sessions
  → helpful/harmful evaluation
  → active atau deprecated
```

Control memakai old snapshot dan tidak menerima writes dari candidate sessions. Assignment sticky per session. Cross-project transfer memakai sanitized candidate namespace.

Attribution `helpful`/`harmful` harus hati-hati: korelasi retrieval dengan pass bukan bukti kausal. Gunakan ablation/A-B dan matched tasks bila memungkinkan.

## 10. Ablation dan maintenance

- Uji champion dengan dan tanpa memory/skill secara berkala.
- Kelompokkan item yang selalu di-retrieve bersama agar ablation tidak salah atribusi.
- Deprecate item yang expired, contradicted, harmful, unused, atau meningkatkan cost tanpa manfaat.
- Jangan mengukur utility hanya dari frekuensi penggunaan; popularitas bukan correctness.
- Simpan hasil ablation dan alasan deprecation untuk mencegah item lama muncul kembali otomatis.

## 11. Privacy dan negative transfer

- Redact credentials, tokens, private URLs, PII, dan sensitive content sebelum transfer.
- Abstraksikan path lokal (`/home/alice/...`) menjadi semantic placeholder bila tidak diperlukan.
- Jangan mengekspor raw private trajectory ke global store.
- Simpan `do-not-apply` conditions dan conflicting examples.
- Transfer test wajib memasukkan tugas serupa-tetapi-berbeda untuk menangkap overgeneralization.
- Penarikan source/memory harus dapat menjalar ke derived records dan training export melalui provenance.
