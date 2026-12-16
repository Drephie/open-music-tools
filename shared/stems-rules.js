/* shared/stems-rules.js: the sums around the vocals model (shared/stems.js).
 * Pure: no DOM, no worker. Tested by tests/stems.html (and jsc).
 *
 *   RATE 44100, PIECE (samples the model hears at once, 8 s), BINS, FRAMES
 *   pieces(total) -> [start, …]   where each piece begins; neighbours share a quarter
 *   fade(start, total) -> Float32Array(PIECE)   how loud each sample of that piece
 *       counts; the fades of all the pieces add up to 1 everywhere
 *   toSpectrum(left, right) -> Float32Array(4 * BINS * FRAMES): real and imaginary
 *       parts of the left, then of the right channel (what the model takes)
 *   toSound(spectrum, mask) -> [left, right]   the spectrum times the model's mask,
 *       turned back into PIECE samples. A mask of 1 gives the piece back.
 *   refill(spectrum, mask) -> another mask: what to add to the music left over.
 *       Taking a voice out takes some of the music under it too, the more the
 *       louder the voice is there (every splitter does this: it sounds muffled
 *       and "pumping"). How much is missing on average was measured on 50 clips
 *       whose real music is known (MISSING); most of it is put back by making
 *       what is left louder there (the numbers are in vendor/sc-former/README.md).
 *   resample(x, from, to) -> Float32Array   another sample rate, without the dull
 *       top end of the browser's own quick way
 */
import { fft } from './cqt.js';

export const RATE = 44100, PIECE = 352800, BINS = 2048, FRAMES = 348;
const N = 4096, HOP = 1024, LEAD = N - HOP, STEP = PIECE * 3 / 4;
// The window the model was trained with.
const win = Float64Array.from({ length: N }, (_, i) => 0.5 * (1 - Math.cos(2 * Math.PI * (i + 1) / (N + 1))));

export function pieces(total) {
  const starts = [0];
  while (starts[starts.length - 1] + PIECE < total) starts.push(starts[starts.length - 1] + STEP);
  return starts;
}
export function fade(start, total) {
  const out = new Float32Array(PIECE).fill(1), n = PIECE - STEP;
  for (let i = 0; i < n; i++) {
    const up = (i + 0.5) / n;
    if (start > 0) out[i] = up;
    if (start + PIECE < total) out[STEP + i] = 1 - up;
  }
  return out;
}

export function toSpectrum(left, right) {
  const out = new Float32Array(4 * BINS * FRAMES), size = BINS * FRAMES;
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let f = 0; f < FRAMES; f++) {
    const at = f * HOP - LEAD;
    // Both channels in one transform: the left as the real part, the right as the imaginary.
    for (let i = 0; i < N; i++) {
      const j = at + i, w = j >= 0 && j < PIECE ? win[i] : 0;
      re[i] = w ? left[j] * w : 0; im[i] = w ? right[j] * w : 0;
    }
    fft(re, im);
    for (let b = 0; b < BINS; b++) {
      const c = (N - b) % N, k = b * FRAMES + f;
      out[k] = (re[b] + re[c]) / 2;
      out[size + k] = (im[b] - im[c]) / 2;
      out[2 * size + k] = (im[b] + im[c]) / 2;
      out[3 * size + k] = (re[c] - re[b]) / 2;
    }
  }
  return out;
}

export function toSound(spec, mask) {
  const left = new Float32Array(PIECE), right = new Float32Array(PIECE), weight = new Float32Array(PIECE);
  const size = BINS * FRAMES, re = new Float64Array(N), im = new Float64Array(N);
  for (let f = 0; f < FRAMES; f++) {
    re.fill(0); im.fill(0);
    for (let b = 0; b < BINS; b++) {
      const k = b * FRAMES + f;
      const lr = spec[k] * mask[k] - spec[size + k] * mask[size + k], li = spec[k] * mask[size + k] + spec[size + k] * mask[k];
      const p = 2 * size + k, q = 3 * size + k;
      const rr = spec[p] * mask[p] - spec[q] * mask[q], ri = spec[p] * mask[q] + spec[q] * mask[p];
      // left + i * right, for this note and its mirror; conjugated, so the forward transform turns it back.
      if (b === 0) { re[0] = lr; im[0] = -rr; continue; }
      re[b] = lr - ri; im[b] = -(li + rr);
      re[N - b] = lr + ri; im[N - b] = -(rr - li);
    }
    fft(re, im);
    const at = f * HOP - LEAD;
    for (let i = Math.max(0, -at); i < N && at + i < PIECE; i++) {
      left[at + i] += re[i] / N * win[i];
      right[at + i] -= im[i] / N * win[i];
      weight[at + i] += win[i] * win[i];
    }
  }
  for (let i = 0; i < PIECE; i++) { left[i] /= weight[i]; right[i] /= weight[i]; }
  return [left, right];
}

// Decibels missing from the music, by pitch (rows, AT_HZ) and by how many decibels
// louder the voice is than what is left (columns, AT_DB).
const MISSING = [
  [0, 0.3, 0.3, 0.5, 0.6, 0.6, 0.9, 1.4, 1.4, 1.6, 2.9],
  [0, 0.2, 0.2, 0.5, 0.7, 0.8, 1.2, 1.6, 2.3, 3.0, 4.2],
  [0, 0.3, 0.5, 0.7, 1.0, 1.3, 1.8, 2.4, 3.1, 3.9, 5.0],
  [0, 0.6, 0.8, 1.1, 1.5, 2.0, 2.5, 3.1, 3.8, 4.7, 5.8],
  [0, 0.7, 1.0, 1.3, 1.7, 2.2, 2.8, 3.6, 4.5, 5.3, 6.5],
  [0, 0.5, 0.7, 1.0, 1.3, 1.7, 2.3, 3.0, 3.9, 4.9, 6.4],
];
const AT_HZ = [100, 350, 800, 2000, 4600, 10000], AT_DB = [-13.5, -10.5, -7.5, -4.5, -1.5, 1.5, 4.5, 7.5, 10.5, 13.5, 17.5];
const PUT_BACK = 0.75; // more brings the voice back as well
const between = (list, x) => { // the place of x in a list, with decimals
  if (x <= list[0]) return 0;
  for (let i = 1; i < list.length; i++) if (x < list[i]) return i - 1 + (x - list[i - 1]) / (list[i] - list[i - 1]);
  return list.length - 1;
};
// Each value becomes the average around it: 3 notes by 5 moments.
function around(x) {
  const mid = new Float32Array(x.length), out = new Float32Array(x.length);
  for (let b = 0; b < BINS; b++) for (let f = 0; f < FRAMES; f++) {
    const row = b * FRAMES;
    let s = 0;
    for (let d = -2; d <= 2; d++) s += x[row + Math.max(0, Math.min(FRAMES - 1, f + d))];
    mid[row + f] = s / 5;
  }
  for (let b = 0; b < BINS; b++) {
    const a = Math.max(0, b - 1) * FRAMES, m = b * FRAMES, z = Math.min(BINS - 1, b + 1) * FRAMES;
    for (let f = 0; f < FRAMES; f++) out[m + f] = (mid[a + f] + mid[m + f] + mid[z + f]) / 3;
  }
  return out;
}
export function refill(spec, mask) {
  const size = BINS * FRAMES, out = new Float32Array(4 * size), logs = AT_HZ.map(Math.log);
  for (const at of [0, 2 * size]) {
    const voice = new Float32Array(size), rest = new Float32Array(size);
    for (let k = 0; k < size; k++) {
      const re = mask[at + k], im = mask[at + size + k], all = spec[at + k] ** 2 + spec[at + size + k] ** 2;
      voice[k] = all * (re * re + im * im); rest[k] = all * ((1 - re) ** 2 + im * im);
    }
    const v = around(voice), m = around(rest);
    for (let b = 0; b < BINS; b++) {
      const y = between(logs, Math.log(Math.max(1, b * RATE / N))), lo = Math.min(AT_HZ.length - 2, Math.floor(y)), up = y - lo;
      for (let f = 0; f < FRAMES; f++) {
        const k = b * FRAMES + f, x = between(AT_DB, 10 * Math.log10((v[k] + 1e-12) / (m[k] + 1e-9)));
        if (!x) continue;
        const j = Math.min(AT_DB.length - 2, Math.floor(x)), u = x - j;
        const db = (1 - up) * ((1 - u) * MISSING[lo][j] + u * MISSING[lo][j + 1]) + up * ((1 - u) * MISSING[lo + 1][j] + u * MISSING[lo + 1][j + 1]);
        const more = 10 ** (db * PUT_BACK / 20) - 1;
        out[at + k] = (1 - mask[at + k]) * more; out[at + size + k] = -mask[at + size + k] * more;
      }
    }
  }
  return out;
}

const gcd = (a, b) => (b ? gcd(b, a % b) : a);
export function resample(x, from, to) {
  if (from === to) return x;
  const g = gcd(from, to), up = to / g, down = from / g;
  const low = Math.min(1, to / from) * 0.96, half = Math.ceil(28 / low), taps = 2 * half;
  // One set of weights for each place an output sample can fall between two input ones.
  const table = new Float32Array(up * taps);
  for (let p = 0; p < up; p++) {
    let sum = 0;
    for (let k = 0; k < taps; k++) {
      const d = k - half + 1 - p / up, y = Math.PI * d * low;
      const w = Math.abs(d) < half ? (d === 0 ? 1 : Math.sin(y) / y) * (0.5 + 0.5 * Math.cos(Math.PI * d / half)) : 0;
      table[p * taps + k] = w; sum += w;
    }
    for (let k = 0; k < taps; k++) table[p * taps + k] /= sum;
  }
  const out = new Float32Array(Math.round(x.length * to / from));
  for (let n = 0, at = 0, p = 0; n < out.length; n++) {
    let s = 0;
    const a = at - half + 1, row = p * taps;
    for (let k = Math.max(0, -a), end = Math.min(taps, x.length - a); k < end; k++) s += x[a + k] * table[row + k];
    out[n] = s;
    p += down; at += Math.floor(p / up); p %= up;
  }
  return out;
}
