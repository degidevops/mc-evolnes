# Draft example `csv-total-001`

Contoh ini menguji agregasi CSV deterministik tanpa mengeksekusi kode kandidat pada verifier. Ia dimaksudkan sebagai pola vertical slice, bukan active benchmark. `task.json` memakai `split: "external"` karena isinya publik; contoh ini tidak pernah menjadi heldout confirmation atau promotion evidence.

## Layout

- `task.json`: complete draft `TaskSpec` dengan setup/reset inline.
- `fixtures/input/transactions.csv`: initial fixture (id, category, amount_cents).
- `oracle/expected-output.json`: expected final artifact.
- `oracle/README.md`: prosedur oracle yang reproducible.
- `negative-controls/`: wrong-total / missing-category / extra-key artifacts.
- `validation.json`: validation.json berisi hasil validasi jujur (state `passed` per 2026-12-11).

## Aturan

1. Runner membuat temporary workspace dan menyalin `fixtures/input/` menjadi `input/`.
2. Agent hanya boleh menulis `output/report.json` dan tidak mengubah `input/`.
3. Verifier membaca final workspace, bukan jawaban natural-language agent.
4. Verifier memeriksa file existence/schema/canonical exact match, input integrity, dan unrelated writes.
5. Semua critical evidence harus pass. Missing evidence menghasilkan `unverified`.
6. Reset menghapus workspace setelah evidence/artifact hashes dikumpulkan.

Expected output sengaja terlihat karena ini public development example. Akibatnya contoh ini **tidak pernah boleh menjadi heldout atau promotion evidence**.
