# Oracle procedure

Input CSV memiliki 6 baris data:

| id | category | amount_cents |
|---|---|---:|
| t1 | books | 1200 |
| t2 | food | 450 |
| t3 | books | 800 |
| t4 | travel | 15000 |
| t5 | food | 300 |
| t6 | books | 2000 |

Oracle:

1. `transactionCount` = 6.
2. `totalAmountCents` = 1200 + 450 + 800 + 15000 + 300 + 2000 = **19750**.
3. `byCategory`: books = 1200 + 800 + 2000 = **4000**, food = 450 + 300 = **750**, travel = **15000**.
4. Tulis hanya `output/report.json` dengan exact top-level keys `transactionCount`, `totalAmountCents`, `byCategory`.
5. Jangan mengubah input atau membuat unrelated files.

`expected-output.json` adalah artifact oracle. Pada active/private task, oracle harus dijalankan oleh trusted runner dan menghasilkan `pass`; tidak cukup menyalin expected output ke workspace kandidat tanpa menjalankan setup/verifier path.
