# Arsitektur mc-evolnes

## 1. Design view

mc-evolnes adalah harness di sekitar Pi, bukan model baru. Sistem dipisahkan menjadi lima plane agar komponen yang belajar tidak menguasai komponen yang menilai dan mengamankan.

```text
┌──────────────────────────────────────────────────────────────┐
│ PROTECTED CONTROL PLANE                                      │
│ policy · path/tool guard · schema registry · gate · watchdog │
│ canary controller · last-known-good · rollback · audit       │
└───────────────┬───────────────────────────────┬──────────────┘
                │                               │
┌───────────────▼─────────────┐   ┌─────────────▼──────────────┐
│ EVALUATION PLANE            │   │ EVOLUTION PLANE            │
│ tasks · setup/reset         │   │ failure analysis · proposer│
│ verifier registry · runner  │   │ genome diff · search       │
│ oracle · statistics         │   │ sandbox candidate runner   │
└───────────────┬─────────────┘   └─────────────┬──────────────┘
                │                               │
┌───────────────▼───────────────────────────────▼──────────────┐
│ EXECUTION + LEARNING PLANE                                   │
│ Pi adapter → router → recall → act → verify → trace          │
│                         → reflection queue → memory curator  │
└──────────────────────────────────────────────────────────────┘
```

**Aturan dependensi:** evolution dapat meminta evaluasi, tetapi tidak dapat mengubah evaluator, benchmark, threshold, atau deployment decision. Control plane tidak memuat kode yang dihasilkan kandidat.

## 2. Dua loop

### Inner loop — menjalankan tugas

1. Terima user task dan tetapkan sticky canary/control assignment.
2. Route ke domain profile dengan fallback `general`.
3. Bekukan model, genome, skill, memory, dan tool-policy snapshot.
4. Inject prompt dan memory dalam token budget.
5. Jalankan agent dengan tool guard dan run budgets.
6. Kumpulkan outcome evidence; verification continuation dibatasi.
7. Finalkan trace saat `agent_settled`.
8. Antrekan reflection/curator secara asinkron.
9. Curated candidates mengikuti promotion pipeline; tidak langsung aktif.

### Outer loop — mengubah harness

1. Pilih failure cluster dari data yang boleh diakses proposer.
2. Buat satu semantic mutation dan candidate manifest.
3. Validasi schema, protected diff, policy, dan static checks.
4. Jalankan sandbox/oracle/negative tests bila relevan.
5. Evaluasi pada dev; kandidat yang lolos dievaluasi pada heldout.
6. Gate menghasilkan `promote`, `reject`, atau `inconclusive`.
7. Kandidat yang layak masuk staged canary dengan contemporaneous control.
8. Promosikan, tahan, atau rollback berdasarkan evidence.
9. Monitor regresi dan buat review/audit packet.

## 3. Genome / HarnessSpec

Genome adalah deskripsi immutable dari perilaku harness yang dapat direproduksi:

- prompt sections dan domain policy;
- active tools, descriptions, guidelines, dan permission presets;
- workflow: planning, retry, verification, stopping, continuation limits;
- context/retrieval policy dan token budgets;
- skill versions dan memory snapshot;
- runtime parameters yang didukung provider;
- code version/hash untuk module non-protected;
- parent candidate, domain, model compatibility, dan schema version.

Model, protected policy, verifier, gate thresholds, benchmark answers, dan audit keys **bukan mutation fields**.

Setiap run menyimpan `genome_hash` dan resolved snapshot. Perubahan library memory setelah run tidak boleh mengubah interpretasi historis run tersebut.

## 4. Domain routing dan champions

Profile awal:

```text
shared core
├── coding
├── research
├── data
├── files
├── stateful-api
└── general
```

- Router boleh menggunakan metadata/explicit command terlebih dahulu, lalu classifier yang terukur.
- Setiap run mencatat predicted domain, confidence, dan final domain.
- Kandidat dapat menjadi champion hanya untuk satu profile bila regresi muncul di profile lain.
- Shared-core mutation membutuhkan evaluasi lintas domain yang lebih luas daripada profile-local mutation.
- Routing error adalah metrik tersendiri; jangan menghapus task yang salah route dari denominator.

## 5. Storage dan source of truth

Backend akhir menunggu capability probe; arsitektur logical-nya tetap.

| Data | Penyimpanan yang direncanakan | Versioning/retention |
|---|---|---|
| Curated facts/lessons | Versioned JSONL/content records melalui `MemoryStore` | Provenance, status, tombstone; Git bila sudah sanitized |
| Skills | `skills/<id>/SKILL.md` + manifest + evidence | Immutable version, Git |
| Genomes/candidates/reports | Content-addressed manifests | Immutable parent/diff/hash |
| Raw traces/events/stats/FTS/queue | Local transactional store, kandidat awal SQLite | Redaction, retention policy, backup/recovery |
| Large run artifacts | Local content-addressed artifact store | Hash + lifecycle cleanup |
| Audit/deployment | Append-only records dengan hash/linkage | Tidak dapat ditulis kandidat |
| Benchmark | Versioned protected task/verifier/environment specs | Akses split dibatasi |

Raw local traces tidak otomatis masuk Git. Curated memory tidak boleh ditulis melalui SQLite shell atau model secara langsung.

### Persistence invariants

- Event IDs unik dan idempotent; event dedup tidak menggandakan memory.
- Trace finalization dan learning queue menggunakan transactional outbox atau mekanisme ekuivalen.
- Snapshot immutable; update champion adalah atomic pointer operation.
- Schema migration backward-compatible atau menyediakan rollback/restore.
- Semua background worker memakai lease, timeout, dan recovery setelah crash.

## 6. Candidate dan deployment states

```text
draft
  → validating
  → evaluating_dev
  → evaluating_heldout
  → approved
  → canary_early
  → canary_expanded
  → active

validating/evaluating/canary → rejected | paused | quarantined
active/canary               → rolled_back
active                      → deprecated
```

Transition hanya melalui control-plane commands dengan actor, reason, evidence, dan timestamp. Tidak ada file flag yang dapat ditulis kandidat untuk mengubah state.

## 7. Verifier isolation

- Benchmark runner membuat initial state dari task spec, bukan dari state kandidat sebelumnya.
- Verifier membaca final artifacts/state melalui interface read-only yang sempit.
- Verifier tidak bergantung pada jawaban agent tentang keberhasilannya sendiri.
- Kandidat tidak menerima hidden expected outputs atau protected test source.
- Judge model, bila digunakan, berbeda perannya dari proposer dan hanya menilai rubric sempit.
- Evaluasi dilakukan sebelum memory baru dari run tersebut dapat mempengaruhi run berikutnya.

## 8. Planned source layout

```text
extensions/mc-evolnes/
├── index.ts
├── src/
│   ├── runtime/          # hooks, run context, budgets
│   ├── routing/          # domain profiles and sticky assignment
│   ├── trace/            # event writer, redaction, replay
│   ├── memory/           # stores, curator, retrieval, transfer
│   ├── skills/           # manifests and validation
│   ├── genome/           # HarnessSpec and candidate diffs
│   ├── evolution/        # non-protected proposers/search
│   ├── evaluation/       # runner and verifier adapters
│   ├── control/          # PROTECTED gate/deployment/watchdog
│   ├── security/         # PROTECTED guards/sandbox/manifest
│   └── export/           # SFT/preference/RL export
└── tests/

benchmarks/
├── train/
├── dev/
├── heldout/
├── golden/
├── monitor/
└── external/

skills/
schemas/
docs/
var/                     # local runtime state; not committed
```

`control`, `security`, `benchmarks`, protected schemas, dan deployment policy didaftarkan dalam protected manifest. Direktori ini bersifat rencana sampai scaffold dibuat.

## 9. Concurrency dan attribution

- Satu active canary per component/domain profile secara default.
- Session assignment sticky agar genome/memory tidak berpindah di tengah sesi.
- Baseline dan canary berjalan pada model/Pi/tool configuration yang comparable.
- Worker tidak mengevaluasi kandidat pada shared mutable workspace.
- Stateful benchmarks memakai isolated namespace/database/VM dan reset.
- Interaksi antar-kandidat dilarang; hasil kandidat A tidak menjadi memory kandidat B selama perbandingan.

## 10. Failure behavior

| Kegagalan | Perilaku sistem |
|---|---|
| Trace/store unavailable | Jangan aktifkan learning/promotion; catat degraded mode |
| Verifier unavailable/invalid | `unverified`, tahan promosi |
| Protected hash mismatch | Block dan pulihkan last-known-good |
| Candidate crash | Fallback control; ulangi signature sesuai policy lalu rollback |
| Ambiguous statistic | `inconclusive`, pause rollout |
| Sandbox unavailable | Code evolution disabled/fail closed |
| Audit write failure | Stop promotion/deployment transition |
| Memory item harmful | Quarantine item, pertahankan harness bila tidak terkait |
