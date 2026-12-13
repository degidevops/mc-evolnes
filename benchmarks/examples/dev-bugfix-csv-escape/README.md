# dev-bugfix-csv-escape (public dev example)

Latihan bugfix ringan __publik__ untuk mengukur/membandingkan kandidat harness secara
jujur di split pengembangan — BUKAN promotion evidence dan BUKAN heldout.

Alur:

1. `npm run build`
2. `npm run replay -- benchmarks/examples/dev-bugfix-csv-escape/task.json all`

Fixture berisi `src/parse.js` (parser naif) + `test/parse.test.js`. Oracle =
`oracle/fixed-parse.js` (state machine satu-pass). Negative controls =
`quotes-no-escape.js` (handle koma di quotes, gagal escape `""`) dan
`escape-no-commas.js` (handle `""`, gagal koma di dalam quotes). Keduanya harus GAGAL.
