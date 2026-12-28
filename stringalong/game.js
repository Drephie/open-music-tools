/* stringalong/game.js: Stringalong's rules (spec: specs/stringalong.md). Pure: no DOM, no Tone.
 *
 * One song a day in three parts. Each part is a phrase of the song on a small board
 * of pads; one line through every pad, from the start pad, sings the phrase.
 *
 *   START                [year, month 0-based, day] of song #1
 *   dayNumber(date), dateOf(n)     shared/daily.js
 *   PARTS                3
 *   songOf(n) -> { song, visit }   the day's song and how many times it has come before
 *   parsePart([tune, chords]) -> { notes: [{ midi, at, beats }], chords: [{ midis, at, beats }], beats }
 *   boardOf(n, part) -> board      worked out from the day, the same for everyone (kept once made):
 *     { cols, rows, cells: [[row, col]], midi: [per pad], near: [[pads beside it]],
 *       tune: [midi], start, path, music (parsePart) }
 *     Pads are numbered in reading order; `path` is one right line (any line that
 *     sings the same notes is right too). Changing anything here or in songs.js
 *     changes past and future boards: tests/stringalong-cases.js pins some.
 *   goodUntil(board, line) -> number     how many notes of the line are right from the start
 *   stuck(board, line)     true when the end of the line has no free pad beside it
 *   solves(board, line)    every pad, every note right
 *   nextPad(board, line) -> { keep, pad }   a hint: how much of the line can still be
 *                          finished, and the pad after it
 *   study(board) -> { ways, luck, traps }   how hard it is: right lines (up to 3), the chance
 *                          that taking any pad with the right note wins, and how many wrong
 *                          pads sing the right note and at least 2 more
 *   mergeDays(mine, stored) -> results   two tabs of the game, one saved list (day -> { parts, l })
 *   validPart(x) -> part or null         a saved part { t: takes, h: hints, e: heard, d: done, s: line, v: pads touched }
 */
import { createDays } from '../shared/daily.js';
import { SONGS } from './songs.js';

export const START = [2026, 11, 23];
export const { dayNumber, dateOf } = createDays(START);
export const PARTS = 3;

// The same numbers in every browser: only 32-bit whole numbers.
function dice(seed) {
  let a = seed | 0;
  return (n) => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };
}
function shuffled(list, roll) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = roll(i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

// --- THE DAY'S SONG: the Christmas songs from 18 to 26 December, the others in rounds, each round in another order ---
const XMAS = SONGS.filter((s) => s.xmas), YEAR = SONGS.filter((s) => !s.xmas);
const FIRST = ['twinkle', 'ode', 'cucaracha', 'king', 'greensleeves', 'birthday', 'entertainer'];   // how the first round begins
const rounds = [];
function round(r) {
  while (rounds.length <= r) {
    const k = rounds.length, roll = dice(7919 * (k + 1)), last = rounds[k - 1];
    let order = shuffled(YEAR, roll);
    if (!k) order = [...FIRST.map((id) => YEAR.find((s) => s.id === id)), ...order.filter((s) => !FIRST.includes(s.id))];
    // No song comes back within 10 days of itself.
    else while (order.slice(0, 10).some((s) => last.slice(-10).includes(s))) order = shuffled(YEAR, roll);
    rounds.push(order);
  }
  return rounds[r];
}
const xmasDay = (d) => (d.getMonth() === 11 && d.getDate() >= 18 && d.getDate() <= 26 ? d.getDate() - 18 : -1);
const plain = [0];   // plain[n]: days up to and including #n that are not Christmas days
export function songOf(n) {
  const date = dateOf(n), x = xmasDay(date);
  if (x >= 0) { const visit = date.getFullYear() - START[0]; return { song: shuffled(XMAS, dice(31 + visit))[x], visit }; }
  while (plain.length <= n) plain.push(plain[plain.length - 1] + (xmasDay(dateOf(plain.length)) < 0 ? 1 : 0));
  const k = plain[n] - 1, visit = Math.floor(k / YEAR.length);
  return { song: round(visit)[k % YEAR.length], visit };
}

// --- THE MUSIC ---
const LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const pitch = (s) => LETTER[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? -1 : 0);
function read(text) {
  let at = 0;
  return text.split(' ').map((word) => {
    const [, name, sign, n] = word.match(/^([^*/]+)(?:([*/])([\d.]+))?$/);
    const beats = !sign ? 1 : sign === '*' ? +n : 1 / n, x = { name, at, beats };
    at += beats;
    return x;
  });
}
export function parsePart([tune, chords]) {
  const notes = read(tune).map(({ name, at, beats }) => ({ midi: 12 * (+name.slice(-1) + 1) + pitch(name), at, beats }));
  return {
    notes,
    beats: notes[notes.length - 1].at + notes[notes.length - 1].beats,
    chords: read(chords).filter((c) => c.name !== '-').map(({ name, at, beats }) => {
      const root = pitch(name), minor = /m/.test(name);
      // A low root and three notes close together under the tune.
      const upper = [0, minor ? 3 : 4, /7/.test(name) ? 10 : 7].map((s) => { const m = 48 + ((root + s) % 12 + 12) % 12; return m < 52 ? m + 12 : m; });
      const bass = 36 + (root + 12) % 12;
      return { midis: [bass < 40 ? bass + 12 : bass, ...upper].filter((m, i, all) => all.indexOf(m) === i), at, beats };
    }),
  };
}

// --- THE BOARD ---
const beside = ([r, c], [y, x]) => Math.max(Math.abs(r - y), Math.abs(c - x)) === 1;
function walk(n, cols, rows, roll) {   // a random line of n cells in the box, or null
  for (let tries = 0; tries < 600; tries++) {
    const used = new Set(), line = [];
    let cell = roll(cols * rows);
    while (cell >= 0) {
      used.add(cell);
      line.push([Math.floor(cell / cols), cell % cols]);
      if (line.length === n) return line;
      const [r, c] = line[line.length - 1], free = [];
      for (let y = Math.max(0, r - 1); y <= Math.min(rows - 1, r + 1); y++) for (let x = Math.max(0, c - 1); x <= Math.min(cols - 1, c + 1); x++) if (!used.has(y * cols + x)) free.push(y * cols + x);
      cell = free.length ? free[roll(free.length)] : -1;
    }
  }
  return null;
}
function layOut(line, tune, music) {
  const r0 = Math.min(...line.map((p) => p[0])), c0 = Math.min(...line.map((p) => p[1]));
  const at = line.map(([r, c], i) => ({ r: r - r0, c: c - c0, i })).sort((a, b) => a.r - b.r || a.c - b.c);
  const cells = at.map((p) => [p.r, p.c]), path = line.map((_, i) => at.findIndex((p) => p.i === i));
  return {
    cols: Math.max(...cells.map((p) => p[1])) + 1, rows: Math.max(...cells.map((p) => p[0])) + 1, cells,
    midi: at.map((p) => tune[p.i]), near: cells.map((a) => cells.flatMap((b, j) => (beside(a, b) ? [j] : []))),
    tune, path, start: path[0], music,
  };
}
const nexts = (b, line) => b.near[line[line.length - 1]].filter((p) => !line.includes(p));
const singing = (b, line) => nexts(b, line).filter((p) => b.midi[p] === b.tune[line.length]);
function finish(b, line) {   // a right line that begins like this one, or null
  if (line.length === b.tune.length) return line;
  for (const p of singing(b, line)) { const f = finish(b, [...line, p]); if (f) return f; }
  return null;
}
function countWays(b, line, max) {
  if (line.length === b.tune.length) return 1;
  let n = 0;
  for (const p of singing(b, line)) { n += countWays(b, [...line, p], max - n); if (n >= max) break; }
  return n;
}
const farthest = (b, line) => singing(b, line).reduce((m, p) => Math.max(m, farthest(b, [...line, p])), line.length);
function luckOf(b, line) {
  if (line.length === b.tune.length) return 1;
  const go = singing(b, line);
  return go.length ? go.reduce((s, p) => s + luckOf(b, [...line, p]), 0) / go.length : 0;
}
export function study(b) {
  let traps = 0;
  for (let i = 1; i < b.path.length; i++) {
    const line = b.path.slice(0, i);
    for (const p of singing(b, line)) if (p !== b.path[i] && !finish(b, [...line, p]) && farthest(b, [...line, p]) >= i + 3) traps++;
  }
  return { ways: countWays(b, [b.start], 3), luck: luckOf(b, [b.start]), traps };
}
// What each part should be like: the first shows how the game works, the last has real traps.
export const WANTED = [{ from: 0.5, to: 1, traps: 0 }, { from: 0.12, to: 0.5, traps: 1 }, { from: 0.02, to: 0.3, traps: 2 }];
const made = new Map();
export function boardOf(n, part) {
  const { song, visit } = songOf(n), key = `${song.id} ${part} ${visit}`;
  if (!made.has(key)) made.set(key, makeBoard(song, part, visit));
  return made.get(key);
}
export function makeBoard(song, part, visit) {
  const music = parsePart(song.parts[part]), tune = music.notes.map((x) => x.midi), count = tune.length;
  const cols = count <= 9 ? 3 : 4, rows = count <= 12 ? 3 : 4, want = WANTED[part];
  let seed = 1 + part + 101 * visit;
  for (const ch of song.id) seed = Math.imul(seed, 31) + ch.charCodeAt(0) | 0;
  const roll = dice(seed);
  let best = null, bestFar = Infinity;
  for (let i = 0; i < 160; i++) {
    const line = walk(count, cols, rows, roll);
    if (!line) continue;
    const b = layOut(line, tune, music), s = study(b);
    // Far from what is wanted: more than one right line, too lucky or not lucky enough, too few traps.
    const far = (s.ways > 1 ? 2 * (s.ways - 1) : 0) + Math.max(0, want.from - s.luck, s.luck - want.to) * 4 + Math.max(0, want.traps - s.traps) * 0.5;
    if (far < bestFar) { best = b; bestFar = far; }
    if (!far) break;
  }
  return best;
}

// --- THE LINE ---
export function goodUntil(b, line) {
  let i = 0;
  while (i < line.length && b.midi[line[i]] === b.tune[i]) i++;
  return i;
}
export const stuck = (b, line) => line.length > 0 && !nexts(b, line).length;
export const solves = (b, line) => line.length === b.tune.length && goodUntil(b, line) === line.length;
export function nextPad(b, line) {
  let keep = goodUntil(b, line), whole = null;
  if (line[0] !== b.start) keep = 0;
  while (keep > 0 && !(whole = finish(b, line.slice(0, keep)))) keep--;
  if (!keep) return { keep: 0, pad: b.start };
  return { keep, pad: whole[keep] ?? null };
}
export const joins = (b, line, pad) => !line.includes(pad) && (line.length ? b.near[line[line.length - 1]].includes(pad) : pad === b.start);

// --- WHAT IS SAVED ---
const count = (x, max) => (Number.isInteger(x) && x > 0 ? Math.min(x, max) : 0);
export function validPart(x) {
  if (!x || typeof x !== 'object') return null;
  const pads = (list) => (Array.isArray(list) ? [...new Set(list.filter((p) => Number.isInteger(p) && p >= 0 && p < 16))] : []);
  return { t: count(x.t, 999), h: count(x.h, 999), e: x.e ? 1 : 0, d: x.d ? 1 : 0, s: pads(x.s), v: pads(x.v) };
}
const far = (p) => (p ? (p.d ? 1e6 : 0) + p.t * 100 + p.h * 100 + p.v.length : -1);
export function mergeDays(mine, stored) {
  const out = {};
  for (const n of new Set([...Object.keys(stored), ...Object.keys(mine)])) {
    const a = mine[n], b = stored[n];
    if (!a || !b) { out[n] = a || b; continue; }
    const parts = [];
    for (let i = 0; i < Math.max(a.parts.length, b.parts.length); i++) parts.push(far(a.parts[i]) >= far(b.parts[i]) ? a.parts[i] : b.parts[i]);
    out[n] = { parts, l: a.l || b.l ? 1 : 0 };
  }
  return out;
}
