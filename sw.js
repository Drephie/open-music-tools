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
const CACHE_NAME = 'open-music-tools-v167';
const CDN_CACHE = 'open-music-tools-cdn-v1';
const MODEL_CACHE = 'open-music-tools-models-v1';
const PAGES_CACHE = 'open-music-tools-pages';
const MODEL_FILES = /\/shared\/vendor\/(onnxruntime|lv-chordia|beat-this|sc-former|bs-polarformer|whisper|salamander)\/[^/]+\.(wasm|mjs|onnx|json|mp3)$/;
const APP_SHELL = {
  'index.html': 'bf237c3dcd',
  'es/index.html': '5abb05ec8b',
  'it/index.html': '17bf051759',
  'hub/hub.css': '71ab9b78f8',
  'hub/hub.js': 'c3b6f69fa0',
  'hub/liquid.css': 'adaf280af7',
  'hub/liquid.js': '5498b0fc39',
  'hub/strings.js': 'e9064e9256',
  'hub/favicon.svg': '78998f1a0c',
  'hub/favicon-liquid.png': '84a5b075e5',
  'hub/logo-liquid.webp': 'cdea66db27',
  'hub/player-liquid.webp': '98292df930',
  'shared/theory.js': '952724e5c5',
  'shared/sound.js': '0f955e9d92',
  'shared/transport.js': '77142228b6',
  'shared/daily.js': '1a216a935c',
  'shared/ui/glass.css': '52af7f4f87',
  'shared/ui/glass.js': '36e9047fbd',
  'shared/ui/lesson-glass.css': '0826331a0c',
  'shared/ui/daily-glass.css': '081d536930',
  'shared/ui/daily.js': '9d39478498',
  'shared/ui/daily.css': 'd6234d4dda',
  'shared/offline.js': 'c103f3e59c',
  'shared/audio-session.js': '2a4f560d55',
  'shared/wake-lock.js': '9dacc6ec21',
  'shared/recorder.js': '22bb6a6224',
  'shared/recorder-worker.js': '0c9bb6b770',
  'shared/recorder-worklet.js': 'a217a36566',
  'shared/mp4.js': '8311ae2efe',
  'shared/ui/save-take.js': '39d69d8b82',
  'shared/microphone.js': 'ffba440db4',
  'shared/pitch.js': 'e6a1f2aa0b',
  'shared/chords.js': 'b33a9f422b',
  'shared/bars.js': '8875de5e6f',
  'shared/project.js': 'e68fdfec61',
  'shared/song-reader.js': 'b3931b83f1',
  'shared/chord-ear.js': '3b452a5479',
  'shared/chord-ear-rules.js': '64d7de3396',
  'shared/media-errors.js': '7e7f7b3d16',
  'shared/pitch-worklet.js': '0f0ee6e16a',
  'shared/analysis.js': 'd7e9713d1e',
  'shared/video-song.js': '6bcb4e5a84',
  'shared/youtube.js': '53840a5ccb',
  'shared/analysis-rules.js': '117e0c2b0e',
  'shared/analysis-worker.js': 'eeef795554',
  'shared/project-file.js': '3a89ec24b4',
  'shared/beat-rules.js': 'f8719c3734',
  'shared/chord-model.js': '5cca12e8d0',
  'shared/chord-model-worker.js': '6c0b3caafa',
  'shared/model-files.js': '1cb5d25624',
  'shared/cqt.js': '7457d4d6c7',
  'shared/stems.js': 'eb1f6a53cf',
  'shared/stems-rules.js': '05eb0e7f37',
  'shared/stems-worker.js': '51931b6181',
  'shared/stems-levels.js': 'ff20de163d',
  'shared/stems-levels-data.js': '76220b08b7',
  'shared/vision-files.js': '510f3019e0',
  'shared/voice-file.js': 'a14f64f379',
  'shared/lyrics.js': 'e8adf9ae26',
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
  'shared/ui/themes.css': 'e6fd80f852',
  'shared/ui/select.css': '2c94625a63',
  'shared/ui/switch.css': '79e4c5ca15',
  'shared/ui/select.js': '0e09a29893',
  'shared/progress.js': 'c26ce06dcc',
  'shared/progress-ids.js': '84b7056cd7',
  'shared/qr.js': '7d1d9cded4',
  'shared/ui/move-progress.js': 'cb74318642',
  'shared/ui/move-progress.css': '0192677c79',
  'shared/ui/modal.js': 'b7b3d0c35c',
  'shared/ui/mic-notice.js': '64f575d3cf',
  'shared/ui/i18n.js': '5fba70fd30',
  'shared/ui/seo.js': '443602b437',
  'shared/ui/song-wait.css': '50e747aae6',
  'shared/ui/song-wait.js': '0ee2efe549',
  'shared/ui/strings.js': '7f207ef173',
  'shared/ui/page.css': '0549af1b29',
  'shared/ui/page.js': '5033022152',
  'shared/ui/xmas-lights.js': 'c9ff9165c9',
  'shared/ui/look-early.js': '7ca8844edb',
  'shared/ui/bug-report.js': '54729b40d1',
  'shared/ui/hearing.js': '3cf2573233',
  'shared/ui/accidentals.js': 'f6808baf75',
  'shared/ui/keyboard.js': '2762b625f5',
  'shared/ui/keyboard.css': '18eb33f98e',
  'shared/ui/camera-look.css': 'eac5fd53a8',
  'shared/fonts/fonts.css': '5714352df2',
  'shared/fonts/archivo.woff2': 'bd9a8caa51',
  'shared/fonts/asap.woff2': '378e5ba876',
  'shared/fonts/azeret-mono.woff2': '358971a0ea',
  'shared/fonts/epilogue.woff2': '295256ffb8',
  'shared/fonts/jetbrains-mono.woff2': '03025ea79e',
  'shared/fonts/literata.woff2': 'b8dfb5a4d3',
  'shared/fonts/nunito.woff2': '8758a17ceb',
  'shared/fonts/rajdhani.woff2': '28986c6e90',
  'shared/fonts/red-hat-display.woff2': '7355b16c9f',
  'shared/fonts/roundo.woff2': '74481965a4',
  'shared/fonts/sora.woff2': 'd1df497ac5',
  'choordination/index.html': '0f9afa30dc',
  'es/choordination/index.html': '6911e4a144',
  'it/choordination/index.html': '1961919a1e',
  'choordination/hands.css': 'f60df9c8ad',
  'choordination/hands.webp': 'd30b0f935c',
  'choordination/hands-shape.webp': 'bef0f02653',
  'choordination/hands-glass.webp': 'e434ac6593',
  'choordination/manifest.json': '7bfe7009b4',
  'choordination/favicon.svg': '979c30f7d7',
  'choordination/favicon-liquid.png': '0860ffc035',
  'choordination/card-liquid.webp': '7d4aaa8897',
  'choordination/touch-icon.png': 'd695a344b3',
  'chordigits/index.html': '34d66852a5',
  'es/chordigits/index.html': 'db3ce2c662',
  'it/chordigits/index.html': '3aa07ddea1',
  'chordigits/chordigits.css': '784b1d0736',
  'chordigits/chordigits.js': 'b34d5bf739',
  'chordigits/strings.js': '28223328ae',
  'chordigits/manifest.json': 'dc4d425228',
  'chordigits/favicon.svg': '5fc53bbc77',
  'chordigits/favicon-liquid.png': '5c282b8b57',
  'chordigits/hands.webp': '62004a0d8d',
  'chordigits/hands-shape.webp': '6865138b45',
  'chordigits/hands-glass.webp': '3b7e83a0fa',
  'chordigits/card-liquid.webp': '5cb07632cc',
  'metronome/index.html': '57ed87478a',
  'es/metronome/index.html': '2392ab7a15',
  'it/metronome/index.html': 'ac3f04213f',
  'metronome/metronome.css': '386c8ad20a',
  'metronome/metronome.js': 'a3a7f06ba9',
  'metronome/strings.js': 'a734337420',
  'metronome/favicon.svg': '1895c06f3b',
  'metronome/favicon-liquid.png': 'e62dda304e',
  'metronome/card-liquid.webp': '27da45c008',
  'metronome/icon-liquid.webp': 'c3591f32bf',
  'piano/index.html': '6b9a36ca3f',
  'es/piano/index.html': '185b59f244',
  'it/piano/index.html': '90da1dea01',
  'piano/piano.css': '7f2420d502',
  'piano/piano.js': 'b1d6a6112a',
  'piano/record.js': '201bb67526',
  'piano/metronome.js': 'ba0f5bfbb7',
  'piano/strings.js': '449e6d9009',
  'piano/favicon.svg': 'a20d0cc86e',
  'piano/favicon-liquid.png': '97a18ef71f',
  'piano/card-liquid.webp': '2e3cd440a1',
  'ear-trainer/index.html': '6ac0026268',
  'es/ear-trainer/index.html': '272618fb4f',
  'it/ear-trainer/index.html': '78f0f819ce',
  'ear-trainer/ear-trainer.css': '14e51090be',
  'ear-trainer/ear-trainer.js': 'c259b358ce',
  'ear-trainer/questions.js': 'c99a0887cc',
  'ear-trainer/course.js': '014edce80a',
  'ear-trainer/course-strings.js': '6caa4c5f3b',
  'ear-trainer/strings.js': '0173a52823',
  'ear-trainer/favicon.svg': 'be7583d8fb',
  'ear-trainer/favicon-liquid.png': '6502023ba0',
  'ear-trainer/card-liquid.webp': '78541d94ff',
  'ear-trainer/icon-liquid.webp': 'c52808525d',
  'intervle/index.html': 'a33950e46a',
  'es/intervle/index.html': '1f135e2680',
  'it/intervle/index.html': '9926568378',
  'intervle/intervle.css': 'bb4c227c5a',
  'intervle/intervle.js': 'efb64510d0',
  'intervle/game.js': '73d3f8e4ed',
  'intervle/puzzles.js': '0e78ba5e93',
  'intervle/strings.js': '1aac237837',
  'intervle/favicon.svg': 'ea9f3d0479',
  'intervle/favicon-liquid.png': '137bae2020',
  'intervle/card-liquid.webp': '0046e39cfe',
  'falls-flat/index.html': 'c7fd3bc5db',
  'es/falls-flat/index.html': '1778416724',
  'it/falls-flat/index.html': 'b42f8644af',
  'falls-flat/falls-flat.css': '8150dac8a9',
  'falls-flat/falls-flat.js': 'e8fdc0a312',
  'falls-flat/game.js': 'ddb83a2994',
  'falls-flat/strings.js': '7129b21bc8',
  'falls-flat/favicon.svg': 'd80ea6e23a',
  'falls-flat/favicon-liquid.png': '1993cc219a',
  'falls-flat/card-liquid.webp': '5a0b94b864',
  'stringalong/index.html': '2d120810a3',
  'es/stringalong/index.html': '281c1d1ed7',
  'it/stringalong/index.html': '261bb2c45b',
  'stringalong/stringalong.css': '786aaec309',
  'stringalong/stringalong.js': '7f674e7537',
  'stringalong/game.js': '0007213dfc',
  'stringalong/songs.js': '471b8cb687',
  'stringalong/strings.js': '3e6d42bedc',
  'stringalong/favicon.svg': '17ef561768',
  'stringalong/favicon-liquid.png': '48ee61dcc6',
  'stringalong/card-liquid.webp': '2e5041325c',
  'bpm-key-finder/index.html': '79d6f1ccbd',
  'es/bpm-key-finder/index.html': 'ce0cf0e9d7',
  'it/bpm-key-finder/index.html': '6ad4465ae8',
  'bpm-key-finder/bpm-key-finder.css': '093e20865a',
  'bpm-key-finder/bpm-key-finder.js': 'fc3e5ab795',
  'bpm-key-finder/strings.js': '7cfdc401ae',
  'bpm-key-finder/favicon.svg': 'dfce1e277a',
  'bpm-key-finder/favicon-liquid.png': '06d5f7e12d',
  'bpm-key-finder/card-liquid.webp': '470e862f79',
  'bpm-key-finder/icon-liquid.webp': '18c1da676e',
  'chord-finder/index.html': '884a96ad6d',
  'es/chord-finder/index.html': 'c8f3f26a51',
  'it/chord-finder/index.html': 'a83ca4206e',
  'chord-finder/chord-finder.css': 'a5c376d173',
  'chord-finder/chord-finder.js': '2dc462c6e2',
  'chord-finder/snake.js': 'f2d802991e',
  'shared/song-player.js': '66a7effdc6',
  'shared/song-words.js': '5bb9193bd2',
  'shared/syllables.js': '16575232d5',
  'chord-finder/pdf.js': 'a97f376e6f',
  'chord-finder/strings.js': '617f179da8',
  'chord-finder/favicon.svg': 'db342196b8',
  'chord-finder/favicon-liquid.png': '99d701c35a',
  'chord-finder/card-liquid.webp': '9c145beaed',
  'chord-finder/icon-liquid.webp': 'ccb501c000',
  'learn-a-song/index.html': '8c08b33ab0',
  'es/learn-a-song/index.html': 'bb2224c100',
  'it/learn-a-song/index.html': '8e9bf3e824',
  'learn-a-song/learn-a-song.css': '0262152452',
  'learn-a-song/learn-a-song.js': '8b8c421711',
  'learn-a-song/hands.js': '646481d505',
  'learn-a-song/hands.webp': 'c5d82e347d',
  'learn-a-song/hands-shape.webp': '9509c4d6d7',
  'learn-a-song/hands-shadow.webp': '701baf88c1',
  'learn-a-song/hands-glass.webp': '6fe2ebff6b',
  'learn-a-song/shapes.js': '531ee20553',
  'learn-a-song/lesson.js': 'c760f8d277',
  'learn-a-song/practice-player.js': 'aa5d88437a',
  'learn-a-song/strings.js': '2145e94e0c',
  'learn-a-song/favicon.svg': '6003f7e9fc',
  'learn-a-song/favicon-liquid.png': 'de3d901b84',
  'learn-a-song/card-liquid.webp': 'ae18b0d3ee',
  'learn-a-song/icon-liquid.webp': '577540bc21',
  'key-speed-changer/index.html': 'fd79f3527c',
  'es/key-speed-changer/index.html': '02e5b55878',
  'it/key-speed-changer/index.html': '26b23b9519',
  'key-speed-changer/key-speed-changer.css': '83a675f8d5',
  'key-speed-changer/key-speed-changer.js': '4f6f4c10e0',
  'key-speed-changer/rules.js': '1b4a15a797',
  'key-speed-changer/engine.js': '5caaf6c59f',
  'key-speed-changer/limiter.js': 'c67505405f',
  'key-speed-changer/limiter-worklet.js': '1692d98987',
  'key-speed-changer/worker.js': '6877ce89a3',
  'key-speed-changer/strings.js': '87b7b404df',
  'key-speed-changer/favicon.svg': 'db89578bc7',
  'key-speed-changer/favicon-liquid.png': '78f96b45b4',
  'key-speed-changer/card-liquid.webp': 'e017b83ef2',
  'key-speed-changer/icon-liquid.webp': '9b909e2951',
  'vocal-splitter/index.html': '84e7830f33',
  'es/vocal-splitter/index.html': '4c494ff9ef',
  'it/vocal-splitter/index.html': 'b86d29c9df',
  'vocal-splitter/vocal-splitter.css': 'e34193cd20',
  'vocal-splitter/vocal-splitter.js': 'e2820b47ee',
  'vocal-splitter/rules.js': 'f37c7a892a',
  'vocal-splitter/files.js': '82f3b63d38',
  'vocal-splitter/worker.js': '7cb15ea55b',
  'vocal-splitter/strings.js': '8a828a96b5',
  'vocal-splitter/favicon.svg': '1c249c1487',
  'vocal-splitter/favicon-liquid.png': 'dbda9f0a95',
  'vocal-splitter/card-liquid.webp': 'a6f45631fd',
  'vocal-splitter/icon-liquid.webp': '15f1f2f3f1',
  'karaoke-maker/index.html': '322357b79b',
  'es/karaoke-maker/index.html': '6217cd684c',
  'it/karaoke-maker/index.html': 'b766f9b456',
  'karaoke-maker/karaoke-maker.css': 'f964f644ea',
  'karaoke-maker/karaoke-maker.js': '6e40497afb',
  'karaoke-maker/rules.js': 'a401a37f56',
  'karaoke-maker/strings.js': '955faa4583',
  'karaoke-maker/favicon.svg': 'e60f2af713',
  'karaoke-maker/favicon-liquid.png': 'eed1c215b2',
  'karaoke-maker/card-liquid.webp': 'fea2238f61',
  'karaoke-maker/icon-liquid.webp': 'a30895d16e',
  'jam-machine/index.html': 'b017f36f4a',
  'es/jam-machine/index.html': '7978bddcef',
  'it/jam-machine/index.html': '2f485f579b',
  'jam-machine/jam-machine.css': '04b3235ca8',
  'jam-machine/jam-machine.js': '0e9d04dd38',
  'jam-machine/jam.js': '67ccea820d',
  'jam-machine/styles.js': 'c610b3b30a',
  'jam-machine/band.js': '8a1533bca4',
  'jam-machine/strings.js': 'facb9218c3',
  'jam-machine/favicon.svg': '6d688f4ea2',
  'jam-machine/favicon-liquid.png': '79a1cb181f',
  'jam-machine/card-liquid.webp': '1adebe67c1',
  'jam-machine/drums/kick.wav': '8a6c4a484d',
  'jam-machine/drums/snare.wav': 'da49c2e8b5',
  'jam-machine/drums/rim.wav': 'b06568ad0f',
  'jam-machine/drums/hat.wav': '15a8fb5702',
  'jam-machine/drums/hat-open.wav': '7e64299948',
  'jam-machine/drums/ride.wav': 'a7c0dd090e',
  'vocal-tuner/index.html': '0020f2d054',
  'es/vocal-tuner/index.html': 'be85a56f7c',
  'it/vocal-tuner/index.html': 'a8122bb67f',
  'vocal-tuner/vocal-tuner.css': '23642a13b2',
  'vocal-tuner/vocal-tuner.js': '851a3492d7',
  'vocal-tuner/view-early.js': '46273a0bda',
  'vocal-tuner/ball.js': '334103bc28',
  'vocal-tuner/strings.js': 'aba028ad59',
  'vocal-tuner/favicon.svg': 'f21760625d',
  'vocal-tuner/favicon-liquid.png': 'b18a1fd7c5',
  'vocal-tuner/card-liquid.webp': '087710d1d0',
  'vocal-tuner/icon-liquid.webp': 'c421e25708',
  'instrument-tuner/index.html': 'b6d2bdfca8',
  'es/instrument-tuner/index.html': '99cb3fc54d',
  'it/instrument-tuner/index.html': '2040f8fcb7',
  'instrument-tuner/instrument-tuner.css': 'd31eca66a9',
  'instrument-tuner/instrument-tuner.js': '87dbc7ba7e',
  'instrument-tuner/tunings.js': 'd7e43b94ee',
  'instrument-tuner/strings-view.js': '537864fd7b',
  'instrument-tuner/strings.js': '13ca916fe5',
  'instrument-tuner/favicon.svg': 'fd374cbd6f',
  'instrument-tuner/favicon-liquid.png': 'c523a0de8e',
  'instrument-tuner/card-liquid.webp': '1a5d6bf6d5',
  'instrument-tuner/icon-liquid.webp': 'fb74c7bda8',
  'pitch-detector/index.html': '43eec8345f',
  'shared/pitch-line.js': '699d2058ff',
  'shared/ui/pitch-graph.js': 'e47b282f79',
  'pitch-detector/favicon.svg': 'f21760625d',
  'pitch-training/index.html': 'a4949528e7',
  'es/pitch-training/index.html': '902abcf7e3',
  'it/pitch-training/index.html': '989c1ba89a',
  'pitch-training/pitch-training.css': '1cf52ce13d',
  'pitch-training/pitch-training.js': '9bf0ffc473',
  'pitch-training/exercises.js': 'e2b4cd516b',
  'pitch-training/score.js': '49fdd686e2',
  'pitch-training/strings.js': '6d06ee7f07',
  'pitch-training/favicon.svg': 'db20133543',
  'pitch-training/favicon-liquid.png': 'a40240e5c1',
  'pitch-training/card-liquid.webp': 'ee36febb3b',
  'pitch-training/icon-liquid.webp': 'a02f7d264e',
  'harmony-trainer/index.html': 'e24c8397d4',
  'es/harmony-trainer/index.html': 'fa9b82f452',
  'it/harmony-trainer/index.html': '1c05924224',
  'harmony-trainer/harmony-trainer.css': '1873296cf5',
  'harmony-trainer/harmony-trainer.js': 'b3c1942cec',
  'harmony-trainer/parts.js': 'aaa81e83bc',
  'harmony-trainer/course.js': '3310989e38',
  'harmony-trainer/score.js': '95318e07d8',
  'harmony-trainer/strings.js': '7ae6fc76fe',
  'harmony-trainer/favicon.svg': '1c537e10eb',
  'harmony-trainer/favicon-liquid.png': '54d7a9a30e',
  'harmony-trainer/card-liquid.webp': '1bb2b2fed3',
  'harmony-trainer/icon-liquid.webp': '7f6c74bc33',
  'shared/streak.js': '9610f7938d',
  'shared/ui/course-path.js': '7c85df4874',
  'shared/ui/voice-finder.js': '42cb083342',
  'shared/ui/voice-finder.css': '968f5a13be',
  'shared/voice-type.js': 'f1034966d1',
  'shared/ui/lesson-card.js': '0ccd01dd00',
  'shared/ui/course-path.css': 'c8af43238f',
  'shared/ui/lesson.css': '7d3d17618a',
  'music-theory/index.html': '753ff01295',
  'es/music-theory/index.html': '259b9c8ab0',
  'it/music-theory/index.html': '87de530a50',
  'music-theory/music-theory.css': '490f4ec639',
  'music-theory/music-theory.js': 'b70bf08e1b',
  'music-theory/why.js': '5ca5f1a78e',
  'music-theory/course.js': '63a0c7783c',
  'music-theory/strings.js': '17f46a5596',
  'music-theory/favicon.svg': '14510e3feb',
  'music-theory/favicon-liquid.png': 'feaa38461d',
  'music-theory/card-liquid.webp': 'eade31d850',
  'music-theory/icon-liquid.webp': '855c532ee0',
  'shared/ui/staff.js': '13bbcd4d02',
  'privacy/index.html': '573585475b',
  'es/privacy/index.html': 'bf17b9bb38',
  'it/privacy/index.html': '8fa36c43a5',
  'terms/index.html': '6b81f0083d',
  'es/terms/index.html': 'aa24b9f7b7',
  'it/terms/index.html': 'fda272e113',
  'legal/legal.css': '450ddb517d',
  'legal/legal.js': '62254b3e5a',
  'legal/details.js': '46fbe41b37',
  'legal/strings.js': '01a4d67383',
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
