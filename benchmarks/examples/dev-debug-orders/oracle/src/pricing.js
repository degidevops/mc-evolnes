"use strict";
function lineTotalCents(item) {
  const gross = item.qty * item.priceCents;
  const rate = item.qty >= 10 ? 10 : item.qty >= 5 ? 5 : 0;
  return gross - Math.floor((gross * rate) / 100);
}
function subtotalCents(cart) {
  return cart.items.reduce((sum, it) => sum + lineTotalCents(it), 0);
}
module.exports = { lineTotalCents, subtotalCents };
