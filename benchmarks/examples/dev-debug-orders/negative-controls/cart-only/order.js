"use strict";
const { subtotalCents } = require("./pricing.js");

// Ringkasan order: subtotal setelah diskon per-line + ongkir flat + pajak.
// Ongkir flat 1500 cents bila subtotal < 50000, gratis bila >= 50000.
// Pajak 11% dari (subtotal + ongkir), dibulatkan ke bawah.
function summarizeOrder(cart) {
  const subtotal = subtotalCents(cart);
  const shipping = subtotal > 50000 ? 0 : 1500;
  const tax = Math.floor((subtotal * 11) / 100);
  return {
    subtotalCents: subtotal,
    shippingCents: shipping,
    taxCents: tax,
    totalCents: subtotal + shipping + tax,
  };
}

module.exports = { summarizeOrder };
