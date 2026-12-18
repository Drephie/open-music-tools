/* Open Music Tools service worker: one worker for the whole hub (scope: the
 * folder this file is in). Tools register it with shared/offline.js.
 *
 * Caches the app shells (shared/ and each tool) plus heavyweight CDN assets
 * (Tone.js, MediaPipe WASM + .task models, Salamander piano samples) so
 * repeat visits load instantly and work offline once primed. The fonts are
 * our own files (shared/fonts/).
 * Same-origin files are network-first (past the browser's own short-lived
 * copies), so updates land on the next online visit; they are stored without
 * their ?query, so a shared link with tracking bits still opens offline.
 * CDN files are pinned versions, so they are cache-first, in their own cache
 * (CDN_CACHE) that survives CACHE_NAME bumps: about 20 MB not downloaded again
 * at each release. The chord models and the engine that runs them (our own
 * files, MODEL_FILES, about 8 MB to download), the vocals splitter's (about
 * 35 MB; the Vocal Splitter's Best 54 MB more) and the words' (about 77 MB, or 250 MB for the bigger
 * model) work the same way in MODEL_CACHE. The Chord Finder fetches them all
 * while it hears the first song (shared/model-files.js, which also keeps them
 * itself until this worker runs); the bigger words model only when it is chosen.
 * If the app shell can't be fully cached, the new worker doesn't install and the
 * old one keeps working.
 *
 * Bump CACHE_NAME whenever a cached file changes. Add each new tool's files
 * to APP_SHELL. Bump CDN_CACHE only when a pinned CDN version changes,
 * and MODEL_CACHE only when a file in MODEL_FILES changes.
 */
const CACHE_NAME = 'open-music-tools-v143';
const CDN_CACHE = 'open-music-tools-cdn-v1';
const MODEL_CACHE = 'open-music-tools-models-v1';
const MODEL_FILES = /\/shared\/vendor\/(onnxruntime|lv-chordia|beat-this|sc-former|bs-polarformer|whisper)\/[^/]+\.(wasm|mjs|onnx|json)$/;
const APP_SHELL = [
  './',
  'index.html',
  'hub/hub.css',
  'hub/hub.js',
  'hub/strings.js',
  'hub/favicon.svg',
  'shared/theory.js',
  'shared/sound.js',
  'shared/transport.js',
  'shared/daily.js',
  'shared/ui/daily.js',
  'shared/ui/daily.css',
  'shared/offline.js',
  'shared/pitch.js',
  'shared/chords.js',
  'shared/bars.js',
  'shared/project.js',
  'shared/song-reader.js',
  'shared/chord-ear.js',
  'shared/chord-ear-rules.js',
  'shared/media-errors.js',
  'shared/pitch-worklet.js',
  'shared/analysis.js',
  'shared/video-song.js',
  'shared/analysis-rules.js',
  'shared/analysis-worker.js',
  'shared/project-file.js',
  'shared/beat-rules.js',
  'shared/chord-model.js',
  'shared/chord-model-worker.js',
  'shared/model-files.js',
  'shared/cqt.js',
  'shared/stems.js',
  'shared/stems-rules.js',
  'shared/stems-worker.js',
  'shared/stems-levels.js',
  'shared/stems-levels-data.js',
  'shared/voice-file.js',
  'shared/lyrics.js',
  'shared/lyrics-rules.js',
  'shared/lyrics-worker.js',
  'shared/vendor/essentia/essentia-wasm.web.js',
  'shared/vendor/essentia/essentia-wasm.web.wasm',
  'shared/vendor/essentia/essentia.js-core.umd.min.js',
  'shared/vendor/signalsmith-stretch/SignalsmithStretch.mjs',
  'shared/vendor/lamejs/lamejs.js',
  'shared/wave.js',
  'shared/hands.js',
  'shared/camera-look.js',
  'shared/ui/themes.css',
  'shared/ui/select.css',
  'shared/ui/select.js',
  'shared/ui/modal.js',
  'shared/ui/i18n.js',
  'shared/ui/seo.js',
  'shared/ui/strings.js',
  'shared/ui/page.css',
  'shared/ui/page.js',
  'shared/ui/xmas-lights.js',
  'shared/ui/look-early.js',
  'shared/ui/bug-report.js',
  'shared/ui/hearing.js',
  'shared/ui/accidentals.js',
  'shared/ui/keyboard.js',
  'shared/ui/keyboard.css',
  'shared/ui/camera-look.css',
  'shared/fonts/fonts.css',
  'shared/fonts/archivo.woff2',
  'shared/fonts/asap.woff2',
  'shared/fonts/azeret-mono.woff2',
  'shared/fonts/epilogue.woff2',
  'shared/fonts/familjen-grotesk.woff2',
  'shared/fonts/jetbrains-mono.woff2',
  'shared/fonts/literata.woff2',
  'shared/fonts/nunito.woff2',
  'shared/fonts/rajdhani.woff2',
  'shared/fonts/red-hat-display.woff2',
  'shared/fonts/roundo.woff2',
  'shared/fonts/sora.woff2',
  'choordination/',
  'choordination/index.html',
  'choordination/manifest.json',
  'choordination/favicon.svg',
  'chordigits/',
  'chordigits/index.html',
  'chordigits/chordigits.css',
  'chordigits/chordigits.js',
  'chordigits/strings.js',
  'chordigits/manifest.json',
  'chordigits/favicon.svg',
  'metronome/',
  'metronome/index.html',
  'metronome/metronome.css',
  'metronome/metronome.js',
  'metronome/strings.js',
  'metronome/favicon.svg',
  'piano/',
  'piano/index.html',
  'piano/piano.css',
  'piano/piano.js',
  'piano/strings.js',
  'piano/favicon.svg',
  'ear-trainer/',
  'ear-trainer/index.html',
  'ear-trainer/ear-trainer.css',
  'ear-trainer/ear-trainer.js',
  'ear-trainer/questions.js',
  'ear-trainer/course.js',
  'ear-trainer/course-strings.js',
  'ear-trainer/strings.js',
  'ear-trainer/favicon.svg',
  'intervle/',
  'intervle/index.html',
  'intervle/intervle.css',
  'intervle/intervle.js',
  'intervle/game.js',
  'intervle/puzzles.js',
  'intervle/strings.js',
  'intervle/favicon.svg',
  'falls-flat/',
  'falls-flat/index.html',
  'falls-flat/falls-flat.css',
  'falls-flat/falls-flat.js',
  'falls-flat/game.js',
  'falls-flat/strings.js',
  'falls-flat/favicon.svg',
  'bpm-key-finder/',
  'bpm-key-finder/index.html',
  'bpm-key-finder/bpm-key-finder.css',
  'bpm-key-finder/bpm-key-finder.js',
  'bpm-key-finder/strings.js',
  'bpm-key-finder/favicon.svg',
  'chord-finder/',
  'chord-finder/index.html',
  'chord-finder/chord-finder.css',
  'chord-finder/chord-finder.js',
  'chord-finder/snake.js',
  'chord-finder/player.js',
  'chord-finder/words.js',
  'chord-finder/syllables.js',
  'chord-finder/pdf.js',
  'chord-finder/strings.js',
  'chord-finder/favicon.svg',
  'learn-a-song/',
  'learn-a-song/index.html',
  'learn-a-song/learn-a-song.css',
  'learn-a-song/learn-a-song.js',
  'learn-a-song/shapes.js',
  'learn-a-song/lesson.js',
  'learn-a-song/practice-player.js',
  'learn-a-song/strings.js',
  'learn-a-song/favicon.svg',
  'key-speed-changer/',
  'key-speed-changer/index.html',
  'key-speed-changer/key-speed-changer.css',
  'key-speed-changer/key-speed-changer.js',
  'key-speed-changer/rules.js',
  'key-speed-changer/engine.js',
  'key-speed-changer/limiter.js',
  'key-speed-changer/limiter-worklet.js',
  'key-speed-changer/worker.js',
  'key-speed-changer/strings.js',
  'key-speed-changer/favicon.svg',
  'vocal-splitter/',
  'vocal-splitter/index.html',
  'vocal-splitter/vocal-splitter.css',
  'vocal-splitter/vocal-splitter.js',
  'vocal-splitter/rules.js',
  'vocal-splitter/files.js',
  'vocal-splitter/worker.js',
  'vocal-splitter/strings.js',
  'vocal-splitter/favicon.svg',
  'jam-machine/',
  'jam-machine/index.html',
  'jam-machine/jam-machine.css',
  'jam-machine/jam-machine.js',
  'jam-machine/jam.js',
  'jam-machine/styles.js',
  'jam-machine/band.js',
  'jam-machine/strings.js',
  'jam-machine/favicon.svg',
  'jam-machine/drums/kick.wav',
  'jam-machine/drums/snare.wav',
  'jam-machine/drums/rim.wav',
  'jam-machine/drums/hat.wav',
  'jam-machine/drums/hat-open.wav',
  'jam-machine/drums/ride.wav',
  'vocal-tuner/',
  'vocal-tuner/index.html',
  'vocal-tuner/vocal-tuner.css',
  'vocal-tuner/vocal-tuner.js',
  'vocal-tuner/ball.js',
  'vocal-tuner/strings.js',
  'vocal-tuner/favicon.svg',
  'instrument-tuner/',
  'instrument-tuner/index.html',
  'instrument-tuner/instrument-tuner.css',
  'instrument-tuner/instrument-tuner.js',
  'instrument-tuner/tunings.js',
  'instrument-tuner/strings-view.js',
  'instrument-tuner/strings.js',
  'instrument-tuner/favicon.svg',
  'pitch-detector/',
  'pitch-detector/index.html',
  'pitch-detector/pitch-detector.css',
  'pitch-detector/pitch-detector.js',
  'shared/pitch-line.js',
  'shared/ui/pitch-graph.js',
  'pitch-detector/strings.js',
  'pitch-detector/favicon.svg',
  'pitch-training/',
  'pitch-training/index.html',
  'pitch-training/pitch-training.css',
  'pitch-training/pitch-training.js',
  'pitch-training/exercises.js',
  'pitch-training/score.js',
  'pitch-training/strings.js',
  'pitch-training/favicon.svg',
  'harmony-trainer/',
  'harmony-trainer/index.html',
  'harmony-trainer/harmony-trainer.css',
  'harmony-trainer/harmony-trainer.js',
  'harmony-trainer/parts.js',
  'harmony-trainer/course.js',
  'harmony-trainer/score.js',
  'harmony-trainer/strings.js',
  'harmony-trainer/favicon.svg',
  'shared/streak.js',
  'shared/ui/course-path.js',
  'shared/ui/course-path.css',
  'music-theory/',
  'music-theory/index.html',
  'music-theory/music-theory.css',
  'music-theory/music-theory.js',
  'music-theory/course.js',
  'music-theory/strings.js',
  'music-theory/favicon.svg',
  'shared/ui/staff.js',
  'privacy/',
  'privacy/index.html',
  'terms/',
  'terms/index.html',
  'legal/legal.css',
  'legal/legal.js',
  'legal/details.js',
  'legal/strings.js',
];
// Only our own caches are ever deleted: the hub may share its origin with other sites.
const OWN_CACHE = (k) => k.startsWith('open-music-tools-') || k.startsWith('choordination-');
const RUNTIME_HOSTS = [
  'cdnjs.cloudflare.com',   // Tone.js
  'cdn.jsdelivr.net',       // MediaPipe tasks-vision bundle + WASM
  'storage.googleapis.com', // hand_landmarker.task, face_landmarker.task
  'tonejs.github.io'        // Salamander piano samples
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      // 'reload': the files themselves, not the browser's copies from the last visit.
      .then((cache) => cache.addAll(APP_SHELL.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => OWN_CACHE(k) && k !== CACHE_NAME && k !== CDN_CACHE && k !== MODEL_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  if (!sameOrigin && !RUNTIME_HOSTS.includes(url.hostname)) return;

  const model = sameOrigin && MODEL_FILES.test(url.pathname);
  if (!model && (sameOrigin || req.mode === 'navigate')) {
    // App shell: network-first so updates land, cache fallback for offline.
    // A page is a navigation request, which can't be copied with other options.
    const fresh = req.mode === 'navigate' ? req : new Request(req, { cache: 'no-cache' });
    const key = sameOrigin ? url.origin + url.pathname : req;   // without ?utm=… and the like
    const keep = !sameOrigin || !url.pathname.includes('/tests/');
    event.respondWith(
      fetch(fresh)
        .then((res) => {
          if (res && res.ok && keep) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(key, copy));
          }
          return res;
        })
        .catch(() => caches.match(key, { ignoreSearch: true }))
    );
    return;
  }

  // Immutable CDN assets and the chord models: cache-first.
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
