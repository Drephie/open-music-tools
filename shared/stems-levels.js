/* shared/stems-levels.js: how loud each pitch range of a separated voice and of
 * its music should be, moment by moment. Pure: no DOM. Tested by tests/stems.html.
 *
 * A splitter leaves both parts too quiet where they play together: the voice
 * loses its highs, the music its middle (measured: vendor/sc-former/README.md).
 * A tiny network (12,410 numbers) that has learned from 94 songs whose real parts
 * are known says what to turn up, and where something left over should go down.
 * It only sets levels; every sound in the parts comes from the song.
 *
 *   readLevels(text) -> the network's numbers, from stems-levels-data.js
 *   setLevels(spectrum, mask, shape, numbers) -> { voice, more }: two masks for
 *       toSound (./stems-rules.js). voice: the vocals, with their levels set.
 *       more: what to add to "the song minus that voice" to get the music with
 *       its levels set.
 *   shape: one of SHAPES in ./stems-rules.js; mask: what the model said
 */
const BANDS = 48, CH = 24, RATE = 44100, LOW = 30, HIGH = 17000;
// Each layer: how many go in, how many come out, how wide it looks (3 by 3, or 1).
const LAYERS = [[8, CH, 3], [CH, CH, 3], [CH, CH, 3], [CH, 2, 1]];

export function readLevels(text) {
  const raw = atob(text), bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  const all = new Float32Array(bytes.buffer);
  let at = 0;
  const take = (n) => all.subarray(at, at += n);
  const place = take(4 * BANDS);
  const layers = LAYERS.map(([ins, outs, wide]) => ({ ins, outs, wide, w: take(ins * outs * wide * wide), b: take(outs) }));
  if (at !== all.length) throw new Error('levels');
  return { place, layers };
}

// Where each note of the spectrum falls among the bands: the one below, and how far to the next.
function places(bins, n) {
  const warp = (hz) => Math.log(1 + hz / 200), from = warp(LOW), to = warp(HIGH), low = new Uint8Array(bins), up = new Float32Array(bins), sum = new Float32Array(BANDS);
  for (let b = 0; b < bins; b++) {
    const p = Math.max(0, Math.min(BANDS - 1, (warp(b * RATE / n) - from) / (to - from) * (BANDS - 1)));
    low[b] = Math.min(BANDS - 2, Math.floor(p)); up[b] = p - low[b];
    sum[low[b]] += 1 - up[b]; sum[low[b] + 1] += up[b];
  }
  return { low, up, sum };
}

function layer({ ins, outs, wide, w, b }, x, frames, far) {
  const size = BANDS * frames, out = new Float32Array(outs * size), half = (wide - 1) / 2;
  for (let o = 0; o < outs; o++) {
    const to = out.subarray(o * size, (o + 1) * size).fill(b[o]);
    for (let i = 0; i < ins; i++) for (let y = 0; y < wide; y++) for (let t = 0; t < wide; t++) {
      const k = w[((o * ins + i) * wide + y) * wide + t], dy = y - half, dt = (t - half) * far, start = Math.max(0, -dt), end = Math.min(frames, frames - dt);
      for (let row = Math.max(0, -dy); row < Math.min(BANDS, BANDS - dy); row++) {
        const a = row * frames, c = i * size + (row + dy) * frames + dt;
        for (let f = start; f < end; f++) to[a + f] += k * x[c + f];
      }
    }
  }
  return out;
}

export function setLevels(spec, mask, shape, net) {
  const { n, hop, bins, frames } = shape, size = bins * frames, part = BANDS * frames, { low, up, sum } = places(bins, n);
  // How loud the song, the voice and the music are in each band (both sides together).
  const loud = [0, 1, 2].map(() => new Float32Array(part));
  for (const at of [0, 2 * size]) for (let b = 0; b < bins; b++) {
    const lo = low[b] * frames, u = up[b], wl = (1 - u) / sum[low[b]], wh = u / sum[low[b] + 1];
    for (let f = 0; f < frames; f++) {
      const k = at + b * frames + f, re = mask[k], im = mask[k + size], all = spec[k] ** 2 + spec[k + size] ** 2;
      const v = all * (re * re + im * im), m = all * ((1 - re) ** 2 + im * im);
      loud[0][lo + f] += all * wl; loud[1][lo + f] += v * wl; loud[2][lo + f] += m * wl;
      loud[0][lo + frames + f] += all * wh; loud[1][lo + frames + f] += v * wh; loud[2][lo + frames + f] += m * wh;
    }
  }
  for (const x of loud) for (let k = 0; k < part; k++) x[k] = 10 * Math.log10(x[k] + 1e-7);
  let top = -Infinity;
  for (const v of loud[0]) if (v > top) top = v;
  let x = new Float32Array(8 * part);
  for (let k = 0; k < part; k++) {
    for (let c = 0; c < 3; c++) x[c * part + k] = Math.max(-80, loud[c][k] - top) / 20 + 2;
    x[3 * part + k] = Math.max(-40, Math.min(40, loud[1][k] - loud[2][k])) / 20;
  }
  for (let c = 0; c < 4; c++) for (let b = 0; b < BANDS; b++) x.fill(net.place[c * BANDS + b], (4 + c) * part + b * frames, (4 + c) * part + (b + 1) * frames);
  const step = hop === 1024 ? 1 : 2; // the same stretch of time for both models
  net.layers.forEach((l, i) => {
    const y = layer(l, x, frames, step * 2 ** i);
    if (i < 3) for (let k = 0; k < y.length; k++) { if (y[k] < 0) y[k] = 0; if (i) y[k] += x[k]; }
    x = y;
  });
  // Decibels: up to 12 up, up to 24 down.
  for (let k = 0; k < x.length; k++) { const g = x[k] * 6; x[k] = g > 0 ? 12 * Math.tanh(g / 12) : 24 * Math.tanh(g / 24); }
  const voice = new Float32Array(4 * size), more = new Float32Array(4 * size), perDb = Math.LN10 / 20;
  for (let b = 0; b < bins; b++) {
    const lo = low[b] * frames, u = up[b];
    for (let f = 0; f < frames; f++) {
      const gv = Math.exp(perDb * (x[lo + f] * (1 - u) + x[lo + frames + f] * u)), gm = Math.exp(perDb * (x[part + lo + f] * (1 - u) + x[part + lo + frames + f] * u)) - 1;
      for (const at of [0, 2 * size]) {
        const k = at + b * frames + f, re = mask[k], im = mask[k + size];
        voice[k] = re * gv; voice[k + size] = im * gv;
        more[k] = re * gv - re + (1 - re) * gm; more[k + size] = im * gv - im - im * gm;
      }
    }
  }
  return { voice, more };
}
