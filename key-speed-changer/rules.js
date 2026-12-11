/* key-speed-changer/rules.js: the Key & Speed Changer's plain rules (spec:
 * specs/key-speed-changer.md), with no browser parts, so they run in the page,
 * the worker and the terminal tests alike.
 *
 *   KEY_MIN, KEY_MAX (-12, 12 semitones), SPEED_MIN, SPEED_MAX, SPEED_STEP
 *     (50, 150, 5 %), MAX_SECONDS (600: longer songs can run a phone out of memory)
 *   clampKey(n), clampSpeed(pct)  whole semitones / steps of 5 %, in range
 *   fileKind(bytes, name) -> 'wav' | 'mp3' | null  from the file's first bytes
 *     (RIFF…WAVE; ID3 or an MPEG audio frame), the name's extension only as a
 *     last resort. bytes: Uint8Array of the file's start (64 KB is plenty).
 *   readWavInfo(bytes) -> { sampleRate, channels, bits, float } | null
 *   readMp3Info(bytes) -> { sampleRate, channels, bitrate, vbr, frames, version } | null
 *     the first audio frame after any ID3 tag; vbr from its Xing tag ('Info' is
 *     a constant-bitrate file), frames when the tag counts them.
 *   mp3Bitrate(info, seconds, fileBytes) -> kbps for the new MP3: the original's,
 *     or its average for a VBR file, rounded to one the encoder offers; 192
 *     when it can't be read.
 *   wavBits(info) -> 16 or 24 (24 for 24- and 32-bit originals)
 *   outputName(fileName, semitones, speedPct) -> "Song_Transposed+2_Speed80.mp3"
 *     (Drephie: "Filename_Transposed+2.fileextension"; the speed only when it changed)
 *   wavHeader(dataBytes, sampleRate, channels, bits) -> Uint8Array (44 bytes)
 *   pcmBytes(channels, from, to, bits) -> Uint8Array  interleaved PCM of
 *     Float32Array channels (clipped to ±1), 16 or 24 bit little-endian
 *   toInt16(samples, from, to) -> Int16Array  for the MP3 encoder
 *   peaks(channels, bins) -> Float32Array  the loudest sample in each slice (0..1),
 *     for drawing the song's wave
 *   outputSeconds(seconds, speedPct)  how long the changed song lasts
 */

export const KEY_MIN = -12, KEY_MAX = 12;
export const SPEED_MIN = 50, SPEED_MAX = 150, SPEED_STEP = 5;
export const MAX_SECONDS = 600;

export function clampKey(n) {
  const v = Math.round(Number(n));
  return Number.isFinite(v) ? Math.min(KEY_MAX, Math.max(KEY_MIN, v)) : 0;
}
export function clampSpeed(pct) {
  const v = Math.round(Number(pct) / SPEED_STEP) * SPEED_STEP;
  return Number.isFinite(v) ? Math.min(SPEED_MAX, Math.max(SPEED_MIN, v)) : 100;
}
export function outputSeconds(seconds, speedPct) { return seconds * 100 / speedPct; }

const ascii = (b, at, n) => String.fromCharCode(...b.subarray(at, at + n));

// --- WAV ---
export function readWavInfo(b) {
  if (b.length < 12 || ascii(b, 0, 4) !== 'RIFF' || ascii(b, 8, 4) !== 'WAVE') return null;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let at = 12;
  while (at + 8 <= b.length) {
    const id = ascii(b, at, 4), size = v.getUint32(at + 4, true);
    if (id === 'fmt ' && at + 24 <= b.length) {
      let format = v.getUint16(at + 8, true);
      const channels = v.getUint16(at + 10, true), sampleRate = v.getUint32(at + 12, true), bits = v.getUint16(at + 22, true);
      // WAVE_FORMAT_EXTENSIBLE: the real format is the first two bytes of the sub-format.
      if (format === 0xfffe && at + 34 <= b.length) format = v.getUint16(at + 32, true);
      if (!channels || !sampleRate) return null;
      return { sampleRate, channels, bits, float: format === 3 };
    }
    at += 8 + size + (size & 1);
  }
  return null;
}

// --- MP3 ---
const BITRATES = {
  1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], // MPEG-1 layer III
  2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],      // MPEG-2 and 2.5 layer III
};
const RATES = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };

function frameAt(b, i) {
  if (b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) return null;
  const versionBits = (b[i + 1] >> 3) & 3, layer = (b[i + 1] >> 1) & 3;
  const brIndex = b[i + 2] >> 4, srIndex = (b[i + 2] >> 2) & 3, padding = (b[i + 2] >> 1) & 1;
  if (versionBits === 1 || layer !== 1 || brIndex === 0 || brIndex === 15 || srIndex === 3) return null;
  const version = versionBits === 3 ? 1 : 2;
  const bitrate = BITRATES[version][brIndex], sampleRate = RATES[versionBits][srIndex];
  const channels = (b[i + 3] >> 6) === 3 ? 1 : 2;
  const length = Math.floor((version === 1 ? 144 : 72) * bitrate * 1000 / sampleRate) + padding;
  return { version, bitrate, sampleRate, channels, length };
}

export function readMp3Info(b) {
  let at = 0;
  // ID3v2 tags (there can be more than one), sizes in 7-bit bytes
  while (at + 10 <= b.length && ascii(b, at, 3) === 'ID3') {
    const size = ((b[at + 6] & 0x7f) << 21) | ((b[at + 7] & 0x7f) << 14) | ((b[at + 8] & 0x7f) << 7) | (b[at + 9] & 0x7f);
    at += 10 + size + ((b[at + 5] & 0x10) ? 10 : 0);
  }
  for (let i = at; i + 4 <= b.length; i++) {
    const f = frameAt(b, i);
    if (!f) continue;
    // A real frame is followed by another one (or ends the bytes we have).
    const next = i + f.length;
    if (next + 4 <= b.length && !frameAt(b, next)) continue;
    const side = f.version === 1 ? (f.channels === 1 ? 17 : 32) : (f.channels === 1 ? 9 : 17);
    const tagAt = i + 4 + side;
    const tag = tagAt + 8 <= b.length ? ascii(b, tagAt, 4) : '';
    let frames = 0;
    if ((tag === 'Xing' || tag === 'Info') && (b[tagAt + 7] & 1)) {
      frames = ((b[tagAt + 8] << 24) | (b[tagAt + 9] << 16) | (b[tagAt + 10] << 8) | b[tagAt + 11]) >>> 0;
    }
    const vbri = i + 36 + 4 <= b.length && ascii(b, i + 36, 4) === 'VBRI';
    return { sampleRate: f.sampleRate, channels: f.channels, bitrate: f.bitrate, vbr: tag === 'Xing' || vbri, frames, version: f.version };
  }
  return null;
}

export function mp3Bitrate(info, seconds, fileBytes) {
  if (!info) return 192;
  let kbps = info.bitrate;
  if (info.vbr) kbps = seconds > 0 && fileBytes > 0 ? fileBytes * 8 / seconds / 1000 : 192;
  const offered = BITRATES[info.version === 1 ? 1 : 2].slice(1);
  let best = offered[0];
  for (const r of offered) if (Math.abs(r - kbps) < Math.abs(best - kbps)) best = r;
  return best;
}

export function fileKind(b, name = '') {
  if (readWavInfo(b)) return 'wav';
  if (readMp3Info(b)) return 'mp3';
  const ext = (name.match(/\.([a-z0-9]+)$/i) || [])[1];
  return ext && /^(wav|wave)$/i.test(ext) ? 'wav' : ext && /^mp3$/i.test(ext) ? 'mp3' : null;
}

export function wavBits(info) { return info && info.bits > 16 ? 24 : 16; }

// --- THE NEW FILE'S NAME ---
export function outputName(fileName, semitones, speedPct) {
  const m = String(fileName || 'song').match(/^(.*?)(\.[^.]*)?$/);
  const base = m[1] || 'song', ext = m[2] || '';
  let name = base;
  if (semitones) name += `_Transposed${semitones > 0 ? '+' : ''}${semitones}`;
  if (speedPct !== 100) name += `_Speed${speedPct}`;
  return name + ext;
}

// --- WRITING WAV ---
export function wavHeader(dataBytes, sampleRate, channels, bits) {
  const h = new Uint8Array(44), v = new DataView(h.buffer);
  const put = (at, s) => { for (let i = 0; i < s.length; i++) h[at + i] = s.charCodeAt(i); };
  const block = channels * bits / 8;
  put(0, 'RIFF'); v.setUint32(4, 36 + dataBytes, true); put(8, 'WAVE');
  put(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, channels, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * block, true); v.setUint16(32, block, true); v.setUint16(34, bits, true);
  put(36, 'data'); v.setUint32(40, dataBytes, true);
  return h;
}

export function pcmBytes(channels, from, to, bits) {
  const n = Math.max(0, to - from), C = channels.length, bytes = bits / 8;
  const out = new Uint8Array(n * C * bytes);
  let o = 0;
  for (let i = from; i < to; i++) {
    for (let c = 0; c < C; c++) {
      let s = channels[c][i];
      s = s > 1 ? 1 : s < -1 ? -1 : s || 0;
      if (bits === 16) {
        const x = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
        out[o++] = x & 0xff; out[o++] = (x >> 8) & 0xff;
      } else {
        const x = s < 0 ? Math.round(s * 0x800000) : Math.round(s * 0x7fffff);
        out[o++] = x & 0xff; out[o++] = (x >> 8) & 0xff; out[o++] = (x >> 16) & 0xff;
      }
    }
  }
  return out;
}

export function toInt16(samples, from, to) {
  const out = new Int16Array(Math.max(0, to - from));
  for (let i = 0; i < out.length; i++) {
    let s = samples[from + i];
    s = s > 1 ? 1 : s < -1 ? -1 : s || 0;
    out[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
  }
  return out;
}

export function peaks(channels, bins) {
  const out = new Float32Array(bins);
  const n = channels[0] ? channels[0].length : 0;
  if (!n) return out;
  const step = n / bins, stride = Math.max(1, Math.floor(step / 400));
  let top = 0;
  for (let k = 0; k < bins; k++) {
    let m = 0;
    for (let i = Math.floor(k * step), end = Math.floor((k + 1) * step); i < end; i += stride) {
      for (const ch of channels) { const a = Math.abs(ch[i]); if (a > m) m = a; }
    }
    out[k] = m; if (m > top) top = m;
  }
  if (top > 0) for (let k = 0; k < bins; k++) out[k] /= top;
  return out;
}
