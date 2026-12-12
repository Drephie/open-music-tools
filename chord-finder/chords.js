/* chord-finder/chords.js: the Chord Finder's rules (spec: specs/chord-finder.md).
 * Pure: no sound, no DOM, no worker. Tested by tests/chord-finder.html (and jsc).
 * A key is shared/analysis-rules.js's { tonic: 0..11, mode: 'maj' | 'min' }.
 * A chord is { start, end, root: 0..11 | null (no chord), type, bass: 0..11 | null }
 * (bass only when it isn't the root: C/E).
 *
 *   CHORD_TYPES   [{ id, iv, suffix }]: maj, min, 7, m7, maj7, dim, sus4
 *   beatBounds(beats, seconds) -> [t0, t1, ...] the stretches chords are read
 *     in: one per beat (beats under 0.25 s apart are joined in pairs), a
 *     first stretch before the first beat, and every 0.5 s when there are no beats
 *   beatChroma(chroma, bounds) -> [{ start, end, treble[12], bass[12], level }]
 *     chroma: { hop, offset, treble, bass } from analyse(.., { chords: true });
 *     treble scaled so its top is 1, bass so it sums to 1; level: the
 *     stretch's loudest note class before scaling (0 = nothing heard)
 *   readChords({ chroma, beats, seconds, key }, options) -> [chord]
 *     each stretch scored against every chord (the notes, and the bass note
 *     counting most), then the best path through the song: a change costs
 *     options.change (default below), the key's own chords get a small
 *     bonus. Neighbouring stretches with the same chord are joined, and a
 *     quiet gap under 2 s keeps the chord before.
 *   chordName(chord, key, solfege) -> { root, suffix, bass, text }
 *     spelled for the key (spellOnLetter): bVII in C is Bb, V in A minor is E,
 *     #IV is F#; no key: C# Eb F# Ab Bb; never E#, B#, Cb, Fb or double
 *     signs (those are plain notes). No chord: text 'N.C.'.
 *     text: 'Bbmaj7/D', in solfege 'Sib maj7/Re'.
 *   inKey(key) -> the 12 note classes, true for the key's notes (minor also
 *     has the raised 7th)
 *   setChord(chords, i, { root, type, bass }) -> new list (equal neighbours joined)
 *   joinNext(chords, i) -> new list: chord i takes over the next one's time
 *   chordAt(chords, time) -> index or -1
 *   sheetText(chords, key, solfege) -> text to copy: lines of up to 8
 *     chords, each line starting with its time ('0:12  C  G  Am  F')
 *   chordNotes(chord) -> MIDI notes to hear it: bass around C2-B2, the
 *     chord above from C3, or [] for no chord
 */
import { LETTERS, spellOnLetter, keyRootName, keyUsesSharps, FLAT_LETTERS, FLAT_SOLFEGE, SHARP_LETTERS, SHARP_SOLFEGE } from '../shared/theory.js';

export const CHORD_TYPES = [
  { id: 'maj', iv: [0, 4, 7], suffix: '' },
  { id: 'min', iv: [0, 3, 7], suffix: 'm' },
  { id: '7', iv: [0, 4, 7, 10], suffix: '7' },
  { id: 'm7', iv: [0, 3, 7, 10], suffix: 'm7' },
  { id: 'maj7', iv: [0, 4, 7, 11], suffix: 'maj7' },
  { id: 'dim', iv: [0, 3, 6], suffix: 'dim' },
  { id: 'sus4', iv: [0, 5, 7], suffix: 'sus4' },
];
const TYPE = Object.fromEntries(CHORD_TYPES.map((t) => [t.id, t]));
const mod12 = (n) => ((n % 12) + 12) % 12;

// How much each thing counts, tuned on the trial songs (tests/chord-finder.html):
// 83% right there (root and major/minor), where Essentia's own chords read 69%.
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
for (const type of CHORD_TYPES) for (let root = 0; root < 12; root++) STATES.push({ root, type: type.id });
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
  const text = root + (suffix ? (solfege ? ' ' : '') + suffix : '') + (bass ? '/' + bass : '');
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
  list[i] = { ...list[i], root: none ? null : mod12(root), type: none ? null : (TYPE[type] ? type : 'maj'), bass: none || bass === null || mod12(bass) === mod12(root) ? null : mod12(bass) };
  return joinEqual(list);
}

export function joinNext(chords, i) {
  const list = chords.map((c) => ({ ...c }));
  if (!list[i] || !list[i + 1]) return list;
  list[i].end = list[i + 1].end;
  list.splice(i + 1, 1);
  return joinEqual(list);
}

export function chordAt(chords, time) {
  for (let i = 0; i < chords.length; i++) if (time >= chords[i].start && time < chords[i].end) return i;
  return chords.length && time >= chords[chords.length - 1].end ? chords.length - 1 : -1;
}

function clock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function sheetText(chords, key = null, solfege = false) {
  const lines = [];
  for (let i = 0; i < chords.length; i += 8) {
    const part = chords.slice(i, i + 8);
    lines.push(clock(part[0].start) + '  ' + part.map((c) => chordName(c, key, solfege).text).join('  '));
  }
  return lines.join('\n');
}

export function chordNotes(chord) {
  if (!chord || chord.root === null || chord.root === undefined) return [];
  const iv = (TYPE[chord.type] || TYPE.maj).iv;
  const bass = 36 + (chord.bass ?? chord.root);
  return [bass, ...iv.map((i) => 48 + chord.root + i)];
}
