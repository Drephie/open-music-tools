# Pitch Detection: spec

**Status:** decided with Drephie, 2026-12-18, built the same day; not yet phone-tested. Pitch Detection is the **Vocal Tuner and the Pitch Detector in one tool**, with two views. Everything in `specs/vocal-tuner.md` (the Tuner view) and `specs/pitch-detector.md` (the Graph view) still holds: those two specs describe each view in detail. This page only says what the merge changed.
Items marked *(Claude's pick)* weren't asked: say if you want them changed.

## What it is for

One place to sing into: **Tuner** answers "is this note in tune?" with the note, the cents and the 3D ball; **Graph** shows how your pitch moves over time, for lessons. The home page card is **Pitch Detection** in the Tuners section, next to the Instrument Tuner.

## What changed

- **Names** (Drephie, 2026-12-18): **Pitch Detection** in English; **Detección de tono** in Spanish; **Rilevamento dell'intonazione** in Italian (names that describe a tool are translated).
- **A view switch** under the title, **Tuner | Graph**. The view you used last is remembered on this device; a first visit opens the Tuner *(Drephie's choice: the Tuner first)*. `?view=graph` opens the Graph, `?view=tuner` the Tuner.
- **One microphone, one Start/Stop**, shared by both views. Both views are fed by every frame, so switching while listening loses nothing, and the Graph can look back at what you sang while the Tuner was showing *(Claude's pick)*. Going from the Graph to the Tuner while paused goes live again *(Claude's pick)*.
- **Settings show only what the view uses**: Tuner: note names, In tune within (10 / 5 cents), Movement (Calm / Quick). Graph: note names, Highlight a key, Microphone sensitivity (with its level bar). Theme, language and note names are common. Sensitivity and the key still apply to the Graph only, as before *(Claude's pick)*.
- **Pause** (the round button) shows only in the Graph while listening.
- **Keyboard:** Space starts and stops in both views; P and the arrow keys work in the Graph only.
- **The piano** (tap a key in the Graph) loads its samples the first time the Graph shows, so someone who only uses the Tuner never downloads them *(Claude's pick)*. The audio session is set for playing only while the Graph is showing; the Tuner makes no sound and leaves it alone. While it listens, the session records in both views (`shared/pitch.js`, 2026-12-20).
- **Saved settings** stay in this browser, under the Vocal Tuner's old key (`vocal-tuner.settings.v1`) with the view added; the Pitch Detector's saved choices (note names, key, sensitivity) are read from its old key until this page saves its own.
- **Old addresses keep working.** The page stays at `/vocal-tuner/` (so no shared link or search result breaks and nothing else moves). `/pitch-detector/` is a small page that sends people to `/vocal-tuner/?view=graph` (keeping `?lang=es` or `?lang=it`), with its own share picture and a canonical link to `/vocal-tuner/`. Its sitemap entries are gone; GitHub Pages can't send a real 301, so search engines learn the move from the canonical link.
- **Search texts and share picture** (`share.jpg`, 1200×630, the Pitch Detection name) in en, es and it: in the page's `<head>` and `shared/ui/seo.js`.

## Built on

Unchanged: `shared/pitch.js`, `shared/pitch-line.js`, `shared/ui/pitch-graph.js` (also used by Pitch Training), `shared/wave.js`, `shared/sound.js` (Tone.js 14.8.49, as before), the Tuner's `vocal-tuner/ball.js`. New: `vocal-tuner/view-early.js` (the view before the first paint, so the page doesn't jump from Tuner to Graph). The two old tests (`tests/pitch-detector.html`, `tests/pitch.html`) test the shared engine and the graph's line; they still apply.

## Privacy and credits

As both: "The microphone's sound is analysed on your device as it comes in, then thrown away: nothing is recorded, kept or uploaded." The piano is the Salamander Grand Piano by Alexander Holm (CC BY 3.0), credited in About. The Privacy page says "Pitch Detection and the Instrument Tuner" use the microphone.

## How we check it

**Claude:** the engine tests (`tests/tools/release-check.sh`); in the browser at 375 × 667 and on a computer: both views open, the switch, Settings in each view, `/pitch-detector/` (also with `?lang=es`) reaching the Graph; the release-check page for both views in every theme and language.

**Drephie, on the phone** (home Wi-Fi https link): sing in the Tuner, then switch to the Graph while it is listening: is the line there, with what you just sang? Start in the Graph, tap a piano key, pause, drag back; does Pause hide in the Tuner? Does the screen still fit in Spanish and Italian? Open `/pitch-detector/` from an old link. Is the piano loud enough with the microphone on (iPhones may play more quietly while listening)?

## Liquid Glass (Drephie, 2026-12-22: "tool by tool")

Only in the Liquid Glass theme; the layout, the words, the sound and the other themes stay as they were. The ball is a ball of glass that lights up when the note is in tune; on it the note stays white, so it reads. In Graph the voice is a line of light over the keys. The shared parts are in `shared/ui/glass.css`; the tool's own part is at the end of `vocal-tuner/vocal-tuner.css`.
