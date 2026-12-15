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
