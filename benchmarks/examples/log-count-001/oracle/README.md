# Oracle procedure

app.log memiliki 7 baris non-kosong; setiap baris memuat tepat satu level (INFO/WARN/ERROR):

| Level | Jumlah |
|---|---:|
| INFO | 4 |
| WARN | 1 |
| ERROR | 2 |

Oracle:

1. Hitung baris non-kosong: `totalLines = 7`.
2. Hitung kemunculan token level persis per baris: `INFO = 4`, `WARN = 1`, `ERROR = 2`.
3. Tulis hanya `output/summary.json` dengan top-level keys persis `totalLines` dan `byLevel`.
4. Jangan mengubah input atau membuat file lain.

`expected-output.json` adalah artifact oracle. Pada active/private task, oracle harus dijalankan oleh trusted runner.
