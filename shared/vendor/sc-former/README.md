# SC-Former Small: the vocals part (our own copy)

`vocals.onnx` (32 MB) is the vocals part of the trained network "SC-Former Small" from Roman Solovyev's (ZFTurbo) Music-Source-Separation-Training, release v1.0.24 (https://github.com/ZFTurbo/Music-Source-Separation-Training/releases/tag/v1.0.24), files `scformer_fp16_musdb_moises_sdr_9.3759.ckpt` (SHA-256 `34e1d657…f3cb`) and `scformer_fp16_musdb_only_sdr_9.0584.yaml`, turned into an ONNX file by `tests/tools/export-sc-former.py`: the same network and numbers (half precision, as published), without the parts for bass, drums and other.

Copyright (c) 2024 Roman Solovyev (ZFTurbo). MIT License (`LICENSE`).

What goes in: `spec`, 1 × 4 × 2048 × 348, the spectrum of 8 seconds of stereo sound at 44100 Hz (`toSpectrum` in `shared/stems-rules.js`). What comes out: `mask`, the same size, what to multiply it by to keep only the vocals.

Used by `shared/stems-worker.js` only. If you change a file here, bump `MODEL_CACHE` in `/sw.js` and the size in `shared/stems.js`.

## Why this one (compared 2026-12-15)

Each tool split the same 50 clips of 7 seconds (the MUSDB18 test songs, whose real vocals are known). The number is how clean the result is, in decibels (SDR, the middle clip; higher is better).

| Tool | Vocals | Instrumental | Size | Can we use it? |
|---|---|---|---|---|
| Kim Vocal 2 (used by Ultimate Vocal Remover) | 10.95 | 15.46 | 67 MB | No: no license given for the model |
| **SC-Former Small (MUSDB + Moises)** | **10.97** | **15.33** | 40 MB (32 vocals only) | Yes, MIT |
| SC-Former Small (MUSDB only) | 10.89 | 15.36 | 40 MB | Yes, MIT |
| DTTNet | 10.51 | 14.83 | 20 MB | Yes, MIT; twice as slow |
| SCNet Small | 9.85 | 14.18 | 42 MB | Yes, MIT |
| Demucs v4 (htdemucs) | 8.70 | 13.47 | 84 MB | Yes, MIT |

Not measured here: SCNet XL (by its own published numbers cleaner, 214 MB); Open-Unmix's good model may not be used commercially; Spleeter is older and well below these.

## The music under the voice, put back (measured 2026-12-16)

Drephie's ear: "the leftover instrumental is a bit odd and muffled". The cause, on the 50 clips above: wherever the voice is loud, some of the music under it goes out with it (1.3 dB on average in those places, 3 to 9 dB where the voice is much louder, most above 3000 Hz), so the music dips each time somebody sings. The biggest model tried (Mel-Band RoFormer by Kim, 913 MB) does the same, so a better splitter is no cure. How much is missing depends mostly on the pitch and on how much louder the voice is, and it is nearly the same in every song: learned on one half of the clips, it fits the other half. `refill` in `shared/stems-rules.js` puts back three quarters of it.

| The instrumental, on all 50 clips | Level under the voice | Moments too quiet (over 3 dB) | Too loud | Voice left over | SDR |
|---|---|---|---|---|---|
| The song minus the vocals | -1.3 dB | 20% | 5% | -21.3 dB | 15.3 |
| **With the missing part put back** | **-0.4 dB** | **11%** | 7% | -19.7 dB | 15.1 |
| Kim's model (half of the clips) | -1.7 dB | 19% | 3% | -24.8 dB | 17.9 |

Tried and left out: splitting two or three times and averaging (no change), the louder of "song minus vocals" and the model's own drums + bass + other (fewer holes, but needs all of the model, and muffled in other places).

## Looking for something better (measured 2026-12-17 and 18, the same 50 clips)

| What | Vocals, middle clip | Vocals, average | Instrumental, middle clip | Voice left over | Size |
|---|---|---|---|---|---|
| SC-Former Small, as used now (before the refill) | 10.97 | 10.30 | 15.33 | -21.3 dB | 32 MB |
| The average of both SC-Formers | 11.09 | 10.42 | 15.28 | -20.8 dB | 64 MB |
| SC-Former + SCNet Small | 11.02 | 10.15 | 15.35 | -20.8 dB | 74 MB |
| All three | 11.00 | 10.31 | 15.50 | -20.3 dB | 106 MB |
| **BS PolarFormer** (same project, release v1.0.20, MIT) | **11.80** | **11.29** | **16.05** | **-23.0 dB** | 102 MB |
| Mel-Band RoFormer by Kim (its license is not clear) | 11.78 | 11.45 | 16.48 | -23.0 dB | 913 MB, 464 in half precision |

- Mixing small models is not worth twice the work.
- BS PolarFormer is better on 45 of the 50 clips, by 1 dB on average. It makes the same holes under the voice (-1.65 dB there), so it needs the refill too. In PyTorch on an M1 Pro it took about 3 s for 8 s of sound (SC-Former 0.7 s). Browsers can run it on the graphics chip: it is the Vocal Splitter's Best (`../bs-polarformer/`, with what was measured after this).
- Windowed RoFormer by Smule Labs (MIT) was not downloaded: its paper says it keeps 92% of the score of Kim's model, which would be about today's level.
- Pieces that overlap more: not measured yet (the clips are shorter than one piece, so it needs the clip several times in a row).
- PyTorch on Apple's graphics chip gives a wrong shape when the attention's queries are wider than its values (BS PolarFormer): pad the values with zeros and cut the answer.
