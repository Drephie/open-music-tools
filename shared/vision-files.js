/* shared/vision-files.js: MediaPipe's hand and face tracking for Choordination and
 * Chordigits, fetched all at once and with real progress (the bytes that have arrived).
 *
 *   warmVision()   fetches the files ahead, e.g. while a welcome window is read
 *   await openVision(onProgress(0..1)) -> { HandLandmarker, FaceLandmarker, vision, hand, face, close }
 *     vision: the first argument of createFromOptions; hand, face: the models, for
 *     baseOptions.modelAssetBuffer. onProgress counts the files only, not the
 *     models' start after them. close() once the models are made: lets the files go.
 *     Rejects when a file can't be fetched; calling it again fetches only what is missing.
 *
 * sw.js keeps the files on the device, so they come from the network only once.
 */
const CODE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/';
const MODELS = 'https://storage.googleapis.com/mediapipe-models/';
// [address, its size in bytes]. The sizes are only for the progress.
const BUNDLE = [CODE + 'vision_bundle.mjs', 881037];
const WASM = [CODE + 'wasm/vision_wasm_internal.wasm', 8689767];
const HAND = [MODELS + 'hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task', 7819105];
const FACE = [MODELS + 'face_landmarker/face_landmarker/float16/1/face_landmarker.task', 3758596];
const ALL = [BUNDLE, WASM, HAND, FACE], TOTAL = ALL.reduce((sum, [, size]) => sum + size, 0);

const coming = new Map(); // address -> { got, done: a promise of its Blob }
let tell = () => {};
const progress = () => tell(ALL.reduce((sum, [url, size]) => sum + Math.min(size, coming.has(url) ? coming.get(url).got : 0), 0) / TOTAL);

function get([url]) {
  if (coming.has(url)) return coming.get(url).done;
  const file = { got: 0, done: null };
  coming.set(url, file);
  file.done = (async () => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    if (!res.body) { const all = await res.blob(); file.got = all.size; progress(); return all; }
    const reader = res.body.getReader(), parts = [];
    for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); file.got += value.length; progress(); }
    file.got = Infinity; progress();
    return new Blob(parts);
  })();
  file.done.catch(() => coming.delete(url)); // so a second try fetches it again
  return file.done;
}

export function warmVision() { for (const file of ALL) get(file).catch(() => { /* openVision says so */ }); }

export async function openVision(onProgress = () => {}) {
  tell = onProgress;
  progress();
  const files = [WASM, HAND, FACE].map(get);
  files.forEach((f) => f.catch(() => {})); // they are waited for below
  await get(BUNDLE);
  const { HandLandmarker, FaceLandmarker, FilesetResolver } = await import(BUNDLE[0]);
  const vision = await FilesetResolver.forVisionTasks(CODE + 'wasm');
  const [wasm, hand, face] = await Promise.all(files);
  // An old browser without SIMD gets another file: that one comes by itself.
  let link = '';
  if (vision.wasmBinaryPath === WASM[0]) vision.wasmBinaryPath = link = URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' }));
  const bytes = async (blob) => new Uint8Array(await blob.arrayBuffer());
  return {
    HandLandmarker, FaceLandmarker, vision, hand: await bytes(hand), face: await bytes(face),
    close() { tell = () => {}; coming.clear(); if (link) URL.revokeObjectURL(link); },
  };
}
