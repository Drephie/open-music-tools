/* key-speed-changer/worker.js: makes the changed song's file in the
 * background, so the page never freezes (spec: specs/key-speed-changer.md).
 * A module worker: new Worker(url, { type: 'module' }).
 *
 *   post { channels: [Float32Array] (transferred), sampleRate, semitones,
 *          rate, natural, kind: 'wav' | 'mp3', bits (wav: 16 | 24),
 *          bitrate (mp3, kbps) }
 *   receives { progress: 0..1 } now and then, then
 *            { blob, seconds, channels } (the song's channels handed back,
 *            transferred) or { error }.
 *   Cancel: terminate the worker.
 * The MP3 is made with lamejs (LAME, LGPL-3.0; our copy in shared/vendor/lamejs/),
 * loaded only for an MP3.
 */
import { loadStretch, stretchSong } from './engine.js';
import { wavHeader, pcmBytes, toInt16 } from './rules.js';

let core = null;

self.onmessage = async ({ data }) => {
  const { channels, sampleRate, semitones, rate, natural, kind, bits, bitrate } = data;
  try {
    if (!core) core = await loadStretch();
    const parts = [];
    let encoder = null, dataBytes = 0;
    if (kind === 'mp3') {
      const { Mp3Encoder } = await import('../shared/vendor/lamejs/lamejs.js');
      encoder = new Mp3Encoder(Math.min(2, channels.length), sampleRate, bitrate);
    }
    let shown = -1;
    const length = stretchSong(core, channels, sampleRate, {
      semitones, rate, natural,
      onBlock(out, count, done) {
        if (encoder) {
          const left = toInt16(out[0], 0, count);
          const chunk = channels.length > 1 ? encoder.encodeBuffer(left, toInt16(out[1], 0, count)) : encoder.encodeBuffer(left);
          if (chunk.length) parts.push(new Uint8Array(chunk));
        } else {
          const chunk = pcmBytes(out, 0, count, bits);
          dataBytes += chunk.length;
          parts.push(chunk);
        }
        const pct = Math.floor(done * 100);
        if (pct !== shown) { shown = pct; self.postMessage({ progress: done }); }
      },
    });
    let blob;
    if (encoder) {
      const end = encoder.flush();
      if (end.length) parts.push(new Uint8Array(end));
      blob = new Blob(parts, { type: 'audio/mpeg' });
    } else {
      blob = new Blob([wavHeader(dataBytes, sampleRate, channels.length, bits), ...parts], { type: 'audio/wav' });
    }
    self.postMessage({ blob, seconds: length / sampleRate, channels }, channels.map((c) => c.buffer));
  } catch (e) {
    self.postMessage({ error: (e && e.message) || String(e), channels }, channels.map((c) => c.buffer));
  }
};
