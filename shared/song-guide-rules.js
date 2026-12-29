/* shared/song-guide-rules.js: from a song's chords to what the hands do in Chordigits
 * and Choordination, and what the guide shows when (spec: specs/song-guide.md).
 * Pure: no DOM, no sound. Tested by tests/song-guide.html (and jsc).
 *
 *   planGuide({ tool, chords, keys, chart }) -> { steps, modifiers, changed, different }
 *     tool: 'chordigits' | 'choordination'. chords, keys: shared/chords.js's, already in
 *     the key they are heard in. chart: shared/bars.js layOut.
 *     steps: [{ start, end, rest: true }] (a silence: let go), or
 *       { start, end, key (theory.js parseKey's), degree, modifier (theory.js), root,
 *         pcs: [note classes], exact, from: the song's chord }, and in Chordigits also
 *         { quality: 1 palm, -1 back, 0 sideways; color: 0 plain, 1 7th, 2 sus4, 3 add9 }.
 *       Neighbours that are played the same are one step; silences under a beat aren't steps.
 *     modifiers: Choordination's kinds of chord for this song, 8 at most, in menu order
 *     changed: how many different chords of the song aren't played exactly; different: of how many
 *     Chordigits follows the song's key changes. Choordination has one wheel for the whole
 *     song: the key's seven notes, or all twelve when the song needs others.
 *   nearest(chord, options) -> { option, exact }   the option that sounds most like the chord:
 *     the same main note if there is one, then its kind; without it, the most notes in common
 *   handOptions(key), wheelOptions(key, modifiers)   everything a tool can play in a key
 *   stepInfo(step, { octave, solfege }) -> theory.js getChordInfo's answer: names and notes
 *   isPlayed(step, midiNotes) -> are these notes (the lowest first) the step's chord?
 *   stepAt(steps, time) -> its number, 0 before the first
 *   beatsLeft(chart, now, end) -> whole beats until end, 1 or more; 0 when it is there
 *   guidePieces(rows, chart, seconds) -> [{ start, end, row }]   the song cut where its lines
 *     begin (rows: shared/song-words.js layWords), each from a beat; every 4 bars without words
 *     (row: -1)
 *   pieceAt(pieces, time) -> its number
 */
import { CHORD_TYPES, keyAt } from './chords.js';
import { CHORD_MODIFIERS, getChordInfo, parseKey, pc } from './theory.js';
import { beatAt } from './bars.js';

const TYPES = new Map(CHORD_TYPES.map((x) => [x.id, x]));
const pcsOf = (chord) => [...new Set(TYPES.get(chord.type).iv.map((n) => pc(chord.root + n)))];
const MOST_KINDS = 8;

const cache = new Map();
function options(key, list, more) {
  return list.flatMap((modifier, m) => Array.from({ length: key.chromatic ? 12 : 7 }, (_, degree) => {
    const { midiNotes } = getChordInfo({ key, degree, modifiers: [modifier, null] });
    return { key, degree, modifier, root: pc(midiNotes[0]), pcs: [...new Set(midiNotes.map(pc))], ...(more ? more(m) : {}) };
  }));
}
const id = (key) => (key.chromatic ? 'all' : `${key.rootIdx}_${key.scaleType}`);
// Sideways first: it is also what the number hand plays alone.
const HANDS = [[0, 0, 'Triad'], [0, 1, '7th'], [0, 2, 'Sus4'], [0, 3, 'Add9'], [1, 0, 'Maj'], [1, 1, 'Dom7'], [1, 3, 'MajAdd9'], [-1, 0, 'Min'], [-1, 1, 'Min7'], [-1, 3, 'MinAdd9']];
export function handOptions(key) {
  if (!cache.has(id(key))) cache.set(id(key), options(key, HANDS.map((h) => h[2]), (m) => ({ quality: HANDS[m][0], color: HANDS[m][1] })));
  return cache.get(id(key));
}
// The kinds that follow the key first ("Plain" plays most songs), then the menu's order.
const WHEEL = ['Triad', '7th', 'Add9', ...CHORD_MODIFIERS.filter((m) => !['Triad', '7th', 'Add9'].includes(m))];
export const wheelOptions = (key, modifiers = WHEEL) => options(key, WHEEL.filter((m) => modifiers.includes(m)));

// How much a chord with the same main note sounds unlike the one wanted: a wrong third is the
// worst, then a wrong fifth or seventh; a 9th, 11th or 13th left out hardly matters.
function unlike(want, have, root) {
  const rel = (list) => new Set(list.map((p) => pc(p - root)));
  const w = rel(want), h = rel(have);
  let cost = 0;
  const third = (s) => (s.has(4) ? 4 : s.has(3) ? 3 : 0);
  if (third(w) !== third(h)) cost += third(w) && third(h) ? 6 : 3;
  for (const n of w) if (!h.has(n) && n !== 3 && n !== 4) cost += n === 10 || n === 11 || n === 6 || n === 8 ? 1.5 : n === 7 ? 0.5 : 1;
  for (const n of h) if (!w.has(n) && n !== 3 && n !== 4) cost += n === 7 ? (w.has(6) || w.has(8) ? 1.5 : 0.5) : 1.5;
  return cost;
}
export function nearest(chord, list) {
  const want = pcsOf(chord);
  let best = null, least = Infinity;
  const same = list.some((o) => o.root === chord.root);
  for (const o of list) {
    let cost;
    if (same) { if (o.root !== chord.root) continue; cost = unlike(want, o.pcs, chord.root); } else {
      cost = want.filter((p) => !o.pcs.includes(p)).length * 2 + o.pcs.filter((p) => !want.includes(p)).length * 1.5 + (o.pcs.includes(chord.root) ? 0 : 1);
    }
    if (cost < least - 1e-9) { least = cost; best = o; }
  }
  return { option: best, exact: same && least === 0 };
}

const keyFor = (key) => (key ? parseKey(`${key.tonic}_${key.mode}`) : parseKey('0_maj'));
const nameId = (c) => `${c.root} ${c.type}`;

export function planGuide({ tool, chords, keys, chart }) {
  const beat = chart && chart.beats.length > 2 ? (chart.beats[chart.beats.length - 1] - chart.beats[0]) / (chart.beats.length - 1) : 0.5;
  const real = [];
  for (const c of chords) {
    const last = real[real.length - 1];
    if (c.root === null && last && c.end - c.start < beat) last.end = c.end; else real.push({ ...c });
  }
  const sounding = real.filter((c) => c.root !== null), key0 = keyFor(keys[0] && keys[0].key);
  let pick, modifiers = null;
  if (tool === 'chordigits') pick = (c) => nearest(c, handOptions(keyFor(keyAt(keys, c.start))));
  else {
    // One wheel for the whole song: twelve notes only when the key's seven aren't enough.
    const own = new Set(wheelOptions(key0, ['Triad']).map((o) => o.root));
    const key = sounding.every((c) => own.has(c.root)) ? key0 : parseKey('chromatic');
    let list = wheelOptions(key);
    const used = new Map();
    for (const c of sounding) { const m = nearest(c, list).option.modifier; used.set(m, (used.get(m) || 0) + c.end - c.start); }
    const keep = [...used].sort((a, b) => b[1] - a[1]).slice(0, MOST_KINDS).map(([m]) => m);
    if (!keep.length) keep.push('Triad');
    modifiers = CHORD_MODIFIERS.filter((m) => keep.includes(m));
    list = wheelOptions(key, modifiers);
    pick = (c) => nearest(c, list);
  }
  const steps = [], all = new Set(), off = new Set();
  for (const c of real) {
    const last = steps[steps.length - 1];
    if (c.root === null) { if (last && last.rest) last.end = c.end; else steps.push({ start: c.start, end: c.end, rest: true }); continue; }
    const { option, exact } = pick(c);
    all.add(nameId(c));
    if (!exact) off.add(nameId(c));
    if (last && !last.rest && last.degree === option.degree && last.modifier === option.modifier && id(last.key) === id(option.key)) { last.end = c.end; last.exact = last.exact && exact; } else steps.push({ start: c.start, end: c.end, ...option, exact, from: c });
  }
  return { steps, modifiers, changed: off.size, different: all.size };
}

export const stepInfo = (step, { octave = 0, solfege = false } = {}) => getChordInfo({ key: step.key, degree: step.degree, modifiers: [step.modifier, null], octave, solfege });
export function isPlayed(step, midiNotes) {
  if (step.rest) return !midiNotes || !midiNotes.length;
  if (!midiNotes || !midiNotes.length || pc(midiNotes[0]) !== step.root) return false;
  const now = new Set(midiNotes.map(pc));
  return now.size === step.pcs.length && step.pcs.every((p) => now.has(p));
}
export function stepAt(steps, time) {
  let i = 0;
  while (i + 1 < steps.length && time >= steps[i + 1].start) i++;
  return i;
}
export function beatsLeft(chart, now, end) {
  if (now >= end) return 0;
  // A chord may begin a hair before its beat.
  const last = beatAt(chart, end + 0.05);
  return Math.max(1, (end + 0.05 >= chart.beats[last + 1] ? last + 1 : last) - beatAt(chart, now));
}
export function guidePieces(rows, chart, seconds) {
  const floor = (time) => { let b = 0; for (const x of chart.beats) if (x <= time + 0.05) b = x; else break; return b; };
  const lines = rows.map((r, row) => ({ r, row })).filter(({ r }) => !r.heading && r.end > r.start);
  const starts = lines.some(({ r }) => r.words) ? lines.map(({ r, row }) => ({ start: floor(r.start), row }))
    : chart.bars.filter((_, i) => i % 4 === 0).map((b) => ({ start: chart.beats[b.first], row: -1 }));
  if (!starts.length || starts[0].start > 0) starts.unshift({ start: 0, row: -1 });
  const out = [];
  for (const s of starts) { const last = out[out.length - 1]; if (last && s.start - last.start < 0.5) { if (last.row < 0) last.row = s.row; } else out.push({ ...s }); }
  return out.map((p, i) => ({ ...p, end: i + 1 < out.length ? out[i + 1].start : seconds }));
}
export function pieceAt(pieces, time) {
  let i = 0;
  while (i + 1 < pieces.length && time >= pieces[i + 1].start - 0.01) i++;
  return i;
}
