/* shared/recorder-worker.js: turns a recording into a file, away from the page's own
 * thread (shared/recorder.js starts it and explains the whole).
 *
 *   in   { warm: 1 }                       wakes the browser's encoder
 *        { ask: { width, height, rate } }  can this browser make an MP4 of that size?
 *                                          (answers once the encoder is awake)
 *        { start: { video, width, height, rate, codec, bitrate }, sound: MessagePort }
 *        { frame: VideoFrame }             a picture; its timestamp is the AudioContext's clock
 *   out  { can: { codec, bitrate } | null }
 *        { took: 1 }      a picture is encoded: the page never has more than a few waiting
 *        { file: Blob, seconds, began, lost, frames }   began: when its first sample sounded, on the AudioContext's clock; lost: seconds the browser skipped; after the sound's end
 *        { error }
 *
 * The encoded pieces go into Blobs of a few MB, which the browser may keep on disk, so
 * a long take doesn't fill the memory. Sound without a picture is a WAV file.
 */
import { createMp4 } from './mp4.js';

const KEY_EVERY = 2, KEEP = 4e6;   // seconds between key pictures; bytes before a Blob is made
const AAC = { codec: 'mp4a.40.2', numberOfChannels: 2, bitrate: 192000 };
const CODECS = ['avc1.640028', 'avc1.4d0028', 'avc1.42e028', 'avc1.42e01f'];   // H.264 High, Main, Baseline

let job = null, warm = null;
const fail = (err) => { postMessage({ error: String(err && err.message || err) }); job = null; };

const settings = ({ codec, width, height, bitrate }) => ({ codec, width, height, bitrate, framerate: 30, latencyMode: 'realtime', avc: { format: 'avc' } });
async function can({ width, height, rate }) {
  if (typeof VideoEncoder === 'undefined' || typeof AudioEncoder === 'undefined') return null;
  if (!(await AudioEncoder.isConfigSupported({ ...AAC, sampleRate: rate })).supported) return null;
  const bitrate = Math.round(Math.max(2.5e6, Math.min(8e6, width * height * 3.8)));
  for (const codec of CODECS) {
    if ((await VideoEncoder.isConfigSupported(settings({ codec, width, height, bitrate }))).supported) return { codec, bitrate };
  }
  return null;
}

/* The first picture a browser encodes takes up to 3 s, while it wakes the encoder in the
 * chip; after that a few ms. So one is encoded and thrown away before the recording. */
async function warmUp() {
  if (typeof VideoEncoder === 'undefined' || typeof OffscreenCanvas === 'undefined') return;
  const size = { width: 1280, height: 720 }, about = await can({ ...size, rate: 48000 });
  if (!about) return;
  const canvas = new OffscreenCanvas(size.width, size.height);
  canvas.getContext('2d').fillRect(0, 0, size.width, size.height);
  const encoder = new VideoEncoder({ output() {}, error() {} }), frame = new VideoFrame(canvas, { timestamp: 0 });
  encoder.configure(settings({ ...size, ...about }));
  encoder.encode(frame, { keyFrame: true });
  frame.close();
  await encoder.flush();
  encoder.close();
}

/* Every AAC encoder puts some silence before the sound (Apple's 2112 samples, others
 * 1024): the file must say how much, or the sound comes late. Measured with a click. */
async function silenceBefore(rate) {
  const n = 8192, click = 4096, packets = [];
  let config = null;
  const encoder = new AudioEncoder({ output: (chunk, about) => { config = about.decoderConfig || config; packets.push(chunk); }, error() {} });
  encoder.configure({ ...AAC, sampleRate: rate });
  const data = new Float32Array(n * 2);
  for (let i = 0; i < 8; i++) data[click + i] = data[n + click + i] = 0.9;
  encoder.encode(new AudioData({ format: 'f32-planar', sampleRate: rate, numberOfFrames: n, numberOfChannels: 2, timestamp: 0, data }));
  await encoder.flush();
  encoder.close();
  let at = 0, top = 0, where = 0;
  const decoder = new AudioDecoder({
    output(sound) {
      const samples = new Float32Array(sound.numberOfFrames);
      sound.copyTo(samples, { planeIndex: 0, format: 'f32-planar' });
      samples.forEach((v, i) => { if (Math.abs(v) > top) { top = Math.abs(v); where = at + i; } });
      at += samples.length;
      sound.close();
    },
    error() {},
  });
  decoder.configure(config);
  packets.forEach((p) => decoder.decode(p));
  await decoder.flush();
  decoder.close();
  const found = where - click;
  // The top of the click moves a few samples: the usual numbers are exact.
  return [0, 1024, 2048, 2112].find((v) => Math.abs(v - found) < 12) ?? found;
}

function start({ video, width, height, rate, codec, bitrate }, sound) {
  const parts = [], blobs = [];
  let waiting = 0, first = null, samples = 0, frames = 0, lastKey = -Infinity, lastTime = -1, early = null, ended = false, lost = 0;
  const keep = (bytes) => {
    parts.push(bytes);
    waiting += bytes.byteLength;
    if (waiting >= KEEP) { blobs.push(new Blob(parts)); parts.length = waiting = 0; }
  };

  let mp4 = null, encoder = null, voice = null, avcC = null, colours = null, aac = null, skip = null;
  if (video) {
    mp4 = createMp4({ width, height, rate, channels: 2 });
    const bytesOf = (chunk) => { const b = new Uint8Array(chunk.byteLength); chunk.copyTo(b); keep(b); return b.length; };
    encoder = new VideoEncoder({
      output(chunk, about) {
        if (about?.decoderConfig?.description) { avcC = bytes(about.decoderConfig.description); colours = about.decoderConfig.colorSpace || null; }
        mp4.picture(bytesOf(chunk), Math.max(0, chunk.timestamp / 1e6 - first / rate), chunk.type === 'key');
        postMessage({ took: 1 });
      },
      error: fail,
    });
    encoder.configure(settings({ codec, width, height, bitrate }));
    voice = new AudioEncoder({
      output(chunk, about) {
        if (about?.decoderConfig?.description) aac = bytes(about.decoderConfig.description);
        mp4.sound(bytesOf(chunk));
      },
      error: fail,
    });
    voice.configure({ ...AAC, sampleRate: rate });
    skip = silenceBefore(rate).catch(() => 2112);
  }

  function picture(frame) {
    // Pictures from before the first sound wait for it: only the newest counts.
    if (first === null) { drop(early); early = frame; return; }
    const time = frame.timestamp / 1e6;
    if (ended || time <= lastTime) { drop(frame); return; }
    lastTime = time;
    const keyFrame = time - lastKey >= KEY_EVERY;
    if (keyFrame) lastKey = time;
    encoder.encode(frame, { keyFrame });
    frame.close();
    frames++;
  }
  function drop(frame) { if (frame) { frame.close(); postMessage({ took: 1 }); } }

  function hear({ left, right, n, at }) {
    if (first === null) {
      first = at;
      if (early) { picture(early); early = null; }
    }
    // A browser may skip some sound, mostly while a recording begins, and its clock goes on:
    // silence takes the place of what it skipped, or everything after it comes too early.
    const gap = at - first - samples;
    if (gap > 0) { lost += gap; put(new Float32Array(gap), new Float32Array(gap), gap); }
    put(left, right, n);
  }
  function put(left, right, n) {
    if (video) {
      const data = new Float32Array(n * 2);
      data.set(left.subarray(0, n)); data.set(right.subarray(0, n), n);
      const piece = new AudioData({ format: 'f32-planar', sampleRate: rate, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(samples / rate * 1e6), data });
      voice.encode(piece);
      piece.close();
    } else {
      const data = new Int16Array(n * 2);
      for (let i = 0; i < n; i++) {
        data[i * 2] = Math.max(-1, Math.min(1, left[i])) * 32767;
        data[i * 2 + 1] = Math.max(-1, Math.min(1, right[i])) * 32767;
      }
      keep(data);
    }
    samples += n;
  }

  async function finish() {
    ended = true;
    drop(early); early = null;
    if (!samples) throw new Error('no sound came');
    let head, type;
    if (video) {
      if (!frames) throw new Error('no picture came');
      await Promise.all([encoder.flush(), voice.flush()]);
      encoder.close(); voice.close();
      head = mp4.head({ avcC, colours, aac, skip: Math.max(0, await skip), samples });
      type = 'video/mp4';
    } else { head = [wavHead(samples, rate)]; type = 'audio/wav'; }
    postMessage({ file: new Blob([...head, ...blobs, ...parts], { type }), seconds: samples / rate, began: first / rate, lost: lost / rate, frames });
    job = null;
  }

  sound.onmessage = ({ data }) => {
    if (!job) return;
    try { if (data.end) finish().catch(fail); else hear(data); } catch (err) { fail(err); }
  };
  job = { picture };
}

const bytes = (d) => (ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength) : new Uint8Array(d)).slice();

function wavHead(samples, rate) {
  const head = new DataView(new ArrayBuffer(44)), size = samples * 4;
  const word = (at, s) => { for (let i = 0; i < 4; i++) head.setUint8(at + i, s.charCodeAt(i)); };
  word(0, 'RIFF'); head.setUint32(4, 36 + size, true); word(8, 'WAVE'); word(12, 'fmt '); head.setUint32(16, 16, true);
  head.setUint16(20, 1, true); head.setUint16(22, 2, true); head.setUint32(24, rate, true); head.setUint32(28, rate * 4, true);
  head.setUint16(32, 4, true); head.setUint16(34, 16, true); word(36, 'data'); head.setUint32(40, size, true);
  return head;
}

onmessage = async ({ data }) => {
  try {
    if (data.warm) warm = warmUp().catch(() => {});
    else if (data.ask) { await warm; postMessage({ can: await can(data.ask).catch(() => null) }); }
    else if (data.start) start(data.start, data.sound);
    else if (data.frame) { if (job) job.picture(data.frame); else data.frame.close(); }
  } catch (err) { fail(err); }
};
