/* chord-finder/pdf.js: the song's chords as a PDF to print or keep, made on the
 * device (spec: specs/chord-finder.md). Pure: no DOM. A4, the font every PDF
 * reader has (Helvetica), sharps and flats drawn. Tested by
 * tests/chord-finder.html (and jsc).
 *
 *   createPdf(title) -> doc      a small PDF writer. Points (1/72 inch) from the
 *     page's top left; WIDTH, HEIGHT the page's.
 *     doc.page()   a new page
 *     doc.text(x, y, text, { size, bold, gray, align: 'left'|'center'|'right' }) -> its width
 *         y: the letters' foot. ♯ and ♭ are drawn, with an unseen # or b that
 *         is copied, searched and read aloud.
 *     doc.width(text, { size, bold })
 *     doc.back(n)  write on page n again (0: the first)
 *     doc.line(x1, y1, x2, y2, { width, gray }); doc.dot(x, y, r)
 *     doc.bytes() -> Uint8Array
 *   barsPdf({ title, facts, chart, name, keys, rows }) -> Uint8Array
 *     a grid of bars, four a row, big chord names where they begin and a repeat
 *     sign where a bar only holds the chord before; the bar's number opens each
 *     row, and rows that come again right away are written once, between repeat
 *     signs with how many times. chart: bars.js; name(i):
 *     chord i's name; keys: Map of chord i -> the new key's text;
 *     rows: the words too, on the pages after the bars
 *   foldRows(rows) -> [{ from, rows, times }]   which rows to write, and how many
 *     times each group is played. rows: a text for each, equal when they are alike
 *   wordsPdf({ title, facts, rows, name }) -> Uint8Array
 *     the words, each chord over its syllable (words make room where two names
 *     would touch), as big as the lines allow, in two columns when they are short,
 *     with room between verses. rows: shared/song-words.js layWords
 *   facts: [left, right], a line under the title. Later pages have the title
 *     and the key at the top, and every page says which of how many it is.
 */
export const WIDTH = 595, HEIGHT = 842;
const M = 48; // margin
const REGULAR = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const BOLD = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
// Letters outside Latin-1 that the fonts still have (WinAnsi).
const ANSI = { '€': 0x80, '‚': 0x82, '„': 0x84, '…': 0x85, 'Š': 0x8a, 'Œ': 0x8c, 'Ž': 0x8e, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '™': 0x99, 'š': 0x9a, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f };
const EXTRA = { '…': 1000, '—': 1000, '–': 556, '’': 222, '‘': 222, '“': 333, '”': 333, '¡': 333, '·': 278 };
const n2 = (x) => String(+x.toFixed(2));

// What the fonts can write: other letters lose their marks, and what is left is a '?'.
function codes(text) {
  const out = [];
  for (const ch of text.normalize('NFC')) {
    const c = ch.codePointAt(0);
    if (ANSI[ch]) out.push([ANSI[ch], ch]);
    else if ((c >= 32 && c < 127) || (c >= 160 && c < 256)) out.push([c, ch]);
    else if (c === 9) out.push([32, ' ']);
    else {
      const base = ch.normalize('NFD').replace(/[̀-ͯ]/g, '');
      if (base && base !== ch) out.push(...codes(base)); else if (c > 127) out.push([63, '?']);
    }
  }
  return out;
}
function charWidth(ch, bold) {
  if (EXTRA[ch]) return EXTRA[ch];
  const c = ch.normalize('NFD').charCodeAt(0);
  return (bold ? BOLD : REGULAR)[c - 32] || 556;
}

export function createPdf(title) {
  const pages = [];
  let ops = null;
  const FONT = ({ bold }) => (bold ? 'F2' : 'F1');
  const pieces = (text) => text.split(/([♯♭])/).filter(Boolean);
  function width(text, { size = 12, bold = false } = {}) {
    let w = 0;
    for (const p of pieces(text)) w += p === '♯' || p === '♭' ? size * 0.4 : codes(p).reduce((s, [, ch]) => s + charWidth(ch, bold), 0) * size / 1000;
    return w;
  }
  // The same signs as shared/ui/accidentals.js, as lines.
  function sign(kind, x, y, size, gray) {
    const k = size * 0.047, X = (v) => n2(x + v * k), Y = (v) => n2(HEIGHT - (y - size * 0.87 + v * k));
    const thin = n2(1.5 * k), thick = n2(2.2 * k);
    ops.push(`q ${n2(gray)} G 0 J`);
    if (kind === '♯') ops.push(`${thin} w ${X(3)} ${Y(1.5)} m ${X(3)} ${Y(15)} l ${X(5.8)} ${Y(0.8)} m ${X(5.8)} ${Y(14.3)} l S ${thick} w ${X(0.6)} ${Y(6.4)} m ${X(8.2)} ${Y(4.6)} l ${X(0.6)} ${Y(11.2)} m ${X(8.2)} ${Y(9.4)} l S`);
    else ops.push(`${n2(1.9 * k)} w ${X(1.6)} ${Y(0.5)} m ${X(1.6)} ${Y(15)} l ${X(4.8)} ${Y(13.7)} ${X(7.6)} ${Y(11.4)} ${X(7.3)} ${Y(9.3)} c ${X(7)} ${Y(7.3)} ${X(4.3)} ${Y(7.3)} ${X(1.6)} ${Y(9.5)} c S`);
    ops.push('Q');
    // Unseen (3 Tr), and as wide as the sign.
    const letter = kind === '♯' ? '#' : 'b';
    ops.push(`BT 3 Tr ${n2(40000 / charWidth(letter, false))} Tz /F1 ${n2(size)} Tf ${n2(x)} ${n2(HEIGHT - y)} Td <${letter.charCodeAt(0).toString(16)}> Tj 0 Tr 100 Tz ET`);
  }
  const doc = {
    headed: [0], // the pages that begin with the big title
    page() { ops = []; pages.push(ops); },
    back(n) { ops = pages[n]; },
    width,
    text(x, y, text, o = {}) {
      const { size = 12, gray = 0, align = 'left' } = o, w = width(text, o);
      let at = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
      for (const p of pieces(text)) {
        if (p === '♯' || p === '♭') { sign(p, at, y, size, gray); at += size * 0.4; continue; }
        const hex = codes(p).map(([c]) => c.toString(16).padStart(2, '0')).join('');
        ops.push(`BT /${FONT(o)} ${n2(size)} Tf ${n2(gray)} g ${n2(at)} ${n2(HEIGHT - y)} Td <${hex}> Tj ET`);
        at += width(p, o);
      }
      return w;
    },
    line(x1, y1, x2, y2, { width: w = 1, gray = 0 } = {}) { ops.push(`${n2(w)} w ${n2(gray)} G ${n2(x1)} ${n2(HEIGHT - y1)} m ${n2(x2)} ${n2(HEIGHT - y2)} l S`); },
    dot(x, y, r) { // a round-ended line of no length
      ops.push(`q 1 J ${n2(2 * r)} w 0 G ${n2(x)} ${n2(HEIGHT - y)} m ${n2(x)} ${n2(HEIGHT - y)} l S Q`);
    },
    get pages() { return pages.length; },
    bytes() {
      const objects = [], fonts = ['Helvetica', 'Helvetica-Bold'];
      const utf16 = (t) => `<feff${[...Array(t.length).keys()].map((i) => t.charCodeAt(i).toString(16).padStart(4, '0')).join('')}>`;
      const first = 4 + fonts.length; // objects: 1 catalog, 2 pages, 3 info, the fonts, then two for each page
      objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
      objects[2] = `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${first + i * 2} 0 R`).join(' ')}] >>`;
      objects[3] = `<< /Title ${utf16(title)} /Producer (Open Music Tools) >>`;
      fonts.forEach((f, i) => { objects[4 + i] = `<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`; });
      pages.forEach((p, i) => {
        const body = p.join('\n');
        objects[first + i * 2] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${WIDTH} ${HEIGHT}] /Resources << /Font << ${fonts.map((_, k) => `/F${k + 1} ${4 + k} 0 R`).join(' ')} >> >> /Contents ${first + i * 2 + 1} 0 R >>`;
        objects[first + i * 2 + 1] = `<< /Length ${body.length} >>\nstream\n${body}\nendstream`;
      });
      let out = '%PDF-1.4\n';
      const at = [];
      for (let i = 1; i < objects.length; i++) { at[i] = out.length; out += `${i} 0 obj\n${objects[i]}\nendobj\n`; }
      const xref = out.length;
      out += `xref\n0 ${objects.length}\n0000000000 65535 f \n${at.slice(1).map((a) => `${String(a).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
      return Uint8Array.from(out, (ch) => ch.charCodeAt(0)); // everything above is plain ASCII
    },
  };
  doc.page();
  return doc;
}

function heading(doc, title, facts, words = false) {
  let size = 24, y = M + 16;
  while (size > 17 && doc.width(title, { size, bold: true }) > WIDTH - 2 * M) size--;
  const lines = wrap(doc, title, WIDTH - 2 * M, { size, bold: true });
  lines.forEach((line, i) => { if (i) y += size * 1.15; doc.text(M, y, line, { size, bold: true }); });
  wrap(doc, facts.filter(Boolean).join('  ·  '), WIDTH - 2 * M, { size: 11 }).forEach((line, i) => { y += i ? 14 : 19; doc.text(M, y, line, { size: 11, gray: 0.4 }); });
  if (words) doc.line(M, y + 11, WIDTH - M, y + 11, { width: 0.6, gray: 0.75 });
  return y + 13;
}
// Text as lines no wider than wide; a word too long for one is cut.
function wrap(doc, text, wide, o) {
  const out = [];
  let line = '';
  for (const word of text.split(' ')) {
    const longer = line ? `${line} ${word}` : word;
    if (doc.width(longer, o) <= wide) { line = longer; continue; }
    if (line) out.push(line);
    line = '';
    for (const ch of word) { if (line && doc.width(line + ch, o) > wide) { out.push(line); line = ''; } line += ch; }
  }
  return [...out, line];
}
// The foot of every page, and the title on the later ones, once all are there.
function finish(doc, title, [key]) {
  for (let n = 0; n < doc.pages; n++) {
    doc.back(n);
    doc.text(M, HEIGHT - 26, 'openmusictools.org', { size: 8, gray: 0.35 });
    doc.text(WIDTH - M, HEIGHT - 26, `${n + 1} / ${doc.pages}`, { size: 9, gray: 0.35, align: 'right' });
    if (!n || doc.headed.includes(n)) continue;
    const right = key ? doc.text(WIDTH - M, M - 12, wrap(doc, key, 200, { size: 9 })[0], { size: 9, gray: 0.35, align: 'right' }) : 0;
    doc.text(M, M - 12, wrap(doc, title, WIDTH - 2 * M - right - 20, { size: 9, bold: true })[0], { size: 9, bold: true, gray: 0.35 });
  }
  return doc.bytes();
}

// Rows that come again right after themselves, from one to eight at a time: each
// time, the group that saves the most.
export function foldRows(rows) {
  const out = [];
  for (let r = 0; r < rows.length;) {
    let best = { from: r, rows: 1, times: 1 };
    for (let n = 1; n <= 8; n++) {
      let times = 1;
      while (r + (times + 1) * n <= rows.length && rows.slice(r, r + n).every((x, k) => x === rows[r + times * n + k])) times++;
      if ((times - 1) * n > (best.times - 1) * best.rows) best = { from: r, rows: n, times };
    }
    out.push(best);
    r += best.rows * best.times;
  }
  return out;
}

export function barsPdf({ title, facts = [], chart, name, keys = new Map(), rows: words = null }) {
  const doc = createPdf(title), per = chart.per, left = M + 24, wide = WIDTH - M - left;
  let y = heading(doc, title, facts);
  const ROW = 28;
  // A short bar before the first full one shares the first row, as on the screen.
  const rows = [], pickup = chart.bars.length > 1 && chart.bars[0].count < per ? 1 : 0;
  for (let b = 0; b < chart.bars.length;) { const n = 4 + (b === 0 ? pickup : 0); rows.push(chart.bars.slice(b, b + n)); b += n; }
  // Alike: the same chords on the same beats, also when the first goes on from the row before.
  const same = rows.map((bars, r) => (r && bars.some((bar) => bar.segs.some((g) => keys.has(g.i) && g.first)) ? `key ${r}` : bars.map((bar, k) => `${bar.count}:${bar.segs.map((g, q) => `${+g.at.toFixed(2)} ${name(g.i)} ${(k + q) && g.first ? 1 : 0}`)}`).join('|')));
  const shownRows = foldRows(same).flatMap((f) => Array.from({ length: f.rows }, (_, k) => ({ r: f.from + k, opens: f.times > 1 && k === 0, times: f.times > 1 && k === f.rows - 1 ? f.times : 0 })));
  // A little closer together when that saves a page.
  const pages = (gap) => 1 + Math.ceil(Math.max(0, shownRows.length - Math.floor((HEIGHT - M + 6 - y) / (gap + ROW))) / Math.floor((HEIGHT - 2 * M + 6) / (gap + ROW)));
  const GAP = pages(13) < pages(17) ? [16, 15, 14, 13].find((gap) => pages(gap) === pages(13)) : 17;
  // A repeat sign: a thick line at x, a thin one and two dots on the side that comes again.
  const repeat = (x, side) => {
    doc.line(x, y, x, y + ROW, { width: 3 }); doc.line(x + side * 4, y, x + side * 4, y + ROW, { width: 1 });
    doc.dot(x + side * 8, y + ROW / 2 - 4, 1.5); doc.dot(x + side * 8, y + ROW / 2 + 4, 1.5);
  };
  shownRows.forEach(({ r, opens, times }, nth) => {
    const bars = rows[r];
    if (y + GAP + ROW > HEIGHT - M + 6) { doc.page(); y = M; }
    y += GAP;
    const beats = Math.max(4 * per, bars.reduce((n, b) => n + b.count, 0)), beat = wide / beats;
    if (r === 0) { doc.text(M + 8, y + ROW / 2 - 1, String(per), { size: 15, bold: true, align: 'center' }); doc.text(M + 8, y + ROW / 2 + 13, '4', { size: 15, bold: true, align: 'center' }); }
    else doc.text(left - 7, y + ROW / 2 + 3, String(chart.bars.indexOf(bars[0]) + 1 - pickup), { size: 8.5, gray: 0.4, align: 'right' });
    let x = left;
    bars.forEach((bar, k) => {
      const inset = opens && k === 0 ? 8 : 0;
      if (inset) repeat(x, 1); else doc.line(x, y, x, y + ROW, { width: r === 0 && k === 0 ? 3 : 1.2 });
      const w = bar.count * beat, starts = bar.segs.filter((g) => g.first);
      const shown = starts.length || k > 0 ? bar.segs.filter((g) => g.first) : [bar.segs[0]];
      if (!shown.length) { // the chord goes on: a repeat sign
        const cx = x + w / 2, cy = y + ROW / 2;
        doc.line(cx - 7, cy + 8, cx + 7, cy - 8, { width: 2.4 });
        doc.dot(cx - 6, cy - 4.5, 1.8); doc.dot(cx + 6, cy + 4.5, 1.8);
      }
      // One size for all the names in a bar.
      const spot = (g, q) => ((shown[q + 1] ? shown[q + 1].at : bar.count) - g.at) * beat - 8 - (q ? 0 : inset) - (times && k === bars.length - 1 && q === shown.length - 1 ? 9 : 0);
      let size = 21;
      while (size > 7 && shown.some((g, q) => doc.width(name(g.i), { size, bold: true }) > spot(g, q))) size -= 0.5;
      shown.forEach((g) => {
        const text = name(g.i), at = x + g.at * beat + 6 + (g === shown[0] ? inset : 0);
        doc.text(at, y + ROW / 2 + size * 0.36, text, { size, bold: true, gray: g.first ? 0 : 0.45 });
        if (keys.has(g.i) && g.first) doc.text(at - 2, y - 5, keys.get(g.i), { size: 9, bold: true });
      });
      // Bars that start without a new chord but change later: say what goes on.
      if (starts.length && !bar.segs[0].first) doc.text(x + 6 + inset, y + ROW / 2 + 5, '/', { size: 15, gray: 0.45 });
      x += w;
    });
    const end = nth === shownRows.length - 1;
    if (times) { repeat(x, -1); doc.text(x, y - 4, `×${times}`, { size: 11, bold: true, align: 'right' }); }
    else doc.line(x, y, x, y + ROW, { width: end ? 3 : 1.2 });
    if (end && !times) doc.line(x - 4.5, y, x - 4.5, y + ROW, { width: 1 });
    y += ROW;
  });
  return words ? wordsPdf({ title, facts, rows: words, name, after: doc }) : finish(doc, title, facts);
}

// The words, each chord over the first letter of its syllable, to read from a
// music stand: never smaller than 13 points. Short lines go in two columns, as
// in a songbook.
export function wordsPdf({ title, facts = [], rows, name, after = null }) {
  const doc = after || createPdf(title), GAP = 22, apart = 5;
  let word, chord, space;
  const letters = (size) => { word = { size, gray: 0.12 }; chord = { size, bold: true }; space = doc.width(' ', word); };
  // A row as lines no wider than wide: [{ chords: [[x, text]], words: [[x, text]], width }].
  const lay = (row, wide) => {
    const lines = [];
    let line, x, right;
    const fresh = () => { line = { chords: [], words: [], width: 0 }; lines.push(line); x = 0; right = -apart; };
    const put = (i) => { line.chords.push([x, name(i)]); right = x + doc.width(name(i), chord); line.width = Math.max(line.width, right); };
    const write = (text) => { if (!text) return; line.words.push([x, text]); x += doc.width(text, word); line.width = Math.max(line.width, x); };
    fresh();
    if (!row.words) {
      for (const i of row.chords) { if (line.chords.length && right + 16 + doc.width(name(i), chord) > wide) fresh(); x = line.chords.length ? right + 16 : 0; put(i); }
      return lines;
    }
    for (const w of row.words) {
      for (let again = true; again;) {
        again = false;
        // Tried here; taken back and put on the next line if it doesn't fit.
        const kept = { chords: line.chords.length, words: line.words.length, width: line.width, x, right }, first = !line.words.length && !line.chords.length;
        let done = 0;
        for (const c of w.chords) {
          write(w.text.slice(done, c.at)); done = c.at;
          const need = right + apart - x;
          if (need > 0 && line.chords.length) {
            // Room for the chord before: a hyphen inside a word, a wider space before one.
            const dash = doc.width('-', word), room = c.at ? Math.max(need, dash + 3) : need;
            if (c.at) line.words.push([x + (room - dash) / 2, '-']);
            x += room;
          }
          put(c.i);
        }
        write(w.text.slice(done));
        if (!w.text) x = right + 2; // nobody sings on this chord: the next word comes after it
        if (line.width > wide && !first) {
          line.chords.length = kept.chords; line.words.length = kept.words; line.width = kept.width;
          fresh(); again = true;
        }
      }
      x += space;
    }
    return lines;
  };
  const full = WIDTH - 2 * M, half = (full - GAP) / 2;
  // The biggest letters that let most lines stay whole.
  const fits = (size, wide) => {
    letters(size);
    const list = rows.filter((r) => !r.heading), whole = list.filter((r) => Math.max(...lay(r, 9999).map((l) => l.width)) <= wide).length;
    return whole >= list.length * 0.85;
  };
  let sizes = rows.length > 20 ? [15, 14, 13].filter((size) => fits(size, half)) : [];
  const two = sizes.length > 0;
  if (!two) sizes = [16, 15, 14, 13].filter((size) => size === 13 || fits(size, full));
  const wide = two ? half : full;
  // Of those, the one with the fewest pages to turn.
  const tried = sizes.map((size) => { letters(size); const test = createPdf(''); write(test); return test.pages; });
  letters(sizes[tried.indexOf(Math.min(...tried))]);
  if (after) { doc.page(); doc.headed.push(doc.pages - 1); }
  write(doc);
  return finish(doc, title, facts);

  function write(doc) {
    let top = heading(doc, title, facts, true) + 4, y = top, column = 0;
    const room = (h) => {
      if (y + h <= HEIGHT - M) return;
      if (two && !column) column = 1; else { doc.page(); column = 0; top = M; }
      y = top;
    };
    // Between two verses: a pause clearly longer than the usual one between lines.
    const pauses = rows.map((r, i) => { const next = rows[i + 1]; return r.words && next && next.words ? next.start - r.until : NaN; });
    const usual = pauses.filter((p) => p >= 0).sort((p, q) => p - q), long = Math.max(1.5, (usual[usual.length >> 1] || 0) * 2.5);
    rows.forEach((row, r) => {
      const verse = r > 0 && !rows[r - 1].heading && (!!rows[r - 1].words !== !!row.words || pauses[r - 1] > long);
      if (verse && y > top) y += word.size * 0.8;
      const left = () => M + column * (half + GAP);
      if (row.heading) { room(58); y += y === top ? 14 : 26; doc.text(left(), y, row.heading, { size: word.size, bold: true, gray: 0.45 }); y += 1; return; }
      lay(row, wide).forEach((line, k) => {
        const step = word.size + 2, tall = (line.chords.length ? step + 3 : 4) + (line.words.length ? step : 2) + (k ? 0 : 3);
        room(tall);
        if (!k) y += 3;
        if (line.chords.length) { y += step; for (const [x, t] of line.chords) doc.text(left() + x, y, t, chord); }
        if (line.words.length) { y += step; for (const [x, t] of line.words) doc.text(left() + x, y, t, word); }
        y += 3;
      });
    });
  }
}
