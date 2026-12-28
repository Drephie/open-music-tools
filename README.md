# Open Music Tools

Free, open-source music tools that help you learn music and make your own: **https://openmusictools.org**

Made by Drephie ([Instagram](https://instagram.com/drephie), [TikTok](https://www.tiktok.com/@itsnotdre)). The tools never make music for you: no AI-generated music, lyrics or melodies.

## The tools

The home page sorts them into five sections, top to bottom: Daily games, Instruments, Courses, Tools and Tuners.

- **Piano**: play, and see the name of the chord
- **Ear Trainer**: lessons and a game to train your ear (intervals, chords, scale degrees)
- **Intervle** (Beta): a daily ear puzzle: an interval, a note and a chord
- **Falls Flat** (Beta): a daily ear puzzle: find the note of a chord that is out of tune
- **Stringalong** (Beta): a daily melody puzzle: draw one line that sings a famous tune
- **Metronome**: a steady click to practise with, and tap tempo
- **Pitch Detection** (the Vocal Tuner and the Pitch Detector in one): a Tuner view (sing a note and see if it is too low, too high or in tune, with a 3D ball of your voice) and a Graph view (the line your voice draws as you sing, with piano keys to tap)
- **Instrument Tuner**: guitar, bass, ukulele, violin, viola and cello, string by string
- **Pitch Training**: warm-ups to hear, sing back and see the notes you sang in tune
- **Harmony Trainer** (Beta): a course in singing harmony: hear a melody and its chords, sing the second part and see your voice over it
- **Choordination**: play chords with your hands in front of the camera
- **Chordigits**: count chords on your fingers in front of the camera, palm or back of the hand for major or minor

- **Jam Machine**: a backing band (chords, drums and bass) in eight styles to play and sing over
- **BPM & Key Finder**: the speed and the key of a song file, or of what the microphone or another tab plays
- **Chord Finder**: the chords of a song, bar by bar, as it plays
- **Karaoke Maker** (Beta): sing a song you have: the voice goes quiet and its words light up as they are sung
- **Learn a Song**: the chords of a song you like, taught on the piano step by step

Coming later: Practice Player.

## Privacy

Everything runs on your device: nothing is uploaded, no ads, no trackers. The microphone and camera are only used while a tool is on, and what they hear and see is processed on your device and never uploaded. Settings (theme, language, lesson progress) stay in your browser. A YouTube link pasted in the BPM & Key Finder, the Chord Finder or the Karaoke Maker plays in YouTube's own player (youtube-nocookie.com); nothing loads from YouTube before a link is pasted.

## Running it yourself

There is no build step. From this folder run `python3 -m http.server 8000` and open http://localhost:8000/. The microphone, camera and offline mode need `https` or `localhost`.

The tests run in the browser: open the pages in `tests/` (for example http://localhost:8000/tests/theory.html).

## License

The code is licensed under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0): you may use, change and share it, and if you put a changed copy online, you share your changes too.

Other people's work used here, under their own licenses:

- Piano sound: [Salamander Grand Piano](https://archive.org/details/SalamanderGrandPianoV3) by Alexander Holm, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)
- Jam Machine's acoustic drums: [Virtuosity Drums](https://github.com/sfzinstruments/virtuosity_drums) by Versilian Studios and Karoryfer Samples, [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) (six hits, trimmed, in `jam-machine/drums/`)
- [Tone.js](https://tonejs.github.io/) 14.8.49, MIT License
- [MediaPipe](https://ai.google.dev/edge/mediapipe) tasks-vision 0.10.3 and its hand and face models, Apache License 2.0
- [Essentia.js](https://essentia.upf.edu/) 0.1.3 by the Music Technology Group, Universitat Pompeu Fabra, AGPL-3.0 (a copy in `shared/vendor/essentia/`, used by the BPM & Key Finder, the Chord Finder and Learn a Song)
- [lv-chordia](https://github.com/music-x-lab/ISMIR2019-Large-Vocabulary-Chord-Recognition) 1.1.0 by Junyan Jiang, Ke Chen, Wei Li and Gus Xia ("Large-Vocabulary Chord Transcription via Chord Structure Decomposition", ISMIR 2019), MIT License (its five models, turned into ONNX files, in `shared/vendor/lv-chordia/`, used by the Chord Finder and Learn a Song)
- [Beat This!](https://github.com/CPJKU/beat_this) by Francesco Foscarin, Jan Schlüter and Gerhard Widmer ("Beat this! Accurate beat tracking without DBN postprocessing", ISMIR 2024), MIT License (its small model, turned into an ONNX file, in `shared/vendor/beat-this/`, used by the Chord Finder and Learn a Song)
- [ONNX Runtime](https://onnxruntime.ai) Web 1.31.1 by Microsoft, MIT License (a copy in `shared/vendor/onnxruntime/`, runs those models and the next three)
- [SC-Former Small](https://github.com/ZFTurbo/Music-Source-Separation-Training) by Roman Solovyev (ZFTurbo), MIT License (its vocals part, turned into an ONNX file, in `shared/vendor/sc-former/`, takes the vocals out of a song in the Vocal Splitter, the Chord Finder and the Karaoke Maker)
- [BS PolarFormer](https://github.com/ZFTurbo/Music-Source-Separation-Training/releases/tag/v1.0.20) from the same collection by Roman Solovyev (ZFTurbo), MIT License (turned into an ONNX file, in `shared/vendor/bs-polarformer/`, the Vocal Splitter's Best quality)
- [Whisper](https://github.com/openai/whisper) base and small by OpenAI, MIT License (small ONNX files of it in `shared/vendor/whisper/`, hears the words of a song in the Chord Finder and the Karaoke Maker)
- [Signalsmith Stretch](https://signalsmith-audio.co.uk/code/stretch/) 1.3.2 by Geraint Luff / Signalsmith Audio, MIT License (a copy in `shared/vendor/signalsmith-stretch/`, used by the Key & Speed Changer, the Chord Finder, Learn a Song and the Karaoke Maker)
- [lamejs](https://github.com/zhuker/lamejs) 1.2.7 (`@breezystack/lamejs`), from the LAME MP3 encoder, LGPL-3.0 (a copy in `shared/vendor/lamejs/`, used by the Key & Speed Changer and the Vocal Splitter)
- Fonts: Rajdhani, Sora, Roundo, Nunito, Archivo, Azeret Mono, JetBrains Mono, Literata, Epilogue, Red Hat Display and Asap, from Fontshare's open-source shelf, SIL Open Font License 1.1 (`shared/fonts/`)

## Support

The tools are free and have no ads. If they help you, you can support them on [Patreon](https://patreon.com/drephie).
