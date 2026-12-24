# Falls Flat: spec

**Status:** approved by Drephie, 2026-12-18.
Items marked *(Claude's pick)* weren't answered: say if you want them changed.

## What it is for

A daily ear puzzle: you hear a chord in which a note is out of tune, and find which note it is and which way it is off. For singers and anyone else, a few minutes a day, like Intervle.

## What it does

- **Three puzzles every day**, the same for everyone: one Easy, one Medium, one Hard (Drephie). **3 tries** each, as in Intervle *(Claude's pick)*.
- **Play the chord**, hear that something is off, then **play its notes one by one** and work out which one it is (Drephie). Listen as often as you like *(Claude's pick)*. Each note played alone sounds exactly as in the chord, so the wrong one is wrong there too.
- The chord and its notes are named ("C major 9th": C E G B D).
- **Answer:** the notes sit on a line, the in-tune line. Drag a note above it if it sounds too high (sharp), under it if it sounds too low (flat), then **Check**. Tapping the place above or under a note does the same, and so do the up and down keys; moving a note back to the line takes it back. The rows are named "Too high" and "Too low" (2026-12-20: Drephie found the first version's up and down arrows unnatural. An arrow could mean "it is too high" or "move it up"; a place can only mean where the note is). Check is there so a slip of the finger doesn't cost a try *(Claude's pick)*. A wrong answer is crossed out. On two-note days, a wrong try says when one of the two is right *(at build time)*.
- **How it gets harder.** A cent is 1/100 of a half step, the step from one piano key to the next.

| | Chord | How far off |
|---|---|---|
| Easy | 3 notes: major, minor | about 40 cents |
| Medium | 4 notes: 7, maj7, m7, 6 | about 25 cents |
| Hard | 5 notes: maj9, m9, 9 | about 15 cents |

- **Two wrong notes in Hard on some days** (Drephie), about two a week. The game says "Two notes are off today", and you mark both before Check.
- **Grand piano only**, as in Intervle (Drephie).
- **After the answer** (right, or out of tries): the chord plays and the wrong note **slides into tune** while you listen. "G (5th) was 15 cents too high." **Off** and **In tune** buttons let you go back and forth *(Claude's pick)*.
- **As in Intervle:** a new day at the player's own midnight, #1 five days before the game goes up, past games (no streak for them), a streak for each level, **Copy result** ("Falls Flat #12 · Easy 1/3 · Medium 2/3 · Hard X"). Nothing is sent anywhere. In a wide window the past games sit beside the game (2026-12-20).
- **A graph of your own games** (Drephie, 2026-12-20) sits over the list in Past games: a level at a time, a column for each day, taller for fewer tries, a cross under the line when it wasn't solved, nothing on a day not played, and how many of each. It is drawn from the results already in this browser; nothing is sent and nobody is compared.

## What "in tune" means

- The piano's recordings are themselves up to 11 cents off, as real pianos are. Falls Flat corrects each one, so only the puzzle's note is wrong *(at build time)*.
- In tune is a piano's ideal tuning (equal temperament: every half step the same size), the tuning of all the hub's sounds.
- Choirs often sing some notes a little away from that, because the chord then rings purer: a major 3rd about 14 cents lower, a minor 3rd about 16 higher. A "wrong" note that lands there would sound **better**, not worse. So no puzzle uses it: a wrong note is always at least 10 cents from every such pure spot as well. Where 15 cents would land on one, the note moves further, or goes the other way.
- Always more notes in tune than out, so "this one is too high" can't also be read as "the others are too low".

## Not in this version

An endless mode, lives, or levels; other kinds of chord (dim, aug, sus, inversions); voices as the sound; tuning the note yourself by ear; a hint; singing the answer; a leaderboard.

## Controls

Level tabs (Easy, Medium, Hard); Play / Stop; the notes: tap to hear, drag up or down (or tap the place above or under one); Check; Off / In tune after the answer; Copy result; Past games. Settings: theme, language, note names.

## Layout

**Phone, upright,** one screen at 375 × 667: header (house, Falls Flat, About, Settings) · "#12", the date, the streak, Past games · the three tabs · the chord's name and **Play** · the board: a tile for each note, low to high, on the in-tune line, with a row above (Too high) and one under it (Too low) · the three tries and the result line · **Check** (after the answer: Off / In tune). Solved, the wrong note's tile sits in its row, and moves onto the line as you hear it slide *(at build time)*.
**Computer:** a bigger board with the past games beside it *(2026-12-20)*. Keys: Space = Play, 1 to 5 = hear a note, left and right = choose a note, up and down = move it above or under the line, Enter = Check.

## Wording (English)

Falls Flat (the same name in Spanish and Italian); Which note is off?; Too high, Too low; Check; Right!; Not quite; Off, In tune; the rest as in Intervle.

## Remembered

In this browser only: the result of each day played, streaks and best streaks, the last level. Clearing the browser's data starts it over.

## Built on

- `shared/sound.js`: gets a way to slide one sounding piano note into tune. The other tools' sounds stay as they are.
- `shared/theory.js` (chord shapes, note names), `shared/ui/`. Day numbers and streaks are Intervle's (`intervle/game.js`), moved to `shared/` so both games use the same code.
- The day's puzzles are worked out from the day number, so no list of puzzles runs out. Tests: `tests/falls-flat.html` and `jsc`.

## Privacy and credits

Nothing is recorded or uploaded; no microphone. Salamander Grand Piano by Alexander Holm (CC BY 3.0), credited in About.

## How we check it

**Claude:** years of puzzles against the rules above; the pitch of every note played, measured; whether the piano's own recordings are in tune enough for Hard; 7 themes, 3 languages, phone 375 × 667 and desktop, keyboard, streaks, past games.
**Drephie, by ear:** is Easy easy and Hard fair; is the wrong note clear in the chord and alone; does the slide into tune sound satisfying; the Spanish and Italian.

## Liquid Glass (Drephie, 2026-12-22: "tool by tool", starting with Intervle and Falls Flat)

Only in the Liquid Glass theme; the layout, the words and the other themes stay as they were. "In tune" is a line of light. Each note has a groove cut across the line and is a tile of frosted glass that slides in it: on the line, the light enters the tile's sides; off the line, the tile itself is lit. A right answer is green glass, and it slides back into the light as you hear it. Check is unlit glass until a note has been moved. The levels, Play, the tries and the past games are the same as in Intervle (`shared/ui/glass.css`, `glass.js`, `shared/ui/daily-glass.css`); the board is at the end of `falls-flat/falls-flat.css`.

## After the design overhaul (2026-12-24, agreed by its cabinet)

- **Two notes off, one right:** the tiles go back to the line and the pair stays written ("You tried: D too high · F too high").
- After a miss the tries left are written. Up and down with no note chosen go to the first note.
- Copy result, the streak and two tabs: as in `intervle.md`.
