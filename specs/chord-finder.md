# Chord Finder: spec

**Status:** Drephie waived the approval (2026-12-12: "make the chord detector, works with mp3 wav and youtube link. proceed immediately without asking approval"). Built straight after this spec. Everything here is *(Claude's pick)* unless it quotes Drephie or ROADMAP.md: say what to change.

## What it is for

See the chords of a song you have, follow them while it plays, and fix the ones it got wrong, so you can play or sing along. The key comes from the BPM & Key Finder's engine.

## What it does

- **Give it a song** (nothing leaves the device):
  - **Choose a file** (MP3, WAV, and anything else the browser plays), or drop it on the page on a computer.
  - **Paste a YouTube link** (computers with Chrome or Edge, as in the BPM & Key Finder): the video plays in YouTube's own player (youtube-nocookie.com, loaded only after a link is pasted) and the tool listens to this same tab ("Share tab audio"). **Find the chords** listens to 30 seconds; **Listen to the whole song** listens up to 10 minutes, until the video ends. Then it plays back what it heard, with the chords.
  - On phones: "A YouTube song on a phone? Record your screen while it plays, then choose the recording."
- **Reading:** "Finding the chords…" with a progress bar. The first song also downloads the chord models ("Getting ready to listen: about 8 MB, only the first time…").
- **The answer:**
  - The **key** at the top ("Key: G major"), named as the BPM & Key Finder does.
  - The **chord now** big, the **next chord** small beside it, while the song plays.
  - **The chord sheet:** every chord as a card in a row that wraps, in order, with its time. The one playing is lit and stays in view. Tap a card to jump there.
  - Chords are major, minor, 7, minor 7, maj7, diminished, sus4, the rarer ones (9, m9, maj9, 11, 13, sus2, 7sus4, aug, dim7, m7♭5) and "no chord" (N.C.); a slash bass (C/E) when the lowest note is clearly another chord note. Spelled for the key, letters or Do Re Mi (Settings).
  - **Unsure chords** (Drephie, 2026-12-15) look like any other chord by default: everyone sees the most likely one. A switch, "Show the less sure chords" (off, remembered), marks them with a **?** and says how many there are; the chord's window then offers up to 3 other chords the models heard, to hear and choose from. Choosing one, or Done, clears the ?.
- **Fixing a chord** (ROADMAP: "built to be easy to correct"): Tap the lit card (or press E) to open a small window: note (12), type (the usual ones, and More for the rest) and bass note, with **Hear it** to compare and **Join with the next**; **Undo** above the chords. Edits stay only on the screen (we don't store people's work); **Copy chords** copies the key and the chords as text, 8 chords a line, each line starting with its time.
- **Play / Pause** and a position bar; **Chord sounds** on/off plays each chord softly on the piano with the song, to check by ear.
- **Not found:** silence, noise, under 10 seconds: the BPM & Key Finder's messages. Only drums: "No chords found (only drums?)".
- Keyboard: Space play/pause, ← → previous/next chord, E edit the chord playing, O choose a file.
- Patreon window as in the other tools, never while reading or playing.

## How it reads chords

**Since 2026-12-15** (Drephie: "Yes, lv-chordia with marked unsure"): lv-chordia's five small models (`shared/chord-model.js`) each hear the song 43 times a second; their average gives the best path through the song, with a cost for each change, and a change next to a beat is moved onto it. A chord is **unsure** when the five don't all hear the same root and triad over it. The key and the beats still come from the BPM & Key Finder's engine. On the trial songs: 96% right, against 87% for the first version.

**The backup** (the first version, used when the models can't be loaded; the page says so): Essentia's notes for each beat (HPCP chroma, 12 note classes) and, separately, the bass notes (40–250 Hz), matched to chord shapes with the bass note counting first, then the best path through the song, with a small preference for the key's own chords. The engine change is an option of `shared/analysis.js` (`chords: true`), off for the BPM & Key Finder.

## Not in this version

Saving a song's chords on the site (our rule). Microphone and other-tab listening (Drephie asked for MP3, WAV and YouTube; easy to add later). Chord diagrams for guitar or piano. Slowing down (the Practice Player). Lyrics.

## Controls

| Control | Range | Default |
|---|---|---|
| Source | file, YouTube link (computers) | |
| Play / Pause, position | the whole song | paused at the start |
| Chord sounds | on / off | off |
| Note names | C D E / Do Re Mi | by language |
| Theme, language | the hub's | the hub's |
