/* learn-a-song/shapes.js: which keys each hand plays for a song's chords, and
 * with which fingers (spec: specs/learn-a-song.md). Pure: no DOM, no sound.
 * Tested by tests/learn-a-song.html (and jsc).
 * A chord is shared/chords.js's { root: 0..11 | null (no chord), type, bass }.
 *
 *   simpleChord(chord) -> the three-note version, no bass note: Cmaj7 and C9 -> C,
 *     Dm7/G -> Dm, Bm7b5 -> Bdim, G7sus4 and G11 -> Gsus4
 *   handNotes(chord, hands) -> { left: 0..11 | null, right: [note classes, going up
 *     from the root], bottom: 0..11 | null, skipped }   hands: 'both' | 'right'
 *     both: the left hand plays the bass (C/E: E), the right the chord, never more
 *       than four notes: five-note chords leave out the one the left hand has.
 *     right: no left hand; a bass that is one of the chord's notes is the right
 *       hand's lowest (bottom). Five-note chords lose the 5th (or the 9th, when
 *       there is no 5th). skipped: true when the bass can't be played (C/D).
 *   shapesOf(chord, hands) -> how many shapes it has (3 notes: 3, 4 notes: 4)
 *   planShapes(chords, { hands, simple, picks }) -> [shape | null], one for each
 *       chord of the song (null: no chord)
 *     shape: { key, inversion, right: [midi, low to high], left: midi | null,
 *       fingers: [1..5 for each right note], leftFinger, skipped }
 *     key: names the chord as played, the same for the same chord (chordKey)
 *     Each shape is the one nearest to the shape before it; the first is the
 *     basic one. simple: the chords as simpleChord, and one shape for each
 *     chord, the same all through the song, chosen so that all the song's
 *     changes together move the hand little.
 *     picks: { [key]: inversion }, the person's own choice for a chord.
 *     Inversion 0 is the basic shape, 1 the first inversion...
 *   chordKey(chord) -> '0:maj7/4'
 *   move(a, b) -> half steps the right hand moves in all between two shapes
 *   fingersFor(notes) -> right-hand fingers (1 the thumb) for 3 or 4 notes low to high
 *   noteName(note, chord, key, solfege) -> 'Bb', 'Sib': a chord's note spelled
 *     for the chord, and for the song's key; plain white keys keep their own
 *     name (never E# or Cb)
 *   LOW..HIGH   the right hand's keys: F3..B4, middle C in the middle. Only a
 *     shape whose lowest note is fixed may go higher: one the person picked (up
 *     to E5), or a chord like C/E for the right hand only (up to Eb5). The left hand: F2..E3,
 *     right under it (Drephie, 2026-12-29: two octaves lower was too low).
 */
import { CHORD_TYPES, chordName } from '../shared/chords.js';
import { closeVoicings, voicingDistance, spellOnLetter, pc, LETTERS } from '../shared/theory.js';

export const LOW = 53, HIGH = 71, LEFT_LOW = 41;
const NOTES = Object.fromEntries(CHORD_TYPES.map((t) => [t.id, [...new Set(t.iv.map(pc))]]));
const MIDDLE = (LOW + HIGH) / 2;
const intervals = (type) => NOTES[type] || NOTES.maj;
const silent = (chord) => !chord || chord.root === null || chord.root === undefined;

export const chordKey = (chord) => `${chord.root}:${chord.type}${chord.bass === null || chord.bass === undefined || chord.bass === chord.root ? '' : `/${chord.bass}`}`;

export function simpleChord(chord) {
  if (silent(chord)) return chord;
  const iv = intervals(chord.type), has = (n) => iv.includes(n);
  const type = has(4) ? (has(8) && !has(7) ? 'aug' : 'maj') : has(3) ? (has(6) && !has(7) ? 'dim' : 'min') : has(5) ? 'sus4' : 'sus2';
  return { ...chord, type, bass: null };
}

export function handNotes(chord, hands = 'both') {
  const bass = chord.bass ?? chord.root, all = intervals(chord.type).map((i) => pc(chord.root + i));
  const without = (note) => all.filter((n) => n !== note);
  // The note a full hand misses least: the 5th, or the 9th or 13th of a chord with no 5th.
  const spare = () => [7, 2, 9].map((i) => pc(chord.root + i)).find((n) => all.includes(n) && n !== bass);
  const inChord = all.includes(bass);
  if (hands === 'both') return { left: bass, right: up(all.length > 4 ? without(inChord ? bass : spare()) : all, chord.root), bottom: null, skipped: false };
  return { left: null, right: up(all.length > 4 ? without(spare()) : all, chord.root), bottom: inChord && bass !== chord.root ? bass : null, skipped: !inChord };
}
const up = (notes, root) => [...notes].sort((a, b) => pc(a - root) - pc(b - root));

export const shapesOf = (chord, hands = 'both') => (silent(chord) ? 0 : handNotes(chord, hands).right.length);
export const move = (a, b) => voicingDistance(a.right, b.right);

export function fingersFor(notes) {
  const gap = notes.slice(1).map((n, i) => n - notes[i]);
  if (notes.length === 4) return gap[2] <= 2 ? [1, 2, 4, 5] : [1, 2, 3, 5];
  if (gap[1] <= 2) return [1, 4, 5];
  return gap[0] <= 4 && gap[1] >= 5 ? [1, 2, 5] : [1, 3, 5];
}

// Every way the right hand can play the chord on the keys shown.
function waysTo(chord, hands, pick) {
  const { left, right, bottom, skipped } = handNotes(chord, hands);
  const want = Number.isInteger(pick) && pick >= 0 && pick < right.length ? pick : bottom === null ? null : right.indexOf(bottom);
  let ways = closeVoicings(right, LOW, HIGH).map((notes) => ({ notes, inversion: right.indexOf(pc(notes[0])) }));
  if (want !== null) ways = ways.filter((w) => w.inversion === want);
  // A picked shape may not fit between F3 and B4: then as near to it as it gets.
  const top = (w) => w.notes[w.notes.length - 1];
  const fit = ways.filter((w) => top(w) <= HIGH);
  if (!fit.length) ways = ways.filter((w) => top(w) === Math.min(...ways.map(top))); else ways = fit;
  return ways.map((w) => ({
    key: chordKey(chord), inversion: w.inversion, right: w.notes, left: left === null ? null : LEFT_LOW + pc(left - LEFT_LOW),
    fingers: fingersFor(w.notes), leftFinger: 5, skipped,
  }));
}
const mean = (w) => w.right.reduce((s, n) => s + n, 0) / w.right.length;
const least = (list, cost) => {
  let best = null, low = null;
  for (const x of list) {
    const c = cost(x), i = low ? c.findIndex((v, k) => Math.abs(v - low[k]) > 1e-9) : 0;
    if (!low || (i >= 0 && c[i] < low[i])) { best = x; low = c; }
  }
  return best;
};
const first = (ways) => least(ways, (w) => [w.inversion, Math.abs(mean(w) - MIDDLE), w.right[0]]);
const nearest = (ways, last) => least(ways, (w) => [move(w, last), Math.abs(mean(w) - mean(last)), w.inversion, w.right[0]]);

export function planShapes(chords, { hands = 'both', simple = false, picks = {} } = {}) {
  const song = chords.map((c) => (silent(c) ? null : simple ? simpleChord(c) : c));
  const pick = (c) => picks[chordKey(c)];
  if (simple) {
    const one = oneShapeEach(song.filter(Boolean), hands, pick);
    return song.map((c) => (c ? one.get(chordKey(c)) : null));
  }
  let last = null;
  return song.map((c) => {
    if (!c) return null;
    const ways = waysTo(c, hands, pick(c));
    // The same chord again (after a silence): the hand stays.
    last = last ? nearest(ways, last) : first(ways);
    return last;
  });
}

// One shape for each chord: start from each shape of the first chord in turn,
// then let every chord settle where its own changes cost least, until none moves.
function oneShapeEach(song, hands, pick) {
  const ways = new Map(), changes = new Map();
  song.forEach((c, i) => {
    const key = chordKey(c);
    if (!ways.has(key)) { ways.set(key, waysTo(c, hands, pick(c))); changes.set(key, new Map()); }
    const before = i ? chordKey(song[i - 1]) : key;
    if (before === key) return;
    for (const [a, b] of [[before, key], [key, before]]) changes.get(a).set(b, (changes.get(a).get(b) || 0) + 1);
  });
  if (!ways.size) return new Map();
  const cost = (key, w, now) => { let sum = 0; changes.get(key).forEach((times, other) => { if (now.has(other)) sum += times * move(w, now.get(other)); }); return sum; };
  let best = null, low = null;
  for (const start of ways.get(chordKey(song[0]))) {
    const now = new Map([[chordKey(song[0]), start]]);
    for (const [key, list] of ways) if (!now.has(key)) now.set(key, least(list, (w) => [cost(key, w, now), w.inversion, w.right[0]]));
    for (let round = 0, moved = true; moved && round < 30; round++) {
      moved = false;
      for (const [key, list] of ways) {
        const better = least(list, (w) => [cost(key, w, now), w.inversion, w.right[0]]);
        if (cost(key, better, now) < cost(key, now.get(key), now)) { now.set(key, better); moved = true; }
      }
    }
    let total = 0, basic = 0;
    now.forEach((w, key) => { total += cost(key, w, now); basic += w.inversion; });
    if (!low || total < low[0] || (total === low[0] && basic < low[1])) { best = now; low = [total, basic]; }
  }
  return best;
}

export function noteName(note, chord, key = null, solfege = false) {
  if (note === chord.root) return chordName({ root: chord.root, type: 'maj', bass: null }, key, solfege).root;
  // The raised 5th of an augmented chord keeps the 5th's letter (C aug: G#, not Ab).
  if (chord.type === 'aug' && pc(note - chord.root) === 8) {
    const letter = LETTERS.indexOf(chordName({ root: chord.root, type: 'maj', bass: null }, key, false).root[0]) + 4;
    const name = spellOnLetter(letter, note, false);
    if (name.length === 2 && [1, 3, 6, 8, 10].includes(note)) return spellOnLetter(letter, note, solfege);
    if (name.length === 1) return spellOnLetter(letter, note, solfege);
  }
  return chordName({ root: chord.root, type: 'maj', bass: note }, key, solfege).bass;
}
