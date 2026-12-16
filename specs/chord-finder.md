# Chord Finder: spec

**Status:** Drephie waived the approval (2026-12-12: "make the chord detector, works with mp3 wav and youtube link. proceed immediately without asking approval"). Built straight after this spec. Everything here is *(Claude's pick)* unless it quotes Drephie or ROADMAP.md: say what to change.

## What it is for

See the chords of a song you have, follow them while it plays, and fix the ones it got wrong, so you can play or sing along. The key comes from the BPM & Key Finder's engine.

## What it does

- **Give it a song** (nothing leaves the device):
  - **Choose a file** (MP3, WAV, and anything else the browser plays), or drop it on the page on a computer.
  - **Paste a YouTube link** (computers with Chrome or Edge, as in the BPM & Key Finder): the video plays in YouTube's own player (youtube-nocookie.com, loaded only after a link is pasted) and the tool listens to this same tab ("Share tab audio"). **Find the chords of the whole song** (the default, Drephie 2026-12-15) starts the video from the beginning and listens until it ends, up to 10 minutes; the page says first how long that takes. **Only 30 seconds** listens from where the video is. Then it plays back what it heard, with the chords.
  - On phones: "A YouTube song on a phone? Record your screen while it plays, then choose the recording."
- **Reading:** "Finding the chords…" with a progress bar. The first song also downloads the chord models: "Loading the tools it needs…", with the reason (everything runs on your device, so they are downloaded into your browser and the song never leaves it). The page never says how big anything is (Drephie, 2026-12-16): the start page suggests Wi-Fi instead. While the first song is heard, the tools for the vocals and the words are fetched too (Drephie, 2026-12-16: "the wait time should include downloading all necessary tools"; `shared/model-files.js`). If the chords are ready first, the page says so and shows how far the rest is: **See the chords** goes on at once, and without a touch it opens by itself when everything is there. Not fetched early: the bigger words model, unless it is switched on, and anything where the browser asks to save data.
- **While you wait** (Drephie, 2026-12-15): while it hears a video, the page says the microphone is off, so you can talk freely (only the tab's sound is captured, `getDisplayMedia`). **Snake** can be played meanwhile (`snake.js`: silent, arrow keys or swipes, the best score is kept on the device); when the chords are ready it pauses where it is and offers **See the chords** or **Keep playing** (Drephie, 2026-12-16). Since then it also glides from square to square, turns at a short swipe anywhere in the game, and waits a moment before a crash, so a turn that comes just late still counts; it pauses when the page is hidden, and with Space. No Tetris: its owners have won in court against look-alike games.
- **The answer:**
  - The song's name, its **key** ("Key: G major", named as the BPM & Key Finder does) and its **BPM**.
  - **The chart** (Drephie, 2026-12-15: "divide it in a sensical way based on how many beats the note plays, default look like tabs"): rows of bars on six thin lines, a slash for each beat, and each chord's name over the beat it starts on, so a chord is as wide as it lasts. A chord held into a new row is named again, lighter. Four bars a row; two when a narrow screen couldn't fit the names. The chord playing is tinted, its beat is lit, and the chart scrolls with the song. Tap a chord to go there.
  - **The player** stays at the bottom of the screen: position, the chord now and the next one, previous, Play, next.
  - **Options** (a button above the chart): beats in a bar (3 or 4), beats ½ / ×2, Play the chords too, Show the less sure chords.
  - Chords are major, minor, 7, minor 7, maj7, diminished, sus4, the rarer ones (9, m9, maj9, 11, 13, sus2, 7sus4, aug, dim7, m7♭5) and "no chord" (N.C.); a slash bass (C/E) when the lowest note is clearly another chord note. Spelled for the key, letters or Do Re Mi (Settings); no space in the names (Do7sus4).
  - **Unsure chords** (Drephie, 2026-12-15) look like any other chord by default: everyone sees the most likely one. A switch, "Show the less sure chords" (off, remembered), marks them with a **?** and says how many there are; the chord's window then offers up to 3 other chords the models heard, to hear and choose from. Choosing one, or Done, clears the ?.
  - **Is it this chord?** (Drephie, 2026-12-16: "a small player that plays the chord in the song (without vocals) and the chord that is thought"): at the top of the window that fixes a chord, the song's moment without the voice and the chord on the piano take turns, equally loud, until stopped; each can also be heard alone. Only those few seconds are separated; where that can't be done the song plays with the voice, and the window says so. A chord with a ? shows only this question first: **This one is right**, or **Another chord** for all the rest.
  - **Edit the chords** (Drephie, 2026-12-16), next to Edit the words, in Bars too: a tap on any chord opens its window. Over the words a chord can also be **dragged to another syllable** (a marker shows where it will land), or moved there with ← and →. It then starts when that syllable is sung, and the chord before it lasts until then; it never passes its neighbours. Undo takes it back.
  - **Key changes** inside a song: the key line says them ("C major, then D major from 0:17"), the chart marks the row where each one starts, and the chords are spelled for the key they are in. The key finder hears the change within a few seconds; the chords decide the exact place (`placeKeyChanges`).
- **Your key** (2026-12-16, Drephie's transposer): − and + move the song up or down by half steps (up to an octave), live (`player.js`, Signalsmith Stretch); the key, the chart, the piano and the copied chords follow. The sound is untouched at the original key.
- **Vocals and instrumental** (2026-12-16, Drephie: "the engine to divide vocal and instrumental stems"): **Separate the vocals** (about half a minute for a song on a recent computer, longer than the song where the browser has no WebGPU; the song can play meanwhile) gives two sliders, **Vocals** and **Instrumental**, from 0 to 100 (Drephie, 2026-12-16: sliders, not on and off). Engine: `shared/stems.js`; how it was chosen: `shared/vendor/sc-former/README.md`.
- **Bars or Words** (2026-12-16): two ways to see the same song.
  - **Words:** type or paste them (a line for each line sung; `[Chorus]` makes a heading), or **Find the words**: the vocals are separated first, then Whisper listens on the device (about 75 seconds in all for a 3:40 song on an M1 Pro). Between a quarter and a half of the words are wrong on real songs, depending on the language and the model, so the page says how many to expect, asks to check every line, and nothing is shown before the person presses "Show with the chords". Each chord starts on the first letter of the syllable it is played on (`words.js`, `syllables.js`: Italian, Spanish and English); the line and the word being sung are lit. Changing the text later keeps the times of the words that stay. Typed words with nothing heard are spread evenly over the song, so their chords are only roughly placed: the page says so, with **Match them to the song**, which listens and keeps the words exactly as typed.
  - **Paste the right words** (Drephie, 2026-12-16: "perfectly synced with the words we did get right"): once the words are found, an empty box takes the real ones. They stay as pasted; each takes the time of the heard word it matches (`matchText`), and the ones heard wrong or not at all go between their neighbours. On nine songs with known times, from words found by the usual model: 76% within 0.3 s, 84% within 0.5 s, 91% within 1 s. "Back to what it found" undoes it. If few words match, the page asks whether they are from this song.
  - **More accurate words** (Drephie, 2026-12-16): a switch under the text, off at first and remembered, for a bigger model (Whisper small): a much bigger download the first time and three times as long. Only on computers: phones and tablets give a page too little memory. Wrong words: English and Spanish 40% to 27%, Italian 51% to 40%.
  - **Languages:** the page says that hearing the words works best in English and Spanish, then Italian, and tries many others. The chords work in any language.
  - **Edit the words:** each word is changed where it stands; the chords, the lines and the scroll stay put. "Edit as text" opens the whole text.
  - A word sung after a wait starts where it is sung, not at the start of the wait (2026-12-16, found by Drephie).
  - The words are never stored on the site or the device, like the chords.
- **Save** (2026-12-16): one button for the project, the PDF and the copy.
  - **Save the project** (Drephie, 2026-12-16: "a file which can be later reloaded to the site even on another device"): one `.omt` file with the song itself, its chords, words, key and every change (`project.js`, `shared/project-file.js`). "Open a saved project" on the start page, or Choose a song, opens it with nothing to hear again. Everything read from a file is checked first. It holds the song's sound, so it is for the person's own use. The vocals are not in it: they are separated again.
  - **Leaving:** Another song, a new file or closing the page asks first when there are changes that aren't in a project file. Cancelling a new song goes back to the open one.
- **Save as PDF** (2026-12-16; `pdf.js`, our own small writer, no library): the words, in plain letters with each chord in bold over its syllable, in two columns when the lines are short; saved from Bars, a grid of four bars a row with repeat signs, like a chord book, and the words on the pages after it. A4, with the song's name (tap it to change it), key (and the recording's, when the key was moved) and BPM; later pages repeat the name and the key and say "2 / 3". Copied sharps and flats come out as # and b. Sheet music is not made yet: it needs the melody's notes.
- **Fixing a chord** (ROADMAP: "built to be easy to correct"): Tap the lit card (or press E) to open a small window: note (12), type (the usual ones, and More for the rest) and bass note, with **Hear it** to compare, **Join with the next** and **Start a bar here** (when the bar lines are off); **Undo** above the chart. The song stops while the window is open. Edits stay on the screen and in the project file (we don't store people's work); **Copy chords** copies the key and the chart as text, four bars a line: `0:12 | C / / / | G / Am / |`.
- **Play / Pause** and a position bar; **Chord sounds** on/off plays each chord softly on the piano with the song, to check by ear.
- **Not found:** silence, noise, under 10 seconds: the BPM & Key Finder's messages. Only drums: "No chords found (only drums?)".
- Keyboard: Space play/pause, ← → previous/next chord, E edit the chord playing, O choose a file.
- Patreon window as in the other tools, never while reading or playing.

## How it reads chords

**Since 2026-12-15** (Drephie: "Yes, lv-chordia with marked unsure"): lv-chordia's five small models (`shared/chord-model.js`) each hear the song 43 times a second; their average gives the best path through the song, with a cost for each change, and a change next to a beat is moved onto it. A chord is **unsure** when the five don't all hear the same root and triad over it. The key and the beats still come from the BPM & Key Finder's engine. On the trial songs: 96% right, against 87% for the first version. Taking the vocals out before listening doesn't help (14 real songs with written-down chords: 86.3% right on the song as it is, 86.1% without the vocals, 86.3% with both), so the song is never separated unasked.

**The bars** (`bars.js`): the beats are those of Beat This! (small; Drephie, 2026-12-16: "yes build beat this in"; `shared/beat-rules.js`), or the BPM & Key Finder's when it hears none or twice as many (`bestBeats`), put on one even pulse when the song has one (`steadyBeats`; half a beat later when the chords say so), else followed closely, with gaps filled. On 14 real songs with written-down beats, bars starting in the right place: 86% at first, 96% with the even pulse, 98% with Beat This! on 31 songs (the best case: it was trained with them); all 12 trial songs' tempos are right, and Drephie's 79 BPM song is no longer read as 158; read twice too fast (136 BPM or more and most chords two bars long), every other one is used. Songs mostly change chord on the first beat of a bar, so the bar lines go where the most changes land on it, four or three in a bar, and a missed beat makes one short bar instead of moving the rest of the song. A change just before a beat belongs to that beat. On the trial songs the bar lines were right in all six band songs and three of the six solo guitar clips (in the other three the beats themselves were misheard). With no steady beat, a slash is half a second and the page says so.

**The backup** (the first version, used when the models can't be loaded; the page says so): Essentia's notes for each beat (HPCP chroma, 12 note classes) and, separately, the bass notes (40–250 Hz), matched to chord shapes with the bass note counting first, then the best path through the song, with a small preference for the key's own chords. The engine change is an option of `shared/analysis.js` (`chords: true`), off for the BPM & Key Finder.

## Not in this version

Saving a song's chords on the site (our rule). Microphone and other-tab listening (Drephie asked for MP3, WAV and YouTube; easy to add later). Chord diagrams for guitar or piano. Slowing down (the Practice Player). Sheet music.

## Controls

| Control | Range | Default |
|---|---|---|
| Source | file, YouTube link (computers) | |
| Play / Pause, position | the whole song | paused at the start |
| Chord sounds | on / off | off |
| Key | 12 half steps down to 12 up | original |
| Vocals, Instrumental | on / off (once separated) | on |
| Show | Bars, Words | Bars |
| Beats in a bar | 3, 4 | worked out |
| Beats | ½, as found, ×2 | as found |
| Note names | C D E / Do Re Mi | by language |
| Theme, language | the hub's | the hub's |
