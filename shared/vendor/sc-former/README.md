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

Not measured here, by their own published numbers: SCNet XL and BS-PolarFormer are cleaner but far too slow for a browser; Mel-Band RoFormer (Kim) is the cleanest and 464 MB; Open-Unmix's good model may not be used commercially; Spleeter is older and well below these.
