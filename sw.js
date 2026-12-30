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
 * On this computer (localhost, or its Wi-Fi or hotspot address for a phone) our files come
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
const CACHE_NAME = 'open-music-tools-v180';
const CDN_CACHE = 'open-music-tools-cdn-v1';
const MODEL_CACHE = 'open-music-tools-models-v1';
const PAGES_CACHE = 'open-music-tools-pages';
const MODEL_FILES = /\/shared\/vendor\/(onnxruntime|lv-chordia|beat-this|sc-former|bs-polarformer|whisper|salamander)\/[^/]+\.(wasm|mjs|onnx|json|mp3)$/;
const APP_SHELL = {
  'mission/strings.js': 'bda78ed661',
  'index.html': '3bb0e3add0',
  'es/index.html': '67b591ac8d',
  'it/index.html': 'd5c5a0e34a',
  'hub/hub.css': '0a4559c74f',
  'hub/hub.js': '0c53028a63',
  'hub/liquid.css': 'b55620c276',
  'hub/liquid.js': 'b6cc07358d',
  'hub/strings.js': '93b6f942b0',
  'hub/favicon.svg': '1acefb5c05',
  'hub/favicon-liquid.png': 'e54c16fde0',
  'hub/logo-liquid.webp': 'cdea66db27',
  'hub/player-liquid.webp': '98292df930',
  'shared/theory.js': '952724e5c5',
  'shared/sound.js': '0f955e9d92',
  'shared/transport.js': '77142228b6',
  'shared/daily.js': 'cac9672d86',
  'shared/ui/glass.css': '1109ca5b50',
  'shared/ui/glass.js': '36e9047fbd',
  'shared/ui/lesson-glass.css': '0826331a0c',
  'shared/ui/daily-glass.css': '081d536930',
  'shared/ui/daily.js': 'f180ccd145',
  'shared/ui/daily.css': 'd6234d4dda',
  'shared/offline.js': 'c103f3e59c',
  'shared/audio-session.js': '2a4f560d55',
  'shared/wake-lock.js': '9dacc6ec21',
  'shared/recorder.js': '0f65addb0c',
  'shared/recorder-worker.js': '0c9bb6b770',
  'shared/recorder-worklet.js': 'a217a36566',
  'shared/record-picture.js': '7d7b4c272d',
  'shared/mp4.js': '8311ae2efe',
  'shared/ui/save-take.js': '39d69d8b82',
  'shared/microphone.js': 'ffba440db4',
  'shared/pitch.js': 'e6a1f2aa0b',
  'shared/chords.js': 'b33a9f422b',
  'shared/bars.js': '8875de5e6f',
  'shared/project.js': 'e68fdfec61',
  'shared/song-reader.js': 'b3931b83f1',
  'shared/song-guide.js': 'f93bd055d6',
  'shared/song-guide.css': '126b77626c',
  'shared/song-guide-strings.js': 'b0bf5101b1',
  'shared/song-guide-rules.js': 'd0667f1c91',
  'shared/guide-player.js': '6d26e792a6',
  'shared/chord-ear.js': '6a387a1f0b',
  'shared/chord-ear-rules.js': '7b8d5140bc',
  'shared/media-errors.js': '7e7f7b3d16',
  'shared/pitch-worklet.js': '0f0ee6e16a',
  'shared/analysis.js': 'd7e9713d1e',
  'shared/video-song.js': '6bcb4e5a84',
  'shared/youtube.js': '230e387ae2',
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
  'shared/hands.js': '03633ea01e',
  'shared/camera-look.js': '9243d135f2',
  'shared/ui/themes.css': 'e6fd80f852',
  'shared/ui/select.css': '2c94625a63',
  'shared/ui/switch.css': '79e4c5ca15',
  'shared/ui/select.js': '0e09a29893',
  'shared/progress.js': 'c26ce06dcc',
  'shared/progress-ids.js': '84b7056cd7',
  'shared/qr.js': '7d1d9cded4',
  'shared/ui/move-progress.js': '5ed9a1e74d',
  'shared/ui/move-progress.css': '1148c055f9',
  'shared/ui/modal.js': 'b7b3d0c35c',
  'shared/ui/mic-notice.js': '64f575d3cf',
  'shared/ui/i18n.js': '9104a72dc7',
  'shared/ui/seo.js': 'c34427ec1c',
  'shared/ui/song-wait.css': '50e747aae6',
  'shared/ui/song-wait.js': '0ee2efe549',
  'shared/ui/strings.js': '9bd7f6653e',
  'shared/ui/page.css': '51a0cad6a8',
  'shared/ui/page.js': '5033022152',
  'shared/ui/xmas-lights.js': 'c9ff9165c9',
  'shared/ui/look-early.js': '7ca8844edb',
  'shared/ui/bug-report.js': 'bedf51378e',
  'shared/ui/flat-text.js': '54f4967bcf',
  'shared/ui/find-words.js': '1f166304b6',
  'shared/ui/find-words.css': '8e0a6185e6',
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
  'choordination/index.html': '1633d53749',
  'es/choordination/index.html': 'b0bcd77f99',
  'it/choordination/index.html': '3fcbee0dd2',
  'choordination/hands.css': 'f60df9c8ad',
  'choordination/hands.webp': 'd30b0f935c',
  'choordination/hands-shape.webp': 'bef0f02653',
  'choordination/hands-glass.webp': 'e434ac6593',
  'choordination/manifest.json': '7bfe7009b4',
  'choordination/favicon.svg': '979c30f7d7',
  'choordination/favicon-liquid.png': '0860ffc035',
  'choordination/card-liquid.webp': '7d4aaa8897',
  'choordination/touch-icon.png': 'd695a344b3',
  'chordigits/index.html': '7d58a8559a',
  'es/chordigits/index.html': '0dd18e528d',
  'it/chordigits/index.html': 'fe5a47a0dd',
  'chordigits/chordigits.css': '1db5a33c36',
  'chordigits/chordigits.js': '190e2da196',
  'chordigits/strings.js': '289af76532',
  'chordigits/manifest.json': 'dc4d425228',
  'chordigits/favicon.svg': '5fc53bbc77',
  'chordigits/favicon-liquid.png': '5c282b8b57',
  'chordigits/hands.webp': '62004a0d8d',
  'chordigits/hands-colors.webp': 'd735ed8b1b',
  'chordigits/hands-colors-shape.webp': '5e47e3eee3',
  'chordigits/hands-colors-glass.webp': 'f7b9428f18',
  'chordigits/hands-shape.webp': '6865138b45',
  'chordigits/hands-glass.webp': '3b7e83a0fa',
  'chordigits/card-liquid.webp': '5cb07632cc',
  'metronome/index.html': '137292168c',
  'es/metronome/index.html': 'd822443503',
  'it/metronome/index.html': '983009ee88',
  'metronome/metronome.css': '386c8ad20a',
  'metronome/metronome.js': 'a3a7f06ba9',
  'metronome/strings.js': 'a734337420',
  'metronome/favicon.svg': '1895c06f3b',
  'metronome/favicon-liquid.png': 'e62dda304e',
  'metronome/card-liquid.webp': '27da45c008',
  'metronome/icon-liquid.webp': 'c3591f32bf',
  'piano/index.html': '142761e277',
  'es/piano/index.html': '5eaa784186',
  'it/piano/index.html': 'bbe8bbfa1f',
  'piano/piano.css': '21e29073eb',
  'piano/piano.js': 'db191dc640',
  'piano/strings.js': '2d2ea1630d',
  'piano/record.js': '201bb67526',
  'piano/metronome.js': 'ba0f5bfbb7',
  'piano/favicon.svg': 'a20d0cc86e',
  'piano/favicon-liquid.png': '97a18ef71f',
  'piano/card-liquid.webp': '2e3cd440a1',
  'ear-trainer/index.html': 'bbfc1a356b',
  'es/ear-trainer/index.html': '8ac4e10831',
  'it/ear-trainer/index.html': '60d435424d',
  'ear-trainer/ear-trainer.css': 'ee0e9437b1',
  'ear-trainer/ear-trainer.js': 'c259b358ce',
  'ear-trainer/questions.js': 'c99a0887cc',
  'ear-trainer/course.js': '014edce80a',
  'ear-trainer/course-strings.js': 'f17bfd8450',
  'ear-trainer/strings.js': '0173a52823',
  'ear-trainer/favicon.svg': 'be7583d8fb',
  'ear-trainer/favicon-liquid.png': '6502023ba0',
  'ear-trainer/card-liquid.webp': '78541d94ff',
  'ear-trainer/icon-liquid.webp': 'c52808525d',
  'intervle/index.html': '6bb25be334',
  'es/intervle/index.html': 'e8e0112554',
  'it/intervle/index.html': 'ad2df9f73b',
  'intervle/intervle.css': 'bb4c227c5a',
  'intervle/intervle.js': 'efb64510d0',
  'intervle/game.js': '73d3f8e4ed',
  'intervle/puzzles.js': '0e78ba5e93',
  'intervle/strings.js': '1aac237837',
  'intervle/favicon.svg': 'ea9f3d0479',
  'intervle/favicon-liquid.png': '137bae2020',
  'intervle/card-liquid.webp': '0046e39cfe',
  'falls-flat/index.html': '8e30ffc6e1',
  'es/falls-flat/index.html': '90394b2bb3',
  'it/falls-flat/index.html': 'c8830d10a6',
  'falls-flat/falls-flat.css': '8150dac8a9',
  'falls-flat/falls-flat.js': 'e8fdc0a312',
  'falls-flat/game.js': 'ddb83a2994',
  'falls-flat/strings.js': '7129b21bc8',
  'falls-flat/favicon.svg': 'd80ea6e23a',
  'falls-flat/favicon-liquid.png': '1993cc219a',
  'falls-flat/card-liquid.webp': '5a0b94b864',
  'bpm-key-finder/index.html': '816d05e4d7',
  'es/bpm-key-finder/index.html': '1db189cd75',
  'it/bpm-key-finder/index.html': '9c9497dd70',
  'bpm-key-finder/bpm-key-finder.css': '093e20865a',
  'bpm-key-finder/bpm-key-finder.js': 'fc3e5ab795',
  'bpm-key-finder/strings.js': '7cfdc401ae',
  'bpm-key-finder/favicon.svg': 'dfce1e277a',
  'bpm-key-finder/favicon-liquid.png': '06d5f7e12d',
  'bpm-key-finder/card-liquid.webp': '470e862f79',
  'bpm-key-finder/icon-liquid.webp': '18c1da676e',
  'chord-finder/index.html': '7622f7cc63',
  'es/chord-finder/index.html': '01dc451dc7',
  'it/chord-finder/index.html': 'fca5785296',
  'chord-finder/chord-finder.css': '5f2aaaae57',
  'chord-finder/chord-finder.js': '56e2615495',
  'chord-finder/snake.js': 'f2d802991e',
  'shared/song-player.js': '66a7effdc6',
  'shared/song-words.js': 'acd888ef25',
  'shared/syllables.js': '16575232d5',
  'chord-finder/pdf.js': 'a97f376e6f',
  'chord-finder/strings.js': '35a33656ba',
  'chord-finder/favicon.svg': 'db342196b8',
  'chord-finder/favicon-liquid.png': '99d701c35a',
  'chord-finder/card-liquid.webp': '9c145beaed',
  'chord-finder/icon-liquid.webp': 'ccb501c000',
  'learn-a-song/index.html': '9b9f7e2718',
  'es/learn-a-song/index.html': '5b21d5eb23',
  'it/learn-a-song/index.html': '1103fcec5f',
  'learn-a-song/learn-a-song.css': 'db744322cf',
  'learn-a-song/learn-a-song.js': '596ca3047a',
  'learn-a-song/hands.js': '646481d505',
  'learn-a-song/hands.webp': 'c5d82e347d',
  'learn-a-song/hands-shape.webp': '9509c4d6d7',
  'learn-a-song/hands-shadow.webp': '701baf88c1',
  'learn-a-song/hands-glass.webp': '6fe2ebff6b',
  'learn-a-song/shapes.js': '9e3e86db42',
  'learn-a-song/lesson.js': 'c760f8d277',
  'learn-a-song/practice-player.js': 'aa5d88437a',
  'learn-a-song/strings.js': 'cc18e4b13f',
  'learn-a-song/favicon.svg': '6003f7e9fc',
  'learn-a-song/favicon-liquid.png': 'de3d901b84',
  'learn-a-song/card-liquid.webp': 'ae18b0d3ee',
  'learn-a-song/icon-liquid.webp': '577540bc21',
  'key-speed-changer/index.html': '01d45b6bb2',
  'es/key-speed-changer/index.html': '4080b81e07',
  'it/key-speed-changer/index.html': '630bd0770f',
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
  'vocal-splitter/index.html': '9719f82cf6',
  'es/vocal-splitter/index.html': '5734a0efb2',
  'it/vocal-splitter/index.html': 'affb68311d',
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
  'jam-machine/index.html': 'a12b905dde',
  'es/jam-machine/index.html': '779d7d1719',
  'it/jam-machine/index.html': '1c88fe3d2c',
  'jam-machine/jam-machine.css': '04b3235ca8',
  'karaoke-maker/index.html': '0187d757fa',
  'es/karaoke-maker/index.html': 'f62ff1fb33',
  'it/karaoke-maker/index.html': '1211af2ed9',
  'karaoke-maker/karaoke-maker.css': '3111bf5f00',
  'karaoke-maker/karaoke-maker.js': 'f43503d4ba',
  'karaoke-maker/rules.js': '6fb4d5bd95',
  'karaoke-maker/strings.js': '5211e5a3f7',
  'karaoke-maker/favicon.svg': 'e60f2af713',
  'karaoke-maker/favicon-liquid.png': 'eed1c215b2',
  'karaoke-maker/card-liquid.webp': 'fea2238f61',
  'karaoke-maker/icon-liquid.webp': 'a30895d16e',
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
  'vocal-tuner/index.html': '57a41aa2d9',
  'es/vocal-tuner/index.html': 'b4836f2d66',
  'it/vocal-tuner/index.html': '3baeba0740',
  'vocal-tuner/vocal-tuner.css': '23642a13b2',
  'vocal-tuner/vocal-tuner.js': '851a3492d7',
  'vocal-tuner/view-early.js': '46273a0bda',
  'vocal-tuner/ball.js': '334103bc28',
  'vocal-tuner/strings.js': 'aba028ad59',
  'vocal-tuner/favicon.svg': 'f21760625d',
  'vocal-tuner/favicon-liquid.png': 'b18a1fd7c5',
  'vocal-tuner/card-liquid.webp': '087710d1d0',
  'vocal-tuner/icon-liquid.webp': 'c421e25708',
  'instrument-tuner/index.html': 'b6e0441a9c',
  'es/instrument-tuner/index.html': 'a8ea70ac13',
  'it/instrument-tuner/index.html': 'dc2d695805',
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
  'pitch-training/index.html': '5082d956ff',
  'es/pitch-training/index.html': 'de65c4c148',
  'it/pitch-training/index.html': '27ff3745ea',
  'pitch-training/pitch-training.css': '1cf52ce13d',
  'pitch-training/pitch-training.js': '9bf0ffc473',
  'pitch-training/exercises.js': 'e2b4cd516b',
  'pitch-training/score.js': '49fdd686e2',
  'pitch-training/strings.js': '6d06ee7f07',
  'pitch-training/favicon.svg': 'db20133543',
  'pitch-training/favicon-liquid.png': 'a40240e5c1',
  'pitch-training/card-liquid.webp': 'ee36febb3b',
  'pitch-training/icon-liquid.webp': 'a02f7d264e',
  'harmony-trainer/index.html': 'b01fc6c7f4',
  'es/harmony-trainer/index.html': 'f6e74c4453',
  'it/harmony-trainer/index.html': 'eaf5c10840',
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
  'music-theory/index.html': '96804faed1',
  'es/music-theory/index.html': '48a1828c58',
  'it/music-theory/index.html': '26a6977068',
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
  'mission/index.html': 'e7ce01dee6',
  'es/mission/index.html': 'ea2ad2e603',
  'it/mission/index.html': '1722e1b94c',
  'privacy/index.html': '9c00ecac11',
  'es/privacy/index.html': '7331576fca',
  'it/privacy/index.html': '9fa6dbcc43',
  'terms/index.html': '16513da4f6',
  'es/terms/index.html': '77973c063c',
  'it/terms/index.html': '22795e0e2d',
  'legal/legal.css': '577dc91dc4',
  'legal/legal.js': '7f1929f804',
  'legal/details.js': '4750e795c9',
  'legal/strings.js': 'c08e389db9',
};
// Only our own caches are ever deleted: the hub may share its origin with other sites.
const OWN_CACHE = (k) => k.startsWith('open-music-tools-') || k.startsWith('choordination-');
const RUNTIME_HOSTS = [
  'cdnjs.cloudflare.com',   // Tone.js
  'cdn.jsdelivr.net',       // MediaPipe tasks-vision bundle + WASM
  'storage.googleapis.com'  // hand_landmarker.task, face_landmarker.task
];

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\]|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|10\.\d+\.\d+\.\d+)$/.test(self.location.hostname);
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
