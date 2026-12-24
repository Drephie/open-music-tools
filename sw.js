/* Open Music Tools service worker: one worker for the whole hub (scope: the
 * folder this file is in). Tools register it with shared/offline.js.
 *
 * OUR OWN FILES (APP_SHELL: every page, script, style and font) are saved as one
 * set per version, in the cache named CACHE_NAME, and served from there first, so
 * a page opens without waiting for the network, and works offline.
 *   - A new version is downloaded in the background while the site is used (the
 *     browser looks for a changed sw.js on every page it opens), only the files
 *     that changed. Each file must have the fingerprint written in APP_SHELL: if
 *     one doesn't (GitHub's servers can still hand out the old one for a few
 *     minutes after a release), nothing is installed, the version in use stays,
 *     and the next visit tries again with what it already has. So a set is always whole.
 *   - The next page opened after that is the new version. A page that was already
 *     open goes on getting the files of the version it opened with (PAGES_CACHE
 *     remembers which), so files of two versions never mix.
 *   - Files are saved without their ?query, so a shared link with tracking bits
 *     still opens offline. A file that isn't in the set comes from the network.
 * On this computer (localhost, or its Wi-Fi address for a phone) our files come
 * from the network first instead, so a change shows at once, and fingerprints
 * aren't checked. The address live.localhost behaves like the real site.
 *
 * CDN files (Tone.js, MediaPipe WASM + .task models) are
 * pinned versions, so they are saved the first time they are used, in their own
 * cache (CDN_CACHE) that survives CACHE_NAME bumps: about 20 MB not downloaded again
 * at each release. The chord models and the engine that runs them (our own
 * files, MODEL_FILES, about 8 MB to download), the vocals splitter's (about
 * 35 MB; the Vocal Splitter's Best 54 MB more) and the words' (about 77 MB, or 250 MB for the bigger
 * model) work the same way in MODEL_CACHE, and so do the piano's recordings
 * (1.2 MB; until v146 they came from tonejs.github.io). The Chord Finder fetches them all
 * while it hears the first song (shared/model-files.js, which also keeps them
 * itself until this worker runs); the bigger words model only when it is chosen.
 *
 * After changing any file, run   python3 tests/tools/site-lists.py
 * It writes the fingerprints and bumps CACHE_NAME when needed (release-check.sh
 * checks both). Add each new tool's files to APP_SHELL by hand, with '' as the
 * fingerprint. Bump CDN_CACHE only when a pinned CDN version changes, and
 * MODEL_CACHE only when a file in MODEL_FILES changes.
 */
const CACHE_NAME = 'open-music-tools-v158';
const CDN_CACHE = 'open-music-tools-cdn-v1';
const MODEL_CACHE = 'open-music-tools-models-v1';
const PAGES_CACHE = 'open-music-tools-pages';
const MODEL_FILES = /\/shared\/vendor\/(onnxruntime|lv-chordia|beat-this|sc-former|bs-polarformer|whisper|salamander)\/[^/]+\.(wasm|mjs|onnx|json|mp3)$/;
const APP_SHELL = {
  'index.html': '3b6f4c652b',
  'hub/hub.css': 'bc4bef5031',
  'hub/hub.js': '38dec7e3fb',
  'hub/liquid.css': '2a3f601cd8',
  'hub/liquid.js': 'fa1febefc6',
  'hub/strings.js': '8dc4f3323d',
  'hub/favicon.svg': '78998f1a0c',
  'hub/favicon-liquid.png': '84a5b075e5',
  'hub/logo-liquid.webp': 'cdea66db27',
  'hub/player-liquid.webp': '98292df930',
  'shared/theory.js': 'd936cdb735',
  'shared/sound.js': '0f955e9d92',
  'shared/transport.js': 'd4e8ce7473',
  'shared/daily.js': 'cac9672d86',
  'shared/ui/glass.css': 'e7a546fe81',
  'shared/ui/glass.js': '36e9047fbd',
  'shared/ui/lesson-glass.css': '3145087d5a',
  'shared/ui/daily-glass.css': 'b0b626d40e',
  'shared/ui/daily.js': 'eeac5e0eeb',
  'shared/ui/daily.css': '2d02a1c482',
  'shared/offline.js': '8837c1e965',
  'shared/audio-session.js': '2a4f560d55',
  'shared/microphone.js': 'ffba440db4',
  'shared/pitch.js': 'e6a1f2aa0b',
  'shared/chords.js': 'b33a9f422b',
  'shared/bars.js': '8875de5e6f',
  'shared/project.js': '1dc9a61dd6',
  'shared/song-reader.js': 'b3931b83f1',
  'shared/chord-ear.js': '3b452a5479',
  'shared/chord-ear-rules.js': '64d7de3396',
  'shared/media-errors.js': '7e7f7b3d16',
  'shared/pitch-worklet.js': '0f0ee6e16a',
  'shared/analysis.js': 'b268756b74',
  'shared/video-song.js': 'c432accbff',
  'shared/analysis-rules.js': '117e0c2b0e',
  'shared/analysis-worker.js': 'eeef795554',
  'shared/project-file.js': '3a89ec24b4',
  'shared/beat-rules.js': 'f8719c3734',
  'shared/chord-model.js': '5cca12e8d0',
  'shared/chord-model-worker.js': '6c0b3caafa',
  'shared/model-files.js': '1cb5d25624',
  'shared/cqt.js': '7457d4d6c7',
  'shared/stems.js': '40ebf465fd',
  'shared/stems-rules.js': '05eb0e7f37',
  'shared/stems-worker.js': '51931b6181',
  'shared/stems-levels.js': 'ff20de163d',
  'shared/stems-levels-data.js': '76220b08b7',
  'shared/vision-files.js': '510f3019e0',
  'shared/voice-file.js': 'a14f64f379',
  'shared/lyrics.js': 'd9fbcd107a',
  'shared/lyrics-rules.js': 'b236b8dcc0',
  'shared/lyrics-worker.js': '705038cdf6',
  'shared/vendor/essentia/essentia-wasm.web.js': 'ea8891410d',
  'shared/vendor/essentia/essentia-wasm.web.wasm': '44cb2434da',
  'shared/vendor/essentia/essentia.js-core.umd.min.js': '0da8f699ee',
  'shared/vendor/signalsmith-stretch/SignalsmithStretch.mjs': '97530b11d5',
  'shared/vendor/lamejs/lamejs.js': '1c5f944911',
  'shared/wave.js': '32c631cfd8',
  'shared/hands.js': 'd646c18a9b',
  'shared/camera-look.js': '9243d135f2',
  'shared/ui/themes.css': 'aaf37a74f1',
  'shared/ui/select.css': '457acc42d5',
  'shared/ui/select.js': 'e073630e33',
  'shared/ui/modal.js': '3ffdeb1413',
  'shared/ui/mic-notice.js': 'cf41ee6688',
  'shared/ui/i18n.js': '6e8e9c4d3f',
  'shared/ui/seo.js': 'c8cd2f966c',
  'shared/ui/song-wait.css': 'd558d6ee75',
  'shared/ui/song-wait.js': '3977b0b269',
  'shared/ui/strings.js': '692fd11a87',
  'shared/ui/page.css': 'a4a0515dfb',
  'shared/ui/page.js': '8de98696b1',
  'shared/ui/xmas-lights.js': 'bb54ab6ed9',
  'shared/ui/look-early.js': '261af491e2',
  'shared/ui/bug-report.js': '6275fbb6e2',
  'shared/ui/hearing.js': 'edf140896c',
  'shared/ui/accidentals.js': 'f6808baf75',
  'shared/ui/keyboard.js': 'e46d8b70cd',
  'shared/ui/keyboard.css': '18eb33f98e',
  'shared/ui/camera-look.css': 'eac5fd53a8',
  'shared/fonts/fonts.css': 'd496cf6a21',
  'shared/fonts/archivo.woff2': 'bd9a8caa51',
  'shared/fonts/asap.woff2': '378e5ba876',
  'shared/fonts/azeret-mono.woff2': '358971a0ea',
  'shared/fonts/epilogue.woff2': '295256ffb8',
  'shared/fonts/familjen-grotesk.woff2': '6ccef1a3bb',
  'shared/fonts/jetbrains-mono.woff2': '03025ea79e',
  'shared/fonts/literata.woff2': 'b8dfb5a4d3',
  'shared/fonts/nunito.woff2': '8758a17ceb',
  'shared/fonts/rajdhani.woff2': '28986c6e90',
  'shared/fonts/red-hat-display.woff2': '7355b16c9f',
  'shared/fonts/roundo.woff2': '74481965a4',
  'shared/fonts/sora.woff2': 'd1df497ac5',
  'choordination/index.html': 'f7f444d173',
  'choordination/manifest.json': '7bfe7009b4',
  'choordination/favicon.svg': '979c30f7d7',
  'choordination/favicon-liquid.png': '0860ffc035',
  'choordination/card-liquid.webp': '7d4aaa8897',
  'choordination/touch-icon.png': 'd695a344b3',
  'chordigits/index.html': '2a9fa9ce1f',
  'chordigits/chordigits.css': '4108be3cea',
  'chordigits/chordigits.js': '3f81ff0835',
  'chordigits/strings.js': '55489118f6',
  'chordigits/manifest.json': 'dc4d425228',
  'chordigits/favicon.svg': '5fc53bbc77',
  'chordigits/favicon-liquid.png': '5c282b8b57',
  'chordigits/card-liquid.webp': '11ffcb0eb7',
  'metronome/index.html': '90565c07d5',
  'metronome/metronome.css': '3d6a35ba23',
  'metronome/metronome.js': 'd2cb50d4cd',
  'metronome/strings.js': 'a3399a7b01',
  'metronome/favicon.svg': '1895c06f3b',
  'metronome/favicon-liquid.png': 'e62dda304e',
  'metronome/card-liquid.webp': '27da45c008',
  'metronome/icon-liquid.webp': 'c3591f32bf',
  'piano/index.html': '876b6548da',
  'piano/piano.css': '5e732e7370',
  'piano/piano.js': 'ae08fe099c',
  'piano/strings.js': 'b675ff3900',
  'piano/favicon.svg': 'a20d0cc86e',
  'piano/favicon-liquid.png': '97a18ef71f',
  'piano/card-liquid.webp': '2e3cd440a1',
  'ear-trainer/index.html': 'cba465b5c1',
  'ear-trainer/ear-trainer.css': '09f0598249',
  'ear-trainer/ear-trainer.js': 'be39808d16',
  'ear-trainer/questions.js': 'c99a0887cc',
  'ear-trainer/course.js': '375346c9ed',
  'ear-trainer/course-strings.js': '1cce967f68',
  'ear-trainer/strings.js': '1fca18ce97',
  'ear-trainer/favicon.svg': '76e30906f0',
  'ear-trainer/favicon-liquid.png': '4ec1ac9925',
  'ear-trainer/card-liquid.webp': '514757bea1',
  'ear-trainer/icon-liquid.webp': 'cbc0af2cc4',
  'intervle/index.html': 'be40a9b1e5',
  'intervle/intervle.css': 'a2ff62a8d1',
  'intervle/intervle.js': 'ebffb05c28',
  'intervle/game.js': '73d3f8e4ed',
  'intervle/puzzles.js': '0e78ba5e93',
  'intervle/strings.js': '436c4fb363',
  'intervle/favicon.svg': 'ea9f3d0479',
  'intervle/favicon-liquid.png': '137bae2020',
  'intervle/card-liquid.webp': '0046e39cfe',
  'falls-flat/index.html': '0215762750',
  'falls-flat/falls-flat.css': '0857acb86e',
  'falls-flat/falls-flat.js': '3fc1b2e507',
  'falls-flat/game.js': 'ddb83a2994',
  'falls-flat/strings.js': 'f8dc993e47',
  'falls-flat/favicon.svg': 'd80ea6e23a',
  'falls-flat/favicon-liquid.png': '1993cc219a',
  'falls-flat/card-liquid.webp': '5a0b94b864',
  'bpm-key-finder/index.html': '8709e1d6ba',
  'bpm-key-finder/bpm-key-finder.css': '2cc0e63720',
  'bpm-key-finder/bpm-key-finder.js': '9c93cf2146',
  'bpm-key-finder/strings.js': 'f083070399',
  'bpm-key-finder/favicon.svg': 'dfce1e277a',
  'bpm-key-finder/favicon-liquid.png': '06d5f7e12d',
  'bpm-key-finder/card-liquid.webp': '470e862f79',
  'bpm-key-finder/icon-liquid.webp': '18c1da676e',
  'chord-finder/index.html': '89974e31c6',
  'chord-finder/chord-finder.css': '7ec1bba412',
  'chord-finder/chord-finder.js': '047aa4ceb2',
  'chord-finder/snake.js': 'f2d802991e',
  'chord-finder/player.js': 'ff46418803',
  'chord-finder/words.js': '0c8d881840',
  'chord-finder/syllables.js': 'd4f365fd7c',
  'chord-finder/pdf.js': '9db87f7124',
  'chord-finder/strings.js': 'b15d2d9a03',
  'chord-finder/favicon.svg': 'db342196b8',
  'chord-finder/favicon-liquid.png': '99d701c35a',
  'chord-finder/card-liquid.webp': '9c145beaed',
  'chord-finder/icon-liquid.webp': 'ccb501c000',
  'learn-a-song/index.html': '6963951be2',
  'learn-a-song/learn-a-song.css': '5b1668a3b5',
  'learn-a-song/learn-a-song.js': 'ad616e4742',
  'learn-a-song/shapes.js': '531ee20553',
  'learn-a-song/lesson.js': 'c760f8d277',
  'learn-a-song/practice-player.js': 'aa5d88437a',
  'learn-a-song/strings.js': '1433c27214',
  'learn-a-song/favicon.svg': '6003f7e9fc',
  'learn-a-song/favicon-liquid.png': 'de3d901b84',
  'learn-a-song/card-liquid.webp': 'ae18b0d3ee',
  'learn-a-song/icon-liquid.webp': '577540bc21',
  'key-speed-changer/index.html': 'bcc4cf865f',
  'key-speed-changer/key-speed-changer.css': 'e1c53c7288',
  'key-speed-changer/key-speed-changer.js': 'e1ec2bf008',
  'key-speed-changer/rules.js': '1b4a15a797',
  'key-speed-changer/engine.js': '5caaf6c59f',
  'key-speed-changer/limiter.js': 'c67505405f',
  'key-speed-changer/limiter-worklet.js': '1692d98987',
  'key-speed-changer/worker.js': '6877ce89a3',
  'key-speed-changer/strings.js': '25394e1bc8',
  'key-speed-changer/favicon.svg': 'db89578bc7',
  'key-speed-changer/favicon-liquid.png': '78f96b45b4',
  'key-speed-changer/card-liquid.webp': 'e017b83ef2',
  'key-speed-changer/icon-liquid.webp': '9b909e2951',
  'vocal-splitter/index.html': '32aaf5e5d9',
  'vocal-splitter/vocal-splitter.css': '77c64c65c0',
  'vocal-splitter/vocal-splitter.js': '83769a4304',
  'vocal-splitter/rules.js': 'e75f847056',
  'vocal-splitter/files.js': '82f3b63d38',
  'vocal-splitter/worker.js': '7cb15ea55b',
  'vocal-splitter/strings.js': 'e78b57db11',
  'vocal-splitter/favicon.svg': '1c249c1487',
  'vocal-splitter/favicon-liquid.png': 'dbda9f0a95',
  'vocal-splitter/card-liquid.webp': 'a6f45631fd',
  'vocal-splitter/icon-liquid.webp': '15f1f2f3f1',
  'jam-machine/index.html': '7a33e506df',
  'jam-machine/jam-machine.css': '6e40c2ed9f',
  'jam-machine/jam-machine.js': '70c6129e81',
  'jam-machine/jam.js': '67ccea820d',
  'jam-machine/styles.js': 'c610b3b30a',
  'jam-machine/band.js': '8a1533bca4',
  'jam-machine/strings.js': 'dd937530b0',
  'jam-machine/favicon.svg': '6d688f4ea2',
  'jam-machine/favicon-liquid.png': '79a1cb181f',
  'jam-machine/card-liquid.webp': '1adebe67c1',
  'jam-machine/drums/kick.wav': '8a6c4a484d',
  'jam-machine/drums/snare.wav': 'da49c2e8b5',
  'jam-machine/drums/rim.wav': 'b06568ad0f',
  'jam-machine/drums/hat.wav': '15a8fb5702',
  'jam-machine/drums/hat-open.wav': '7e64299948',
  'jam-machine/drums/ride.wav': 'a7c0dd090e',
  'vocal-tuner/index.html': 'a63172c720',
  'vocal-tuner/vocal-tuner.css': 'b170ccd47f',
  'vocal-tuner/vocal-tuner.js': 'b172b473d6',
  'vocal-tuner/view-early.js': '46273a0bda',
  'vocal-tuner/ball.js': '334103bc28',
  'vocal-tuner/strings.js': '477a482dc3',
  'vocal-tuner/favicon.svg': 'f21760625d',
  'vocal-tuner/favicon-liquid.png': 'b18a1fd7c5',
  'vocal-tuner/card-liquid.webp': '087710d1d0',
  'vocal-tuner/icon-liquid.webp': 'c421e25708',
  'instrument-tuner/index.html': '7a6d9da6c0',
  'instrument-tuner/instrument-tuner.css': '40e0cdcc0b',
  'instrument-tuner/instrument-tuner.js': 'dc819932c4',
  'instrument-tuner/tunings.js': 'd7e43b94ee',
  'instrument-tuner/strings-view.js': '537864fd7b',
  'instrument-tuner/strings.js': '0c6d7aceee',
  'instrument-tuner/favicon.svg': 'fd374cbd6f',
  'instrument-tuner/favicon-liquid.png': 'c523a0de8e',
  'instrument-tuner/card-liquid.webp': '1a5d6bf6d5',
  'instrument-tuner/icon-liquid.webp': 'fb74c7bda8',
  'pitch-detector/index.html': 'bbf8aa093e',
  'shared/pitch-line.js': '699d2058ff',
  'shared/ui/pitch-graph.js': '42921e1d3a',
  'pitch-detector/favicon.svg': 'f21760625d',
  'pitch-training/index.html': '5a2b57d5d8',
  'pitch-training/pitch-training.css': '9134ac3141',
  'pitch-training/pitch-training.js': '736d2eb089',
  'pitch-training/exercises.js': 'd7df9cda87',
  'pitch-training/score.js': '5a7c743fd6',
  'pitch-training/strings.js': '6f3e20de6c',
  'pitch-training/favicon.svg': 'db20133543',
  'pitch-training/favicon-liquid.png': 'a40240e5c1',
  'pitch-training/card-liquid.webp': 'ee36febb3b',
  'pitch-training/icon-liquid.webp': 'a02f7d264e',
  'harmony-trainer/index.html': 'ac43078612',
  'harmony-trainer/harmony-trainer.css': 'f71766297b',
  'harmony-trainer/harmony-trainer.js': 'bade2f7e26',
  'harmony-trainer/parts.js': 'e3b68820b5',
  'harmony-trainer/course.js': 'd9866b43ab',
  'harmony-trainer/score.js': 'c4363ece37',
  'harmony-trainer/strings.js': 'c4957cb1bf',
  'harmony-trainer/favicon.svg': '1c537e10eb',
  'harmony-trainer/favicon-liquid.png': '54d7a9a30e',
  'harmony-trainer/card-liquid.webp': '1bb2b2fed3',
  'harmony-trainer/icon-liquid.webp': '7f6c74bc33',
  'shared/streak.js': '031d83947c',
  'shared/ui/course-path.js': 'f88899a297',
  'shared/ui/course-path.css': '086b8a2e2b',
  'shared/ui/lesson.css': '61333d10b5',
  'music-theory/index.html': '0796588511',
  'music-theory/music-theory.css': '855cfb2da1',
  'music-theory/music-theory.js': 'ffc9ee0dee',
  'music-theory/course.js': 'a9620781b2',
  'music-theory/strings.js': 'd040bb4eb8',
  'music-theory/favicon.svg': '14510e3feb',
  'music-theory/favicon-liquid.png': 'feaa38461d',
  'music-theory/card-liquid.webp': 'eade31d850',
  'music-theory/icon-liquid.webp': '855c532ee0',
  'shared/ui/staff.js': '338acc0be3',
  'privacy/index.html': 'd55742cf05',
  'terms/index.html': '08ec14dbd4',
  'legal/legal.css': '7fa1483ed5',
  'legal/legal.js': '59b06babc0',
  'legal/details.js': 'c1ca3ae4e3',
  'legal/strings.js': 'c9802d24b0',
};
// Only our own caches are ever deleted: the hub may share its origin with other sites.
const OWN_CACHE = (k) => k.startsWith('open-music-tools-') || k.startsWith('choordination-');
const RUNTIME_HOSTS = [
  'cdnjs.cloudflare.com',   // Tone.js
  'cdn.jsdelivr.net',       // MediaPipe tasks-vision bundle + WASM
  'storage.googleapis.com'  // hand_landmarker.task, face_landmarker.task
];

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\]|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)$/.test(self.location.hostname);
const urlOf = (path) => new URL(path, self.location.href).href;

// --- INSTALL: the whole set, or nothing ---
async function hasFingerprint(res, fingerprint) {
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', await res.arrayBuffer()));
  return Array.from(sum.subarray(0, 5), (b) => b.toString(16).padStart(2, '0')).join('') === fingerprint;
}
async function saveSet() {
  const cache = await caches.open(CACHE_NAME);
  const versions = (await caches.keys()).filter((k) => OWN_CACHE(k) && ![CDN_CACHE, MODEL_CACHE, PAGES_CACHE].includes(k));
  const saveFile = async ([path, fingerprint]) => {
    const url = urlOf(path);
    // The same file may be here already, from the last version or a try that was cut short.
    for (const name of LOCAL ? [] : versions) {
      const kept = await caches.match(url, { cacheName: name });
      if (kept && await hasFingerprint(kept.clone(), fingerprint)) return name === CACHE_NAME ? undefined : cache.put(url, kept);
    }
    // 'no-cache': asks whether the browser's own copy is still right before using it.
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok || !(LOCAL || await hasFingerprint(res.clone(), fingerprint))) throw new Error(`not this version's file: ${path}`);
    return cache.put(url, res);
  };
  await Promise.all(Object.entries(APP_SHELL).map(saveFile));
}
self.addEventListener('install', (event) => {
  event.waitUntil(saveSet().then(() => self.skipWaiting()));
});

// --- WHICH VERSION EACH OPEN PAGE HAS ---
// { current: the CACHE_NAME in charge, pages: { id of an open page (or of its worker): its older CACHE_NAME } }
// A page that isn't in the list has the current version. It is written down
// because the browser stops this worker whenever it is idle.
const PAGES_KEY = urlOf('open-pages');
let openPages = null;
const readPages = () => caches.match(PAGES_KEY, { cacheName: PAGES_CACHE }).then((res) => (res ? res.json() : null));
const writePages = (state) => caches.open(PAGES_CACHE).then((c) => c.put(PAGES_KEY, new Response(JSON.stringify(state))));
async function versionOf(id) {
  if (!openPages) openPages = readPages().catch(() => null);
  const state = await openPages;
  return (state && state.pages[id]) || CACHE_NAME;
}

// Until v146 the piano's recordings came from another site: the ones this browser already
// has move to their new address, so the piano goes on working offline. Safe to run again.
async function movePiano() {
  const cdn = await caches.open(CDN_CACHE), models = await caches.open(MODEL_CACHE);
  for (const old of await cdn.keys()) {
    if (!old.url.startsWith('https://tonejs.github.io/audio/salamander/')) continue;
    const res = await cdn.match(old);
    if (res && res.ok) await models.put(urlOf(`shared/vendor/salamander/${old.url.split('/').pop()}`), res);
    await cdn.delete(old);
  }
}

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const before = await readPages(), pages = {};
    // No list: the version before (up to v144) took its files from the network, so its
    // open pages already have this version's files.
    if (before) {
      await new Promise((r) => { setTimeout(r, 100); });   // a page being opened right now counts too
      for (const page of await self.clients.matchAll({ type: 'all' })) {
        const version = before.pages[page.id] || before.current;
        if (version !== CACHE_NAME) pages[page.id] = version;
      }
    }
    openPages = null;
    await writePages({ current: CACHE_NAME, pages });
    await movePiano().catch(() => { /* fetched again when it is played */ });
    const keep = [CACHE_NAME, CDN_CACHE, MODEL_CACHE, PAGES_CACHE, ...Object.values(pages)];
    await Promise.all((await caches.keys()).filter((k) => OWN_CACHE(k) && !keep.includes(k)).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

// --- ANSWERS ---
// Our files are saved under their address without ?query; a folder is its index.html.
const keyOf = (url) => (url.origin + url.pathname).replace(/\/$/, '/index.html');
const saved = (key, version) => caches.match(key, { cacheName: version, ignoreVary: true });

async function savedFirst(event, key) {
  const req = event.request, opening = req.mode === 'navigate';
  const version = opening ? CACHE_NAME : await versionOf(event.clientId);
  if (version !== CACHE_NAME && event.resultingClientId) {
    // A worker started by an older page: its own files must be that version's too.
    const state = await openPages;
    state.pages[event.resultingClientId] = version;
    await writePages(state);
  }
  const hit = await saved(key, version);
  if (!hit) return fetch(req);
  // A page answered with a fresh Response keeps the address that was asked for.
  return opening ? new Response(hit.body, { status: hit.status, headers: hit.headers }) : hit;
}

function networkFirst(event, key) {
  const req = event.request;
  // A page is a navigation request, which can't be copied with other options: asked by its address.
  const fresh = req.mode === 'navigate' ? fetch(req.url, { cache: 'no-cache', redirect: 'manual' }) : fetch(new Request(req, { cache: 'no-cache' }));
  return fresh.then((res) => {
    if (res.ok && !key.includes('/tests/')) {
      const copy = res.clone();
      caches.open(CACHE_NAME).then((c) => c.put(key, copy));
    }
    return res;
  }).catch(async (err) => {
    const hit = await saved(key, CACHE_NAME);
    if (hit) return hit;
    throw err;
  });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  // Asking for a part of a file (Range) goes straight to the network: only whole files are saved.
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  if (!sameOrigin && !RUNTIME_HOSTS.includes(url.hostname)) return;

  const model = sameOrigin && MODEL_FILES.test(url.pathname);
  if (sameOrigin && !model) {
    event.respondWith((LOCAL ? networkFirst : savedFirst)(event, keyOf(url)));
    return;
  }

  // Immutable CDN assets and the models: cache-first.
  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && (res.ok || res.type === 'opaque')) {
          const copy = res.clone();
          caches.open(model ? MODEL_CACHE : CDN_CACHE).then((c) => c.put(req, copy));
        }
        return res;
      });
    })
  );
});
