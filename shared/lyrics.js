/* shared/lyrics.js: hears the words of a song on the device, with Whisper base
 * (OpenAI, MIT; ./vendor/whisper/) run by ONNX Runtime (MIT; ./vendor/onnxruntime/).
 * Nothing is uploaded. Sung words are hard: expect about one in three to be
 * wrong, so always let the person check and change them.
 *
 *   canHearWords()  false where the browser is too old for it
 *   HEAR_SIZE       how much it downloads the first time, in MB
 *   await hearWords(buffer, { onDownload(0..1), onProgress(0..1), signal }) -> { lines, lang }
 *     buffer: an AudioBuffer; the vocals alone (shared/stems.js) are heard
 *       much better than the whole song
 *     lines: [{ words: [{ text, start, end }] }], seconds; [] when nobody sings
 *     lang: the language it heard ('en', 'es', 'it', ...), or null
 *     onDownload: the model and the engine, the first time; then the browser
 *       keeps them (sw.js MODEL_CACHE) and it is called with 1 at once
 *     Rejects with Error('cancelled'), Error('download') when the files can't
 *     be fetched, or the engine's own message when it can't run.
 *
 * It listens only where somebody sings, up to 28 s at a time, and finds when
 * each word is sung from where the model looked while writing it.
 */
import { toLines } from './lyrics-rules.js';
import { canUseModel } from './chord-model.js';
import { download } from './stems.js';

const FILES = [
  ['onnxruntime/ort-wasm-simd-threaded.wasm', 14848852],
  ['whisper/encoder.onnx', 23159167],
  ['whisper/decoder.onnx', 53712708],
  ['whisper/tokens.json', 546698],
];
export const HEAR_SIZE = 77;
export const canHearWords = canUseModel;

export async function hearWords(buffer, { onDownload, onProgress, signal } = {}) {
  const [wasm, encoder, decoder, tokens] = await download(FILES, onDownload, signal);
  if (signal && signal.aborted) throw new Error('cancelled');
  const samples = buffer.getChannelData(0).slice();
  for (let c = 1; c < buffer.numberOfChannels; c++) { const x = buffer.getChannelData(c); for (let i = 0; i < samples.length; i++) samples[i] += x[i]; }
  if (buffer.numberOfChannels > 1) for (let i = 0; i < samples.length; i++) samples[i] /= buffer.numberOfChannels;
  const w = new Worker(new URL('./lyrics-worker.js', import.meta.url), { type: 'module' });
  try {
    const { words, lang } = await new Promise((resolve, reject) => {
      if (signal) signal.addEventListener('abort', () => reject(new Error('cancelled')));
      w.onmessage = ({ data }) => { if (data.error) reject(new Error(data.error)); else if (data.words) resolve(data); else if (onProgress) onProgress(data.progress); };
      w.onerror = (e) => reject(new Error(e.message || 'worker'));
      w.postMessage({ wasm, encoder, decoder, tokens, samples, rate: buffer.sampleRate }, [wasm, encoder, decoder, tokens, samples.buffer]);
    });
    return { lines: toLines(words), lang };
  } finally { w.terminate(); }
}
