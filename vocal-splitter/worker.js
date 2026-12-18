/* vocal-splitter/worker.js: writes one part as an MP3 or WAV file in the
 * background, a stretch at a time, so a long song needs no second copy.
 * A module worker, used by ./files.js only.
 *   { start: { kind: 'mp3' | 'wav', sampleRate, kbps } } -> { ok }
 *   { add: [left, right] } (transferred)           -> { ok }
 *   { end: true }                                  -> { blob }
 *   anything going wrong                           -> { error }
 * The MP3 is made with lamejs (LAME, LGPL-3.0; shared/vendor/lamejs/).
 */
import { wavHeader, pcmBytes, toInt16 } from '../key-speed-changer/rules.js';
import { MP3_KBPS, WAV_BITS } from './rules.js';

let encoder = null, rate = 44100, parts = [], bytes = 0;
const keep = (chunk) => { if (chunk.length) { parts.push(new Uint8Array(chunk)); bytes += chunk.length; } };

self.onmessage = async ({ data }) => {
  try {
    if (data.start) {
      rate = data.start.sampleRate;
      if (data.start.kind === 'mp3') {
        const { Mp3Encoder } = await import('../shared/vendor/lamejs/lamejs.js');
        encoder = new Mp3Encoder(2, rate, data.start.kbps || MP3_KBPS);
      }
    } else if (data.add) {
      const [left, right] = data.add, n = left.length;
      keep(encoder ? encoder.encodeBuffer(toInt16(left, 0, n), toInt16(right, 0, n)) : pcmBytes(data.add, 0, n, WAV_BITS));
    } else {
      if (encoder) keep(encoder.flush());
      const blob = encoder ? new Blob(parts, { type: 'audio/mpeg' }) : new Blob([wavHeader(bytes, rate, 2, WAV_BITS), ...parts], { type: 'audio/wav' });
      self.postMessage({ blob });
      return;
    }
    self.postMessage({ ok: true });
  } catch (e) { self.postMessage({ error: String((e && e.message) || e) }); }
};
