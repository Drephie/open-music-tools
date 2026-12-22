/* shared/stems-worker.js: the background worker of shared/stems.js (a module
 * worker). One message at a time:
 *   { setup: { engine: 'webgpu' | 'wasm', wasm, model, quality } } -> { ready: true } or { error }
 *       quality: 'best' or 'quick' to set the levels of both parts, else the plain ones
 *   { id, resample: Float32Array, from, to }  -> { id, out }
 *   { id, left, right }  one piece of the song -> { id, left, right, more: [left, right] }
 *       its vocals, and what to add to the music left over (refill in stems-rules.js, or setLevels in stems-levels.js)
 *   { id, left, right, voice: [left, right] }  a piece whose vocals are known
 *       already -> { id, more }, with no model and no setup
 *   anything going wrong                       -> { id, error }
 *
 * The graphics chip also draws the page. The engine hands it a whole piece of the
 * song at once, some 260 batches, and every frame of the page then waits behind them
 * (up to 0.2 s, measured with Chord Snake). So this worker sleeps a moment after each
 * batch, about half the time a batch takes: the queue stays short, the page's
 * frames get in between, and the chip still has no time off, so it isn't slower.
 */
import { toSpectrum, toSound, refill, voiceMask, resample, SHAPES } from './stems-rules.js';
import { setLevels, readLevels } from './stems-levels.js';

let ort = null, session = null, shape = SHAPES.quick, levels = null;
let rest = 0, batches = 0, runs = 0; // rest: ms
const sleep = (() => {
  // A real sleep where the browser has one (memory that never leaves this worker), else it waits awake.
  try {
    const cell = new Int32Array(new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true }).buffer);
    Atomics.wait(cell, 0, 0, 0);
    return (ms) => Atomics.wait(cell, 0, 0, ms);
  } catch { return (ms) => { const end = performance.now() + ms; while (performance.now() < end); }; }
})();
function spaceOut() {
  const submit = GPUQueue.prototype.submit;
  GPUQueue.prototype.submit = function (list) { submit.call(this, list); batches++; if (rest) sleep(rest); };
}
async function runModel(feeds) {
  const began = performance.now();
  batches = 0;
  const { mask } = await session.run(feeds), keep = await mask.getData();
  // The first piece also builds the engine's programs: its time says nothing.
  if (batches && runs++) rest = Math.max(0.5, Math.min(12, (performance.now() - began) / batches * 0.5));
  return { mask, keep };
}
self.onmessage = async ({ data: m }) => {
  try {
    if (m.setup) {
      const { engine, wasm, model, quality } = m.setup;
      if (quality) {
        shape = SHAPES[quality];
        levels = readLevels((await import('./stems-levels-data.js')).LEVELS[quality]);
      }
      ort = await import(engine === 'webgpu' ? './vendor/onnxruntime/ort.webgpu.min.mjs' : './vendor/onnxruntime/ort.wasm.min.mjs');
      ort.env.wasm.numThreads = 1; // threads need headers GitHub Pages can't send
      ort.env.wasm.wasmPaths = new URL('./vendor/onnxruntime/', import.meta.url).href;
      ort.env.wasm.wasmBinary = wasm;
      if (engine === 'webgpu') { rest = 1; spaceOut(); }
      // Memory is given back after each step instead of kept: less of it on phones.
      session = await ort.InferenceSession.create(model, { executionProviders: [engine], enableCpuMemArena: false, enableMemPattern: false, logSeverityLevel: 3 });
      self.postMessage({ ready: true });
    } else if (m.resample) {
      const out = resample(m.resample, m.from, m.to);
      self.postMessage({ id: m.id, out }, [out.buffer]);
    } else if (m.voice) {
      const spec = toSpectrum(m.left, m.right), more = toSound(spec, refill(spec, voiceMask(spec, toSpectrum(...m.voice)), true));
      self.postMessage({ id: m.id, more }, [more[0].buffer, more[1].buffer]);
    } else {
      const spec = toSpectrum(m.left, m.right, shape), { bins, frames } = shape;
      const { mask, keep } = await runModel({ spec: new ort.Tensor('float32', spec, [1, 4, bins, frames]) });
      if (shape === SHAPES.best) for (let k = 0; k < 4; k++) keep.fill(0, k * bins * frames, k * bins * frames + frames); // nothing below hearing, as in the model
      const masks = levels ? setLevels(spec, keep, shape, levels) : { voice: keep, more: refill(spec, keep) };
      const [left, right] = toSound(spec, masks.voice, shape), more = toSound(spec, masks.more, shape);
      mask.dispose();
      self.postMessage({ id: m.id, left, right, more }, [left.buffer, right.buffer, more[0].buffer, more[1].buffer]);
    }
  } catch (e) { self.postMessage({ id: m.id, error: String((e && e.message) || e) }); }
};
