/* shared/stems-worker.js: the background worker of shared/stems.js (a module
 * worker). One message at a time:
 *   { setup: { engine: 'webgpu' | 'wasm', wasm, model } } -> { ready: true } or { error }
 *   { id, resample: Float32Array, from, to }  -> { id, out }
 *   { id, left, right }  one piece of the song -> { id, left, right, more: [left, right] }
 *       its vocals, and what to add to the music left over (refill in stems-rules.js)
 *   { id, left, right, voice: [left, right] }  a piece whose vocals are known
 *       already -> { id, more }, with no model and no setup
 *   anything going wrong                       -> { id, error }
 */
import { toSpectrum, toSound, refill, voiceMask, resample, BINS, FRAMES } from './stems-rules.js';

let ort = null, session = null;
self.onmessage = async ({ data: m }) => {
  try {
    if (m.setup) {
      const { engine, wasm, model } = m.setup;
      ort = await import(engine === 'webgpu' ? './vendor/onnxruntime/ort.webgpu.min.mjs' : './vendor/onnxruntime/ort.wasm.min.mjs');
      ort.env.wasm.numThreads = 1; // threads need headers GitHub Pages can't send
      ort.env.wasm.wasmPaths = new URL('./vendor/onnxruntime/', import.meta.url).href;
      ort.env.wasm.wasmBinary = wasm;
      // Memory is given back after each step instead of kept: less of it on phones.
      session = await ort.InferenceSession.create(model, { executionProviders: [engine], enableCpuMemArena: false, enableMemPattern: false });
      self.postMessage({ ready: true });
    } else if (m.resample) {
      const out = resample(m.resample, m.from, m.to);
      self.postMessage({ id: m.id, out }, [out.buffer]);
    } else if (m.voice) {
      const spec = toSpectrum(m.left, m.right), more = toSound(spec, refill(spec, voiceMask(spec, toSpectrum(...m.voice)), true));
      self.postMessage({ id: m.id, more }, [more[0].buffer, more[1].buffer]);
    } else {
      const spec = toSpectrum(m.left, m.right);
      const { mask } = await session.run({ spec: new ort.Tensor('float32', spec, [1, 4, BINS, FRAMES]) });
      const keep = await mask.getData();
      const [left, right] = toSound(spec, keep), more = toSound(spec, refill(spec, keep));
      mask.dispose();
      self.postMessage({ id: m.id, left, right, more }, [left.buffer, right.buffer, more[0].buffer, more[1].buffer]);
    }
  } catch (e) { self.postMessage({ id: m.id, error: String((e && e.message) || e) }); }
};
