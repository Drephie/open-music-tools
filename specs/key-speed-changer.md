# Key & Speed Changer: spec

**Status:** approved by Drephie, 2026-12-11 (after her changes: drag and drop or Upload, a loading animation, one Download in the same kind of file, named `Filename_Transposed+2`).
Items marked *(Claude's pick)* were not asked or had no preference: say if you want them changed.

## What it is for

Open a song from your phone or computer, move it into another key (higher or lower) and make it slower or faster, each on its own, listen, and download the changed song. For a singer who needs a song in their own key, or a slower version to learn it. A tool of its own (Drephie, 2026-12-11); the **Practice Player** (looping parts, practising) stays planned for later.

## What it does

- **Add a song:** drag an **MP3 or WAV** file onto the page, or tap the **Upload** button to pick one from the device (Drephie). "Upload" only opens the file in the browser: nothing is sent anywhere. Only MP3 and WAV *(Claude's pick, so the download can be the same kind)*: "Please choose an MP3 or WAV file." Up to 10 minutes *(Claude's pick: longer songs can run a phone out of memory)*: "This song is too long: up to 10 minutes."
- **Key:** − and + buttons in semitones (a semitone is one piano key, e.g. C to C♯). The number shows "+2", with words under it: "2 semitones higher (one tone)", "Original key" at 0. Changing the key never changes the speed.
- **Speed:** a slider with − and +, in %, with words under it: "Slower", "Faster", "Original speed" at 100%. Changing the speed never changes the key.
- **Reset:** tap "Original key" or "Original speed" to go back. A new song starts at the original key and speed *(Claude's pick)*.
- **Try it first:** Play / Pause and a bar showing where you are (tap or drag it); key and speed changes are heard at once while it plays *(Claude's pick: hear it before making the file)*.
- **Make it:** the main button, **Make the new version**. While the file is made on the device, a cool loading animation (Drephie): the song's wave rolling and stretching to the new speed and rising or falling with the key, in the theme's colours, with the % done and Cancel.
- **Download:** once done, one big **Download** button. The download is **the same kind of file as the one added** (Drephie): an MP3 stays an MP3, a WAV stays a WAV, at the same quality *(Claude's pick: the MP3 at the original's bitrate, 192 kbps if it can't be read; the WAV at the original's sample rate and 16 or 24 bits)*. The whole song.
- **File name** (Drephie): `Filename_Transposed+2.mp3`, `Filename_Transposed-3.wav`. With a speed change too *(Claude's pick)*: `Filename_Transposed+2_Speed80.mp3`; speed only: `Filename_Speed80.mp3`.
- Changing the key or speed after making the file brings **Make the new version** back (the old file is gone).
- **Another song:** back to the start.
- Keyboard *(Claude's pick)*: Space = play / pause, O = upload a song. In About, on computers only.
- Patreon window as in the other tools (never while playing or making a file).

## Not in this version

Looping a part, A to B (Drephie: not now; it belongs to the Practice Player). Showing the song's key or BPM (the BPM & Key Finder does that). Fine tuning in cents (e.g. for a song recorded at A 432). Saving the song on the site (never: only the download).

## Controls

| Control | Range | Default |
|---|---|---|
| Key | −12 to +12 semitones (a whole octave each way) *(Claude's pick)* | 0 |
| Speed | 50% to 150%, in steps of 5% *(Claude's pick: beyond these, songs smear)* | 100% |
| Play / Pause, position | the whole song | paused at the start |
| Download | the same kind as the song added (MP3 or WAV) | |

## Layout

**Phone (375 × 667 and up):** header (house, "Key & Speed Changer", About, Settings). Before a song: a big drop area ("Drop an MP3 or WAV here") with the **Upload** button (main button) and the "nothing leaves your device" line. After: the file name; **Key** (− +2 +) and its words; **Speed** (−, slider, +) and its words; the player (bar, times, **Play**); **Make the new version** (main button), which turns into the loading animation, then **Download**; **Another song**. Fits one screen (built): Another song and Cancel are small links, the file name sits inside Download, and on short phones the finished wave folds away.
**Computer:** the same, in two panels side by side of the same height (the controls, then the player and Download), as wide as the header *(2026-12-20)*.

## Wording (English)

Upload · Drop an MP3 or WAV here · Nothing leaves your device: the song is changed right here · Key · {n} semitones higher / lower · Original key · Speed · Slower · Faster · Original speed · Play · Pause · Make the new version · Changing… {n}% · Cancel · Download · Please choose an MP3 or WAV file · Another song · This song is too long: up to 10 minutes · Couldn't open this file. Spanish (Cambia tono y velocidad) and Italian (Cambia tonalità e velocità) at build time.

## Remembered

In this browser only: theme and language. Never the song, its key or speed, or the file made.

## Built on

- **Signalsmith Stretch 1.3.2** (Geraint Luff / Signalsmith Audio, MIT): changes key and speed separately, good with whole songs. Our own copy in `shared/vendor/signalsmith-stretch/` with its licence; it fetches nothing from outside.
- **lamejs 1.2.7** (`@breezystack/lamejs`, the LAME MP3 encoder in JavaScript, LGPL-3.0, which fits the hub's AGPL-3.0): makes the MP3. Our own copy in `shared/vendor/lamejs/` with its licence, loaded only for an MP3.
- The browser's own decoder, at the song's own sample rate (opening the song); reading the MP3's bitrate and the WAV's bits from the file's first bytes, `shared/ui/` (page, strings, i18n). A small WAV writer of our own.
- The file is made on the device, in the background, so the page never freezes.
- Measured (2026-12-11): every key and speed within 5 cents on test tones; low notes under 150 Hz come out up to 8 cents sharp (the library's default blocks keep drums crisp; longer blocks smear them), so Drephie's listening check includes the bass.
- Since 2026-12-18, peaks are kept under full scale by a limiter (`limiter.js`, in the file and in Try it; before, a loud song was chopped in up to 55% of moments).
- Every frequency moves with the key (the library's 8 kHz tonality limit is off, in the file and in Try it, 2026-12-18). With it, the sounds above it stayed partly where they were: at −9 the loudest moments at 8.5–12 kHz were 8 dB over a clean reference, a piercing sound Drephie heard. The voices blind test below was made with the limit still on, which hurt "on" more (23 dB).
- **Keep voices natural was removed** (Drephie, 2026-12-18). It tried to keep a voice's colour when the key moves. In a blind test (Adele, each key twice) off won at −6, −4, −2 and +2, +4 was split, and only +6 was on both times; correcting only the separated voice lost to off too, at −9. Don't add it again without asking.
- The file made stays, to download again, until a new one is made or another song is opened.

## Privacy and credits

Everything stays on the device: the song is read by the browser, changed in its memory and saved by the download; nothing is uploaded or kept. Credits in About: Signalsmith Stretch (MIT) and lamejs / LAME (LGPL-3.0).

## How we check it

**Claude** (can't hear, so with test tones whose answers are known, measured with `shared/pitch.js`): a 440 Hz tone at +2 reads 493.9 Hz, at −12 220 Hz, at +12 880 Hz, each within 5 cents; at 50% a 10 s file lasts 20 s, at 150% 6.7 s, and the pitch stays at 440 Hz; key and speed together; a WAV in gives a WAV out and an MP3 an MP3, which open again in the browser with the right length and pitch; file names; too long and broken files. In `tests/key-speed-changer.html` (and the rules from the terminal with `jsc`). 7 themes, 3 languages, 375 × 667, 390 × 664 and computer width.
**Drephie, listening on the phone:** one of her songs at +2, −3, +12 and −12 (does it still sound like the song? any warbling or echo?); at 70% and 130% (do the drums stay crisp?); key and speed changed while playing (smooth?); a downloaded MP3 and WAV played in another app (same as in the tool? name right?); the loading animation (cool enough?).

## Liquid Glass (Drephie, 2026-12-22: "tool by tool")

Only in the Liquid Glass theme; the layout, the words, the sound and the other themes stay as they were. The sliders are light in a groove with a bead of glass, and the switches are a lens that slides. The shared parts are in `shared/ui/glass.css`; the tool's own part is at the end of `key-speed-changer/key-speed-changer.css`.
