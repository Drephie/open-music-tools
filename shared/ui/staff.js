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
 *     sigSteps(n, clef)  the steps where the signature's signs sit, in order
 *
 *   staffSvg({ clef, notes, sig, time, bar, gap, label, cls }) -> '<svg …>'
 *     clef   'treble' | 'bass' | 'grand' (both, joined) | 'rhythm' (one line,
 *            no clef: note lengths only)
 *     notes  [{ letter, octave, acc: '' | '#' | 'b' | 'n', dur: 'w' | 'h' |
 *            'q' | 'e', dot, rest, staff: 'treble' | 'bass' (grand only),
 *            cls }] drawn left to right; dur defaults to 'q' (a filled head
 *            with a stem), 'w' is a whole note; on 'rhythm' letter and octave
 *            are ignored. cls (e.g. 'hl') goes on the note's <g> for CSS.
 *            name: a short text (a note's name, its beats) written under the staff,
 *            below the note; all names share one row (.st-name).
 *            stack: true puts a note over the one before it (a chord); signs
 *            that would touch get their own column.
 *     sig    a key signature: 1..7 sharps, -1..-7 flats, 0 none (default)
 *     time   [top, bottom] e.g. [3, 4], drawn after the clef, or null
 *     bar    true: a final bar line (default false)
 *     label  the aria-label (the SVG is role="img"); without one aria-hidden
 *   staffText(staff, t, tf) -> the same drawing in words, for screen readers: the
 *     place and shape of everything, never a name (only names written under the
 *     notes). Strings sf… in music-theory/strings.js.
 *   The SVG has class "staff-svg" (plus cls) and a viewBox only: size it with
 *   CSS (width; the height follows). Lines take .st-line, notes .st-note.
 */

const BASE = { treble: 4 * 7 + 2, bass: 2 * 7 + 4 };   // diatonic number of the bottom line: E4, G2
export const staffStep = (letter, octave, clef = 'treble') => octave * 7 + letter - BASE[clef === 'bass' ? 'bass' : 'treble'];
export const onLine = (step) => ((step % 2) + 2) % 2 === 0;
export const grandStaffOf = (letter, octave) => (octave * 7 + letter >= 28 ? 'treble' : 'bass');

// Key signatures on the treble staff: F C G D A E B sharps, B E A D G C F flats (bass: two steps lower).
const SIG_SHARPS = [8, 5, 9, 6, 3, 7, 4], SIG_FLATS = [4, 7, 3, 6, 2, 5, 1];
export const sigSteps = (n, clef = 'treble') => (n > 0 ? SIG_SHARPS : SIG_FLATS).slice(0, Math.abs(n)).map((s) => s - (clef === 'bass' ? 2 : 0));

const f = (n) => Math.round(n * 100) / 100;

// Clefs, in gap units, the staff's top line at y = 0.
// Treble clef: "GClef.svg" by っ (Wikimedia Commons, 2006), public domain; 15.2 × 40.8 units.
const TREBLE = 'm12.049 3.5296c0.305 3.1263-2.019 5.6563-4.0772 7.7014-0.9349 0.897-0.155 0.148-0.6437 0.594-0.1022-0.479-0.2986-1.731-0.2802-2.11 0.1304-2.6939 2.3198-6.5875 4.2381-8.0236 0.309 0.5767 0.563 0.6231 0.763 1.8382zm0.651 16.142c-1.232-0.906-2.85-1.144-4.3336-0.885-0.1913-1.255-0.3827-2.51-0.574-3.764 2.3506-2.329 4.9066-5.0322 5.0406-8.5394 0.059-2.232-0.276-4.6714-1.678-6.4836-1.7004 0.12823-2.8995 2.156-3.8019 3.4165-1.4889 2.6705-1.1414 5.9169-0.57 8.7965-0.8094 0.952-1.9296 1.743-2.7274 2.734-2.3561 2.308-4.4085 5.43-4.0046 8.878 0.18332 3.334 2.5894 6.434 5.8702 7.227 1.2457 0.315 2.5639 0.346 3.8241 0.099 0.2199 2.25 1.0266 4.629 0.0925 6.813-0.7007 1.598-2.7875 3.004-4.3325 2.192-0.5994-0.316-0.1137-0.051-0.478-0.252 1.0698-0.257 1.9996-1.036 2.26-1.565 0.8378-1.464-0.3998-3.639-2.1554-3.358-2.262 0.046-3.1904 3.14-1.7356 4.685 1.3468 1.52 3.833 1.312 5.4301 0.318 1.8125-1.18 2.0395-3.544 1.8325-5.562-0.07-0.678-0.403-2.67-0.444-3.387 0.697-0.249 0.209-0.059 1.193-0.449 2.66-1.053 4.357-4.259 3.594-7.122-0.318-1.469-1.044-2.914-2.302-3.792zm0.561 5.757c0.214 1.991-1.053 4.321-3.079 4.96-0.136-0.795-0.172-1.011-0.2626-1.475-0.4822-2.46-0.744-4.987-1.116-7.481 1.6246-0.168 3.4576 0.543 4.0226 2.184 0.244 0.577 0.343 1.197 0.435 1.812zm-5.1486 5.196c-2.5441 0.141-4.9995-1.595-5.6343-4.081-0.749-2.153-0.5283-4.63 0.8207-6.504 1.1151-1.702 2.6065-3.105 4.0286-4.543 0.183 1.127 0.366 2.254 0.549 3.382-2.9906 0.782-5.0046 4.725-3.215 7.451 0.5324 0.764 1.9765 2.223 2.7655 1.634-1.102-0.683-2.0033-1.859-1.8095-3.227-0.0821-1.282 1.3699-2.911 2.6513-3.198 0.4384 2.869 0.9413 6.073 1.3797 8.943-0.5054 0.1-1.0211 0.143-1.536 0.143z';
const BASS = 'M.55.72C1.1-.12 2.72-.1 2.72 1.22C2.72 2.5 1.62 3.3.3 3.9C1.25 3.2 2.12 2.42 2.12 1.25C2.12.3 1.4.12.82.7Z';   // our own drawing, filled

function clefSvg(kind, x, top, g) {
  const tr = `transform="translate(${f(x)} ${f(top)}) scale(${g})"`;
  if (kind === 'treble') {
    // 1 staff space = 5.8 units; the curl's centre (y ≈ 25.6) sits on the G line (3 spaces under the top line).
    const k = g / 5.8;
    return `<g class="st-clef" transform="translate(${f(x - 0.2 * g)} ${f(top + 3 * g - 25.6 * k)}) scale(${f(k)})"><path d="${TREBLE}" fill="currentColor"/></g>`;
  }
  return `<g class="st-clef" ${tr}><path d="${BASS}" fill="currentColor"/>`
    + '<circle cx=".62" cy="1" r=".38" fill="currentColor"/><circle cx="3.02" cy=".5" r=".19" fill="currentColor"/><circle cx="3.02" cy="1.5" r=".19" fill="currentColor"/></g>';
}

function accSvg(acc, x, y, g) {
  const L = (x1, y1, x2, y2, w) => `<line x1="${f(x + x1 * g)}" y1="${f(y + y1 * g)}" x2="${f(x + x2 * g)}" y2="${f(y + y2 * g)}" stroke="currentColor" stroke-width="${f(w * g)}"/>`;
  if (acc === '#') return L(-0.25, -1.25, -0.25, 1.35, 0.1) + L(0.25, -1.4, 0.25, 1.2, 0.1) + L(-0.5, -0.3, 0.5, -0.6, 0.28) + L(-0.5, 0.55, 0.5, 0.25, 0.28);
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
  if (n.acc) parts.push(accSvg(n.acc, x - (1.75 + 1.35 * (n.accCol || 0)) * g, y, g));
  const hollow = dur === 'w' || dur === 'h';
  if (dur === 'w') {
    // A wide oval with a slanted hole, thick at its sides, as engraved.
    const A = (rx, ry, turn, dx, dy) => `M${f(x - dx * g)} ${f(y - dy * g)}A${f(rx * g)} ${f(ry * g)} ${turn} 1 0 ${f(x + dx * g)} ${f(y + dy * g)}A${f(rx * g)} ${f(ry * g)} ${turn} 1 0 ${f(x - dx * g)} ${f(y - dy * g)}Z`;
    parts.push(`<path d="${A(0.85, 0.54, 0, 0.85, 0)}${A(0.46, 0.3, 50, 0.296, 0.352)}" fill="currentColor" fill-rule="evenodd"/>`);
  } else {
    parts.push(`<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f((hollow ? 0.53 : 0.62) * g)}" ry="${f((hollow ? 0.36 : 0.44) * g)}" transform="rotate(-22 ${f(x)} ${f(y)})"`
      + (hollow ? ` fill="none" stroke="currentColor" stroke-width="${f(0.18 * g)}"/>` : ' fill="currentColor"/>'));
    const up = rhythm || step < 4;
    const sx = up ? x + 0.58 * g : x - 0.58 * g, tip = up ? y - 3.4 * g : y + 3.4 * g;
    parts.push(`<line x1="${f(sx)}" y1="${f(y + (up ? -0.1 : 0.1) * g)}" x2="${f(sx)}" y2="${f(tip)}" stroke="currentColor" stroke-width="${f(0.12 * g)}"/>`);
    if (dur === 'e') {
      const d = up ? 1 : -1;
      parts.push(`<path d="M${f(sx)} ${f(tip)}C${f(sx)} ${f(tip + d * g)} ${f(sx + 1.55 * g)} ${f(tip + d * 1.5 * g)} ${f(sx + 0.95 * g)} ${f(tip + d * 2.9 * g)}C${f(sx + 1.15 * g)} ${f(tip + d * 2 * g)} ${f(sx + 0.55 * g)} ${f(tip + d * 1.45 * g)} ${f(sx)} ${f(tip + d * g)}Z" fill="currentColor"/>`);
    }
  }
  if (n.dot) parts.push(`<circle cx="${f(x + 1.15 * g)}" cy="${f(y - (rhythm || onLine(step) ? 0.5 * g : 0))}" r="${f(0.18 * g)}" fill="currentColor"/>`);
  return `<g class="st-note${n.cls ? ' ' + n.cls : ''}">${parts.join('')}</g>`;
}

export function staffSvg({ clef = 'treble', notes = [], sig = 0, time = null, bar = false, gap = 10, label = '', cls = '' } = {}) {
  notes = notes.slice();
  const g = gap, rhythm = clef === 'rhythm', grand = clef === 'grand';
  // The staves: one (treble, bass), two (grand: treble on top), or one line.
  const staves = grand ? [{ clef: 'treble', top: 0 }, { clef: 'bass', top: 7 * g }] : [{ clef, top: 0 }];
  let x = 0.6 * g;
  const out = [];
  const clefX = x;
  if (!rhythm) x += (clef === 'bass' || grand ? 3.9 : 3.2) * g;   // the bass clef's dots reach further
  const sigX = x;
  if (sig && !rhythm) x += (1.1 * Math.abs(sig) + 0.5) * g;
  const timeX = x;
  if (time) x += 2.4 * g;
  // Notes left to right; stacked ones share the place of the note that starts their chord.
  const noteXs = [];
  for (let i = 0; i < notes.length;) {
    let end = i + 1;
    while (end < notes.length && notes[end].stack) end++;
    const chord = notes.slice(i, end), last = [];   // last[c]: the lowest sign drawn in column c, going down
    chord.map((n, k) => k).filter((k) => chord[k].acc).sort((p, q) => (chord[q].octave * 7 + chord[q].letter) - (chord[p].octave * 7 + chord[p].letter)).forEach((k) => {
      const d = chord[k].octave * 7 + chord[k].letter;
      let c = 0;
      while (last[c] !== undefined && last[c] - d < 6) c++;
      last[c] = d;
      chord[k] = { ...chord[k], accCol: c };
    });
    x += (last.length ? 1.9 + 1.35 * (last.length - 1) : 0) * g + 1.6 * g;
    chord.forEach((n, k) => { noteXs[i + k] = x; notes[i + k] = n; });
    x += 2.0 * g + (chord.some((n) => n.dot) ? 0.5 * g : 0);
    i = end;
  }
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
    if (sig) {
      out.push(`<g class="st-sig">${sigSteps(sig, s.clef).map((st, k) => accSvg(sig > 0 ? '#' : 'b', sigX + (0.5 + 1.1 * k) * g, s.top + 4 * g - st * g / 2, g)).join('')}</g>`);
      minY = Math.min(minY, s.top - 2.1 * g);
    }
    minY = Math.min(minY, s.top - (s.clef === 'treble' ? 1.9 : 0.6) * g);
    maxY = Math.max(maxY, s.top + (s.clef === 'treble' ? 5.75 : 4.6) * g);
  }
  if (grand) {
    out.push(`<line class="st-line" stroke="currentColor" stroke-width="${f(0.1 * g)}" x1="0" x2="0" y1="0" y2="${f(11 * g)}"/>`);
    out.push(`<path class="st-brace" d="M${f(-0.4 * g)} 0C${f(-1.5 * g)} ${f(2 * g)} ${f(-0.2 * g)} ${f(4.5 * g)} ${f(-1.3 * g)} ${f(5.5 * g)}C${f(-0.2 * g)} ${f(6.5 * g)} ${f(-1.5 * g)} ${f(9 * g)} ${f(-0.4 * g)} ${f(11 * g)}" fill="none" stroke="currentColor" stroke-width="${f(0.22 * g)}"/>`);
  }
  if (time) {
    for (const s of staves) {
      const top = rhythm ? 0 : s.top;
      const tx = timeX + 1.1 * g;
      out.push(`<g class="st-time" font-size="${f(2.85 * g)}" font-weight="800" text-anchor="middle" fill="currentColor">`
        + `<text x="${f(tx)}" y="${f(top + 2 * g)}">${Number(time[0])}</text><text x="${f(tx)}" y="${f(top + 4 * g)}">${Number(time[1])}</text></g>`);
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
  const named = notes.map((n, i) => [n, i]).filter(([n]) => n.name);
  if (named.length) {
    let base = 0;
    if (rhythm) base = 5.4 * g;
    else named.forEach(([n]) => {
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

export function staffText({ clef = 'treble', notes = [], sig = 0, time = null } = {}, t, tf) {
  const rhythm = clef === 'rhythm', grand = clef === 'grand', parts = [];
  if (!rhythm) parts.push(t({ treble: 'sfTreble', bass: 'sfBass', grand: 'sfGrand' }[clef]));
  if (sig && !rhythm) parts.push(tf(sig > 0 ? (sig === 1 ? 'sfSharp1' : 'sfSharps') : (sig === -1 ? 'sfFlat1' : 'sfFlats'), { n: Math.abs(sig) }));
  if (time) parts.push(tf('sfTime', { a: time[0], b: time[1] }));
  let first = true;
  const place = (s) => {
    if (s < -1) return tf(onLine(s) ? 'sfUnderLine' : 'sfUnderUnder', { n: onLine(s) ? -s / 2 : (-s - 1) / 2 });
    if (s === -1) return t('sfJustUnder');
    if (s === 9) return t('sfJustOver');
    if (s > 9) return tf(onLine(s) ? 'sfOverLine' : 'sfOverOver', { n: onLine(s) ? (s - 8) / 2 : (s - 9) / 2 });
    const from = first ? t('sfFromBottom') : '';
    first = false;
    return tf(onLine(s) ? 'sfLine' : 'sfSpace', { n: onLine(s) ? s / 2 + 1 : (s + 1) / 2 }) + from;
  };
  let line = '';
  notes.forEach((n, i) => {
    let words;
    const dur = ['w', 'h', 'q', 'e'].includes(n.dur) ? n.dur : 'q';
    if (n.rest) words = t('sfRest_' + dur);
    else if (rhythm) words = t('sfDur_' + dur);
    else {
      const st = grand ? (n.staff || grandStaffOf(n.letter, n.octave)) : clef;
      words = (grand ? `${t(st === 'bass' ? 'sfLower' : 'sfUpper')} ` : '') + place(staffStep(n.letter, n.octave, st));
    }
    if (n.dot) words += t('sfDot');
    if (n.acc) words += t({ '#': 'sfWithSharp', b: 'sfWithFlat', n: 'sfWithNatural' }[n.acc]);
    if (n.name) words += ` (${n.name})`;
    if (/\bhl\b/.test(n.cls || '') && notes.length > 1) words += t('sfMarked');
    line += (i ? (n.stack ? t('sfAbove') : t('sfThen')) : '') + words;
  });
  if (line) parts.push(line);
  return parts.join(', ');
}
