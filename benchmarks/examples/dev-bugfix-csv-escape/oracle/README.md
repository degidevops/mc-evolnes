Oracle: salin `oracle/fixed-parse.js` menjadi `src/parse.js` di workspace, lalu jalankan verifier (`node --test test/`).
Perilaku yang benar: state machine satu-проход — field quoted boleh berisi koma; `""` di dalam field quoted berarti satu double-quote literal; karakter setelah closing quote ditangani sebagai bagian dari field berikutnya.
