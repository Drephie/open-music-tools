# lv-chordia 1.1.0: five chord models (our own copy)

`chords-1.onnx` to `chords-5.onnx` are the five trained networks of the Python package `lv-chordia` 1.1.0 (https://pypi.org/project/lv-chordia/, https://github.com/music-x-lab/ISMIR2019-Large-Vocabulary-Chord-Recognition), turned into ONNX files by `tests/tools/export-lv-chordia.py`: the same networks, their numbers kept in half precision (under 1 MB each).

Junyan Jiang, Ke Chen, Wei Li, Gus Xia: "Large-Vocabulary Chord Transcription via Chord Structure Decomposition", ISMIR 2019. Copyright (c) 2023 Music X Lab. MIT License (`LICENSE`).

What goes in: `cqt`, 1 × frames × 252 numbers (`shared/cqt.js`). What comes out: `probs`, frames × 100 (listed in `shared/chord-model.js`). The chords they can name are the package's `submission_chord_list.txt`, in `chord-finder/chords.js` (`MODEL_CHORDS`).

Used by `shared/chord-model-worker.js` only. If you change a file here, bump `MODEL_CACHE` in `/sw.js`.
