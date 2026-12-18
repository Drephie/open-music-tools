/* tests/key-speed-changer-cases.js: checks for the Key & Speed Changer, shared
 * by tests/key-speed-changer.html and tests/tools/run-key-speed-changer-test.js.
 *
 *   checkRules(R, { Mp3Encoder }) -> rows   key-speed-changer/rules.js: ranges,
 *     file names, telling WAV from MP3, reading their quality, writing WAV
 *   await checkEngine(E, pitch) -> rows   key-speed-changer/engine.js on made-up
 *     tones whose answers are known, measured with shared/pitch-worklet.js
 *     (pitch: its exports): the pitch after a key change (within 5 cents),
 *     the length after a speed change, the start lined up, stereo kept apart,
 *     loud songs kept under full scale, stopping early.
 * Each row: { section, checked, failed, examples }.
 */
import { createLimiter, CEILING } from '../key-speed-changer/limiter.js';

// A steady high tone's frequency, by counting how often it crosses zero
// (the pitch detector is for voices and stops well below these).
export function crossings(x, from, to, sampleRate = 44100) {
  let n = 0, first = 0, last = 0;
  for (let i = from + 1; i < to; i++) {
    if (x[i - 1] < 0 && x[i] >= 0) { const at = i - x[i] / (x[i] - x[i - 1]); if (!n) first = at; last = at; n++; }
  }
  return n > 1 ? (n - 1) * sampleRate / (last - first) : 0;
}

export function makeChecker(out) {
  return async (section, items, fn) => {
    const row = { section, checked: 0, failed: 0, examples: [] };
    for (const it of items) {
      row.checked++;
      let err;
      try { err = await fn(it); } catch (e) { err = String(e && e.stack || e); }
      if (err) { row.failed++; if (row.examples.length < 6) row.examples.push(err); }
    }
    out.push(row);
  };
}

function encodeMp3(Mp3Encoder, { channels = 2, sampleRate = 44100, kbps = 192, seconds = 1 }) {
  const n = Math.round(sampleRate * seconds);
  const l = new Int16Array(n), r = new Int16Array(n);
  for (let i = 0; i < n; i++) l[i] = r[i] = Math.round(8000 * Math.sin(2 * Math.PI * 440 * i / sampleRate));
  const enc = new Mp3Encoder(channels, sampleRate, kbps);
  const parts = [];
  for (let i = 0; i < n; i += 1152) parts.push(channels === 2 ? enc.encodeBuffer(l.subarray(i, i + 1152), r.subarray(i, i + 1152)) : enc.encodeBuffer(l.subarray(i, i + 1152)));
  parts.push(enc.flush());
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) { out.set(new Uint8Array(p.buffer, p.byteOffset, p.length), at); at += p.length; }
  return out;
}

export async function checkRules(R, { Mp3Encoder } = {}) {
  const out = [];
  const check = makeChecker(out);

  await check('Key and speed stay in range (−12..+12 semitones, 50..150 % in 5s)', [
    [R.clampKey, 0, 0], [R.clampKey, 13, 12], [R.clampKey, -20, -12], [R.clampKey, 2.4, 2], [R.clampKey, 'x', 0],
    [R.clampSpeed, 100, 100], [R.clampSpeed, 40, 50], [R.clampSpeed, 200, 150], [R.clampSpeed, 82, 80], [R.clampSpeed, 83, 85], [R.clampSpeed, NaN, 100],
  ], ([f, v, want]) => (f(v) === want ? null : `${f.name}(${v}) = ${f(v)}, want ${want}`));

  await check('The changed song\'s length (a 3:00 song at 80 % lasts 3:45)', [[180, 80, 225], [180, 100, 180], [60, 150, 40], [60, 50, 120]],
    ([s, p, want]) => (Math.abs(R.outputSeconds(s, p) - want) < 1e-9 ? null : `${s} s at ${p}% = ${R.outputSeconds(s, p)}`));

  await check('File names (Drephie: Filename_Transposed+2.fileextension)', [
    ['My song.mp3', 2, 100, 'My song_Transposed+2.mp3'],
    ['My song.mp3', -3, 100, 'My song_Transposed-3.mp3'],
    ['take.1.WAV', 2, 80, 'take.1_Transposed+2_Speed80.WAV'],
    ['song.wav', 0, 120, 'song_Speed120.wav'],
    ['song.wav', 12, 50, 'song_Transposed+12_Speed50.wav'],
    ['no-extension', 1, 100, 'no-extension_Transposed+1'],
  ], ([name, k, s, want]) => { const got = R.outputName(name, k, s); return got === want ? null : `${name} ${k} ${s}% -> ${got}, want ${want}`; });

  // WAV headers of every kind we may meet
  const wav = (sampleRate, channels, bits, format = 1, extensible = false) => {
    const h = R.wavHeader(400, sampleRate, channels, bits);
    if (!extensible) { new DataView(h.buffer).setUint16(20, format, true); return h; }
    // WAVE_FORMAT_EXTENSIBLE: a 40-byte fmt chunk whose sub-format holds the real one
    const b = new Uint8Array(68), v = new DataView(b.buffer);
    b.set(h.subarray(0, 12));
    b.set([0x66, 0x6d, 0x74, 0x20], 12); v.setUint32(16, 40, true); v.setUint16(20, 0xfffe, true);
    v.setUint16(22, channels, true); v.setUint32(24, sampleRate, true); v.setUint16(34, bits, true); v.setUint16(44, format, true);
    b.set([0x64, 0x61, 0x74, 0x61], 60);
    return b;
  };
  await check('WAV files read (rate, channels, bits) and their bits kept', [
    [wav(44100, 2, 16), 44100, 2, 16, false, 16],
    [wav(48000, 1, 24), 48000, 1, 24, false, 24],
    [wav(96000, 2, 32, 3), 96000, 2, 32, true, 24],
    [wav(44100, 2, 24, 1, true), 44100, 2, 24, false, 24],
    [wav(22050, 1, 8), 22050, 1, 8, false, 16],
  ], ([b, sr, ch, bits, float, keep]) => {
    const i = R.readWavInfo(b);
    if (!i) return 'not read';
    if (i.sampleRate !== sr || i.channels !== ch || i.bits !== bits || i.float !== float) return `read ${JSON.stringify(i)}`;
    if (R.fileKind(b, 'x.mp3') !== 'wav') return 'not called a WAV';
    return R.wavBits(i) === keep ? null : `kept ${R.wavBits(i)} bits, want ${keep}`;
  });

  await check('Writing WAV: 16 and 24 bits, clipped, read back', [[16], [24]], ([bits]) => {
    const l = new Float32Array([0, 0.5, -0.5, 1, -1, 1.7, -3, 0.25]), r = new Float32Array(8).fill(0.1);
    const pcm = R.pcmBytes([l, r], 0, 8, bits);
    if (pcm.length !== 8 * 2 * bits / 8) return `length ${pcm.length}`;
    const head = R.wavHeader(pcm.length, 44100, 2, bits);
    const info = R.readWavInfo(head);
    if (!info || info.bits !== bits || info.channels !== 2) return 'header not read back';
    const B = bits / 8, full = bits === 16 ? 0x8000 : 0x800000;
    const read = (i, c) => { let x = 0; for (let k = 0; k < B; k++) x |= pcm[(i * 2 + c) * B + k] << (8 * k); if (x & (full)) x -= full * 2; return x / full; };
    const want = [0, 0.5, -0.5, 1, -1, 1, -1, 0.25];
    for (let i = 0; i < 8; i++) if (Math.abs(read(i, 0) - want[i]) > 2 / full + 1e-6 || Math.abs(read(i, 1) - 0.1) > 2 / full) return `sample ${i}: ${read(i, 0)}`;
    return null;
  });

  await check('The song\'s wave for drawing (loudest per slice, 0..1)', [[1]], () => {
    const a = new Float32Array(1000); a[10] = 0.2; a[600] = -0.8;
    const p = R.peaks([a, new Float32Array(1000)], 10);
    return p.length === 10 && Math.abs(p[0] - 0.25) < 1e-6 && p[6] === 1 && p[3] === 0 ? null : Array.from(p).join(' ');
  });

  await check('Not an MP3 or WAV: refused (an M4A, a text file, nothing)', [
    [new Uint8Array([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20]), 'song.m4a'],
    [Uint8Array.from('hello there, not a song at all', (ch) => ch.charCodeAt(0)), 'notes.txt'],
    [new Uint8Array(0), 'empty'],
  ], ([b, name]) => (R.fileKind(b, name) === null ? null : `${name} called ${R.fileKind(b, name)}`));

  if (Mp3Encoder) {
    await check('MP3 files read (rate, channels, bitrate), also after an ID3 tag', [
      [{ channels: 2, sampleRate: 44100, kbps: 192 }, 0],
      [{ channels: 1, sampleRate: 48000, kbps: 128 }, 0],
      [{ channels: 2, sampleRate: 44100, kbps: 320 }, 300],
      [{ channels: 2, sampleRate: 22050, kbps: 64 }, 0],
      [{ channels: 2, sampleRate: 32000, kbps: 96 }, 4000],
    ], ([o, id3]) => {
      let b = encodeMp3(Mp3Encoder, o);
      if (id3) {
        const tag = new Uint8Array(10 + id3); tag.set([0x49, 0x44, 0x33, 3, 0, 0]);
        tag[6] = (id3 >> 21) & 0x7f; tag[7] = (id3 >> 14) & 0x7f; tag[8] = (id3 >> 7) & 0x7f; tag[9] = id3 & 0x7f;
        tag.fill(0xff, 10); // a tag full of 0xFF bytes must not look like audio
        const all = new Uint8Array(tag.length + b.length); all.set(tag); all.set(b, tag.length); b = all;
      }
      const i = R.readMp3Info(b);
      if (!i) return `${JSON.stringify(o)}: not read`;
      if (i.sampleRate !== o.sampleRate || i.channels !== o.channels) return `${JSON.stringify(o)}: read ${JSON.stringify(i)}`;
      if (R.fileKind(b, 'x.wav') !== 'mp3') return 'not called an MP3';
      const kbps = R.mp3Bitrate(i, o.seconds || 1, b.length);
      return kbps === o.kbps ? null : `${JSON.stringify(o)}: bitrate ${kbps}`;
    });
  }
  await check('MP3 bitrate: VBR averaged, unreadable = 192', [
    [null, 0, 0, 192],
    [{ version: 1, bitrate: 128, vbr: true }, 100, 100 * 245000 / 8, 256],
    [{ version: 1, bitrate: 128, vbr: true }, 100, 100 * 170000 / 8, 160],
    [{ version: 2, bitrate: 64, vbr: false }, 10, 1, 64],
  ], ([info, s, bytes, want]) => { const got = R.mp3Bitrate(info, s, bytes); return got === want ? null : `got ${got}, want ${want}`; });
  return out;
}

// --- THE ENGINE ON TEST TONES ---
const SR = 44100;
function tone(freq, seconds, { start = 0, gain = 0.4, sampleRate = SR } = {}) {
  const a = new Float32Array(Math.round(seconds * sampleRate));
  // a voice-like tone: a few harmonics
  for (let i = Math.round(start * sampleRate); i < a.length; i++) {
    const t = i / sampleRate - start;
    a[i] = gain * (Math.sin(2 * Math.PI * freq * t) + 0.5 * Math.sin(4 * Math.PI * freq * t) + 0.25 * Math.sin(6 * Math.PI * freq * t)) / 1.75;
  }
  return a;
}
function median(xs) { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; }

// The pitch the detector hears in a stretch of sound (the median of its frames).
function measure(pitch, samples, from, to, sampleRate = SR) {
  const freqs = [];
  const stream = pitch.createPitchStream({ sampleRate, minFreq: 60, maxFreq: 2000, onFrame: (f) => { if (f.freq) freqs.push(f.freq); } });
  stream.push(samples.subarray(Math.round(from * sampleRate), Math.round(to * sampleRate)));
  return median(freqs);
}
const cents = (f, want) => 1200 * Math.log2(f / want);

function run(E, core, channels, opts, sampleRate = SR) {
  const outs = channels.map(() => []);
  let len = 0;
  const n = E.stretchSong(core, channels, sampleRate, { ...opts, onBlock: (o, count) => { o.forEach((b, c) => outs[c].push(b.slice(0, count))); len += count; } });
  const joined = outs.map((parts) => { const a = new Float32Array(len); let at = 0; for (const p of parts) { a.set(p, at); at += p.length; } return a; });
  return { n, out: joined };
}

export async function checkEngine(E, pitch) {
  const out = [];
  const check = makeChecker(out);
  const core = await E.loadStretch();

  // Key changes, at normal speed: a 440 Hz tone (A4)
  await check('Key: a 440 Hz tone moved by semitones reads the right pitch (within 5 cents)', [0, 1, 2, -3, 5, 7, -7, 12, -12], async (k) => {
    const { out: [o] } = run(E, core, [tone(440, 3)], { semitones: k, rate: 1 });
    const want = 440 * 2 ** (k / 12), f = measure(pitch, o, 0.8, 2.5);
    const c = cents(f, want);
    return Math.abs(c) <= 5 ? null : `${k > 0 ? '+' : ''}${k}: ${f.toFixed(2)} Hz, want ${want.toFixed(2)} (${c.toFixed(1)} cents)`;
  });

  // Bass notes (under 150 Hz) land within 10 cents: the library's default
  // 120 ms blocks keep drums crisp but hear low notes less finely (200 ms
  // blocks measured within 5 cents there but smear the beat).
  await check('Key on other notes (within 5 cents; bass notes under 150 Hz within 10)', [[82.41, 2], [110, 2], [110, -5], [220, 1], [880, 3], [880, -12], [261.63, 4], [1000, 5]], async ([f0, k]) => {
    const { out: [o] } = run(E, core, [tone(f0, 3)], { semitones: k, rate: 1 });
    const want = f0 * 2 ** (k / 12), f = measure(pitch, o, 0.8, 2.5), limit = want < 150 ? 10 : 5;
    return Math.abs(cents(f, want)) <= limit ? null : `${f0} Hz ${k}: ${f.toFixed(2)}, want ${want.toFixed(2)} (${cents(f, want).toFixed(1)} cents)`;
  });

  // Speed: the length changes, the pitch doesn't; the start stays at the start
  await check('Speed: 10 s lasts 20 s at 50 %, 6.7 s at 150 %, pitch stays 440 Hz', [50, 70, 80, 100, 125, 150], async (pct) => {
    const rate = pct / 100;
    const input = tone(440, 10, { start: 1 });
    const { n, out: [o] } = run(E, core, [input], { semitones: 0, rate });
    const want = Math.round(input.length / rate);
    if (n !== want || o.length !== want) return `${pct}%: ${o.length} samples, want ${want}`;
    const f = measure(pitch, o, 3 / rate, 8 / rate);
    if (Math.abs(cents(f, 440)) > 5) return `${pct}%: pitch ${f.toFixed(2)} Hz`;
    // the tone starts at 1 s of the original: at 1 / rate s in the new one
    let on = 0; while (on < o.length && Math.abs(o[on]) < 0.05) on++;
    const late = (on / SR - 1 / rate) * 1000;
    return Math.abs(late) <= 25 ? null : `${pct}%: the tone starts ${late.toFixed(0)} ms off`;
  });

  await check('Key and speed together (+2 at 80 %, −5 at 130 %, +12 at 50 %)', [[2, 80], [-5, 130], [12, 50], [-12, 150]], async ([k, pct]) => {
    const rate = pct / 100;
    const { out: [o] } = run(E, core, [tone(440, 6)], { semitones: k, rate });
    const want = 440 * 2 ** (k / 12), f = measure(pitch, o, 1.5 / rate, 5 / rate);
    if (Math.abs(cents(f, want)) > 5) return `${k} at ${pct}%: ${f.toFixed(2)} Hz, want ${want.toFixed(2)}`;
    return o.length === Math.round(6 * SR / rate) ? null : `${k} at ${pct}%: length ${o.length}`;
  });

  await check('Stereo stays stereo (440 Hz left, 660 Hz right, +2)', [[2]], async ([k]) => {
    const { out: [l, r] } = run(E, core, [tone(440, 3), tone(660, 3)], { semitones: k, rate: 0.9 });
    const fl = measure(pitch, l, 1, 2.8), fr = measure(pitch, r, 1, 2.8);
    const ok = Math.abs(cents(fl, 440 * 2 ** (k / 12))) <= 5 && Math.abs(cents(fr, 660 * 2 ** (k / 12))) <= 5;
    return ok ? null : `left ${fl.toFixed(1)}, right ${fr.toFixed(1)}`;
  });

  await check('Other sample rates (48 kHz, 22.05 kHz) keep the right pitch', [[48000, 3], [22050, -2]], async ([sr, k]) => {
    const { out: [o] } = run(E, core, [tone(440, 3, { sampleRate: sr })], { semitones: k, rate: 1 }, sr);
    const f = measure(pitch, o, 0.8, 2.5, sr), want = 440 * 2 ** (k / 12);
    return Math.abs(cents(f, want)) <= 5 ? null : `${sr} Hz ${k}: ${f.toFixed(2)}, want ${want.toFixed(2)}`;
  });

  await check('The highest sounds move with the key too, not left behind out of tune (9, 10 and 12 kHz)', [[9000, -9], [10000, -4], [12000, -9], [10000, 4]], async ([hz, k]) => {
    const { out: [o] } = run(E, core, [Float32Array.from({ length: SR * 3 }, (_, i) => 0.3 * Math.sin(2 * Math.PI * hz * i / SR))], { semitones: k, rate: 1 });
    const f = crossings(o, SR, SR * 2), want = hz * 2 ** (k / 12);
    return Math.abs(1200 * Math.log2(f / want)) <= 10 ? null : `${hz} Hz ${k}: ${f.toFixed(0)}, want ${want.toFixed(0)}`;
  });

  await check('Silence stays silent, no sound past the end, nothing over full scale', [[1]], async () => {
    const { out: [s] } = run(E, core, [new Float32Array(SR * 2)], { semitones: 3, rate: 0.8 });
    if (s.some((x) => Math.abs(x) > 1e-4)) return 'silence made a sound';
    const { out: [o] } = run(E, core, [tone(440, 3, { gain: 0.9 })], { semitones: -7, rate: 1.2 });
    let top = 0; for (const x of o) top = Math.max(top, Math.abs(x));
    return top <= 1.05 ? null : `peak ${top.toFixed(3)}`;
  });

  await check('Loud songs: peaks stay under full scale, with no chopping', [[-9], [-4], [2], [5]], async ([k]) => {
    // A loud master: many notes and hits, squashed flat against full scale.
    const x = new Float32Array(SR * 3);
    for (let i = 0; i < x.length; i++) {
      let v = 0;
      for (const f of [82, 165, 247, 330, 415, 554, 1109, 2217, 3729]) v += Math.sin(2 * Math.PI * f * i / SR + f);
      v += 6 * Math.sin(2 * Math.PI * 1800 * i / SR) * Math.exp(-(i % 11025) / 900);
      x[i] = Math.max(-1, Math.min(1, v * 0.5));
    }
    const { out: [o] } = run(E, core, [x], { semitones: k, rate: 1 });
    let top = 0, e = 0; for (const v of o) { top = Math.max(top, Math.abs(v)); e += v * v; }
    if (top > 0.951) return `${k}: peak ${top.toFixed(3)}`;
    return Math.sqrt(e / o.length) > 0.25 ? null : `${k}: too quiet, ${Math.sqrt(e / o.length).toFixed(3)}`;
  });

  await check('The limiter: quiet sound untouched, one peak turned down around itself only', [[1]], async () => {
    const L = createLimiter(1, SR), x = tone(440, 1, { gain: 0.5 });
    const loud = x.slice(); for (let i = 20000; i < 20020; i++) loud[i] = 1.8;
    const a = x.slice(), b = loud.slice();
    for (let i = 0; i < a.length; i += 100) L.process([a.subarray(i, i + 100)], Math.min(100, a.length - i));
    for (let i = L.delay; i < a.length; i++) if (Math.abs(a[i] - x[i - L.delay]) > 1e-6) return `quiet sound changed at ${i}`;
    createLimiter(1, SR).process([b], b.length);
    let top = 0; for (const v of b) top = Math.max(top, Math.abs(v));
    if (top > CEILING + 1e-4) return `peak ${top}`;
    for (const i of [19000, 43000]) if (Math.abs(b[i + L.delay] - loud[i]) > 1e-3) return `still turned down at ${i}`;
    return null;
  });

  await check('Stopping early (Cancel) stops at once', [[1]], async () => {
    let blocks = 0;
    const n = E.stretchSong(core, [tone(440, 5)], SR, { semitones: 2, rate: 1, onBlock: () => { blocks++; }, shouldStop: () => blocks >= 3 });
    return n === -1 && blocks === 3 ? null : `returned ${n} after ${blocks} blocks`;
  });
  return out;
}
