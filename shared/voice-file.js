/* shared/voice-file.js: a song's separated voice as a small file, to keep in a
 * project (./project-file.js), and back. Only the voice is kept: the music is the
 * song without it (joinVoice in ./stems.js), which is half the size and cleaner
 * than keeping both (measured on real songs: -30 dB off instead of -21).
 *
 *   await packVoice(vocals, { onProgress(0..1), signal }) -> { blob, gain, rate }
 *     vocals: the AudioBuffer of splitSong. An MP3 (every browser can read it),
 *     about 1.4 MB a minute, made in a worker. gain: how much it was turned down
 *     to fit; rate: the song's sample rate, to open the song and the voice at.
 *   await unpackVoice({ blob, gain, rate }, song) -> AudioBuffer | null
 *     song: the AudioBuffer it was taken out of, opened at `rate` (decodeFile).
 *     Every MP3 starts with a little silence, a different one in each browser, so
 *     the voice is put back exactly where it fits the song (findLag in
 *     ./stems-rules.js). null when it isn't this song's voice, or is damaged.
 *   readVoiceInfo(x) -> { gain, rate } | null   x: from a file, so checked
 */
import { decodeFile } from './analysis.js';
import { findLag } from './stems-rules.js';
import { makeFile } from '../vocal-splitter/files.js';
import { loudest, scaleFor } from '../vocal-splitter/rules.js';

const KBPS = 192, MP3_RATES = [32000, 44100, 48000];

export async function packVoice(vocals, { onProgress, signal } = {}) {
  let sound = vocals;
  if (!MP3_RATES.includes(sound.sampleRate)) {
    const rate = sound.sampleRate % 48000 ? 44100 : 48000, off = new OfflineAudioContext(2, Math.ceil(sound.duration * rate), rate), src = off.createBufferSource();
    src.buffer = sound; src.connect(off.destination); src.start();
    sound = await off.startRendering();
  }
  const parts = [{ channels: [sound.getChannelData(0), sound.getChannelData(1)], gain: 1 }], gain = scaleFor(loudest(parts));
  return { blob: await makeFile(parts, { scale: gain, sampleRate: sound.sampleRate, kind: 'mp3', kbps: KBPS, onProgress, signal }), gain, rate: vocals.sampleRate };
}

export async function unpackVoice({ blob, gain, rate }, song) {
  const read = await decodeFile(blob, rate), { lag, share } = findLag(song.getChannelData(0), read.getChannelData(0));
  if (share !== null && (share * gain < 0.4 || share * gain > 4)) return null;
  const vocals = new AudioBuffer({ numberOfChannels: 2, length: song.length, sampleRate: song.sampleRate });
  for (const side of [0, 1]) {
    const from = read.getChannelData(Math.min(side, read.numberOfChannels - 1)), to = vocals.getChannelData(side), off = lag || 0;
    for (let i = Math.max(0, -off), n = Math.min(to.length, from.length - off); i < n; i++) to[i] = from[i + off] / gain;
  }
  return vocals;
}

export function readVoiceInfo(x) {
  return x && typeof x.gain === 'number' && x.gain > 0.05 && x.gain <= 1 && Number.isInteger(x.rate) && x.rate >= 8000 && x.rate <= 96000 ? { gain: x.gain, rate: x.rate } : null;
}
