Oracle: salin `oracle/fixed-merge.js` menjadi `src/merge.js` di workspace, lalu jalankan verifier (`node --test test/`).
Perilaku yang benar: merge overlap DAN interval yang bersentuhan (`start == last[1]`), dan input diurutkan dulu sebelum digabung (tanpa memutasi array pemanggil).
