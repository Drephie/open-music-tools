# Intervle: spec

**Status:** approved by Drephie, 2026-11-12. Name: Intervle (Drephie). Beta since 2026-11-13: all seven themes, card on the home page marked Beta (Drephie, after her tests).
Items marked *(Claude's pick)* weren't answered: say if you want them changed.

## What it is for

A daily ear puzzle, like a word-of-the-day game but for music: three short puzzles a day, the same for everyone, for a few minutes of ear practice and a streak to keep.

## What it does

- **Three puzzles every day**, one per mode, each with **3 tries**. No clues yet: a wrong try just fades that answer, so you can't pick it again.
  - **Easy:** two notes, the second always **above** the first. Name the distance between them (the **interval**): "Major 3rd", with "4 half steps" small under it (a half step is one piano key to the very next).
  - **Medium:** you're told the first note ("This is Do") and hear it, then a second note **above or below**, within an octave. Name the second note.
  - **Hard:** you're told the first note ("This note is A") and hear it, then a whole chord on another note, within an octave above or below (e.g. F♯m7). Name the whole chord: tap its note (12 tiles), then its type (**sus2, sus4, 7, maj7, m7, 6, 9**; add9 left out: too close to 9), in either order; the answer forms itself and is checked (Drephie, 2026-11-12, after her first look). The chord plays all at once, so its number of notes gives nothing away; **Hint** (Drephie: good players won't need it) plays the first note, the chord one note at a time, then together (Drephie, 2026-11-13).
- **Play** button plays the puzzle and turns into **Stop** while it plays (Drephie); Stop and changing mode fade the sound out in 0.15 s; replay as often as you like *(Claude's pick)*. Grand piano. Intervals: one note then the other.
- **The day's puzzle** follows the player's own clock: a new one at their midnight. Each day has a number: **#1 is five days before the game goes up**, so five past games are there from the start.
- **A year of puzzles:** a fixed list of 365 puzzles per mode, written once and kept in the tool, so day 40 is the same for everyone. Mixed so it doesn't repeat the same answer two days in a row, and every answer comes up about as often. After day 365 the list starts again from #1, shifted to new notes *(Claude's pick)*.
- **Past games:** a list of every day since #1, with your result for each. Play any of them; past days don't count for the streak. **A graph of your own games** (Drephie, 2026-12-20) sits over the list in Past games: a level at a time, a column for each day, taller for fewer tries, a cross under the line when it wasn't solved, nothing on a day not played, and how many of each. It is drawn from the results already in this browser; nothing is sent and nobody is compared. In a wide window (1000 px and more) the past games sit beside the game, always in view, and show the level being played (2026-12-20).
- **Streak:** one per mode, the days in a row you solved today's puzzle. Your best streak is kept.
- **Answers:** big buttons. Tried wrong answers fade. On a computer you can also type: "m3", "maj 3", "5" (half steps), "E", "Mi", "F#m7", "Fa#m7"; Enter answers.
- **Result:** after a mode, "Right in 2 tries" or "The answer was: Perfect 4th", with **Hear it again**. Once any of the day's levels is over, a **Copy result** button copies one line with the levels that are over, e.g. "Intervle #12 · Easy 1/3 · Medium 2/3 · Hard X" *(Claude's pick)*. Nothing is sent anywhere.
- Note names follow the hub setting (Do Re Mi or C D E), spelled with flats or sharps as is easiest to read.

## Not in this version

Clues after a wrong try; other sounds; chord inversions; intervals wider than an octave; a leaderboard or anything online; sharing as a picture; reminders.

## Controls

Mode tabs (Easy, Medium, Hard); Play; the answer tiles (Easy 12, Medium 12, Hard 12 notes + 7 types); Hear it again; Copy result; Past games. Settings: theme (the hub's seven), language, note names.

## Layout

**Phone, upright,** one screen at 375 × 667.
Header (house, Intervle, About, Settings) · a top row: the big day number "#12" and the date, the mode's streak flame, a copy button once any of the day's three is over, Past games (calendar) · the three mode tabs with ✓ or ✗ once done · the question · a **Play** button (▶ Play, ■ Stop while playing) with one dot per sound, lit as it plays · answer tiles, 3 or 4 per row, the one tapped turns over · a bar of three tries and the result line. *(Redesigned 2026-11-12 after Drephie's first look: "daily game" style.)*
**Computer:** bigger tiles, four to a row in Easy, with the past games beside the game *(2026-12-20)*. Keys: Space = Play, 1 to 9, 0, -, = for the buttons, or type the answer.

## Wording (English)

Intervle (same name in Spanish and Italian); Easy, Medium, Hard; Play; tries left; Right!; Not quite; The answer was…; Streak, Best; Past games; Copy result; Copied!. Interval names as in the Ear Trainer.

## Remembered

In this browser only: your result for each day played, the streaks and best streaks, the last mode. Clearing the browser's data starts it over.

## Built on

- `shared/sound.js` (piano), `shared/theory.js` (interval and chord shapes, note names), `shared/ui/` (page, windows, translations); no change expected.
- The year of puzzles is a list file in the tool, checked by a new `tests/intervle.html` (and `jsc`): every puzzle's notes are what it claims, Medium stays within an octave, Hard roots are lowest, no answer twice in a row, the day number from any date.

## Privacy and credits

Nothing is recorded or uploaded; no microphone. Salamander Grand Piano by Alexander Holm (CC BY 3.0), credited in About.

## How we check it

**Claude:** 7 themes, 3 languages, phone 375 × 667 and desktop; keyboard and typing; the day number around midnight and month ends; past games; streaks after a reload; the test page.
**Drephie, by ear on the phone:** gap between the two notes; whether chords one by one then together sound clear; whether sus2/sus4 and 6/9 are fair in Hard; the wording in all three languages.

## Liquid Glass (Drephie, 2026-12-22: "tool by tool", starting with Intervle and Falls Flat)

Only in the Liquid Glass theme; the layout, the words and the other themes stay as they were. The page has the home page's night light, grain and font. Each answer is a pane of frosted glass whose edges light up near the mouse or the finger; the right answer is green glass whose light falls on the panes beside it. The levels are a groove with a lens of glass that slides to the chosen one; Play is lit ice, and its light goes out while it plays. The past games are one sheet of glass. The shared parts are `shared/ui/glass.css` and `glass.js` (every page in glass) and `shared/ui/daily-glass.css` (the daily games).

## After the design overhaul (2026-12-24, agreed by its cabinet)

- **A finished level is a place to listen:** its answers play when pressed, in the puzzle's own timing (`heard` in `game.js`). Hard: one press changes one half of the chord. No Next button, nothing plays by itself.
- **No silent answers:** text the game doesn't know, or an answer already tried, says so where the tries are written, and costs no try. Hard writes every chord tried.
- **Two tabs never lose a result:** saving merges with what is saved (`mergeResults` in `shared/daily.js`, for both daily games).
- **A broken streak** shows a grey flame, 0 and "best 40".
