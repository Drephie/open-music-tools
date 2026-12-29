/* tests/chord-ear-trial.js: the chord listener (shared/chord-ear-rules.js) on piano
 * chords mixed here, so what was played is known. Used by tests/learn-a-song.html
 * (the Salamander piano's real notes) and jsc (made-up strings).
 *
 *   madeUpPiano(rate) -> piano     strings made of stiff overtones, each note different
 *   samplePiano(files, rate) -> piano   files: [{ midi, data: Float32Array at rate }]
 *     piano(midi, seconds, cents) -> Float32Array
 *   makeCases(shapes, chordTypes, { count, types, seed }) -> [{ kind, want, name, notes, before }]
 *   play(piano, rate, one, room, random) -> Float32Array   the notes as a microphone hears them
 *   listenTo(rules, reader, rate, sound, want, options) -> { at: seconds | null, last }
 *   checkEar({ rules, piano, rate, shapes, chordTypes, count, seed }) -> rows   the trial as
 *     checks, with limits a little wider than what it did on 2026-12-16 (the numbers
 *     are in the header of shared/chord-ear-rules.js), so a change for the worse shows
 *   checkQuiet(rules, rate) -> rows   silence, hiss, rumble and a voice-like tone
 *   runTrial({ rules, piano, rate, cases, room, options }) -> { [kind]: { n, accepted, wait, examples } }
 */
export function makeRandom(seed) { return () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }; }
const pc = (n) => ((n % 12) + 12) % 12;

export function madeUpPiano(rate) {
  return (midi, seconds, cents = 0) => {
    const out = new Float32Array(Math.round(seconds * rate)), random = makeRandom(midi * 7919), f0 = 440 * 2 ** ((midi - 69 + cents / 100) / 12), stiff = 0.0003 * 2 ** ((midi - 48) / 14);
    for (let h = 1; h <= 14; h++) {
      const f = h * f0 * Math.sqrt(1 + stiff * h * h);
      if (f > rate * 0.4) break;
      const a = 0.75 ** (h - 1) * (0.4 + 1.2 * random()) * 0.2, fade = (1.5 + 0.02 * (84 - midi)) / (1 + h * 0.25), p = random() * 6.28, w = (2 * Math.PI * f) / rate;
      for (let i = 0; i < out.length; i++) out[i] += a * Math.exp(-i / rate / fade) * Math.sin(p + w * i) * Math.min(1, i / (0.004 * rate));
    }
    return out;
  };
}
export function samplePiano(files) {
  return (midi, seconds, cents = 0, rate = 44100) => {
    const file = files.reduce((a, b) => (Math.abs(b.midi - midi) < Math.abs(a.midi - midi) ? b : a));
    const step = 2 ** ((midi - file.midi + cents / 100) / 12), out = new Float32Array(Math.round(seconds * rate));
    for (let i = 0; i < out.length; i++) { const x = i * step, k = Math.floor(x); if (k + 1 >= file.data.length) break; out[i] = file.data[k] + (x - k) * (file.data[k + 1] - file.data[k]); }
    return out;
  };
}

export function makeCases(shapes, chordTypes, { count = 40, types = ['maj', 'min', '7', 'm7', 'maj7', 'sus4', 'dim', '9'], seed = 3, hands = 'both' } = {}) {
  const random = makeRandom(seed), pickOne = (list) => list[Math.floor(random() * list.length)], out = [];
  const common = ['maj', 'min', 'maj', 'min', ...types];
  for (let i = 0; i < count; i++) {
    const root = Math.floor(random() * 12), type = pickOne(common), chord = { root, type, bass: null };
    const [s] = shapes.planShapes([chord], { hands, picks: { [shapes.chordKey(chord)]: Math.floor(random() * 3) } });
    const want = [...new Set([...s.right.map(pc), ...(s.left === null ? [] : [pc(s.left)])])], low = s.left === null ? [] : [s.left];
    const add = (kind, right, left = low) => {
      const notes = [...left, ...right], got = new Set(notes.map(pc));
      const right_ = got.size === want.length && want.every((k) => got.has(k));
      if (kind.startsWith('right') === right_) out.push({ kind, want, name: shapes.chordKey(chord), notes });
    };
    add('right', s.right);
    // Any octave counts: the bass higher than shown, or left out.
    if (low.length && low[0] + 12 < s.right[0]) add('right, another bass', s.right, [low[0] + 12]);
    if (low.length && low[0] >= 41) add('right, another bass', s.right, [low[0] - 12 < 36 ? low[0] : low[0] - 12]);
    add('right, no bass', s.right, []);
    const k = Math.floor(random() * s.right.length), by = pickOne([-2, -1, 1, 2]);
    add('one note off', s.right.map((n, j) => (j === k ? n + by : n)));
    const j = Math.floor(random() * s.right.length);
    add('one note missing', s.right.filter((n) => pc(n) !== pc(s.right[j])), low);
    add('one note too many', [...s.right, s.right[k] + pickOne([1, 2, -1, -2])]);
    const other = { root: pc(root + pickOne([2, 5, 7, 9])), type: pickOne(['maj', 'min']), bass: null }, [o] = shapes.planShapes([chord, other], { hands }).slice(1);
    add('another chord', o.right, o.left === null ? [] : [o.left]);
  }
  return out;
}

export const ROOMS = { clean: { hiss: 0.0005, thin: 60 }, room: { hiss: 0.004, thin: 120, echo: true }, 'noisy phone': { hiss: 0.012, thin: 220, echo: true } };
export function play(piano, rate, one, room, random, before = null) {
  const seconds = 1.8, out = new Float32Array(Math.round(seconds * rate)), lead = Math.round(0.1 * rate);
  const cents = (random() - 0.5) * 16;
  const add = (notes, at, cut) => notes.forEach((midi) => {
    const x = piano(midi, seconds - 0.1, cents + (random() - 0.5) * 4, rate), from = at + Math.round(random() * 0.04 * rate), loud = 0.45 + 0.55 * random();
    for (let i = 0; i < x.length && from + i < out.length; i++) out[from + i] += x[i] * loud * (cut ? Math.exp(-Math.max(0, i / rate - cut) / 0.08) : 1);
  });
  if (before) { add(before, 0, 0.35); add(one.notes, Math.round(0.4 * rate)); } else add(one.notes, lead);
  if (room.echo) for (const [t, g] of [[0.023, 0.3], [0.041, 0.22], [0.067, 0.16], [0.11, 0.1]]) { const d = Math.round(t * rate); for (let i = out.length - 1; i >= d; i--) out[i] += g * out[i - d]; }
  // A small microphone: few low sounds. Then everything to the same loudness, and hiss.
  const a = Math.exp((-2 * Math.PI * room.thin) / rate);
  let last = 0, y = 0, peak = 0;
  for (let i = 0; i < out.length; i++) { const x = out[i]; y = a * (y + x - last); last = x; out[i] = y; peak = Math.max(peak, Math.abs(y)); }
  const by = (0.08 + 0.4 * random()) / peak;
  for (let i = 0; i < out.length; i++) out[i] = out[i] * by + (random() + random() - 1) * room.hiss;
  return out;
}

export function listenTo(rules, reader, rate, sound, want, options = {}) {
  const judge = rules.createChordJudge(want, options), hop = Math.round(0.06 * rate), padded = new Float32Array(reader.size + sound.length);
  padded.set(sound, reader.size);
  let last = null;
  for (let end = hop; end <= sound.length; end += hop) {
    const seen = reader.read(padded.subarray(end, end + reader.size), want), state = judge.next({ time: end / rate, ...seen });
    last = { ...state, notes: seen.notes };
    if (state.right) return { at: end / rate, last };
  }
  return { at: null, last };
}

export function runTrial({ rules, piano, rate, cases, room = ROOMS.room, options, seed = 11, changing = false }) {
  const reader = rules.createNoteReader(rate), random = makeRandom(seed), out = {};
  cases.forEach((one, i) => {
    // The chord that still rings is another one: hearing the wanted one there would be right.
    const asked = (notes) => { const got = new Set(notes.map(pc)); return got.size === one.want.length && one.want.every((k) => got.has(k)); };
    let k = i + 7;
    while (asked(cases[k % cases.length].notes) && k < i + 7 + cases.length) k++;
    const before = changing ? cases[k % cases.length].notes : null;
    const r = listenTo(rules, reader, rate, play(piano, rate, one, room, random, before), one.want, options);
    const row = out[one.kind] = out[one.kind] || { n: 0, accepted: 0, wait: 0, examples: [] };
    row.n++;
    if (r.at !== null) { row.accepted++; row.wait += r.at - (changing ? 0.4 : 0.1); }
    if ((r.at !== null) !== one.kind.startsWith('right')) row.examples.push(`${one.name} want ${one.want} played ${one.notes}: ${[...r.last.notes].map((v) => v.toFixed(2)).join(' ')}`);
  });
  return out;
}

export function checkEar({ rules, piano, rate, shapes, chordTypes, count = 20, seed = 501, rooms = ROOMS }) {
  const sum = {}, rows = [];
  for (const room of Object.values(rooms)) for (const changing of [false, true]) {
    const cases = makeCases(shapes, chordTypes, { count, seed: seed++ });
    // A missing 5th apart: a low note holds one, so it is the hardest to tell.
    for (const c of cases) if (c.kind === 'one note missing') { const fifth = (Number(c.name.split(':')[0]) + 7) % 12; if (c.want.includes(fifth) && !c.notes.some((n) => pc(n) === fifth)) c.kind = 'the 5th missing'; }
    for (const [kind, r] of Object.entries(runTrial({ rules, piano, rate, cases, room, changing }))) { const t = sum[kind] = sum[kind] || { n: 0, accepted: 0, wait: 0, examples: [] }; t.n += r.n; t.accepted += r.accepted; t.wait += r.wait; t.examples.push(...r.examples); }
  }
  const most = { 'one note off': 0.06, 'one note too many': 0.1, 'one note missing': 0.28, 'another chord': 0.02, 'the 5th missing': 0.55 };
  for (const [kind, t] of Object.entries(sum)) {
    const right = kind.startsWith('right'), share = t.accepted / t.n, ok = right ? share >= (kind === 'right, no bass' ? 0.8 : 0.86) :   // no bass: 76% before 2026-12-29
      share <= most[kind];
    rows.push({ section: `chord listener: ${kind === 'right' ? 'right chords' : kind}: ${t.accepted} of ${t.n} taken as right (${(share * 100).toFixed(0)}%)${right ? `, after ${(t.wait / t.accepted).toFixed(2)} s` : ''}`, checked: t.n, failed: ok ? 0 : 1, examples: ok ? [] : t.examples.slice(0, 5) });
  }
  return rows;
}
export function checkQuiet(rules, rate) {
  const reader = rules.createNoteReader(rate), random = makeRandom(9), row = { section: 'chord listener: silence, hiss, rumble and one voice are never a chord', checked: 0, failed: 0, examples: [] };
  let low = 0;
  const sounds = { silence: () => 0, hiss: () => (random() - 0.5) * 0.2, rumble: () => { low += (random() - 0.5 - low) * 0.01; return low; }, voice: (i) => { let v = 0; for (let h = 1; h < 12; h++) v += Math.sin((2 * Math.PI * 220 * h * i) / rate + 0.3 * Math.sin((2 * Math.PI * 5 * i) / rate) * h) / h; return v * 0.1; } };
  for (const [name, f] of Object.entries(sounds)) {
    const sound = Float32Array.from({ length: rate * 2 }, (_, i) => f(i));
    for (const want of [[0, 4, 7], [9, 0, 4], [7, 11, 2, 5], [9, 1, 4]]) { row.checked++; if (listenTo(rules, reader, rate, sound, want).at !== null) { row.failed++; row.examples.push(`${name}: ${want}`); } }
  }
  return [row];
}
