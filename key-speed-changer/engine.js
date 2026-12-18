/* key-speed-changer/engine.js: changing a whole song's key and speed, outside
 * the audio clock, so the file can be made in a background worker (and checked
 * from the terminal). The changing is Signalsmith Stretch 1.3.2 (MIT, our own
 * copy in shared/vendor/signalsmith-stretch/). Its web release only offers an
 * AudioWorklet; here its WebAssembly core is taken from that same file and
 * driven directly. The page's live preview uses the library's own AudioWorklet
 * node instead (key-speed-changer.js).
 *
 *   await loadStretch(url?) -> core   the library's WebAssembly core (once per
 *     worker). url: the library file (default: our copy, loaded as its own
 *     module so the page's live node keeps the normal one).
 *   stretchSong(core, channels, sampleRate, { semitones, rate, natural,
 *       onBlock(outChannels, count, doneFraction), shouldStop() }) -> outLength
 *     channels: Float32Array per channel (not changed). rate: speed as a factor
 *     (0.8 = 80 %). natural: keep voices' colour (formant compensation).
 *     The changed song is handed over in blocks to onBlock (outChannels hold
 *     `count` new samples per channel, reused for the next block: copy what
 *     you keep), lined up with the original's start (the library's delay
 *     taken out), length round(input / rate). shouldStop() true: stops early
 *     and returns -1. Peaks are kept under full scale (./limiter.js).
 *   VOICE_BASE_HZ: the fixed voice pitch the natural-voices correction works
 *     with. Left to itself the library guesses it again every moment, and in a
 *     whole song (voice and band together) the guess jumps and warps the voice.
 */

import { createLimiter } from './limiter.js';

// Relative to this file (dynamic import resolves it so, in the page, the worker and jsc).
const LIB_URL = '../shared/vendor/signalsmith-stretch/SignalsmithStretch.mjs';
export const VOICE_BASE_HZ = 200;
const BLOCK = 2048, TONALITY_HZ = 8000;

// In a browser the file is loaded under its own address (?core), so this
// stand-in copy never replaces the page's normal one (the live node) when both
// run in the same page: a module is loaded once per address.
const DEFAULT_URL = typeof location !== 'undefined' ? LIB_URL + '?core' : LIB_URL;

export async function loadStretch(url = DEFAULT_URL) {
  // The library registers its AudioWorklet processor when it finds the
  // worklet's globals: give it stand-ins, then build one processor to get the
  // WebAssembly core it loads.
  let Processor = null;
  const g = globalThis, had = { awp: g.AudioWorkletProcessor, rp: g.registerProcessor, sr: g.sampleRate, ct: g.currentTime };
  g.AudioWorkletProcessor = class { constructor() { this.port = { postMessage() {}, onmessage: null }; } };
  g.registerProcessor = (_key, cls) => { Processor = cls; };
  if (typeof g.sampleRate !== 'number') g.sampleRate = 44100;
  if (typeof g.currentTime !== 'number') g.currentTime = 0;
  try {
    await import(url);
    if (!Processor) throw new Error('stretch-load');
    const p = new Processor({ numberOfOutputs: 1, outputChannelCount: [1] });
    for (let i = 0; i < 2000 && !p.wasmReady; i++) await new Promise((r) => setTimeout(r, i < 50 ? 0 : 5));
    if (!p.wasmReady) throw new Error('stretch-load');
    return p.wasmModule;
  } finally {
    g.AudioWorkletProcessor = had.awp; g.registerProcessor = had.rp;
    if (had.sr === undefined) delete g.sampleRate;
    if (had.ct === undefined) delete g.currentTime;
  }
}

export function stretchSong(W, channels, sampleRate, { semitones = 0, rate = 1, natural = false, onBlock, shouldStop } = {}) {
  const C = channels.length, inLength = channels[0].length;
  W._presetDefault(C, sampleRate);
  const limiter = createLimiter(C, sampleRate);
  const inLat = W._inputLatency(), outLat = W._outputLatency() + limiter.delay;
  const size = Math.max(BLOCK, Math.ceil(BLOCK * rate) + 16, inLat);
  const ptr = W._setBuffers(C, size);
  const memory = () => (W.HEAP8 ? W.HEAP8.buffer : W.exports.memory.buffer);
  const inBufs = () => channels.map((_, c) => new Float32Array(memory(), ptr + size * 4 * c, size));
  const outBufs = () => channels.map((_, c) => new Float32Array(memory(), ptr + size * 4 * (c + C), size));
  W._setTransposeSemitones(semitones, TONALITY_HZ / sampleRate);
  W._setFormantSemitones(0, !!natural);
  W._setFormantBase(VOICE_BASE_HZ / sampleRate);

  const fill = (bufs, from, count) => {
    bufs.forEach((b, c) => {
      const src = channels[c];
      const have = Math.max(0, Math.min(count, inLength - from));
      if (have > 0) b.set(src.subarray(from, from + have));
      b.fill(0, Math.max(0, have), count);
    });
  };

  // Prime with the first input, so the output starts with the song's start.
  fill(inBufs(), 0, inLat);
  W._seek(inLat, rate);
  const outLength = Math.round(inLength / rate);
  const keep = channels.map(() => new Float32Array(BLOCK));
  let inPos = inLat, made = 0, written = 0;
  // The output comes outLat samples late: make that much more and skip it.
  while (written < outLength) {
    if (shouldStop && shouldStop()) return -1;
    const nextMade = made + BLOCK;
    const nextIn = Math.round(nextMade * rate) + inLat;
    const nIn = nextIn - inPos;
    fill(inBufs(), inPos, nIn);
    W._process(nIn, BLOCK);
    const out = outBufs();
    limiter.process(out, BLOCK);
    // This block covers output samples [made, nextMade); the song's are [outLat, outLat + outLength).
    const from = Math.max(made, outLat), to = Math.min(nextMade, outLat + outLength);
    if (to > from) {
      out.forEach((b, c) => keep[c].set(b.subarray(from - made, to - made)));
      written += to - from;
      if (onBlock) onBlock(keep, to - from, written / outLength);
    }
    inPos = nextIn; made = nextMade;
  }
  return outLength;
}
