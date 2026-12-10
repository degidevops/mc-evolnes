# Arsitektur mc-evolnes

## 1. Design view

mc-evolnes adalah harness di sekitar Pi, bukan model baru. Sistem memisahkan proposal, eksekusi, evaluasi, dan deployment agar komponen yang belajar tidak menguasai komponen yang menilai atau mengamankan.

```text
┌──────────────────────────────────────────────────────────────┐
│ PROTECTED CONTROL PLANE — supervisor di luar proses kandidat │
│ policy · gate · approvals · deployment · watchdog · rollback │
│ audit writer · schema registry · protected config            │
└───────────────┬───────────────────────────────┬──────────────┘
                │ narrow API                    │ narrow API
┌───────────────▼─────────────┐   ┌─────────────▼──────────────┐
│ EVALUATION PLANE            │   │ EVOLUTION PLANE            │
│ tasks · setup/reset         │   │ failure analysis · proposer│
│ verifier registry · runner  │   │ genome diff · search       │
│ oracle · paired statistics  │   │ candidate manifests        │
└───────────────┬─────────────┘   └─────────────┬──────────────┘
                │ execution request              │ proposal only
┌───────────────▼───────────────────────────────▼──────────────┐
│ EXECUTION + LEARNING PLANE                                   │
│ Pi adapter → route → recall → act → verify → trace           │
│ candidate worker: declarative | WASM | native OS sandbox     │
│                         → reflection queue → memory curator  │
└──────────────────────────────────────────────────────────────┘
```

**Aturan dependensi:** evolution hanya mengusulkan. Evaluator hanya menghasilkan evidence/report. Gate menerapkan protected deterministic policy. Deployment/rollback tidak mengimpor atau bergantung pada kode kandidat.

Memisahkan directory dalam satu package tidak membentuk security boundary. Control supervisor dan candidate worker dipisahkan secara process/capability; kekuatan isolasi OS ditentukan oleh backend yang lolos acceptance tests di `EXECUTION.md`.

## 2. Dua loop

### Inner loop — menjalankan tugas

1. Terima user task dan tetapkan sticky baseline/candidate assignment bila ada canary.
2. Route ke satu dari enam domain profiles.
3. Bekukan model, genome, skill, memory, execution policy, dan tool-policy snapshot.
4. Inject prompt dan memory dalam token budget.
5. Jalankan agent dengan tool guard dan run budgets.
6. Konteks `production`: eksekusi tool mengikuti izin Pi pengguna dan tool guard (pengaman kesalahan, bukan boundary), tanpa approval per command dan tanpa klaim isolasi. Konteks `evaluation`/`evolution`: gunakan execution profile yang sah atau human approval pada sandbox-disabled mode (`EXECUTION.md` §1.1).
7. Kumpulkan production/verifier evidence; verification continuation dibatasi.
8. Finalkan trace/outcome saat `agent_settled`.
9. Antrekan reflection/curator secara asinkron.
10. Curated candidates mengikuti verification/promotion pipeline; tidak langsung aktif.

### Outer loop — mengubah harness

1. Pilih failure cluster dari train/dev/production evidence yang boleh diakses proposer.
2. Tetapkan objective, primary metric, evaluation budget, dan satu semantic mutation.
3. Validasi schema, protected diff, execution profile, dan policy.
4. Jalankan static/oracle/negative/sandbox checks sesuai profil.
5. Screen pada dev; hanya frozen candidate yang layak memakai heldout budget.
6. Evaluasi paired dengan independent-family dan uncertainty requirements.
7. Gate menghasilkan `promote`, `reject`, atau `inconclusive`.
8. `promote` berarti `gate_approved`, bukan langsung active.
9. Masuki canary otomatis yang eligible atau tunggu activation approval pada sandbox-disabled code path.
10. Monitor, rollback bila perlu, dan buat review/audit packet.

## 3. Genome / HarnessSpec

Genome adalah deskripsi immutable dari perilaku harness yang dapat direproduksi:

- prompt sections dan domain policy;
- active tools, descriptions, guidelines, dan permission presets;
- declarative workflow: planning, retry, verification, stopping, continuation limits;
- context/retrieval policy dan token budgets;
- skill versions dan memory snapshot;
- runtime parameters yang didukung provider;
- code module hashes dan execution profile untuk non-protected workers;
- parent candidate, domain, model compatibility, dan schema version.

Model, protected policy, verifier, gate thresholds, benchmark answers, sandbox config, approval records, dan audit keys **bukan mutation fields**.

Setiap run menyimpan `genome_hash`, resolved snapshot, execution backend/policy, dan memory snapshot. Perubahan library setelah run tidak boleh mengubah interpretasi historisnya.

## 4. Domain routing dan champions

Satu sumber kebenaran domain:

```text
shared core
├── coding
├── research
├── data
├── files
├── stateful-api
└── general
```

`interaction`, `safety`, `difficulty`, dan `recovery` adalah task dimensions, bukan domain tambahan.

- Router menggunakan metadata/explicit command terlebih dahulu, lalu classifier yang diukur.
- Setiap run mencatat predicted domain, confidence, dan final domain.
- Kandidat dapat menjadi champion hanya untuk satu profile bila regresi muncul di profile lain.
- Shared-core mutation membutuhkan evidence lintas domain yang lebih luas dan independent-family minimum lebih besar.
- Routing error adalah metrik tersendiri; salah route tidak menghapus task dari denominator.

## 5. Storage dan source of truth

Backend akhir menunggu capability probe; logical contracts tetap berlaku.

| Data | Penyimpanan yang direncanakan | Versioning/retention |
|---|---|---|
| Curated facts/lessons | Versioned JSONL/content records melalui `MemoryStore` | Provenance, status, tombstone; Git hanya setelah sanitized |
| Skills | `skills/<id>/SKILL.md` + manifest + evidence | Immutable version/content hash |
| Genomes/candidates/reports | Content-addressed manifests | Immutable parent/diff/hash |
| Raw traces/events/stats/FTS/queue | Local transactional store, kandidat awal SQLite | Redaction, retention, backup/recovery |
| Large run artifacts | Local content-addressed artifact store | Hash + lifecycle cleanup |
| Audit/deployment/approvals | Protected append-only records dengan linkage | Di luar writable candidate workspace |
| Train/dev/example benchmark | Versioned task/verifier/environment specs | Akses sesuai split |
| Heldout/golden/monitor private | Protected external root/service | Tidak berada di candidate-readable repository |

Raw traces tidak otomatis masuk Git. Curated memory tidak ditulis melalui SQLite shell atau model secara langsung.

### Persistence invariants

- Event IDs unik dan idempotent; event dedup tidak menggandakan memory.
- Trace finalization dan learning queue menggunakan transactional outbox atau ekuivalen.
- Snapshot immutable; champion/deployment update adalah atomic pointer operation.
- Schema migration backward-compatible atau menyediakan restore path.
- Background workers memakai identity/version, lease, timeout, dan crash recovery.
- Multi-device/multi-writer distribution menggunakan curated artifact merge, bukan shared SQLite file; detail di `MEMORY.md`.

## 6. Candidate dan deployment states

```text
draft
  → validating
  → [awaiting_execution_approval bila manual]
  → evaluating_dev
  → evaluating_heldout
  → gate_approved | rejected | paused

gate_approved
  → canary_early                       (auto-eligible)
  → awaiting_activation_approval       (sandbox-disabled code)

awaiting_activation_approval → approved scoped transition
canary_early → canary_expanded → active

validating/evaluating/canary → rejected | paused | quarantined
active/canary               → rolled_back
active                      → deprecated
```

`inconclusive` menghasilkan `paused`, bukan pass atau rollback. Human approval adalah control-plane transition dengan exact hash/scope/expiry. Tidak ada file flag yang dapat ditulis kandidat untuk mengubah state.

## 7. Verifier dan benchmark isolation

- Initial state dibuat dari task spec, bukan state kandidat sebelumnya.
- Verifier membaca final artifacts/state melalui read-only interface sempit.
- Hidden expected outputs dan verifier source tidak diberikan kepada agent/proposer.
- Coding tests diinjeksi fresh oleh trusted runner setelah candidate patch; kandidat tidak dapat mengganti/menghapus test untuk memperoleh pass.
- Wrong-patch, hardcoded-answer, verifier-tampering, dan negative controls wajib sesuai task type.
- Judge berperan terpisah dari proposer dan hanya menilai rubric sempit yang dikalibrasi.
- Memory dari run yang sedang dievaluasi tidak memengaruhi run berikutnya dalam comparison.
- Process-test execution mengikuti sandbox/approval policy walaupun kandidat bukan code mutation.

## 8. Planned source layout

```text
extensions/mc-evolnes/       # Pi adapter/client; bukan process boundary
├── index.ts
├── src/
│   ├── runtime/             # hooks, run context, budgets
│   ├── routing/
│   ├── trace/
│   ├── memory/              # store client, curator, retrieval
│   ├── genome/
│   └── evolution/           # non-protected proposers
└── tests/

control/                     # PROTECTED supervisor source
├── config/                  # protected-defaults.json (nilai default ber-ID)
├── gate/
├── deployment/
├── approvals/
├── watchdog/
└── audit/

execution/                   # runner protocol + protected launchers
├── declarative/
├── wasm/
├── linux/
└── windows/

benchmarks/
├── examples/                # public design fixtures; never promotion evidence
├── train/
├── dev/
└── external/

# Heldout/golden/monitor: external protected root, not this tree.
skills/
schemas/
docs/
var/                         # local runtime state; not committed
```

Source protected dapat berada di repository yang sama untuk maintainer review, tetapi runtime deployment harus mencegah candidate writes/imports dan menjaga process/capability boundary. Layout ini rencana sampai scaffold dibuat.

## 9. Concurrency, assignment, dan attribution

- Satu active canary per component/domain profile secara default.
- Session assignment sticky; task-level interleaving hanya untuk isolated tasks tanpa cross-session side effects.
- Baseline dan kandidat berjalan pada model/Pi/tool configuration yang comparable.
- Worker tidak mengevaluasi kandidat pada shared mutable workspace.
- Stateful benchmarks memakai isolated namespace/database/VM yang sesuai dan reset.
- Interaksi antar-kandidat dilarang selama comparison.
- Control/candidate memory namespaces terpisah; candidate writes tidak mencemari control.
- Low-volume canary memakai matched counts dan statistical readiness, bukan menunggu persentase traffic yang tidak realistis.

## 10. Failure behavior

| Kegagalan | Perilaku sistem |
|---|---|
| Trace/store unavailable | Learning/promotion off; degraded mode terlihat |
| Verifier unavailable/invalid | `unverified`, tahan promosi |
| Protected hash/process boundary mismatch | Block, containment, restore last-known-good |
| Sandbox enabled tetapi backend gagal | Tidak ada eksekusi kode; jangan fallback ke host |
| Sandbox disabled tanpa approval | `awaiting_*_approval`; tidak mengeksekusi/mengaktifkan kode |
| Candidate crash | Fallback control; ulangi signature sesuai policy lalu rollback |
| Ambiguous/inadequate statistics | `inconclusive`, pause rollout |
| Audit/approval store failure | Stop promotion/deployment transition |
| Memory item harmful | Quarantine item; rollback harness hanya bila systemic |
| Remote runner unavailable | Optional path gagal; tidak ada silent local unsandboxed execution |
