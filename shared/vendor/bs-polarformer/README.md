# BS PolarFormer: the vocals model of the Vocal Splitter's Best (our own copy)

`vocals.onnx` (53.5 MB, SHA-256 `ff1f9551…cafb`) is the trained network "BS PolarFormer" from Roman Solovyev's (ZFTurbo) Music-Source-Separation-Training, release v1.0.20 (https://github.com/ZFTurbo/Music-Source-Separation-Training/releases/tag/v1.0.20; its checkpoint's SHA-256 is `fc8b72c3…5e87`), turned into an ONNX file by `tests/tools/export-polarformer.py`. It counts in half precision and its weights are kept in 8 bits: half the download, for 0.04 dB.

Copyright (c) 2024 Roman Solovyev (ZFTurbo). MIT License (`LICENSE`).

What goes in: `spec`, 1 × 4 × 1025 × 690, the spectrum of 8 seconds of stereo sound at 44100 Hz (`toSpectrum` in `shared/stems-rules.js`, with `SHAPES.best`). What comes out: `mask`, the same size, what to multiply it by to keep only the vocals.

It needs WebGPU with `shader-f16` (`canSplitBest` in `shared/stems.js`). On an M1 Pro it takes about 3.1 s for 8 s of sound, 2 s to load. Used by `shared/stems-worker.js` only. If you change a file here, bump `MODEL_CACHE` in `/sw.js` and the size in `shared/stems.js`.

## Why (measured 2026-12-18)

Drephie: "when you remove vocals from instrumentals, you lose a lot of the mid frequencies, and … the vocals themselves lack highs"; a separated instrumental moved to -3 "shouldn't sound awful".

Both are real. Compared with the real tracks of 50 clips (MUSDB18's test songs, 7 seconds each), in the places where voice and music play together:

| | How clean (SDR), middle clip / average | Other part left over | Level 250-2000 Hz | 2000-6000 Hz | 6000-17000 Hz |
|---|---|---|---|---|---|
| **Voice** | | | | | |
| SC-Former Small (as in the Chord Finder) | 10.97 / 10.30 | -37.5 dB | -4.5 dB | -5.1 dB | -5.1 dB |
| **Quick**: SC-Former Small, levels set | 10.87 / 10.21 | -35.0 dB | -2.5 dB | -2.4 dB | -2.3 dB |
| BS PolarFormer, nothing else | 11.76 / 11.27 | -39.9 dB | -5.5 dB | -5.9 dB | -5.2 dB |
| **Best**: BS PolarFormer, levels set | 11.67 / 11.19 | -38.3 dB | -3.6 dB | -3.1 dB | -2.5 dB |
| **Instrumental** | | | | | |
| SC-Former Small + refill (as in the Chord Finder) | 15.07 / 15.31 | -22.5 dB | -0.2 dB | -0.4 dB | -1.1 dB |
| **Quick** | 15.22 / 15.41 | -21.9 dB | -0.2 dB | -0.3 dB | -0.7 dB |
| BS PolarFormer, nothing else | 15.92 / 16.48 | -24.6 dB | -0.8 dB | -1.1 dB | -2.2 dB |
| **Best** | 15.86 / 16.41 | -23.3 dB | -0.3 dB | -0.3 dB | -0.7 dB |

"Level" is how far the loudness is from the real track's, on average over every third of an octave and every 23 ms (0 is right); quiet moments count as much as loud ones, so the whole sound changes less than these numbers.

- A better model alone does **not** give the highs and the middle back: it is as careful as the small one, and turns down what it isn't sure of. Setting the levels afterwards does (`shared/stems-levels.js`: a network of 12,410 numbers, learned on 94 other clips by `tests/tools/learn-levels.py`). It replaces the fixed table of `refill` and also works for the voice.
- It costs a little: 0.1 dB of SDR and about 1.5 dB more of the other part left over in both (the voice with Best still has less than before). Learning without a penalty for leftovers gave fuller voices (-2.8 dB at 2000-6000 Hz) with 1 dB more left over; this is the setting with the fewest.
- **Moved to -3** with the Key & Speed Changer's own engine (19 clips, against the real instrumental moved the same way): the levels stay within 0.6 dB in every range, for the old way and for both new ones, so moving the key adds no holes. Best has 1 dB less voice left in it.
- 8-bit weights: 11.72 / 11.25 instead of 11.76 / 11.27 for the voice as it is.
- In the browser the result is within 0.2 dB of PyTorch on 8 clips (half precision on the graphics chip is a little coarser than on the processor).
- A song of 4:54 takes about 195 s on an M1 Pro (about two thirds of its length). Getting the next piece ready while the graphics chip works on this one was no faster.
- Not measured: pieces that overlap more; songs with effects or tuning on the voice, which these clips have few of. Not heard yet: Drephie's ears decide.
