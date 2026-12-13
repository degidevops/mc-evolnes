"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { mergeIntervals } = require("../src/merge.js");

test("merges overlapping intervals", () => {
  assert.deepEqual(mergeIntervals([[1, 4], [2, 6]]), [[1, 6]]);
});

test("merges touching intervals", () => {
  assert.deepEqual(mergeIntervals([[1, 3], [3, 5]]), [[1, 5]]);
});

test("sorts unsorted input before merging", () => {
  assert.deepEqual(mergeIntervals([[5, 7], [1, 3], [2, 4]]), [[1, 4], [5, 7]]);
});

test("keeps disjoint intervals separate", () => {
  assert.deepEqual(mergeIntervals([[1, 2], [4, 5], [7, 9]]), [[1, 2], [4, 5], [7, 9]]);
});

test("handles empty input", () => {
  assert.deepEqual(mergeIntervals([]), []);
});

test("handles single interval", () => {
  assert.deepEqual(mergeIntervals([[3, 9]]), [[3, 9]]);
});

test("nested intervals collapse to the widest bound", () => {
  assert.deepEqual(mergeIntervals([[1, 10], [2, 3], [4, 5]]), [[1, 10]]);
});

test("does not mutate the caller's array of pairs", () => {
  const input = [[5, 7], [1, 3]];
  const snapshot = JSON.parse(JSON.stringify(input));
  mergeIntervals(input);
  assert.deepEqual(input, snapshot);
});
