/* shared/beat-rules.js: the sums around the beat model (Beat This!, run by
 * shared/chord-model.js). Pure: no DOM, no worker. Tested by
 * tests/chord-finder.html (and jsc).
 *
 *   beatMel(samples22050, onProgress(0..1)) -> { frames, data: Float32Array(frames * BEAT_BANDS) }
 *                    the sound as the model wants it: 50 pictures a second,
 *                    128 bands each, the same numbers as the Python original
 *   beatPieces(frames) -> [start]   where each piece of BEAT_FRAMES frames
 *                    starts (30 s, the model's own length), a little over each other
 *   beatPiece(data, frames, start) -> Float32Array(BEAT_FRAMES * BEAT_BANDS)  silence past the ends
 *   joinBeatPieces(frames, [{ start, out }]) -> Float32Array(frames)  the model's
 *                    answers for the whole song (over 0: more likely a beat than not)
 *   pickBeats(line) -> [seconds]    the tops of that line
 */
import { fft } from './cqt.js';

export const BEAT_BANDS = 128, BEAT_FRAMES = 1500;
const SR = 22050, HOP = 441, SIZE = 1024, HALF = SIZE / 2, FPS = 50;
const EDGE = 6; // the model is unsure on the first and last frames of a piece

// Slaney's mel scale: even steps up to 1000 Hz, then even ratios.
function makeBands() {
  const step = Math.log(6.4) / 27, up = (f) => (f < 1000 ? f * 3 / 200 : 15 + Math.log(f / 1000) / step), down = (m) => (m < 15 ? m * 200 / 3 : 1000 * Math.exp(step * (m - 15)));
  const lo = up(30), hi = up(11000), at = Array.from({ length: BEAT_BANDS + 2 }, (_, i) => down(lo + (hi - lo) * i / (BEAT_BANDS + 1)));
  return Array.from({ length: BEAT_BANDS }, (_, m) => {
    const list = [];
    for (let k = 0; k <= HALF; k++) { const f = k * SR / SIZE, w = Math.min((f - at[m]) / (at[m + 1] - at[m]), (at[m + 2] - f) / (at[m + 2] - at[m + 1])); if (w > 0) list.push([k, w]); }
    return list;
  });
}
let bands, hann;
export function beatMel(x, onProgress) {
  bands = bands || makeBands();
  hann = hann || Float64Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));
  const frames = 1 + Math.floor(x.length / HOP), data = new Float32Array(frames * BEAT_BANDS);
  const re = new Float64Array(SIZE), im = new Float64Array(SIZE), n = x.length, scale = 1000 / Math.sqrt(SIZE);
  // Before the start and after the end the sound is mirrored.
  const at = (i) => { const k = i < 0 ? -i : i >= n ? 2 * n - 2 - i : i; return k >= 0 && k < n ? x[k] : 0; };
  const put = (f, mag) => { for (let m = 0; m < BEAT_BANDS; m++) { let s = 0; for (const [k, w] of bands[m]) s += w * mag[k]; data[f * BEAT_BANDS + m] = Math.log1p(scale * s); } };
  const one = new Float64Array(HALF + 1), two = new Float64Array(HALF + 1);
  for (let f = 0; f < frames; f += 2) { // two frames at once: one as the real part, one as the imaginary part
    for (let i = 0; i < SIZE; i++) { const p = f * HOP - HALF + i; re[i] = at(p) * hann[i]; im[i] = f + 1 < frames ? at(p + HOP) * hann[i] : 0; }
    fft(re, im);
    for (let k = 0; k <= HALF; k++) {
      const j = (SIZE - k) % SIZE;
      one[k] = Math.hypot(re[k] + re[j], im[k] - im[j]) / 2;
      two[k] = Math.hypot(im[k] + im[j], re[j] - re[k]) / 2;
    }
    put(f, one);
    if (f + 1 < frames) put(f + 1, two);
    if (onProgress && f % 1000 === 0) onProgress(f / frames);
  }
  return { frames, data };
}

export function beatPieces(frames) {
  const step = BEAT_FRAMES - 2 * EDGE, out = [];
  for (let s = -EDGE; s < frames - EDGE; s += step) out.push(s);
  if (out.length > 1) out[out.length - 1] = frames - (BEAT_FRAMES - EDGE); // the last one whole, up to the end
  return out;
}
export function beatPiece(data, frames, start) {
  const out = new Float32Array(BEAT_FRAMES * BEAT_BANDS), from = Math.max(0, start), to = Math.min(frames, start + BEAT_FRAMES);
  out.set(data.subarray(from * BEAT_BANDS, to * BEAT_BANDS), (from - start) * BEAT_BANDS);
  return out;
}
export function joinBeatPieces(frames, pieces) {
  const line = new Float32Array(frames).fill(-1000);
  for (const { start, out } of [...pieces].sort((a, b) => b.start - a.start)) { // where two meet, the earlier one counts
    for (let i = EDGE; i < BEAT_FRAMES - EDGE; i++) { const f = start + i; if (f >= 0 && f < frames) line[f] = out[i]; }
  }
  return line;
}
export function pickBeats(line) {
  const beats = [];
  let sum = 0, count = 0, last = -9;
  const close = () => { if (count) beats.push(sum / count / FPS); sum = count = 0; };
  for (let f = 0; f < line.length; f++) {
    if (line[f] <= 0) continue;
    let top = true;
    for (let k = Math.max(0, f - 3); k <= Math.min(line.length - 1, f + 3); k++) if (line[k] > line[f]) { top = false; break; }
    if (!top) continue;
    if (f - last > 1) close(); // two tops side by side are one beat
    sum += f; count++; last = f;
  }
  close();
  return beats;
}
