# Signalsmith Stretch 1.3.2 (our own copy)

From the npm package `signalsmith-stretch@1.3.2` (the official web release of https://signalsmith-audio.co.uk/code/stretch/), file `SignalsmithStretch.mjs`, unchanged. Its WebAssembly is inside the file; it fetches nothing from outside.

Copyright (c) 2022 Geraint Luff / Signalsmith Audio Ltd. MIT License (`LICENSE.txt`, from the project's repository), which fits Open Music Tools' AGPL-3.0.

Kept here instead of loading from a CDN (Drephie: no outside sites). Used by the Key & Speed Changer: its live preview (the library's AudioWorklet node) and `key-speed-changer/engine.js` (the same file's WebAssembly core, driven directly in a worker).
