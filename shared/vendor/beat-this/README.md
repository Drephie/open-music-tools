# Beat This!, the small model (our own copy)

`beats.onnx` (4.7 MB) is the checkpoint `small0` of Beat This! (https://github.com/CPJKU/beat_this), a model that hears the beats of a song, turned into an ONNX file by `tests/tools/export-beat-this.py`: the same network, its numbers kept in half precision. On four whole songs it gives the same beats as the original.

Francesco Foscarin, Jan Schlüter, Gerhard Widmer: "Beat this! Accurate beat tracking without DBN postprocessing", ISMIR 2024. Copyright (c) 2024 Institute of Computational Perception, JKU Linz, Austria. MIT License for the code and the models (`LICENSE`). Its makers note that some of the songs it was trained with are copyrighted.

What goes in: `mel`, 1 × 1500 × 128 numbers, 30 seconds of the song (`shared/beat-rules.js`). What comes out: `beats`, 1 × 2 × 1500: how likely a beat, and the first beat of a bar, is every 20 ms (over 0: more likely than not). We use the first; the bars come from the chords (`chord-finder/bars.js`).

Used by `shared/chord-model-worker.js` only. If you change the file, bump `MODEL_CACHE` in `/sw.js` and its size in `shared/chord-model.js`.
