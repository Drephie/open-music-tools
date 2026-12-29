/* shared/chord-ear-rules.js: is the chord somebody plays the one we asked for?
 * The sums behind shared/chord-ear.js. Pure: no microphone, no DOM. Tested by
 * tests/learn-a-song.html (real piano notes, mixed there) and jsc (made-up tones).
 *
 * It knows the chord it waits for, so it never has to write down unknown notes:
 * it only asks which of the 12 note classes sound, and compares.
 *
 *   createNoteReader(sampleRate) -> { size, read(samples) }
 *     size: how many samples one look needs (about a third of a second)
 *     read(Float32Array(size), wanted) -> { level, notes: Float32Array(12) }
 *       level: how loud, 0..1 (rms); notes: how strongly each note class (C
 *       first) sounds, the strongest 1. A piano note holds others in it (its
 *       overtones: a C has a G and an E inside), so the sound is explained as a
 *       sum of whole piano notes, the fewest that will do.
 *       How well it does (chords mixed from real piano notes, rooms and small
 *       microphones added; 6701 new ones with these limits, 2026-12-16): 94% of
 *       right chords taken as right, 2% of those with a wrong key, 6% with a key
 *       too many, 0.3% of other chords. The weak spot is a forgotten note: 10%
 *       still pass, 31% when it is the 5th, because a low note has it inside.
 *       wanted: the note classes of the chord it waits for, taken a little more easily than the
 *       others. Added 2026-12-29: Drephie's piano passed only with the bass as low as it was shown.
 *       Which octave was never asked for, but the limits had been set with that bass alone. The
 *       trial with new chords in every room, before and after: right chords 86 -> 94%, with
 *       another bass 90 -> 95%, without it 76 -> 88%; a wrong key 1 -> 4%, a key too many
 *       3 -> 7%, a forgotten note 9 -> 20%, the 5th 14 -> 29%, other chords 0%.
 *   EAR   the judge's limits
 *   createChordJudge(wanted, options) -> { next({ time, level, notes }) -> state, reset() }
 *     wanted: the note classes of the chord. state: { playing, right, heard:
 *       [12 booleans], missing: [note classes], extra: [note classes] }
 *     right: every wanted note and no other, steady for options.hold seconds.
 *     missing and extra: only once the sound has been steadily wrong for
 *       options.patience seconds, so nothing is said while the hand is landing.
 *   createAttack(level) -> next(level) -> true once something new has been played
 *     (the sound got clearly louder), so a chord still ringing isn't judged
 */

// Notes a chord is explained with: C2 to C6. Bands of a fifth of a half step, A1 to E8.
const LOW = 36, HIGH = 84, PER = 5, FIRST = 33, TOP = 112, BANDS = (TOP - FIRST) * PER;
const OVERTONES = 18;

export const EAR = { wanted: 0.02, other: 0.08, ease: 0.6, level: 0.003, hold: 0.18, patience: 0.9 };

// The price of a note that explains the sound: knowing the chord, its own notes cost less.
export const PRICE = { any: 0.12, wanted: 0.08 };

function makeFft(n) {
  const bits = Math.log2(n), rev = new Uint32Array(n), cos = new Float64Array(n / 2), sin = new Float64Array(n / 2);
  for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); rev[i] = r; }
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos((2 * Math.PI * i) / n); sin[i] = -Math.sin((2 * Math.PI * i) / n); }
  return (re, im) => {
    for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let len = 2; len <= n; len <<= 1) {
      const half = len >> 1, step = n / len;
      for (let i = 0; i < n; i += len) for (let k = 0, w = 0; k < half; k++, w += step) {
        const a = i + k, b = a + half, xr = re[b] * cos[w] - im[b] * sin[w], xi = re[b] * sin[w] + im[b] * cos[w];
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
      }
    }
  };
}

// Half steps from a piano note to its overtone h: a string is stiff, so they are
// a little sharp, more so for the high notes.
function overtone(midi, h) {
  const stiff = 0.00023 * 2 ** ((midi - 48) / 14);
  return 12 * Math.log2(h * Math.sqrt((1 + stiff * h * h) / (1 + stiff)));
}

// What one piano note looks like on the bands: its overtones, each weaker, few
// above 3000 Hz, and the 8th weak because the hammer strikes about there.
function noteShape(midi, line) {
  const shape = new Float32Array(BANDS);
  for (let h = 1; h <= OVERTONES; h++) {
    const note = midi + overtone(midi, h), at = (note - FIRST) * PER;
    const strong = (0.92 ** (h - 1) * (h === 8 ? 0.5 : 1)) / (1 + (440 * 2 ** ((note - 69) / 12) / 3000) ** 4);
    // A low band is narrower than the spectrum's lines, so a low sound covers more bands.
    const wide = Math.max(1.7, ((1.3 * PER) / (line(note + 1) - line(note))) ** 2);
    for (let b = Math.max(0, Math.ceil(at - 2 * PER)); b <= Math.min(BANDS - 1, at + 2 * PER); b++) shape[b] += strong * Math.exp(-((b - at) ** 2) / wide);
  }
  let sum = 0;
  for (const v of shape) sum += v * v;
  return shape.map((v) => v / Math.sqrt(sum));
}

export function createNoteReader(sampleRate) {
  const size = 2 ** Math.round(Math.log2(sampleRate * 0.36));
  const fft = makeFft(size), re = new Float64Array(size), im = new Float64Array(size);
  const win = Float64Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
  const line = (midi) => (440 * 2 ** ((midi - 69) / 12) * size) / sampleRate;
  const edge = Array.from({ length: BANDS + 1 }, (_, b) => line(FIRST + (b - 0.5) / PER));
  const shapes = Array.from({ length: HIGH - LOW + 1 }, (_, i) => noteShape(LOW + i, line));
  const n = shapes.length, pairs = shapes.map((s) => Float64Array.from(shapes, (t) => { let sum = 0; for (let b = 0; b < BANDS; b++) sum += s[b] * t[b]; return sum; }));
  const power = new Float32Array(size / 2), bands = new Float32Array(BANDS);

  function look(samples) {
    let sum = 0;
    for (let i = 0; i < size; i++) { re[i] = samples[i] * win[i]; im[i] = 0; sum += samples[i] * samples[i]; }
    fft(re, im);
    for (let i = 0; i < size / 2; i++) power[i] = Math.sqrt(re[i] * re[i] + im[i] * im[i]);
    for (let b = 0; b < BANDS; b++) {
      const a = edge[b], z = edge[b + 1];
      let top = 0;
      if (z - a < 1.5) { const m = (a + z) / 2, i = Math.floor(m); top = power[i] + (m - i) * (power[i + 1] - power[i]); }
      else for (let i = Math.ceil(a); i < z && i < size / 2; i++) top = Math.max(top, power[i]);
      bands[b] = top;
    }
    const out = new Float32Array(BANDS), reach = PER * 6, far = PER * 7;
    let most = 0;
    for (let b = 0; b < BANDS; b++) most = Math.max(most, bands[b]);
    if (!most) return { level: 0, out };
    // Only what stands out of its surroundings counts (hiss and rumble don't), and
    // loud and soft overtones are brought closer together.
    // The surroundings change slowly, so they are measured once every half step.
    const steps = Math.ceil(BANDS / PER) + 1, along = (list, b) => { const i = Math.floor(b / PER), t = b / PER - i; return list[i] + t * (list[i + 1] - list[i]); };
    const floor = Float32Array.from({ length: steps + 1 }, (_, i) => { const b = Math.min(BANDS - 1, i * PER), near = bands.slice(Math.max(0, b - reach), b + reach + 1).sort(); return near[near.length >> 1] * 1.4; });
    for (let b = 0; b < BANDS; b++) out[b] = Math.max(0, bands[b] - along(floor, b)) / most;
    const wide = Float32Array.from({ length: steps + 1 }, (_, i) => { const b = Math.min(BANDS - 1, i * PER); let s = 0, w = 0; for (let k = Math.max(0, b - far); k <= Math.min(BANDS - 1, b + far); k++) { const g = 1 - Math.abs(k - b) / (far + 1); s += g * out[k] * out[k]; w += g; } return Math.sqrt(s / w); });
    let top = 0;
    for (let b = 0; b < BANDS; b++) { out[b] = out[b] ? (out[b] / (along(wide, b) + 0.003) ** 0.9) ** 0.35 : 0; top += out[b] * out[b]; }
    top = Math.sqrt(top) || 1;
    for (let b = 0; b < BANDS; b++) out[b] /= top;
    return { level: Math.sqrt(sum / size), out };
  }
  // A note that isn't there can still look right: B has overtones where Eb and Gb
  // are, so C dim would "hold" a B. A real note also has its own 1st, 2nd and 4th.
  const places = shapes.map((_, i) => [1, 2, 4, 3, 5].map((h) => Math.round((LOW + i + overtone(LOW + i, h) - FIRST) * PER)));
  const near = (out, b) => Math.max(out[b - 1] || 0, out[b] || 0, out[b + 1] || 0);
  const real = (out, i) => {
    const [a1, a2, a4, a3, a5] = places[i].map((b) => near(out, b)), second = [a1, a2, a4].sort((x, y) => y - x)[1];
    return second > 0 && second >= 0.4 * Math.max(a3, a5);
  };

  // The sum of whole notes nearest to the sound (a note can't be less than
  // silent), where each note has a price, so the fewest are used.
  function explain(out, wanted) {
    const price = shapes.map((_, i) => (wanted && wanted.includes((LOW + i) % 12) ? PRICE.wanted : PRICE.any));
    const like = shapes.map((s) => { let v = 0; for (let b = 0; b < BANDS; b++) v += s[b] * out[b]; return v; }), x = new Float64Array(n);
    for (let i = 0; i < n; i++) x[i] = real(out, i) ? like[i] : 0;
    const inUse = []; // only notes that may sound
    for (let i = 0; i < n; i++) if (x[i]) inUse.push(i);
    for (let r = 0; r < 80; r++) {
      let most = 0;
      for (const i of inUse) {
        let d = like[i] - price[i];
        const row = pairs[i];
        for (const j of inUse) if (j !== i) d -= row[j] * x[j];
        const now = d > 0 ? d : 0;
        most = Math.max(most, Math.abs(now - x[i]));
        x[i] = now;
      }
      if (most < 1e-4) break;
    }
    return x;
  }

  return {
    size,
    read(samples, wanted = null) {
      const { level, out } = look(samples), notes = new Float32Array(12);
      if (!level) return { level, notes };
      const x = explain(out, wanted);
      x.forEach((v, i) => { const k = (LOW + i) % 12; notes[k] = Math.max(notes[k], v); });
      const top = Math.max(...notes);
      if (top > 0) for (let k = 0; k < 12; k++) notes[k] /= top;
      return { level, notes };
    },
  };
}

// Has something new been played? Louder than the quietest moment since it was made.
export function createAttack(level = EAR.level) {
  let low = Infinity, struck = false;
  return (now) => { low = Math.min(low, Math.max(now, level / 2)); struck = struck || (now >= level && now > low * 1.5); return struck; };
}

export function createChordJudge(wanted, options = {}) {
  const o = { ...EAR, ...options }, want = Array.from({ length: 12 }, (_, k) => wanted.includes(k));
  let mean = null, goodFrom = null, badFrom = null, wrong = '';
  function reset() { mean = null; goodFrom = badFrom = null; wrong = ''; }
  return {
    reset,
    next({ time, level, notes }) {
      if (level < o.level) { reset(); return { playing: false, right: false, heard: new Array(12).fill(false), missing: [], extra: [] }; }
      mean = mean ? mean.map((v, k) => v + (notes[k] - v) * o.ease) : Float32Array.from(notes);
      const heard = Array.from(mean, (v, k) => v >= (want[k] ? o.wanted : o.other)), missing = [], extra = [];
      for (let k = 0; k < 12; k++) { if (want[k] && !heard[k]) missing.push(k); if (!want[k] && heard[k]) extra.push(k); }
      const good = !missing.length && !extra.length, now = `${missing}|${extra}`;
      if (good) { goodFrom ??= time; badFrom = null; } else { goodFrom = null; if (badFrom === null || now !== wrong) badFrom = time; }
      wrong = now;
      const sure = !good && time - badFrom >= o.patience;
      return { playing: true, right: good && time - goodFrom >= o.hold, heard, missing: sure ? missing : [], extra: sure ? extra : [], mean };
    },
  };
}
