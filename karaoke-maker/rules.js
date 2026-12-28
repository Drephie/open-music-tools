/* karaoke-maker/rules.js: which line is on, how much of a word is lit, and changing
 * the words line by line (spec: specs/karaoke-maker.md). Pure: no DOM.
 * Tested by tests/karaoke-maker.html (and jsc). Words are the lines of
 * ../shared/song-words.js: [{ words: [{ text, start, end, known, at, unsung }] }].
 *
 *   sungRows(lines) -> [{ line, words, start, end }]   the lines to sing, in order (line: its
 *     place in lines). Lines this recording leaves out (every word unsung) aren't there.
 *   stageAt(rows, time) -> { row, dots }
 *     row: the line to look at, -1 when there is none. The next line takes over a
 *       moment after the one before has ended, so there is time to read it.
 *     dots: 0, or before a line that comes after a silence: 3 until 3 s before it, then
 *       2 and 1, one a second. 0 means it is being sung (or that no silence comes before it).
 *   lineFrom(rows, i) -> where to go to sing line i: a moment before it, once it is on
 *   litPart(word, time, lang) -> 0..1   how much of the word has been sung, by its letters:
 *     each syllable fills while it is sung, a held one slowly
 *   playSpan(line, seconds) -> [from, to]   what to play to hear one line alone
 *   setLine(lines, l, text, lang) -> lines   one line written again: the words left alone keep
 *     their time, the new ones share the time of those they replace. New words between two
 *     others go into the room between them, or share their neighbour's time. No text: no line.
 *     The same lines (===) when nothing changed.
 *   splitLine(lines, l, k) -> lines   word k and those after it become a line of their own
 *   joinLine(lines, l) -> lines       the line goes on at the end of the one before
 *   withoutHeadings(lines) -> lines   "[Chorus]" isn't sung
 *   songFile(song) -> data for a project file (../shared/project-file.js), kind KIND
 *   readSongFile({ kind, data }, seconds) -> { title, shift, words, heardWords, heardModel, wordsLang } | null
 *     this tool's file, or a Chord Finder project: its words come along. Every value is checked.
 */
import { syllables } from '../shared/syllables.js';
import { syllableTimes } from '../shared/song-words.js';
import { linesData, readLines, readSong } from '../shared/project.js';

export const KIND = 'karaoke-maker', VERSION = 1, SHIFT_MAX = 12; // half steps the key can move
const SILENCE = 4, READ = 1; // s: a silence worth counting in; how long before a line it is shown, at most, after the last one
const ROOM = 0.14;           // s for a syllable: less than this between two words is no room for another

export const withoutHeadings = (lines) => lines.filter((l) => l.words.length);

export function sungRows(lines) {
  return lines.flatMap((l, line) => {
    const sung = l.words.filter((w) => !w.unsung);
    return sung.length ? [{ line, words: l.words, start: sung[0].start, end: Math.max(...sung.map((w) => w.end)) }] : [];
  });
}

// When line i takes over from the one before.
function onFrom(rows, i) {
  if (!i) return 0;
  const gap = rows[i].start - rows[i - 1].end;
  return rows[i].start - Math.max(0, gap - Math.min(READ, gap / 2));
}
export const lineFrom = (rows, i) => Math.max(onFrom(rows, i), rows[i].start - 0.4, 0);
export function stageAt(rows, time) {
  let row = rows.length ? 0 : -1;
  for (let i = 1; i < rows.length && time >= onFrom(rows, i); i++) row = i;
  if (row < 0) return { row, dots: 0 };
  const wait = rows[row].start - time, silence = rows[row].start - (row ? rows[row - 1].end : 0);
  return { row, dots: wait > 0 && silence >= SILENCE ? Math.min(3, Math.ceil(wait)) : 0 };
}

export function litPart(word, time, lang) {
  if (word.unsung || time <= word.start) return 0;
  const parts = syllableTimes(word, lang), size = word.text.length;
  for (let k = parts.length - 1; k >= 0; k--) {
    const { at, time: from } = parts[k];
    if (time < from) continue;
    const next = parts[k + 1], to = next ? next.time : word.end, end = next ? next.at : size;
    return Math.min(1, (at + (end - at) * (to > from ? Math.min(1, (time - from) / (to - from)) : 1)) / size);
  }
  return 0;
}

export function playSpan(line, seconds) {
  const sung = line.words.filter((w) => !w.unsung), list = sung.length ? sung : line.words;
  return [Math.max(0, list[0].start - 0.4), Math.min(seconds, Math.max(...list.map((w) => w.end)) + 0.4)];
}

const plain = (w) => w.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]/gu, '');
// These texts sung one after the other from one time to another, by their syllables.
function share(texts, from, to, lang, more) {
  const size = texts.map((x) => syllables(x, lang).length), all = size.reduce((a, b) => a + b, 0);
  let done = 0;
  return texts.map((text, i) => {
    const start = from + (to - from) * done / all;
    done += size[i];
    return { text, start, end: from + (to - from) * done / all, ...more };
  });
}
// Which old word each new one is: the longest run of equal words, in order.
function pairs(was, now) {
  const n = was.length, m = now.length, best = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  const same = (i, j) => was[i] === now[j] && was[i] !== '';
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) best[i][j] = same(i, j) ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1]);
  const out = [];
  for (let i = 0, j = 0; i < n && j < m;) if (same(i, j) && best[i][j] === best[i + 1][j + 1] + 1) out.push([i++, j++]); else if (best[i + 1][j] >= best[i][j + 1]) i++; else j++;
  return out;
}

export function setLine(lines, l, text, lang) {
  const was = lines[l].words, texts = text.trim().split(/\s+/).filter(Boolean);
  if (texts.join(' ') === was.map((w) => w.text).join(' ')) return lines;
  if (!texts.length) return lines.filter((_, i) => i !== l);
  const words = [], kept = [...pairs(was.map((w) => plain(w.text)), texts.map(plain)), [was.length, texts.length]];
  let i = 0, j = 0;
  for (const [a, b] of kept) {
    let squeezed = null; // the word after, when it gives some of its time
    const old = was.slice(i, a), add = texts.slice(j, b);
    if (add.length && old.length) {
      const sung = old.filter((w) => !w.unsung), these = sung.length ? sung : old;
      words.push(...share(add, these[0].start, these[these.length - 1].end, lang, sung.length ? (sung.every((w) => w.known) ? { known: true } : {}) : { unsung: true }));
    } else if (add.length) {
      // Nothing was here: the room between the words around them, or a neighbour's time shared.
      const last = words[words.length - 1], next = was[a], need = ROOM * add.reduce((n, x) => n + syllables(x, lang).length, 0);
      if ((last || next).unsung) words.push(...share(add, (last || next).start, (last || next).start, lang, { unsung: true }));
      else if (last && next && !next.unsung && next.start - last.end >= need) words.push(...share(add, last.end, next.start, lang));
      else if (last) { const all = share([last.text, ...add], last.start, last.end, lang); words[words.length - 1] = { ...all[0], ...(last.known ? { known: true } : {}) }; words.push(...all.slice(1)); }
      else { const all = share([...add, next.text], next.start, next.end, lang); words.push(...all.slice(0, -1)); squeezed = { ...all[all.length - 1], ...(next.known ? { known: true } : {}) }; }
    }
    if (a < was.length) {
      const { at, ...word } = squeezed || was[a];
      words.push({ ...word, ...(at && syllables(texts[b], lang).length === at.length ? { at } : {}), text: texts[b] });
    }
    i = a + 1; j = b + 1;
  }
  return lines.map((x, k) => (k === l ? { ...x, words } : x));
}
export function splitLine(lines, l, k) {
  const { words } = lines[l];
  return k <= 0 || k >= words.length ? lines : [...lines.slice(0, l), { ...lines[l], words: words.slice(0, k) }, { words: words.slice(k) }, ...lines.slice(l + 1)];
}
export function joinLine(lines, l) {
  return l <= 0 || l >= lines.length ? lines : [...lines.slice(0, l - 1), { ...lines[l - 1], words: [...lines[l - 1].words, ...lines[l].words] }, ...lines.slice(l + 1)];
}

export function songFile(song) {
  return {
    version: VERSION, title: song.title, shift: song.shift || 0, seconds: Math.round(song.seconds * 1000) / 1000,
    words: linesData(song.words), heardWords: linesData(song.heardWords), heardModel: song.heardModel || null, wordsLang: song.wordsLang || null,
  };
}
export function readSongFile({ kind, data }, seconds) {
  let from = null;
  if (kind === 'chord-finder') from = readSong(data, seconds);
  else if (kind === KIND && data && data.version === VERSION) {
    const heard = readLines(data.heardWords, seconds);
    from = {
      title: String(data.title ?? '').slice(0, 120), shift: Number.isInteger(data.shift) && Math.abs(data.shift) <= SHIFT_MAX ? data.shift : 0, words: readLines(data.words, seconds), ...(heard.length ? { heardWords: heard, heardModel: data.heardModel === 'big' ? 'big' : 'usual' } : {}),
      wordsLang: typeof data.wordsLang === 'string' && /^[a-z]{2,3}$/.test(data.wordsLang) ? data.wordsLang : null,
    };
  }
  return from && { title: from.title, shift: from.shift || 0, words: withoutHeadings(from.words), heardWords: from.heardWords || null, heardModel: from.heardModel || null, wordsLang: from.wordsLang };
}
