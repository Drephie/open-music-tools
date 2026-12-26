# The order of sharps and flats, and the circle of fifths: plan

**Status:** 2026-12-26, built, waiting for Drephie to try it. Drephie asked for the courses to go on without waiting for a yes on each plan; anything here can still be changed. Two new units at the end of "Key signatures" (Music Theory, Level 2).

**Hidden until Drephie has tried them:** they only show at `music-theory/?new`. There every lesson is open and nothing is saved, so trying them changes nobody's stars, streak or band. To let everyone in: take `draft: true` off the two units. Whoever had already finished "Flats at the start" then keeps their stars for them (`SPLIT_FROM` in `course.js`), so nobody loses a finished section or a musician.

## What it is for

Today you learn to recognise a key signature. After this you can say one yourself, without the page: how many sharps A major has, which ones, and which key comes next.

## The two units (Meet, Practise and Mix each, like the others)

**1. The order of sharps and flats.** Sharps are always added in the same order, each a 5th above the last: F♯ C♯ G♯ D♯ A♯ E♯. Flats go the other way: B♭ E♭ A♭ D♭ G♭ C♭.
- A signature on the staff: which sharp (flat) comes next?
- How many sharps (flats) does A major have?
- Which is the last sharp (flat) of A major?

**2. The circle of fifths.** Go up a 5th from C and the key gets one sharp more: C, G, D, A… Go down a 5th and it gets one flat more: C, F, B♭, E♭… The card draws the circle.
- Which key has one sharp (flat) more than D major?
- Up (down) a perfect 5th from D: which key?
- A gap in the circle: which key is missing?

Meet asks up to three sharps or flats; Practise up to six sharps or flats, as the tool already does (never seven).

## Not in this version

Minor keys and relative keys (Level 3), writing a signature by placing its signs, songs or rhymes to remember the order (Drephie may have a good one).

## Wording

"5th" as in the intervals lessons; every reason after a wrong answer has its rule too. Three languages.

## How we check it

**Claude:** every question against `theory.js`, all reasons, three languages, every theme, 375 × 667 and computer.
**Drephie:** do the two cards say it the way you would teach it? Is the circle clear on your phone?

**Checked by Claude (2026-12-26):** all six kinds of question against the scales themselves (240 of them), every reason in three languages; 672 wrong answers at 375 × 667 in all eight themes and three languages and 336 at 1280 × 720 in four themes: nothing moves, Next always on the screen; both cards fit with Got it on the screen; nothing saved with `?new`. Not checked: a real phone, the sound of the four demo buttons.
