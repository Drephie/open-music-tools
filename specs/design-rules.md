# Design rules

The rules every tool follows, agreed in the design overhaul (started 2026-12-23; computers first, phones later). How the look came to be is in `redesign.md`; the glass theme's own rules are in the header of `shared/ui/glass.css`. **Work in progress:** a section is added here when it has been debated and built.

## Where things live

| What | File |
|---|---|
| Colours, fonts, type sizes, radius of each theme | `shared/ui/themes.css` |
| Page, header, panels, buttons, windows | `shared/ui/page.css`, `page.js`, `modal.js` |
| Dropdown lists | `shared/ui/select.css`, `select.js` |
| Lessons and the course path | `shared/ui/lesson.css`, `course-path.css`, `course-path.js` |
| Glass | `shared/ui/glass.css`, `lesson-glass.css`, `daily-glass.css` |

## Type, spacing, colour

- Sizes come from the `--text-…` variables, colours from the `--color-…` ones. No size or colour of a tool's own when a shared one fits.
- Spacing steps: 4, 8, 12, 16, 24, 32 px. Things to press are at least 44 px high.
- Text has a contrast of 4.5:1 or more, big text and signs 3:1, in all 8 themes.
- Colour never says something alone: right has a tick, wrong a cross, the choice in use a tick.
- The bright button (`btn-primary`) is the one most people want next. One per screen, never the one that erases.

## Keys

- **Space** plays and stops, whatever was clicked last. **Escape** closes the nearest thing: the list, then the window, then the lesson. While someone is singing it stops the round first.
- **Cmd or Ctrl+Z** brings back what was lost, wherever a tool holds people's work.
- A key shown on a button does what the button says. When the answers are numbers, the number is the key.
- About names every key. After a choice with the mouse the page's keys work again; after one with the keyboard the focus stays where it was.

## Windows

- They open on the choice in use. A click outside closes the nearest thing only. Nothing in them moves while they are used.
- Work that would be lost: **Save / Leave without saving / Stay**, then "Is the file there?". The page can't know that a file was really saved, so it never leaves by itself.
- Better a way back (Undo) than a question before. A question comes only before something that has no way back.

## Dropdown lists

- On computers as wide as the longest name and as tall as they need, always on the screen. One marked row at a time. Letters jump to a name.
- Keys and chords are written with real ♭ and ♯ signs.

## Sliders and − + buttons

- The number on screen is always the value in use. A step or a tap while someone types counts what they typed first; Escape forgets it.
- A handle belongs to the hand that holds it: playback doesn't move it, and the sound jumps when it rests or is let go (`songSlider` in `page.js`).
- At its limit a − or + fades but keeps the keyboard's place (`atLimit`, `aria-disabled`), and holding it stops there.
- Holding goes fast only where there are many steps (tempo). Beats and bars go slowly: 500 ms, then one every 250 ms.
- A volume shows its number with %. The empty part of a slider is `--range-empty`, the same in every tool.
- Scroll bars are the text colour at 60 %.

## Buttons

- On computers a main button is 64 px high when it is the only thing to do on the screen (`--btn-alone`), 52 px otherwise (`--btn-main`), its words `--text-lg`; a small one is `.small-btn`, 44 px.
- One bright button at a time. Two side by side: the main one on the right, in the HTML too. The one that erases never takes the place of Next.
- A button that can be pressed gets stronger under the mouse; one that can't be pressed yet has a faded fill, readable words and no reaction.
- An underlined link goes to another page or puts one value back; anything else is a button.

## Daily games

- A finished puzzle is a quiet end and a place to listen: no push to the next one, nothing plays by itself.
- No press is silent: an answer that doesn't count says why, and costs no try. What was tried stays written or marked.
- People's results are never lost: two open tabs merge what they saved.

## Lessons

See "The three courses work alike" in `ear-trainer-course.md`. Praise is earned, corrections say what to do, and a counter says how much is left.

## Words

- Say what happened and what to do next. A button that failed or worked says so itself, for 2 seconds.
- A locked thing says why it is locked.

## Movement

- Nothing under the pointer moves because something else appeared: its place is kept free.
- With "reduce motion" nothing grows, shakes or sparks.
