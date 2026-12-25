/* shared/stems.js: splits a song into its vocals and everything else, on the
 * device, with SC-Former Small (Roman Solovyev's Music-Source-Separation-
 * Training, MIT; ./vendor/sc-former/) run by ONNX Runtime (MIT;
 * ./vendor/onnxruntime/). Nothing is uploaded.
 *
 *   canSplit()  false where the browser is too old for it
 *   await splitIsHere()  true when the model is already on the device: no download
 *   await canSplitBest()  true where quality 'best' can run (below)
 *   await splitFiles()  the files it needs here, for fetchAhead (./model-files.js)
 *   await splitSong(buffer, { onDownload(0..1), onStart(), onProgress(0..1), signal, engine, quality }) -> { vocals, instrumental, engine, quality }
 *     buffer: the song, an AudioBuffer (shared/analysis.js decodeFile)
 *     vocals, instrumental: AudioBuffers, stereo, the song's length and sample
 *       rate. The instrumental is the song without the vocals, with the music that
 *       was hidden under the voice made up for (refill in ./stems-rules.js), so
 *       the two together are very slightly louder than the song in places: to
 *       hear both, play the song itself.
 *     onDownload: the model and the engine, the first time; then the browser
 *       keeps them (sw.js MODEL_CACHE) and it is called with 1 at once
 *     onStart: everything is ready and the first piece begins (again, when the
 *       processor has to take over)
 *     signal: an AbortSignal; stops the work (rejects with Error('cancelled'))
 *     engine: 'webgpu' (the graphics chip, many times faster) or 'wasm' (the
 *       processor: every browser); leave it out and the best one that works is used
 *     quality: leave it out for the plain vocals (what joinVoice and ./voice-file.js
 *       count on). 'quick' and 'best' also set the levels of both parts (./stems-levels.js:
 *       fuller highs in the voice, fuller middle and highs in the music), so the song
 *       minus the voice is no longer the instrumental. 'best' is a cleaner and slower
 *       model too (BS PolarFormer, MIT; ./vendor/bs-polarformer/). It needs a graphics
 *       chip that counts in half precision; when it can't run, 'quick' is done instead
 *       (the answer's quality says which).
 *     Rejects with Error('download') when the files can't be fetched, and with
 *     the engine's own message when it can't run.
 *   joinVoice(buffer, vocals, { signal }) -> { vocals, instrumental, done }
 *     when the vocals are known already (a project file: ./voice-file.js): the
 *     instrumental at once, with no model and nothing to fetch. done: a Promise,
 *     when the music hidden under the voice is made up for too (some seconds
 *     later, in the same AudioBuffer). It rejects when signal is aborted or it
 *     can't be done; the instrumental works all the same.
 *
 * The song is read in pieces of 8 s that fade into each other. A song at 44100 Hz
 * needs no memory but its own sound and the two parts; at another rate, about
 * twice that, for the copies at the model's rate. The worker is closed at the end.
 */
import { RATE, PIECE, pieces, fade } from './stems-rules.js';
import { canUseModel } from './chord-model.js';
import { download, isHere } from './model-files.js';

const MODEL = ['sc-former/vocals.onnx', 32275043];
const BEST = ['bs-polarformer/vocals.onnx', 53524313];
const ENGINES = {
  webgpu: ['onnxruntime/ort-wasm-simd-threaded.asyncify.wasm', 28747738],
  wasm: ['onnxruntime/ort-wasm-simd-threaded.wasm', 14848852],
};
export const canSplit = canUseModel;
let used = false;
export const splitIsHere = async () => used || (canSplit() && await isHere(MODEL));

export const splitFiles = async () => [ENGINES[await bestEngine()], MODEL];

export async function canSplitBest() {
  try { const chip = canSplit() && navigator.gpu && await navigator.gpu.requestAdapter(); return !!chip && chip.features.has('shader-f16'); } catch { return false; }
}

async function bestEngine() {
  try { return navigator.gpu && await navigator.gpu.requestAdapter() ? 'webgpu' : 'wasm'; } catch { return 'wasm'; }
}

export async function splitSong(buffer, options = {}) {
  if (options.quality === 'best') {
    try {
      if (await canSplitBest()) return await split(buffer, { ...options, engine: 'webgpu' });
    } catch (e) {
      if (e.message === 'cancelled' || e.message === 'download') throw e;
      console.warn('stems, the best model:', e.message);
    }
    return splitSong(buffer, { ...options, quality: 'quick' });
  }
  const engine = options.engine || await bestEngine();
  try { return await split(buffer, { ...options, engine }); } catch (e) {
    // A graphics chip that can't do it after all: the processor can.
    if (options.engine || engine === 'wasm' || e.message === 'cancelled' || e.message === 'download') throw e;
    console.warn('stems on the graphics chip:', e.message);
    return split(buffer, { ...options, engine: 'wasm' });
  }
}

async function split(buffer, { onDownload, onStart, onProgress, signal, engine, quality }) {
  const [wasm, model] = await download([ENGINES[engine], quality === 'best' ? BEST : MODEL], onDownload, signal);
  const cancelled = () => { if (signal && signal.aborted) throw new Error('cancelled'); };
  cancelled();
  const { w, ask, stopped, isReady, close } = openWorker(signal);
  const tell = (p) => { if (onProgress) onProgress(p); };
  try {
    w.postMessage({ setup: { engine, wasm, model, quality } }, [wasm, model]);
    await Promise.race([stopped, isReady]);
    if (quality !== 'best') used = true;
    const rate = buffer.sampleRate, sides = [0, Math.min(1, buffer.numberOfChannels - 1)];
    const same = rate === RATE; // no copies needed: the parts are put together in place
    const change = async (x, from, to) => (await ask({ resample: x, from, to }, [x.buffer])).out;
    const song = [];
    for (const side of sides) { const x = buffer.getChannelData(side); song.push(same ? x : await change(x.slice(), rate, RATE)); }
    const make = () => new AudioBuffer({ numberOfChannels: 2, length: buffer.length, sampleRate: rate });
    const vocals = make(), instrumental = make();
    const total = song[0].length, starts = pieces(total);
    const both = (part) => [0, 1].map((side) => (same ? part.getChannelData(side) : new Float32Array(total)));
    const sung = both(vocals), extra = both(instrumental);
    if (onStart) onStart();
    for (let k = 0; k < starts.length; k++) {
      const at = starts[k], end = Math.min(total, at + PIECE);
      const [left, right] = song.map((x) => { const part = new Float32Array(PIECE); part.set(x.subarray(at, end)); return part; });
      // Nothing to hear, nothing to split.
      if (left.some((v) => Math.abs(v) > 1e-4) || right.some((v) => Math.abs(v) > 1e-4)) {
        const out = await ask({ left, right }, [left.buffer, right.buffer]), gain = fade(at, total);
        const add = (x, to) => { for (let i = at; i < end; i++) to[i] += x[i - at] * gain[i - at]; };
        add(out.left, sung[0]); add(out.right, sung[1]); add(out.more[0], extra[0]); add(out.more[1], extra[1]);
      }
      // Up to the next piece it is ready: the music is the song without the voice. Done as it goes,
      // not all at the end, so the page never stops for long (a game may be played meanwhile).
      if (same) for (const side of [0, 1]) for (let i = at, ready = starts[k + 1] ?? total; i < ready; i++) extra[side][i] += song[side][i] - sung[side][i];
      tell((k + 1) / starts.length);
    }
    cancelled();
    if (!same) for (const side of [0, 1]) {
      const whole = buffer.getChannelData(sides[side]), v = vocals.getChannelData(side), rest = instrumental.getChannelData(side);
      const voice = await change(sung[side], RATE, rate), more = await change(extra[side], RATE, rate);
      v.set(voice.subarray(0, Math.min(voice.length, v.length)));
      rest.set(more.subarray(0, Math.min(more.length, rest.length)));
      for (let i = 0; i < rest.length; i++) rest[i] += whole[i] - v[i];
    }
    return { vocals, instrumental, engine, quality };
  } finally {
    close();
  }
}

export function joinVoice(buffer, vocals, { signal } = {}) {
  const sides = [0, Math.min(1, buffer.numberOfChannels - 1)], instrumental = new AudioBuffer({ numberOfChannels: 2, length: buffer.length, sampleRate: buffer.sampleRate });
  for (const side of [0, 1]) {
    const whole = buffer.getChannelData(sides[side]), v = vocals.getChannelData(side), rest = instrumental.getChannelData(side);
    for (let i = 0; i < rest.length; i++) rest[i] = whole[i] - v[i];
  }
  return { vocals, instrumental, done: fillIn(buffer, vocals, instrumental, sides, signal) };
}
async function fillIn(buffer, vocals, instrumental, sides, signal) {
  const { ask, close } = openWorker(signal);
  try {
    const rate = buffer.sampleRate, same = rate === RATE;
    const at44 = async (x) => (same ? x : (await ask({ resample: x.slice(), from: rate, to: RATE })).out);
    const song = [], voice = [];
    for (const side of [0, 1]) { song.push(await at44(buffer.getChannelData(sides[side]))); voice.push(await at44(vocals.getChannelData(side))); }
    const total = song[0].length, extra = [0, 1].map((side) => (same ? instrumental.getChannelData(side) : new Float32Array(total)));
    for (const at of pieces(total)) {
      const end = Math.min(total, at + PIECE), cut = (x) => { const part = new Float32Array(PIECE); part.set(x.subarray(at, end)); return part; };
      const sung = voice.map(cut);
      if (!sung.some((x) => x.some((v) => Math.abs(v) > 1e-4))) continue; // nothing was hidden here
      const [left, right] = song.map(cut), { more } = await ask({ left, right, voice: sung }, [left.buffer, right.buffer, ...sung.map((x) => x.buffer)]), gain = fade(at, total);
      for (const side of [0, 1]) for (let i = at; i < end; i++) extra[side][i] += more[side][i - at] * gain[i - at];
    }
    if (!same) for (const side of [0, 1]) {
      const { out } = await ask({ resample: extra[side], from: RATE, to: rate }, [extra[side].buffer]), rest = instrumental.getChannelData(side);
      for (let i = 0; i < Math.min(out.length, rest.length); i++) rest[i] += out[i];
    }
  } finally { close(); }
}

// A worker that answers one question at a time, until close() or the signal.
function openWorker(signal) {
  let nextId = 1, fail, ready;
  const waiting = new Map();
  const stopped = new Promise((_, reject) => { fail = reject; });
  stopped.catch(() => {});
  const abort = () => fail(new Error('cancelled'));
  if (signal) signal.addEventListener('abort', abort);
  const isReady = new Promise((resolve) => { ready = resolve; });
  const w = new Worker(new URL('./stems-worker.js', import.meta.url), { type: 'module' });
  w.onmessage = ({ data }) => {
    if (data.ready) { ready(); return; }
    const job = waiting.get(data.id);
    if (!job) { if (data.error) fail(new Error(data.error)); return; }
    waiting.delete(data.id);
    if (data.error) job.reject(new Error(data.error)); else job.resolve(data);
  };
  w.onerror = (e) => fail(new Error(e.message || 'worker'));
  const ask = (message, transfer) => Promise.race([stopped, new Promise((resolve, reject) => {
    const id = nextId++;
    waiting.set(id, { resolve, reject });
    w.postMessage({ id, ...message }, transfer);
  })]);
  const close = () => { if (signal) signal.removeEventListener('abort', abort); w.terminate(); };
  return { w, ask, stopped, isReady, close };
}
