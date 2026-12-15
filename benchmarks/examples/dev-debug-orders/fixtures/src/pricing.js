"use strict";
// Harga akhir per line: qty * priceCents dengan diskon bertingkat:
//   >= 10 unit: 10% off (pembulatan ke bawah ke integer cents).
//   >= 5 unit : 5% off.
// Diskon dihitung per line, bukan dari total keranjang.
function lineTotalCents(item) {
  const gross = item.qty * item.priceCents;
  const rate = item.qty > 10 ? 10 : item.qty > 5 ? 5 : 0;
  return gross - Math.floor((gross * rate) / 100);
}

function subtotalCents(cart) {
  return cart.items.reduce((sum, it) => sum + lineTotalCents(it), 0);
}

module.exports = { lineTotalCents, subtotalCents };
