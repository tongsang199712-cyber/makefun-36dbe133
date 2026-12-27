import fs from "node:fs";

// Keep each distinct line once, at its last occurrence, byte-exactly.
// Walk the lines backwards: the first time a line is met from the end is
// its last occurrence, so those lines are kept and every earlier copy is
// dropped. Kept segments are then compacted forward inside the same buffer.
const { MAKEFUN_INPUT_DIR: inputDir = "/input", MAKEFUN_OUTPUT_DIR: outputDir = "/output" } = process.env;
const name = fs.readdirSync(inputDir).find((file) => file.endsWith(".in")) as string;
const data = fs.readFileSync(inputDir + "/" + name);

// Start offset of every line. The file ends with one LF, so a start is only
// recorded when a byte follows the newline.
let starts = new Uint32Array(Math.max(1024, (data.length >> 3) + 2));
let count = 0;
if (data.length > 0) {
  starts[count++] = 0;
  for (let at = data.indexOf(10); at !== -1 && at + 1 < data.length; at = data.indexOf(10, at + 1)) {
    if (count === starts.length) {
      const grown = new Uint32Array(count * 2);
      grown.set(starts);
      starts = grown;
    }
    starts[count++] = at + 1;
  }
}

// Open-addressing table of the lines met so far (from the end). Short lines
// pack exactly into one number, so they compare by that key alone; longer
// lines hash every byte and, on a slot collision, compare every byte, so
// lines that merely share a hash, a length, or both ends stay distinct.
let size = 1024;
while (size < count * 2) size <<= 1;
const table = new Int32Array(size);
const keys = new Float64Array(size);
const mask = size - 1;
const kept = new Uint8Array(count);

for (let index = count - 1; index >= 0; index--) {
  const start = starts[index];
  const end = index + 1 < count ? starts[index + 1] - 1 : data.length - 1;
  const length = end - start;
  const short = length <= 6;
  let hash: number;
  let key = -1;
  if (short) {
    key = length;
    for (let at = start; at < end; at++) key = key * 256 + data[at];
    hash = Math.imul((key | 0) ^ ((key / 4294967296) | 0), 0x9e3779b1);
  } else {
    hash = (length + 0x9e3779b9) | 0;
    for (let at = start; at < end; at++) hash = Math.imul(hash ^ data[at], 16777619);
    hash ^= hash >>> 13;
    hash = Math.imul(hash, 0x5bd1e995);
    hash ^= hash >>> 15;
  }
  let slot = hash & mask;
  while (true) {
    const current = table[slot];
    if (current === 0) {
      table[slot] = index + 1;
      keys[slot] = key;
      kept[index] = 1;
      break;
    }
    if (short) {
      if (keys[slot] === key) break;
    } else if (keys[slot] === -1) {
      const other = current - 1;
      const otherStart = starts[other];
      const otherEnd = other + 1 < count ? starts[other + 1] - 1 : data.length - 1;
      if (otherEnd - otherStart === length) {
        let same = true;
        for (let at = 0; at < length; at++) {
          if (data[start + at] !== data[otherStart + at]) {
            same = false;
            break;
          }
        }
        if (same) break;
      }
    }
    slot = (slot + 1) & mask;
  }
}

// Compact the kept lines, each with its LF, to the front of the buffer.
// Destination never passes source, so copying in place is safe.
let out = 0;
for (let index = 0; index < count; index++) {
  if (!kept[index]) continue;
  const start = starts[index];
  const end = index + 1 < count ? starts[index + 1] : data.length;
  if (out !== start) data.copyWithin(out, start, end);
  out += end - start;
}
fs.writeFileSync(outputDir + "/" + name.slice(0, -3) + ".out", data.subarray(0, out));
