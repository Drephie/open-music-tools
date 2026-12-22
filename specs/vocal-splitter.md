# Vocal Splitter: spec

**Status:** second version, 2026-12-18 (Drephie: make both parts sound good on their own, also moved to -3): Best and Quick, and the levels of both parts set. First version, built 2026-12-17 without a round of questions: Drephie asked to get a version ready to publish on the engine that exists (`shared/stems.js`, from the Chord Finder) and to improve the splitting after that.
Items marked *(Claude's pick)* were not asked: say if you want them changed.

## What it is for

Open a song and get its voice and its instrumental as two separate files. For a singer who wants a backing track to sing over, or the voice alone to study it.

## What it does

- **Add a song:** drop a sound or video file onto the page, or tap **Upload**. Nothing is sent anywhere. Up to 10 minutes *(Claude's pick, as in the other song tools)*.
- **Splitting starts by itself.** The first time, a loading screen fetches everything the tool needs, so nothing is downloaded later. Then the song's wave splits in two on the screen, with the % done and Cancel.
- **Best or Quick** *(Claude's pick)*: a small switch under Upload. Best uses a bigger model: cleaner, fuller and slower. It is there only where the graphics chip can do it, and chosen at first on computers; on phones Quick is. If Best turns out not to work, the song is split with Quick and the tool says so.
- **Fuller parts:** both qualities give the voice back its highs and the instrumental its middle and highs, as measured on songs whose real parts are known (`shared/vendor/bs-polarformer/README.md`). Only levels change: no sound is made up.
- **Listen first:** Play / Pause, and a wave for each part (tap a wave to go there). **Voice** and **Instrumental** each have a volume slider and a button that silences that part.
- **Download:** **Voice**, **Instrumental**, and **My mix** *(Claude's pick)*: the song with the two volumes as they are set, for example the music with a quiet guide voice. It waits until a volume is moved, because with both full it is simply the song.
- **MP3 or WAV** *(Claude's pick)*: a small switch, on MP3 at first (small, easy to send). MP3s are 256 kbps, WAVs 24 bits.
- **File names** *(Claude's pick, like the Key & Speed Changer)*: `Song_Voice.mp3`, `Song_Instrumental.mp3`, `Song_Mix.mp3`, the same in every language.
- Where a part would be too loud for a file, the voice and the instrumental are both turned down by the same amount, so they still fit together.
- **Another song:** back to the start. Keyboard, on computers: Space plays or pauses, O opens a song.

## Not in this version

YouTube links and recording another tab. Changing key or speed (the Key & Speed Changer opens the downloaded instrumental). Drums, bass and other instruments on their own. Lead and backing voices apart.

## Layout

**Phone (375 × 667):** header; before a song, the drop area with Upload. After: the song's name and Another song; the two parts (name, wave, volume); Play with the position; MP3 / WAV and the three downloads. One screen.
**Computer:** before a song, the drop area beside Best or Quick; after it, two panels side by side of the same height (listen, then download) *(2026-12-20)*.

## Remembered

In this browser only: MP3 or WAV, Best or Quick, theme and language. Never the song, its parts or the volumes.

## Built on

`shared/stems.js` (the splitting; it now needs about half the memory for a song at 44100 Hz), `chord-finder/player.js` (playing the two parts), the file rules of the Key & Speed Changer (`key-speed-changer/rules.js`), lamejs for the MP3s, `shared/ui/`.

## Privacy and credits

Everything stays on the device. Credits in About: BS PolarFormer and SC-Former (Roman Solovyev, MIT), ONNX Runtime (Microsoft, MIT), lamejs / LAME (LGPL-3.0).

## How we check it

**Claude:** `tests/vocal-splitter.html` and `run-vocal-splitter-test.js` (names, volumes, levels, files decoded back and compared), `tests/stems.html` (the splitting, on clips with known voices), every theme and language at phone and computer size.
**Drephie, listening:** one song on the phone and one on the computer: does Instrumental still sound muffled? Is any voice left in it? Do the files open in another app? Does My mix sound like what you heard?

## Liquid Glass (Drephie, 2026-12-22: "tool by tool")

Only in the Liquid Glass theme; the layout, the words, the sound and the other themes stay as they were. Each part of the song lies in its own groove, and its volume is light in a groove with a glass bead. The shared parts are in `shared/ui/glass.css`; the tool's own part is at the end of `vocal-splitter/vocal-splitter.css`.
