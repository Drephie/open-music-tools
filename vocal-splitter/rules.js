/* vocal-splitter/rules.js: the Vocal Splitter's plain rules (spec:
 * specs/vocal-splitter.md), with no browser parts, so the page, the worker and
 * the terminal tests all use them.
 *
 *   MP3_KBPS 256, WAV_BITS 24, TOP (the loudest a file may be, 0.98)
 *   openRate(info) -> 44100 or 48000   the rate to open a song at: 48000 for
 *     songs at 48, 96 or 192 kHz, else 44100 (what the splitter hears). info:
 *     readWavInfo / readMp3Info of ../key-speed-changer/rules.js, or null.
 *   partName(fileName, part, kind) -> "Song_Voice.mp3"
 *     part: 'voice' | 'music' | 'mix'; kind: 'mp3' | 'wav'
 *   gainOf(volume) -> 0..1   what a volume slider (0 to 100) multiplies a part
 *     by: squared, so half way sounds about half as loud (the same as
 *     ../chord-finder/player.js, so My mix is what was heard)
 *   loudest(parts) -> the loudest sample of the parts added together
 *     parts: [{ channels: [Float32Array, …], gain }]
 *   scaleFor(peak) -> 0..1   how much to turn a file down so it never clips
 *   shape(channels, bins) -> Float32Array   how loud each stretch is (0..1, the
 *     loudest is 1), to draw a wave: the average, as a modern song's peaks are
 *     all the same height
 *   slice(parts, scale, from, to) -> [Float32Array, …]   that stretch of them, added
 */
export const MP3_KBPS = 256, WAV_BITS = 24, TOP = 0.98;

export function openRate(info) { return info && info.sampleRate % 48000 === 0 ? 48000 : 44100; }

const NAMES = { voice: 'Voice', music: 'Instrumental', mix: 'Mix' };
export function partName(fileName, part, kind) {
  const base = String(fileName || '').replace(/\.[^.]*$/, '').trim() || 'song';
  return `${base}_${NAMES[part]}.${kind}`;
}

export function gainOf(volume) { return (Math.min(100, Math.max(0, Number(volume) || 0)) / 100) ** 2; }

export function loudest(parts) {
  const heard = parts.filter((p) => p.gain > 0);
  let top = 0;
  for (let c = 0; heard.length && c < heard[0].channels.length; c++) {
    const [a, b] = heard, x = a.channels[c], y = b && b.channels[c];
    for (let i = 0; i < x.length; i++) {
      const s = Math.abs(y ? x[i] * a.gain + y[i] * b.gain : x[i] * a.gain);
      if (s > top) top = s;
    }
  }
  return top;
}
export function scaleFor(peak) { return peak > TOP ? TOP / peak : 1; }

export function shape(channels, bins) {
  const out = new Float32Array(bins), n = channels[0].length;
  for (let k = 0; k < bins; k++) {
    const from = Math.floor(k * n / bins), to = Math.floor((k + 1) * n / bins), by = Math.max(1, Math.floor((to - from) / 600));
    let sum = 0, count = 0;
    for (let i = from; i < to; i += by) for (const x of channels) { sum += x[i] * x[i]; count++; }
    out[k] = count ? Math.sqrt(sum / count) : 0;
  }
  const top = Math.max(...out);
  return top > 1e-4 ? out.map((v) => v / top) : out.fill(0);
}

export function slice(parts, scale, from, to) {
  return parts[0].channels.map((_, c) => {
    const out = new Float32Array(to - from);
    for (const { channels, gain } of parts) {
      const x = channels[c], g = gain * scale;
      if (g) for (let i = 0; i < out.length; i++) out[i] += x[from + i] * g;
    }
    return out;
  });
}
