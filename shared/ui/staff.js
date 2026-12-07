/* shared/ui/staff.js: music drawn as SVG, for courses (Music Theory). No music
 * font: clefs, notes, rests and signs are paths, coloured with currentColor.
 * Pure (returns strings; touches no DOM), so the rules are tested with
 * JavaScriptCore (tests/music-theory.html).
 *
 *   STEP: a note's place on the staff counted in lines and spaces from the
 *   bottom line (0 = bottom line, 1 = the space above, 2 = the next line…,
 *   negative below). Letters are indexed 0..6 (C D E F G A B); octave as in
 *   C4 = middle C (MIDI 60).
 *     staffStep(letter, octave, clef)  clef 'treble' (bottom line E4),
 *       'bass' (bottom line G2)
 *     onLine(step)  true when the note sits on a line (ledger lines too)
 *     grandStaffOf(letter, octave)  'treble' from middle C up, else 'bass'
 *
 *   staffSvg({ clef, notes, time, bar, gap, label, cls }) -> '<svg …>'
 *     clef   'treble' | 'bass' | 'grand' (both, joined) | 'rhythm' (one line,
 *            no clef: note lengths only)
 *     notes  [{ letter, octave, acc: '' | '#' | 'b' | 'n', dur: 'w' | 'h' |
 *            'q' | 'e', dot, rest, staff: 'treble' | 'bass' (grand only),
 *            cls }] drawn left to right; dur defaults to 'q' (a filled head
 *            with a stem), 'w' is a whole note; on 'rhythm' letter and octave
 *            are ignored. cls (e.g. 'hl') goes on the note's <g> for CSS.
 *            name: a short text (a note's name) written under the staff,
 *            below the note; all names share one row (.st-name).
 *     time   [top, bottom] e.g. [3, 4], drawn after the clef, or null
 *     bar    true: a final bar line (default false)
 *     label  the aria-label (the SVG is role="img"); without one aria-hidden
 *   The SVG has class "staff-svg" (plus cls) and a viewBox only: size it with
 *   CSS (width; the height follows). Lines take .st-line, notes .st-note.
 */

const BASE = { treble: 4 * 7 + 2, bass: 2 * 7 + 4 };   // diatonic number of the bottom line: E4, G2
export const staffStep = (letter, octave, clef = 'treble') => octave * 7 + letter - BASE[clef === 'bass' ? 'bass' : 'treble'];
export const onLine = (step) => ((step % 2) + 2) % 2 === 0;
export const grandStaffOf = (letter, octave) => (octave * 7 + letter >= 28 ? 'treble' : 'bass');

const f = (n) => Math.round(n * 100) / 100;

// Clefs, in gap units, the staff's top line at y = 0.
const TREBLE = 'M1.55 3.15C1.55 2.55 .75 2.5 .7 3.1C.65 3.75 1.6 3.95 2.05 3.35C2.5 2.7 2.05 1.85 1.45 1.4C.6 .75 .5-.55 1.35-1.5C1.9-.8 1.65.1 1.1.6M1.3-1.35L1.6 4.65C1.65 5.3.9 5.45.8 4.95';
const BASS = 'M.6 1C.6.2 2.1 0 2.15 1.15C2.2 2.3 1.2 3.1.25 3.65';

function clefSvg(kind, x, top, g) {
  const tr = `transform="translate(${f(x)} ${f(top)}) scale(${g})"`;
  if (kind === 'treble') {
    return `<g class="st-clef" ${tr}><path d="${TREBLE}" fill="none" stroke="currentColor" stroke-width=".2" stroke-linecap="round" stroke-linejoin="round"/><circle cx=".95" cy="4.9" r=".28" fill="currentColor"/></g>`;
  }
  return `<g class="st-clef" ${tr}><path d="${BASS}" fill="none" stroke="currentColor" stroke-width=".26" stroke-linecap="round"/>`
    + '<circle cx=".62" cy="1.02" r=".34" fill="currentColor"/><circle cx="2.65" cy=".5" r=".17" fill="currentColor"/><circle cx="2.65" cy="1.5" r=".17" fill="currentColor"/></g>';
}

function accSvg(acc, x, y, g) {
  const L = (x1, y1, x2, y2, w) => `<line x1="${f(x + x1 * g)}" y1="${f(y + y1 * g)}" x2="${f(x + x2 * g)}" y2="${f(y + y2 * g)}" stroke="currentColor" stroke-width="${f(w * g)}"/>`;
  if (acc === '#') return L(-0.25, -1.25, -0.25, 1.35, 0.1) + L(0.25, -1.4, 0.25, 1.2, 0.1) + L(-0.6, -0.3, 0.6, -0.6, 0.28) + L(-0.6, 0.55, 0.6, 0.25, 0.28);
  if (acc === 'b') return L(-0.35, -2, -0.35, 0.55, 0.12) + `<path d="M${f(x - 0.35 * g)} ${f(y + 0.5 * g)}C${f(x + 0.75 * g)} ${f(y - 0.15 * g)} ${f(x + 0.45 * g)} ${f(y - 1.05 * g)} ${f(x - 0.35 * g)} ${f(y - 0.3 * g)}" fill="none" stroke="currentColor" stroke-width="${f(0.2 * g)}"/>`;
  if (acc === 'n') return L(-0.32, -1.4, -0.32, 0.55, 0.1) + L(0.32, -0.55, 0.32, 1.4, 0.1) + L(-0.32, -0.3, 0.32, -0.55, 0.26) + L(-0.32, 0.55, 0.32, 0.3, 0.26);
  return '';
}

function restSvg(dur, x, mid, g, rhythm) {
  const R = (y1, h) => `<rect x="${f(x - 0.7 * g)}" y="${f(y1)}" width="${f(1.4 * g)}" height="${f(h)}" fill="currentColor"/>`;
  // On the staff a whole rest hangs from the 4th line and a half rest sits on the middle line; on one line, under and over it.
  if (dur === 'w') return R(rhythm ? mid : mid - g, 0.55 * g) + (rhythm ? `<line x1="${f(x - g)}" x2="${f(x + g)}" y1="${f(mid)}" y2="${f(mid)}" stroke="currentColor" stroke-width="${f(0.1 * g)}"/>` : '');
  if (dur === 'h') return R(mid - 0.55 * g, 0.55 * g);
  const P = (pts) => pts.map(([px, py], i) => `${i ? 'L' : 'M'}${f(x + px * g)} ${f(mid + py * g)}`).join('');
  if (dur === 'e') return `<circle cx="${f(x - 0.3 * g)}" cy="${f(mid - 0.55 * g)}" r="${f(0.26 * g)}" fill="currentColor"/>`
    + `<path d="M${f(x - 0.35 * g)} ${f(mid - 0.4 * g)}Q${f(x + 0.1 * g)} ${f(mid - 0.2 * g)} ${f(x + 0.5 * g)} ${f(mid - 0.8 * g)}L${f(x)} ${f(mid + 1.1 * g)}" fill="none" stroke="currentColor" stroke-width="${f(0.16 * g)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  return `<path d="${P([[-0.2, -1.5], [0.35, -0.8], [-0.15, -0.15], [0.4, 0.55]])}C${f(x - 0.35 * g)} ${f(mid + 0.25 * g)} ${f(x - 0.45 * g)} ${f(mid + 0.95 * g)} ${f(x + 0.05 * g)} ${f(mid + 1.45 * g)}" fill="none" stroke="currentColor" stroke-width="${f(0.26 * g)}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

function noteSvg(n, x, bottom, g, clef) {
  const rhythm = clef === 'rhythm';
  const dur = ['w', 'h', 'q', 'e'].includes(n.dur) ? n.dur : 'q';
  const mid = bottom - 2 * g;
  const parts = [];
  if (n.rest) {
    parts.push(restSvg(dur, x, rhythm ? bottom : mid, g, rhythm));
    if (n.dot) parts.push(`<circle cx="${f(x + 1.1 * g)}" cy="${f((rhythm ? bottom : mid) - 0.5 * g)}" r="${f(0.18 * g)}" fill="currentColor"/>`);
    return `<g class="st-note rest${n.cls ? ' ' + n.cls : ''}">${parts.join('')}</g>`;
  }
  const step = rhythm ? 0 : staffStep(n.letter, n.octave, clef);
  const y = bottom - step * g / 2;
  // Ledger lines for notes over or under the staff.
  if (!rhythm) {
    for (let k = -2; k >= step; k -= 2) parts.push(`<line class="st-line" stroke="currentColor" stroke-width="${f(0.1 * g)}" x1="${f(x - 1.1 * g)}" x2="${f(x + 1.1 * g)}" y1="${f(bottom - k * g / 2)}" y2="${f(bottom - k * g / 2)}"/>`);
    for (let k = 10; k <= step; k += 2) parts.push(`<line class="st-line" stroke="currentColor" stroke-width="${f(0.1 * g)}" x1="${f(x - 1.1 * g)}" x2="${f(x + 1.1 * g)}" y1="${f(bottom - k * g / 2)}" y2="${f(bottom - k * g / 2)}"/>`);
  }
  if (n.acc) parts.push(accSvg(n.acc, x - 1.75 * g, y, g));
  const hollow = dur === 'w' || dur === 'h';
  if (dur === 'w') {
    parts.push(`<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(0.78 * g)}" ry="${f(0.5 * g)}" fill="none" stroke="currentColor" stroke-width="${f(0.24 * g)}"/>`);
  } else {
    parts.push(`<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(0.62 * g)}" ry="${f(0.44 * g)}" transform="rotate(-22 ${f(x)} ${f(y)})"`
      + (hollow ? ` fill="none" stroke="currentColor" stroke-width="${f(0.2 * g)}"/>` : ' fill="currentColor"/>'));
    const up = rhythm || step < 4;
    const sx = up ? x + 0.58 * g : x - 0.58 * g, tip = up ? y - 3.4 * g : y + 3.4 * g;
    parts.push(`<line x1="${f(sx)}" y1="${f(y + (up ? -0.1 : 0.1) * g)}" x2="${f(sx)}" y2="${f(tip)}" stroke="currentColor" stroke-width="${f(0.12 * g)}"/>`);
    if (dur === 'e') {
      const d = up ? 1 : -1;
      parts.push(`<path d="M${f(sx)} ${f(tip)}C${f(sx)} ${f(tip + d * 1.1 * g)} ${f(sx + 1.4 * g)} ${f(tip + d * 1.3 * g)} ${f(sx + 0.9 * g)} ${f(tip + d * 2.8 * g)}" fill="none" stroke="currentColor" stroke-width="${f(0.2 * g)}" stroke-linecap="round"/>`);
    }
  }
  if (n.dot) parts.push(`<circle cx="${f(x + 1.15 * g)}" cy="${f(y - (rhythm || onLine(step) ? 0.5 * g : 0))}" r="${f(0.18 * g)}" fill="currentColor"/>`);
  return `<g class="st-note${n.cls ? ' ' + n.cls : ''}">${parts.join('')}</g>`;
}

export function staffSvg({ clef = 'treble', notes = [], time = null, bar = false, gap = 10, label = '', cls = '' } = {}) {
  const g = gap, rhythm = clef === 'rhythm', grand = clef === 'grand';
  // The staves: one (treble, bass), two (grand: treble on top), or one line.
  const staves = grand ? [{ clef: 'treble', top: 0 }, { clef: 'bass', top: 7 * g }] : [{ clef, top: 0 }];
  let x = 0.6 * g;
  const out = [];
  const clefX = x;
  if (!rhythm) x += 3.2 * g;
  const timeX = x;
  if (time) x += 2.4 * g;
  const noteXs = notes.map((n) => {
    x += (n.acc ? 1.9 : 0) * g + 1.6 * g;
    const nx = x;
    x += 2.0 * g + (n.dot ? 0.5 * g : 0);
    return nx;
  });
  x += 0.6 * g;
  const width = Math.max(x, (rhythm ? 4.5 : 8) * g);
  let minY = -0.5 * g, maxY = 4.5 * g;
  for (const s of staves) {
    if (rhythm) {
      out.push(`<line class="st-line" stroke="currentColor" stroke-width="${f(0.1 * g)}" x1="0" x2="${f(width)}" y1="${f(2 * g)}" y2="${f(2 * g)}"/>`);
      minY = Math.min(minY, -2 * g);
      maxY = Math.max(maxY, 3.5 * g);
      continue;
    }
    for (let i = 0; i < 5; i++) out.push(`<line class="st-line" stroke="currentColor" stroke-width="${f(0.1 * g)}" x1="0" x2="${f(width)}" y1="${f(s.top + i * g)}" y2="${f(s.top + i * g)}"/>`);
    out.push(clefSvg(s.clef, clefX, s.top, g));
    minY = Math.min(minY, s.top - (s.clef === 'treble' ? 1.9 : 0.6) * g);
    maxY = Math.max(maxY, s.top + (s.clef === 'treble' ? 5.4 : 4.6) * g);
  }
  if (grand) {
    out.push(`<line class="st-line" stroke="currentColor" stroke-width="${f(0.1 * g)}" x1="0" x2="0" y1="0" y2="${f(11 * g)}"/>`);
    out.push(`<path class="st-brace" d="M${f(-0.4 * g)} 0C${f(-1.5 * g)} ${f(2 * g)} ${f(-0.2 * g)} ${f(4.5 * g)} ${f(-1.3 * g)} ${f(5.5 * g)}C${f(-0.2 * g)} ${f(6.5 * g)} ${f(-1.5 * g)} ${f(9 * g)} ${f(-0.4 * g)} ${f(11 * g)}" fill="none" stroke="currentColor" stroke-width="${f(0.22 * g)}"/>`);
  }
  if (time) {
    for (const s of staves) {
      const top = rhythm ? 0 : s.top;
      const tx = timeX + 1.1 * g;
      out.push(`<g class="st-time" font-size="${f(2.15 * g)}" font-weight="800" text-anchor="middle" fill="currentColor">`
        + `<text x="${f(tx)}" y="${f(top + 1.78 * g)}">${Number(time[0])}</text><text x="${f(tx)}" y="${f(top + 3.78 * g)}">${Number(time[1])}</text></g>`);
    }
  }
  notes.forEach((n, i) => {
    const st = grand ? (n.staff || grandStaffOf(n.letter, n.octave)) : clef;
    const s = grand ? staves[st === 'bass' ? 1 : 0] : staves[0];
    const bottom = rhythm ? 2 * g : s.top + 4 * g;
    out.push(noteSvg(n, noteXs[i], bottom, g, rhythm ? 'rhythm' : st));
    if (!rhythm && !n.rest) {
      const y = bottom - staffStep(n.letter, n.octave, st) * g / 2;
      minY = Math.min(minY, y - (n.dur === 'w' ? 1 : 4) * g);
      maxY = Math.max(maxY, y + (n.dur === 'w' ? 1 : 4) * g);
    }
  });
  // Note names: one row under the staff (or under the lowest note).
  const named = notes.map((n, i) => [n, i]).filter(([n]) => n.name && !rhythm);
  if (named.length) {
    let base = 0;
    named.forEach(([n]) => {
      const st = grand ? (n.staff || grandStaffOf(n.letter, n.octave)) : clef;
      const bottom = (grand ? staves[st === 'bass' ? 1 : 0] : staves[0]).top + 4 * g;
      const y = bottom - staffStep(n.letter, n.octave, st) * g / 2;
      base = Math.max(base, bottom + 2.4 * g, y + 2.3 * g);
    });
    out.push(`<g class="st-name" font-size="${f(1.45 * g)}" font-weight="700" text-anchor="middle" fill="currentColor">`
      + named.map(([n, i]) => `<text x="${f(noteXs[i])}" y="${f(base)}">${String(n.name).replace(/[<&]/g, (c) => (c === '<' ? '&lt;' : '&amp;'))}</text>`).join('') + '</g>');
    maxY = Math.max(maxY, base + 0.5 * g);
  }
  if (bar) {
    const y1 = rhythm ? g : 0, y2 = rhythm ? 3 * g : grand ? 11 * g : 4 * g;
    out.push(`<line class="st-line" stroke="currentColor" stroke-width="${f(0.1 * g)}" x1="${f(width - 0.9 * g)}" x2="${f(width - 0.9 * g)}" y1="${f(y1)}" y2="${f(y2)}"/>`
      + `<line x1="${f(width - 0.3 * g)}" x2="${f(width - 0.3 * g)}" y1="${f(y1)}" y2="${f(y2)}" stroke="currentColor" stroke-width="${f(0.45 * g)}"/>`);
  }
  const left = grand ? -1.8 * g : 0;
  const vb = `${f(left)} ${f(minY)} ${f(width - left)} ${f(maxY - minY)}`;
  const a11y = label ? `role="img" aria-label="${String(label).replace(/"/g, '&quot;')}"` : 'aria-hidden="true"';
  return `<svg class="staff-svg${cls ? ' ' + cls : ''}" viewBox="${vb}" ${a11y}>${out.join('')}</svg>`;
}
