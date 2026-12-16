/* shared/chords.js: a song's chords: reading, naming and changing them (made for the
 * Chord Finder, spec: specs/chord-finder.md; also used by Learn a Song).
 * Pure: no sound, no DOM, no worker. Tested by tests/chord-finder.html (and jsc).
 * A key is shared/analysis-rules.js's { tonic: 0..11, mode: 'maj' | 'min' }.
 * A chord is { start, end, root: 0..11 | null (no chord), type, bass: 0..11 | null }
 * (bass only when it isn't the root: C/E).
 *
 *   CHORD_TYPES   [{ id, iv, suffix, more }]: maj, min, 7, m7, maj7, dim, sus4, and
 *     with more: true the rarer ones (9, 13, m7b5, aug...)
 *   readHeard({ heard, beats, seconds }, options) -> [chord]   the reader in use
 *     heard: from hearChords (shared/chord-model.js): five small models' guesses
 *     every 0.023 s. Their average gives the best path through the song (a
 *     change costs options.change), changes next to a beat are moved onto it,
 *     and quiet gaps under 2 s keep the chord before. chord.unsure: true when
 *     the five don't all hear the same root and triad: worth checking by ear;
 *     then chord.others: up to 3 other chords [{ root, type, bass }] that some
 *     of the five heard instead, the most heard first.
 *     On the trial songs: 96% right (root and major/minor); half of the unsure
 *     ones were wrong there.
 *   onBeats(chords, beats) -> the chords with each change that is next to a beat
 *     moved onto it (readHeard does it too when it is given beats)
 *   beatBounds(beats, seconds) -> [t0, t1, ...] the stretches chords are read
 *     in: one per beat (beats under 0.25 s apart are joined in pairs), a
 *     first stretch before the first beat, and every 0.5 s when there are no beats
 *   beatChroma(chroma, bounds) -> [{ start, end, treble[12], bass[12], level }]
 *     chroma: { hop, offset, treble, bass } from analyse(.., { chords: true });
 *     treble scaled so its top is 1, bass so it sums to 1; level: the
 *     stretch's loudest note class before scaling (0 = nothing heard)
 *   readChords({ chroma, beats, seconds, key }, options) -> [chord]
 *     the simpler reader, used only when the models can't be loaded (87%):
 *     each stretch scored against every chord (the notes, and the bass note
 *     counting most), then the best path through the song: a change costs
 *     options.change (default below), the key's own chords get a small
 *     bonus. Neighbouring stretches with the same chord are joined, and a
 *     quiet gap under 2 s keeps the chord before.
 *   chordName(chord, key, solfege) -> { root, suffix, bass, text }
 *     spelled for the key (spellOnLetter): bVII in C is Bb, V in A minor is E,
 *     #IV is F#; no key: C# Eb F# Ab Bb; never E#, B#, Cb, Fb or double
 *     signs (those are plain notes). No chord: text 'N.C.'.
 *     text: 'Bbmaj7/D', in solfege 'Sibmaj7/Re'.
 *   inKey(key) -> the 12 note classes, true for the key's notes (minor also
 *     has the raised 7th)
 *   setChord(chords, i, { root, type, bass }) -> new list (equal neighbours joined);
 *     a chord you set is no longer unsure
 *   moveStart(chords, i, time) -> chords   chord i begins at time instead; the same
 *     list when that isn't between its neighbours. roomFor(chords, i) -> [from, to]
 *   splitAt(chords, time) -> { chords, i } | null   the chord sounding then cut in two; i: the
 *     second part. null when a chord already begins or ends there
 *   setEverywhere(chords, i, { root, type, bass }, skip) -> { chords, starts }   chord i and all
 *     those just like it changed; starts: when each of them begins
 *   joinNext(chords, i) -> new list: chord i takes over the next one's time
 *   chordAt(chords, time) -> index or -1
 *   moveChord(chord, n), moveKey(key, n) -> the same, n half steps up (down: negative)
 *   placeKeyChanges(changes, key, chords) -> [{ time, key }]   the key changes the
 *     song's notes show (shared/analysis-rules.js keyChanges, a few seconds off),
 *     each moved to the chord where the new key really begins: the one that
 *     leaves the most chords inside their own key
 *   keyAt(keys, time) -> the key there; keys: [{ time: 0, key }, ...the changes]
 *   chordNotes(chord) -> MIDI notes to hear it: bass around C2-B2, the
 *     chord above from C3, or [] for no chord
 */
import { LETTERS, spellOnLetter, keyRootName, keyUsesSharps, FLAT_LETTERS, FLAT_SOLFEGE, SHARP_LETTERS, SHARP_SOLFEGE } from './theory.js';

export const CHORD_TYPES = [
  { id: 'maj', iv: [0, 4, 7], suffix: '' },
  { id: 'min', iv: [0, 3, 7], suffix: 'm' },
  { id: '7', iv: [0, 4, 7, 10], suffix: '7' },
  { id: 'm7', iv: [0, 3, 7, 10], suffix: 'm7' },
  { id: 'maj7', iv: [0, 4, 7, 11], suffix: 'maj7' },
  { id: 'dim', iv: [0, 3, 6], suffix: 'dim' },
  { id: 'sus4', iv: [0, 5, 7], suffix: 'sus4' },
  { id: 'sus2', iv: [0, 2, 7], suffix: 'sus2', more: true },
  { id: 'aug', iv: [0, 4, 8], suffix: 'aug', more: true },
  { id: '6', iv: [0, 4, 7, 9], suffix: '6', more: true },
  { id: 'm6', iv: [0, 3, 7, 9], suffix: 'm6', more: true },
  { id: 'add9', iv: [0, 4, 7, 14], suffix: 'add9', more: true },
  { id: '9', iv: [0, 4, 7, 10, 14], suffix: '9', more: true },
  { id: 'm9', iv: [0, 3, 7, 10, 14], suffix: 'm9', more: true },
  { id: 'maj9', iv: [0, 4, 7, 11, 14], suffix: 'maj9', more: true },
  { id: '11', iv: [0, 7, 10, 14, 17], suffix: '11', more: true },
  { id: '13', iv: [0, 4, 10, 14, 21], suffix: '13', more: true },
  { id: '7sus4', iv: [0, 5, 7, 10], suffix: '7sus4', more: true },
  { id: 'm7b5', iv: [0, 3, 6, 10], suffix: 'm7♭5', more: true },
  { id: 'dim7', iv: [0, 3, 6, 9], suffix: 'dim7', more: true },
];
const TYPE = Object.fromEntries(CHORD_TYPES.map((t) => [t.id, t]));
const mod12 = (n) => ((n % 12) + 12) % 12;

// How much each thing counts, tuned on the trial songs (tests/chord-finder.html):
// 87% right there (root and major/minor), where Essentia's own chords read 69%.
export const DEFAULTS = {
  change: 0.3,      // cost of a chord change between stretches
  bass: 0.2,        // the bass note on the root
  bassOther: 0.12,  // the bass on another chord note (an inversion)
  inKey: 0.04,      // a chord made of the key's notes
  typeBias: { maj: 0, min: 0, '7': -0.06, m7: -0.07, maj7: -0.08, dim: -0.1, sus4: -0.1 },
  blend: 0.85,      // per stretch: 0 the average of its frames, 1 the middle value
  gap: 2,          // shorter quiet stretches between chords keep the chord before
  silent: 0.05,     // stretches quieter than this share of the song's typical stretch are no chord
};

export function beatBounds(beats, seconds) {
  let b = (beats || []).filter((t) => t >= 0 && t < seconds).sort((x, y) => x - y);
  if (b.length < 4) { b = []; for (let t = 0; t < seconds; t += 0.5) b.push(t); }
  // Very fast beats (a ×2 reading): every other one.
  const gaps = b.slice(1).map((t, i) => t - b[i]).sort((x, y) => x - y);
  if (gaps.length && gaps[gaps.length >> 1] < 0.25) b = b.filter((_, i) => i % 2 === 0);
  const out = [];
  if (b[0] > 0.1) out.push(0);
  out.push(...b);
  if (seconds - out[out.length - 1] > 0.05) out.push(seconds);
  else out[out.length - 1] = seconds;
  return out;
}

export function beatChroma(chroma, bounds, blend = DEFAULTS.blend) {
  const { hop, offset = 0, treble, bass } = chroma;
  const frames = Math.floor(treble.length / 12);
  const out = [];
  for (let i = 0; i + 1 < bounds.length; i++) {
    const start = bounds[i], end = bounds[i + 1];
    let a = Math.ceil((start - offset) / hop), z = Math.floor((end - offset) / hop - 1e-9);
    a = Math.max(0, a); z = Math.min(frames - 1, z);
    if (z < a) { a = z = Math.max(0, Math.min(frames - 1, Math.round(((start + end) / 2 - offset) / hop))); }
    // Each note class's middle value over the stretch's frames, blended with
    // the average: drum hits are short, so they don't move the middle value
    // (the trial's band songs had drum tones in every chord), but a strummed
    // guitar fades fast, and the average keeps it.
    const t = new Array(12).fill(0), bs = new Array(12).fill(0), col = [];
    for (let k = 0; k < 12; k++) {
      for (const [src, dst] of [[treble, t], [bass, bs]]) {
        col.length = 0;
        for (let f = a; f <= z; f++) col.push(src[f * 12 + k]);
        col.sort((x, y) => x - y);
        const m = col.length >> 1;
        const median = col.length % 2 ? col[m] : (col[m - 1] + col[m]) / 2;
        const mean = col.reduce((x, y) => x + y, 0) / col.length;
        dst[k] = blend * median + (1 - blend) * mean;
      }
    }
    const top = Math.max(...t), sum = bs.reduce((x, y) => x + y, 0);
    out.push({ start, end, level: top, treble: t.map((x) => (top > 0 ? x / top : 0)), bass: bs.map((x) => (sum > 0 ? x / sum : 0)) });
  }
  return out;
}

export function inKey(key) {
  const steps = key.mode === 'maj' ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 8, 10, 11];
  const set = new Array(12).fill(false);
  for (const s of steps) set[mod12(key.tonic + s)] = true;
  return set;
}

// Every chord the path can choose: 12 roots × the types, then no chord.
const STATES = [];
for (const type of CHORD_TYPES.filter((t) => !t.more)) for (let root = 0; root < 12; root++) STATES.push({ root, type: type.id });
STATES.push({ root: null, type: null });

function scoreStretch(seg, opt, keySet) {
  const t = seg.treble, norm = Math.sqrt(t.reduce((s, x) => s + x * x, 0)) || 1;
  const scores = new Float64Array(STATES.length);
  for (let s = 0; s < STATES.length - 1; s++) {
    const { root, type } = STATES[s], iv = TYPE[type].iv;
    // Cosine between the notes heard and the chord's notes.
    let dot = 0;
    for (const i of iv) dot += t[mod12(root + i)];
    let score = dot / (norm * Math.sqrt(iv.length));
    score += opt.bass * seg.bass[root];
    let other = 0;
    for (const i of iv.slice(1)) other = Math.max(other, seg.bass[mod12(root + i)]);
    score += opt.bassOther * other;
    score += opt.typeBias[type] || 0;
    if (keySet && iv.every((i) => keySet[mod12(root + i)])) score += opt.inKey;
    scores[s] = score;
  }
  scores[STATES.length - 1] = seg.quiet ? 10 : 0.25;
  return scores;
}

export function readChords({ chroma, beats, seconds, key = null }, options = {}) {
  const opt = { ...DEFAULTS, ...options, typeBias: { ...DEFAULTS.typeBias, ...(options.typeBias || {}) } };
  const segs = beatChroma(chroma, beatBounds(beats, seconds), opt.blend);
  if (!segs.length) return [];
  // Quiet next to the song's typical stretch (its middle level): the loudest
  // one can be many times louder than the rest.
  const levels = segs.map((s) => s.level).sort((a, b) => a - b), typical = levels[levels.length >> 1];
  for (const s of segs) s.quiet = !(typical > 0) || s.level < opt.silent * typical;
  const keySet = key ? inKey(key) : null;
  const n = STATES.length;
  // Best path (Viterbi): staying is free, changing costs opt.change.
  let prev = scoreStretch(segs[0], opt, keySet);
  const back = [];
  for (let i = 1; i < segs.length; i++) {
    const sc = scoreStretch(segs[i], opt, keySet);
    let best = 0;
    for (let s = 1; s < n; s++) if (prev[s] > prev[best]) best = s;
    const cur = new Float64Array(n), from = new Int16Array(n);
    for (let s = 0; s < n; s++) {
      const stay = prev[s], move = prev[best] - opt.change;
      if (stay >= move) { cur[s] = stay + sc[s]; from[s] = s; } else { cur[s] = move + sc[s]; from[s] = best; }
    }
    back.push(from); prev = cur;
  }
  let s = 0;
  for (let k = 1; k < n; k++) if (prev[k] > prev[s]) s = k;
  const path = [s];
  for (let i = back.length - 1; i >= 0; i--) { s = back[i][s]; path.push(s); }
  path.reverse();
  // Join equal neighbours; the bass of each chord is the note the bass
  // played most over it, kept when it is another chord note (an inversion).
  const out = [];
  for (let i = 0; i < segs.length; i++) {
    const st = STATES[path[i]], last = out[out.length - 1];
    if (last && last.root === st.root && last.type === st.type) { last.end = segs[i].end; last._b.push(segs[i]); continue; }
    out.push({ start: segs[i].start, end: segs[i].end, root: st.root, type: st.type, bass: null, _b: [segs[i]] });
  }
  for (const c of out) {
    if (c.root !== null) {
      const b = new Array(12).fill(0);
      for (const g of c._b) for (let k = 0; k < 12; k++) b[k] += g.bass[k] * (g.end - g.start);
      const top = b.indexOf(Math.max(...b)), total = b.reduce((x, y) => x + y, 0);
      if (top !== c.root && total > 0 && b[top] / total > 0.45 && b[top] > 2.5 * b[c.root] && TYPE[c.type].iv.includes(mod12(top - c.root))) c.bass = top;
    }
    delete c._b;
  }
  // A short quiet gap (under opt.gap seconds) between chords is a rest, not
  // a chord change: the chord before carries on through it.
  const kept = [];
  for (const c of out) {
    const last = kept[kept.length - 1];
    if (last && c.root === null && c.end - c.start < opt.gap && last.root !== null) { last.end = c.end; continue; }
    if (last && last.root === c.root && last.type === c.type && last.bass === c.bass) { last.end = c.end; continue; }
    kept.push(c);
  }
  return kept;
}

// --- FROM THE CHORD MODELS (shared/chord-model.js) ---
// The chords they can name, as lv-chordia's own list: which triad (maj, min,
// sus4, sus2, dim, aug), bass (semitones above the root), 7th, 9th, 11th and
// 13th (places in each group of numbers; 0 = not there), in order of preference.
const MODEL_CHORDS = [
  ['min', 1, 10], ['min', 1, 2], ['maj', 0, 10], ['maj', 0, 2],
  ['7sus4', 2, 0, 2], ['sus2', 3], ['sus4', 2],
  ['13', 0, 0, 2, 1, 1, 1], ['11', 0, 0, 2, 1, 1], ['m9', 1, 0, 2, 1], ['9', 0, 0, 2, 1], ['maj9', 0, 0, 1, 1],
  ['dim7', 4, 0, 3], ['m7b5', 4, 0, 2], ['m7', 1, 0, 2], ['7', 0, 0, 2], ['maj7', 0, 0, 1],
  ['min', 1, 7], ['min', 1, 3], ['maj', 0, 7], ['maj', 0, 4], ['dim', 4], ['aug', 5], ['min', 1], ['maj', 0],
];
const MODEL_STATES = [{ root: null, type: null, bass: null, at: [0, 73] }];
for (const [type, triad, bass = 0, seventh = 0, ninth = 0, eleventh = 0, thirteenth = 0] of MODEL_CHORDS) {
  for (let root = 0; root < 12; root++) {
    const low = mod12(root + bass);
    MODEL_STATES.push({ root, type, bass: bass ? low : null, at: [1 + triad * 12 + root, 74 + low, 86 + seventh, 90 + ninth, 94 + eleventh, 97 + thirteenth] });
  }
}
export const MODEL_DEFAULTS = {
  change: 30,   // cost of a chord change (lv-chordia's own)
  gap: 2,       // shorter quiet stretches between chords keep the chord before
  beat: 0.12,   // a change this close to a beat is moved onto it (seconds)
  votes: 5,     // sure when this many of the five models hear the same triad
};

// The whole chord each model hears most over a stretch, where it isn't the one shown.
function otherChords(probs, { s: shown, a, b }) {
  const heard = new Map(), W = 100;
  for (const p of probs) {
    const sum = new Float64Array(W);
    for (let f = a; f < b; f++) for (let k = 0; k < W; k++) sum[k] += Math.log(p[f * W + k] + 1e-6);
    let best = 1, top = -Infinity;
    for (let s = 1; s < MODEL_STATES.length; s++) {
      let score = 0;
      for (const k of MODEL_STATES[s].at) score += sum[k];
      if (score > top) { top = score; best = s; }
    }
    if (best !== shown) heard.set(best, (heard.get(best) || 0) + 1);
  }
  return [...heard].sort((x, y) => y[1] - x[1]).slice(0, 3).map(([s]) => { const { root, type, bass } = MODEL_STATES[s]; return { root, type, bass }; });
}

export function readHeard({ heard, beats, seconds }, options = {}) {
  const opt = { ...MODEL_DEFAULTS, ...options }, { hop, frames, probs } = heard, n = MODEL_STATES.length, W = 100;
  if (!frames) return [];
  // Best path through the song (Viterbi) over the models' average.
  const logs = new Float32Array(W), from = new Int16Array(frames * n);
  let prev = new Float64Array(n).fill(-Infinity), cur = new Float64Array(n), best = 0;
  prev[0] = 0;
  for (let f = 0; f < frames; f++) {
    for (let k = 0; k < W; k++) { let s = 0; for (const p of probs) s += p[f * W + k]; logs[k] = Math.log(s / probs.length + 1e-9); }
    const move = prev[best] - opt.change;
    let top = 0;
    for (let s = 0; s < n; s++) {
      let score = 0;
      for (const k of MODEL_STATES[s].at) score += logs[k];
      const stay = f === 0 || prev[s] > move;
      // The song may start with any chord.
      cur[s] = (f === 0 ? 0 : stay ? prev[s] : move) + score;
      from[f * n + s] = stay ? s : best;
      if (cur[s] > cur[top]) top = s;
    }
    [prev, cur] = [cur, prev]; best = top;
  }
  const path = new Int16Array(frames);
  for (let f = frames - 1, s = best; f >= 0; f--) { path[f] = s; s = from[f * n + s]; }
  let out = [];
  for (let f = 0; f < frames; f++) {
    const last = out[out.length - 1];
    if (last && last.s === path[f]) last.b = f + 1; else out.push({ s: path[f], a: f, b: f + 1 });
  }
  // Short quiet gaps are rests: the chord before carries on. One at the very
  // start (under a second) goes to the first chord.
  const kept = [];
  for (const c of out) {
    const last = kept[kept.length - 1];
    if (last && last.s !== 0 && c.s === 0 && (c.b - c.a) * hop < opt.gap) { last.end = c.b; continue; }
    if (last && last.s === 0 && last.a === 0 && last.b * hop < 1) { c.start = 0; kept.pop(); }
    if (last && last.s === c.s) { last.end = c.b; last.b = c.b; continue; }
    kept.push({ ...c, start: c.start ?? c.a, end: c.b });
  }
  out = kept.map((c) => {
    const { root, type, bass } = MODEL_STATES[c.s];
    const chord = { start: c.start * hop, end: c.end * hop, root, type, bass };
    // Each model on its own: which triad it hears most over this stretch.
    const triad = MODEL_STATES[c.s].at[0];
    let votes = 0;
    for (const p of probs) {
      const sum = new Float64Array(73);
      for (let f = c.a; f < c.b; f++) for (let k = 0; k < 73; k++) sum[k] += Math.log(p[f * W + k] + 1e-6);
      if (sum.indexOf(Math.max(...sum)) === triad) votes++;
    }
    if (root !== null && votes < opt.votes) { chord.unsure = true; chord.others = otherChords(probs, c); }
    return chord;
  });
  if (out.length) out[out.length - 1].end = seconds;
  return beats && beats.length ? onBeats(out, beats, opt.beat) : out;
}

export function onBeats(chords, beats, reach = MODEL_DEFAULTS.beat) {
  const out = chords.map((c) => ({ ...c }));
  for (let i = 1; i < out.length; i++) {
    let near = null;
    for (const b of beats) if (near === null || Math.abs(b - out[i].start) < Math.abs(near - out[i].start)) near = b;
    if (near !== null && Math.abs(near - out[i].start) <= reach && near > out[i - 1].start + 0.1 && near < out[i].end - 0.1) out[i - 1].end = out[i].start = near;
  }
  return out;
}

const ROOT_LETTER = [0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6]; // semitones above -> letters above (bVII, bIII, #IV)
function spellRoot(pc, key, solfege) {
  if (!key) return (solfege ? FLAT_SOLFEGE : FLAT_LETTERS)[pc].replace(/^(Db|Reb)$/, solfege ? 'Do#' : 'C#').replace(/^(Gb|Solb)$/, solfege ? 'Fa#' : 'F#');
  const tonicLetter = LETTERS.indexOf(keyRootName(key.tonic, key.mode, false)[0]);
  const name = spellOnLetter(tonicLetter + ROOT_LETTER[mod12(pc - key.tonic)], pc, solfege);
  return awkward(name, pc) ? plainNote(pc, key, solfege) : name;
}
// E#, B#, Cb, Fb and double signs read better as plain notes (F, C, B, E).
const awkward = (name, pc) => { const acc = name.replace(/^(Sol|Do|Re|Mi|Fa|La|Si|[A-G])/, ''); return acc.length > 1 || (!!acc && [0, 2, 4, 5, 7, 9, 11].includes(pc)); };

// A note by itself: a white key by its letter, a black key as the key's
// signature leans (sharps or flats; no key: C# Eb F# Ab Bb).
function plainNote(pc, key, solfege) {
  const sharp = key ? keyUsesSharps(key.tonic, key.mode) : [1, 6].includes(pc);
  return (sharp ? (solfege ? SHARP_SOLFEGE : SHARP_LETTERS) : (solfege ? FLAT_SOLFEGE : FLAT_LETTERS))[pc];
}

export function chordName(chord, key = null, solfege = false) {
  if (!chord || chord.root === null || chord.root === undefined) return { root: '', suffix: '', bass: '', text: 'N.C.' };
  const root = spellRoot(chord.root, key, solfege);
  const suffix = TYPE[chord.type] ? TYPE[chord.type].suffix : '';
  let bass = '';
  if (chord.bass !== null && chord.bass !== undefined && chord.bass !== chord.root) {
    const rootLetter = LETTERS.indexOf(spellRoot(chord.root, key, false)[0]);
    const iv = mod12(chord.bass - chord.root);
    const steps = { 3: 2, 4: 2, 5: 3, 6: 4, 7: 4, 10: 6, 11: 6 }[iv] ?? ROOT_LETTER[iv];
    bass = spellOnLetter(rootLetter + steps, chord.bass, solfege);
    // No double sharps or flats, and a white key keeps its own name (D#/F##
    // and Dbm/Fb read D#/G and Dbm/E): then the bass is spelled as the key would.
    if (awkward(bass, chord.bass)) bass = plainNote(chord.bass, key, solfege);
  }
  const text = root + suffix + (bass ? '/' + bass : '');
  return { root, suffix, bass, text };
}

function joinEqual(list) {
  const out = [];
  for (const c of list) {
    const last = out[out.length - 1];
    if (last && last.root === c.root && last.type === c.type && last.bass === c.bass) last.end = c.end;
    else out.push({ ...c });
  }
  return out;
}

export function setChord(chords, i, { root, type, bass = null }) {
  const list = chords.map((c) => ({ ...c }));
  if (!list[i]) return list;
  const none = root === null || root === undefined;
  delete list[i].unsure; delete list[i].others;
  list[i] = { ...list[i], root: none ? null : mod12(root), type: none ? null : (TYPE[type] ? type : 'maj'), bass: none || bass === null || mod12(bass) === mod12(root) ? null : mod12(bass) };
  return joinEqual(list);
}

// A chord the tool missed: the one sounding at time is cut in two there, and the
// second part (the same chord for now) is the new one. Too near a change: null.
export function splitAt(chords, time, gap = 0.12) {
  const i = chords.findIndex((c) => time > c.start + gap && time < c.end - gap);
  if (i < 0) return null;
  const { unsure, others, sure, ...same } = chords[i];
  return { chords: [...chords.slice(0, i), { ...chords[i], end: time }, { ...same, start: time }, ...chords.slice(i + 1)], i: i + 1 };
}
// Chord i and every other one just like it become another; skip(chord): those to leave.
export function setEverywhere(chords, i, { root, type, bass = null }, skip = () => false) {
  const was = chords[i], starts = [], now = setChord([was], 0, { root, type, bass })[0];
  const list = chords.map((c, k) => {
    if (c.root !== was.root || c.type !== was.type || (c.bass ?? null) !== (was.bass ?? null) || (k !== i && skip(c))) return c;
    starts.push(c.start);
    return { ...now, start: c.start, end: c.end };
  });
  return { chords: joinEqual(list), starts };
}
// Chord i starts at time instead, taking from or giving to the one before it. It
// never passes its neighbours: the same list comes back when time isn't between them.
export const roomFor = (chords, i, gap = 0.08) => [i ? chords[i - 1].start + gap : 0, chords[i].end - gap];
export function moveStart(chords, i, time) {
  const c = chords[i];
  if (!c) return chords;
  const [from, to] = roomFor(chords, i);
  if (time < from || time > to || Math.abs(time - c.start) < 1e-3) return chords;
  const out = chords.slice();
  out[i] = { ...c, start: time };
  if (i) out[i - 1] = { ...chords[i - 1], end: time };
  else out.unshift({ start: c.start, end: time, root: null, type: null, bass: null }); // nothing played before it
  return out;
}
export function joinNext(chords, i) {
  const list = chords.map((c) => ({ ...c }));
  if (!list[i] || !list[i + 1]) return list;
  list[i].end = list[i + 1].end;
  delete list[i].unsure; delete list[i].others;
  list.splice(i + 1, 1);
  return joinEqual(list);
}

export function chordAt(chords, time) {
  for (let i = 0; i < chords.length; i++) if (time >= chords[i].start && time < chords[i].end) return i;
  return chords.length && time >= chords[chords.length - 1].end ? chords.length - 1 : -1;
}

export function chordNotes(chord) {
  if (!chord || chord.root === null || chord.root === undefined) return [];
  const iv = (TYPE[chord.type] || TYPE.maj).iv;
  const bass = 36 + (chord.bass ?? chord.root);
  return [bass, ...iv.map((i) => 48 + chord.root + i)];
}

export const moveChord = (c, n) => (c.root === null || !n ? c : { ...c, root: mod12(c.root + n), bass: c.bass === null || c.bass === undefined ? c.bass : mod12(c.bass + n) });
export const moveKey = (key, n) => (key && n ? { ...key, tonic: mod12(key.tonic + n) } : key);

export function keyAt(keys, time) {
  let k = null;
  for (const c of keys) if (c.time <= time + 1e-6 || !k) k = c.key;
  return k;
}

export function placeKeyChanges(changes, key, chords, { before = 12, after = 16 } = {}) {
  const out = [];
  let current = key, floor = 0;
  for (const change of changes || []) {
    const fits = (c, notes) => c.root === null || TYPE[c.type].iv.slice(0, 3).every((i) => notes[mod12(c.root + i)]);
    const was = inKey(current), will = inKey(change.key);
    const near = chords.filter((c) => c.end > change.time - before && c.start < change.time + after && c.start >= floor);
    let time = change.time, best = -1, home = false;
    for (const at of near) {
      let good = 0;
      for (const c of near) if (fits(c, c.start < at.start ? was : will)) good += c.end - c.start;
      // As good in two places (a chord both keys share): where the new key's own
      // chord comes, or else the later one.
      const own = at.root === change.key.tonic && TYPE[at.type].iv.includes(change.key.mode === 'min' ? 3 : 4);
      if (good > best + 0.01 || (good > best - 0.01 && (own || !home))) { best = Math.max(best, good); home = own; time = at.start; }
    }
    out.push({ time, key: change.key });
    current = change.key; floor = time;
  }
  return out;
}
