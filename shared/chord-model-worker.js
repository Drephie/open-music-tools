/* shared/chord-model-worker.js: the background workers of shared/chord-model.js
 * (a module worker). One message at a time:
 *   { setup: { wasm: ArrayBuffer } }          the engine's file (ONNX Runtime)
 *   { id, notes: Float32Array at 44100 Hz }   -> { id, progress } .., { id, frames, data, mel, melFrames }  (shared/cqt.js, beat-rules.js)
 *   { id, run: { model, bytes?, data, frames } } -> { id, probs }  one model on one piece of the song
 *   { id, beat: { model, bytes?, data } }      -> { id, line }  the beat model on 30 s of the song
 *   { id, read: { heard: { hop, frames, probs }, seconds } } -> { id, chords, probs }  the chords in all of it (chords.js readHeard)
 *   anything going wrong                      -> { id, error }
 */
import * as ort from './vendor/onnxruntime/ort.wasm.min.mjs';
import { halve, cqt, estimateTuning, BINS } from './cqt.js';
import { beatMel, BEAT_BANDS, BEAT_FRAMES } from './beat-rules.js';
import { readHeard } from './chords.js';

ort.env.wasm.numThreads = 1; // threads need headers GitHub Pages can't send: several workers instead
ort.env.wasm.wasmPaths = new URL('./vendor/onnxruntime/', import.meta.url).href;
const sessions = new Map();

self.onmessage = async ({ data: m }) => {
  if (m.setup) { ort.env.wasm.wasmBinary = m.setup.wasm; return; }
  try {
    if (m.notes) {
      const sound = halve(m.notes), r = cqt(sound, estimateTuning(sound), (p) => self.postMessage({ id: m.id, progress: p * 0.8 }));
      const b = beatMel(sound, (p) => self.postMessage({ id: m.id, progress: 0.8 + p * 0.2 }));
      self.postMessage({ id: m.id, frames: r.frames, data: r.data, mel: b.data, melFrames: b.frames }, [r.data.buffer, b.data.buffer]);
    } else if (m.beat) {
      const { model, bytes, data } = m.beat;
      if (!sessions.has(model)) sessions.set(model, ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] }));
      const out = await (await sessions.get(model)).run({ mel: new ort.Tensor('float32', data, [1, BEAT_FRAMES, BEAT_BANDS]) });
      const line = out.beats.data.slice(0, BEAT_FRAMES); // the second line, the first beats, isn't used: bars.js finds them better from the chords
      out.beats.dispose();
      self.postMessage({ id: m.id, line }, [line.buffer]);
    } else if (m.run) {
      const { model, bytes, data, frames } = m.run;
      if (!sessions.has(model)) sessions.set(model, ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] }));
      const out = await (await sessions.get(model)).run({ cqt: new ort.Tensor('float32', data, [1, frames, BINS]) });
      const probs = out.probs.data.slice();
      out.probs.dispose();
      self.postMessage({ id: m.id, probs }, [probs.buffer]);
    } else if (m.read) {
      const { heard, seconds } = m.read;
      self.postMessage({ id: m.id, chords: readHeard({ heard, beats: [], seconds }), probs: heard.probs }, heard.probs.map((p) => p.buffer));
    }
  } catch (e) { self.postMessage({ id: m.id, error: String((e && e.message) || e) }); }
};
