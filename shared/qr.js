/* shared/qr.js: draws a QR code (ISO/IEC 18004), made on the device. Pure: no DOM.
 * Our own code. Tested by tests/progress.html; tests/tools/qr-check.swift reads
 * the codes back with macOS's own reader.
 *
 *   qrMatrix(text)  -> rows of true (dark) and false, without the white edge;
 *                      null when the text is too long (over 1,000 characters or so)
 *   qrPath(rows)    -> { d, size }: an SVG path of the dark squares, for a
 *                      viewBox of size × size with the four squares of white
 *                      edge a camera needs. Always dark on white, in every theme
 *
 * Bytes (UTF-8), error correction M (15 % may be covered), versions 1 to 25, the
 * smallest that fits.
 */
// Per version from 1: error correction bytes in a block, and how many blocks (level M).
const EC = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28];
const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21];

// All the squares that carry data or error correction, in bits.
function room(v) {
  let n = (16 * v + 128) * v + 64;
  if (v >= 2) { const marks = Math.floor(v / 7) + 2; n -= (25 * marks - 10) * marks - 55; if (v >= 7) n -= 36; }
  return n;
}
const dataBytes = (v) => (room(v) >> 3) - EC[v - 1] * BLOCKS[v - 1];

// Reed-Solomon over GF(256), x^8 + x^4 + x^3 + x^2 + 1.
const times = (a, b) => { let z = 0; for (let i = 7; i >= 0; i--) { z = z << 1 ^ (z >>> 7) * 0x11d; z ^= (b >>> i & 1) * a; } return z; };
function divisor(degree) {
  const out = new Array(degree).fill(0);
  out[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) out[j] = times(out[j], root) ^ (out[j + 1] || 0);
    root = times(root, 2);
  }
  return out;
}
function remainder(data, div) {
  const out = div.map(() => 0);
  for (const b of data) { const f = b ^ out.shift(); out.push(0); div.forEach((c, i) => { out[i] ^= times(c, f); }); }
  return out;
}

const MASKS = [
  (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0,
  (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0,
];

const utf8 = (text) => { const s = unescape(encodeURIComponent(text)); return Array.from(s, (c) => c.charCodeAt(0)); };

export function qrMatrix(text) {
  const bytes = utf8(text);
  let v = 1;
  const header = () => 4 + (v < 10 ? 8 : 16);
  while (v <= EC.length && header() + bytes.length * 8 > dataBytes(v) * 8) v++;
  if (v > EC.length) return null;

  // The data: kind (bytes), length, bytes, then filling.
  const bits = [], put = (value, n) => { for (let i = n - 1; i >= 0; i--) bits.push(value >>> i & 1); };
  put(4, 4);
  put(bytes.length, v < 10 ? 8 : 16);
  bytes.forEach((b) => put(b, 8));
  const full = dataBytes(v) * 8;
  put(0, Math.min(4, full - bits.length));
  put(0, (8 - bits.length % 8) % 8);
  for (let pad = 0xec; bits.length < full; pad ^= 0xec ^ 0x11) put(pad, 8);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));

  // Split into blocks, each with its error correction, then woven together.
  const total = room(v) >> 3, count = BLOCKS[v - 1], ec = EC[v - 1], div = divisor(ec), short = Math.floor(total / count), longFrom = count - total % count, blocks = [];
  for (let i = 0, at = 0; i < count; i++) { const part = data.slice(at, at += short - ec + (i < longFrom ? 0 : 1)); blocks.push({ part, check: remainder(part, div) }); }
  const all = [];
  for (let i = 0; i <= short - ec; i++) blocks.forEach((b) => { if (i < b.part.length) all.push(b.part[i]); });
  for (let i = 0; i < ec; i++) blocks.forEach((b) => all.push(b.check[i]));

  // The fixed squares.
  const size = v * 4 + 17, grid = Array.from({ length: size }, () => new Array(size).fill(false)), fixed = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (x, y, dark) => { if (x >= 0 && y >= 0 && x < size && y < size) { grid[y][x] = !!dark; fixed[y][x] = true; } };
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  [[3, 3], [size - 4, 3], [3, size - 4]].forEach(([cx, cy]) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const r = Math.max(Math.abs(dx), Math.abs(dy)); set(cx + dx, cy + dy, r !== 2 && r !== 4); } });
  const marks = [];
  if (v > 1) { const n = Math.floor(v / 7) + 2, step = Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2; for (let i = 0; i < n - 1; i++) marks.unshift(size - 7 - i * step); marks.unshift(6); }
  marks.forEach((y, i) => marks.forEach((x, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === marks.length - 1) || (i === marks.length - 1 && j === 0)) return;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }));
  if (v >= 7) {
    let rem = v;
    for (let i = 0; i < 12; i++) rem = rem << 1 ^ (rem >>> 11) * 0x1f25;
    const word = v << 12 | rem;
    for (let i = 0; i < 18; i++) { const a = size - 11 + i % 3, b = Math.floor(i / 3); set(a, b, word >>> i & 1); set(b, a, word >>> i & 1); }
  }
  const format = (mask) => {   // level M is 0
    let rem = mask;
    for (let i = 0; i < 10; i++) rem = rem << 1 ^ (rem >>> 9) * 0x537;
    const word = (mask << 10 | rem) ^ 0x5412, bit = (i) => word >>> i & 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
    set(8, size - 8, 1);
  };
  format(0);

  // The data, two columns at a time, up and down from the right.
  let k = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let i = 0; i < size; i++) for (let j = 0; j < 2; j++) {
      const x = right - j, y = (right + 1 & 2) === 0 ? size - 1 - i : i;
      if (!fixed[y][x] && k < all.length * 8) { grid[y][x] = !!(all[k >>> 3] >>> (7 - (k & 7)) & 1); k++; }
    }
  }
  // Of the eight patterns laid over it, the one easiest to read.
  const flip = (mask) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fixed[y][x] && MASKS[mask](x, y)) grid[y][x] = !grid[y][x]; };
  let best = 0, least = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    flip(mask); format(mask);
    const cost = penalty(grid);
    if (cost < least) { least = cost; best = mask; }
    flip(mask);
  }
  flip(best); format(best);
  return grid;
}

function penalty(grid) {
  const size = grid.length, columns = grid.map((_, x) => grid.map((row) => row[x]));
  let cost = 0, dark = 0;
  for (const line of [...grid, ...columns]) {
    const s = line.map((d) => (d ? 1 : 0)).join('');
    for (const run of s.match(/0+|1+/g)) if (run.length >= 5) cost += run.length - 2;
    for (let i = 0; i + 11 <= size; i++) { const part = s.slice(i, i + 11); if (part === '10111010000' || part === '00001011101') cost += 40; }
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (grid[y][x]) dark++;
    if (x && y && grid[y][x] === grid[y - 1][x] && grid[y][x] === grid[y][x - 1] && grid[y][x] === grid[y - 1][x - 1]) cost += 3;
  }
  return cost + Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10;
}

export function qrPath(rows) {
  let d = '';
  rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x]) { let w = 1; while (row[x + w]) w++; d += `M${x + 4} ${y + 4}h${w}v1h-${w}z`; x += w; } });
  return { d, size: rows.length + 8 };
}
