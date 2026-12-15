"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { addItem, removeItem } = require("../src/cart.js");
const { summarizeOrder } = require("../src/order.js");

test("empty cart: shipping flat, zero tax on shipping only", () => {
  const cart = { items: [] };
  const s = summarizeOrder(cart);
  assert.equal(s.subtotalCents, 0);
  assert.equal(s.shippingCents, 1500);
  assert.equal(s.taxCents, 165);
  assert.equal(s.totalCents, 1665);
});

test("two distinct items below free-shipping threshold", () => {
  let cart = { items: [] };
  cart = addItem(cart, "A", 12000, 2); // 24000, no discount
  cart = addItem(cart, "B", 3000, 1); // 3000
  const s = summarizeOrder(cart);
  assert.equal(s.subtotalCents, 27000);
  assert.equal(s.shippingCents, 1500);
  assert.equal(s.taxCents, 3135);
  assert.equal(s.totalCents, 31635);
});

test("quantity discount 5% at 5 units and 10% at 10 units", () => {
  let cart = { items: [] };
  cart = addItem(cart, "C", 10000, 5); // gross 50000, 5% => 47500
  cart = addItem(cart, "D", 20000, 10); // gross 200000, 10% => 180000
  const s = summarizeOrder(cart);
  assert.equal(s.subtotalCents, 227500);
  assert.equal(s.shippingCents, 0);
  assert.equal(s.taxCents, 25025);
  assert.equal(s.totalCents, 252525);
});

test("re-adding same sku accumulates qty and discount follows new qty", () => {
  let cart = { items: [] };
  cart = addItem(cart, "E", 8000, 3); // 24000
  cart = addItem(cart, "E", 8000, 2); // qty 5 => 5% of 40000 = 38000
  const s = summarizeOrder(cart);
  assert.equal(s.subtotalCents, 38000);
  assert.equal(s.shippingCents, 1500);
  assert.equal(s.taxCents, 4345);
  assert.equal(s.totalCents, 43845);
});

test("removeItem leaves remaining items priced correctly", () => {
  let cart = { items: [] };
  cart = addItem(cart, "F", 25000, 1);
  cart = addItem(cart, "G", 7000, 4); // 28000
  cart = removeItem(cart, "F");
  const s = summarizeOrder(cart);
  assert.equal(s.subtotalCents, 28000);
  assert.equal(s.shippingCents, 1500);
  assert.equal(s.taxCents, 3245);
  assert.equal(s.totalCents, 32745);
});
