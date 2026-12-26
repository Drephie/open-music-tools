# "Why?" and the card: plan

**Status:** being built, 2026-12-26. Drephie asked for the courses to go on without waiting for a yes on each plan, so Claude chose; anything here can still be changed. Built: step 1 (the card). It is the first step of three roadmaps (Music Theory, Ear Trainer, Harmony Trainer), written once for all three. Items marked *(Claude's pick)* can be changed.

## What it is for

When you get something wrong, you learn why, and you can look at or hear the lesson's card again without leaving the lesson. Today a wrong answer only says which one was right, and the Learn card can't be opened again until the lesson is over.

## What it does

**1. A reason after a wrong answer (Music Theory).** One short line under "Not quite", made from the question itself:

| Question | Today | With "Why?" |
|---|---|---|
| Which note is this? | It was: G | It was: G. The second line from the bottom is G. |
| Whole step or half step? | It was: half step | It was: half step. No key between E and F. |
| How many beats? | It was: 3 | It was: 3. The dot adds half: 2 + 1. |
| Which key? | It was: D major | It was: D major. Two sharps: F♯ and C♯. |

It is worked out from the notes by rule, never written by an AI. A kind of question with nothing useful to add keeps today's line.

**2. The card, one tap away (Music Theory, Ear Trainer, Harmony Trainer).** A small button with a book in the lesson's top row opens the unit's Learn card in a window, with its text and its Hear buttons. Closing it brings you back to the same question.
- In a Mix, Music Theory opens the card of the unit the question comes from; the Ear Trainer and the Harmony Trainer open the lesson's own card, because their questions belong to several units at once *(Claude's pick)*.
- **In questions, before you answer, it is there too, and costs nothing** *(Claude's pick: looking something up is learning)*. Not in a Checkpoint, which is a test.
- In the Harmony Trainer it can't be opened while a round is running; it is there before and after.

**3. Hear both after a wrong "Which interval?" (Harmony Trainer).** Your answer, then the right one, like Compare in the Ear Trainer.

## Not in this version

Longer explanations or extra pages; reasons for right answers; hints before you answer; new lessons; Pitch Training, which has no lessons yet; stars or saved progress (nothing changes there).

## Layout

**Phone and computer alike:** the book button sits at the right end of the top row, after the counter, 44 px. The reason has its own fixed room above Next, two lines at most, so nothing moves when it appears.

```
 (×)  ━━━━━━────────  6 / 15  (book)
        Which note is this?
             [ staff ]
          [ F ]   [ G ]
          [ A ]   [ B ]
        ✕ Not quite
   It was: G. The second line
      from the bottom is G.
 [             Next             ]
```

**Keyboard:** ? opens the card, Escape closes it *(Claude's pick)*.

## Wording

"Show the card" (Spanish and Italian when it is built). The reasons: one sentence, 12 words at most, no new terms.

## Remembered

Nothing new.

## Built on

The Learn cards that exist already; `shared/ui/modal.js` for the window, `shared/ui/lesson.css` for the button and the reason, so the three courses look the same. No new sounds, files or outside addresses.

## In which order

1. The card's button in Music Theory, then the Ear Trainer and the Harmony Trainer.
2. The reasons in Music Theory, one section at a time, each with its test.
3. Hear both in the Harmony Trainer.

## How we check it

**Claude:** every reason in Levels 1 and 2 against the notes by test (the line, the steps, the beats, the sharps), in three languages; it fits two lines in every theme at 375 × 667 and on a computer; opening the card stops the sound, and closing it keeps the question; keyboard only.
**Drephie:** do the reasons sound like something you would say to a student? On the phone: is the book button easy to find, and not hit by mistake?
