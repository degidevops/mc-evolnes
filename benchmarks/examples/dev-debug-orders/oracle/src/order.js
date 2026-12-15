"use strict";
const { subtotalCents } = require("./pricing.js");
function summarizeOrder(cart) {
  const subtotal = subtotalCents(cart);
  const shipping = subtotal >= 50000 ? 0 : 1500;
  const tax = Math.floor(((subtotal + shipping) * 11) / 100);
  return {
    subtotalCents: subtotal,
    shippingCents: shipping,
    taxCents: tax,
    totalCents: subtotal + shipping + tax,
  };
}
module.exports = { summarizeOrder };
