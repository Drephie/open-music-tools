/* tests/song-guide-song.js: a made-up song as a Chord Finder project, for tests/tools/song-guide-test.py
 * and for trying the song guide by hand: 48 s at 120 beats a minute, a chord every bar (2 s), in C, then in
 * D from 32 s, with words and, when asked, its separated voice.
 *   await makeSong({ voice, words }) -> File    giveSong(input, file)   puts it in a file input */
import { projectBlob } from '../shared/project-file.js';
import { packVoice } from '../shared/voice-file.js';
import { makeFile } from '../vocal-splitter/files.js';

const SECONDS = 48, RATE = 44100, TYPES = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10] };
const BARS = [[0, ''], [7, ''], [9, 'm'], [5, ''], [0, ''], [7, '7'], [9, 'm'], [5, ''], [0, ''], [7, ''], [9, 'm'], [5, ''], [0, ''], [7, ''], [0, ''], [9, '7'], [2, ''], [9, ''], [11, 'm'], [7, ''], [2, ''], [9, ''], [2, ''], [2, '']];
const LINES = ['Count the fingers on my hand', 'One for every note I play', 'Over hills and over sand', 'We will sing the night away', 'Turn around and lift it high', 'Now the song is in the sky'];
export async function makeSong({ voice = false, words = true, lines: said = LINES, type = { '': 'maj', m: 'min', 7: '7' } } = {}) {
  const song = new AudioBuffer({ numberOfChannels: 2, length: SECONDS * RATE, sampleRate: RATE }), sung = new AudioBuffer({ numberOfChannels: 2, length: SECONDS * RATE, sampleRate: RATE });
  const tone = (buffer, midi, from, to, level) => { const f = 440 * 2 ** ((midi - 69) / 12); for (let c = 0; c < 2; c++) { const x = buffer.getChannelData(c); for (let i = Math.round(from * RATE), end = Math.min(x.length, Math.round(to * RATE)); i < end; i++) { const t = i / RATE - from; x[i] += level * Math.sin(2 * Math.PI * f * t) * Math.min(1, t * 80, (to - from - t) * 20); } } };
  BARS.forEach(([root, kind], b) => TYPES[kind].forEach((n) => { for (let k = 0; k < 4; k++) tone(song, 48 + root + n, b * 2 + k / 2, b * 2 + k / 2 + 0.45, 0.09); }));
  const lines = said.map((line, l) => { const w = line.split(' '), from = l * 8 + 0.5, each = 6 / w.length; return { words: w.map((text, i) => { const start = from + i * each; tone(sung, 67 + (i * 5) % 7, start, start + each * 0.9, 0.2); return { text, start, end: start + each * 0.9 }; }) }; });
  for (let c = 0; c < 2; c++) { const x = song.getChannelData(c), v = sung.getChannelData(c); for (let i = 0; i < x.length; i++) x[i] += v[i]; }
  const wav = await makeFile([{ channels: [song.getChannelData(0), song.getChannelData(1)], gain: 1 }], { scale: 1, sampleRate: RATE, kind: 'wav' });
  const packed = voice ? await packVoice(sung) : null;
  const data = {
    version: 1, title: 'Made-up song', seconds: SECONDS, shift: 0, simple: false, per: 4, speed: 1, view: 'bars', fixed: [], anchors: [], beats: Array.from({ length: SECONDS * 2 }, (_, i) => i / 2), audioType: 'audio/wav',
    keys: [{ time: 0, key: { tonic: 0, mode: 'maj' } }, { time: 32, key: { tonic: 2, mode: 'maj' } }], chords: BARS.map(([root, kind], b) => ({ start: b * 2, end: b * 2 + 2, root, type: type[kind], bass: null })),
    words: words ? lines.map((l) => ({ words: l.words.map((w) => [w.text, w.start, w.end, 1]) })) : [], heardWords: [], wordsLang: 'en', ...(packed ? { voice: { gain: packed.gain, rate: packed.rate } } : {}),
  };
  return new File([projectBlob({ kind: 'chord-finder', data }, wav, packed && packed.blob)], 'made-up.omt');
}
export function giveSong(input, file) { const d = new DataTransfer(); d.items.add(file); input.files = d.files; input.dispatchEvent(new Event('change', { bubbles: true })); }
