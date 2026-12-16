/* shared/model-files.js: fetches the models in ./vendor/ (our own copies) and keeps
 * them on the device, so each is downloaded once. Used by ./chord-model.js,
 * ./stems.js and ./lyrics.js. A file is [path in ./vendor/, its size in bytes].
 *
 *   await download(files, onDownload(0..1), signal) -> [ArrayBuffer]   ready to use;
 *     from the device when they are there (onDownload soon says 1). Rejects with
 *     Error('cancelled') or Error('download').
 *   await fetchAhead(files, { onDownload(0..1), signal }) -> true when every file is on
 *     the device for later; false when one can't be kept or fetched. It never
 *     rejects. A download() that needs one of them meanwhile waits for it.
 *   await isHere(file) -> true when this file is already on the device
 *
 * sw.js keeps every model that passes through it. On a first visit it is often
 * still being set up when the models are fetched, so then this page keeps them
 * itself, in the same cache.
 */
const MODEL_CACHE = 'open-music-tools-models-v1'; // the same name as in /sw.js
const urlOf = (file) => new URL('./vendor/' + file, import.meta.url).href;
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const canKeep = () => typeof caches !== 'undefined'; // not on plain http
const coming = new Map(); // file -> { got: bytes so far, done: a promise }, fetched ahead just now
const fetched = new Set(); // read to the end by this page

export async function isHere([file]) {
  try { return canKeep() && !!await caches.match(urlOf(file)); } catch { return false; }
}
async function open(file, options) {
  const kept = canKeep() && await caches.match(urlOf(file)).catch(() => null);
  if (kept) return kept;
  const res = await fetch(urlOf(file), options);
  if (!res.ok) throw new Error(String(res.status));
  const workerKeepsIt = navigator.serviceWorker && navigator.serviceWorker.controller;
  if (canKeep() && !workerKeepsIt) {
    const copy = res.clone();
    caches.open(MODEL_CACHE).then((c) => c.put(urlOf(file), copy)).catch(() => { /* no room: fetched again next time */ });
  }
  return res;
}
async function read(res, onBytes) {
  if (!res.body) return res.arrayBuffer();
  const reader = res.body.getReader(), parts = [];
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); onBytes(value.length); }
  return new Blob(parts).arrayBuffer();
}
// It is written down a moment after its last piece.
async function written(file) {
  for (let k = 0; k < 40; k++) { if (await isHere([file])) return true; await wait(250); }
  return false;
}
function progress(files, onDownload) {
  const got = files.map(() => 0), total = files.reduce((n, [, size]) => n + size, 0);
  return (i, bytes) => { got[i] = bytes; if (onDownload) onDownload(Math.min(1, got.reduce((a, b) => a + b, 0) / total)); };
}

export async function download(files, onDownload, signal) {
  const tell = progress(files, onDownload), stopped = () => signal && signal.aborted;
  return Promise.all(files.map(async ([file, size], i) => {
    for (let now; (now = coming.get(file)) && !stopped();) { tell(i, Math.min(now.got, size) * 0.99); await Promise.race([now.done, wait(250)]); }
    try {
      let got = 0;
      const all = await read(await open(file, { signal }), (n) => { got += n; tell(i, got); });
      tell(i, size);
      fetched.add(file);
      return all;
    } catch { throw new Error(stopped() ? 'cancelled' : 'download'); }
  }));
}

export async function fetchAhead(files, { onDownload, signal } = {}) {
  if (!canKeep()) return false;
  const tell = progress(files, onDownload);
  const all = await Promise.all(files.map(async (item, i) => {
    const [file, size] = item;
    let here = await isHere(item) || (fetched.has(file) && await written(file));
    if (!here) {
      let now = coming.get(file);
      if (!now) {
        now = { got: 0 };
        now.done = (async () => {
          try {
            const reader = (await open(file, { signal, priority: 'low' })).body.getReader();
            for (;;) { const { done, value } = await reader.read(); if (done) break; now.got += value.length; tell(i, Math.min(now.got, size)); }
            return await written(file);
          } catch { return false; } finally { coming.delete(file); }
        })();
        coming.set(file, now);
      }
      here = await now.done;
    }
    if (here) tell(i, size);
    return here;
  }));
  return all.every(Boolean);
}
