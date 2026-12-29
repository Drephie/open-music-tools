/* shared/song-words.js: the song's words and where its chords fall on them
 * (spec: specs/chord-finder.md). Pure: no DOM. Tested by tests/chord-finder.html (and jsc).
 *
 * Words are kept as lines: [{ words: [{ text, start, end, known, at }] }], times in
 * seconds; known: true when the word was heard then, not guessed; at: when each of
 * its syllables begins, once fitWords has found them.
 *   linesText(lines) -> the plain text, a line each
 *   matchText(text, lines, { seconds, from, lang }) -> lines   text as a person wrote
 *     or pasted it, with times: a word that was already there (or nearly: "singin",
 *     "singing") keeps its time; misheard ones are sung while the wrong words were,
 *     and those nobody heard get the time between, by their syllables. Which chorus
 *     is which: the words in between need time to be sung. On nine songs with known
 *     times, true words pasted over the heard ones: 91% within 1 s. Rough places,
 *     then: placeWords (shared/lyrics.js) and fitWords put each where it is sung.
 *     Words that have no time in the recording (a verse it leaves out, more lines than a
 *     shorter recording has) aren't squeezed in: they stay in the text with unsung: true,
 *     start = end, and take no chord (Drephie, 2026-12-21: "just make sure that lyrics is
 *     right, not caring if the track is longer or shorter").
 *     Empty lines and [Chorus]-like headings are left out of the
 *     singing but kept: { heading: 'Chorus', words: [] }.
 *     voice: where somebody sings (shared/lyrics.js sound.on, 1 for each 20 ms), when it
 *     is known: words are only given time where they could be sung.
 *     With no words heard yet (lines: []), the lines are spread over the song
 *     from `from` (the first chord) to seconds.
 *   fitWords(lines, attacks, lang) -> lines   every syllable moved onto the voice's own
 *     attack near it (attacks: shared/lyrics.js sound.attacks, of the vocals alone), all
 *     of them together, so they keep their order and their pace. Words that have their
 *     syllables' times already keep them.
 *   keepPace(placed, was, lang, voice) -> lines   after placeWords (was: the lines given to it):
 *     a line none of whose words was heard, put much faster than the song is sung, goes
 *     back where it was if somebody sings there; if nobody does, it wasn't sung (the
 *     read-along squeezes such lines onto the last notes): it becomes unsung.
 *   knownShare(lines) -> 0..1   how many of the words were heard
 *   allTimes(lines, heard) -> [{ words }]   every known time: the words as they are now,
 *     and the heard ones where none of these is
 *   hasTimes(lines, heard) -> true when it is known when at least some of the words are sung.
 *     Without that, and with fewer than OTHER_SONG of the words heard, no tool shows pasted
 *     words: they would only be a guess (Drephie, 2026-12-29: "don't let me continue unless
 *     we've found the correct spot for pasted lyrics").
 *   setWord(lines, line, word, text) -> { lines, word }   one word changed where it
 *     stands; everything else keeps its time, so the chords stay where they are.
 *     Several words share its time, no text takes the word out (and a line with
 *     no words left). word: the last of the new words, null when there are none.
 *   syllableTimes(word, lang, most) -> [{ at, time }]   each syllable's first letter and when it is
 *     sung (most: the longest one before the last may be, s)
 *   layWords({ lines, chords, seconds, lang, beat }) -> rows, the whole song in order:
 *     (beat: how long one lasts in seconds, if the song keeps a pulse)
 *     { heading } | { chords: [i, ...], start, end }  a stretch nobody sings
 *     | { start, end, until, words: [{ text, start, end, chords: [{ i, at }], unsung }] }
 *     (until: when its last word ends)
 *     at: the letter the chord stands over, the first of the syllable that
 *     begins nearest to it (./syllables.js, in lang): sung on the chord, a moment
 *     after it, or up to half a beat before it (a word that comes early, on the
 *     upbeat, and is held over the chord). A chord that comes clearly before its
 *     word, while a word is held, or while nobody sings, stands by itself, in a word
 *     with the text ''. A chord still sounding when a line begins isn't named again
 *     (Drephie, 2026-12-21).
 *     On nine songs with known times, the right words pasted: 66% of the chords
 *     stand on exactly the right syllable (55% before 2026-12-16), 96% within a word.
 *   rowText(row, name) -> [chords line, words line] of the same letter spacing,
 *     each chord over its syllable, as chord sheets are typed (name(i): chord i's
 *     name). Where two names would touch, the words make room, with hyphens
 *     inside a word.
 *   songText({ rows, name }) -> the whole chord sheet as text
 *   wordAt(rows, time) -> [row, word] being sung, or the row's last word before it; [-1, -1]
 *   songName(title) -> { artist, song }  from a video's title or a file's name, without
 *     "(Official Video)", "feat. ...", track numbers and the like: one word too many and a
 *     search finds nothing. Only whole phrases go, or what stands in brackets: a song or an
 *     artist may be called "Official" or "Music" (Drephie, 2026-12-28). artist: what comes before
 *     " - " ('' without one); some titles have them the other way round. Both '' when no name is
 *     left ("Track 01").
 */
import { syllables } from './syllables.js';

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

export function matchText(text, lines, { seconds, from = 0, lang, voice = null }) {
  const sings = singing(voice);
  const out = text.split(/\r?\n/).map((l) => {
    const h = HEADING.exec(l);
    return h ? { heading: h[1].trim(), words: [] } : { words: l.trim().split(/\s+/).filter(Boolean).map((t) => ({ text: t })) };
  }).filter((l) => l.heading || l.words.length);
  const want = out.flatMap((l) => l.words), have = lines.flatMap((l) => l.words).filter((w) => plain(w.text));
  if (!want.length) return out;
  const n = want.length, m = have.length, W = want.map((w) => plain(w.text)), H = have.map((w) => plain(w.text));
  const size = want.map((w) => syllables(w.text, lang).length), before = [0], line = out.flatMap((l, k) => l.words.map(() => k));
  size.forEach((s, i) => before.push(before[i] + s)); // syllables before each word
  const pace = paceOf(have, lang);
  // The best way to lay the two lists side by side, in order. Words that follow
  // each other in both count more (a lone "the" proves nothing), and every word
  // needs its time: a misheard word's, or an empty place (-1) where something
  // could be sung unheard. That tells one chorus from the next.
  const steps = have.slice(1).map((w, j) => w.start - have[j].start).filter((t) => t < 1.5).sort((p, q) => p - q);
  const step1 = Math.max(0.2, steps.length ? steps[steps.length >> 1] : 0.45) * 1.3; // a word's time
  const places = [], room = (a, b) => { for (let k = Math.floor(sings(a, b) / step1); k > 0; k--) places.push(-1); };
  if (m) room(0, have[0].start);
  have.forEach((w, j) => { places.push(j); room(Math.min(w.end, w.start + 2.5 * step1), j + 1 < m ? have[j + 1].start : seconds); });
  const of = new Array(n).fill(-1); // the heard word each one is
  if (m) {
    const c = places.length, last = places.lastIndexOf(m - 1), first = places.indexOf(0), row = c + 1, same = new Map(), alikeness = (i, j) => { const k = `${W[i]} ${H[j]}`; let s = same.get(k); if (s === undefined) { s = alike(W[i], H[j]); same.set(k, s); } return s; };
    // best: from word i and place p on; after a pair (1) or not (0).
    const best = [0, 1].map(() => new Float32Array((n + 1) * row)), move = [0, 1].map(() => new Uint8Array((n + 1) * row)), PAIR = 1, OVER = 2, SKIP = 3, PASS = 4;
    for (let i = n; i >= 0; i--) for (let p = c; p >= 0; p--) {
      const at = i * row + p, j = p < c ? places[p] : -1;
      if (i === n && p === c) continue;
      const s = i < n && j >= 0 ? alikeness(i, j) : 0;
      const over = i < n && p < c ? best[0][at + row + 1] - (p > last || p < first ? 0.1 : 0) : -Infinity; // sung there, heard as something else or not at all
      const skip = i < n ? best[0][at + row] - 0.35 * size[i] * (p === c || p === 0 ? 0.3 : 1) : -Infinity; // no time for it (before or after the recording, likelier)
      const pass = p < c ? best[0][at + 1] - (j >= 0 ? 0.1 : i > 0 && i < n && line[i] === line[i - 1] ? 0.05 : 0) : -Infinity; // nothing written is sung there
      for (const followed of [0, 1]) {
        const pair = s >= 0.6 ? best[1][at + row + 1] + s + (followed ? 0.5 : 0) : -Infinity, top = Math.max(pair, over, skip, pass);
        best[followed][at] = top;
        move[followed][at] = top === pair ? PAIR : top === over ? OVER : top === pass ? PASS : SKIP;
      }
    }
    for (let i = 0, p = 0, followed = 0; i < n && p < c;) {
      const step = move[followed][i * row + p];
      if (step === PAIR) of[i] = places[p];
      followed = step === PAIR ? 1 : 0;
      if (step !== PASS) i++;
      if (step !== SKIP) p++;
    }
  }
  // A short word with no known word near it is a chance: it goes with the others.
  const near = (i) => [1, 2].some((d) => [i - d, i + d].some((k) => of[k] >= 0 && Math.abs(of[k] - of[i]) <= d + 1));
  const lone = of.map((j, i) => j >= 0 && W[i].length < 5 && m > 1 && n > 1 && !near(i));
  lone.forEach((yes, i) => { if (yes) of[i] = -1; });
  want.forEach((w, i) => { const h = have[of[i]]; if (h) { w.start = h.start; w.end = h.end; if (h.known) w.known = true; if (h.at) w.at = h.at; } });

  // The words without a time.
  const total = (i, z) => before[z] - before[i];
  // Words i to z sung one after the other from a to b.
  const spread = (i, z, a, b) => { const each = (b - a) / (total(i, z) || 1); for (let k = i, t = a; k < z; k++) { want[k].start = t; t += size[k] * each; want[k].end = t; } };
  for (let i = 0; i < n;) {
    if (of[i] >= 0) { i++; continue; }
    let z = i; while (z < n && of[z] < 0) z++;
    const next = z < n ? want[z].start : null;
    let prev = i ? Math.min(want[i - 1].end, want[i - 1].start + 2.5 * step1) : null; // a long word may hide unheard ones
    if (i) want[i - 1].end = prev;
    // The word before can't have lasted so long that these have no time.
    if (i && (next ?? seconds) - prev < total(i, z) * pace) { const w = want[i - 1]; w.end = prev = Math.max(w.start, Math.min(w.end, Math.max((next ?? seconds) - total(i, z) * pace, w.start + size[i - 1] * pace))); }
    if (prev === null && next === null) {
      // Nothing heard at all: each line gets the same time, its words together in its first two thirds.
      const sung = out.filter((l) => l.words.length), step = (seconds - from) / sung.length;
      sung.forEach((l, k) => l.words.forEach((w, q) => { w.start = from + step * (k + q / l.words.length * 0.67); w.end = from + step * (k + (q + 1) / l.words.length * 0.67); }));
      break;
    }
    let p = i, q = z; // the words of whole lines are p to q
    if (i) while (p < z && line[p] === line[i - 1]) p++;
    if (z < n) while (q > p && line[q - 1] === line[z]) q--;
    // Misheard words: these were sung while those were. Whole lines in far too little time weren't.
    const voice = have.slice(i ? of[i - 1] + 1 : 0, z < n ? of[z] : m).filter((w) => (prev === null || w.start >= prev - 0.05) && (next === null || w.start < next)), long = voice.reduce((s, w) => s + w.end - w.start, 0);
    if (voice.length && long > total(i, z) * pace * (q > p ? SQUEEZED : 0.4)) {
      const when = (part) => { let left = part * long; for (const w of voice) { const d = w.end - w.start; if (left < d - 1e-6) return w.start + left; left -= d; } return voice[voice.length - 1].end; };
      const all = total(i, z);
      for (let k = i, t = 0; k < z; k++) { want[k].start = when(t / all); t += size[k]; want[k].end = Math.max(want[k].start + 0.05, when((t - 0.001) / all)); }
      i = z; continue;
    }
    // Not heard at all: the end of the line before and the start of the line
    // after are sung with them, whole lines share out what is left.
    const a = prev === null ? Math.max(0, Math.min(from, next), next - total(i, z) * pace * 1.5) : prev, b = next === null ? Math.min(seconds, prev + total(i, z) * pace * 1.5) : next;
    if (sings(a, b) < total(i, z) * pace * SHORT && q > p) {
      // More words than time: the ends of the lines around go with them, and whole lines
      // that don't fit at their pace weren't sung here. At the end of the recording (or
      // its start) the first lines after it (or the last before it) still are, while they fit.
      const cut = Math.min(1, (b - a) / ((total(i, p) + total(q, z)) * pace || 1));
      let left = a + total(i, p) * pace * cut, right = b - total(q, z) * pace * cut;
      spread(i, p, a, left); spread(q, z, right, b);
      const whole = [...new Set(line.slice(p, q))], lineOf = (l) => [line.indexOf(l, p), Math.min(q, line.lastIndexOf(l) + 1)];
      const kept = new Set();
      if (next === null) for (const l of whole) { const [x, y] = lineOf(l), d = total(x, y) * pace; if (left + d > right || sings(left, left + d) < d * 0.5) break; spread(x, y, left, left += total(x, y) * pace); kept.add(l); }
      else if (prev === null) for (const l of [...whole].reverse()) { const [x, y] = lineOf(l), d = total(x, y) * pace; if (right - d < left || sings(right - d, right) < d * 0.5) break; spread(x, y, right -= total(x, y) * pace, right + total(x, y) * pace); kept.add(l); }
      let at = left;
      for (let k = p; k < q; k++) if (kept.has(line[k])) at = want[k].end; else { want[k].start = want[k].end = at; want[k].unsung = true; }
      i = z; continue;
    }
    if (b - a <= total(i, z) * pace * 1.5) { spread(i, z, a, Math.max(a, b)); i = z; continue; }
    const left = a + total(i, p) * pace, right = b - total(q, z) * pace;
    spread(i, p, a, left); spread(q, z, right, b);
    const whole = [...new Set(line.slice(p, q))], step = (right - left) / whole.length;
    whole.forEach((l, k) => { const x = line.indexOf(l, p), y = Math.min(q, line.lastIndexOf(l) + 1), start = left + step * k; spread(x, y, start, start + Math.min(step, total(x, y) * pace)); });
    i = z;
  }
  return out;
}

// How long somebody sings between two times (s): all of it when it isn't known.
const singing = (on) => (a, b) => {
  if (!on || !on.length || !(b > a)) return Math.max(0, b - a);
  let n = 0;
  for (let k = Math.max(0, Math.floor(a / 0.02)), z = Math.min(on.length, Math.ceil(b / 0.02)); k < z; k++) n += on[k] ? 1 : 0;
  return n * 0.02;
};
const SHORT = 0.6; // words that would go this much faster than the song's pace have no time there
const SQUEEZED = 0.35; // after the read-along: real lines are sung up to about 0.6 of it, squeezed ones near 0.3
// How long a syllable lasts in this song, from the words heard one after the other.
function paceOf(have, lang) {
  const paces = have.slice(1).map((w, j) => (w.start - have[j].start) / syllables(have[j].text, lang).length).filter((p) => p < 1.2).sort((p, q) => p - q);
  return Math.min(0.5, Math.max(0.12, paces.length ? paces[paces.length >> 1] : 0.3));
}

export function keepPace(lines, was, lang, voice = null) {
  const sings = singing(voice);
  const heard = was.flatMap((l) => l.words).filter((w) => w.known && !w.unsung), pace = paceOf(heard, lang);
  return lines.map((l, k) => {
    const sung = l.words.filter((w) => !w.unsung);
    if (!sung.length || (was[k] && was[k].words.some((w) => w.known))) return l;
    const time = sung[sung.length - 1].end - sung[0].start, need = sung.reduce((s, w) => s + syllables(w.text, lang).length, 0) * pace;
    if (time >= need * SQUEEZED) return l;
    // Somebody sings where it was before: it goes back there. Nobody does: it wasn't sung.
    const before = was[k] && was[k].words.filter((w) => !w.unsung);
    if (voice && before && before.length === sung.length) { const a = before[0].start, b = before[before.length - 1].end; if (b > a && sings(a, b) >= (b - a) * 0.3) return was[k]; }
    const at = sung[0].start;
    return { ...l, words: l.words.map((w) => ({ text: w.text, start: at, end: at, unsung: true })) };
  });
}

export function knownShare(lines) {
  const all = lines.flatMap((l) => l.words);
  return all.length ? all.filter((w) => w.known).length / all.length : 0;
}
export function allTimes(lines, heard) {
  const mine = lines.flatMap((l) => l.words).filter((w) => !w.unsung), known = mine.filter((w) => w.known);
  if (!heard || !heard.length) return [{ words: mine }];
  const rest = heard.flatMap((l) => l.words).filter((w) => !known.some((k) => w.start < k.end - 0.02 && w.end > k.start + 0.02 || Math.abs(w.start - k.start) < 0.05));
  return [{ words: [...known, ...rest].sort((p, q) => p.start - q.start) }];
}

// Another song's words share under an eighth with what was heard, the right ones over a fifth.
export const OTHER_SONG = 0.17;
export const hasTimes = (lines, heard) => !!(heard && heard.length) || lines.some((l) => l.words.some((w) => w.known));

export function setWord(lines, line, word, text) {
  const was = lines[line].words[word], parts = text.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1 && parts[0] === was.text) return { lines, word: was };
  const letters = parts.join('').length, each = (was.end - was.start) / (letters || 1);
  let at = was.start;
  const now = parts.map((p) => { const start = at; at += p.length * each; return { text: p, start, end: at, ...(was.known ? { known: true } : {}), ...(was.unsung ? { unsung: true } : {}) }; });
  if (now.length) now[now.length - 1].end = was.end;
  const words = [...lines[line].words.slice(0, word), ...now, ...lines[line].words.slice(word + 1)];
  const out = lines.slice();
  if (words.length) out[line] = { ...lines[line], words }; else out.splice(line, 1);
  return { lines: out, word: now[now.length - 1] || null };
}

const SYLLABLE = 0.45; // a syllable rarely lasts longer, but for a word's last
const QUIET = 4;    // a stretch without words this long gets a row of its own, if chords change in it

export function syllableTimes(word, lang, most = SYLLABLE) {
  const letters = syllables(word.text, lang), each = Math.min(most, (word.end - word.start) / letters.length);
  if (word.at && word.at.length === letters.length) return letters.map((at, k) => ({ at, time: word.at[k] }));
  return letters.map((at, k) => ({ at, time: word.start + k * each }));
}

// How far (s) a syllable may be from an attack: a heard word's, one inside a word, a guessed one's.
const HEARD = 0.16, INSIDE = 0.12, GUESSED = 0.25, REACH = 0.5;
const FAR = 0.3, PACE = 0.05, LEAST = 0.06; // the costs of moving it and of changing the pace; syllables are never closer (s)
const HELD = 1.3; // a syllable before the last lasts at most this many times the song's usual one
export function fitWords(lines, attacks, lang) {
  // In a long word it is the last syllable that is held (deep with-iiin): the others go at the song's pace.
  const most = Math.min(SYLLABLE, HELD * paceOf(lines.flatMap((l) => l.words).filter((w) => !w.unsung), lang));
  const list = lines.flatMap((l) => l.words.filter((w) => !w.unsung).flatMap((w) => {
    const times = syllableTimes(w, lang, most), set = w.at && w.at.length === times.length;
    return times.map(({ time }, k) => ({ w, time, reach: set ? 0 : k ? INSIDE : w.known ? HEARD : GUESSED }));
  }));
  if (!list.length || !attacks.length) return lines;
  // Where each could be: where it is, or on an attack near it.
  let from = 0;
  const places = list.map(({ time, reach }) => {
    const far = Math.min(REACH, 3 * reach), out = [[time, 0]];
    while (from && attacks[from - 1][0] > time - far) from--;
    while (from < attacks.length && attacks[from][0] < time - far) from++;
    for (let j = from; reach && j < attacks.length && attacks[j][0] <= time + far; j++) out.push([attacks[j][0], attacks[j][1] - FAR * ((attacks[j][0] - time) / reach) ** 2]);
    return out;
  });
  let before = [];
  const back = places.map((here, i) => {
    const score = [], came = [];
    for (const [time, worth] of here) {
      let best = i ? -Infinity : 0, way = 0;
      if (i) {
        const gap = list[i].time - list[i - 1].time, usual = Math.max(0.12, Math.min(gap, 0.5));
        places[i - 1].forEach(([last], e) => {
          const now = time - last, q = before[e] - (now <= 0 ? 50 : now < LEAST ? 3 : 0) - PACE * Math.min(4, ((now - gap) / usual) ** 2);
          if (q > best) { best = q; way = e; }
        });
      }
      score.push(worth + best); came.push(way);
    }
    before = score;
    return came;
  });
  const at = new Map();
  for (let i = list.length - 1, e = before.indexOf(Math.max(...before)); i >= 0; i--) { at.set(list[i].w, [places[i][e][0], ...(at.get(list[i].w) || [])]); e = back[i][e]; }
  const out = lines.map((l) => ({ ...l, words: l.words.map((w) => { const t = at.get(w); if (!t) return w; return { ...w, start: t[0], end: Math.max(t[t.length - 1] + 0.05, w.end), at: t }; }) }));
  // A word ends when the next one begins, at the latest.
  const all = out.flatMap((l) => l.words).filter((w) => !w.unsung);
  all.forEach((w, i) => { if (i + 1 < all.length) w.end = Math.max(w.at[w.at.length - 1] + 0.03, Math.min(w.end, all[i + 1].start)); });
  return out;
}

const between = (low, x, high) => Math.max(low, Math.min(high, x));
export function layWords({ lines, chords, seconds, lang, beat = 0.5 }) {
  // Sung a moment after the chord (up to a third of a beat), or before it and held over it (half a beat).
  const AFTER = between(0.12, 0.35 * beat, 0.25), BEFORE = between(0.2, 0.6 * beat, 0.42);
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
    const cells = line.words.map((w) => ({ text: w.text, start: w.start, end: w.end, chords: [], after: [], ...(w.unsung ? { unsung: true } : {}) }));
    // Where each syllable begins: the word's time shared out, its last one the longest.
    const starts = cells.flatMap((cell, n) => (cell.unsung ? [] : syllableTimes(line.words[n], lang).map((s, q) => ({ cell, inside: q > 0, ...s }))));
    const before = [], until = starts.length ? Math.min(next, cells[cells.length - 1].end + 1.2) : -Infinity; // a line that isn't sung takes no chord
    const alone = (x) => ({ text: '', start: chords[x].start, end: chords[x].end, chords: [{ i: x, at: 0 }] });
    let taken = -1; // no chord goes back before the one before it
    while (c < chords.length && chords[c].start < until) {
      const time = chords[c].start;
      let k = taken + 1;
      for (let q = k; q < starts.length; q++) if (Math.abs(starts[q].time - time) < Math.abs(starts[k].time - time)) k = q;
      const s = starts[k], passed = starts.filter((x) => x.time <= time).length - 1;
      // Between two syllables of a word there is no room: it goes over one of them.
      const inWord = passed >= 0 && starts[passed + 1] && starts[passed + 1].inside;
      if (s && (inWord || (s.time > time ? s.time - time <= AFTER : time - s.time <= BEFORE))) { s.cell.chords.push({ i: c, at: s.at }); taken = k; }
      else if (passed < 0 && taken < 0) before.push(alone(c));
      else { const on = starts[Math.max(passed, taken)]; on.cell.after.push(alone(c)); taken = Math.max(taken, starts.length - 1 - [...starts].reverse().findIndex((x) => x.cell === on.cell)); }
      c++;
    }
    row.words.push(...before);
    for (const { after, ...cell } of cells) row.words.push(cell, ...after);
    const start = row.words[0];
    if (first < row.start) row.start = first;
    row.start = Math.min(row.start, start.start);
    rows.push(row);
    done = line.words[line.words.length - 1].end;
    row.until = done;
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
    if (k && (w.text || row.words[k - 1].text)) low += ' ';
    let done = 0;
    for (const x of w.chords) {
      low += w.text.slice(done, x.at); done = x.at;
      // Room for the chord before: the words move apart if they must.
      while (top && top.length >= low.length) low += x.at ? '-' : ' ';
      top = top.padEnd(low.length) + name(x.i);
    }
    low += w.text.slice(done);
    if (!w.text) low = low.padEnd(top.length); // the next word isn't sung on this chord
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
  rows.forEach((row, i) => { if (row.start !== undefined && row.start <= time && (!row.words || row.words.some((w) => w.text && !w.unsung))) r = i; });
  if (r < 0 || !rows[r].words) return [r, -1];
  let w = -1;
  rows[r].words.forEach((x, i) => { if (x.text && !x.unsung && x.start <= time) w = i; });
  return [r, w];
}

// What titles say after the artist and the song, in the site's three languages.
const KIND = '(?:(?:music|lyrics?|hd|4k) )*(?:video ?clip|video|audio|visuali[sz]er)';
const PHRASE = new RegExp(`(?:^|\\s+)(?:(?:the )?official ${KIND}|${KIND} (?:official|ufficiale|oficial)|(?:lyrics?|music) video|(?:with|con) (?:lyrics|testo|letra)|(?:(?:19|20)\\d\\d )?remaster(?:ed)?(?: (?:19|20)\\d\\d)?|(?:live|dal vivo|en vivo) (?:at|from|in|on|a|al|en|desde) .*)$`, 'i');
const TAG = /\s+(?:lyrics|testo|letra|m\/v|hd|hq|4k|\d{2,3} ?kbps)$/i;   // alone, only after a name
const ASIDE = /\b(?:official|ufficiale|oficial|video|audio|visuali[sz]er|lyrics?|testo|letra|live|dal vivo|en vivo|remaster(?:ed)?|remix|version|versione|versi[oó]n|edit|mix|acoustic|acustic[ao]|ac[uú]stic[ao]|karaoke|instrumental|cover|session|demo|explicit|prod|feat|ft|featuring|hd|hq|4k|m\/?v|kbps|soundtrack)\b|^\s*from\b|^[\d\s]*$/i;
const NO_NAME = /^(?:(?:audio ?track|track|traccia|pista|audio|(?:new )?recording|registrazione|grabaci[oó]n|video|untitled|unknown|voice memo|youtube)?[\s\d]*|(?:whatsapp|aud|vid|rec|ptt|img|mov)\b[\s\d].*)$/i;
export function songName(title) {
  let s = title.normalize('NFC').replace(/_/g, ' ').replace(/[–—―]/g, '-').replace(/[‘’`´]/g, "'").trim();
  s = s.replace(/^(?:\d{1,3}\s*[.)-]\s+|0\d\s+)/, '');                         // 01 - , 7. , 03
  s = s.replace(/[[{【][^\]}】]*[\]}】]/g, ' ').trim();
  s = s.replace(/\(([^()]*)\)/g, (_, inside, at) => (at > 0 && ASIDE.test(inside) ? ' ' : ` ${inside} `)); // a name may begin with brackets
  const [first, ...rest] = s.split(/\s*(?:\||\/\/)\s*/);
  s = / - /.test(first) ? first : [first, ...rest].join(' ');                  // "Artist - Song | a channel's name"
  let parts = s.split(/\s+-\s+/).map((part) => {
    let x = part.replace(/\s+/g, ' ').trim(), was;
    do { was = x; x = x.replace(PHRASE, '').replace(TAG, ''); } while (x !== was);
    return x.replace(/\s(?:feat|ft|featuring)\b\.?\s.*$/i, '')
      .replace(/[^\p{L}\p{M}\p{N}'.]+/gu, ' ').replace(/(^|\s)['.]+(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
  }).filter(Boolean);
  if (NO_NAME.test(parts.join(' '))) parts = [];
  return { artist: parts.length > 1 ? parts[0].slice(0, 80) : '', song: parts.slice(parts.length > 1 ? 1 : 0).join(' ').slice(0, 80) };
}
