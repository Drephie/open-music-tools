/* shared/chord-model.js: hears the chords and the beats of a song on the device: the chords with
 * lv-chordia's five small models (Jiang, Chen, Li and Xia, ISMIR 2019; MIT;
 * ./vendor/lv-chordia/), the beats with Beat This!'s small model (Foscarin,
 * Schlüter and Widmer, ISMIR 2024; MIT; ./vendor/beat-this/), run by ONNX Runtime (MIT; ./vendor/onnxruntime/).
 * Nothing is uploaded. Turning the numbers into chords: shared/chords.js.
 *
 *   canUseModel()  false where the browser is too old for it
 *   await hearChords(samples, { onDownload(0..1), onProgress(0..1), signal, workers }) -> heard
 *     samples: mono 44100 Hz (shared/analysis.js toMono)
 *     onDownload: the models and the engine, about 24 MB (9 packed), the first time, then
 *       kept by the browser (sw.js MODEL_CACHE) and called with 1 at once
 *     signal: an AbortSignal; stops the work (rejects with Error('cancelled'))
 *     heard: { hop (s per frame), frames, probs: [Float32Array(frames * OUTPUTS) per model], beats, chords }
 *       beats: the beats in seconds (shared/beat-rules.js), [] or a few when there are none
 *       chords: readHeard's answer (./chords.js), not yet put on the beats
 *     Rejects with Error('download') when the files can't be fetched, and
 *     with the engine's own message when it can't run.
 *   MODELS (5), OUTPUTS: 100 numbers per frame, each group adding up to 1:
 *     0      no chord
 *     1..72  triad: maj, min, sus4, sus2, dim, aug, 12 roots each (C first)
 *     73..85 bass: none, then C..B
 *     86..89 7th: none, 7, b7, bb7
 *     90..93 9th: none, 9, #9, b9
 *     94..96 11th: none, 11, #11
 *     97..99 13th: none, 13, b13
 *
 * The song is read in pieces of PIECE frames (about 23 s, as in the models'
 * training) with some sound before and after each, so a long song never needs
 * much memory. Each worker takes the next piece when it is free, of a model it
 * has open already when it can: opening one costs time and memory, the beat
 * model most, so only some workers open that. The workers are closed at the end.
 *
 * A game is played while this works (chord-finder/snake.js), so everything long
 * runs in the workers, and they leave two of a computer's cores alone: one for
 * the page and the browser's drawing, one for ./analysis-worker.js next to them.
 */
import { FRAME_SECONDS, BINS } from './cqt.js';
import { beatPieces, beatPiece, joinBeatPieces, pickBeats } from './beat-rules.js';
import { download } from './model-files.js';

export const MODELS = 5, OUTPUTS = 100;
const PIECE = 1000, AROUND = 100;
const BEAT_SHARE = 0.4; // of the models' work, the beats'
const FILES = [['onnxruntime/ort-wasm-simd-threaded.wasm', 14848852], ...Array.from({ length: MODELS }, (_, i) => [`lv-chordia/chords-${i + 1}.onnx`, 958747]), ['beat-this/beats.onnx', 4720195]];

export const canUseModel = () => typeof Worker !== 'undefined' && typeof WebAssembly === 'object'
  // SIMD (2021 and later), which the engine needs: a tiny module with one SIMD instruction.
  && WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]));

// Phones get two workers (less memory and heat), computers up to four.
function workerCount() {
  const cores = navigator.hardwareConcurrency || 2;
  const phone = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  return Math.max(1, Math.min(phone ? 2 : 4, cores - 2));
}

export async function hearChords(samples, { onDownload, onProgress, signal, workers = workerCount() } = {}) {
  const [wasm, ...models] = await download(FILES, onDownload, signal);
  if (signal && signal.aborted) throw new Error('cancelled');
  let nextId = 1, fail;
  const waiting = new Map(), pool = [];
  const stopped = new Promise((_, reject) => { fail = reject; });
  stopped.catch(() => {});
  const abort = () => fail(new Error('cancelled'));
  if (signal) signal.addEventListener('abort', abort);
  const open = () => {
    const w = new Worker(new URL('./chord-model-worker.js', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }) => {
      const job = waiting.get(data.id);
      if (!job) return;
      if (data.progress !== undefined) { if (job.onProgress) job.onProgress(data.progress); return; }
      waiting.delete(data.id);
      if (data.error) job.reject(new Error(data.error)); else job.resolve(data);
    };
    w.onerror = (e) => fail(new Error(e.message || 'worker'));
    w.postMessage({ setup: { wasm } });
    pool.push({ w, has: new Set() });
  };
  const ask = (w, message, transfer, progress) => Promise.race([stopped, new Promise((resolve, reject) => {
    const id = nextId++;
    waiting.set(id, { resolve, reject, onProgress: progress });
    w.postMessage({ id, ...message }, transfer);
  })]);
  const NOTES = 0.06; // the share of the bar for finding the notes
  const tell = (p) => { if (onProgress) onProgress(p); };
  try {
    open();
    const notes = samples.slice();
    const { frames, data, mel, melFrames } = await ask(pool[0].w, { notes }, [notes.buffer], (p) => tell(p * NOTES));
    const pieces = [];
    for (let a = 0; a < frames;) { let b = Math.min(frames, a + PIECE); if (frames - b < PIECE / 2) b = frames; pieces.push([a, b]); a = b; }
    const probs = Array.from({ length: MODELS }, () => new Float32Array(frames * OUTPUTS));
    const todo = pieces.flatMap((piece) => probs.map((_, model) => ({ piece, model })));
    // The beats first, on about their share of the workers: with fewer, longer pieces they would hold up the end.
    const starts = beatPieces(melFrames), beatParts = [], BEAT_WORK = 1.6; // what a frame of them costs, against a chord model's
    todo.unshift(...starts.map((start) => ({ start, model: MODELS })));
    const all = frames * MODELS + starts.length * PIECE * BEAT_WORK;
    while (pool.length < Math.min(workers, todo.length)) open();
    const opened = new Set(), forBeats = Math.ceil(pool.length * BEAT_SHARE);
    const take = (has, nth) => {
      const first = (test) => { const i = todo.findIndex(test); return i < 0 ? null : todo.splice(i, 1)[0]; };
      const chords = (test) => first(({ model }) => model !== MODELS && test(model));
      return (nth < forBeats && first(({ model }) => model === MODELS)) || chords((m) => has.has(m)) || chords((m) => !opened.has(m)) || chords(() => true) || first(() => true);
    };
    let done = 0;
    await Promise.all(pool.map(async ({ w, has }, nth) => {
      for (let job = take(has, nth); job; job = take(has, nth)) {
        opened.add(job.model);
        const bytes = has.has(job.model) ? undefined : models[job.model];
        has.add(job.model);
        if (job.model === MODELS) {
          const part = beatPiece(mel, melFrames, job.start);
          beatParts.push({ start: job.start, out: (await ask(w, { beat: { model: MODELS, data: part, bytes } }, [part.buffer])).line });
          done += PIECE * BEAT_WORK;
          tell(NOTES + (1 - NOTES) * (done / all));
          continue;
        }
        const [a, b] = job.piece, from = Math.max(0, a - AROUND), to = Math.min(frames, b + AROUND);
        const part = data.slice(from * BINS, to * BINS);
        const run = { model: job.model, data: part, frames: to - from, bytes };
        const out = await ask(w, { run }, [part.buffer]);
        probs[job.model].set(out.probs.subarray((a - from) * OUTPUTS, (b - from) * OUTPUTS), a * OUTPUTS);
        done += b - a;
        tell(NOTES + (1 - NOTES) * (done / all));
      }
    }));
    const read = await ask(pool[0].w, { read: { heard: { hop: FRAME_SECONDS, frames, probs }, seconds: samples.length / 44100 } }, probs.map((p) => p.buffer));
    return { hop: FRAME_SECONDS, frames, probs: read.probs, chords: read.chords, beats: pickBeats(joinBeatPieces(melFrames, beatParts)) };
  } finally {
    if (signal) signal.removeEventListener('abort', abort);
    for (const { w } of pool) w.terminate();
  }
}
