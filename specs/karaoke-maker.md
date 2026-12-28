# Karaoke Maker: spec

**Status:** built without a round of questions (Drephie, 2026-12-28: "new tool, karaoke maker, using engines from chord finder (word finder and vocal splitter) with youtube option like chord finder"). Items marked *(Claude's pick)* were not asked: say what you want changed.

## What it is for

Turn a song you have into karaoke: the singer goes quiet, and the words light up as they are sung. For singing at home, at a party, or in a lesson.

## What it does

- **Give it a song** (nothing leaves the device), as in the Chord Finder:
  - **Choose a file**, or drop it on the page. Up to 10 minutes *(Claude's pick, as in the other song tools)*.
  - **Paste a YouTube link** (computers with Chrome or Edge): the video plays in YouTube's own player, the tool listens to this tab, and only the song is recorded, without ads. "Listen in silence" is there too. On phones: record your screen, then choose the recording.
  - **Open a saved song** *(Claude's pick)*: a Karaoke Maker file, or a Chord Finder project that has its words.
- **Getting it ready:** one waiting screen, two steps: the voice is taken out, then the words are found. It can always be cancelled.
  - **Have the words? Paste them while you wait** *(Claude's pick)*. The words it hears by itself are a quarter to a half wrong, so this is the best way to right words: the pasted ones stay exactly as written, and each goes where it is sung.
  - **Start without the words**, once the voice is out.
- **Sing:** the words large, the line being sung lit syllable by syllable, the next lines under it.
  - After a silence, **three dots** go out one by one before the singing starts *(Claude's pick)*.
  - **Key** − and + (Drephie, 2026-12-28): half steps from the song's own key, 12 at most each way; the speed stays, and a saved song remembers it. Keys − and + on a keyboard.
  - **Voice** slider: 0% at first (no lead voice). Turn it up a little for a guide *(Claude's pick)*.
  - Tap a line to go there. If you scroll ahead while it plays, it stays where you are; **Follow the song** goes back.
  - **Full screen**, where the browser can *(Claude's pick)*.
- **Fix the words:** every line is a text you can change. The words you leave alone keep their time; new ones share the time of those they replace. Enter cuts a line in two, Backspace at its start joins it to the one before, an empty line goes away. The play button beside a line plays it **with the voice**, to check it *(Claude's pick)*. **Undo** takes back a change. **Paste all the words** replaces them all.
- **Look for the right words** (Drephie, 2026-12-28): a link that opens AZLyrics' own search in a new tab with the song's name typed in, as in the Chord Finder (`shared/ui/find-words.js`). It stands under the message about wrong words, in Fix the words, in the paste window and where there are no words.
- **Save the song** *(Claude's pick)*: one `.omt` file with the song, its voice and its words, to sing again later or on another device with nothing to wait for. Nothing is kept on the site; leaving with fixes that aren't saved asks first.

## Not in this version (for Drephie to choose)

- Saving a karaoke video, or only the backing track (the Vocal Splitter does the second).
- Slower or faster.
- A score while you sing, or recording yourself.
- Two singers in two colours.
- Moving a line earlier or later by hand, or tapping the words in time.
- Lead and backing voices apart: the engine takes out every voice, so choirs go quiet too.
- Best quality splitting as in the Vocal Splitter (bigger download, slower).

## Controls

| Control | Range | Default |
|---|---|---|
| Source | file, YouTube link (computers), saved file | |
| Listen in silence (YouTube) | on / off | off |
| Play / Pause, position | the whole song | at the start |
| Voice | 0 to 100% | 0% |
| Full screen | on / off | off |
| More accurate words (computers) | on / off | off |
| Theme, language | the hub's | the hub's |

## Layout

**Phone:** the words fill the screen; the player (position, Voice, Play) stands at the bottom. Fix the words, Save and Another song above. **Computer:** the same, wider, bigger letters. **Full screen:** only the words and the player. Keyboard: Space plays or pauses, ← → previous and next line, F full screen, O chooses a file, Cmd/Ctrl+Z undoes a fix.

## Remembered

In this browser only: Listen in silence, More accurate words, theme and language. Never the song, its words or the volume.

## Built on

`shared/stems.js` and `shared/voice-file.js` (the voice), `shared/lyrics.js` (hearing and placing the words), `shared/video-song.js` and `shared/youtube.js` (the video), `shared/song-player.js`, `shared/song-words.js` and `shared/syllables.js` (moved out of `chord-finder/`, unchanged), `shared/project-file.js`. Its own rules: `karaoke-maker/rules.js`.

## Privacy and credits

Everything stays on the device; the words are never stored. Credits in About: SC-Former, Whisper, ONNX Runtime (all MIT), LAME, YouTube's player.

## How we check it

**Claude:** `tests/karaoke-maker.html` and `run-karaoke-maker-test.js` (fixing a line, the light on the syllables, the dots, the saved file), `karaoke-test.py` (a made-up song from the file to a saved karaoke), `video-test.py` with a made-up video, every theme and language at phone and computer size.
**Drephie:** a real song from a file and one from YouTube. Is any voice left? Do the words light up when they are sung? Is a phone fast enough?
