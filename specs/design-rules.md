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

## Text: flat or centered (Drephie, 2026-12-27)

- **A paragraph is flat on both sides** (`text-align: justify` with `hyphens: auto`, the class `flat` or one of the classes named in `shared/ui/page.css`): About, Help, lessons, hints under a setting, Privacy and Terms. **A short text that stands alone is centered** and balanced: intros, captions, the holiday note, the Patreon window.
- **On the left stay** headings over a paragraph, labels, lists of choices, song names, chords and words, and lines beside a picture, a switch or a button.
- **No wide holes.** `shared/ui/flat-text.js` tunes a paragraph whose lines stretch too much and centers it when nothing helps (mostly the credits, on phones). `text-wrap: pretty` never goes on flat text: it makes the holes.
- Names, links and button names stay whole; an address never gets a hyphen.
- `python3 tests/tools/text-test.py` measures every text in the three languages; `--theme=retro` for another theme.

## The bar at the top (Drephie, 2026-12-28)

- **The same place in every tool:** the house in the window's top left corner, then the tool's name; Settings in the top right corner, "?" just left of it, recording left of "?". Every one is 44 px, 8 px apart.
- **One distance from the edges for all:** `--bar-top` and `--bar-side` in `shared/ui/themes.css`, after the theme's frame and the phone's safe area. No tool sets its own. On computers the bar and the foot of the page go to the window's edges; the tool stays in its column (`--column` in `page.css`).
- A long name on two lines never moves the buttons.
- **Choordination and Chordigits:** the name stands alone and big in the left corner, for the videos people share. On the right: recording (a red dot), the house, Settings; "How it works" is the first button inside Settings (Drephie, 2026-12-28).
- Exceptions: a lesson being played (its × takes the bar's place), Choordination's welcome on phones (the house is inside the window, which covers the corner).

## Keys

- **Space** plays and stops, whatever was clicked last. Only a button reached with Tab is pressed by it (`spaceIsFor` in `shared/ui/page.js`). The Piano's pedal and the Jam Machine keep Space always, and a chosen note in Falls Flat leaves it to the chord. **Escape** closes the nearest thing: the list, then the window, then the lesson. While someone is singing it stops the round first.
- **Cmd or Ctrl+Z** brings back what was lost, wherever a tool holds people's work.
- A key shown on a button does what the button says. When the answers are numbers, the number is the key.
- About names every key. After a choice with the mouse the page's keys work again; after one with the keyboard the focus stays where it was.
- Enter held down never skips a page of a lesson.
- A long list is one stop for Tab, then arrows: the course path (left and right), past games (up and down). Home and End go to its ends.
- The keyboard never loses its place: when a screen or a question changes under the focus, it goes to the main button of what is new (`keepPlace` in `shared/ui/course-path.js`).
- The focus frame is whole and at least 3:1 against what is around it, also on a chosen button.
- A drawing that asks a question is said in words for screen readers (`staffText`): its place and shape, never the answer.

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
- **In English it is "half step",** in every tool; "semitone" is taught once per course and stays in search texts. Keys are written "C major", "Do mayor", "Do maggiore".
- **A text names a button by the button's real word.** Files the browser downloads are never called "tools".
- **A cent is explained** where a setting counts in cents, and the harder choice says it is hard.
- **In Spanish, pressing is «pulsar» and playing music is «tocar»;** piano keys and strings are «tocar». Words that work on both sides of the Atlantic: no «ordenador», «móvil» or «Intro» («Con el teclado», «teléfono», «Enter»).
- **In Italian a beat is «battito»,** in every tool; «movimento» only where a Music Theory lesson teaches the word. «Tracciamento» only in the no-tracking promise.
- **No sentence says the reader is a man or a woman,** nor a singer or Drephie; a natural sentence that avoids it, never an invented ending.
- **A count works with one too:** «Días seguidos: {n}», «Vite rimaste: {n} su 3».
- A course's step is «completada» / «completata», a skipped section «superada» / «superata». The information window is «Acerca de…».

## Movement

- **What someone presses never moves because of the press.** First make it fit in the same room, then let things grow downward, and keep empty room only for something that will come in this view, 20 px at most. A button whose word changes is as wide as its longer word, in every language.
- Back from a lesson left halfway: the course is where it was. From a finished one: at the next lesson.
- With "reduce motion" nothing grows, shakes or sparks.
- **A jump is cured with room or by staying in place,** never by animating it, and a page's height is never animated. The page scrolls by itself only to keep or return to your place, to take you to the next lesson, to follow a song or a drag, or to show what a press just made; none of it slides when reduce motion is on.
- **Through a lesson the Hear button, the answers and Next stay in one place** (computers); the picture has its room under the question. A lesson may keep more than 20 px of empty room for its picture.
- **What already moves by itself stays as Drephie approved it:** the Liquid sky, the Christmas lights, the Pitch Detection ball, the mark on the next lesson, the shine on a won card in Music Theory, the camera look's grain, and the signs that something is waiting or recording. The sky and the lights rest behind a window. Nothing new moves by itself in a practice screen, and anything new is still with reduce motion.

## Error messages

- **One look:** `.mic-msg` (an icon, a frame, `--text-md`). `showProblem(el, say)` and `hideProblem(el)` in `shared/ui/page.js` show it, say it again when the same thing goes wrong twice, and `retellProblem` follows a change of language.
- **Nothing moves when a message comes or goes** on computers: it lies in a place that is empty anyway (under the box where a song is chosen, over the tuner's empty line, at the bottom of the page when the piano's sound didn't load).
- **It says what happened, then what to do,** and names the button by its real word (`{button}`). It goes away as soon as the person tries again.
- **No red before a press.** A sound that failed to load by itself stays silent; the next press tries again (`soundLine` in `page.js`).
- **A blocked microphone has one text for every tool** (`micErrorKey` in `shared/ui/mic-notice.js`), in three versions: mouse, touch, and blocked by the computer itself. The camera's is `camDenied`.
- **What was typed wrong stays, selected,** with a red edge (`aria-invalid`) until something else is typed.
- **A window's problem is shown inside that window.**
- **Nothing found is one panel with one main button,** never empty panels.
- **A page that didn't load is dimmed** behind its card; after × a small line with Reload stays in the corner.

## What a press answers

- **Every press is seen, in every theme,** also with the mouse resting on the button and with reduced motion (then a still ring instead of shrinking).
- **Nothing moves under a resting mouse.** Hover changes colour or adds a ring; it doesn't grow or lift things whose size means something (a beat's dot) or that hold work (tiles, rows).
- **No cue that a theme can hide:** a ring in the text colour, never only brightness.
- **Only the main mouse button plays.** A double click never undoes itself.
- **A button that is only a picture says its name** when the mouse rests on it (`title`, the same words as for screen readers; `i18n.js` writes it).
- **A link in a sentence is underlined;** the line grows under the mouse.

## Settings windows

- **The same skeleton in every tool:** Theme | Language first, then what is changed most, the microphone or the camera picture last. Title and × stay in view.
- **Nothing is folded away and nothing has to be scrolled** on a normal computer page (1440×780). A long window gets two columns (`wide` and `settings-cols` in `page.css`); a camera tool only from 1100 px, so the picture stays in view.
- **Note names are one choice for all tools** (`hubNames`, `watchNames` in `page.js`), saved only when a person picks one. Until then: this tool's old choice, then the language.
- **It is called Settings everywhere,** with the same gear; never Menu.
- **A setting that isn't chosen yet says when it will be** (Harmony Trainer's Hearing), it never shows two empty buttons without a word.
- What a person would be confused to find changed (octave, chord style) starts fresh; what they would have to set again every time (key) is remembered.

## Tools that play a song

- **The page never snatches itself away.** Who scrolls ahead while the song plays stays there; a button goes back to the song, and Play or a seek follows it again.
- **The player keeps its height,** whatever happens in it: long chord names, a wait, new volumes. The names get smaller, the box doesn't.
- **A message over the chart is brief** (8 seconds, once per sentence); the progress stays in the player.
- **What is being changed is marked on the page** behind its window; nothing else is lit then.
- **Ask before leaving only when something would be lost,** and always then.
- **A colour that means something is explained where it is used** (left hand, right hand).
- **The main button is whole on a 1280×720 screen,** in every theme.
- Pause is two bars in every tool.

## A song file (agreed by the song-files cabinet, 24 December 2026)

- **A dropped file never costs anything.** `songDrop` (`shared/ui/page.js`) in every song tool: the browser never leaves to show the file; a drop is taken only when nothing is being made and no window is open; the dashed outline is on what the file would replace.
- **The song before stays until the new one has been read.** A file that can't be opened says so over the bottom of the page (`passingProblem`) and changes nothing.
- **Ask before losing work that took minutes** (a split with nothing downloaded, a file made and not downloaded), and only then. A quick thing to make again never asks.
- **A button names the number or thing you get:** "×2 240", "Back to 120", "Make the new version". A link for a value the other tool can't take isn't shown, and its room stays.
- **What appears later never pushes what was there:** a note that comes after taps hangs under the buttons.
- **A position bar lies exactly under the wave it moves in.**

## Themes (agreed by the two themes cabinets, 24 December 2026)

- **A fix goes into a variable of `themes.css`, not into a tool.** A theme exception in a tool only where the shape is the tool's own.
- **A control's edge is seen, 3:1, in every theme** (`--border-panel`). In the light themes lines that aren't a control use `--border-soft`; in Monochrome the line around a panel is grey, around a button white.
- **Bright fills are not text colours.** On light pages right, in tune and gold are written in `--color-good-ink`, `--color-tune-ink`, `--color-star-ink`. The right answer's name after a mistake is plain ink, never the colour of wrong.
- **Red never means right:** in Rouge "In tune" is gold.
- **Piano keys take the theme's own keys** (`--key-white`, `--key-black` and their texts). An answered key always has a dark ring, a tick or cross, and its letter on a plate.
- **Open looks open:** a button whose menu is open is filled, in every theme.
- **What sounds now is told by shape too,** not by colour alone (Monochrome's ring around the beat).
- **Light themes: a note to sing is hollow, a sung one solid.**

## The home page (agreed by the home-page cabinet, 24 December 2026)

- **The house goes back to where you were:** `goHome` (`shared/ui/page.js`) returns to the home page as it was left, on the card that was opened; without a home page before this one it is a plain link. A tool that asks before leaving calls `goHome`, never `location.href`.
- **What lifts under the mouse still covers where it was,** so nothing trembles and a click at the edge counts.
- **A focused card never touches the window's edge.**
- **Light follows what is under the mouse, also while the page scrolls.** At rest reflections are frosted, only the lit one is sharp.

## Help and About windows (agreed by their cabinet, 25 December 2026; two windows since Drephie, 26 December 2026)

- **The tool's name opens About:** a button inside the `h1` (`#title-btn`, `.title-btn` in `page.css`) with no icon after the name (Drephie, 2026-12-26). No About button beside it. `aboutAndHelp` in `page.js` opens both windows. Choordination, the model, has its own markup.
- **"?" opens Help,** just before Settings, always called "How it works" (`help` in `strings.js`): steps, controls, then the keyboard keys (`helpBody`, `helpKeys`). Nothing about the site, no Patreon.
- **No "?" where the page explains itself** or its lessons do: Ear Trainer, Harmony Trainer, Music Theory, Metronome, Instrument Tuner, Key & Speed Changer, Vocal Splitter. Their keyboard keys stay in About (`aboutKeys`), so nothing is lost.
- **One order in every About:** what the tool does in a few sentences, what happens to your sound or song, (the keyboard keys, without a "?"), the line about the site (`aboutSite`, one text for all), credits, Patreon last. The first words are about the tool.
- **A layout without the name still leads to About:** the Piano on a phone has a button for it at the end of Help.
- **A long text is cut in blocks with headings** (`.about-blocks`; steps are an `ol`, choices a `ul`), and what a stuck person needs shows without scrolling at 1280 × 720.
- **Words in bold are the real names of buttons.**
- **The Patreon window never covers a result:** a tool that works by itself (reads a song, makes a file) says so with `isWorking`, and that time doesn't count as use. Someone on the keyboard gets their button back when it closes.
- **The Privacy page names every tool that listens or sees.** A new tool with the microphone or camera changes `legal/strings.js` and `legal/details.js` in the same commit.

## Switches, choices and selecting text

- **On or off is one switch** (`.switch` in `shared/ui/switch.css`), its name on the left; the whole row is pressed. Its edge stays at 3:1 in every theme. Two things with names of their own (Do Re Mi and C D E, Acoustic and Synth) are two buttons, Do Re Mi first.
- Choordination's Settings window stays as it is (Drephie likes it as it looks).
- **What you read or would paste can be selected; what you press, drag or set cannot.** Results always can. Never `user-select: none` on the page.
- Select all and copy in the Chord Finder gives the chords, the same text as Copy.

## Letters

- **A chord symbol is never put in capitals by a theme:** in capitals E♭m would read E♭M. Wrap it in `.chord-sym`.
- **♭ and ♯ come from a font that has them:** `system-ui` stands before the last generic name in every font list.
- On computers nothing to read is under 12 px, and small words are 14 px (`--text-sm`). A bigger size goes in a `min-width: 900px` and `min-height: 600px` rule, never where it makes a page or a window scroll more.
- Names of settings and results are written as words, not in spaced capitals. No slanted letters: no theme's font has real ones.

## Camera tools and tuners

- **The camera is asked for after a press,** and the page says first what it watches and that the picture stays on the device. Every camera tool can be played without it.
- **The words over the stage say the next thing to do** and go once it is done.
- **A tuner's words keep still:** they change only when the pitch has really moved for a moment (`createSteadyWords` in `shared/ui/hearing.js`), and never tell someone to tighten a string from an old reading.

## Space and size (computers)

- A computer page is 992 px wide when it has panels, 720 px when there is one thing to answer. Panels side by side are 24 px apart, groups inside a panel 16 px.
- One low window: at most 740 px high (Jam Machine 820). One zoomed laptop: 680 to 999 px wide and at most 560 px high, with a mouse. In both, the main button is seen without scrolling.
- On a tall screen the page hangs from the top, a little lower; it is never centred, so nothing moves when a page grows.
- A rule for computers stands behind `min-width: 1000px` or `(hover: hover) and (pointer: fine)`: phones never get it by accident.
- **Text sizes are written `calc(N * var(--u))`** (`--u` is in `themes.css`): on computers the text grows for people who chose bigger letters in their browser, and is N px for everyone else. Names inside a drawn key, icons and canvases stay in px. Choordination, Chord Finder, Pitch Training and Chordigits keep their size (`--u: 1px` on `:root`).
- A drawn staff follows printed music: a note head is one space high, the time signature's numbers two. The black keys sit where a real piano has them (`BLACK_KEY_LEAN` in `shared/theory.js`).

## Phones (agreed by six phone cabinets, 26 and 27 December 2026)

- **A sideways phone is `(pointer: coarse) and (orientation: landscape) and (max-height: 500px)`**, the same words everywhere, plus `(min-width: 560px)` for two columns. The main button and what you read stand side by side, on one screen, without scrolling. Look at every sideways change at 568x270, 750x340, 844x340 and 932x390, with safe areas 59/59/21, and once in Safari with several tabs open (its bars leave about 290 px).
- Upright, look at 390x664, 360x640 and 320x500, in all themes and in Spanish and Italian.
- Nothing sticks on top of what you read. The order on the screen is the order in the page.
- **A scroll or a slip never changes anything:** a slider goes back when the finger turns out to scroll (`page.js`), minus and plus act when the finger lifts (holding repeats), Tap tempo forgets a tap that became a scroll. Stop always takes one tap. Sliders get no taller touch strip: a light brush would move them.
- A tap beside an open list only closes it (`select.js`). A new kind of Stop button goes in its `STOPS` list.
- A window with lists scrolls only when it is too tall (`.scrolls`, `modal.js`); Android's Back closes the list, then the window, and never traps anyone.
- Touch areas are 44 px and never lie over each other. No word is smaller than 12 px, except the names on the piano's keys (11 and 9) and on the drawn keyboard digits.
- Thin theme frames on phones: 4 px, so the screen goes to the tool.
- An error message scrolls into view; a message that comes and goes moves no button.
- While a tool plays, listens or uses the camera the screen stays on (`shared/wake-lock.js`); it is let go on Stop.
- Work that would be lost asks before you leave: Leave or Stay.

## One sign, one meaning

- The flame is days in a row, the tick a right answer. One drawing each for play, stop, pause, the microphone, the piano and the close X, the same in every tool.
- A glow means "this is next" or "this is on", never decoration. What is still to win is drawn quieter, not dashed.
- No emoji where words say it: hands are described in words.
- Nobody writes in Drephie's name.

## Waiting

- A wait can always be left or stopped, and says how far it really is; no bar that creeps by itself.
- `waitTitle` in `shared/ui/page.js` puts the progress in the browser tab, only while the tab is hidden. The computer stays awake while a song is read.
- A page at rest draws at half rate or not at all, and nothing is drawn behind an open window.

