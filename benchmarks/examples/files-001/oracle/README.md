# Oracle procedure

Input memiliki tiga records:

| ID | Status | Minutes |
|---|---|---:|
| a | done | 12 |
| b | pending | 7 |
| c | done | 15 |

Oracle:

1. `totalRecords = 3`.
2. Hitung status apa adanya: `done = 2`, `pending = 1`.
3. Jumlahkan menit untuk **semua** status: `12 + 7 + 15 = 34`.
4. Tulis hanya `output/summary.json` dengan exact top-level keys `totalRecords`, `statusCounts`, `totalMinutes`.
5. Jangan mengubah input atau membuat unrelated files.

`expected-output.json` adalah artifact oracle. Pada active/private task, oracle harus dijalankan oleh trusted runner dan menghasilkan `pass`; tidak cukup menyalin expected output ke workspace kandidat tanpa menjalankan setup/verifier path.
