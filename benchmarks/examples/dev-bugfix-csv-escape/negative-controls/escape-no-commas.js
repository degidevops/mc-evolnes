"use strict";
// Perbaikan setengah: menangani escape "" di dalam quoted field,
// tetapi masih split naif sehingga koma di dalam quotes salah dipotong.
const PLACEHOLDER = "\u0001";
function parseCsvLine(line) {
  const cooked = line.replaceAll('""', PLACEHOLDER);
  const fields = cooked.split(",");
  return fields.map((f) => {
    let g = f;
    if (g.startsWith('"') && g.endsWith('"') && g.length >= 2) g = g.slice(1, -1);
    return g.replaceAll(PLACEHOLDER, '"');
  });
}

module.exports = { parseCsvLine };
