/* shared/lyrics.js: hears the words of a song on the device, with Whisper
 * (OpenAI, MIT; base or small, ./vendor/whisper/) run by ONNX Runtime (MIT; ./vendor/onnxruntime/).
 * Nothing is uploaded. Sung words are hard: expect a quarter to a half
 * of them to be wrong (./vendor/whisper/README.md), so always let the person check and change them.
 *
 *   canHearWords()  false where the browser is too old for it
 *   wordFiles(model)  the files it needs, for fetchAhead (./model-files.js)
 *   await hearWords(buffer, { model, onDownload(0..1), onProgress(0..1), signal }) -> { lines, lang, sound }
 *     buffer: an AudioBuffer; the vocals alone (shared/stems.js) are heard
 *       much better than the whole song
 *     model: 'usual', or 'big' (Whisper small): more words right, but a big
 *       download, slower, and it needs a computer's memory
 *     lines: [{ words: [{ text, start, end }] }], seconds; [] when nobody sings
 *     lang: the language it heard ('en', 'es', 'it', ...), or null
 *     sound: what placeWords needs (some 30 MB a song, so only kept while it is open), and
 *       sound.attacks: [[time, strength]], where the voice attacks a syllable; null when nobody sings
 *     onDownload: the model and the engine, the first time; then the browser
 *       keeps them (sw.js MODEL_CACHE) and it is called with 1 at once
 *     Rejects with Error('cancelled'), Error('download') when the files can't
 *     be fetched, or the engine's own message when it can't run.
 *
 *   await placeWords(lines, sound, { onProgress(0..1), signal }) -> lines | null
 *     the person's own words, put exactly where they are sung: the model reads them along
 *     with the voice. lines: with about the right times already and known: true on the words
 *     that were heard (chord-finder/words.js matchText); it needs some of those to hold on
 *     to. Words with unsung: true (no time in the recording) are left as they are.
 *     null when it found no way. Rejects like hearWords.
 *
 * It listens only where somebody sings, up to 28 s at a time, and finds when
 * each word is sung from where the model looked while writing it.
 */
import { toLines } from './lyrics-rules.js';
import { canUseModel } from './chord-model.js';
import { download } from './model-files.js';

const ENGINE = ['onnxruntime/ort-wasm-simd-threaded.wasm', 14848852], TOKENS = ['whisper/tokens.json', 546698];
// layers, heads: the decoder's shape; looks: the parts of it that follow the
// sound (none given: those in tokens.json); late: how long before a word is sung it looks at it.
const MODELS = {
  usual: { encoder: ['whisper/encoder.onnx', 23159167], decoder: [['whisper/decoder.onnx', 53712708]], shape: { layers: 6, heads: 8, looks: null, late: 0.14 } },
  // One file would be over GitHub's 100 MB, so the decoder comes in two halves.
  big: { encoder: ['whisper/small-encoder.onnx', 92240498], decoder: [['whisper/small-decoder-1.onnx', 78397875], ['whisper/small-decoder-2.onnx', 78397875]],
    shape: { layers: 12, heads: 12, looks: [[5, 3], [5, 9], [8, 0], [8, 4], [8, 7], [8, 8], [9, 0], [9, 7], [9, 9], [10, 5]], late: 0.12 } },
};
const filesOf = ({ encoder, decoder }) => [ENGINE, TOKENS, encoder, ...decoder];
export const canHearWords = canUseModel;
export const wordFiles = (model = 'usual') => filesOf(MODELS[model]);

function inWorker(message, send, { onProgress, signal }) {
  const w = new Worker(new URL('./lyrics-worker.js', import.meta.url), { type: 'module' });
  return new Promise((resolve, reject) => {
    if (signal) signal.addEventListener('abort', () => reject(new Error('cancelled')));
    w.onmessage = ({ data }) => { if (data.error) reject(new Error(data.error)); else if (data.progress === undefined) resolve(data); else if (onProgress) onProgress(data.progress); };
    w.onerror = (e) => reject(new Error(e.message || 'worker'));
    w.postMessage(message, send);
  }).finally(() => w.terminate());
}
const whole = (parts) => (parts.length > 1 ? new Blob(parts).arrayBuffer() : parts[0]);
const check = (signal) => { if (signal && signal.aborted) throw new Error('cancelled'); };

export async function hearWords(buffer, { model = 'usual', onDownload, onProgress, signal } = {}) {
  const { shape } = MODELS[model], [wasm, tokens, encoder, ...parts] = await download(filesOf(MODELS[model]), onDownload, signal), decoder = await whole(parts);
  check(signal);
  const samples = buffer.getChannelData(0).slice();
  for (let c = 1; c < buffer.numberOfChannels; c++) { const x = buffer.getChannelData(c); for (let i = 0; i < samples.length; i++) samples[i] += x[i]; }
  if (buffer.numberOfChannels > 1) for (let i = 0; i < samples.length; i++) samples[i] /= buffer.numberOfChannels;
  const { words, lang, sound } = await inWorker({ wasm, encoder, decoder, tokens, shape, samples, rate: buffer.sampleRate }, [wasm, encoder, decoder, tokens, samples.buffer], { onProgress, signal });
  return { lines: toLines(words), lang, sound: sound && { ...sound, model } };
}

export async function placeWords(lines, sound, { onProgress, signal } = {}) {
  const { shape, decoder: files } = MODELS[sound.model], [wasm, tokens, ...parts] = await download([ENGINE, TOKENS, ...files], null, signal), decoder = await whole(parts);
  check(signal);
  const sing = (l) => l.words.filter((w) => !w.unsung), sung = lines.filter((l) => sing(l).length), words = sung.flatMap((l) => sing(l).map(({ text, start, known }) => ({ text, start, known: !!known })));
  const { times } = await inWorker({ wasm, decoder, tokens, shape, sound, words, lines: sung.map((l) => sing(l).length) }, [wasm, decoder, tokens], { onProgress, signal });
  if (!times) return null;
  let k = 0;
  return lines.map((l) => ({ ...l, words: l.words.map((w) => { if (w.unsung) return w; const [start, end] = times[k++]; return { text: w.text, start, end, known: true }; }) }));
}
