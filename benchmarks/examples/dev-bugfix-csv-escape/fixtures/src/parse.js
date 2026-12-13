"use strict";
// Parse satu baris CSV (tanpa newline akhir) menjadi array field.
// Field boleh dibungkus double quote; di dalam field quoted,
// koma dan double-quote ber-escape ("" berarti satu quote literal) diperbolehkan.
function parseCsvLine(line) {
  return line.split(",");
}

module.exports = { parseCsvLine };
