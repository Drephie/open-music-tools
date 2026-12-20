/* falls-flat/game.js: Falls Flat's rules (spec: specs/falls-flat.md). Pure: no DOM, no Tone.
 *
 *   MODES    ['easy', 'medium', 'hard']
 *   CHORDS   { maj: [0,4,7], ... }  semitones above the root, low to high
 *   TYPES    the chord types of each mode
 *   OFF      { easy: 40, medium: 25, hard: 15 }  about how far off, in cents
 *   START    [year, month 0-based, day] of puzzle #1
 *   dayNumber(date), dateOf(n), TRIES, status(tries, answer)   shared/daily.js
 *   puzzle(mode, n) -> { root, type, notes: [midi], cents: [number], count, answer }
 *     cents[i]: how far note i is from equal temperament (0 = in tune, + = too
 *     high); count: how many notes are off (2 on some Hard days, else 1).
 *     Worked out from the day number, the same for everyone: changing anything
 *     here changes past and future puzzles (tests/falls-flat-cases.js pins some).
 *   answerOf(marks) -> '2+' or '1-,3+'   marks: { [note index]: 1 | -1 }
 *   marksOf(answer) -> marks; validAnswer(text, mode)   one that could be given
 *   rightMarks(tried, answer)   how many of the notes marked are right
 *   nearest(at, from)   where a dragged note settles: at from 1 (too high) to -1
 *     (too low), from: the place it left -> 1 | 0 | -1. A good third of the way is enough
 *   safeCents(semitones, dir, base)   the distance used for a note that many
 *     semitones above the root: the nearest to `base` cents that is at least
 *     PURE_GAP away from every pure tuning of that note, where it would sound
 *     better, not worse (see "What in tune means" in the spec)
 */
import { createDays, TRIES, tryStatus } from '../shared/daily.js';

export const MODES = ['easy', 'medium', 'hard'];
export const CHORDS = {
  maj: [0, 4, 7], min: [0, 3, 7],
  7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], 6: [0, 4, 7, 9],
  maj9: [0, 4, 7, 11, 14], m9: [0, 3, 7, 10, 14], 9: [0, 4, 7, 10, 14],
};
export const TYPES = { easy: ['maj', 'min'], medium: ['7', 'maj7', 'm7', '6'], hard: ['maj9', 'm9', '9'] };
export const OFF = { easy: 40, medium: 25, hard: 15 };
export const START = [2026, 11, 13];
export const { dayNumber, dateOf } = createDays(START);
export { TRIES, tryStatus as status };

// Where a note rings purest against the root, in cents from equal temperament:
// 6/5 and 7/6, 5/4, 3/2, 5/3, 7/4 16/9 and 9/5, 15/8, 9/4.
export const PURE = { 3: [16, -33], 4: [-14], 7: [2], 9: [-16], 10: [-31, -4, 18], 11: [-12], 14: [4] };
export const PURE_GAP = 10;
const FURTHEST = 45;   // under half a half step, or it would sound like the next note
export function safeCents(semitones, dir, base) {
  const ok = (c) => (PURE[semitones] || []).every((p) => Math.abs(dir * c - p) >= PURE_GAP);
  for (let d = 0; d <= FURTHEST; d++) {
    if (base + d <= FURTHEST && ok(base + d)) return dir * (base + d);
    if (d <= base * 0.2 && ok(base - d)) return dir * (base - d);
  }
  return 0;
}

// A small seeded random generator (mulberry32), so a day number always gives the same puzzle.
function seeded(seed) {
  let a = Math.imul(seed, 0x9E3779B1) >>> 0;
  const next = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next(); next();
  return next;
}

const twoOff = (n) => n % 7 === 3 || n % 7 === 6;
const made = { easy: [], medium: [], hard: [] };
export function puzzle(mode, n) {
  const list = made[mode];
  for (let k = list.length + 1; k <= n; k++) list.push(make(mode, k, list[k - 2]));   // in order: each day differs from the one before
  return list[n - 1];
}
function make(mode, n, before) {
  const random = seeded(n * 3 + MODES.indexOf(mode));
  const pick = (a) => a[Math.floor(random() * a.length)];
  const count = mode === 'hard' && twoOff(n) ? 2 : 1;
  for (;;) {
    const root = 48 + Math.floor(random() * 12), type = pick(TYPES[mode]), shape = CHORDS[type];
    const order = shape.map((_, i) => i), marks = {};
    for (let k = 0; k < count; k++) marks[order.splice(Math.floor(random() * order.length), 1)[0]] = random() < 0.5 ? -1 : 1;
    const answer = answerOf(marks);
    if (before && (before.root === root || before.answer === answer)) continue;
    // Two notes a 5th apart that move the same way stay in tune with each other: unfair.
    const [a, b] = Object.keys(marks).map(Number);
    if (count === 2 && marks[a] === marks[b] && shape[b] - shape[a] === 7) continue;
    return { root, type, count, answer, notes: shape.map((s) => root + s), cents: shape.map((s, i) => (marks[i] ? safeCents(s, marks[i], OFF[mode]) : 0)) };
  }
}

export const answerOf = (marks) => Object.keys(marks).map(Number).sort((a, b) => a - b).map((i) => i + (marks[i] > 0 ? '+' : '-')).join(',');
export const marksOf = (answer) => Object.fromEntries(answer.split(',').map((p) => [parseInt(p, 10), p.endsWith('+') ? 1 : -1]));
export const validAnswer = (text, mode) => typeof text === 'string' && /^\d[+-](,\d[+-])?$/.test(text) &&
  text.split(',').every((p) => parseInt(p, 10) < CHORDS[TYPES[mode][0]].length);
const ENOUGH = 0.35;
export const nearest = (at, from = 0) => (Math.abs(at - from) < ENOUGH ? from : from === 0 || at * from < -ENOUGH ? Math.sign(at) : 0);
export const rightMarks = (tried, answer) => tried.split(',').filter((p) => answer.split(',').includes(p)).length;
