# ONNX Runtime Web 1.31.1 (our own copy)

From the npm package `onnxruntime-web@1.31.1` (https://github.com/microsoft/onnxruntime), files from its `dist/` folder, unchanged (checked against jsDelivr's SHA-256):
`ort.wasm.min.mjs`, `ort-wasm-simd-threaded.mjs`, `ort-wasm-simd-threaded.wasm` (14.8 MB, 3.8 MB as GitHub Pages sends it).

Copyright (c) Microsoft Corporation. MIT License (`LICENSE`).

Runs the chord models in `../lv-chordia/`. Used by `shared/chord-model-worker.js` only. If you change a file here, bump `MODEL_CACHE` in `/sw.js`, and the size in `shared/chord-model.js`.
