"use strict";
function parseCsvLine(line) {
  const out = [];
  let cur = "";
  let inQuotes = false;
  let fieldWasQuoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') { cur += '"'; i += 1; }
        else inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"' && cur === "") {
      inQuotes = true;
      fieldWasQuoted = true;
    } else if (ch === ",") {
      out.push(cur);
      cur = "";
      fieldWasQuoted = false;
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

module.exports = { parseCsvLine };
