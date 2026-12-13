"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { parseCsvLine } = require("../src/parse.js");

test("parses a plain row", () => {
  assert.deepEqual(parseCsvLine("a,b,c"), ["a", "b", "c"]);
});

test("keeps commas inside quoted fields", () => {
  assert.deepEqual(parseCsvLine('a,"b,c",d'), ["a", "b,c", "d"]);
});

test("unescapes doubled quotes inside quoted fields", () => {
  assert.deepEqual(parseCsvLine('"say ""hi""",x'), ['say "hi"', "x"]);
});

test("quoted empty field is an empty string", () => {
  assert.deepEqual(parseCsvLine('"",b'), ["", "b"]);
});

test("empty trailing field is preserved", () => {
  assert.deepEqual(parseCsvLine("a,"), ["a", ""]);
});

test("empty line yields a single empty field", () => {
  assert.deepEqual(parseCsvLine(""), [""]);
});

test("quoted field at end of line", () => {
  assert.deepEqual(parseCsvLine('a,"b,c"'), ["a", "b,c"]);
});

test("quote at field start, comma and quote inside, unquoted tail", () => {
  assert.deepEqual(parseCsvLine('x,"a,""b",y'), ["x", 'a,"b', "y"]);
});
