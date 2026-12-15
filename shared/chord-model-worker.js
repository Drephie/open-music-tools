/* shared/chord-model-worker.js: the background workers of shared/chord-model.js
 * (a module worker). One message at a time:
 *   { setup: { wasm: ArrayBuffer } }          the engine's file (ONNX Runtime)
 *   { id, notes: Float32Array at 22050 Hz }   -> { id, progress } .., { id, frames, data }  (shared/cqt.js)
 *   { id, run: { model, bytes?, data, frames } } -> { id, probs }  one model on one piece of the song
 *   anything going wrong                      -> { id, error }
 */
import * as ort from './vendor/onnxruntime/ort.wasm.min.mjs';
import { cqt, estimateTuning, BINS } from './cqt.js';

ort.env.wasm.numThreads = 1; // threads need headers GitHub Pages can't send: several workers instead
ort.env.wasm.wasmPaths = new URL('./vendor/onnxruntime/', import.meta.url).href;
const sessions = new Map();

self.onmessage = async ({ data: m }) => {
  if (m.setup) { ort.env.wasm.wasmBinary = m.setup.wasm; return; }
  try {
    if (m.notes) {
      const r = cqt(m.notes, estimateTuning(m.notes), (progress) => self.postMessage({ id: m.id, progress }));
      self.postMessage({ id: m.id, frames: r.frames, data: r.data }, [r.data.buffer]);
    } else if (m.run) {
      const { model, bytes, data, frames } = m.run;
      if (!sessions.has(model)) sessions.set(model, ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] }));
      const out = await (await sessions.get(model)).run({ cqt: new ort.Tensor('float32', data, [1, frames, BINS]) });
      const probs = out.probs.data.slice();
      out.probs.dispose();
      self.postMessage({ id: m.id, probs }, [probs.buffer]);
    }
  } catch (e) { self.postMessage({ id: m.id, error: String((e && e.message) || e) }); }
};
