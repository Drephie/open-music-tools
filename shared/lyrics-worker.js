/* shared/lyrics-worker.js: the background worker of shared/lyrics.js (a module worker).
 *   { wasm, encoder, decoder, tokens, shape, sides, rate }  one message: the files' bytes, the model's shape (lyrics.js), the voice ([left, right] or one) and its sample rate
 *   -> { progress: 0..1 } as it goes, then { words, lang, sound } or { error }
 *     sound: { pieces, states, on, attacks, lang }: what the model made of the voice, to read other words along with it:
 *   { wasm, decoder, tokens, shape, sound, words: [{ text, start, known }], lines: [words in each line] }
 *   -> { progress }, then { times: [[start, end]] | null } or { error }
 */
import { resample } from './stems-rules.js';
import { RATE, findSinging, singingFrom, toMel, attackCurve, pickAttacks, loopLength, wordStarts, afterGaps, joinTokens, toTokens, shareOut } from './lyrics-rules.js';

const START = 50258, END = 50257, WRITE = 50359, NO_TIMES = 50363, SPACE = 220;
const WIDTH = 64, SOUND = 1500;
const MOST = 220, LEAST_SURE = -1.3;

const PARTS = ['decoder.key', 'decoder.value', 'encoder.key', 'encoder.value'];
const options = { executionProviders: ['wasm'], enableCpuMemArena: false, enableMemPattern: false };
async function engine(wasm) {
  const ort = await import('./vendor/onnxruntime/ort.wasm.min.mjs');
  ort.env.wasm.numThreads = 1; // threads need headers GitHub Pages can't send
  ort.env.wasm.wasmPaths = new URL('./vendor/onnxruntime/', import.meta.url).href;
  ort.env.wasm.wasmBinary = wasm;
  return ort;
}

// The model reads the person's words along with the voice it has heard: where it
// looks at each one is when it is sung, also where it had understood another word.
const LONGEST = 440, UNLIKELY = -10;
async function readAlong(m) {
  const ort = await engine(m.wasm), { layers: LAYERS, heads: HEADS, late: LATE } = m.shape, { pieces, states, on, lang } = m.sound, { voiced, sounds } = singingFrom(on);
  const { tokens, heads, languages } = JSON.parse(new TextDecoder().decode(m.tokens)), follow = m.shape.looks || heads;
  const ids = new Map(tokens.map((t, i) => [t, i])), said = m.words.map((w) => toTokens(w.text, ids));
  const decoder = await ort.InferenceSession.create(m.decoder, options);
  let done = 0;
  const look = async (k, from, to) => {
    const list = [START, languages[lang], WRITE, NO_TIMES], ends = [0];
    for (let w = from; w < to && list.length + said[w].length < LONGEST; w++) { list.push(...said[w]); ends.push(list.length - 4); }
    const feeds = { input_ids: new ort.Tensor('int64', BigInt64Array.from(list, BigInt), [1, list.length]), encoder_hidden_states: new ort.Tensor('float32', states[k], [1, SOUND, states[k].length / SOUND]), use_cache_branch: new ort.Tensor('bool', [false], [1]) };
    for (let l = 0; l < LAYERS; l++) for (const part of PARTS) feeds[`past_key_values.${l}.${part}`] = new ort.Tensor('float32', new Float32Array(0), [1, HEADS, 0, WIDTH]);
    const out = await decoder.run(feeds), size = out.logits.dims[2], z = out.logits.data, count = ends[ends.length - 1], likely = [0], stop = [];
    for (let i = 0; i <= count; i++) { // after i tokens: how likely is the next one, and the end
      const row = z.subarray((i + 3) * size, (i + 4) * size);
      let top = -Infinity, sum = 0;
      for (let q = 0; q < size; q++) if (row[q] > top) top = row[q];
      for (let q = 0; q < size; q++) sum += Math.exp(row[q] - top);
      const all = top + Math.log(sum);
      stop.push(Math.max(UNLIKELY, row[END] - all));
      if (i < count) likely.push(likely[i] + Math.max(UNLIKELY, row[list[i + 4]] - all));
    }
    const rows = Array.from({ length: count + 1 }, (_, i) => follow.map(([l, h]) => { const t = out[`cross_attentions.${l}`], n = t.dims[2], cols = t.dims[3], at = (h * n + i + 3) * cols; return t.data.slice(at, at + cols); }));
    for (const t of Object.values(out)) t.dispose();
    done++;
    self.postMessage({ progress: Math.min(0.98, (k + 1 - 0.5 ** done) / pieces.length) });
    return { said: ends.map((e) => likely[e]), stops: ends.map((e) => stop[e]), looks: rows };
  };
  const shares = await shareOut({ pieces, words: m.words, lines: m.lines, look });
  if (!shares) return null;
  const times = [];
  shares.forEach(({ from, to, looks }, k) => {
    if (to === from) return;
    const [a, b] = pieces[k], frames = Math.min(SOUND, Math.max(1, Math.round((b - a) * 50))), firsts = [0];
    for (let w = from; w < to; w++) firsts.push(firsts[w - from] + said[w].length);
    const list = said.slice(from, to).flat(), rows = looks.slice(0, list.length + 1);
    const at = afterGaps(list.map((i) => tokens[i]), wordStarts(rows, frames), frames, (f) => sounds(a + f * 0.02), Math.round(LATE * 50)).map((f) => a + f * 0.02 + LATE);
    for (let w = from; w < to; w++) { const start = at[firsts[w - from]], end = Math.max(start + 0.05, at[firsts[w - from + 1]]); times.push([start, Math.max(start + 0.05, voiced(start, end))]); }
  });
  return times;
}

self.onmessage = async ({ data: m }) => {
  try {
    if (m.sound) { self.postMessage({ times: await readAlong(m) }); return; }
    const [samples, ...others] = m.sides;
    for (const side of others) for (let i = 0; i < samples.length; i++) samples[i] += side[i];
    if (others.length) for (let i = 0; i < samples.length; i++) samples[i] /= m.sides.length;
    const x = m.rate === RATE ? samples : resample(samples, m.rate, RATE);
    const { pieces, on, voiced, sounds } = findSinging(x);
    if (!pieces.length) { self.postMessage({ words: [], lang: null, sound: null }); return; }
    const ort = await engine(m.wasm);
    const { layers: LAYERS, heads: HEADS, late: LATE } = m.shape; // late: the model looks at a word this long before it is sung (measured: shared/vendor/whisper/README.md)
    const { tokens, suppress, heads, languages } = JSON.parse(new TextDecoder().decode(m.tokens));
    const sung = pieces.reduce((n, [a, b]) => n + b - a, 0);
    let done = 0;
    const tell = (share) => { done += share; self.postMessage({ progress: Math.min(1, done) }); };

    // 1. What each piece sounds like.
    let encoder = await ort.InferenceSession.create(m.encoder, options);
    const heard = [], curve = new Float32Array(Math.ceil(x.length / RATE * 100));
    for (const [a, b] of pieces) {
      const mel = toMel(x.subarray(Math.round(a * RATE), Math.round(b * RATE))), at = Math.round(a * 100);
      curve.set(attackCurve(mel, Math.min(curve.length - at, Math.round((b - a) * 100))), at);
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
      for (let l = 0; l < LAYERS; l++) for (const part of PARTS) feeds[`past_key_values.${l}.${part}`] = past ? past[`${l}.${part}`] : empty();
      const out = await decoder.run(feeds), next = {};
      // The sound's own part never changes: the first one is kept.
      for (let l = 0; l < LAYERS; l++) for (const part of PARTS) next[`${l}.${part}`] = past && part.startsWith('encoder') ? past[`${l}.${part}`] : out[`present.${l}.${part}`];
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
    const states = heard.map((t) => t.data.slice());
    self.postMessage({ words, lang, sound: { pieces, states, on, attacks: pickAttacks(curve), lang } }, states.map((s) => s.buffer));
  } catch (e) { self.postMessage({ error: String((e && e.message) || e) }); }
};
