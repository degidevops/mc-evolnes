# Keputusan desain

Status:

- **Accepted** — arah yang telah dipilih dalam diskusi.
- **Baseline** — rekomendasi awal untuk diuji/dikalibrasi, bukan hasil yang sudah terbukti.
- **Proposed** — detail teknis yang masih dapat berubah saat capability probe/prototipe.

| ID | Status | Keputusan | Konsekuensi |
|---|---|---|---|
| D-001 | Accepted | Evolusi Level 1 tidak mengubah bobot model. | Semua improvement harus berasal dari harness/artefak; export training dipisahkan. |
| D-002 | Accepted | Target agent umum dan transfer lintas project. | Dibutuhkan scope, domain profiles, sanitasi, dan transfer test. |
| D-003 | Accepted | Target akhir otomatis penuh, termasuk kode. | Sandbox, protected core, canary, rollback, dan post-promotion review wajib. |
| D-004 | Baseline | Pisahkan inner task loop dan outer evolution loop. | Learning dari run tidak langsung mengubah champion. |
| D-005 | Baseline | Shared core + coding/research/data/files/general profiles. | Promosi dapat lokal ke domain; champion global tidak dipaksakan. |
| D-006 | Baseline | Outcome terverifikasi menjadi dasar promosi. | Reflection dapat dibuat dari semua run, tetapi evidence menentukan status. |
| D-007 | Baseline | Gunakan vektor metrik dan Pareto, bukan skor tunggal. | Safety/coverage/cost tidak tersembunyi dalam rata-rata. |
| D-008 | Proposed | Git untuk curated versioned content; SQLite di belakang store untuk trace/index/stats/queue. | Capability probe dan migration path diperlukan; raw trace tidak otomatis di-commit. |
| D-009 | Baseline | Split `train/dev/heldout/golden/monitor`, plus `external`. | Split family-disjoint dan akses dibatasi untuk mengurangi adaptive overfitting. |
| D-010 | Baseline | Portfolio awal 60 tugas, 24/24/12 difficulty, ≥75% deterministic. | Angka dikalibrasi dari baseline noise dan penggunaan nyata. |
| D-011 | Baseline | Satu mutasi per kandidat dan snapshot evaluasi beku. | Attribution lebih jelas; throughput dibatasi demi validitas. |
| D-012 | Baseline | Kode/prompt canary `offline → 5% → 25% → 100%`. | Count/domain coverage dan confidence lebih penting daripada waktu saja. |
| D-013 | Baseline | Memory memakai shadow + scoped A/B, bukan traffic split pada shared store. | Control tidak terkontaminasi; item dapat di-quarantine terpisah. |
| D-014 | Baseline | Watchdog membedakan abort, pause, quarantine, dan rollback. | Respons proporsional; integrity failure tetap immediate rollback. |
| D-015 | Baseline | Continuous monitoring memakai fixed window atau sequential statistics. | Repeated peeking dengan fixed-horizon p-value dilarang. |
| D-016 | Baseline | Benchmark wajib oracle, negative controls, reset, dan verifier audit. | Task rusak di-quarantine; pass tidak otomatis berarti benar. |
| D-017 | Baseline | Public benchmark bukan training set evolver secara default. | Dipakai sebagai external anchor; penggunaan untuk belajar dicatat. |
| D-018 | Accepted | Post-promotion review untuk kode bersifat asinkron, bukan persetujuan manual sebelum promosi. | Review trigger, audit, fast rollback, dan kill switch harus selalu aktif. |
| D-019 | Baseline | Auto-code hanya aktif setelah non-code gate terkalibrasi dan sandbox nyata tersedia. | Tanpa sandbox memadai, kode kandidat tidak boleh dipromosikan otomatis. |
| D-020 | Baseline | Ambang operasional adalah protected config yang dapat dikalibrasi, bukan genome. | Evolver tidak dapat melonggarkan syarat kelulusannya sendiri. |

## Perubahan keputusan

Gunakan bagian ini sebagai log ringkas ketika keputusan diganti. Cantumkan alasan, bukti, tanggal, dokumen yang berubah, dan apakah evaluasi lama masih comparable.

Belum ada perubahan setelah baseline awal.
