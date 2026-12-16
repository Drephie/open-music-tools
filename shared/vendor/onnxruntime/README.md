# ONNX Runtime Web 1.31.1 (our own copy)

From the npm package `onnxruntime-web@1.31.1` (https://github.com/microsoft/onnxruntime), files from its `dist/` folder, unchanged (checked against jsDelivr's SHA-256):
- `ort.wasm.min.mjs`, `ort-wasm-simd-threaded.mjs`, `ort-wasm-simd-threaded.wasm` (14.8 MB, 3.8 MB as GitHub Pages sends it): runs on the processor.
- `ort.webgpu.min.mjs`, `ort-wasm-simd-threaded.asyncify.mjs`, `ort-wasm-simd-threaded.asyncify.wasm` (28.7 MB, about 7 MB sent): runs on the graphics chip (WebGPU), for the vocals splitter.

Copyright (c) Microsoft Corporation. MIT License (`LICENSE`).

Runs the chord models in `../lv-chordia/`. The first set also runs the vocals model in `../sc-former/` where there is no WebGPU, and the speech model in `../whisper/`. Used by `shared/chord-model-worker.js`, `shared/stems-worker.js` and `shared/lyrics-worker.js` only. If you change a file here, bump `MODEL_CACHE` in `/sw.js`, and the sizes in `shared/chord-model.js`, `shared/stems.js` and `shared/lyrics.js`.
