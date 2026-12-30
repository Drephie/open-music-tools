# Home page (hub): spec

**Status:** approved by Drephie, 2026-10-24 (after one change: every tool a square card of the same size, the planned ones greyed out with descriptions, and the page may scroll). Built the same day; Drephie's phone test on 2026-10-24: all good.
*(At build time)* marks details settled while building.
Items marked *(Claude's pick)* weren't asked: say if you want them changed.

## What it is for

The front door of the hub: one page at the site's main address that shows every tool, so anyone can find a tool and open it in one tap. It also shows what is coming next.

## What it does

- **Your logo at the top**, cleaned up from your sketch (version A: a circle with two black piano keys hanging from a curved top and three lines between the white keys), in one color that follows the theme: light blue in Liquid Glass, cyan in Y2K, pink in Soft Pink, white in Monochrome, green in Retro CRT. The browser-tab icon is the same logo in your sketch's blue on black *(Claude's pick)*.
- Under it, the name **Open Music Tools** (still the placeholder, kept in one place so it is easy to change), one line "Free music tools to learn, practise and make your own music." and, smaller, "Everything runs on your device: nothing is uploaded, no ads, no trackers."
- **The tool selector:** every tool is a **square card of the same size**: a small drawing in the theme's colors, the name, and a short plain description. The name always fits inside its card (long names go on two lines, or get a little smaller; all names share one size).
  - First the **4 finished tools**, which open when you tap them. Order *(Claude's pick)*: Piano, Ear Trainer, Metronome, Choordination.
  - Then, under the heading **"Coming soon"**, the **7 planned tools as greyed-out cards** with their descriptions (we adjust them as each tool takes shape): Tuner, Pitch Detector, Pitch Training, BPM Finder, Chord Finder, Practice Player, Jam Machine (the order of the plan). They don't open anything or react to taps *(Claude's pick)*. When a tool is finished, its card lights up and moves up with the others.
  - The home page **may scroll** on a phone (Drephie, at approval: many tools are coming).
- **One theme and one language for the whole hub.** Choosing them on the home page, or in any tool, changes them everywhere, Choordination included (today it always starts in Liquid Glass and English). What you already chose in the Metronome, Piano or Ear Trainer is kept: the first tool you open after the change passes its choice on to the others. Going back to a page you had open shows the new choice there too.
- **A home button in every tool**: a round house button at the left of the title bar of the Metronome, Piano and Ear Trainer, and a "Home" button in Choordination's menu. On a sideways phone the Piano's house sits with its (i) and ⚙ buttons *(at build time: it fits; it takes room only from the sound list, and every sound name still fits)*. In Choordination the button reads "Home: all the tools", under the theme in its Menu.
- **No Patreon pop-up on the home page** *(Claude's pick)*: people only pass through it, so the window that opens after 30 s untouched stays in the tools. The footer link and the About window have the Patreon button.

## Not in this version

A search box or tool categories (not needed for 11 tools); news or a changelog; a "last used tool" shortcut; install and offline (Phase 6); the final name, domain and repository link (open decisions in the roadmap).

## Layout

**Phone, upright.** The page scrolls (the one page in the hub that may). About (i) and Settings (⚙) sit in the top right corner, beside the logo. Cards two per row.

```
                        (i) (⚙)
            ( logo )
        OPEN MUSIC TOOLS
  Free music tools to learn, practise
     and make your own music.
  Everything runs on your device: …
┌──────────────┐ ┌──────────────┐
│ [keys]       │ │ [ear]        │
│ PIANO        │ │ EAR TRAINER  │
│ Play, and see│ │ Lessons and a│
│ the name of  │ │ game to train│
│ the chord    │ │ your ear     │
└──────────────┘ └──────────────┘
┌──────────────┐ ┌──────────────┐
│ METRONOME    │ │ CHOORDINATION│
└──────────────┘ └──────────────┘
COMING SOON
┌──────────────┐ ┌──────────────┐
│░TUNER░░░░░░░░│ │░PITCH░░░░░░░░│
│░(greyed)░░░░░│ │░DETECTOR░░░░░│
└──────────────┘ └──────────────┘
   … Pitch Training, BPM Finder, Chord Finder,
     Practice Player, Jam Machine …
Support on Patreon      Designed by @drephie
```

**Computer:** the same, centred, four cards per row (fewer on a narrow window). Keyboard: Tab goes through the finished cards, Enter opens one.

**Settings (⚙):** Theme and Language, with a small note "Used by every tool". **About (i):** the hub text (free and open source, by Drephie, the tools help you make your own music, no AI-made music, the privacy line) and the Patreon button.

## Wording (English)

Descriptions *(Claude's picks; you check the words)*: Piano "Play, and see the name of the chord"; Ear Trainer "Lessons and a game to train your ear"; Metronome "A steady click to practise with, and tap tempo"; Choordination "Play chords with your hands, using your camera. Nothing leaves your device." Coming soon: Tuner "Tune your voice or instrument: see if a note is too high or too low"; Pitch Detector "See the note you sing, live, and how your pitch moves"; Pitch Training "Singing exercises that show how in tune you are"; BPM Finder "Find the speed (BPM) of a song you own"; Chord Finder "Find the key and the chords of a song you own"; Practice Player "Slow a song down without changing its pitch, and loop a part"; Jam Machine "Chord progressions in many styles to play and sing over". Coming soon; Home (the house button). Spanish and Italian *(at build time; Drephie's phone test: all good)*: the tool names already used (Metrónomo/Metronomo, Oído musical/Orecchio musicale); planned tools: Afinador/Accordatore, Detector de tono/Rilevatore di intonazione, Ejercicios de afinación/Esercizi di intonazione, Buscador de BPM/Trova BPM, Buscador de acordes/Trova accordi, Reproductor de práctica/Lettore per esercitarsi, Jam Machine. On the first visit the language follows the browser, in Choordination too (it used to start in English).

## Remembered

Only the theme and the language, now shared by every tool, in this browser. Nothing else is saved, and nothing is stored about which tools you open.

## Built on

- `shared/ui/` page parts, themes, translations, dropdowns and windows. `page.js` gains the shared theme and language (with the move of what each tool saved), and its header describes it; the hub strings gain "Home". Each tool reads and saves the shared choice.
- The hub service worker (`/sw.js`): the home page's files are added and the version bumped.

## Privacy and credits

Nothing is recorded or uploaded; the page makes no sound and uses no camera. The logo is yours; the small drawings are drawn for the hub (no third-party icons or fonts beyond the themes' Google Fonts).

## How we check it

**Claude:** 5 themes, 3 languages, phones 375 × 667 and 390 × 664, and a computer; every name inside its card; keyboard only; every card opens its tool and every tool's house button comes back; theme and language chosen on the home page show in every tool and back again (also with the browser's back button); what each tool had saved is kept; Choordination still loads and its menu works; `tests/theory.html` and `tests/transport.html` pass.

**Drephie, on the phone:** the logo; the cards and scrolling; each card opens its tool and the house brings you back; change the theme and language in one tool and see the others follow; the wording in all three languages.

**Drephie's phone test (2026-10-24):** all good: the logo, the cards, the house buttons, the shared theme and language, and the wording. Two things found outside the home page, recorded in the roadmap: the Piano's first sound comes about 10 s late with the silent switch on, and Choordination's camera can't start on the plain-http test link (phones need https for the camera).

**Change from the design assessment (Drephie, 2026-12-05):** the tools come in visible groups, singing first: **Sing** (Vocal Tuner, Pitch Detector, Pitch Training, Harmony Trainer), **Play with your hands** (Choordination, Chordigits), **Train your ear** (Ear Trainer, Intervle), **Play and practise** (Piano, Jam Machine, Metronome), **Tune and analyse** (Instrument Tuner, BPM & Key Finder). The two camera tools stay big on a computer and are a compact pair side by side on a phone. Their cards no longer repeat the privacy line (it's under the title). Names that describe a tool are translated (Ear Trainer: Oído musical, Orecchio musicale); invented names stay the same in every language (Choordination, Chordigits, Intervle, Jam Machine).

**Change before the launch (Drephie, 2026-11-03):** Choordination is the flagship: the first card and the biggest (two columns by two rows on a computer, the whole width on a phone), with a "Beta" tag in its corner. Pitch Training has a "Beta" tag too.

**Change (Drephie, 2026-12-18):** the tools come in five sections, top to bottom, replacing the singing-first groups: **Daily games** (Intervle, Falls Flat), **Instruments** (Choordination and Chordigits, still the two big flagship cards, then Piano and Jam Machine), **Courses** (Music Theory, Ear Trainer, Harmony Trainer, Pitch Training), **Tools** (BPM & Key Finder, Key & Speed Changer, Chord Finder, Vocal Splitter, Learn a Song, Metronome) and **Tuners** (Pitch Detection, Instrument Tuner); Coming soon stays last. The Vocal Tuner and the Pitch Detector are one card, **Pitch Detection** (`specs/pitch-detection.md`). Spanish: Juegos diarios, Instrumentos, Cursos, Herramientas, Afinadores. Italian: Giochi del giorno, Strumenti musicali, Corsi, Utilità, Accordatori *(Claude's pick of "Utilità" so it doesn't repeat "Strumenti")*. Every card keeps its Alpha or Beta tag. `tests/tools/release-check.sh` checks the order of the sections and that each tool page has one card.

**Change (Drephie, 2026-12-18, later the same day):** no separate Tuners section: **Pitch Detection and the Instrument Tuner are in Tools** (after the Metronome). The two daily games, Piano and Jam Machine are **twice as wide** cards (same height, a bigger drawing; full width on phones, with a slightly bigger drawing). So four sections plus Coming soon.

**Change (Drephie, 2026-12-20: "it isn't appealing", "some things should be centered"):** everything on the home page is centred: the logo, the name (bigger), the two lines, the section headings, and on every card a picture, the name and the description. Every card now has a picture of what the tool does, drawn in the theme's two accent colours (`.card-art`), as Choordination and Chordigits already had. The language flag moved to the left corner, where the tools have their house button; About and Settings stay on the right. On computers: four cards to a row, the daily games, Piano and Jam Machine two to a row, the two flagships with a bigger picture. On phones: the daily games, Piano and Jam Machine side by side with their pictures, the flagships across the screen, Courses and Tools as lists with the small drawings. "Beta" is a quiet word, in the row itself on phones. The sections and their order didn't change.

**Change (Drephie, 2026-12-22):** Choordination's logo and card picture in **Liquid Glass** are real glass: two linked chord wheels with one slice lit on each (Drephie picked it from four versions). It is a picture (`.card-glass`; `choordination/*-liquid.*`), made with our own code, no image generator. The site's own logo is glass there too: the same shapes, not redesigned (`hub/logo-liquid.webp`, `hub/favicon-liquid.png`). The other themes keep the drawings. Then every other tool on the page, in the same glass (Drephie: "continue til you finished the whole home screen"): Intervle, Falls Flat and Chordigits keep the exact shapes of their icons and hands; the others keep the idea of their drawing. Piano and Learn a Song are a close-up of C to G with C, E and G lit (Drephie picked it from three). One important part of each picture glows, white or ice blue. Each tool has a card picture and a browser-tab icon, and the tools of the phone's lists also a small picture (`<tool>/card-liquid.webp`, `favicon-liquid.png`, `icon-liquid.webp`; named in `hub/hub.css`).

**Change (Drephie, 2026-12-22, later the same day): the whole home page in Liquid Glass**, inspired by iOS 26, in that theme only (it is the default); the layout, the words, the other themes and the tools stay as they were. Drephie's choices: night colours behind the glass, clear glass for small things and frosted for what carries words, light that also drifts by itself, and "elements affect each other's reflections". So: soft lights (blue, teal, a little warm) drift slowly behind the page and show through the glass while it scrolls; every card, button, badge, list, window, the mission and the footer are glass with a bright edge; each card's edge shows the bent reflection of the pictures beside it; the pointer or finger lights the edges near it, and a card pointed at lights its neighbours' reflections. The font on the home page in this theme is Red Hat Display (already ours, for Retrosnap). Files: `hub/liquid.css` (its header explains the glass) and `hub/liquid.js`. Checked by measuring: small text at least 4.5:1 at the brightest moments of the light. With the device's reduced motion, reduced transparency or more contrast, the light stays still and the glass turns solid.

**Change (Drephie, 2026-12-22, after seeing it): a darker background and glass that is more deliberately frosted.** The sky is nearly black, with only a hint of the blue, teal and warm lights. Everything is frosted now, the small things too: milky panes, lighter than the dark behind them, with a fine grain and softer edges, and each card's picture spreads its light inside the glass. Windows are more than 90 % solid, so the page never shows through their words.

**Change (Drephie, 2026-12-22, after trying it on a phone): the background looked plain black there.** On phones it now has a lighter blue patch near the top right, a faint teal one low on the left, a slightly lighter base and a fine grain. All of it still fades out at the top and bottom, behind Safari's bars. Computers keep the sky as it was.

**Chordigits' picture (Drephie, 2026-12-22):** the two hands were remodelled in 3D with true proportions, "in between" the first glass hands and realistic ones; the other themes have the same hands drawn flat. Its icon is no longer IV but the chord's wave: five bars, one for each finger, the raised one white.

**The mission (Drephie, 2026-12-20)** stands under the tools, and its first sentences open the About window. "Music is made by people. AI should not replace the creative process. These tools are here for the person making the music: they help you hear it, play it, sing it and write your own. They are free for everyone, always." Spanish: "La música la hacen las personas. La IA no debe sustituir el proceso creativo. Estas herramientas están al servicio de quien hace la música: te ayudan a escucharla, tocarla, cantarla y crear la tuya. Son gratis para todo el mundo, siempre." Italian: "La musica la fanno le persone. L’IA non deve sostituire il processo creativo. Questi strumenti sono al servizio di chi fa la musica: ti aiutano ad ascoltarla, suonarla, cantarla e creare la tua. Sono gratuiti per tutti, sempre."

**Change (Drephie, 2026-12-23): "make icons for all other themes the exact same as liquid glass but 2d instead of 3d and color matching".** Every other theme now has the glass pictures' own shapes, drawn flat: the cards, the phone lists' small ones, the site's logo and the browser tabs' icons. They were made from the same shapes as the glass (not redrawn by eye), the two hands by tracing their 3D model. Colours: what is lit white in glass takes `--color-left`, lit blue `--color-right`, blue glass the same at half strength, clear glass `--color-text` at 42 %, and lit piano keys the colour they have on that theme's own piano (`--key-hand-right`; in Black & White lit is white, the rest grey). A new tool's icons follow the same rule. The loading screens were left alone: they get their own redesign.

**Ear Trainer's logo (Drephie, 2026-12-28: the old one "looks genuinely terrible"):** a solid ear with an eighth note inside, picked from three (the others: a real ear with sound going in, and headphones). The old ear was a thin hook that read as a question mark. Glass and flat from the same shapes; in the flat ones a thin gap round the note keeps it readable in every theme. The browser tab's icon and the share picture have it too.

**Change (Drephie, 2026-12-28): the cards' sizes say what comes first.** On computers: Choordination and Chordigits are the biggest cards of the page, the two daily games are a little bigger than before, Piano and Jam Machine are the lowest cards, and the nine tools stand three by three (Courses stay four to a row). Every row keeps the page's two edges. Phones follow the same order of sizes; there Courses and Tools stay lists, because three cards to a row would leave no room for their words.

**Change (Drephie, 2026-12-28): "Beta" is gone; a small square with an exclamation mark takes its place.** Pointed at, tapped or reached with Tab, it says: "This tool is still under development and may break at any point. Bug reports and feedback are welcome." (or this instrument, this course). It stands in the card's corner and in the tool's own Settings, beside "Report a bug". Only for Choordination, Chordigits, the four courses, BPM & Key Finder, Key & Speed Changer, Chord Finder, Vocal Splitter, Karaoke Maker and Learn a Song: one list, `DEVELOPING` in `shared/ui/bug-report.js`.

**Change (Drephie, 2026-12-29):** under the tools, three boxes: the mission (**Read more about the mission** opens it in place, the box is uncovered from its top and the words fade in; since 2026-12-30 nothing is laid out or drawn again while it moves, because it stuttered; `mission/` stays for search engines and old links), **About Open Music Tools**, and **Frequently asked questions**. All take the pointer's light like the cards. Then **Contact**: a message goes to the same private inbox as "Report a bug" (no reply address is asked for). Drephie reads both with `inbox/Open Inbox.command` (`inbox/view.py`). The mission's words are in `mission/strings.js`, for both pages.

Wider than a phone, the flag, About and Settings stand in the corners of the screen (Drephie, 2026-12-29, picked over the cards' edges).
