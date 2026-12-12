# Chord Finder: spec

**Status:** Drephie waived the approval (2026-12-12: "make the chord detector, works with mp3 wav and youtube link. proceed immediately without asking approval"). Built straight after this spec. Everything here is *(Claude's pick)* unless it quotes Drephie or ROADMAP.md: say what to change.

## What it is for

See the chords of a song you have, follow them while it plays, and fix the ones it got wrong, so you can play or sing along. The key comes from the BPM & Key Finder's engine.

## What it does

- **Give it a song** (nothing leaves the device):
  - **Choose a file** (MP3, WAV, and anything else the browser plays), or drop it on the page on a computer.
  - **Paste a YouTube link** (computers with Chrome or Edge, as in the BPM & Key Finder): the video plays in YouTube's own player (youtube-nocookie.com, loaded only after a link is pasted) and the tool listens to this same tab ("Share tab audio"). **Find the chords** listens to 30 seconds; **Listen to the whole song** listens up to 10 minutes, until the video ends. Then it plays back what it heard, with the chords.
  - On phones: "A YouTube song on a phone? Record your screen while it plays, then choose the recording."
- **Reading:** "Finding the chords…" with a progress bar.
- **The answer:**
  - The **key** at the top ("Key: G major"), named as the BPM & Key Finder does.
  - The **chord now** big, the **next chord** small beside it, while the song plays.
  - **The chord sheet:** every chord as a card in a row that wraps, in order, with its time. The one playing is lit and stays in view. Tap a card to jump there.
  - Chords are major, minor, 7, minor 7, maj7, diminished, sus4 and "no chord" (N.C.); a slash bass (C/E) when the lowest note is clearly another chord note. Spelled for the key, letters or Do Re Mi (Settings).
- **Fixing a chord** (ROADMAP: "built to be easy to correct"): **Edit** on a card (or tap the lit card twice) opens a small window: root (12 notes) and type, with **Hear it** to compare, **Same as the one before** / **Join with the next**, and **Undo**. Edits stay only on the screen (we don't store people's work); **Copy chords** copies the sheet as text (one line per 4 bars where beats were found, else chord and time).
- **Play / Pause** and a position bar; **Chord sounds** on/off plays each chord softly on the piano with the song, to check by ear.
- **Not found:** silence, noise, under 10 seconds: the BPM & Key Finder's messages. Only drums: "No chords found (only drums?)".
- Keyboard: Space play/pause, ← → previous/next chord, E edit the chord playing, O choose a file.
- Patreon window as in the other tools, never while reading or playing.

## How it reads chords

Essentia's own chord reading scored 69% in the trial. Here: the song's beats (as the BPM & Key Finder), then for each beat the notes heard (HPCP chroma, 12 note classes) above the bass and, separately, the bass notes (40–250 Hz). Each beat is matched to chord shapes with the bass note counting first, then the best path through the song is chosen with a cost for each change (chords last at least a beat or two) and a small preference for the key's own chords. The engine change is an option of `shared/analysis.js` (`chords: true`), off for the BPM & Key Finder.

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
