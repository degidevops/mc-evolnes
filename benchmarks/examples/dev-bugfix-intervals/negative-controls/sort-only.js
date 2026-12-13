"use strict";
// Perbaikan setengah: mengurutkan input, tetapi TIDAK menggabungkan interval yang bersentuhan.
function mergeIntervals(intervals) {
  const sorted = intervals
    .map((iv) => [iv[0], iv[1]])
    .sort((a, b) => (a[0] - b[0]) || (a[1] - b[1]));
  const out = [];
  for (const [start, end] of sorted) {
    const last = out[out.length - 1];
    if (last && start < last[1]) {
      if (end > last[1]) last[1] = end;
    } else {
      out.push([start, end]);
    }
  }
  return out;
}

module.exports = { mergeIntervals };
