/* chord-finder/words.js: the song's words and where its chords fall on them
 * (spec: specs/chord-finder.md). Pure: no DOM. Tested by tests/chord-finder.html (and jsc).
 *
 * Words are kept as lines: [{ words: [{ text, start, end }] }], times in seconds.
 *   linesText(lines) -> the plain text, a line each
 *   matchText(text, lines, { seconds, from }) -> lines   text as a person wrote or
 *     pasted it, with times: a word that was already there (or nearly: "singin",
 *     "singing") keeps its time; the others share out the time between their
 *     neighbours. Empty lines and [Chorus]-like headings are left out of the
 *     singing but kept: { heading: 'Chorus', words: [] }.
 *     With no words heard yet (lines: []), the lines are spread over the song
 *     from `from` (the first chord) to seconds.
 *   layWords({ lines, chords, seconds }) -> rows, the whole song in order:
 *     { heading } | { chords: [i, ...], start, end }  a stretch nobody sings
 *     | { start, end, words: [{ text, start, end, chords: [{ i, held }] }] }
 *     a word's chords are those that start while it is sung (or in the quiet
 *     after it: text '' holds chords with no word). held: the chord that was
 *     already sounding when the line begins.
 *   rowText(row, name) -> [chords line, words line] of the same letter spacing,
 *     each chord over its word, as chord sheets are typed (name(i): chord i's name)
 *   songText({ rows, name }) -> the whole chord sheet as text
 *   wordAt(rows, time) -> [row, word] being sung, or the row's last word before it; [-1, -1]
 */
const plain = (w) => w.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9À-￿]/g, '');
const HEADING = /^\s*[[(]([^\])]{1,40})[\])]\s*:?\s*$/;

export const linesText = (lines) => lines.map((l) => (l.heading ? `[${l.heading}]` : l.words.map((w) => w.text).join(' '))).join('\n');

// How alike two words are, 0..1: by the letters they share in order.
function alike(a, b) {
  if (a === b) return a ? 1 : 0;
  if (!a || !b) return 0;
  let row = new Array(b.length + 1).fill(0);
  for (const ch of a) { const next = [0]; for (let j = 1; j <= b.length; j++) next[j] = ch === b[j - 1] ? row[j - 1] + 1 : Math.max(row[j], next[j - 1]); row = next; }
  return 2 * row[b.length] / (a.length + b.length);
}

export function matchText(text, lines, { seconds, from = 0 }) {
  const out = text.split(/\r?\n/).map((l) => {
    const h = HEADING.exec(l);
    return h ? { heading: h[1].trim(), words: [] } : { words: l.trim().split(/\s+/).filter(Boolean).map((t) => ({ text: t })) };
  }).filter((l) => l.heading || l.words.length);
  const want = out.flatMap((l) => l.words), have = lines.flatMap((l) => l.words).filter((w) => plain(w.text));
  if (!want.length) return out;
  // The best way to lay the two lists side by side, in order.
  const n = want.length, m = have.length, W = want.map((w) => plain(w.text)), H = have.map((w) => plain(w.text));
  const best = new Float32Array((n + 1) * (m + 1)), at = (i, j) => i * (m + 1) + j;
  const same = new Map();
  const score = (i, j) => { const k = `${W[i]} ${H[j]}`; let s = same.get(k); if (s === undefined) { const a = alike(W[i], H[j]); s = a >= 0.6 ? a : -1; same.set(k, s); } return s; };
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) {
    const s = score(i, j);
    best[at(i, j)] = Math.max(best[at(i + 1, j)], best[at(i, j + 1)], s > 0 ? s + best[at(i + 1, j + 1)] : -1);
  }
  for (let i = 0, j = 0; i < n && j < m;) {
    const s = score(i, j);
    if (s > 0 && best[at(i, j)] <= s + best[at(i + 1, j + 1)] + 1e-5) { want[i].start = have[j].start; want[i].end = have[j].end; i++; j++; }
    else if (best[at(i + 1, j)] >= best[at(i, j + 1)]) i++; else j++;
  }
  // The words without a time, between those with one.
  const PER_WORD = 0.45;
  for (let i = 0; i < n;) {
    if (want[i].start !== undefined) { i++; continue; }
    let z = i; while (z < n && want[z].start === undefined) z++;
    const count = z - i, before = i ? want[i - 1].end : null, after = z < n ? want[z].start : null;
    let a, b;
    if (before === null && after === null) { a = from; b = seconds; }
    else if (before === null) { b = after; a = Math.max(0, Math.min(from, after), after - count * PER_WORD); }
    else if (after === null) { a = before; b = Math.min(seconds, before + count * PER_WORD * 1.5); }
    else { a = before; b = after; }
    // Nothing heard at all: each line gets the same time, its words together in its first two thirds.
    if (before === null && after === null) {
      const sung = out.filter((l) => l.words.length), step = (b - a) / sung.length;
      sung.forEach((l, k) => l.words.forEach((w, q) => { w.start = a + step * (k + q / l.words.length * 0.67); w.end = a + step * (k + (q + 1) / l.words.length * 0.67); }));
    } else {
      const step = Math.max(0, b - a) / count;
      for (let k = i; k < z; k++) { want[k].start = a + step * (k - i); want[k].end = a + step * (k - i + 1); }
    }
    i = z;
  }
  return out;
}

const EARLY = 0.18; // a chord this little before a word is played with that word
const QUIET = 4;    // a stretch without words this long gets a row of its own, if chords change in it

export function layWords({ lines, chords, seconds }) {
  const rows = [], sung = lines.filter((l) => l.words.length);
  let c = 0, done = 0;
  const quiet = (from, to) => {
    const list = [];
    while (c < chords.length && chords[c].start < to - 1e-6) list.push(c++);
    if (list.length) rows.push({ chords: list, start: from, end: to });
  };
  lines.forEach((line) => {
    if (line.heading) { rows.push({ heading: line.heading }); return; }
    const k = sung.indexOf(line), first = line.words[0].start, next = sung[k + 1] ? sung[k + 1].words[0].start : seconds;
    // Music before the line: its own row when it is long; else its chords open the line.
    if (first - done >= QUIET && chords.some((x, i) => i >= c && x.start < first - 1.2)) quiet(done, first - 0.6);
    const row = { start: first, end: next, words: [] };
    const opening = c - 1;
    const add = (text, w) => { const cell = { text, start: w.start, end: w.end, chords: [] }; row.words.push(cell); return cell; };
    line.words.forEach((w, q) => {
      const last = q === line.words.length - 1, end = last ? Math.min(next, w.end + 1.2) : line.words[q + 1].start;
      // Chords before the first word stand on their own.
      if (q === 0) while (c < chords.length && chords[c].start < w.start - EARLY) { const x = chords[c]; add('', { start: x.start, end: w.start }).chords.push({ i: c++ }); }
      const cell = add(w.text, w);
      // A chord that comes just before a word is that word's, not the one's before it.
      const until = last ? end : end - EARLY;
      let gap = null;
      while (c < chords.length && chords[c].start < until) {
        const x = chords[c];
        if (!cell.chords.length && x.start < w.end + 0.1) cell.chords.push({ i: c });
        else { gap = add('', { start: x.start, end }); gap.chords.push({ i: c }); }
        c++;
      }
    });
    const start = row.words[0];
    if (!start.chords.length && opening >= 0) start.chords.push({ i: opening, held: true });
    if (first < row.start) row.start = first;
    row.start = Math.min(row.start, start.start);
    rows.push(row);
    done = line.words[line.words.length - 1].end;
    // The music after the line, when the next one is far.
    if (next - done >= QUIET && chords.some((x, i) => i >= c && x.start < next - 1.2)) { row.end = done + 1.2; quiet(row.end, next - 0.6); done = next - 0.6; }
  });
  if (c < chords.length) quiet(done, seconds + 1);
  // A row lasts until the next one starts.
  const timed = rows.filter((r) => r.start !== undefined);
  timed.forEach((r, i) => { r.end = timed[i + 1] ? timed[i + 1].start : seconds; });
  return rows;
}

export function rowText(row, name) {
  if (row.heading) return ['', `[${row.heading}]`];
  if (!row.words) return [row.chords.map(name).join('  '), ''];
  let top = '', low = '';
  row.words.forEach((w, k) => {
    if (w.chords.length) {
      // Room for the chord before: the words move apart if they must.
      while (top && top.length >= low.length) low += ' ';
      top = top.padEnd(low.length) + w.chords.map((x) => name(x.i)).join(' ');
    }
    low += w.text;
    if (k < row.words.length - 1 && (w.text || row.words[k + 1].text)) low += ' ';
  });
  return [top, low.trimEnd()];
}
export function songText({ rows, name }) {
  const out = [];
  rows.forEach((row) => {
    const [top, low] = rowText(row, name);
    if (row.heading && out.length) out.push('');
    if (top) out.push(top);
    if (low) out.push(low);
    if (!row.words && !row.heading) out.push('');
  });
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function wordAt(rows, time) {
  let r = -1;
  rows.forEach((row, i) => { if (row.start !== undefined && row.start <= time) r = i; });
  if (r < 0 || !rows[r].words) return [r, -1];
  let w = -1;
  rows[r].words.forEach((x, i) => { if (x.text && x.start <= time) w = i; });
  return [r, w];
}
