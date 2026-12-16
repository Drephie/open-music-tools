/* shared/lyrics-rules.js: the arithmetic around the speech model of
 * shared/lyrics.js. Pure: no DOM, no model. Tested by tests/lyrics.html (and jsc).
 *
 *   RATE  16000: the model's sample rate. x below is always mono at RATE.
 *   findSinging(x) -> { pieces: [[from, to]], on, voiced(from, to), sounds(time) }  seconds. The
 *     stretches where somebody sings, joined into pieces of at most 28 s (the
 *     model hears 30 s at a time) and cut where the voice is quietest.
 *     voiced(from, to): when the voice last sounds between two times. sounds(time): does it then?
 *     on: 1 for each 20 ms it sounds; singingFrom(on) -> { voiced, sounds } again from that
 *   toMel(x) -> Float32Array(80 * 3000)  30 s of sound as the model wants it
 *     (Whisper's log-mel picture; x shorter than 30 s is filled with silence)
 *   attackCurve(mel, frames) -> Float32Array(frames)  how much the voice changes at each 10 ms:
 *     a new syllable begins at a top. pickAttacks(curve) -> [[time, strength 0.15..2]] those tops
 *   loopLength(tokens) -> how many tokens go round and round at the end (0: none)
 *   wordStarts(rows, frames) -> { starts: [frame], map }  for each token (a row: how much the
 *     model looked at each 20 ms while writing it), when it starts: the best
 *     path through the rows, never going back (dynamic time warping).
 *     map: how much each token looked at each frame, all rows together
 *   afterGaps(list, { starts, map }, frames, sounds, late) -> [frame]  the path gives
 *     the wait before a word to the word itself (the first word of a line would
 *     start when the line before ends): such a word starts where the model
 *     looked for it, and not before the voice comes back. sounds(frame), late: frames.
 *   toTokens(word, ids) -> [token number]  a written word in the model's pieces, the longest
 *     that fit (ids: Map of piece -> number)
 *   await shareOut({ pieces, words, lines, look }) -> [{ from, to, looks }] | null  which of a
 *     text's words are sung in which piece. words: [{ start, known }], about when each is
 *     sung; lines: how many words each line has. look(k, from, to): the model reads words
 *     from..to along with piece k -> { said: [how likely the first 0, 1, 2... words are
 *     (logarithms)], stops: [and that the singing then ends], looks }. Pieces end where
 *     lines do, near where the known words say, at the likeliest place. null: no way found.
 *   joinTokens(list, starts) -> [{ text, start, end }]  tokens into words
 *   decodeTokens(list) -> text  (GPT-2's letters for bytes)
 *   toLines(words) -> [{ words }]  sung lines: at breaths, and where a new
 *     sentence starts; long ones at their longest pause
 */
export const RATE = 16000;
const HOP = 320, MAX = 28;

export function findSinging(x) {
  const n = Math.floor(x.length / HOP), level = new Float32Array(n), SEC = HOP / RATE;
  for (let i = 0; i < n; i++) { let s = 0; for (let k = i * HOP; k < (i + 1) * HOP; k++) s += x[k] * x[k]; level[i] = Math.sqrt(s / HOP); }
  const db = (v) => 20 * Math.log10(v + 1e-6);
  const top = n ? db(Float32Array.from(level).sort()[Math.min(n - 1, Math.floor(n * 0.95))]) : -120;
  const on = (i) => top > -45 && db(level[i]) > Math.max(top - 30, -55);
  let parts = [];
  for (let i = 0; i < n;) {
    if (!on(i)) { i++; continue; }
    let j = i; while (j < n && on(j)) j++;
    const last = parts[parts.length - 1];
    if (last && (i - last[1]) * SEC < 0.5) last[1] = j; else parts.push([i, j]);
    i = j;
  }
  parts = parts.filter(([a, b]) => (b - a) * SEC >= 0.25).flatMap(([a, b]) => {
    const out = [];
    while ((b - a) * SEC > MAX) { // no breath for 28 s: cut where it is quietest
      let best = 0, least = Infinity;
      for (let c = a + Math.round(MAX * 0.6 / SEC); c < a + MAX / SEC; c++) { let s = 0; for (let k = -4; k <= 4; k++) s += level[c + k] || 0; if (s < least) { least = s; best = c; } }
      out.push([a, best]); a = best;
    }
    out.push([a, b]);
    return out;
  });
  const joined = [];
  for (const [a, b] of parts) {
    const last = joined[joined.length - 1];
    if (last && (b - last[0]) * SEC <= MAX && (a - last[1]) * SEC < 2.5) last[1] = b; else joined.push([a, b]);
  }
  const heard = Uint8Array.from({ length: n }, (_, i) => (on(i) ? 1 : 0));
  return { pieces: joined.map(([a, b]) => [Math.max(0, a * SEC - 0.2), Math.min(x.length / RATE, b * SEC + 0.3)]), on: heard, ...singingFrom(heard) };
}
export function singingFrom(on) {
  const n = on.length, SEC = HOP / RATE;
  return {
    voiced(from, to) { let i = Math.min(n, Math.ceil(to / SEC)); const first = Math.floor(from / SEC); while (i > first + 1 && !on[i - 1]) i--; return Math.min(to, i * SEC); },
    sounds: (time) => !!on[Math.round(time / SEC)],
  };
}

// --- The log-mel picture: 25 ms windows every 10 ms, 80 bands (Slaney's) ---
const SIZE = 400, STEP = 160, HALF = SIZE / 2 + 1, MELS = 80, FRAMES = 3000;
let tables = null;
function makeTables() {
  const hann = new Float32Array(SIZE), cos = new Float32Array(SIZE), sin = new Float32Array(SIZE);
  for (let i = 0; i < SIZE; i++) { hann[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / SIZE); cos[i] = Math.cos(2 * Math.PI * i / SIZE); sin[i] = Math.sin(2 * Math.PI * i / SIZE); }
  const LOG = Math.log(6.4) / 27, toMel1 = (f) => (f < 1000 ? f * 3 / 200 : 15 + Math.log(f / 1000) / LOG), toHz = (m) => (m < 15 ? m * 200 / 3 : 1000 * Math.exp(LOG * (m - 15)));
  const edges = Array.from({ length: MELS + 2 }, (_, i) => toHz(toMel1(8000) * i / (MELS + 1)));
  const bands = Array.from({ length: MELS }, (_, m) => {
    const [lo, mid, hi] = edges.slice(m, m + 3), list = [];
    for (let k = 0; k < HALF; k++) { const f = k * RATE / SIZE, w = Math.max(0, Math.min((f - lo) / (mid - lo), (hi - f) / (hi - mid))) * 2 / (hi - lo); if (w > 0) list.push([k, w]); }
    return list;
  });
  return { hann, cos, sin, bands };
}
export function toMel(x) {
  tables = tables || makeTables();
  const { hann, cos, sin, bands } = tables, out = new Float32Array(MELS * FRAMES), power = new Float32Array(HALF);
  const at = (i) => { const k = i < 0 ? -i : i; return k < x.length ? x[k] : 0; };
  const even = new Float32Array(HALF), odd = new Float32Array(HALF);
  let top = -Infinity;
  for (let f = 0; f < FRAMES; f++) {
    const start = f * STEP - SIZE / 2;
    if (start >= x.length) { for (let m = 0; m < MELS; m++) out[m * FRAMES + f] = -10; continue; }
    // A real sound: its two halves folded together, half the work.
    for (let i = 0; i < HALF; i++) {
      const a = at(start + i) * hann[i], j = (SIZE - i) % SIZE, b = i === 0 || i === SIZE / 2 ? 0 : at(start + j) * hann[j];
      even[i] = a + b; odd[i] = a - b;
    }
    for (let k = 0; k < HALF; k++) {
      let re = 0, im = 0;
      for (let i = 0, p = 0; i < HALF; i++) { re += even[i] * cos[p]; im += odd[i] * sin[p]; p += k; if (p >= SIZE) p -= SIZE; }
      power[k] = re * re + im * im;
    }
    for (let m = 0; m < MELS; m++) { let s = 0; for (const [k, w] of bands[m]) s += power[k] * w; const v = Math.log10(Math.max(1e-10, s)); out[m * FRAMES + f] = v; if (v > top) top = v; }
  }
  for (let i = 0; i < out.length; i++) out[i] = (Math.max(out[i], top - 8) + 4) / 4;
  return out;
}

const SIDE = 3; // frames looked at before and after
export function attackCurve(mel, frames) {
  const out = new Float32Array(frames), n = Math.min(frames, FRAMES);
  for (let f = SIDE; f < n - SIDE; f++) {
    let sum = 0;
    for (let m = 0; m < MELS; m++) {
      let rise = 0;
      for (let j = 0; j < SIDE; j++) rise += mel[m * FRAMES + f + j] - mel[m * FRAMES + f - 1 - j];
      if (rise > 0) sum += rise;
    }
    out[f] = sum / SIDE / MELS;
  }
  return out;
}
export function pickAttacks(curve) {
  const tops = [];
  for (let f = 2; f < curve.length - 2; f++) if (curve[f] > 0 && curve[f] >= curve[f - 1] && curve[f] >= curve[f - 2] && curve[f] > curve[f + 1] && curve[f] > curve[f + 2]) tops.push([f / 100, curve[f]]);
  const strong = tops.map((x) => x[1]).sort((a, b) => a - b)[Math.floor(tops.length * 0.75)] || 1;
  return tops.map(([t, v]) => [t, Math.min(2, v / strong)]).filter((x) => x[1] > 0.15);
}

export function loopLength(tokens) {
  for (let n = 1; n <= 12; n++) {
    if (tokens.length < n * 6) break;
    let same = true;
    for (let i = tokens.length - n * 5; same && i < tokens.length; i++) same = tokens[i] === tokens[i - n];
    if (same) return n;
  }
  return 0;
}

// rows: one Float32Array a token for each part of the model that follows the sound.
export function wordStarts(rows, frames) {
  const n = rows.length, heads = rows[0].length, map = new Float32Array(n * frames);
  for (let h = 0; h < heads; h++) {
    const w = new Float32Array(n * frames);
    for (let j = 0; j < frames; j++) { let s = 0; for (let i = 0; i < n; i++) s += rows[i][h][j] ** 2; s = Math.sqrt(s) || 1; for (let i = 0; i < n; i++) w[i * frames + j] = rows[i][h][j] / s; }
    for (let j = 0; j < frames; j++) {
      let mean = 0, dev = 0;
      for (let i = 0; i < n; i++) mean += w[i * frames + j] / n;
      for (let i = 0; i < n; i++) dev += (w[i * frames + j] - mean) ** 2 / n;
      dev = Math.sqrt(dev) + 1e-9;
      for (let i = 0; i < n; i++) map[i * frames + j] += (w[i * frames + j] - mean) / dev / heads;
    }
  }
  const W = frames + 1, cost = new Float32Array((n + 1) * W).fill(Infinity), came = new Uint8Array((n + 1) * W);
  cost[0] = 0;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= frames; j++) {
    const both = cost[(i - 1) * W + j - 1], up = cost[(i - 1) * W + j], left = cost[i * W + j - 1];
    const k = both <= up && both <= left ? 0 : up <= left ? 1 : 2;
    cost[i * W + j] = [both, up, left][k] - map[(i - 1) * frames + j - 1];
    came[i * W + j] = k;
  }
  const starts = new Array(n).fill(0);
  for (let i = n, j = frames; i > 0 && j > 0;) {
    starts[i - 1] = j - 1;
    const k = came[i * W + j];
    if (k !== 2) i--;
    if (k !== 1) j--;
  }
  return { starts, map };
}

const WAIT = 45, PAUSE = 10, SHORT = 30; // 0.9 s: longer than nearly every sung word; 0.2 s; 0.6 s
export function afterGaps(list, { starts, map }, frames, sounds, late = 0) {
  const out = starts.slice(), n = starts.length, words = list.flatMap((t, i) => (i === 0 || t.startsWith('Ġ') ? [i] : []));
  words.forEach((i, k) => {
    const from = starts[i], to = starts[words[k + 1] ?? list.length] ?? frames - 1;
    if (to - from <= WAIT) return;
    // Back from the next word: the voice, until it was quiet for a moment.
    let first = from, last = -1, quiet = 0;
    for (let f = to; f > from; f--) {
      if (sounds(f)) { last = f; quiet = 0; } else if (last >= 0 && ++quiet >= PAUSE) { first = Math.max(from, last - late); break; }
    }
    const look = (f) => { let s = 0; for (let j = f - 4; j <= f + 4; j++) if (j >= 0 && j < frames) s += map[i * frames + j]; return s; };
    let top = first;
    for (let f = first; f <= to; f++) if (look(f) > look(top)) top = f;
    const most = look(top);
    while (top > first && look(top - 1) > 0.7 * most) top--;
    // The first word also looks at the very beginning, whenever it is sung.
    if (k === 0 && to - top > WAIT) top = Math.max(first, to - SHORT);
    for (let j = i; j < n && out[j] < top; j++) out[j] = top;
  });
  return out;
}

let bytes = null, letters = null;
function makeBytes() {
  bytes = new Map(); letters = [];
  let extra = 0;
  for (let b = 0; b < 256; b++) { const ch = String.fromCharCode((b >= 33 && b <= 126) || (b >= 161 && b <= 172) || b >= 174 ? b : 256 + extra++); bytes.set(ch, b); letters.push(ch); }
}
const LONGEST = 24;
export function toTokens(word, ids) {
  if (!bytes) makeBytes();
  // UTF-8 by hand: the terminal tests have no TextEncoder.
  let left = unescape(encodeURIComponent(` ${word}`)).split('').map((c) => letters[c.charCodeAt(0)]).join('');
  const out = [];
  while (left) {
    let n = Math.min(left.length, LONGEST);
    while (n > 1 && !ids.has(left.slice(0, n))) n--;
    if (ids.has(left.slice(0, n))) out.push(ids.get(left.slice(0, n)));
    left = left.slice(n);
  }
  return out;
}

const AROUND = 14, WAYS = 4, OFF_LINE = 2; // words looked at around a cut, ways kept, the cost of cutting inside a line
export async function shareOut({ pieces, words, lines, look }) {
  const n = words.length, ends = new Set([0]);
  lines.reduce((sum, k) => { ends.add(sum + k); return sum + k; }, 0);
  const cuts = pieces.map(([, b], k) => {
    if (k === pieces.length - 1) return [[n, 0]];
    const middle = (b + pieces[k + 1][0]) / 2, at = words.filter((w) => w.start < middle).length;
    // A word heard on one side stays there.
    let low = 0, high = n;
    words.forEach((w, i) => { if (!w.known) return; if (i <= at && w.start < middle - 0.2) low = i + 1; if (i >= at - 1 && i < high && w.start > middle + 0.2) high = i; });
    const list = [];
    for (let j = Math.max(low, at - AROUND); j <= Math.min(high, at + AROUND); j++) if (ends.has(j) || Math.abs(j - at) <= 2) list.push([j, ends.has(j) ? 0 : OFF_LINE]);
    return list.length ? list : [[at, 0]];
  });
  let ways = new Map([[0, { score: 0, path: [] }]]);
  for (let k = 0; k < pieces.length; k++) {
    const next = new Map(), top = cuts[k][cuts[k].length - 1][0];
    for (const [from, way] of [...ways].sort((p, q) => q[1].score - p[1].score).slice(0, WAYS)) {
      if (from > top) continue;
      const { said, stops, looks } = await look(k, from, top);
      for (const [to, cost] of cuts[k]) {
        if (to < from || said[to - from] === undefined) continue;
        const score = way.score - cost + said[to - from] + stops[to - from];
        if (!next.has(to) || score > next.get(to).score) next.set(to, { score, path: [...way.path, { from, to, looks }] });
      }
    }
    ways = next;
  }
  return ways.has(n) ? ways.get(n).path : null;
}

export function decodeTokens(list) {
  if (!bytes) makeBytes();
  const out = [];
  for (const token of list) for (const ch of token) if (bytes.has(ch)) out.push(bytes.get(ch));
  // UTF-8 by hand: the terminal tests have no TextDecoder.
  let text = '';
  for (let i = 0; i < out.length;) {
    const b = out[i], more = b < 0x80 ? 0 : b >= 0xf0 ? 3 : b >= 0xe0 ? 2 : b >= 0xc0 ? 1 : -1;
    if (more < 0 || i + more >= out.length) { i++; continue; }
    let code = more ? b & (0x3f >> more) : b;
    for (let k = 1; k <= more; k++) code = (code << 6) | (out[i + k] & 0x3f);
    text += String.fromCodePoint(Math.min(code, 0x10ffff));
    i += more + 1;
  }
  return text;
}
export function joinTokens(list, starts) {
  const words = [];
  let group = [];
  const close = (next) => {
    if (!group.length) return;
    const text = decodeTokens(group.map((i) => list[i])).trim();
    // A sign on its own belongs to the word before it.
    if (text && !/[\p{L}\p{N}]/u.test(text) && words.length) words[words.length - 1].text += text;
    else if (text) words.push({ text, start: starts[group[0]], end: next });
    group = [];
  };
  list.forEach((token, i) => { if (token.startsWith('Ġ')) close(starts[i]); group.push(i); });
  close(starts[list.length]);
  return words.filter((w) => /[\p{L}\p{N}]/u.test(w.text));
}

const LINE_PAUSE = 0.55, LINE_MAX = 11;
export function toLines(words) {
  const lines = [];
  let line = [];
  words.forEach((w, i) => {
    const before = words[i - 1];
    if (line.length) {
      const gap = w.start - before.end, sentence = /^\p{Lu}/u.test(w.text) && !/^I\b/.test(w.text);
      if (w.breath || gap >= LINE_PAUSE || (line.length >= 3 && (/[.!?…]$/.test(before.text) || (sentence && (/,$/.test(before.text) || gap > 0.2))))) { lines.push(line); line = []; }
    }
    line.push(w);
  });
  if (line.length) lines.push(line);
  const cut = (l) => {
    if (l.length <= LINE_MAX) return [l];
    let best = -1, at = l.length >> 1;
    for (let i = 3; i <= l.length - 3; i++) {
      const score = Math.max(0, l[i].start - l[i - 1].end) + (/[,;:]$/.test(l[i - 1].text) ? 0.4 : 0) + 0.3 * (1 - Math.abs(i / l.length - 0.5) * 2);
      if (score > best) { best = score; at = i; }
    }
    return [...cut(l.slice(0, at)), ...cut(l.slice(at))];
  };
  return lines.flatMap(cut).map((l) => ({ words: l.map(({ text, start, end }, i) => ({ text: i === l.length - 1 ? text.replace(/[.,;]+$/, '') : text, start, end })) }));
}
