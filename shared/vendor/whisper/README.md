# Whisper base (our own copy)

OpenAI's speech model (https://github.com/openai/whisper), the "base" size, as small ONNX files. Copyright (c) 2022 OpenAI. MIT License for the code and the model (`LICENSE`).

- `encoder.onnx` (23 MB) and `decoder.onnx` (54 MB): `encoder_model_uint8.onnx` and `decoder_model_merged_int8.onnx` from https://huggingface.co/onnx-community/whisper-base_timestamped, unchanged (8-bit numbers; the decoder also gives where it looked in the sound, which is how each word gets its time).
- `tokens.json`: the model's word pieces, the pieces never to write, the parts of the model that follow the sound, and its languages, put together from `vocab.json` and `generation_config.json` of https://huggingface.co/openai/whisper-base.

Used by `shared/lyrics-worker.js` only. If you change a file here, bump `MODEL_CACHE` in `/sw.js` and the sizes in `shared/lyrics.js`.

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

The base model looks at each word about 0.14 s early; `LATE` in `shared/lyrics-worker.js` puts that right, so the browser's times are the better ones. Whisper small wasn't measured: it would be about 250 MB to download. The vocals come from `shared/stems.js`' model. Not measured on Italian songs: none of the nine is Italian.
