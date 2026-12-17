# lamejs 1.2.7 (our own copy)

From the npm package `@breezystack/lamejs@1.2.7` (https://github.com/shijinyu/lamejs, a fork of https://github.com/zhuker/lamejs that fixes its "MPEGMode is not defined" bug and adds an ES module build), file `dist/lamejs.js`, unchanged.

lamejs is LAME (https://lame.sourceforge.io/), the MP3 encoder, ported to JavaScript by Alex Zhukov. Licensed under the GNU Lesser General Public License v3 (`LICENSE-LGPL-3.0.txt`), which fits Open Music Tools' AGPL-3.0; `LAME-NOTE.txt` is the package's own note on using LAME. It is kept as its own file, unchanged, so it can be swapped for another build.

Kept here instead of loading from a CDN (Drephie: no outside sites). Used by `key-speed-changer/worker.js` and `vocal-splitter/worker.js`, only when an MP3 is made.
