/* shared/bars.js: a song's chords laid out in bars and beats, like a tab
 * (spec: specs/chord-finder.md). Pure: no DOM. Tested by tests/chord-finder.html (and jsc).
 *
 *   layOut({ chords, beats, seconds, per, speed, anchors }) -> chart
 *     chords: [{ start, end, ... }] (chords.js); beats: [s] or [] (no steady
 *     beat: every 0.5 s); per: beats in a bar, 3 or 4 (default: worked out);
 *     speed: 0.5, 1 or 2 times the beats as worked out; anchors: [s], times
 *     the person said a bar starts at.
 *     chart: { steady, bpm, per, beats: [s] (from the song's start to its end,
 *       one more than there are beats), bars: [{ first, count, segs }] }
 *     bar.first: its first beat's number; count: its beats (a pick-up bar, or
 *     one where the song skips, has fewer). segs, in order, fill the bar:
 *     { i: the chord, at, len: in beats from the bar's start (halves are
 *     possible), start: s, first: true where the chord begins }.
 *   bestBeats(model, other) -> beats   which of two beat finders to believe: the beat
 *     model (shared/chord-model.js), unless it heard nearly none, or exactly twice
 *     as many as the other (the BPM & Key Finder's): songs are counted at double
 *     speed by mistake, hardly ever at half. other: [] when it found no steady beat.
 *   maybeDouble(model, quick) -> true when bestBeats has to be asked: the model heard no beats,
 *     or a quick beat finder (analysis.js quickBeats) counts so much slower that the model's
 *     may be at double speed. On 48 songs it never was, and the quick finder had the slow one's tempo.
 *   steadyBeats(beats, seconds, changes) -> beats   the beats on one even grid, when
 *     the song keeps one (most recorded songs: they are played to a click). The
 *     beat finder drifts where the music is quiet; the grid doesn't. changes:
 *     [s], when the chords change as heard, not yet moved onto beats: when they
 *     nearly all fall halfway between two beats, the beats were heard half a
 *     beat late, and the grid is moved. A song whose tempo breathes gets a
 *     pulse that follows its beats without their stumbles; one with no pulse at
 *     all, its beats as they were heard.
 *   beatAt(chart, time) -> the beat's number at a time
 *   chordBeats(chart, i) -> how many beats chord i lasts
 *   chartText(chart, name) -> text to copy, four bars a line:
 *     '0:12 | C / / / | G / Am / |' (name(i) gives chord i's name)
 *
 * Bar lines are worked out from the chord changes: chords mostly change on
 * the first beat of a bar, sometimes on the third of four. The best path
 * through the beats may skip to a new bar, at a cost, so one missed beat
 * doesn't shift the rest of the song.
 */
const NO_BEAT = 0.5, SKIP = 8, HALF_BAR = 0.6, OFF_BAR = 0.5;
const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];

const slower = (model, other) => { const gap = (list) => middle(list.slice(1).map((t, i) => t - list[i])); return gap(other) / gap(model); };
export const maybeDouble = (model, quick) => model.length < 8 || quick.length < 8 || slower(model, quick) > 1.4;
export function bestBeats(model, other) {
  if (model.length < 8) return other;
  if (other.length < 8) return model;
  const times = slower(model, other);
  return times > 1.85 && times < 2.15 ? other : model;
}

const EVEN = 0.65, NEAR = 0.04; // this share of the beats this near (s) to one grid: the song keeps it
const PULL = 0.2, PULL_SPEED = 0.02, CATCH = 0.16; // how a free song's beats lead the pulse that follows them
// The period and start that the most beats agree on: each beat as an angle in the period.
function agree(times, period) {
  let c = 0, s = 0;
  for (const t of times) { const a = 2 * Math.PI * t / period; c += Math.cos(a); s += Math.sin(a); }
  return { sure: Math.hypot(c, s) / times.length, start: Math.atan2(s, c) / (2 * Math.PI) * period, period };
}
function bestGrid(beats) {
  const usual = middle(beats.slice(1).map((t, i) => t - beats[i])), step = usual * usual / (beats[beats.length - 1] - beats[0]) / 8;
  let best = { sure: 0, start: 0, period: usual };
  const search = (from, to, by) => { for (let p = from; p <= to; p += by) { const a = agree(beats, p); if (a.sure > best.sure) best = a; } };
  search(usual * 0.96, usual * 1.04, step);
  search(best.period - step, best.period + step, step / 20);
  return best;
}
// A pulse that starts where the beats are steadiest and follows them both ways:
// small moves lead it, stumbles don't.
function follow(beats, seconds) {
  const usual = middle(beats.slice(1).map((t, i) => t - beats[i]));
  let best = null;
  for (let i = 0; i + 24 <= beats.length; i += 4) { const g = bestGrid(beats.slice(i, i + 24)); if (!best || g.sure > best.sure) best = { ...g, mid: beats[i + 12] }; }
  const anchor = best.start + Math.round((best.mid - best.start) / best.period) * best.period;
  const walk = (way) => {
    const list = way > 0 ? beats : [...beats].reverse(), out = [];
    let t = anchor, period = best.period, k = 0;
    for (;;) {
      t += way * period;
      if (t < 0 || t >= seconds) return out;
      while (k + 1 < list.length && Math.abs(list[k + 1] - t) <= Math.abs(list[k] - t)) k++;
      const off = list[k] - t;
      if (Math.abs(off) < CATCH * period) { t += PULL * off; period = Math.max(usual * 0.92, Math.min(usual * 1.08, period + way * PULL_SPEED * off)); }
      out.push(t);
    }
  };
  return [...walk(-1).reverse(), anchor, ...walk(1)];
}
export function steadyBeats(beats, seconds, changes = []) {
  const n = (beats || []).length;
  if (n < 32) return beats || [];
  const { period, start } = bestGrid(beats);
  const off = (t) => { const x = (t - start) / period; return (x - Math.round(x)) * period; };
  const near = beats.map(off).filter((x) => Math.abs(x) < NEAR);
  let out = [];
  if (near.length >= n * EVEN) {
    const first = start + middle(near);
    for (let t = first - Math.floor(first / period) * period; t < seconds; t += period) out.push(t);
  } else {
    out = follow(beats, seconds);
    let k = 0, kept = 0;
    for (const t of beats) { while (k + 1 < out.length && Math.abs(out[k + 1] - t) <= Math.abs(out[k] - t)) k++; if (Math.abs(out[k] - t) < NEAR * 1.5) kept++; }
    if (kept < n * 0.6) out = [...beats]; // no pulse of its own: as heard
  }
  // Chords nearly all changing between two beats: the beats were heard half a beat off.
  if (changes.length >= 8) {
    const c = agree(changes.map((t) => place(out, t)), 1);
    if (c.sure > 0.4 && Math.abs(c.start) > 0.35) out = out.map((t, i) => (i + 1 < out.length ? (t + out[i + 1]) / 2 : t + (t - out[i - 1]) / 2)).filter((t) => t < seconds);
  }
  return out;
}

// Beats from the song's start to its end: gaps filled, the ends carried on.
function wholeGrid(beats, seconds) {
  const b = (beats || []).filter((t) => t >= 0 && t < seconds).sort((x, y) => x - y);
  if (b.length < 4) { const out = []; for (let t = 0; t < seconds - NO_BEAT / 2; t += NO_BEAT) out.push(t); return out.length ? out : [0]; }
  const period = middle(b.slice(1).map((t, i) => t - b[i]));
  const out = [b[0]];
  for (const t of b.slice(1)) {
    const last = out[out.length - 1], gap = t - last, n = Math.round(gap / period);
    if (gap < period * 0.5) continue;
    for (let k = 1; k < n; k++) out.push(last + gap * k / n);
    out.push(t);
  }
  while (out[0] - period > -period * 0.3) out.unshift(Math.max(0, out[0] - period));
  while (out[out.length - 1] + period < seconds - period * 0.4) out.push(out[out.length - 1] + period);
  return out;
}

// A time as a beat number with a fraction.
function place(grid, time) {
  let k = 0;
  while (k + 1 < grid.length && grid[k + 1] <= time) k++;
  const next = k + 1 < grid.length ? grid[k + 1] : grid[k] + (k ? grid[k] - grid[k - 1] : NO_BEAT);
  return time <= grid[0] ? 0 : Math.min(k + (time - grid[k]) / (next - grid[k]), grid.length);
}

// The beat each chord starts on. A change just before a beat belongs to it;
// two changes inside one beat get half a beat each.
function chordStarts(chords, grid) {
  const at = [];
  chords.forEach((c, i) => {
    const x = place(grid, c.start);
    let q = i ? Math.floor(x + 0.6) : 0;
    if (i && q <= at[i - 1]) q = at[i - 1] + 0.5;
    at.push(q);
  });
  // Pushed past the end: back from the end, half a beat each.
  for (let i = at.length - 1, top = grid.length - 0.5; i > 0 && at[i] > top; i--, top -= 0.5) at[i] = top;
  return at;
}

// Beats read twice too fast (136 a minute or more, and most chords would last
// two bars): every other one.
function steadySpeed(grid, chords) {
  const period = middle(grid.slice(1).map((t, i) => t - grid[i]));
  const lengths = chords.filter((c) => c.root !== null).map((c) => (c.end - c.start) / period);
  return period < 0.3 || (period < 0.44 && lengths.length > 3 && middle(lengths) > 6.5) ? 0.5 : 1;
}
function atSpeed(grid, speed, chords) {
  if (speed === 1) return grid;
  if (speed === 2) return grid.flatMap((t, i) => (i + 1 < grid.length ? [t, (t + grid[i + 1]) / 2] : [t, t + (t - grid[i - 1]) / 2]));
  // Every other beat: the ones more chords start on.
  const hits = [0, 0];
  for (const q of chordStarts(chords, grid).slice(1)) if (Number.isInteger(q)) hits[q % 2]++;
  const from = hits[1] > hits[0] ? 1 : 0;
  const half = grid.filter((_, i) => i % 2 === from);
  if (half.length < 2) return grid;
  const whole = from && grid[0] < half[0] - (half[1] - half[0]) * 0.3 ? [Math.max(0, half[0] - (half[1] - half[0])), ...half] : half;
  return atSpeed(whole, speed * 2, chords);
}

// The best place for the bar lines with per beats in a bar.
function barPath(weights, per, fixed) {
  const n = weights.length, from = [];
  const here = (k, p) => {
    if (fixed.has(k)) return p === 0 ? 100 : -100;
    return weights[k] * (p === 0 ? 1 : per === 4 && p === 2 ? HALF_BAR : -OFF_BAR);
  };
  let prev = Array.from({ length: per }, (_, p) => here(0, p) - (p ? 0.3 : 0)); // a pick-up is rarer
  for (let k = 1; k < n; k++) {
    let best = 0;
    for (let p = 1; p < per; p++) if (prev[p] > prev[best]) best = p;
    const cur = [], back = [];
    for (let p = 0; p < per; p++) {
      const before = (p + per - 1) % per;
      const skip = p === 0 && prev[best] - SKIP > prev[before];
      back.push(skip ? best : before);
      cur.push((skip ? prev[best] - SKIP : prev[before]) + here(k, p));
    }
    from.push(back); prev = cur;
  }
  let p = prev.indexOf(Math.max(...prev));
  const score = prev[p], path = [p];
  for (let k = n - 2; k >= 0; k--) { p = from[k][p]; path.push(p); }
  return { score, path: path.reverse() };
}

export function layOut({ chords, beats = [], seconds, per = null, speed = 1, anchors = [] }) {
  const steady = (beats || []).length >= 4;
  let grid = wholeGrid(beats, seconds);
  if (steady) grid = atSpeed(grid, steadySpeed(grid, chords) * speed, chords);
  const at = chordStarts(chords, grid), n = grid.length;
  const weights = new Array(n).fill(0);
  at.forEach((q, i) => {
    const len = (i + 1 < at.length ? at[i + 1] : n) - q;
    if (Number.isInteger(q) && q < n) weights[q] += (i ? 1 : 0.5) * (len >= 2 ? 1 : 0.4) * (chords[i].root === null ? 0.5 : 1);
  });
  const fixed = new Set(anchors.map((t) => Math.min(n - 1, Math.floor(place(grid, t) + 0.6))));
  const four = per === 3 ? null : barPath(weights, 4, fixed), three = per === 4 ? null : barPath(weights, 3, fixed);
  const total = weights.reduce((a, b) => a + b, 0);
  const chosen = per || (three.score > four.score + 0.12 * total && total >= 4 ? 3 : 4);
  const path = (chosen === 3 ? three : four).path;
  const ends = [...grid, Math.max(seconds, grid[n - 1] + 0.01)], bars = [];
  for (let k = 0; k < n; k++) {
    if (!bars.length || path[k] === 0) bars.push({ first: k, count: 0, segs: [] });
    bars[bars.length - 1].count++;
  }
  for (const bar of bars) {
    const end = bar.first + bar.count;
    at.forEach((q, i) => {
      const to = i + 1 < at.length ? at[i + 1] : n, a = Math.max(q, bar.first), b = Math.min(to, end);
      if (b > a) bar.segs.push({ i, at: a - bar.first, len: b - a, start: a === q ? chords[i].start : ends[Math.floor(a)], first: a === q });
    });
  }
  // A single beat before the first full bar, under the same chord, is only the
  // moment before the song starts.
  if (bars.length > 1 && bars[0].count === 1 && bars[0].segs.length === 1 && !bars[1].segs[0].first) {
    bars.shift();
    bars[0].segs[0].first = true;
    bars[0].segs[0].start = chords[bars[0].segs[0].i].start;
  }
  const period = middle(ends.slice(1, -1).map((t, i) => t - ends[i]).concat(n < 3 ? [NO_BEAT] : []));
  return { steady, bpm: Math.round(60 / period), per: chosen, beats: ends, bars };
}

export function beatAt(chart, time) {
  let k = 0;
  while (k + 2 < chart.beats.length && chart.beats[k + 1] <= time) k++;
  return k;
}

export const chordBeats = (chart, i) => chart.bars.reduce((sum, bar) => sum + bar.segs.reduce((s, g) => s + (g.i === i ? g.len : 0), 0), 0);

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export function chartText(chart, name) {
  const lines = [];
  for (let b = 0; b < chart.bars.length; b += 4) {
    const bars = chart.bars.slice(b, b + 4).map((bar) => bar.segs.map((g, k) => {
      const beats = Math.ceil(g.len);
      return [g.first || (k === 0 && bar === chart.bars[b]) ? name(g.i) : '/', ...new Array(beats - 1).fill('/')].join(' ');
    }).join(' '));
    lines.push(`${clock(chart.beats[chart.bars[b].first])} | ${bars.join(' | ')} |`);
  }
  return lines.join('\n');
}
