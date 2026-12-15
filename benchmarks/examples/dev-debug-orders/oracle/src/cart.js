"use strict";
function addItem(cart, sku, priceCents, qty = 1) {
  const items = cart.items.slice();
  const idx = items.findIndex((it) => it.sku === sku);
  if (idx >= 0) {
    items[idx] = { ...items[idx], qty: items[idx].qty + qty };
  } else {
    items.push({ sku, priceCents, qty });
  }
  return { items };
}
function removeItem(cart, sku) {
  return { items: cart.items.filter((it) => it.sku !== sku) };
}
module.exports = { addItem, removeItem };
