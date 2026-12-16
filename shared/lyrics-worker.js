/* shared/lyrics-worker.js: the background worker of shared/lyrics.js (a module worker).
 *   { wasm, encoder, decoder, tokens, shape, samples, rate }  one message: the files' bytes, the model's shape (lyrics.js), the voice (mono) and its sample rate
 *   -> { progress: 0..1 } as it goes, then { words, lang } or { error }
 */
import { resample } from './stems-rules.js';
import { RATE, findSinging, toMel, loopLength, wordStarts, afterGaps, joinTokens } from './lyrics-rules.js';

const START = 50258, END = 50257, WRITE = 50359, NO_TIMES = 50363, SPACE = 220;
const WIDTH = 64, SOUND = 1500;
const MOST = 220, LEAST_SURE = -1.3;

self.onmessage = async ({ data: m }) => {
  try {
    const x = m.rate === RATE ? m.samples : resample(m.samples, m.rate, RATE);
    const { pieces, voiced, sounds } = findSinging(x);
    if (!pieces.length) { self.postMessage({ words: [], lang: null }); return; }
    const ort = await import('./vendor/onnxruntime/ort.wasm.min.mjs');
    ort.env.wasm.numThreads = 1; // threads need headers GitHub Pages can't send
    ort.env.wasm.wasmPaths = new URL('./vendor/onnxruntime/', import.meta.url).href;
    ort.env.wasm.wasmBinary = m.wasm;
    const { layers: LAYERS, heads: HEADS, late: LATE } = m.shape; // late: the model looks at a word this long before it is sung (measured: shared/vendor/whisper/README.md)
    const { tokens, suppress, heads, languages } = JSON.parse(new TextDecoder().decode(m.tokens));
    const options = { executionProviders: ['wasm'], enableCpuMemArena: false, enableMemPattern: false };
    const sung = pieces.reduce((n, [a, b]) => n + b - a, 0);
    let done = 0;
    const tell = (share) => { done += share; self.postMessage({ progress: Math.min(1, done) }); };

    // 1. What each piece sounds like.
    let encoder = await ort.InferenceSession.create(m.encoder, options);
    const heard = [];
    for (const [a, b] of pieces) {
      const mel = toMel(x.subarray(Math.round(a * RATE), Math.round(b * RATE)));
      heard.push((await encoder.run({ input_features: new ort.Tensor('float32', mel, [1, 80, 3000]) })).last_hidden_state);
      tell(0.5 / pieces.length);
    }
    await encoder.release(); encoder = null;

    // 2. The language: what most of the singing sounds like.
    const decoder = await ort.InferenceSession.create(m.decoder, options);
    const ints = (list) => new ort.Tensor('int64', BigInt64Array.from(list, BigInt), [1, list.length]);
    const empty = () => new ort.Tensor('float32', new Float32Array(0), [1, HEADS, 0, WIDTH]);
    const step = async (sound, ids, past) => {
      const feeds = { input_ids: ints(ids), encoder_hidden_states: sound, use_cache_branch: new ort.Tensor('bool', [!!past], [1]) };
      for (let l = 0; l < LAYERS; l++) for (const part of ['decoder.key', 'decoder.value', 'encoder.key', 'encoder.value']) feeds[`past_key_values.${l}.${part}`] = past ? past[`${l}.${part}`] : empty();
      const out = await decoder.run(feeds), next = {};
      // The sound's own part never changes: the first one is kept.
      for (let l = 0; l < LAYERS; l++) for (const part of ['decoder.key', 'decoder.value', 'encoder.key', 'encoder.value']) next[`${l}.${part}`] = past && part.startsWith('encoder') ? past[`${l}.${part}`] : out[`present.${l}.${part}`];
      const size = out.logits.dims[2];
      return { past: next, logits: out.logits.data.subarray((ids.length - 1) * size), looks: (m.shape.looks || heads).map(([l, h]) => { const t = out[`cross_attentions.${l}`], rows = t.dims[2], cols = t.dims[3], from = (h * rows + rows - 1) * cols; return t.data.slice(from, from + cols); }) };
    };
    const votes = {};
    for (let k = 0; k < pieces.length; k++) {
      const { logits } = await step(heard[k], [START], null), names = Object.keys(languages);
      const top = Math.max(...names.map((n) => logits[languages[n]])), odds = names.map((n) => Math.exp(logits[languages[n]] - top)), all = odds.reduce((p, q) => p + q, 0);
      names.forEach((n, i) => { votes[n] = (votes[n] || 0) + odds[i] / all * (pieces[k][1] - pieces[k][0]); });
    }
    const lang = Object.keys(votes).reduce((a, b) => (votes[b] > votes[a] ? b : a));

    // 3. The words, always the likeliest next one, and when each was sung.
    const words = [], never = new Set(suppress);
    for (let k = 0; k < pieces.length; k++) {
      const [a, b] = pieces[k], cap = Math.min(MOST, Math.round(8 + (b - a) * 9));
      let ids = [START, languages[lang], WRITE, NO_TIMES], past = null, list = [], looks = [], sure = 0;
      for (;;) {
        const out = await step(heard[k], ids, past), z = out.logits;
        past = out.past;
        let best = -1, sum = 0;
        for (let i = 0; i < START; i++) if (!never.has(i) && (list.length || (i !== SPACE && i !== END)) && (best < 0 || z[i] > z[best])) best = i;
        for (let i = 0; i < START; i++) sum += Math.exp(z[i] - z[best]);
        sure -= Math.log(sum);
        looks.push(out.looks);
        if (best === END || list.length >= cap) break;
        list.push(best);
        const loop = loopLength(list);
        if (loop) { list = list.slice(0, -loop * 4); looks = looks.slice(0, list.length + 1); break; } // going round in circles: twice is enough
        ids = [best];
      }
      tell(0.5 * (b - a) / sung);
      if (!list.length || sure / (list.length + 1) < LEAST_SURE) continue;
      const frames = Math.min(SOUND, Math.max(1, Math.round((b - a) * 50))), said = list.map((i) => tokens[i]);
      const starts = afterGaps(said, wordStarts(looks, frames), frames, (f) => sounds(a + f * 0.02), Math.round(LATE * 50)).map((f) => a + f * 0.02 + LATE);
      joinTokens(said, starts).forEach((w, i) => words.push({ text: w.text, start: w.start, end: Math.max(w.start + 0.05, voiced(w.start, Math.max(w.start + 0.05, w.end))), breath: i === 0 }));
    }
    self.postMessage({ words, lang });
  } catch (e) { self.postMessage({ error: String((e && e.message) || e) }); }
};
