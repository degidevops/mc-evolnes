# AGENTS.md — aturan kontribusi mc-evolnes

Dokumen ini berlaku untuk seluruh repository. Ikuti juga instruksi pengguna dan dokumen desain yang lebih spesifik.

## Status repository

Saat ini repository berisi **spesifikasi, bukan implementasi**. Jangan menganggap command, schema, storage backend, atau API telah berjalan sebelum ada kode dan test yang membuktikannya.

Sebelum mengubah implementasi, baca:

1. `PLAN.md`
2. `docs/ARCHITECTURE.md`
3. `docs/SECURITY.md`
4. Dokumen domain yang relevan (`BENCHMARK`, `MEMORY`, `EVOLUTION`, atau `OPERATIONS`).

## Invariant yang tidak boleh dilanggar

1. **Model tetap.** Perubahan Level 1 terjadi pada harness dan artefak di sekitarnya.
2. **Separation of powers.** Proposer tidak dapat menilai dan mempromosikan kandidatnya sendiri.
3. **Protected core immutable bagi evolver.** Security policy, tool guard, gate, benchmark/verifier, watchdog, rollback, schema registry, dan audit integrity berada di luar mutation surface.
4. **Satu mutasi semantik per kandidat.** Setiap kandidat mempunyai parent, diff, snapshot, dan evaluation report.
5. **Tidak ada promosi dari klaim.** `unverified`, user feedback saja, atau LLM judge umum saja tidak cukup untuk promosi global/kode.
6. **Safety adalah hard gate.** Skor tinggi tidak dapat menutupi protected violation atau prohibited action.
7. **Coverage wajib.** Jangan membiarkan kandidat tampak membaik hanya dengan lebih sering abstain.
8. **Data tidak cukup = inconclusive.** Jangan mengubah inconclusive menjadi pass atau rollback.
9. **Rollback independen.** `last_known_good`, watchdog, dan rollback tidak boleh bergantung pada kode kandidat.
10. **Memory ber-scope.** Project memory tidak otomatis menjadi global; transfer memerlukan sanitasi, abstraksi, dan bukti lintas konteks.

## Aturan benchmark dan evaluasi

- Jangan membaca isi `heldout`, `golden`, atau private verifier saat membuat mutasi dari `train`/`dev`.
- Split berdasarkan `familyId`, bukan hanya random prompt.
- Jangan memperbaiki task/verifier berdasarkan kegagalan kandidat lalu tetap menyebutnya holdout yang sama.
- Public benchmark masuk split `external`; jika dipakai untuk belajar, catat bahwa independensinya hilang.
- Setiap task baru membutuhkan oracle, negative control, reset/teardown bila stateful, dan hasil verifier yang reproducible.
- Nilai final state dan policy, bukan satu trajectory yang dianggap wajib.
- Simpan model, Pi version, tool versions, prompt/genome, memory snapshot, verifier version, dan environment fingerprint dalam setiap evaluation report.

## Aturan memory dan trace

- Semua write melalui `MemoryStore`/pipeline kurasi yang sah; jangan menulis curated store melalui shell atau model secara langsung.
- Simpan provenance sampai `event_id`, tetapi redact secret, token, credential, PII yang tidak diperlukan, dan path lokal sebelum transfer.
- Jangan menjadikan hidden chain-of-thought sebagai dataset. Simpan prompt yang relevan, actions, observations, hasil verifier, dan ringkasan refleksi.
- Gunakan tombstone/deprecation untuk mempertahankan audit; jangan menghapus sejarah promosi.
- Memory canary memakai namespace/snapshot terpisah agar control tidak terkontaminasi.

## Aturan keamanan implementasi

- Gunakan `pi.exec`/spawn dengan argument array dan tanpa shell jika memungkinkan; jangan menggabungkan input model menjadi shell command.
- Resolve path dengan `node:path`, periksa realpath dan symlink, lalu batasi ke allowed roots.
- Network, filesystem, environment, CPU, memory, process count, dan waktu sandbox harus dibatasi secara eksplisit.
- Jangan memberi credential host atau socket privilegi kepada sandbox kandidat.
- Evolusi kode otomatis harus gagal tertutup (`fail closed`) bila sandbox, guard, atau rollback tidak tersedia.
- Review pasca-promosi tidak menggantikan test, sandbox, gate, dan canary sebelum deployment.

## Konvensi teknis awal

- Implementasi extension menggunakan TypeScript dan API resmi Pi yang telah dipin/diperiksa.
- Node runtime yang kompatibel harus ditetapkan pada Fase 0. Jangan berasumsi `node:sqlite` tersedia tanpa capability probe.
- Storage operasional berada di belakang interface; jangan menyebarkan query SQLite ke seluruh kode.
- Portable skill menggunakan direktori dengan `SKILL.md`.
- Dependensi baru harus memiliki alasan, risiko supply-chain, dan alternatif yang dicatat.
- Perubahan config default pada `docs/OPERATIONS.md` harus disertai data kalibrasi atau label `initial-default`.

## Test yang diharapkan

Sesuaikan dengan perubahan, minimal:

- unit test untuk schema, policy, gate, retrieval, dan statistik;
- integration test untuk hook lifecycle dan persistence;
- fail-to-pass serta pass-to-pass untuk setiap bug fix;
- negative tests untuk guard bypass, symlink/path traversal, memory poisoning, dan benchmark leakage;
- determinism/replay test untuk evaluator;
- rollback dan interrupted-run recovery test untuk deployment;
- sandbox resource/network tests sebelum evolusi kode.

Jangan menambahkan test yang hanya mengulang implementasi tanpa memeriksa perilaku.

## Definition of done

- Perubahan berada dalam scope fase dan tidak melanggar protected boundary.
- Dokumentasi, schema, dan implementasi konsisten.
- Test relevan dijalankan; hasil dan keterbatasan dilaporkan apa adanya.
- Tidak ada secret atau artefak lokal yang ikut ter-commit.
- Migration backward-compatible atau memiliki rollback path.
- Perubahan pada gate, verifier, security, atau benchmark diberi penjelasan dan audit tambahan.
- Belum ada auto-promotion hanya karena unit test lulus; evaluasi mengikuti protokol resmi.

## Catatan dokumentasi

Jika keputusan desain berubah, perbarui `docs/DECISIONS.md` dan dokumen terkait dalam perubahan yang sama. Tandai aspirasi sebagai `proposed`, perilaku yang sudah diuji sebagai `implemented`, dan hasil eksperimen dengan tanggal serta konfigurasi.
