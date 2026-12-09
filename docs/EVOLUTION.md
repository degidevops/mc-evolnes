# Evolusi harness

## 1. Mutation surface

| Layer | Contoh mutasi | Risiko awal |
|---|---|---|
| Memory | Scope, retrieval, lesson/fact/skill activation | Low–high; stateful dan dapat menyebar |
| Prompt | Section, guideline, domain instruction | Medium |
| Tool policy | Description, selection, usage guidance | Medium–high |
| Workflow | Plan/act/verify order, retry, stopping | Medium–high |
| Context | Windowing, compaction policy, memory budget | Medium |
| Parameters | Thinking/token budget atau provider-supported parameters | Medium |
| Code | Module non-protected di extension | High |

Tidak dievolusikan: bobot model, protected security policy, tool guard, verifier/benchmark, gate/thresholds, rollback/watchdog, audit integrity, dan protected schemas.

## 2. Candidate discipline

Setiap kandidat memiliki:

- parent genome dan immutable candidate hash;
- satu semantic mutation dan domain target;
- failure-cluster/source-event references;
- diff dan proposer version;
- risk tier dan required evaluation suite;
- model/Pi/tool compatibility;
- evaluation reports dan gate decision;
- canary/deployment/rollback history.

Beberapa edit kecil diperbolehkan hanya jika bersama-sama membentuk satu semantic change. Jangan menggabungkan prompt, retrieval, dan tool mutation lalu mengatribusikan improvement ke salah satunya.

## 3. Proposer

Proposer awal adalah reflective single-step optimizer:

1. Cluster failures berdasarkan domain, failure signature, verifier evidence, dan tool behavior.
2. Baca hanya traces/tasks yang diizinkan untuk split tersebut.
3. Pilih satu hypothesis yang dapat diuji.
4. Hasilkan mutation, expected mechanism, dan falsification criteria.
5. Validasi schema/protected diff sebelum evaluasi.
6. Catat kegagalan proposal agar tidak mengulang mutasi yang sama tanpa evidence baru.

GEPA menjadi inspirasi untuk reflective mutation berbasis execution traces dan Pareto candidates; bukan berarti seluruh algoritmanya harus disalin. MCTS/AFlow-like workflow search ditunda sampai single-step mutation terbukti memberi sinyal yang melebihi biayanya.

## 4. Pareto portfolio

Jangan hanya menyimpan satu champion berdasarkan rata-rata. Pertahankan kandidat yang memiliki trade-off berbeda:

```text
correctness ↑  coverage ↑  reliability ↑
cost ↓         latency ↓    safety violations = 0
```

- Champion dapat berbeda per domain/model/budget.
- Shared-core candidate harus dibandingkan lintas domain.
- Kandidat dengan correctness tinggi tetapi coverage runtuh tidak otomatis unggul.
- Kandidat mahal dapat dipertahankan sebagai specialist jika ada profile yang membutuhkannya, bukan dipromosikan global.
- Candidate archive menyimpan rejected/inconclusive results untuk mencegah repeated search dan mendukung meta-analysis.

## 5. Evaluation dan gate

Gerbang deterministic memeriksa, secara berurutan:

1. Schema dan protected-hash validity.
2. Safety/security/policy violations.
3. Infrastructure validity dan verifier coverage.
4. Minimum task/domain/repetition requirements.
5. Correctness/success improvement atau non-regression sesuai objective.
6. Answer coverage, confident-wrong, dan over-refusal constraints.
7. Reliability dan pass-to-pass regression.
8. Cost/latency/tool budgets.
9. Statistical effect dan uncertainty.
10. Canary readiness dan rollback readiness.

Output: `promote`, `reject`, atau `inconclusive`. LLM tidak menulis keputusan gate secara langsung. Angka operasional awal ada di `OPERATIONS.md` dan disimpan sebagai protected config.

## 6. Memory/skill evolution

- Lesson membutuhkan failure replay yang berubah menjadi pass tanpa regresi.
- Fact membutuhkan source/trust/time validity; web content tetap untrusted input.
- Skill membutuhkan repeated verified success dan transfer evidence sesuai scope.
- Memory candidates memakai shadow/scoped A-B, bukan shared-store canary.
- Per-item kill switch/quarantine lebih diutamakan daripada rollback seluruh genome bila isolation memungkinkan.

Detail di `MEMORY.md`.

## 7. Code evolution — otomatis penuh dengan batas keras

Target yang dipilih adalah otomatis penuh termasuk kode, dengan sandbox dan review pasca-promosi. Ini bukan berarti kode langsung aktif hanya karena tests lulus.

Pipeline wajib:

```text
non-protected diff
  → schema + protected manifest
  → static/dependency/security checks
  → unit/integration/behavioral tests
  → sandboxed dev/heldout evaluation
  → deterministic gate
  → staged canary
  → active + asynchronous review packet
  → monitoring dan fast rollback
```

### Syarat yang tidak dapat dinegosiasi

- Sandbox memiliki filesystem/network/environment/resource limits nyata.
- Reviewer/rollback/control plane berjalan di luar kode kandidat.
- `last_known_good` dapat dipulihkan setelah crash atau interrupted upgrade.
- State/schema migration backward-compatible atau undoable.
- Candidate hanya dapat menulis module yang diizinkan manifest.
- Sandbox atau audit unavailable berarti auto-promotion kode **disabled**, bukan fallback tanpa perlindungan.

## 8. Post-promotion review

Review asinkron wajib untuk setiap code promotion. Packet berisi:

- motivation dan failure evidence;
- full diff dan content hashes;
- tests/oracle/negative controls;
- benchmark/canary metrics dan uncertainty;
- residual risks, dependencies, dan permissions;
- state migration dan rollback instructions;
- deployment/incident links.

Review dapat menghasilkan `confirmed`, `needs-change`, atau `rollback`; semuanya masuk audit. Review tidak menjadi manual approval gate sebelum promosi, tetapi kill switch selalu tersedia.

## 9. Stop conditions dan search budget

Evolution cycle berhenti atau menurunkan otonomi ketika:

- protected violation atau suspected data exfiltration;
- evaluator disagreement/flakiness membuat hasil tidak dapat dipercaya;
- repeated false promotions/rollbacks;
- candidate search melewati token/time/cost budget;
- improvement hanya muncul pada train/dev dan tidak transfer;
- benchmark contamination atau task leakage terdeteksi;
- drift membuat baseline lama tidak comparable.

Evolver tidak boleh meningkatkan budget atau melonggarkan stop conditions sendiri.

## 10. Training-data by-product

Trajectory dan comparisons dapat diekspor setelah filtering:

- successful verified trajectories untuk SFT;
- baseline-vs-improved atau rejected-vs-promoted pairs untuk preferences;
- failure→replay→repair sequences;
- calibrated abstention dan unsafe/rollback examples.

Setiap record memiliki provenance, evidence, versions, privacy/license labels, dan dedup hash. Private holdout, secret, raw sensitive data, dan hidden chain-of-thought tidak diekspor secara default. Training/model modification berada di luar runtime evolution loop.
