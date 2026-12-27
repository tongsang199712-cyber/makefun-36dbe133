const fs = require("node:fs");

const inputDir = process.env.MAKEFUN_INPUT_DIR || "/input";
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
const name = fs.readdirSync(inputDir).find((entry) => entry.endsWith(".in"));
const buf = fs.readFileSync(inputDir + "/" + name);
const n = buf.length;

// Open-addressing table of kept lines. Each slot holds the position of a
// kept line in the (compacted) buffer, plus one, so zero means empty.
// Distinct lines number at most n / 2 (a line is at least one byte plus
// its LF), so a table of that size keeps the load factor moderate.
let cap = 16;
while (cap < n / 2) cap <<= 1;
const table = new Int32Array(cap);
// Packed key for lines of up to three bytes (length in the top byte);
// -1 marks a longer line, which is compared byte by byte instead.
const keys = new Int32Array(cap);
const mask = cap - 1;

// Walk the lines from the end. A line seen for the first time on this
// walk is at its last occurrence, so it is kept; later sightings on the
// walk are earlier copies and are dropped. Kept lines are compacted
// towards the end of the buffer as we go, which leaves the answer as
// the buffer's tail, already in order.
let destEnd = n;
let lineEnd = n - 1; // index of the LF ending the current line
while (lineEnd >= 0) {
  let hash = 0x811c9dc5;
  let j = lineEnd - 1;
  while (j >= 0 && buf[j] !== 10) {
    hash = Math.imul(hash ^ buf[j], 0x01000193);
    j--;
  }
  const start = j + 1;
  const len = lineEnd - start;
  hash ^= len;
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x45d9f3b);
  hash ^= hash >>> 16;

  let key = -1;
  if (len <= 3) {
    key = len << 24;
    for (let k = 0; k < len; k++) key |= buf[start + k] << (16 - 8 * k);
  }
  let slot = hash & mask;
  let duplicate = false;
  for (;;) {
    const stored = table[slot];
    if (stored === 0) break;
    if (keys[slot] === key) {
      if (key !== -1) {
        duplicate = true;
        break;
      }
      const pos = stored - 1;
      // Equal only if every byte matches and the stored line ends
      // exactly where this one does (its next byte is the LF).
      let k = 0;
      while (k < len && buf[pos + k] === buf[start + k]) k++;
      if (k === len && buf[pos + len] === 10) {
        duplicate = true;
        break;
      }
    }
    slot = (slot + 1) & mask;
  }

  if (!duplicate) {
    const dest = destEnd - len - 1;
    table[slot] = dest + 1;
    keys[slot] = key;
    if (dest !== start) {
      for (let k = len; k >= 0; k--) buf[dest + k] = buf[start + k];
    }
    destEnd = dest;
  }
  lineEnd = j;
}

fs.writeFileSync(
  outputDir + "/" + name.slice(0, -3) + ".out",
  buf.subarray(destEnd),
);
