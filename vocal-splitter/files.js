/* vocal-splitter/files.js: makes a file to download, on the device.
 *
 *   await makeFile(parts, { scale, sampleRate, kind, kbps, onProgress(0..1), signal }) -> Blob
 *     parts, scale: as in ./rules.js (slice); kind: 'mp3' | 'wav'; kbps: an
 *       MP3's, MP3_KBPS when left out
 *     Rejects with Error('cancelled') when signal is aborted.
 */
import { slice } from './rules.js';

const STRETCH = 1152 * 200; // samples at a time, about 5 s: whole MP3 frames

export async function makeFile(parts, { scale, sampleRate, kind, kbps, onProgress, signal }) {
  const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  const ask = (message, transfer = []) => new Promise((resolve, reject) => {
    if (signal && signal.aborted) { reject(new Error('cancelled')); return; }
    worker.onmessage = ({ data }) => (data.error ? reject(new Error(data.error)) : resolve(data));
    worker.onerror = (e) => reject(new Error(e.message || 'worker'));
    if (signal) signal.onabort = () => reject(new Error('cancelled'));
    worker.postMessage(message, transfer);
  });
  try {
    await ask({ start: { kind, sampleRate, kbps } });
    const total = parts[0].channels[0].length;
    for (let at = 0; at < total; at += STRETCH) {
      const add = slice(parts, scale, at, Math.min(total, at + STRETCH));
      await ask({ add }, add.map((x) => x.buffer));
      if (onProgress) onProgress(Math.min(1, (at + STRETCH) / total));
    }
    return (await ask({ end: true })).blob;
  } finally { worker.terminate(); }
}
