# Learn a song in Choordination and Chordigits: spec

**Status:** approved by Drephie, 2026-12-29. Built on the branch `claude/song-guide` (it contains the in-browser recording), not merged: Drephie tests it first.
Drephie's answers of 2026-12-29 are marked *(Drephie)*. Everything else is *(Claude's pick)*: say what to change.

## What it is for

You give Choordination or Chordigits a song. The screen then tells you, in time, which chord comes next, what your hands do to play it, and the words to sing, like a teleprompter. When you are ready you press Record, and the video shows none of that help: it looks as if you know the song by heart *(Drephie)*.

## What it does

**1. Give it a song.** A new button, **Learn a song**, in both tools. A song file, a YouTube link (computers, Chrome or Edge) or a Chord Finder project, as in Learn a Song. The chords, key, beats and words are found on the device. The camera rests while the song is read.
- The tool sets itself to the song's key, and puts your own settings back when you close the song.
- **Words:** heard by themselves, often with mistakes, so "Have the words? Paste them" is there too, as in the Karaoke Maker. **With words pasted, it only starts when each has its real place in the song** *(Drephie, 2026-12-29)*; if that can't be found, or they are another song's, it says so and shows none of them. The same in the Karaoke Maker and the Chord Finder.

**2. The guide on the screen.**
- **Now** and **Next:** two chords with their names, and what to do for each one in this tool:
  - Chordigits: the pictures of the two hands (how many fingers; palm, back or sideways; colour fingers), the 3D ones already in How to play. With colour fingers it is one picture: the hand as it is held, with those fingers up ("1 finger, sideways") *(Drephie)*.
  - Choordination: the slice to choose on each wheel, also outlined on the wheels themselves.
- **The words:** the line being sung, with the next one under it, and each chord above the syllable where it changes.
- **The time, for the eyes** *(Drephie)*: a dot for each beat left before the next chord, going out one by one. Always there, also while recording.
- It stands at the top of the screen, close to the camera, so your eyes stay near the lens.
- When you play the right chord, it gets a tick. The tool knows what you played from your hands, so no microphone is needed.

**3. Practising.**
- **Click** *(Drephie)*: a metronome click on each beat, the first of the bar stronger. On at first, one tap to turn it off.
- **The original song, if you want it** *(Drephie)*: on at 50% volume, with a slider for the **voice** and one for the **instruments**. Splitting them takes a while, so the whole song plays at 50% first and the two sliders appear when they are ready.
- **Speed:** 100% at first, down to 50% at the same pitch.
- **Wait for me:** a switch, off. The guide stops at each chord until you play it.
- **A piece at a time:** the arrows go one line back or on, and that line is there to read at once, also while it counts in; **Back to the start** *(Drephie, 2026-12-29)*; Repeat this line.
- One bar of clicks (or only the dots, with the click off) before you come in.

**4. Recording.**
- The tool's own Record, as it is (sound only or video, "Record my voice").
- **You see** the guide: chords, words and beats. **The video never has it:** no words, no suggested chords, no beats, no outlines on the wheels *(Drephie)*.
- **You hear and record only your instrument, and your voice if "Record my voice" is on.** The original song turns off by itself and comes back afterwards. So does the click, unless you tick **Hear the click while recording** in the Record window: it never goes into the file, but with the voice on it needs headphones, or the microphone hears it *(Drephie)*.
- **The beat you see is bigger:** where the controls were, a wide bar for each beat of the measure, the first in another colour.
- A silent count on screen (4, 3, 2, 1) before it starts; the count isn't in the video.
- The speed is the one you practised at.

**5. Chords a tool can't play.**
- Kinds it doesn't have become the nearest one (G13 is shown as G7).
- Main notes outside the key: Choordination switches its wheel to all 12 notes. Chordigits has only the key's seven chords with the camera, so it shows the one with most notes in common.
- The page says how many chords were changed, before you start.

## Not in this version

Pasting guitar tabs *(Drephie)*. Fixing a wrong chord here (Learn a Song gets that; a fixed Chord Finder project opens here). A score. The original song inside the recording. Editing the video.

## After this one

1. **Guitar in Learn a Song** *(Drephie)*: the same steps, with guitar chord shapes instead of piano keys. Its own spec.
2. **Record a cover** *(Drephie)*: one screen for any instrument (guitar, piano, only the voice): your camera, with the words and the next chords in front of you, and a video without them. Everything on one device. Its own spec. The guide is built as a shared part from the start, so this uses the same one.

## Controls

| Control | Range | Default |
|---|---|---|
| Click | on / off (off while recording, unless asked for) | on |
| Original song | on / off (always off while recording) | on |
| Voice, Instruments | 0 to 100% each | 50% |
| Speed | 50 to 100% | 100% |
| Wait for me | on / off | off |
| Words | show / hide | show |

## Layout

**Computer:** the guide in a band at the top, over the tool's name (a video still shows the name): three chords: Now on the left, Next in the middle over the words, Then on the right, and under the words the controls: Repeat, Click, Song options, back to the start, a line back, play (in the very middle), a line on, Record, Settings, close. Volumes, speed, Wait for me and Words are in Song options. **The band is centered and covers the tool's own buttons** *(Drephie, 2026-12-29: "it won't show in the video anyways, it should just cover whatever we want")*, so it has Record and Settings itself; the video still shows them. **It has one height, whatever the words:** a long line is written smaller, then on two rows, so nothing under it moves. While it counts in, the number stands in place of the chord of now. While recording, only the button that ends it is there. **Phone, sideways:** the same, smaller: one line of words; Repeat and Click move to Song options. Choordination's wheels and touch pads move under the band, in a video too. The yellow outline shows the chord to get ready for.

## Remembered

In this browser: Click, Original song and its volumes, Speed, Wait for me, Words. Never the song, its chords or its words.

## Built on

`shared/song-reader.js`, `video-song.js`, `lyrics.js`, `song-words.js`, `stems.js`, `transport.js` (the click), `recorder.js` and `record-picture.js` (the in-browser recording, which must be on main first). New and shared: the guide itself and the rules that turn a chord into what the hands do, tested without a camera. `learn-a-song/practice-player.js` moves to `shared/` if both need it.

## Privacy and credits

Nothing is uploaded, and the song and words are never stored. No new outside service, sound or model.

## How we check it

**Claude:** every chord kind on 12 notes in every key gives hands that the tool reads as that same chord; the beats against known songs; a recorded video's pictures and sound searched for any trace of the guide, the click or the song; how smooth the hand tracking stays with the guide on; all themes, three languages, phone sideways and computer.
**Drephie:** is the next chord shown early enough? Can you read the words and still play? Does the click fit the song? Does the video look as if you know the song? On a phone, does it stay smooth?
