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
const CACHE_NAME = 'open-music-tools-v155';
const CDN_CACHE = 'open-music-tools-cdn-v1';
const MODEL_CACHE = 'open-music-tools-models-v1';
const PAGES_CACHE = 'open-music-tools-pages';
const MODEL_FILES = /\/shared\/vendor\/(onnxruntime|lv-chordia|beat-this|sc-former|bs-polarformer|whisper|salamander)\/[^/]+\.(wasm|mjs|onnx|json|mp3)$/;
const APP_SHELL = {
  'index.html': '8c72d07acd',
  'hub/hub.css': 'b2bce8dd66',
  'hub/hub.js': 'e8081dcfad',
  'hub/liquid.css': '2a3f601cd8',
  'hub/liquid.js': 'fa1febefc6',
  'hub/strings.js': '8dc4f3323d',
  'hub/favicon.svg': '8d21447715',
  'hub/favicon-liquid.png': '84a5b075e5',
  'hub/logo-liquid.webp': 'cdea66db27',
  'hub/player-liquid.webp': '98292df930',
  'shared/theory.js': 'd936cdb735',
  'shared/sound.js': '02325545bc',
  'shared/transport.js': 'd4e8ce7473',
  'shared/daily.js': 'e479c9b169',
  'shared/ui/glass.css': '2a9b062d16',
  'shared/ui/glass.js': '36e9047fbd',
  'shared/ui/lesson-glass.css': '3145087d5a',
  'shared/ui/daily-glass.css': 'b0b626d40e',
  'shared/ui/daily.js': 'c46c4d15f7',
  'shared/ui/daily.css': '67ddc6c72c',
  'shared/offline.js': '8837c1e965',
  'shared/audio-session.js': '2a4f560d55',
  'shared/microphone.js': 'ffba440db4',
  'shared/pitch.js': '1f8c38e112',
  'shared/chords.js': 'b33a9f422b',
  'shared/bars.js': '8875de5e6f',
  'shared/project.js': '1dc9a61dd6',
  'shared/song-reader.js': 'b3931b83f1',
  'shared/chord-ear.js': '3b452a5479',
  'shared/chord-ear-rules.js': '64d7de3396',
  'shared/media-errors.js': 'a304407c6f',
  'shared/pitch-worklet.js': '0f0ee6e16a',
  'shared/analysis.js': '3668338159',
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
  'shared/ui/themes.css': '19b9ef5f79',
  'shared/ui/select.css': '4b371f95e7',
  'shared/ui/select.js': '995bd76260',
  'shared/ui/modal.js': '806e3b6d66',
  'shared/ui/mic-notice.js': '473bc67e04',
  'shared/ui/i18n.js': '6e8e9c4d3f',
  'shared/ui/seo.js': 'c8cd2f966c',
  'shared/ui/strings.js': 'fe8d3d27b8',
  'shared/ui/page.css': 'a2b7798c25',
  'shared/ui/page.js': 'b5e53bec16',
  'shared/ui/xmas-lights.js': 'bb54ab6ed9',
  'shared/ui/look-early.js': '26a2139a3b',
  'shared/ui/bug-report.js': '6275fbb6e2',
  'shared/ui/hearing.js': 'edf140896c',
  'shared/ui/accidentals.js': 'f6808baf75',
  'shared/ui/keyboard.js': 'e46d8b70cd',
  'shared/ui/keyboard.css': '18eb33f98e',
  'shared/ui/camera-look.css': '769a0384f7',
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
  'choordination/index.html': 'f648bbcc69',
  'choordination/manifest.json': '7bfe7009b4',
  'choordination/favicon.svg': '92048ce7e6',
  'choordination/favicon-liquid.png': '0860ffc035',
  'choordination/logo-liquid.webp': 'd1b853b6bb',
  'choordination/card-liquid.webp': '7d4aaa8897',
  'choordination/touch-icon.png': 'd695a344b3',
  'chordigits/index.html': 'd6b5ec3722',
  'chordigits/chordigits.css': '43697fd82e',
  'chordigits/chordigits.js': '2f3154c540',
  'chordigits/strings.js': '5e8df554ab',
  'chordigits/manifest.json': 'dc4d425228',
  'chordigits/favicon.svg': '9d0edd12f1',
  'chordigits/favicon-liquid.png': '5c282b8b57',
  'chordigits/card-liquid.webp': '11ffcb0eb7',
  'metronome/index.html': '83fc31a628',
  'metronome/metronome.css': '620110df83',
  'metronome/metronome.js': '96767a8878',
  'metronome/strings.js': '37964484e4',
  'metronome/favicon.svg': '99bf9ac599',
  'metronome/favicon-liquid.png': 'e62dda304e',
  'metronome/card-liquid.webp': '27da45c008',
  'metronome/icon-liquid.webp': 'c3591f32bf',
  'piano/index.html': '74d6dd31ca',
  'piano/piano.css': 'a4acb4db42',
  'piano/piano.js': 'c8ee141b7b',
  'piano/strings.js': 'ff5a6dded3',
  'piano/favicon.svg': '5f6665da10',
  'piano/favicon-liquid.png': '97a18ef71f',
  'piano/card-liquid.webp': '2e3cd440a1',
  'ear-trainer/index.html': '0bbc18ea20',
  'ear-trainer/ear-trainer.css': '5188ab87c7',
  'ear-trainer/ear-trainer.js': 'bca53a8ee6',
  'ear-trainer/questions.js': 'c99a0887cc',
  'ear-trainer/course.js': '375346c9ed',
  'ear-trainer/course-strings.js': '1cce967f68',
  'ear-trainer/strings.js': '9b093f5b60',
  'ear-trainer/favicon.svg': 'fb9abf2b82',
  'ear-trainer/favicon-liquid.png': '4ec1ac9925',
  'ear-trainer/card-liquid.webp': '514757bea1',
  'ear-trainer/icon-liquid.webp': 'cbc0af2cc4',
  'intervle/index.html': '0766441039',
  'intervle/intervle.css': 'c709c07375',
  'intervle/intervle.js': '0cc37036ef',
  'intervle/game.js': '96bc6b05b1',
  'intervle/puzzles.js': '0e78ba5e93',
  'intervle/strings.js': '2792cd4bcf',
  'intervle/favicon.svg': '723df26bf5',
  'intervle/favicon-liquid.png': '137bae2020',
  'intervle/card-liquid.webp': '0046e39cfe',
  'falls-flat/index.html': 'fc1b529958',
  'falls-flat/falls-flat.css': '21cd498710',
  'falls-flat/falls-flat.js': 'b136a39c68',
  'falls-flat/game.js': 'ddb83a2994',
  'falls-flat/strings.js': '190ee7dc71',
  'falls-flat/favicon.svg': '52a48c8a46',
  'falls-flat/favicon-liquid.png': '1993cc219a',
  'falls-flat/card-liquid.webp': '5a0b94b864',
  'bpm-key-finder/index.html': 'c4e1a0dc47',
  'bpm-key-finder/bpm-key-finder.css': 'f99f249b18',
  'bpm-key-finder/bpm-key-finder.js': 'b72657c78e',
  'bpm-key-finder/strings.js': '9fc0b29b0d',
  'bpm-key-finder/favicon.svg': 'cde814b3c2',
  'bpm-key-finder/favicon-liquid.png': '06d5f7e12d',
  'bpm-key-finder/card-liquid.webp': '470e862f79',
  'bpm-key-finder/icon-liquid.webp': '18c1da676e',
  'chord-finder/index.html': 'ead2266299',
  'chord-finder/chord-finder.css': 'ff4cc6a7fa',
  'chord-finder/chord-finder.js': '3a9592df16',
  'chord-finder/snake.js': 'f2d802991e',
  'chord-finder/player.js': 'ff46418803',
  'chord-finder/words.js': '0c8d881840',
  'chord-finder/syllables.js': 'd4f365fd7c',
  'chord-finder/pdf.js': '9db87f7124',
  'chord-finder/strings.js': 'fa9a174d0d',
  'chord-finder/favicon.svg': '39b67949f7',
  'chord-finder/favicon-liquid.png': '99d701c35a',
  'chord-finder/card-liquid.webp': '9c145beaed',
  'chord-finder/icon-liquid.webp': 'ccb501c000',
  'learn-a-song/index.html': '3e78760400',
  'learn-a-song/learn-a-song.css': '5b94a20a63',
  'learn-a-song/learn-a-song.js': '5e9f577076',
  'learn-a-song/shapes.js': '531ee20553',
  'learn-a-song/lesson.js': 'c760f8d277',
  'learn-a-song/practice-player.js': 'aa5d88437a',
  'learn-a-song/strings.js': 'efe25376b6',
  'learn-a-song/favicon.svg': 'b136f6b141',
  'learn-a-song/favicon-liquid.png': 'de3d901b84',
  'learn-a-song/card-liquid.webp': 'ae18b0d3ee',
  'learn-a-song/icon-liquid.webp': '577540bc21',
  'key-speed-changer/index.html': '5fb19b1205',
  'key-speed-changer/key-speed-changer.css': '2ad779bedc',
  'key-speed-changer/key-speed-changer.js': '85fe845ffe',
  'key-speed-changer/rules.js': '1b4a15a797',
  'key-speed-changer/engine.js': '5caaf6c59f',
  'key-speed-changer/limiter.js': 'c67505405f',
  'key-speed-changer/limiter-worklet.js': '1692d98987',
  'key-speed-changer/worker.js': '6877ce89a3',
  'key-speed-changer/strings.js': '843063c405',
  'key-speed-changer/favicon.svg': '2f815d9ee4',
  'key-speed-changer/favicon-liquid.png': '78f96b45b4',
  'key-speed-changer/card-liquid.webp': 'e017b83ef2',
  'key-speed-changer/icon-liquid.webp': '9b909e2951',
  'vocal-splitter/index.html': '13486ac82f',
  'vocal-splitter/vocal-splitter.css': '916df29c49',
  'vocal-splitter/vocal-splitter.js': 'cb38356c60',
  'vocal-splitter/rules.js': 'e75f847056',
  'vocal-splitter/files.js': '82f3b63d38',
  'vocal-splitter/worker.js': '7cb15ea55b',
  'vocal-splitter/strings.js': '19512a20e4',
  'vocal-splitter/favicon.svg': 'f2b9396c5f',
  'vocal-splitter/favicon-liquid.png': 'dbda9f0a95',
  'vocal-splitter/card-liquid.webp': 'a6f45631fd',
  'vocal-splitter/icon-liquid.webp': '15f1f2f3f1',
  'jam-machine/index.html': 'c0e79258db',
  'jam-machine/jam-machine.css': 'ac53a9914a',
  'jam-machine/jam-machine.js': '95cc560254',
  'jam-machine/jam.js': '67ccea820d',
  'jam-machine/styles.js': 'c610b3b30a',
  'jam-machine/band.js': '6028ac3cfb',
  'jam-machine/strings.js': '81bb3a4d1e',
  'jam-machine/favicon.svg': '7ea4099c89',
  'jam-machine/favicon-liquid.png': '79a1cb181f',
  'jam-machine/card-liquid.webp': '1adebe67c1',
  'jam-machine/drums/kick.wav': '8a6c4a484d',
  'jam-machine/drums/snare.wav': 'da49c2e8b5',
  'jam-machine/drums/rim.wav': 'b06568ad0f',
  'jam-machine/drums/hat.wav': '15a8fb5702',
  'jam-machine/drums/hat-open.wav': '7e64299948',
  'jam-machine/drums/ride.wav': 'a7c0dd090e',
  'vocal-tuner/index.html': 'a63172c720',
  'vocal-tuner/vocal-tuner.css': 'c4d391f2aa',
  'vocal-tuner/vocal-tuner.js': '396fbe9dbd',
  'vocal-tuner/view-early.js': '46273a0bda',
  'vocal-tuner/ball.js': '334103bc28',
  'vocal-tuner/strings.js': '80c4d94d41',
  'vocal-tuner/favicon.svg': '37dce1ed4b',
  'vocal-tuner/favicon-liquid.png': 'b18a1fd7c5',
  'vocal-tuner/card-liquid.webp': '087710d1d0',
  'vocal-tuner/icon-liquid.webp': 'c421e25708',
  'instrument-tuner/index.html': '7a6d9da6c0',
  'instrument-tuner/instrument-tuner.css': '2f7e30c270',
  'instrument-tuner/instrument-tuner.js': '199362898d',
  'instrument-tuner/tunings.js': 'd7e43b94ee',
  'instrument-tuner/strings-view.js': '537864fd7b',
  'instrument-tuner/strings.js': '6052feded8',
  'instrument-tuner/favicon.svg': '511b37467b',
  'instrument-tuner/favicon-liquid.png': 'c523a0de8e',
  'instrument-tuner/card-liquid.webp': '1a5d6bf6d5',
  'instrument-tuner/icon-liquid.webp': 'fb74c7bda8',
  'pitch-detector/index.html': 'bbf8aa093e',
  'shared/pitch-line.js': '699d2058ff',
  'shared/ui/pitch-graph.js': '7816c9f50b',
  'pitch-detector/favicon.svg': '8144e91a1c',
  'pitch-training/index.html': 'd84924d7e0',
  'pitch-training/pitch-training.css': '85ec781f0e',
  'pitch-training/pitch-training.js': 'df08a50961',
  'pitch-training/exercises.js': 'd7df9cda87',
  'pitch-training/score.js': '3f249c366c',
  'pitch-training/strings.js': 'ebc86402a3',
  'pitch-training/favicon.svg': 'edaf566779',
  'pitch-training/favicon-liquid.png': 'a40240e5c1',
  'pitch-training/card-liquid.webp': 'ee36febb3b',
  'pitch-training/icon-liquid.webp': 'a02f7d264e',
  'harmony-trainer/index.html': '479ea33d34',
  'harmony-trainer/harmony-trainer.css': 'fd82ce5149',
  'harmony-trainer/harmony-trainer.js': '475f65c984',
  'harmony-trainer/parts.js': 'e3b68820b5',
  'harmony-trainer/course.js': 'd9866b43ab',
  'harmony-trainer/score.js': '2f99356f6c',
  'harmony-trainer/strings.js': '95aadb07e0',
  'harmony-trainer/favicon.svg': '0c186bb4ec',
  'harmony-trainer/favicon-liquid.png': '54d7a9a30e',
  'harmony-trainer/card-liquid.webp': '1bb2b2fed3',
  'harmony-trainer/icon-liquid.webp': '7f6c74bc33',
  'shared/streak.js': '031d83947c',
  'shared/ui/course-path.js': 'ae6dbee479',
  'shared/ui/course-path.css': 'b045e52f6a',
  'music-theory/index.html': '3401f26a8d',
  'music-theory/music-theory.css': 'cc9c6bc77c',
  'music-theory/music-theory.js': '375966365a',
  'music-theory/course.js': 'a9620781b2',
  'music-theory/strings.js': 'b72ecc9e44',
  'music-theory/favicon.svg': '44d6e35169',
  'music-theory/favicon-liquid.png': 'feaa38461d',
  'music-theory/card-liquid.webp': 'eade31d850',
  'music-theory/icon-liquid.webp': '855c532ee0',
  'shared/ui/staff.js': '338acc0be3',
  'privacy/index.html': '16f8b0bd56',
  'terms/index.html': 'ceb92ba8ac',
  'legal/legal.css': '7fa1483ed5',
  'legal/legal.js': '57ef2c7e3f',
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
