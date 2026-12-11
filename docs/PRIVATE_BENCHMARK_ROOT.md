# External private benchmark root

Project ini **tidak pernah** menyimpan heldout/golden/monitor di dalam tree repository ini. Semua materi benchmark privat berada di **external protected root** di luar candidate-readable tree, misalnya `/srv/mc-evolnes-benchmark/` (bukan di dalam repo ini, bukan di home directory kandidat, bukan di artifact yang diekspor).

## Aturan

- Root dilindungi OS-level ACL: hanya akun/runner evaluasi (`benchmark-runner`) yang boleh baca; kandidat, agent, dan CI umum tidak punya akses.
- Repo ini hanya menyimpan: split `external` (materi publik), task specs placeholder, dan dokumentasi. Direktori `benchmarks/heldout/`, `benchmarks/golden/`, dan `benchmarks/monitor/` ada di `.gitignore` sebagai pertahanan berlapis, **bukan** sebagai tempat penyimpanan.
- Lokasi root diberikan ke runner lewat environment variable `MC_EVOLNES_BENCHMARK_ROOT` pada saat evaluasi, tidak pernah lewat file di repo.
- Isi yang diharapkan: `heldout/`, `golden/`, `monitor/`, masing-masing dengan metadata provenance dan akses tercatat di audit log.
- Rotasi/karantina: berkas yang bocor ke konteks agent dianggap tercemar; ganti seed/instance, tandai split tidak valid, dan buat version baru (jangan "diperbaiki" in-place).
- Backup dan akses diaudit; tidak ada salinan di laptop pengembang atau di CI cache.

## Status saat ini

Belum ada private data. Fase benchmark (lihat `docs/BENCHMARK.md` dan `docs/ROADMAP` di PLAN.md) baru boleh menyentuh root ini setelah protected boundary Fase 0 terbukti lewat test dan review.
