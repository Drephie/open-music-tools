/* learn-a-song/lesson.js: what there is to learn in a song: its chords, its
 * changes and its pieces (spec: specs/learn-a-song.md). Pure: no DOM, no sound.
 * Tested by tests/learn-a-song.html (and jsc). Chords are shared/chords.js's,
 * shapes ./shapes.js's, charts shared/bars.js's.
 *
 *   playedChords(chords, { simple, shift }) -> [chord]   the chords as they are
 *     played: in the key chosen, made simple if wanted, and equal neighbours joined
 *   chordCards(played, plan) -> [{ key, chord, seconds, shapes: [{ shape, times }] }]
 *     each different chord once, the longest heard first; its shapes, the most
 *     used first. plan: planShapes(played, ...)
 *   mainChords(cards, share = 0.8) -> { n, percent }   the fewest chords that make
 *     at least that share of the song
 *   changeCards(played, plan) -> [{ key, from, to, times }]   each pair of chords
 *     that follow each other (both ways count as one), the most common first;
 *     from, to: { chord, shape }, in the direction and the shapes used most. A
 *     silence between two chords doesn't make a change.
 *   stepsBetween(a, b) -> { stays: [midi], moves: [[from, to]] }   what the hands do
 *     from shape a to shape b; a finger that only lifts is [from, null], a new
 *     one [null, to]
 *   songPieces(chart, bars) -> [{ start, end, first, count }]   the song cut every
 *     so many bars, in seconds; first, count: in beats. A short bar at the start
 *     goes with the first piece.
 *   beatsLeft(chart, now, end) -> whole beats until the time end, 1 or more
 *   allKeys(shape) -> [midi]   both hands' keys, low to high
 */
import { chordKey, simpleChord } from './shapes.js';
import { moveChord } from '../shared/chords.js';
import { beatAt } from '../shared/bars.js';

const same = (a, b) => (a.root === null || b.root === null ? a.root === b.root : chordKey(a) === chordKey(b));
export const allKeys = (shape) => [...(shape.left === null ? [] : [shape.left]), ...shape.right];
const shapeId = (s) => allKeys(s).join(' ');
const by = (score) => (a, b) => score(b) - score(a);

export function playedChords(chords, { simple = false, shift = 0 } = {}) {
  const out = [];
  for (const c of chords) {
    const moved = moveChord(c, shift), now = simple && c.root !== null ? simpleChord(moved) : moved;
    const last = out[out.length - 1];
    if (last && same(last, now)) last.end = c.end; else out.push({ start: c.start, end: c.end, root: now.root, type: now.type, bass: now.bass ?? null });
  }
  return out;
}

export function chordCards(played, plan) {
  const cards = new Map();
  played.forEach((chord, i) => {
    const shape = plan[i];
    if (!shape) return;
    if (!cards.has(shape.key)) cards.set(shape.key, { key: shape.key, chord, seconds: 0, shapes: new Map() });
    const card = cards.get(shape.key), id = shapeId(shape);
    card.seconds += chord.end - chord.start;
    if (!card.shapes.has(id)) card.shapes.set(id, { shape, times: 0 });
    card.shapes.get(id).times++;
  });
  return [...cards.values()].map((c) => ({ ...c, shapes: [...c.shapes.values()].sort(by((s) => s.times)) })).sort(by((c) => c.seconds));
}

export function mainChords(cards, share = 0.8) {
  const all = cards.reduce((s, c) => s + c.seconds, 0);
  let sum = 0, n = 0;
  while (n < cards.length && sum < share * all - 1e-9) sum += cards[n++].seconds;
  return { n, percent: all ? Math.round((100 * sum) / all) : 0 };
}

export function changeCards(played, plan) {
  const pairs = new Map();
  for (let i = 1; i < played.length; i++) {
    const a = plan[i - 1], b = plan[i];
    if (!a || !b || a.key === b.key) continue;
    const key = [a.key, b.key].sort().join(' | ');
    if (!pairs.has(key)) pairs.set(key, { key, times: 0, ways: new Map() });
    const pair = pairs.get(key), id = `${shapeId(a)} > ${shapeId(b)}`;
    pair.times++;
    if (!pair.ways.has(id)) pair.ways.set(id, { n: 0, from: { chord: played[i - 1], shape: a }, to: { chord: played[i], shape: b } });
    pair.ways.get(id).n++;
  }
  return [...pairs.values()].map(({ key, times, ways }) => {
    const { from, to } = [...ways.values()].sort(by((w) => w.n))[0];
    return { key, times, from, to };
  }).sort(by((c) => c.times));
}

export function stepsBetween(a, b) {
  const stays = allKeys(a).filter((n) => allKeys(b).includes(n)), moves = [];
  const left = [a.left, b.left].filter((n) => n !== null && !stays.includes(n));
  if (left.length === 2) moves.push(left); else if (left.length) moves.push(left[0] === a.left ? [a.left, null] : [null, b.left]);
  // The fingers never cross: what is left of the two shapes goes together in order.
  // With one finger more on a side, the one left over is the one that makes the others move least.
  let from = a.right.filter((n) => !stays.includes(n)), to = b.right.filter((n) => !stays.includes(n));
  const turned = from.length > to.length;
  if (turned) [from, to] = [to, from];
  let best = null;
  const spare = to.length - from.length, tries = (start, gone) => {
    if (gone.length === spare) {
      const rest = to.filter((n) => !gone.includes(n)), cost = from.reduce((s, n, i) => s + Math.abs(n - rest[i]), 0);
      if (!best || cost < best.cost) best = { cost, rest, gone };
      return;
    }
    for (let i = start; i < to.length; i++) tries(i + 1, [...gone, to[i]]);
  };
  tries(0, []);
  const turn = (m) => (turned ? [m[1], m[0]] : m);
  from.forEach((n, i) => moves.push(turn([n, best.rest[i]])));
  best.gone.forEach((n) => moves.push(turn([null, n])));
  return { stays, moves };
}

export function songPieces(chart, bars) {
  const out = [], list = chart.bars;
  let k = 0;
  while (k < list.length) {
    const extra = k === 0 && list.length > 1 && list[0].count < chart.per ? 1 : 0, group = list.slice(k, k + bars + extra);
    const first = group[0].first, count = group.reduce((s, b) => s + b.count, 0);
    out.push({ first, count, start: chart.beats[first], end: chart.beats[first + count] });
    k += group.length;
  }
  return out;
}

export const beatsLeft = (chart, now, end) => {
  // A chord may begin a hair before its beat.
  const last = beatAt(chart, end + 0.05);
  return Math.max(1, (end + 0.05 >= chart.beats[last + 1] ? last + 1 : last) - beatAt(chart, now));
};
