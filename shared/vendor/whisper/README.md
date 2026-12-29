# Whisper base and small (our own copies)

OpenAI's speech model (https://github.com/openai/whisper), the "base" size, as small ONNX files. Copyright (c) 2022 OpenAI. MIT License for the code and the model (`LICENSE`).

- `encoder.onnx` (23 MB) and `decoder.onnx` (54 MB): `encoder_model_uint8.onnx` and `decoder_model_merged_int8.onnx` from https://huggingface.co/onnx-community/whisper-base_timestamped, unchanged (8-bit numbers; the decoder also gives where it looked in the sound, which is how each word gets its time).
- `small-encoder.onnx` (92 MB) and `small-decoder-1.onnx` + `small-decoder-2.onnx` (78 MB each): the bigger "small" size, for "More accurate words". `encoder_model_uint8.onnx` and `decoder_model_merged_int8.onnx` from https://huggingface.co/onnx-community/whisper-small_timestamped; the decoder is cut in two halves, put back together in `shared/lyrics.js`, because GitHub refuses files over 100 MB. Downloaded only when someone switches it on.
- `tokens.json`: the model's word pieces, the pieces never to write, the parts of the model that follow the sound, and its languages, put together from `vocab.json` and `generation_config.json` of https://huggingface.co/openai/whisper-base.

Used by `shared/lyrics-worker.js` only. If you change a file here, bump `MODEL_CACHE` in `/sw.js` and the file sizes in `shared/lyrics.js`.

## Why this one (measured 2026-12-16)

Nine songs whose words and times are known (JamendoLyrics: six in English, three in Spanish). Wrong words: missing, extra or different, against the number of words; the mean of the songs. Times: how far off a right word starts, the middle one.

| What listens | To what | Wrong words | Times |
|---|---|---|---|
| Whisper tiny, the usual way | the whole song | 89% | |
| Whisper tiny, the usual way | the vocals | 67% | |
| Whisper tiny, only where somebody sings | the vocals | 45% | 0.10 s |
| Whisper base, only where somebody sings | the whole song | 44% | 0.15 s |
| **Whisper base, only where somebody sings** | **the vocals** | **38%** (the middle song 28%) | 0.15 s |
| The same in the browser, with these 8-bit files | the vocals | 40% (the middle song 34%) | 0.10 s |

The base model looks at each word about 0.14 s early; `LATE` in `shared/lyrics-worker.js` puts that right, so the browser's times are the better ones. The vocals come from `shared/stems.js`' model.

A word sung after a wait of 0.9 s or more is looked at during the whole wait, so its start came too early. It now starts where the model looked while somebody sang (`afterGaps` in `shared/lyrics-rules.js`): 39% of these words were within 0.3 s, now 62% (small: 70%).

### The bigger model, and Italian

The same rules and the same 8-bit files as the page, listening to the vocals. Italian: the seven Italian songs of MulJam v2.0's test set (words corrected by people, no times; Creative Commons music from Jamendo). In brackets the middle song.

| | English and Spanish (9 songs) | Italian (7 songs) | In the browser, a 3:00 song, after the vocals |
|---|---|---|---|
| Whisper base (the usual one) | 40% wrong (34%) | 51% wrong (52%) | 28 s |
| **Whisper small (the choice)** | **27% wrong (23%)** | **40% wrong (35%)** | 88 s |

Both pick the right language in all 16 songs. Other languages aren't measured. The small model looks at each word about 0.12 s early. If these numbers change, change `wrongShare` in `chord-finder/chord-finder.js`, which tells people how many words to expect wrong (and the one in `karaoke-maker/karaoke-maker.js`).

Tried and left out (2026-12-28): weighing four sentences side by side (beam search) instead of always taking the likeliest next word. Base model, ten songs (these nine and one Italian pop song): 40.6% to 38.4% wrong on average, for clearly more time; the small model on the Italian song: no better (24% before, 25% after). On that Italian song the base model got 45% of the words wrong and the small one 24%.

### Words you already have (measured 2026-12-16)

When the right words are pasted, the decoder reads them along with the sound instead of guessing (`readAlong` in `shared/lyrics-worker.js`), and each syllable moves onto the nearest moment where the voice starts a sound (`pickAttacks`, `fitWords`). In the browser, with the 8-bit base files, the true words of the same nine songs (2,432 words); how far off each word starts:

| | Middle word | Within 0.1 s | Within 0.5 s | Within 1 s |
|---|---|---|---|---|
| Matched to the heard words only | 0.12 s | 43% | 82% | 89% |
| **Read along, on the voice's attacks** | **0.06 s** | **62%** | **93%** | **96%** |

It takes 4 to 13 seconds a song on an M1 Pro.
