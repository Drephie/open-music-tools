/* harmony-trainer/score.js: how a round of your part was sung (spec:
 * specs/harmony-trainer.md). Only the pitch is scored, never the timing
 * (Bluetooth headphones play late). Unlike Pitch Training, the octave counts:
 * a harmony sung an octave off is another harmony, so it gets its own tip.
 * Nothing is ever called wrong. Pure: no DOM, no Web Audio.
 * Tested by tests/harmony-trainer.html and tests/tools/run-harmony-trainer-test.js.
 *
 * Points are [[t, midi], …] in time order: t in seconds on the round's clock
 * (0 = when your first note is to be sung), midi with a fraction, NaN for no
 * note. They come from the voice's line (shared/pitch-line.js). Parts are
 * parts.js roundPlan parts: { midi, t0, t1, mel: [MIDI the app plays under it],
 * melMain: the melody note it starts with (or null) }.
 *
 *   TOLERANCE  { normal: 25, precise: 10 }  cents either side that count as in tune
 *   IN_SHARE = 0.6  a note is in tune when this share of it was
 *   CLOSE = 50      cents: a note whose middle is this near is close (an outline)
 *   LATE = 0.4, EARLY = 0.1  seconds a note may be sung late or early and still count
 *   SMOOTH = 0.1    seconds either side averaged, so a vibrato counts by its middle
 *   smooth(points)  the points averaged over SMOOTH within each stretch of singing
 *   judgePart(part, points, tol) -> { state, cents, share, shift }
 *     points smoothed. state: 'in' | 'close' | 'off' | 'none' (hardly heard);
 *     cents: the median of how far it was from the note (any size: +1200 is an
 *     octave high), NaN when not heard; shift: the timing that fitted best (s)
 *   mistakeOf(part, result, key) -> null | { kind, dir, by, want }
 *     what a note that wasn't in tune was, from its median pitch:
 *       'octave'  the right note an octave (or two) off: dir 'lower' | 'higher'
 *       'slid'    the melody's note (or another part's) instead of your own
 *       'far' / 'close'  a step of the scale further from the melody or closer
 *                 to it: by = the interval sung (4 = a 4th), want = the one to sing
 *       'low' / 'high'   a little off (dir), or further (far: true)
 *   fillOf(part, points, tol) -> [[ta, tb], …]  stretches sung in tune, to draw as sung
 *   judgeRound(parts, points, { tol, key }) -> { results, good, total, share, tip }
 *     results: one judgePart per part, each with its .mistake; good: how many 'in'
 *     tip: { kind, part, ... } one kind tip for the round:
 *       'all'      every note in tune
 *       'nothing'  nothing heard
 *       'quiet'    the notes heard were in tune, some weren't heard
 *       'slid', 'octave', 'far', 'close'  (part: the first such note; dir, by, want)
 *       'one'      one note a little off: part, dir 'low' | 'high', far
 *       'most'     more than half of all the notes were off, and lean one way:
 *                  dir, far (their middle one is more than CLOSE away)
 *       'few'      the same, but half of the notes or fewer: also parts (their indexes)
 *       'mixed'    some low, some high
 *     The most common named mistake wins (slid, then octave, far, close).
 */
import { stepOf } from './parts.js';

export const TOLERANCE = { normal: 25, precise: 10 };
export const IN_SHARE = 0.6, CLOSE = 50, LATE = 0.4, EARLY = 0.1, SMOOTH = 0.1;
const STEP = 0.02;
const LAND = 0.12;

const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN; };

export function smooth(points) {
  const out = new Array(points.length);
  let lo = 0, hi = 0, sum = 0, cnt = 0, runStart = 0;
  for (let i = 0; i < points.length; i++) {
    const [t, m] = points[i];
    if (Number.isNaN(m)) { out[i] = [t, NaN]; runStart = i + 1; continue; }
    if (lo < runStart) { lo = hi = runStart; sum = cnt = 0; }
    while (hi < points.length && !Number.isNaN(points[hi][1]) && points[hi][0] <= t + SMOOTH + 1e-9) { sum += points[hi][1]; cnt++; hi++; }
    while (points[lo][0] < t - SMOOTH - 1e-9) { sum -= points[lo][1]; cnt--; lo++; }
    out[i] = [t, sum / cnt];
  }
  return out;
}

export function judgePart(p, points, tol) {
  const land = Math.min(LAND, (p.t1 - p.t0) * 0.2);
  const expected = Math.max(1, (p.t1 - p.t0 - land) / STEP);
  let best = null;
  for (let s = -EARLY; s <= LATE + 1e-9; s += STEP) {
    const a = p.t0 + land + s, b = p.t1 + s;
    let good = 0, heard = 0;
    const cents = [];
    for (const [t, m] of points) {
      if (t < a - 1e-9) continue;
      if (t >= b - 1e-9) break;
      if (Number.isNaN(m)) continue;
      heard++;
      const c = (m - p.midi) * 100;
      if (Math.abs(c) <= tol) good++;
      cents.push(c);
    }
    const share = Math.min(1, good / expected);
    // The best fit wins; among equal ones, the timing nearest the beat (so a
    // note left out doesn't borrow the next one).
    if (!best || share > best.share + 1e-9 || (Math.abs(share - best.share) <= 1e-9 && Math.abs(s) < Math.abs(best.shift))) {
      best = { share, heard, shift: s, cents };
    }
  }
  const cents = median(best.cents);
  let state;
  if (best.share >= IN_SHARE) state = 'in';
  else if (best.heard < 0.2 * expected) state = 'none';
  else if (Math.abs(cents) <= CLOSE) state = 'close';
  else state = 'off';
  return { state, cents: best.heard ? cents : NaN, share: best.share, shift: Math.round(best.shift * 100) / 100 };
}

const ivNumber = (d) => { const n = Math.abs(d); return n > 7 ? n - 7 + 1 : n + 1; };

export function mistakeOf(p, r, key) {
  if (r.state === 'in' || r.state === 'none' || Number.isNaN(r.cents)) return null;
  const sung = p.midi + r.cents / 100;
  const k = Math.round(r.cents / 1200);
  if (k !== 0 && Math.abs(r.cents - 1200 * k) <= 60) return { kind: 'octave', dir: k < 0 ? 'lower' : 'higher' };
  const pc = (m) => ((Math.round(m) % 12) + 12) % 12;
  for (const m of p.mel || []) {
    if (pc(m) === pc(p.midi)) continue;
    const d = sung - m;
    if (Math.abs(d - 12 * Math.round(d / 12)) <= 0.5) return { kind: 'slid' };
  }
  if (p.melMain !== null && p.melMain !== undefined && Math.abs(r.cents) > CLOSE + 20) {
    const ss = stepOf(sung, key), st = stepOf(p.midi, key), sm = stepOf(p.melMain, key);
    if (ss !== null && st !== null && sm !== null && Math.abs(sung - Math.round(sung)) <= 0.4 && Math.abs(ss - st) === 1 && sm !== st) {
      return { kind: Math.abs(ss - sm) > Math.abs(st - sm) ? 'far' : 'close', by: ivNumber(ss - sm), want: ivNumber(st - sm) };
    }
  }
  return { kind: r.cents < 0 ? 'low' : 'high', far: Math.abs(r.cents) > CLOSE };
}

export function fillOf(p, points, tol) {
  const spans = [];
  let open = null;
  for (const [t, m] of points) {
    if (t < p.t0 - 1e-9) continue;
    if (t >= p.t1 + LATE) break;
    const ok = !Number.isNaN(m) && Math.abs(m - p.midi) * 100 <= tol;
    if (ok) { if (open) open[1] = Math.min(p.t1, t + STEP); else if (t < p.t1) open = [t, Math.min(p.t1, t + STEP)]; }
    else if (open) { spans.push(open); open = null; }
  }
  if (open) spans.push(open);
  return spans;
}

const NAMED = ['slid', 'octave', 'far', 'close'];
export function judgeRound(parts, points, { tol = TOLERANCE.normal, key = 0 } = {}) {
  const pts = smooth(points);
  const results = parts.map((p) => {
    const r = judgePart(p, pts, tol);
    r.mistake = mistakeOf(p, r, key);
    return r;
  });
  const good = results.filter((r) => r.state === 'in').length;
  return { results, good, total: parts.length, share: parts.length ? good / parts.length : 0, tip: tipFor(results) };
}

function tipFor(results) {
  if (results.every((r) => r.state === 'in')) return { kind: 'all' };
  if (results.every((r) => r.state === 'none')) return { kind: 'nothing' };
  const work = results.map((r, i) => ({ ...r, i })).filter((r) => r.mistake);
  if (!work.length) return { kind: 'quiet' };
  // The named mistake most notes share (ties: in NAMED order).
  let best = null, top = 0;
  for (const kind of NAMED) {
    const n = work.filter((r) => r.mistake.kind === kind).length;
    if (n > top) { top = n; best = kind; }
  }
  if (best) {
    const r = work.find((x) => x.mistake.kind === best);
    return { kind: best, part: r.i, ...r.mistake };
  }
  if (work.length === 1) {
    const r = work[0];
    return { kind: 'one', part: r.i, dir: r.cents < 0 ? 'low' : 'high', far: Math.abs(r.cents) > CLOSE };
  }
  const low = work.filter((r) => r.cents < 0).length, high = work.length - low;
  // far: their middle one is more than CLOSE away ("a little low" would teach the wrong correction).
  const most = (dir, notes) => {
    const c = notes.map((r) => Math.abs(r.cents)).sort((a, b) => a - b);
    const far = c[c.length >> 1] > CLOSE;
    // "Most notes" only when it is true: 2 low notes out of 9 are named instead.
    return notes.length > results.length / 2 ? { kind: 'most', dir, far } : { kind: 'few', dir, far, parts: notes.map((r) => r.i) };
  };
  if (low >= (2 / 3) * work.length) return most('low', work.filter((r) => r.cents < 0));
  if (high >= (2 / 3) * work.length) return most('high', work.filter((r) => r.cents >= 0));
  return { kind: 'mixed' };
}
