/* shared/project.js: a Chord Finder song's chords, words and settings as plain data for
 * a project file (shared/project-file.js), and back. Pure: no DOM.
 * Tested by tests/chord-finder.html (and jsc).
 *
 *   songData(song) -> data        song: chord-finder.js's (without its sound)
 *   readSong(data, seconds) -> the song's fields, or null when the data isn't a
 *     song's. The file may be somebody else's, so only values that make sense
 *     are taken: numbers in range, known chord types, text as text.
 *     seconds: how long the sound in the file really is.
 *   linesData(lines) -> data, readLines(data, seconds) -> lines   only the words
 *     (song-words.js), written and checked in the same way (the Karaoke Maker's files)
 */
import { CHORD_TYPES } from './chords.js';

const VERSION = 1, MOST = 20000, LONG_TEXT = 200;
const round = (x) => Math.round(x * 1000) / 1000;
export const linesData = (list) => (list || []).map((l) => (l.heading ? { heading: l.heading } : { words: l.words.map((w) => [w.text, round(w.start), round(w.end), w.known ? 1 : w.unsung ? -1 : 0, ...(w.at ? [w.at.map(round)] : [])]) }));

export function songData(song) {
  return {
    version: VERSION, title: song.title, seconds: round(song.seconds), keys: song.keys, shift: song.shift, simple: !!song.simple, beats: song.beats.map(round),
    chords: song.chords.map((c) => ({ ...c, start: round(c.start), end: round(c.end) })), fixed: [...song.fixed].map(round), anchors: song.anchors.map(round), per: song.per, speed: song.speed,
    view: song.view, words: linesData(song.words), heardWords: linesData(song.heardWords), heardModel: song.heardModel || null, wordsLang: song.wordsLang || null, unread: !!song.unread,
  };
}

const note = (x) => Number.isInteger(x) && x >= 0 && x < 12;
const list = (x) => (Array.isArray(x) ? x.slice(0, MOST) : []);
const within = (seconds) => (x) => typeof x === 'number' && x >= 0 && x <= seconds + 1;
const rise = (x, time) => list(x).filter(time).filter((t, i, all) => !i || t > all[i - 1]);
export function readLines(x, seconds) {
  const time = within(seconds), rising = (at) => rise(at, time);
  return list(x).map((l) => (l && typeof l.heading === 'string' ? { heading: l.heading.slice(0, 40), words: [] }
    : { words: list(l && l.words).filter((w) => Array.isArray(w) && typeof w[0] === 'string' && w[0].trim() && !/\s/.test(w[0].trim()) && time(w[1]) && time(w[2]) && w[2] >= w[1])
      .map(([text, start, end, known, at]) => ({ text: text.trim().slice(0, LONG_TEXT), start, end, ...(known === 1 || known === true ? { known: true } : known === -1 ? { unsung: true } : {}), ...(at && rising(at).length === list(at).length && at.length ? { at: rising(at) } : {}) })) })).filter((l) => l.heading || l.words.length);
}
const TYPES = new Set(CHORD_TYPES.map((t) => t.id));
export function readSong(data, seconds) {
  if (!data || data.version !== VERSION || !Array.isArray(data.chords) || !Array.isArray(data.keys)) return null;
  const time = within(seconds), rising = (x) => rise(x, time);
  const shape = (c) => (c && c.root === null ? { root: null, type: null, bass: null } : c && note(c.root) && TYPES.has(c.type) ? { root: c.root, type: c.type, bass: note(c.bass) ? c.bass : null } : null);
  const chords = [];
  for (const c of list(data.chords)) {
    const s = shape(c), last = chords[chords.length - 1];
    if (!s || !time(c.start) || !time(c.end) || c.end <= c.start || (last && c.start < last.end - 0.01)) return null;
    const others = list(c.others).slice(0, 3).map(shape).filter(Boolean);
    chords.push({ start: c.start, end: c.end, ...s, ...(c.unsure ? { unsure: true, others } : c.sure ? { sure: true } : {}) });
  }
  const keys = list(data.keys).filter((k) => k && time(k.time)).map((k) => ({ time: k.time, key: k.key && note(k.key.tonic) && (k.key.mode === 'maj' || k.key.mode === 'min') ? { tonic: k.key.tonic, mode: k.key.mode } : null }));
  if (!keys.length || keys[0].time !== 0 || keys.slice(1).some((k) => !k.key)) return null;
  const words = readLines(data.words, seconds), heard = readLines(data.heardWords, seconds);
  return {
    title: String(data.title ?? '').slice(0, 120), seconds, key: keys[0].key, keys, chords, words, beats: rising(data.beats), fixed: new Set(list(data.fixed).filter(time)), anchors: list(data.anchors).filter(time),
    shift: Number.isInteger(data.shift) && Math.abs(data.shift) <= 12 ? data.shift : 0, per: data.per === 3 || data.per === 4 ? data.per : null, speed: [0.5, 1, 2].includes(data.speed) ? data.speed : 1,
    simple: data.simple === true, view: data.view === 'words' ? 'words' : 'bars', ...(heard.length ? { heardWords: heard, heardModel: data.heardModel === 'big' ? 'big' : 'usual', unread: data.unread === true } : {}),
    wordsLang: typeof data.wordsLang === 'string' && /^[a-z]{2,3}$/.test(data.wordsLang) ? data.wordsLang : null,
  };
}
