# Learn a Song: spec

**Status:** approved by Drephie, 2026-12-16. Built 2026-12-17 (`learn-a-song/`), on the home page as Beta. Still open: Drephie's test at the end of this page.
Drephie's answers of 2026-12-16 are marked *(Drephie)*. Everything else is *(Claude's pick)*: say what to change.

## What it is for

You give it a song you like; it finds the chords and shows your hands how to play them on a piano, one small step at a time, until you play along with the song. For complete beginners: no theory, no reading music.

## What it does

**1. Give it a song.** One of:
- **A song file** (MP3, WAV, or anything the browser plays). Its chords, key, beats and bars are found on the device exactly as the Chord Finder does, so both tools always say the same.
- **A project file from the Chord Finder** (the song with its chords, words and settings). It opens at once, with your fixes and your key, and no new listening.
- **A YouTube link**, on a computer, in Chrome or Edge *(Drephie, 2026-12-29: finding the chords should never need the Chord Finder)*: the video plays in the page and is heard from this same tab, as in the Chord Finder and the Karaoke Maker; then the lesson opens. On a phone the page says how to record the screen and open the recording.
- **A wrong chord:** the page sends you to the Chord Finder: fix it there, save the project, open it here. No second chord editor.

**2. Four steps**, as tabs. They are in order, but nothing is locked.
1. **Chords:** each different chord of the song once, the most used first ("These 4 chords are 90% of the song"). See it on the keys, hear it, play it.
2. **Changes:** going from one chord to the next and back, the most common changes first. Keys that stay have a small = ; a dashed outline shows where the others go, and a line says it in notes ("= Do: stays, Mi → Fa"). Listen to me asks for the first chord, the second, and the first again.
3. **Slowly:** a few bars in a loop (4 to start; 2 or 8), at 60% speed at the same pitch, with a bar of clicks first. Previous and next piece; the speed goes from 40 to 100%. The next chord stands in the middle, right over the keys, with a dot for each beat left *(Drephie, 2026-12-29)*; the same in "With the song", and as in the song guide of Chordigits and Choordination.
4. **With the song:** the whole song, the chord to play now big, the next one beside it with the beats left. The same speed control, at 100% to start.

**3. The keys show the hands.**
- **Both hands** *(Drephie: the default)*: the right hand plays the chord, the left hand one low note. **Right hand only** is an option. It is shown right under the right hand's keys (F2 to E3), and any octave counts when it listens *(Drephie, 2026-12-29: two octaves lower was too low)*.
- The keys to press are filled: one colour for each hand, and also a shape and a finger number, so colour is never the only sign. The name is on the key (Do, Mi, Sol), spelled for the song's key (Si♭, not La♯), in letters or Do Re Mi.
- Middle C is marked, with the words "the Do in the middle of your piano", so the place can be found on a real one.
- **Fingers:** 1 is the thumb, 5 the little finger. Right hand, three notes: 1 3 5, or 1 2 5 for the first inversion; four notes: 1 2 3 5, or 1 2 4 5 when the top two are neighbours; sus4: 1 4 5. Left hand: 5. They are a suggestion, and the page says so.
- **While the song is read**, under the wave: two hands on the keys with the numbers 1 to 5 on their fingertips (square left, round right, as in the lesson), lighting up one after the other; only the right hand when Hands is set to it. The same picture is in How it works *(`learn-a-song/hands.js`, 2026-12-27)*.
- Tap a key to hear it; **Hear it** plays the whole chord.

**4. Inversions** (the same notes in another order, so another one is the lowest).
- **The closest shape is the default** *(Drephie)*: at each change the right hand takes the shape nearest to the one before, so it moves as little as possible. The same chord can then have two or three shapes in one song; the Chords step shows the most used one first, and its others under it ("Also played like this").
- **With Simple chords on, a chord always looks the same** *(Drephie)*: one shape for each chord, kept for the whole song, so 4 chords are 4 shapes to learn. Those shapes are chosen together so that the hand still moves little.
- All the shapes the tool picks fit in about an octave and a half around middle C, so the keys on screen stay still.
- **Change the shape:** Closest (the default), Basic, 1st inversion, 2nd inversion (and 3rd for four notes). Your choice holds for that chord everywhere in the song, until you pick Closest again; the chords around it take the shapes nearest to it.
- **Chords like Do/Mi** (Do with Mi as the lowest note): the left hand plays the Mi. With the right hand only, the shape with Mi at the bottom is used.

**5. Chords as in the song** *(Drephie: the default)*: Domaj7 shows its four notes. Five-note chords (9, 11, 13) share out: the left hand has the main note, the right hand the other four; with the right hand only, the 5th is left out. **Simple chords** (a switch, off) makes them three notes, always in the same shape: Domaj7 and Do9 become Do, Do/Mi becomes Do.

**6. Moving on: you say it, or you play it** *(Drephie)*.
- **Got it:** marks the chord or the change as learned and goes to the next one. Always there; works with any piano, also in headphones.
- **Listen to me** (the microphone, off until you tap it; the Chords and Changes steps, where the song is silent): you play on your real piano, and the keys it hears light up as you play. When the chord is right it says so and moves on by itself; a missing or extra note is pointed at gently ("Almost: the Mi is missing").
- It checks a chord it already knows you are trying to play; it does not write down unknown notes (that was dropped in the roadmap and stays dropped).
- **What it can't know, said on the page:** which finger or which octave you used, so the right notes in another order count as right. A note can also be missed, or believed when it wasn't played, because piano notes contain each other. So it never blocks: Got it always works.
- **It is tried out before it is built in:** piano chords with one note wrong or missing, room noise, then Drephie's real piano. Goal: right chords accepted at least 95% of the time, wrong ones at most 5%. If it misses that, Drephie hears the numbers and decides. **First numbers (2026-12-16, 6701 chords mixed from real piano notes, with room sound, hiss and a small microphone):** right chords accepted 94%, after about 0.6 s; a wrong key let through 2%; a key too many 6%; a different chord 0.3% (4 of 1440). A forgotten note is the weak spot: 10% let through, 31% when it is the 5th (Sol in a Do chord), because the low Do already has it inside. Next: Drephie's real piano (`tests/chord-ear.html`).

## Not in this version

Guitar, ukulele and other instruments. MIDI keyboards. Listening to you while the song plays (Slowly, With the song). Reading notes on a staff. The words on screen. The song's own rhythm or melody to play (you hold each chord). Moving the song to an easier key here (the Chord Finder's project keeps the key you chose there). Keeping your progress for next time.

## Controls

| Control | Range | Default |
|---|---|---|
| Step | Chords, Changes, Slowly, With the song | Chords |
| Hands | both, right only | both |
| Simple chords | on / off | off |
| Shape | Closest, Basic, 1st, 2nd (3rd) inversion | Closest |
| Listen to me | on / off | off |
| Piece | 2, 4 or 8 bars, previous / next | 4 bars |
| Speed | 40 to 100% | 60% Slowly, 100% With the song |
| Play the chords too (steps 3 and 4) | on / off | on |
| Names on the keys, note names | show / hide, C D E / Do Re Mi | show, by language |
| Theme, language, volume | the hub's | the hub's |

## Layout

**A phone has its own layout** *(Drephie, 2026-12-29: "redesign it from the ground up so that it's made for mobile")*: one screen from 375 × 553 up, nothing scrolls, no panel. The computer's page is not squeezed into it.

- **Top bar:** Home, the song's name with "Options ▾" under it (the whole name opens Options; "Another song" is in there), ? and Settings.
- **The four steps** in one row, with one short word each.
- **Chords and Changes:** the chords as a row of small buttons · the chord, big · **one keyboard from edge to edge with only the keys this song needs** (at least eight white ones, middle C among them), so each is about as wide as a finger · **the left hand as a line of words** ("Left hand: C, any octave"; a tap plays it, and it lights when heard) · at the bottom, for the thumb: Hear it, Listen to me, Got it.
- **Slowly and With the song:** "Now" and "Next", equally big, side by side · four wide bars that count the beats, right over the keys · the bars of the song or the place in it · speed with − and +, and one big Play.
- **A finger across the words** goes to the next or the one before.
- **On its side:** words on the left, keys on the right, buttons in one row.

**Computer and tablet:** one long keyboard with both hands in their real places; the chords on top, the controls below.
**Computer keys:** Space hear or play/stop, Enter Got it, ← → previous/next, 1 to 4 the steps, M Listen to me, O open a song.

## Wording (English)

Learn a Song (Impara una canzone, Aprende una canción); Chords; Changes; Slowly; With the song; Hear it; Listen to me; Got it; Right hand; Left hand; Shape; Closest; Basic; 1st inversion; Simple chords; Both hands; Right hand only; "The same notes in another order"; "Almost: the E is missing"; "The fingers are a suggestion".

## Remembered

In this browser: Listen in silence (YouTube), hands, Simple chords, Play the chords too, names, speed, volume. Never the song, its chords, your shapes or what you ticked: a new visit starts fresh.

## Built on

- **Moved from `chord-finder/` to `shared/`, unchanged:** `chords.js`, `bars.js`, `project.js`. The recipe that joins them is `shared/song-reader.js`, so both tools read a song the same way. The project file (.omt) is opened with `shared/project-file.js`, already there, and `project.js`.
- **Its own player** (`practice-player.js`): the song at any speed at the same pitch, in a loop, with the clicks before it (Signalsmith Stretch, as in the Key & Speed Changer). The Chord Finder's `player.js` stays where it is: it mixes voice and instrumental, which this tool doesn't have.
- **New:** the shapes and fingers (`shapes.js`) and what there is to learn in a song (`lesson.js`), pure rules, tested; a small keyboard drawing, `shared/ui/keyboard.js` (the Piano's is part of its page); the chord listener, `shared/chord-ear.js`, on `pitch.js`'s microphone.
- As they are: `chord-model.js`, `analysis.js`, `theory.js` (`closeVoicings`, `spellOnLetter`), `sound.js`, `offline.js`, `ui/`.

## Privacy and credits

Nothing is uploaded, recorded or kept: the song stays on the device, and the microphone's sound is thrown away as it is heard. No new outside service, sound or model. Credits in About: the Salamander piano (CC BY 3.0) and the Chord Finder's engines.

## How we check it

**Claude:** a test page (also with `jsc`): every chord type on all 12 notes, every shape and both hands; names right for the key; every shape within reach of one hand (an octave) and on the screen's keys; the closest shape really is the closest at every change; Simple chords (three notes, one shape for each chord); slash chords; loops that start and end on the bar; the chord listener on made-up piano chords, wrong notes, noise and silence. Then the Chord Finder's own tests, every theme and en/es/it at 375 × 667, 390 × 664 and computer width, and keyboard only.

`python3 tests/tools/learn-phone-test.py` (about a minute) measures the phone's lesson in every theme, language and size, upright and on its side: nothing scrolls, is cut or lies on something else.

**Drephie, by ear and hand, on the phone beside a real piano:**
1. The keys and fingers shown are comfortable to play, in both hands.
2. The shapes move little from chord to chord, and sound right with the song.
3. At 60% the song still sounds clean; the loop comes round without a bump.
4. The chord lights up exactly when it changes in the song.
5. Listen to me: right chords accepted quickly, wrong ones not, at your normal distance from the piano.
6. The balance between the song and "Play the chords too".
7. The Italian wording, with Do Re Mi.

## Liquid Glass (Drephie, 2026-12-22: "tool by tool")

Only in the Liquid Glass theme; the layout, the words, the sound and the other themes stay as they were. The keys are frosted white and smoked black glass, lit from inside for the notes to play. The shared parts are in `shared/ui/glass.css`; the tool's own part is at the end of `learn-a-song/learn-a-song.css`.

## On a computer (design overhaul, December 2026)

Where both hands stand on one keyboard, the line under it says which mark is which hand and what the finger numbers mean. On a low window the sliders share a line, so the main button is always whole on the screen. A new song file can be dropped at any moment of a lesson.
