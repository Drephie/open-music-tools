# Piano: spec

**Status:** approved by Drephie, 2026-10-23. Built the same day; changed after Drephie's iPhone test (marked *after the phone test*).
Built from Drephie's prototype Diapason (MaySuite): same design, with the hub's sounds, themes and languages. Items marked *(Claude's pick)* weren't asked: say if you want them changed.

## What it is for

A piano in the browser for anyone: play notes and chords, hear a real grand piano, and see the name of what you play. A singer can also leave a note or chord sounding (a drone) to sing against.

## What it does

- **88 keys** (A0 to C8), a part of them on screen. Drag the **scroll bar** at the bottom (marked C1 to C7) to move along: the keys follow the finger smoothly and settle on a whole key when you let go; a tap on the bar glides there *(after the phone test: whole-key jumps felt jittery)*. Starts on middle C.
- **Always sideways on phones.** A phone held upright shows the piano sideways by itself, as it looks after turning the phone to the left (no "turn your phone" screen). With auto-rotate on, the phone turns the page itself and both sideways directions work. With rotation lock on, holding the phone the other way turns the piano around by itself where the page may read the motion sensor (Android); iPhone would ask a one-time "Allow motion" question for that, so there **Turn the piano around** (⟲) in Settings flips it instead *(Claude's pick; moved off the bar after the phone test)*. On computers and tablets the layout fits the window.
- **Key size:** **Keys on screen** − 12 + in Settings *(moved off the bar after the phone test)*, from 7 big to 17 small white keys across a sideways phone; starts at 12, an octave and a fifth (C to the G above the next C; Drephie, 2026-10-23: 10 was too few). On a phone it counts keys, so every phone starts at 12 whatever its width *(2026-11-04: keys were too small on wider iPhones)*; on computers and tablets a key keeps one size, so they show more keys.
- **Up to 7 notes at once, or more:** every finger plays its own key, and sliding a finger plays each key it crosses. iPhones track at most 5 fingers at once (iPads more); Ring and Drone let you go past that.
- **Three ways a key sounds** (Diapason's Short, Hold and Latch, renamed). Changing it stops every sound.
  - **Hold** (default): sounds while you hold the key.
  - **Ring:** the note fades away gradually by itself from the moment you strike it, like a piano note dying out, and the key's light fades with it. Low notes fade more slowly: about 6 s at C2, 3.5 s at C4, 2.2 s at C6 *(after the re-check: Diapason's 3–8 s at full level, then off, was too long and not gradual, with nothing to see; then Drephie asked for a bit longer than 2.4 s at C4)*.
  - **Drone:** tap a key to start it, tap again to stop. Drone keys get a dot. Grand Piano and Harp fade by themselves; Pad and Organ hold.
- **Six sounds**, in a dropdown: Grand Piano (the sampled Salamander), Electric Piano, Synth, Pad, Organ, Harp.
- **Chord name** (top left, as in Diapason), for every note that is sounding:
  - one note: its name big with the octave (Do 4), then its other name and pitch (C4 · 261.6 Hz);
  - two notes: the interval, short and in words ("M3", "major 3rd"), and the two notes;
  - three or more: the chord (Cmaj7), plain words ("C major seventh"; "C major, E in the bass" for C/E), the notes (C4 · E4 · G4 · B4), and **Also** with other names for the same notes. Notes with no chord name show "—" and the notes.
  - It lights up when you play and fades over 1.5 s; the last one stays until you play again.
  - Spelled for the chord: B♭ in B♭m, A♯ in F♯. Each chord takes the spelling with the fewest sharps and flats (C♯m, not D♭m; A♭, not G♯).
  - About 40 chord types from Diapason's list: major, minor, diminished, augmented, sus, 6ths, 7ths, 9ths, 11ths, 13ths, add9 and the altered ones.
- **Note names**, in Settings *(moved off the bar, 2026-11-04)*: **Note names** C D E or Do Re Mi, and **Names on the keys** Show or Hide. Starts on Do Re Mi in Italian and Spanish, C D E in English. Black keys show the sharp name (Do♯), or while pressed the chord's spelling (Re♭). C keys show their octave (Do4); middle C has a mark.
- **Computer keys, on computers only:** A W S E D F T G Y H U J K play an octave from C, and O and L the C♯ and D above it (Drephie, 2026-12-28) (small keycaps on those keys show which), Z and X move it down or up an octave, and holding Space lets notes ring *(Claude's pick)*. Phones and tablets show none of this.
- **Computer keyboard**, in Settings, on computers only (Drephie, 2026-12-28): QWERTY, QWERTZ (German) or AZERTY (French). The same places on the keyboard play the same notes on all three; the letters on the keys and in Help change to those printed there (AZERTY: Q Z S E D…, with W and X for the octave). Until it is chosen, Chrome and Edge tell the page which one it is; other browsers start on QWERTY *(Claude's pick)*.
- **Patreon window**, as in the Metronome. While any note sounds (held, ringing or drone) the page counts as in use, so the window never interrupts.
- Keeps the phone screen awake while a drone sounds (on the real https site) *(Claude's pick, at build time)*.
- On iPhone the very first touch may sound a moment late: browsers allow sound only once a finger has lifted after a tap.

## Metronome and recording (approved by Drephie and built 2026-12-28)

Drephie: "I would like for piano to have a metronome option and also a record option, where I can record an audio file of me playing the piano. And the BPM underneath can either be muted or heard in the audio based on what you choose." Everything else here was *Claude's pick*, approved with the plan.

**On screen:** two new buttons in the top bar, left of "?": a metronome, then a red record dot (the place `design-rules.md` gives recording). On phones they join the one bar row; Hold | Ring | Drone moves to the bottom row when there is too little room, as it does today. The keys stay as tall as now.

**Metronome.** Its button opens a small window:
- Start / Stop, speed (− 100 +, 40 to 240, and Tap), beats per bar (2, 3, 4 or 6; starts at 4), click volume.
- **Click in the recording: Off / On.** Starts Off. You hear the click while you play either way; this only decides whether it is in the file.
- It goes on when the window closes. The button then lights up on each beat and pressing it opens the window again, with Stop first.
- One click sound, the first beat stronger. Rhythm patterns, in-between clicks and other sounds stay in the Metronome tool.
- Speed, beats, volume and the Off / On choice are remembered. It never starts by itself.

**Recording.** The piano's own sound, and your voice only if you switch it on in Settings. Nothing is uploaded.
- Press the dot to start. If the metronome is on, one bar is counted in first; the count is never in the file, which starts 0.1 s before beat 1 *(at build time: a note struck a little early keeps its beginning)*. If it is off, recording starts at once.
- While it records, the dot becomes a stop square with the time under it *(at build time: so no button moves under a finger)*. Press it to stop.
- The file is an MP3: small, and it opens everywhere. It is saved the way Chordigits and Choordination will do it: downloaded on a computer; on a phone a small card offers Share or Download.
- The metronome's speed, beats and Off / On choice can't change during a recording. Stopping the metronome or changing the piano's sound can.
- A recording stops by itself after 30 minutes and is saved. Leaving the page while recording asks first: Leave or Stay.

**Record my voice.** Drephie: "Give an option hidden in settings to also record mic when recording the instrument."
- A switch in Settings and nowhere else, with the name it has in Chordigits and Choordination. Off at first (there it is on), then remembered.
- With it on, the browser asks for the microphone when you press the dot, before the count-in. The microphone is on only while recording. The voice goes into the file and never to the speakers.
- Under the switch, when it is on, a short tip: wear headphones. Without them the microphone also hears the piano, and the click too, so the click can end up in the file even when Click in the recording is Off.
- If the microphone is refused or silent, the piano is still recorded and a message says the voice isn't in it.
- Voice and piano are one file, not two.

**Not included:** listening back or trimming on the page, a list of recordings (we don't store people's work), MIDI files.

**Built on:**
- `shared/transport.js` for the click. One small addition: a way to send the clicks into a recording too. The Metronome and other tools don't change.
- `shared/recorder.js` and `shared/ui/save-take.js`, the engine made for Chordigits and Choordination on the branch `claude/in-browser-recording-aa50e0`. Only its shared files were taken from there, so the changes to those two tools wait for Drephie's own yes. It gained two things here: it says when a take begins, and it fills with silence what the browser skips while a take begins (up to 0.19 s in Chrome: everything after it came too early).
- To turn that WAV into the MP3, the encoder the Vocal Splitter uses (`vocal-splitter/files.js`).

**Also changes:** the Privacy page (it names every tool that uses the microphone or records), "Nothing is recorded" under Privacy and credits above, Help and About, all texts in English, Spanish and Italian, and the search texts.

**Checks, Claude:** the click's timing in a finished file, measured; the click absent from the file when Off and present when On; the count-in never in the file; the microphone never asked for with Record my voice off, let go of after every recording, and refused or silent without losing the take; no clipping with many notes and the click; 8 themes, 3 languages, phone sizes from `design-rules.md`; `sound-test.py`, `window-test.py`, `release-check.sh`.

**Checks, Drephie:** by ear, click against piano loudness, whether playing with the click feels on time, a recording with the click Off and On, and one with your voice (are voice and piano together, and is their balance right?); on the iPhone, the new buttons, recording, and Share.

## Not in this version

MIDI keyboard input (Drephie, 2026-10-23: computer keys only; MIDI wouldn't work on iPhone anyway), a key setting with scale dots, softer and louder by touch, the pitch monitor (Phase 3, from Diapason's Intonazione), offline and install (Phase 6).

## Layout

**Sideways phone (about 667 × 375), top to bottom; nothing scrolls the page:**
1. Bar, one 44 px row *(2026-11-04: two rows and a hint line took too much height, and Home sat next to (i))*: Home on the far left, the chord name big with its words and notes beside it, then [Hold | Ring | Drone] [Sound ▾] and (i) (⚙) at the far right. When that leaves the chord name too little room (small phones, Spanish and Italian), Hold | Ring | Drone moves to the bottom row beside the scroll bar. What the chosen mode does shows for 3 seconds over the keys when the page opens or the mode changes, and goes at the first key. No title on phones, to give the keys room (like Diapason; *Claude's pick*).
2. The keys, filling the rest.
3. The scroll bar, with "Patreon" and "@drephie" small at its two ends *(Claude's pick)*.

**Computer:** title, About and Settings at the top; the chord name bigger, with the same two rows of controls on the right; the keys about as long for their width as on a real piano (270 to 340 px; Drephie, 2026-12-22, every theme: up to 560 px was too tall); scroll bar; footer.

**Settings (⚙):** one row each (two columns on a sideways phone, so it never scrolls): Theme, Language, Note names, Names on the keys, Keys on screen, Volume (0–100%, starts at 100%; *Claude's pick*), and Turn the piano around on an upright phone.
**About (i):** short text as in the Metronome, the Salamander credit, the Patreon button, keyboard tips on computers only.

## Wording (English)

Hold, Ring, Drone; Names; Do / C; Sound; Keys on screen; Also; Interval. About: "Free, open-source music tools by Drephie. No ads, no trackers, nothing uploaded: everything runs in your browser. Piano sound: Salamander Grand Piano by Alexander Holm (CC BY 3.0)." Spanish and Italian come at build time, using Diapason's Italian where it fits (Tieni, Bordone, Nomi).

## Remembered

In this browser only: sound, Hold/Ring/Drone, names on/off, Do/C, key size, where you scrolled, volume, the turn-around, theme and language. Drone notes don't come back after a reload.

## Built on

- `shared/sound.js`: the six sounds and the volume, unchanged. The samples start loading when the page opens, so the first note is ready.
- `shared/theory.js`: gets a chord namer (Diapason's list with the spelling rule above), tested in `tests/theory.html`.
- `shared/ui/`: page parts, windows, dropdowns, translations. Two additions: dropdowns that open the right way when the page is drawn sideways, and piano-key colors for each theme in `themes.css`.
- The hub service worker (`/sw.js`).

## Privacy and credits

Nothing is uploaded. A recording is made only when you press the dot, and the microphone is used only then and only with Record my voice on. The piano samples (Salamander Grand Piano by Alexander Holm, CC BY 3.0) load from the Tone.js site and are credited in About. The other five sounds are made in the browser.

## How we check it

**Claude:** 5 themes, 3 languages; sideways phones (667 × 375, 844 × 390), upright phones drawn sideways (375 × 667, 390 × 664), and desktop; keyboard only; every window and dropdown; chord names against a list of known chords; `tests/theory.html` and `tests/transport.html`.

**Drephie, by ear and hand on the iPhone:** each of the six sounds low, middle and high; the delay between touching a key and hearing it; 5 fingers at once and sliding; Hold, Ring and Drone; the names of a few chords you know; upright phone shown sideways, then turned both ways; key size; the Spanish and Italian wording.

**Drephie's iPhone test (2026-10-23):** everything works (sound, delay, fingers, modes, chord names, size, wording); changes asked: smoother scrolling, key size and turn-around into Settings, a better-balanced bar. **Re-check:** those three perfect; Ring was too long and not gradual, with no visual feedback, so it now fades gradually with the key's light; Drephie then picked a bit longer (3.5 s at middle C).

**Phone layout pass (2026-11-04, Drephie: "keys are small, too much height on buttons, Home opens (i)"):** one bar row instead of two plus a hint line, names into Settings, 12 keys by count on phones. At 844 × 390 (Drephie's iPhone sideways) the bar went from 98 to 44 px and the keys from 211 to 282 px tall. Home now sits at the other end of the bar from (i); the misfire could not be reproduced in Chromium (probably the iPhone's tap correction between targets 6 px apart), so Drephie's phone test decides.

**Liquid Glass (2026-12-22, that theme only):** Drephie picked "Milk glass" out of three looks built on the real page (the others: frosted grey keys the night shows through, and clear crystal keys). White keys are milk glass and black keys smoked glass, both with a polished face, a thick rim and a front edge, so it reads as a piano at once. A sounding key fills with blue light that falls on the keys beside it: ice blue on white keys, deep blue on black ones, so the names stay readable (at least 4.5 : 1) also while Ring fades; a drone has a bead of light. The switches are grooves with a sliding lens, and the scroll bar's lens is the part on screen. Layout, wording and sound are the same. The keys have no blur and at most one soft shadow each: with more, touches lit up late while many drones sounded.
