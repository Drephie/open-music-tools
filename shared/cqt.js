/* shared/cqt.js: a song's notes over time as the chord model wants them
 * (shared/chord-model.js): a constant-Q transform, 36 steps per octave.
 * Pure: no DOM, no worker. Tested by tests/chord-finder.html (and jsc).
 *
 *   FRAME_SECONDS   time between frames (512 / 22050 s, about 0.023 s); frame i
 *                   is centred at i * FRAME_SECONDS
 *   BINS            252 numbers per frame: C1 (32.7 Hz) to B7, three per semitone
 *   halve(samples) -> Float32Array at half the rate (a song at 44100 -> 22050 Hz).
 *                   Only the sound under 0.2 of the new rate is kept whole.
 *   estimateTuning(samples22050) -> how far the song is tuned from A = 440,
 *                   in steps (thirds of a semitone), -0.5 .. 0.5
 *   fft(re, im)     in place, any power of two (also used by shared/stems-rules.js)
 *   cqt(samples22050, tuning, onProgress(0..1)) -> { frames, data: Float32Array(frames * BINS) }
 *
 * The model was trained on librosa's hybrid_cqt (36 bins per octave from F#0,
 * hop 512, 22050 Hz), so this gives the same numbers (within about 1 %): long
 * windows for the low notes, read on ever slower copies of the sound, and for
 * the notes above about 2200 Hz one short spectrum.
 */
export const FRAME_SECONDS = 512 / 22050;
export const BINS = 252;
const SR = 22050, HOP = 512, FIRST = 18; // the model skips the 18 lowest bins (F#0..B0)
const FMIN = 440 * 2 ** (-51 / 12);      // F#0
const R = 2 ** (2 / 36), Q = (R + 1) / (R - 1);

// --- FFT (in place, radix 2) ---
const tables = new Map();
function table(n) {
  let t = tables.get(n);
  if (t) return t;
  const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2), rev = new Uint32Array(n);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos((2 * Math.PI * i) / n); sin[i] = -Math.sin((2 * Math.PI * i) / n); }
  const bits = Math.log2(n);
  for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); rev[i] = r; }
  tables.set(n, (t = { cos, sin, rev }));
  return t;
}
export function fft(re, im) {
  const n = re.length, { cos, sin, rev } = table(n);
  for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let x = re[i]; re[i] = re[j]; re[j] = x; x = im[i]; im[i] = im[j]; im[j] = x; } }
  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2, step = n / size;
    for (let s = 0; s < n; s += size) {
      for (let k = 0, t = 0; k < half; k++, t += step) {
        const a = s + k, b = a + half, wr = cos[t], wi = sin[t];
        const xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
      }
    }
  }
}

// --- Half the rate: a low-pass filter, then every other sample ---
const TAPS = 63, MID = 31;
const FIR = (() => {
  const i0 = (x) => { let s = 1, t = 1; for (let k = 1; k < 30; k++) { t *= (x / (2 * k)) ** 2; s += t; } return s; };
  const h = new Float64Array(TAPS); let sum = 0;
  for (let i = 0; i < TAPS; i++) {
    const n = i - MID, sinc = n === 0 ? 0.5 : Math.sin((Math.PI * n) / 2) / (Math.PI * n);
    h[i] = sinc * i0(8.5 * Math.sqrt(1 - (n / (MID + 1)) ** 2)) / i0(8.5); sum += h[i];
  }
  return h.map((x) => x / sum);
})();
export function halve(x) {
  const n = Math.ceil(x.length / 2), out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const c = 2 * i;
    let s = FIR[MID] * x[c];
    // A half-band filter: every other tap is zero.
    for (let k = 1; k <= MID; k += 2) s += FIR[MID + k] * ((c - k >= 0 ? x[c - k] : 0) + (c + k < x.length ? x[c + k] : 0));
    out[i] = s;
  }
  return out;
}

const hann = (n) => Float64Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));

// Two frames at once: one as the real part, the next as the imaginary part.
// each(frame, re, im) gets the spectrum's first half + 1 bins.
function frames(x, count, hop, n, window, each, stride = 1) {
  const re = new Float64Array(n), im = new Float64Array(n), h = n / 2;
  const ar = new Float64Array(h + 1), ai = new Float64Array(h + 1), br = new Float64Array(h + 1), bi = new Float64Array(h + 1);
  const fill = (dst, f) => {
    const start = f * hop - h;
    for (let i = 0; i < n; i++) { const p = start + i; dst[i] = f < count && p >= 0 && p < x.length ? (window ? x[p] * window[i] : x[p]) : 0; }
  };
  for (let f = 0; f < count; f += 2 * stride) {
    fill(re, f); fill(im, f + stride);
    fft(re, im);
    for (let k = 0; k <= h; k++) {
      const m = (n - k) % n;
      ar[k] = (re[k] + re[m]) / 2; ai[k] = (im[k] - im[m]) / 2;
      br[k] = (im[k] + im[m]) / 2; bi[k] = (re[m] - re[k]) / 2;
    }
    each(f, ar, ai);
    if (f + stride < count) each(f + stride, br, bi);
  }
}

// One bin's filter in the spectrum, only where it isn't (nearly) zero.
function filter(freq, sr, n, magnitude) {
  const len = (Q * sr) / freq, lo = Math.floor(-len / 2), hi = Math.floor(len / 2), count = hi - lo;
  const w = hann(Math.floor(len)), re = new Float64Array(n), im = new Float64Array(n), pad = Math.floor((n - count) / 2);
  let sum = 0;
  for (let i = 0; i < count; i++) {
    const a = (2 * Math.PI * freq * (lo + i)) / sr, g = i < w.length ? w[i] : 0;
    re[pad + i] = g * Math.cos(a); im[pad + i] = g * Math.sin(a); sum += g;
  }
  fft(re, im);
  const h = n / 2, mag = new Float64Array(h + 1);
  let top = 0;
  for (let k = 0; k <= h; k++) { re[k] /= sum; im[k] /= sum; mag[k] = Math.hypot(re[k], im[k]); top = Math.max(top, mag[k]); }
  let a = 0, z = h;
  while (a < h && mag[a] < 0.004 * top) a++;
  while (z > a && mag[z] < 0.004 * top) z--;
  return magnitude ? { a, re: mag.slice(a, z + 1) } : { a, re: re.slice(a, z + 1), im: im.slice(a, z + 1) };
}

export function estimateTuning(x) {
  const n = 2048, h = n / 2, count = 1 + Math.floor(x.length / HOP), stride = Math.max(1, Math.round(count / 1500));
  const lo = Math.ceil((150 * n) / SR), hi = Math.ceil((4000 * n) / SR) - 1;
  const freqs = [], mags = [], s = new Float64Array(h + 1);
  frames(x, count, HOP, n, hann(n), (f, re, im) => {
    let top = 0;
    for (let k = 0; k <= h; k++) { s[k] = Math.hypot(re[k], im[k]); top = Math.max(top, s[k]); }
    const ref = 0.1 * top, at = (k) => (s[k] > ref ? s[k] : 0);
    for (let k = lo; k <= hi; k++) {
      if (!(at(k) > at(k - 1) && at(k) >= at(k + 1))) continue;
      const a = s[k + 1] + s[k - 1] - 2 * s[k], b = (s[k + 1] - s[k - 1]) / 2, shift = Math.abs(b) < Math.abs(a) ? -b / a : 0;
      freqs.push(((k + shift) * SR) / n); mags.push(s[k] + 0.5 * b * shift);
    }
  }, stride);
  if (!freqs.length) return 0;
  const sorted = Float64Array.from(mags).sort(), m = sorted.length >> 1;
  const middle = sorted.length % 2 ? sorted[m] : (sorted[m - 1] + sorted[m]) / 2;
  const counts = new Array(100).fill(0);
  for (let i = 0; i < freqs.length; i++) {
    if (mags[i] < middle) continue;
    let r = 36 * Math.log2(freqs[i] / 27.5); r -= Math.floor(r); if (r >= 0.5) r -= 1;
    counts[Math.min(99, Math.floor((r + 0.5) * 100))]++;
  }
  return counts.indexOf(Math.max(...counts)) / 100 - 0.5;
}

export function cqt(x, tuning = 0, onProgress) {
  const count = 1 + Math.floor(x.length / HOP), data = new Float32Array(count * BINS);
  const freq = (b) => FMIN * 2 ** ((FIRST + b + tuning) / 36), full = (b) => Math.sqrt((Q * SR) / freq(b));
  // Notes whose window fits in 512 samples: from one short spectrum.
  let split = 0;
  while (split < BINS && (Q * SR) / freq(split) > 512) split++;
  const high = [];
  for (let b = split; b < BINS; b++) { const f = filter(freq(b), SR, 1024, true); high.push({ b, ...f, gain: (Q * SR) / freq(b) / 1024 / 32 }); }
  frames(x, count, HOP, 1024, hann(1024), (f, re, im) => {
    for (const g of high) { let s = 0; for (let i = 0, k = g.a; i < g.re.length; i++, k++) s += g.re[i] * Math.sqrt(re[k] * re[k] + im[k] * im[k]); data[f * BINS + g.b] = s * g.gain; }
  });
  // The rest octave by octave, each on a copy at half the rate of the one before.
  let y = x, sr = SR, hop = HOP, top = split, done = 0;
  while (top > 0) {
    y = halve(y); sr /= 2; hop /= 2;
    const from = Math.max(0, top - 36), n = 512, low = [];
    for (let b = from; b < top; b++) low.push({ b, ...filter(freq(b), sr, n, false), gain: full(b) / n });
    frames(y, count, hop, n, null, (f, re, im) => {
      for (const g of low) {
        let sr_ = 0, si = 0;
        for (let i = 0, k = g.a; i < g.re.length; i++, k++) { sr_ += re[k] * g.re[i] - im[k] * g.im[i]; si += re[k] * g.im[i] + im[k] * g.re[i]; }
        data[f * BINS + g.b] = Math.sqrt(sr_ * sr_ + si * si) * g.gain;
      }
    });
    top = from; done++;
    if (onProgress) onProgress(Math.min(1, done / 7));
  }
  return { frames: count, data };
}
