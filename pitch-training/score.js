/* pitch-training/score.js: how a round was sung (spec: specs/pitch-training.md).
 * Only the pitch is scored, never the timing. Pure: no DOM, no Web Audio.
 * Tested by tests/pitch-training.html and tests/tools/run-pitch-training-test.js.
 *
 * Points are [[t, midi], …] in time order: t in seconds on the round's clock
 * (0 = when the first note is to be sung), midi with a fraction, NaN for no
 * note (a breath, silence). They come from the voice's line
 * (shared/pitch-line.js), so strays and octave slips are already taken out.
 * Parts are exercises.js buildRound parts: { m0, m1, t0, t1 }.
 *
 *   TOLERANCE  { normal: 25, precise: 10 }  cents either side that count as in tune
 *   IN_SHARE = 0.6  a note is in tune when this share of it was
 *   CLOSE = 50      cents: a note sung this near (its middle) is close
 *   LATE = 0.25, EARLY = 0.1  seconds a note may be sung late or early and still count
 *   SMOOTH = 0.1    seconds either side averaged, so a vibrato counts by its middle
 *
 *   targetAt(part, t)  the pitch to sing at t (a slide moves straight from m0 to m1)
 *   octaveShift(parts, points) -> k  the singer is k octaves off the notes (a tenor
 *     following a soprano's notes: -1); any octave counts. 0 when unsure.
 *   judgePart(part, points, tol) -> { state, cents, share, shift }
 *     points already moved to the notes' octave and smoothed (see prepare).
 *     The first moment of the note (0.12 s, or a fifth of a short one: the time
 *     to land on it) is left out; the note may be sung up to LATE late or EARLY
 *     early (the best fit counts); on a slide a moment's lead or lag is fine too.
 *     state 'in'     at least IN_SHARE of it within tol
 *           'close'  not in tune, but its middle within CLOSE
 *           'off'    sung, further away
 *           'none'   hardly heard (under a fifth of it)
 *     cents  the median of how far it was (− low, + high), NaN when not heard
 *     share  0..1, shift  the timing that fitted best (s, + late)
 *   prepare(parts, points) -> { octave, points }  folded into the notes' octave and smoothed
 *   fillOf(part, points, tol) -> [[ta, tb], …]  stretches sung in tune, to draw as
 *     they are sung (points from prepare; no timing allowance)
 *   judgeRound(parts, points, tol) -> { results, good, total, octave, tip }
 *     results: one judgePart per part; good: how many are 'in'
 *     tip: { kind, part, dir, far }  one kind tip for the round:
 *       'all'      every note in tune
 *       'nothing'  nothing heard
 *       'quiet'    the notes heard were in tune, some weren't heard
 *       'one'      one note to work on: part (its index), dir 'low' | 'high',
 *                  far (true when more than CLOSE away)
 *       'most'     more than half of all the notes were off, and lean one way:
 *                  dir, far (their middle one is more than CLOSE away)
 *       'few'      the same, but half of the notes or fewer: also parts (their indexes)
 *       'mixed'    some low, some high
 *   summary(rounds) -> { note, lean, harder }  what to work on, after the last round; each may be null; nothing: true when none was heard.
 *     rounds: [{ start (MIDI), parts, results }] as they were sung; rounds with nothing heard don't count.
 *     note    { part, where, dir, far, n, of }  the note that was off most often, one way: in n of `of` rounds.
 *             At least 4 rounds and two in five, and far more often than the other notes: more than luck gives. where: 'first' |
 *             'last' | 'top' (the highest, if only one is) | 'slideUp' | 'slideDown' | 'nth'. In a long exercise
 *             'nth' would be hard to count, so it isn't used past COUNTABLE notes.
 *     lean    'low' | 'high'  no such note, but two misses in three (3 at least) lean one way
 *     harder  { start, dir: 'up' | 'down' }  the rounds from this starting note on were clearly worse
 *             (HARDER fewer notes in tune, and more than luck gives), and the others went well
 */
export const TOLERANCE = { normal: 25, precise: 10 };
export const IN_SHARE = 0.6, CLOSE = 50, LATE = 0.25, EARLY = 0.1, SMOOTH = 0.1;
const STEP = 0.02;   // seconds between points (a frame every 20 ms)
const LAND = 0.12;
const GLIDE_SLACK = 0.25;

export function targetAt(p, t) {
  if (p.m0 === p.m1) return p.m0;
  const f = Math.min(1, Math.max(0, (t - p.t0) / (p.t1 - p.t0)));
  return p.m0 + (p.m1 - p.m0) * f;
}

const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN; };

export function octaveShift(parts, points) {
  const votes = new Map();
  let n = 0;
  for (const [t, m] of points) {
    if (Number.isNaN(m)) continue;
    const p = parts.find((q) => t >= q.t0 + 0.05 && t < q.t1 + 0.1);
    if (!p) continue;
    const d = m - targetAt(p, t), k = Math.round(d / 12);
    if (Math.abs(d - 12 * k) > 2) continue;
    votes.set(k, (votes.get(k) || 0) + 1);
    n++;
  }
  if (n < 10) return 0;
  let best = 0, most = 0;
  for (const [k, v] of votes) if (v > most) { most = v; best = k; }
  return most >= 0.6 * n ? best : 0;
}

// Folded into the notes' octave, then averaged over SMOOTH either side within
// each stretch of singing (not across breaths).
export function prepare(parts, points) {
  const octave = octaveShift(parts, points);
  const raw = points.map(([t, m]) => [t, m - 12 * octave]);
  const out = new Array(raw.length);
  let lo = 0, hi = 0, sum = 0, cnt = 0, runStart = 0;
  for (let i = 0; i < raw.length; i++) {
    const [t, m] = raw[i];
    if (Number.isNaN(m)) { out[i] = [t, NaN]; runStart = i + 1; continue; }
    // The stretch of singing around i: from runStart to the next break.
    if (lo < runStart) { lo = hi = runStart; sum = cnt = 0; }
    while (hi < raw.length && !Number.isNaN(raw[hi][1]) && raw[hi][0] <= t + SMOOTH + 1e-9) { sum += raw[hi][1]; cnt++; hi++; }
    while (raw[lo][0] < t - SMOOTH - 1e-9) { sum -= raw[lo][1]; cnt--; lo++; }
    out[i] = [t, sum / cnt];
  }
  return { octave, points: out };
}

function inTune(p, t, shift, m, tol) {
  const tau = t - shift;
  let lo, hi;
  if (p.m0 === p.m1) lo = hi = p.m0;
  else {
    const a = targetAt(p, Math.max(p.t0, tau - GLIDE_SLACK)), b = targetAt(p, Math.min(p.t1, tau + GLIDE_SLACK));
    lo = Math.min(a, b); hi = Math.max(a, b);
  }
  return m >= lo - tol / 100 && m <= hi + tol / 100;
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
      if (inTune(p, t, s, m, tol)) good++;
      cents.push((m - targetAt(p, t - s)) * 100);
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

export function fillOf(p, points, tol) {
  const spans = [];
  let open = null;
  for (const [t, m] of points) {
    if (t < p.t0 - 1e-9) continue;
    if (t >= p.t1) break;
    const ok = !Number.isNaN(m) && inTune(p, t, 0, m, tol);
    if (ok) { if (open) open[1] = t + STEP; else open = [t, t + STEP]; }
    else if (open) { spans.push(open); open = null; }
  }
  if (open) spans.push(open);
  return spans;
}

export function judgeRound(parts, points, tol) {
  const { octave, points: pts } = prepare(parts, points);
  const results = parts.map((p) => judgePart(p, pts, tol));
  const good = results.filter((r) => r.state === 'in').length;
  return { results, good, total: parts.length, octave, tip: tipFor(results) };
}

function tipFor(results) {
  if (results.every((r) => r.state === 'in')) return { kind: 'all' };
  if (results.every((r) => r.state === 'none')) return { kind: 'nothing' };
  const work = results.map((r, i) => ({ ...r, i })).filter((r) => r.state === 'close' || r.state === 'off');
  if (!work.length) return { kind: 'quiet' };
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

export const COUNTABLE = 10, HARDER = 0.3;
const missed = (r) => r.state === 'close' || r.state === 'off';
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

export function summary(rounds) {
  const sung = rounds.filter((r) => r.results.some((x) => x.state !== 'none'));
  const out = { note: null, lean: null, harder: null, nothing: rounds.length > 0 && !sung.length };
  if (sung.length < 2) return out;
  const parts = sung[0].parts, count = { low: parts.map(() => []), high: parts.map(() => []) };
  for (const r of sung) r.results.forEach((x, i) => { if (missed(x)) count[x.cents < 0 ? 'low' : 'high'][i].push(Math.abs(x.cents)); });
  // The note that was off most often, one way.
  const tops = parts.map((p) => Math.max(p.m0, p.m1)), top = Math.max(...tops), onlyTop = tops.filter((m) => m === top).length === 1;
  const where = (p, i) => (p.m0 !== p.m1 ? (p.m1 > p.m0 ? 'slideUp' : 'slideDown') : onlyTop && tops[i] === top ? 'top' : !i ? 'first' : i === parts.length - 1 ? 'last' : parts.length <= COUNTABLE ? 'nth' : null);
  for (const dir of ['low', 'high']) {
    const each = count[dir].map((c) => c.length), all = each.reduce((a, b) => a + b, 0);
    each.forEach((n, i) => {
      const usual = (all - n) / Math.max(1, each.length - 1);   // how often the other notes were off this way
      if (n < 4 || n < 0.4 * sung.length || n < usual + 3 * Math.sqrt(usual) || !where(parts[i], i)) return;
      const sum = mean(count[dir][i]), was = out.note;
      if (was && (was.n > n || (was.n === n && was.sum >= sum))) return;
      out.note = { part: i, where: where(parts[i], i), dir, far: median(count[dir][i]) > CLOSE, n, of: sung.length, sum };
    });
  }
  if (out.note) delete out.note.sum;
  else {
    const low = count.low.flat().length, high = count.high.flat().length;
    if (low + high >= 3 && Math.max(low, high) >= (2 / 3) * (low + high)) out.lean = low > high ? 'low' : 'high';
  }
  // Where it got harder: the split of the starting notes that parts good rounds from bad ones best.
  const starts = [...new Set(sung.map((r) => r.start))].sort((a, b) => a - b);
  const share = starts.map((s) => mean(sung.filter((r) => r.start === s).map((r) => r.results.filter((x) => x.state === 'in').length / r.results.length)));
  const notes = starts.map((s) => sung.filter((r) => r.start === s).length * parts.length), add = (a) => a.reduce((x, y) => x + y, 0), all = mean(share);
  let best = 0;
  for (let k = 1; k < starts.length; k++) {
    const under = mean(share.slice(0, k)), over = mean(share.slice(k)), gap = under - over, weight = gap * gap * k * (starts.length - k);
    const luck = Math.sqrt(all * (1 - all) * (1 / add(notes.slice(0, k)) + 1 / add(notes.slice(k))));
    if (Math.abs(gap) < Math.max(HARDER, 3 * luck) || Math.max(under, over) < 0.6 || weight <= best) continue;
    best = weight;
    out.harder = gap > 0 ? { start: starts[k], dir: 'up' } : { start: starts[k - 1], dir: 'down' };
  }
  return out;
}
