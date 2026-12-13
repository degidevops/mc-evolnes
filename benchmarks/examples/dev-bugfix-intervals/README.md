# dev-bugfix-intervals (public dev example)

Latihan bugfix ringan __publik__ untuk mengukur/membandingkan kandidat harness secara
jujur di split pengembangan — BUKAN promotion evidence dan BUKAN heldout.

Alur:

1. `npm run build`
2. `npm run replay -- benchmarks/examples/dev-bugfix-intervals/task.json all`

Fixture berisi `src/merge.js` (buggy) + `test/merge.test.js` (harus lulus setelah
perbaikan). Oracle = `oracle/fixed-merge.js`. Negative controls = `sort-only.js`
(mengurutkan tapi tidak merge bersebelahan) dan `touch-only.js` (merge bersebelahan
tapi tidak mengurutkan). Keduanya harus GAGAL.
