"use strict";
// Perbaikan setengah: menggabungkan interval yang bersentuhan, tetapi TIDAK mengurutkan input.
function mergeIntervals(intervals) {
  const out = [];
  for (const iv of intervals) {
    const [start, end] = iv;
    const last = out[out.length - 1];
    if (last && start <= last[1]) {
      if (end > last[1]) last[1] = end;
    } else {
      out.push([start, end]);
    }
  }
  return out;
}

module.exports = { mergeIntervals };
