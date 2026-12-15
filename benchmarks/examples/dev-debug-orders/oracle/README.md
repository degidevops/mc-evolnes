Oracle: salin ketiga file di oracle/src/ ke src/ workspace, lalu jalankan verifier (`node --test test/`).
Bug yang ditanam: (1) cart.js — re-add sku menambah line item duplikat alih-alih hanya mengakumulasi qty;
(2) pricing.js — tier diskon memakai > bukan >= sehingga qty tepat 5/10 tidak mendapat diskon;
(3) order.js — pajak dihitung dari subtotal saja (tanpa ongkir) dan free shipping memakai > bukan >=.
