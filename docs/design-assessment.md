# Sitewide design assessment (Impeccable)

Assessment of 2026-12-05, for Drephie and for each tool's own chat later. The assessment itself changed no code; the fixes below came after, with Drephie's go-ahead.

## 0. Fixed so far (2026-12-05, not pushed)

| Commit | What | Findings |
|---|---|---|
| d384bf8 | Unearned stars are outlines, earned ones filled; one rule in `course-path.css` | S5 |
| 8f5fd05 | One type scale (`--text-xs` … `--text-4xl`) in themes.css; all of shared/ui, the home page and legal pages use it | S4 (tools move to it as they're touched) |
| 1d21f76 | `shared/media-errors.js`: denied / no device / busy / insecure read the same way everywhere; BPM, Chordigits and Choordination give the right fix | S1, A2-01 |
| 5c860ac | BPM and Harmony's voice finder use `.mic-msg`; Harmony's errors name the real button (`{button}`) | S2 (part), A2-07 |
| 835ddf8, 36909ee | "Is the mic hearing you?": a level line in the Stop button and a hint after 6 s of silence, in Vocal Tuner, Instrument Tuner, Pitch Detector | S3 (part), A2-03 |
| 958aafc | `--scrim` per theme; main button hover keeps contrast; course-path lyric uses `--color-right`; warning box follows the theme's corners (Monochrome white-edged, grey-to-white ramp); progress bars don't overshoot; more reduced-motion cover; windows don't focus a link first; themes.css comment | S9, S12, S17 (part), S19 (part), S20, S21 |
| 8125abe | Legal date in the reader's language, headings on the title tokens, ~70-character lines; home About ~68 characters; tool names line up in a row on computers; arrow keys in the language menu | L1, L2 (part), H3, H4, H7 |
| 77009bb | Choordination's "Rotate your device" says what to do if rotation is locked and has a way home; Intervle tabs and Jam's key buttons 44 px; Jam's lock hint not phone-only; placeholders in `--color-text-inactive`; Ear Trainer's Course/Practice tabs stay put | A2-11 (part), S7 (targets only), A2-10 (Jam), S8-adjacent |

Drephie's decisions, done the same day:

| Commit | Decision | What |
|---|---|---|
| b25bfaf | D4 | Liquid Glass is the theme new visitors start in ("for now"); all seven themes stay. A signature touch for Liquid Glass and Y2K is not done yet. |
| 7f0b3bc | D6, D5 | Home page in visible groups, singing first (S6); camera tools a compact pair on phones; privacy line not repeated on their cards (H1). Descriptive tool names are translated, invented ones aren't: the Ear Trainer is Orecchio musicale in Italian. |
| 63c5824 | D1 | Jam Machine: the don't-store rule stays; a dot on the File button, a one-time "save it" line, Home asks before leaving, the browser asks before closing. |
| 2927235 | D2 | Chordigits asks for the camera only after "Start the camera" (or at once if already allowed); Chordigits and Choordination ask for the microphone only when a "Record my voice" recording starts. |
| ef2ed1d | D3 | Choordination turns sideways on an upright phone, like Chordigits and the Piano; the rotate wall is gone. |

**For CLAUDE.md (not written there by this session):** "Tool names: names that describe the tool are translated in Spanish and Italian (Ear Trainer: Oído musical, Orecchio musicale); invented names stay the same in every language (Choordination, Chordigits, Intervle, Jam Machine). Drephie, 2026-12-05."

Still open: a signature touch for Liquid Glass and Y2K (D4), H2, S2's string copies still in five strings files, S3 for Pitch Training and Harmony, S7's shared `.seg`/`.tabs`, S8, S10, S11, S13–S16, S18, S22, H5, H6, L2's "On this page" list, and the per-tool lists in section 4. The service worker can't be checked in the built-in browser (it refuses to register there), so check the update on a real phone.

Method: an Impeccable critique and audit in two isolated parts. **A** (design review) was split into three reviewers: (1) home page, legal pages and the shared design system, (2) the microphone and camera tools, (3) the play and practice tools. **B** ran the deterministic detector on the source and on every page at 390×844 and 1280×800 (plus three pages in Italian at 375×667). Everything was rendered in the built-in browser from a local server: all 7 themes at phone width, Spanish and Italian at 375 wide, desktop width, landscape phone (844×390) for the play tools. Microphone and camera refusals were simulated.

Severity: **P1** major (people get stuck, misled or lose something), **P2** noticeable, **P3** polish. Earlier passes (visual fixes, mobile-native polish, emil-design-eng, the contrast check) are not repeated here.

---

## 1. Verdict

**Each tool is well made on its own. Together they don't yet behave like one product.**

- **What's strong:** the theme system is the best thing here: themes change fonts, corners, title case and frames, not just colours. Rouge, Retrosnap, Retro CRT and Pink feel authored. Other strengths: the course path drawn as a staff, the tuners' clear first screens, the BPM & Key Finder's device flow, the shared warning box (`.mic-msg`), and careful windows. No overflow at 375 in Spanish or Italian, and no small targets in the four mic tools.
- **What's weak:** a dozen sessions each solved the same problems their own way. There are six ways to show a microphone or camera error, five copies of the segmented control, three tab styles, three ways to handle a phone held upright, and 27 different font sizes. The design system has spacing tokens but no type scale, motion tokens or shared controls, so drift is inevitable.
- **The single biggest opportunity:** first impressions for a beginner singer. On a phone, the home page opens with two Beta camera tools for counting chords in Roman numerals; the singing tools are rows 9–13. And the first card (Choordination), held upright, is a "Rotate your device" wall with no way out.

Scores (Nielsen, 0–4 each, /40): home page **27** · mic and camera tools **25** (consistency 1/4) · play and practice tools **27**. All "Acceptable to Good": a solid base with weak consistency.

---

## 2. Decisions only Drephie can make

These came up during the review and change what the fix is:

1. **D1: Jam Machine loses the jam on reload.** A reload, or iOS discarding the tab when you switch apps, gives a new random jam: locked chords and sections are gone (`jam-machine/jam-machine.js:51` saves only settings). CLAUDE.md says *don't store people's creative work on the site*, so this may be on purpose. Options: (a) keep the rule and add a "You have an unsaved jam: Save it first?" warning before leaving, plus a Save reminder after edits; (b) count "the last jam, on this device only" as a setting, like the Ear Trainer's progress, and restore it.
2. **D2: Chordigits asks for the camera *and* the microphone the moment the page opens**, with no tap (`chordigits/chordigits.js:244,640`, on purpose: "the camera is the way to play"). Browsers and people trust a prompt more after a tap that explains it. Options: keep it; or show a start card ("Start the camera"), and ask for the microphone only when "Record my voice" is switched on. Choordination also bundles the microphone silently (`choordination/index.html:1752`).
3. **D3: Phone held upright.** Three answers today: Choordination blocks with a wall, Chordigits and Piano turn the interface sideways. Pick one rule for all landscape tools (turning sideways works even with rotation locked).
4. **D4: Seven themes, or fewer and better?** Liquid Glass reads as stock glassmorphism and Y2K as stock "cyber"; they cost a contrast check and frame CSS on every change. Give each one signature touch, or retire them.
5. **D5: English names in Italian and Spanish.** "Ear Training" and "Jam Machine" stay English in Italian (`hub/strings.js:94,107`), while Spanish uses "Oído musical". Decide whether tool names are brand names (always English) or translated, and write it in CLAUDE.md.
6. **D6: Home page order.** Lead with singing (Drephie's audience), or keep the camera tools as the flagships?

---

## 3. Sitewide fixes (shared/ui, the home page, or the same fix in many tools)

Ranked by impact. "Where" gives the file to change; tools to update are listed where the fix is the same in many tools.

| # | P | Finding | Seen in | Fix |
|---|---|---|---|---|
| S1 | P1 | **Wrong advice when there is no microphone or camera.** BPM maps "no device" to "This browser can't do that" (`shared/analysis.js:109`); Chordigits (`chordigits.js:249`) and Choordination (`index.html:1728,1834`) say "set the camera to Allow" for every failure (no camera, camera in use by another app, not a secure page). | BPM, Chordigits, Choordination · all themes, languages, sizes · simulated NotFoundError | One shared `mediaErrorKey(err)` next to `pitchError` (`shared/pitch.js:117`) giving denied / no device / busy / insecure, and those strings once in `shared/ui/strings.js`. |
| S2 | P1 | **Six different ways to show a mic or camera problem.** `.mic-msg` at the bottom (tuners), at the top (Pitch Detector), inside a card (Chordigits); `.status.msg` (Pitch Training); plain text (Harmony voice finder, `harmony-trainer.js:324`); an amber centred `.notice` with no icon (BPM, `bpm-key-finder.css:13`); a full-screen heading (Choordination, `index.html:1659`). The error strings are copied in 5 strings files and `ERROR_KEYS` in 5 JS files. | All 8 mic and camera tools · all themes | Always `.mic-msg`, directly above the retry button; strings moved to `shared/ui/strings.js` with a `{button}` placeholder. |
| S3 | P1 | **Nothing shows whether the microphone hears anything.** In silence, Vocal Tuner and Pitch Detector say "Sing a note" forever. A level meter exists only inside Settings (Pitch Detector, Pitch Training, Harmony); the tuners have none. A muted headset looks the same as "not singing yet". | Vocal Tuner, Instrument Tuner, Pitch Detector, Pitch Training, Harmony | A shared thin live-level line under the note, and after ~6 s of silence: "Can't hear anything yet. Check the microphone isn't muted." |
| S4 | P1 | **No type scale.** 27 hard-coded px sizes across the tools (9 to 64), 11 in shared/ui alone, steps 1 px apart (13/14/15, 21/22/23/24) that read as drift, not hierarchy. Visible sizes per tool range from 3 (Vocal Tuner) to 10 (Metronome, Intervle). | Everything | `--text-xs 12 / sm 14 / md 16 / lg 19 / xl 24 / 2xl 32 / display clamp()` on `body` in `page.css` next to `--space-*`. Migrate page.css first, then each tool as it's touched. |
| S5 | P1 | **Unearned stars look earned.** Unearned stars are solid in `--color-text-inactive`: in Rouge a pink next to gold, in Snap darker than the earned star. Colour is the only difference. Same rule duplicated (`ear-trainer.css:15-16`, `harmony-trainer.css:15-16`). | Ear Trainer, Harmony · Rouge, Snap worst · all sizes | Outline-only unearned stars, one shared rule in `course-path.css`. |
| S6 | P1 | **Home page: the first phone screen has nothing for a beginner singer, and the list has no groups.** At 375×667 only Choordination and Chordigits (both Beta, camera, Roman numerals) show. 11 tools in one flat list in no clear order; the only heading is hidden (`index.html:74-153`). | Home · all themes, languages · phone | Visible groups with the existing `.hub-section-title`: **Sing** (Vocal Tuner, Pitch Detector, Pitch Training, Harmony Trainer), **Train your ear** (Ear Trainer, Intervle), **Play and practise** (Piano, Jam Machine, Metronome), **Tune and analyse** (Instrument Tuner, BPM & Key Finder). Flagships as one compact pair on phones. Depends on D6. |
| S7 | P2 | **The segmented control and tabs are copied, and have drifted.** `.seg` in 5 tool files (Jam's transparent at 700 weight, Harmony's 42 px, the Pink override in only two); three tab styles (Ear Trainer's joined strip, Intervle's pill track at **40 px**, Jam's pills); Ear Trainer's Practice screen stacks two identical tab bars. | Instrument Tuner, Ear Trainer, Harmony, Intervle, Pitch Training, Piano, Jam | One `.seg` (aria-pressed) and one `.tabs` (aria-selected) in `page.css`, 44 px min, one focus and pressed style; delete the copies. |
| S8 | P2 | **The primary action moves around and has five names.** Bottom-docked (tuners, Pitch Training, course tools), mid-panel (Metronome, Jam, Intervle), top (BPM); "Start", "Start listening", "Play", "Continue", "Choose a song". On short screens it goes off-screen: Metronome at 844×390 (Start at y 486), Jam at 844×390 (y 442), Jam at 390 with 18 bars (y 1625). | Metronome, Jam, Intervle, BPM | A rule in page.css's header, plus a shared `.sticky-actions` (Ear Trainer's sticky Continue already does it). Metronome: a compact `@media (max-height: 500px)` layout. |
| S9 | P2 | **Window dimming is black in every theme.** `page.css:167,171` use `rgba(0,0,0,…)`; the themed `--bg-overlay` exists but windows never use it. On Pink and Snap a muddy grey veil covers a pink or peach page. | All tools · Pink, Snap | A `--scrim` per theme in themes.css, used by both rules. |
| S10 | P2 | **Hard-coded colours outside themes.css** (against the CLAUDE.md rule): Snap's shadow `rgba(75,48,0)` in page.css:226 and hub.css (4×); Rouge's `rgba(42,6,16,.9)` in choordination:65 and chordigits.css:52; the Patreon colour typed as rgba in choordination:259; Retro frame `rgb(14,16,14)` page.css:94. | Shared, Choordination, Chordigits, Piano, Jam | `--shadow-color` and `--scrim` per theme; `color-mix(… var(--color-patreon) …)`. |
| S11 | P2 | **Focus ring drifts** (2 px or 3 px, offsets −2 to 6; course path uses `--color-primary`), and in **Monochrome** the `#d9d9d9` ring vanishes against white buttons. | All · Monochrome worst · keyboard | `--focus-ring` / `--focus-offset` tokens; for Monochrome, a dark inner halo. |
| S12 | P2 | **Primary button hover is 4.46:1** (just under 4.5) in Rouge (`page.css:142`); Rouge's `#c52233` used as text on wine is ~2.7:1 in the course path's next-note lyric (`course-path.css:67`), and `.next-what` is 4.2:1 (`course-path.css:78`). | Chordigits, Choordination, Ear Trainer, BPM, Harmony · Rouge · desktop (hover) | Mix the hover toward the page instead of the text; use `--color-right` for the lyric. |
| S13 | P2 | **Settings windows start with Theme and Language** (set once for the whole site) above the tool's own settings; Chordigits then has 16 more rows in a scrolling window. | All tools | Tool settings first, then a divider, then "Look: Theme \| Language" last. Chordigits' 5 camera sliders behind a disclosure. |
| S14 | P2 | **Beta and Alpha show only on the home page**, never in the tool, and "Alpha" is developer language. BPM is Alpha and doesn't say so inside. | Home, every Beta/Alpha tool | A shared `.beta-badge` next to the tool title with "Still being tested: tell us what breaks"; rename Alpha to "Early". |
| S15 | P2 | **No line before the browser's permission prompt** in any mic tool, and the fix advice is phone-only ("Tap…", "aA" on iPhone) even on a computer; BPM's "tick Share tab audio" only matches Chrome. | All mic tools · desktop | One shared line under Start ("Your browser will ask for the microphone. The sound stays on this device."); desktop and phone versions of the fix text. |
| S16 | P2 | **Game vocabulary differs.** The flame means days in a row (course), right answers in a row (streak game), and days solved per mode (Intervle's unlabelled "🔥0"), in two colours. Wrong answers: red fill, × and shake (Ear Trainer) vs strikethrough and dimming (Intervle). The note-name switch is "C D E \| Do Re Mi" in Piano but reversed in Ear Trainer, Intervle and Jam. | Ear Trainer, Intervle, Harmony, Piano, Jam | One meaning per symbol, labelled; one wrong-answer look; one order for the note-name switch. |
| S17 | P2 | **No motion tokens**, and a few motions skip reduced motion: course-path note heads (`course-path.css:56,82-83`), Chordigits' title button (`chordigits.css:72-74`), the Patreon hover (`page.css:143`), `.seg` press in 4 tools, Intervle and Jam press scales. The Ear Trainer and Harmony progress bars use a bounce curve that overshoots (`ear-trainer.css:86`, `harmony-trainer.css:24`). | Shared, several tools | `--ease-out`, `--dur-*` tokens; add those selectors to the reduced-motion blocks; plain ease-out on progress bars. |
| S18 | P3 | **Loading wording drifts** ("Loading sounds…", "Loading the sounds…", "Loading the piano sound…", "Loading the piano…", "Getting ready to listen…"; "didn't load" vs "couldn't load"); Piano and Ear Trainer loading lines lack `role=status`. | Many | Two shared strings, `loadingSounds` and `loadFailedSounds`. |
| S19 | P3 | **The warning box** has hard-coded 12 px corners (ignores Rouge's blade and Pink's pill), only one severity, and in Monochrome `--color-bad` is grey, so it looks disabled. | Shared · Rouge, Pink, Monochrome | `var(--radius-control)`; a lighter `.note-msg` variant; Monochrome: a white 2 px border. |
| S20 | P3 | **Windows put first focus on a link inside the text** (About: "open-source", `modal.js:36-37`). | All About windows · keyboard | An `initialFocus` option; focus the dialog or heading. |
| S21 | P3 | `themes.css:3-4` says Liquid Glass is the default (it's Rouge); Monochrome inherits the yellow-to-red warning ramp. | Docs comment, Monochrome | Fix the comment; give Monochrome a grey-to-white ramp. |
| S22 | P3 | Off-scale spacing in shared files themselves (`.btn` 10/20, `.mic-msg`, select padding, course-path 18/30, hub card 20/32). | Shared | Map to `--space-*`; name the optical exceptions. |

### Home page and legal pages (also shared, but one page each)

| # | P | Finding | Where | Fix |
|---|---|---|---|---|
| H1 | P2 | The privacy promise appears three times on the first screen (hero line + both flagship descriptions); in it/es that adds a line to each flagship. | `hub/strings.js` `choDesc`, `chordigitsDesc` · all languages · phone | Drop it from the two card descriptions. |
| H2 | P2 | Language can be changed in two places (flag menu and Settings); Settings then holds only Theme and Language. | `index.html:58-61, 205-208` | Keep the flag; turn the gear into a Theme button. |
| H3 | P2 | Desktop: card names don't line up across a row (a 3-line description lifts its name ~12 px). | `hub/hub.css:101` · 1280 | Top-align name and description under a fixed icon block. |
| H4 | P2 | The About text runs ~97 characters per line at 1280. | `hub/hub.css:54-55` | `max-width: 65ch`. |
| H5 | P3 | Hero name 40 px vs flagship card names 37.8 px: they compete. | `hub/hub.css:45` | `clamp(40px, 5vw, 56px)` or smaller flagship names. |
| H6 | P3 | `fitCards` shrinks every name in a language to fit its longest word (bites at tablet width, unmeasured). | `hub/hub.js:32-45` | Wrap at word boundaries with `hyphens: auto`, or cap the shrink. |
| H7 | P3 | The language menu has `role="menu"` but no arrow keys. | `hub/hub.js:89` | Arrow-key handler, or a plain disclosure. |
| L1 | P2 | Legal: the date shows as "2026-11-24" in every language. | `legal/legal.js:52` | `toLocaleDateString(lang, …)`. |
| L2 | P2 | Legal: section h2 20 px vs page h1 21 px and ignores the title tokens; lines run 87–92 characters; no `text-wrap: pretty` (10 stragglers on phone); the Italian privacy page is 4263 px tall with no contents list. | `legal/legal.css:4-8` · all themes · phone and desktop | h2 at 17–18 px with title tokens, `max-width: 65ch`, `text-wrap: pretty`, an "On this page" list. |

---

## 4. Per-tool fixes (for each tool's own chat)

**Choordination** (the home page's first card)
- **P1** Portrait "Rotate your device" wall (`index.html:705-709`, full screen) has no Home link and no way out: with rotation lock on, you're stuck. Add the Home button and "Rotation locked? Unlock it in Control Centre / Quick settings". (See D3.)
- P2 The start screen has no Home, no Settings and no "play without the camera" before a failure.
- P2 Loading copy is off-system ("Loading audio engine...", "webcam").
- P2 Heading jumps from h1 to h3 for Settings (`index.html:364,390`).
- P2 The microphone is requested with the camera without saying so (`index.html:1752`) (see D2).

**Chordigits**
- P1 Camera and microphone asked on page load (see D2); if the mic is refused it asks again (`chordigits.js:252`).
- P2 Header breaks the pattern: Home is second, the title is forced uppercase in every theme (`chordigits.css:76`), icon buttons shrink to 36 px (`chordigits.css:145-146`).
- P3 Footer at 11 px (others 12); "Play without the camera" wraps on desktop while Retry has room.

**Pitch Training and Harmony Trainer**
- **P1** With the microphone blocked, all rounds play and each says "Round done (no microphone: not scored)"; the reason and fix only appear at the end (`pitch-training.js:262,308`, `harmony-trainer.js:599`). Show a compact `.mic-msg` at once and keep playing.
- P2 Harmony: the voice finder says "tap Again" but the button reads "Listen again" (`harmony-trainer/strings.js:82,83,188,189,294,295`).
- P2 Harmony: the course's Start button is an empty red bar until the script loads, and stays empty if a script fails.
- P3 Harmony: "Meet / Practise / Mix" never explained; a very long About.

**BPM & Key Finder**
- P2 A failed microphone session ends with "try another file".
- P2 The link box's placeholder is the browser's grey (#757575, 3.7:1); add a placeholder style.
- P3 The drop state is only a dashed outline, and an old error stays visible under it.

**Instrument Tuner**
- P2 At 375 the string area shrinks from ~430 px to ~170 px when the error box appears.

**Vocal Tuner, Pitch Detector**: no own findings beyond S1–S3, S15.

**Jam Machine**
- **P1** The jam is lost on reload or tab discard (see D1).
- P2 "Right-click a chord to lock it" shows on phones too (`strings.js:32`).
- P2 Key − / + are 40×40 (`jam-machine.css:48`); Advanced hides behind "100 BPM ⌄".
- P2 A bad .omt file shows a 2.5 s toast outside the file window, with no next step.
- P2 The `<head>` has no description, share picture, canonical or hreflang, and the title is just "Jam Machine" (it's in sitemap.xml). Copy Metronome's head block and add it to `shared/ui/seo.js`.

**Ear Trainer**
- P1/P2 The tab bar jumps ~255 px between Course and Practice (`.ear` is centred, `ear-trainer.css:11`): top-align the home screen.
- P2 The retry round shows a full progress bar plus a tiny "↺": say "Fix 2 more".
- P2 Tapping a locked lesson does nothing (`course-path.css:61`): show "Finish X first".
- P2 The Patreon window opens over the lesson-done stars (`isBusy` doesn't count the done screen, `ear-trainer.js:946`).
- P2 ~140 px of dead space in the question card keeps the answers out of thumb reach; in landscape, Play and the answers don't fit one screen.
- P3 "Practice" tab vs "Practise" step; "Game over" buries "New best!".

**Intervle**
- P2 Tabs are 40 px tall (`intervle.css:36`).
- P2 After a finished mode there's no "Next: Medium"; Copy result is icon-only and only after all 3 modes; the date then wraps to "December / 4"; the "Copied!" toast overlaps the Hard tab.
- P2 In landscape, Play and the answers don't fit one screen.
- P3 Past games has no legend for its circles; "B ♭ ." spacing in Hard.

**Metronome**
- P2 Landscape phone: Start below the fold (S8).
- P2 Beat dots shrink to 38 px at 7–12 beats (`metronome.css:84`).
- P3 "100%" twice on the volume row; panels 6 px apart.

**Piano**
- P2 Black-key note names are 8.7–9.7 px at every width (`piano.css:95`, `clamp(9px, …)`): raise the floor to 11 px.
- P3 Own footer markup (`scrub-link`) instead of the shared `.tool-footer`.

---

## 5. What was not checked

- **Sound**: Claude can't hear; nothing about sound, timing or feel was judged.
- **Real microphone and camera.** The browser pane blocks capture, so every permission state was simulated (refused, no device). Real prompts, real MediaPipe and Essentia loading times and their failure screens, and real audio levels were not seen.
- **Real phones.** iOS Safari safe areas and `100dvh`, Android, real touch drag (Jam's chord dragging), rotation lock, and how a real phone is detected in Choordination (`index.html:769` may read the user agent, so a real phone may get touch mode where the pane got keyboard mode).
- **Screen readers.** Roles and labels were read from the code; nothing was listened to.
- **Tablet width (601–860)** on the home page.
- **A full Harmony lesson with the microphone blocked**: from the code only.
- One possible problem not confirmed: in Retro, the home page's About window seemed to let page text show through (`--bg-select` at 0.97 plus a glow). Worth a look on a real device.
- The four reviewers shared one browser profile and kept changing the shared theme and language, so colours were confirmed from computed values rather than mid-transition screenshots. Side effect in the **local preview profile only**: today's Intervle puzzle is marked lost and there is some Ear Trainer progress. Nothing on the live site.

## 6. Detector notes (Assessment B)

98 findings in the source and 141 across 35 page scans; most are false positives here: the Patreon brand glow, Rouge's deliberate background halo, Retro's scanlines, the staff lines, the piano's key dividers, BPM's progress bar (already stops under reduced motion), Choordination's logo. The real ones are in the tables above (S12, S17, L2, H4, Piano's 9 px labels, BPM's placeholder). Full list: Appendix B.

---

## Appendices: the reviewers' full notes

Below are the four reviewers' notes as written (findings with evidence, strengths and personas). Where they disagree with the tables above, the tables win. In particular, **A3-01's suggested fix (save the jam in localStorage) needs Drephie's decision D1 first**, because CLAUDE.md says not to store people's creative work.


---

### A1: Hub, legal pages, shared design system, cross-tool consistency

Reviewer: Assessment A1 (design review). Repo read only, nothing changed.
Scope: `/` (index.html, hub/hub.css, hub/hub.js, hub/strings.js), `/privacy/`, `/terms/`, `legal/`, `shared/ui/*.css`, `page.js`, `modal.js`, `shared/fonts/fonts.css`, plus a chrome-only sweep of all 13 tools at 390x844.

How I looked: built-in browser, my own tab, 390x844, 375x667, 1280x800. Rouge, Snap, Y2K, Pink, Liquid, Retro, Monochrome on the hub at phone width. es and it at 375 on the hub (Rouge, Snap) and it on /privacy/. A JS probe on every tool page: title size, case and font, header action order, footer, primary-button position, badges, segmented controls, sliders, sub-44px targets, and distinct computed font sizes of visible text. A Python scan of every tool's CSS for hard-coded colours, px font sizes, radii, transitions and keyframes, and reduced-motion blocks.

**Caveat on method:** other reviewers share localStorage (`open-music-tools.look.v1`). Theme and language changed under me several times through `watchLook`, and the hidden browser pane froze CSS transitions mid-way. Later checks injected `transition:none` and blocked `storage` events. Any colour read while a transition was running was thrown away.

---

#### Design-specificity verdict

**Mostly authored, with some templated places.** Four parts clearly belong to this product:
- The themes Rouge (Literata with blade corners `4px 22px`), Retrosnap (photo-paper panels on peach), Retro CRT and Soft Pink.
- The chord-wheel and waveform art on the flagship cards.
- The course path drawn as a staff with notes (course-path.css).
- The house-made icons.

These places feel templated:
- **Liquid Glass** reads as stock glassmorphism: navy, one ice-blue accent, Familjen Grotesk.
- **The hub's structure**: logo, H1, tagline, privacy line, a card grid, "Coming soon", About, FAQ, footer. It is a standard indie-tool landing page.
- **The mid-page chrome** (panel, row, slider, segmented control) is generic and gets its character only from theme fonts and colours, not from shape or layout.

Nothing on the hub says "made by a singer and vocal coach" until the About paragraph near the bottom. The singer's tools sit in rows 7 to 11 of a flat list.

#### Nielsen scores, hub (0-4)

| # | Heuristic | Score | Why |
|---|---|---|---|
| 1 | Visibility of system status | 3 | The language flag shows the current language. Beta and Alpha tags are clear. Theme and language changes apply at once. Nothing shows which tools you used last. |
| 2 | Match with the real world | 3 | Plain, friendly descriptions. Some tool names mean little to a beginner: "Choordination", "Chordigits", "Intervle", "Pitch Detector" vs "Vocal Tuner" vs "Pitch Training". |
| 3 | User control and freedom | 3 | Escape, × and a tap outside close windows. Focus returns to the opener. Choordination's rotate wall has no way out (H-03). |
| 4 | Consistency and standards | 2 | Language sits in two places (flag and Settings). Settings windows put Theme and Language above the tool's own settings. Segmented controls, the rotate strategy and the header order differ between tools (C-section). |
| 5 | Error prevention | 3 | Planned tools aren't links. Little else can go wrong on the hub. |
| 6 | Recognition rather than recall | 2 | 11 tools at the same weight with no grouping by goal (sing, ear, play, practise). A beginner has to read every row. |
| 7 | Flexibility and efficiency | 2 | No "recent" or "continue", no search, no grouping. Fine with 11 tools, but the list is growing (Chord Finder, Practice Player). |
| 8 | Aesthetic and minimalist design | 3 | Calm and well spaced. "Nothing leaves your device" appears three times above the fold (privacy line plus both flagship descriptions). The About text repeats the tool list. |
| 9 | Help users recover from errors | 3 | n/a on the hub. The shared `.mic-msg` box is good (C-08). |
| 10 | Help and documentation | 3 | A FAQ on the page, and About in a window. |
| | **Total** | **27/40** | Solid; the weak points are wayfinding and consistency. |

Cognitive-load checklist, hub phone: it fails "minimal choices" (11 equal rows), "chunking" (one ungrouped list) and "visual hierarchy for the beginner" (the camera tools come first). Score: **moderate (3 fails)**.

#### Personas

**Beginner singer ("Bea", 19, phone only, no theory, wants to sing in tune)**
1. The first screen at 375x667 (any theme, any language) shows only Choordination and Chordigits: "Play chords with your hands, using your camera", "Count chords… I to VII". The Roman numerals and "chords" mean nothing to her, and nothing on the first screen is for singers.
2. She scrolls through Piano, Ear Trainer, Intervle, Jam Machine and BPM & Key Finder (Alpha) before reaching Vocal Tuner. Pitch Detector, Pitch Training and Harmony Trainer come after it.
3. Three of them, Vocal Tuner, Pitch Detector and Pitch Training, all read as "sing and see your pitch". She can't tell which one to start with: the descriptions say what each does, not who it is for or which comes first.
4. If she taps the first, biggest card (Choordination) holding the phone upright, she gets a full-screen "Rotate your device" wall with no Home button (H-03).

**Phone-only user ("Marco", Android, rotation locked, Italian)**
1. In Italian the flagships show "Tutto avviene sul tuo dispositivo" twice, which wastes about 40 px of the first screen.
2. Tool names are a mix of Italian and English: "Ear Training" and "Jam Machine" are English inside an Italian page (hub/strings.js:94, :107). That may be intentional, but it reads unfinished.
3. Choordination with rotation lock on: stuck on the rotate wall (H-03). Chordigits and Piano turn their own interface sideways instead (C-05), so the two flagship camera tools solve the same problem in opposite ways.
4. Chordigits' header icons are 36 px in compact mode (chordigits.css:145), below the 44 px rule.

**Alex (power user, keyboard):** tab order on the hub is logical: flag, About, Settings, 13 cards, About links, footer (23 stops). There is no skip link, but none is needed this short. The language menu has `role="menu"` but no arrow-key navigation (H-08).

---

#### Findings

Severity: P0 broken or blocking, P1 major, P2 noticeable, P3 polish.

##### Hub (/)

**H-01 · P1 · Hub · all themes · all languages · phone**
The first screen serves the least beginner-friendly tools. Both flagships are camera chord tools in Beta (index.html:93-110, `li.featured`). On a 375x667 phone they fill the whole first screen, about 2 × 206 px tall plus the hero. For a singer and vocal coach's audience, the singing tools (Vocal Tuner, Pitch Training, Harmony Trainer) are rows 9 to 13 of 15.
Fix: on phones, make the flagships one compact two-up row or a horizontal pair. Or add one goal-led entry above them ("Sing in tune", "Train your ear", "Play chords", "Practise") that jumps to a group. At least move the singer tools above Piano and Jam Machine.
SITEWIDE (hub only).

**H-02 · P1 · Hub · all · phone + desktop**
No grouping: 11 finished tools sit in one flat list with an arbitrary order: Piano, Ear Trainer, Intervle, Jam Machine, BPM & Key Finder, Metronome, Vocal Tuner, Instrument Tuner, Pitch Detector, Pitch Training, Harmony Trainer. Related tools are split up: the two ear tools sit beside Jam Machine, and the four voice tools sit after the Metronome. The only section heading is visually hidden (index.html:89 `visually-hidden` "Tools").
Fix: 3 to 4 visible groups using the existing `.hub-section-title` style: "Sing" (Vocal Tuner, Pitch Detector, Pitch Training, Harmony Trainer), "Train your ear" (Ear Trainer, Intervle), "Play and practise" (Piano, Jam Machine, Metronome), "Tune and analyse" (Instrument Tuner, BPM & Key Finder). Each group is its own `ul.tool-grid`. The phone grouped-list CSS (hub.css:162-185) already handles one list per section.
SITEWIDE (hub).

**H-03 · P1 · Choordination (the hub's first card) · all themes · phone portrait**
`#rotate-overlay` (choordination/index.html:705-709, z-index 200, inset 0) covers the whole page. It has no Home link and no "continue anyway". With rotation lock on, the person is stuck on the hub's main feature and can only use the browser's Back. Chordigits and Piano turn their own interface sideways instead (C-05).
Fix: add the house `.icon-btn.home-btn` link and a line "Rotation locked? Unlock it in Control Centre / Quick settings" inside the overlay.
PER-TOOL (Choordination), but it is the hub's front door.

**H-04 · P2 · Hub · all · desktop 1280**
Card names don't share a baseline across a row. Cards are `justify-content` bottom with `.tool-icon { margin-bottom:auto }` (hub.css:101), so a card with a 3-line description (Instrument Tuner, Pitch Training) lifts its name above its neighbours'. In the screenshot, "Instrument Tuner" sits about 12 px above "Vocal Tuner" in the same row.
Fix: top-align name and description under a fixed icon block (`.tool-icon { margin-bottom: var(--space-5) }`, card `justify-content: flex-start`). Or use a subgrid with `grid-template-rows: auto 1fr auto` and the description last.
SITEWIDE (hub).

**H-05 · P2 · Hub · all · phone, it/es especially**
The privacy promise is said three times on the first screen: the hub-privacy line, then "Nothing leaves your device" / "Tutto avviene sul tuo dispositivo" at the end of both flagship descriptions (hub/strings.js `choDesc`, `chordigitsDesc`). It adds a line to each flagship in it and es.
Fix: drop the sentence from the two card descriptions. The hero line and the FAQ already say it.
SITEWIDE (hub strings, 3 languages).

**H-06 · P2 · Hub · all · all**
Language can be changed in two places on one page: the flag menu (index.html:58-61) and Settings → Language (index.html:205-208). Settings then holds only Theme and Language, two dropdowns for something the flag already does.
Fix: keep the flag as the quick switch and turn the gear into a "Theme" (palette icon) button that opens the theme list directly. Or drop the flag and keep Settings. Pick one.
SITEWIDE (hub).

**H-07 · P2 · Hub · all · all**
Mixed-language names in Italian: "Ear Training" (hub/strings.js:94) and "Jam Machine" (:107, also es :69) stay in English while every other name is translated. Spanish uses "Oído musical".
Fix: either decide that brand names stay English (then "Ear Trainer" should too, since it is a feature name, not a brand) or translate them ("Allenamento dell'orecchio", "Base per jam"). Write the rule down in CLAUDE.md.
SITEWIDE (strings).

**H-08 · P3 · Hub · all · keyboard**
The language menu uses `role="menu"` / `menuitemradio` (hub.js:89) without Up/Down arrow keys or Home/End. Screen-reader users expect arrow keys in a menu.
Fix: add an arrow-key handler. Or use a plain disclosure (`aria-expanded`) with ordinary buttons and no menu roles.
PER-PAGE.

**H-09 · P3 · Hub · all · phone**
The Beta and Alpha tags carry no meaning: "Alpha" next to "Beta" is developer vocabulary. Nothing explains them, and inside the tools nothing says the tool is in Beta. Only Choordination mentions it (grep: no other tool's HTML or strings has "beta").
Fix: a `title` and visually-hidden text "Still being tested: tell us what breaks". Show the same tag next to the tool title in each Beta tool's header (a shared `.beta-badge` in page.css). Rename "Alpha" to "Early" or "Test".
SITEWIDE.

**H-10 · P3 · Hub · all · desktop**
The hero is small for a landing page: `.hub-name` is 40px (hub.css:45) with an 18px tagline, while the flagship card names are 37.8px (1.8 × 21). The page H1 and the card names compete.
Fix: hub-name `clamp(40px, 5vw, 56px)`, or take the flagship names down to 32px.
PER-PAGE.

**H-11 · P3 · Hub · all · all**
fitCards (hub.js:32-45) shrinks every card name to whatever fits the longest word. One long translated name ("Accordatore per strumenti", "Afinador de instrumentos") makes all names smaller in that language and at that width. At 375 in it/es, names stayed at 19px with no problem, but tablets (601-860, 3 columns) are where it bites. This was not measured there.
Fix: let names wrap at word boundaries (`overflow-wrap: normal; hyphens: auto` with `lang`) instead of shrinking them all together, or cap the shrink at 0.85×.
PER-PAGE.

**H-12 · P3 · Hub · all · all**
About window: the shared modal.js `open()` focuses the first focusable element, here the "open-source" link in the middle of the paragraph (modal.js:36-37). After a keyboard open, a focus ring lands in the body text.
Fix: focus the dialog itself (it already has `tabindex="-1"`) or the heading when the first control sits inside running text. Add an option `initialFocus` to `createModalManager`.
SITEWIDE (modal.js).

**Patreon ask on the hub: good.** A footer link, a full-width coral button inside About, and a FAQ line. No popup (hub.js:3 deliberately). Nothing to fix. The coral `--color-patreon` sits oddly on Retrosnap's peach and Retro's green, but that is an intentional brand exception.

##### Legal (/privacy/, /terms/)

**L-01 · P2 · Privacy / Terms · all · all languages**
The date isn't localised: "Ultimo aggiornamento: 2026-11-24" (legal.js:52 inserts the raw ISO string).
Fix: `new Date(updated).toLocaleDateString(look.lang, { day:'numeric', month:'long', year:'numeric' })`.
PER-PAGE (legal).

**L-02 · P2 · Privacy / Terms · all · phone**
Weak hierarchy: section h2 is 20px (legal.css:6) against a 21px page h1. The h2 ignores `--title-weight`, `--title-transform` and `--title-spacing`, so in Retro and Y2K the headings don't match every other title. The Italian privacy page is 4263 px tall (861 words) with no contents list.
Fix: h2 at 17-18px with the title tokens. Add a short "On this page" list of anchor links under the date. The h2s already exist; give them ids.
PER-PAGE.

Strengths: plain-language legal text ("In breve" summary first). The owner's details are filled in, so no `[placeholder]` shows. Reading width is good (760px max).

##### Shared design system

**S-01 · P1 · shared/ui · all**
**There is no type scale.** Font sizes are hard-coded px in every file:
- shared/ui alone uses 11 sizes (12 13 14 15 16 17 19 21 22 24 28).
- Across all tool CSS there are 27 distinct values: 9, 10, 11, 12, 13, 13.5, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 26, 28, 30, 32, 34, 38, 40, 52, 64 px, plus em sizes.
- Visible computed sizes per tool at 390: Vocal Tuner 3, Pitch Detector 4, Instrument Tuner 5, Chordigits 7, Ear Trainer 8, Harmony Trainer 8, Jam Machine 9, Piano 9 (fractional: 11.67, 15.1, 20.9), Metronome 10, Intervle 10.
- Steps one pixel apart (13/14/15, 16/17/18, 21/22/23/24) can't be told apart and read as drift rather than hierarchy.

Fix: add `--text-xs 12 / --text-sm 14 / --text-md 16 / --text-lg 19 / --text-xl 24 / --text-2xl 32 / --text-display clamp(…)` on `body` in page.css next to `--space-*`. Migrate page.css first: footer 12, labels 15→14 or 16, modal h2 21→24, title 24/21. Then tools as they are touched. Allow tool-specific display sizes (note names, BPM digits) only through `--text-display`.
SITEWIDE.

**S-02 · P2 · shared/ui · all**
The spacing scale exists (page.css:67) but nothing enforces it.
- Shared files themselves use off-scale values: `.btn` padding `10px 20px`, `.mic-msg` `10px 14px 10px 42px`, `.close-btn` `4px 8px`, `.select-selected` `10px 36px 10px 14px`, `.select-items` `padding:4px; margin-top:6px`.
- course-path.css: `gap:18px`, `margin-top:30px`, `14px`, `44px`.
- camera-look.css: `gap:6px`, `margin:6px 0`.
- hub.css: card padding `20px` and `32px`, beta badge `14px`.

Fix: map them to tokens (20→`--space-5` 24 or `--space-4` 16, 6→8, 14→12 or 16, 18→16, 30→32). Document the "optical exceptions" (the warning-icon gutter) as named tokens.
SITEWIDE.

**S-03 · P2 · shared/ui · all**
No motion tokens. Durations and curves are typed by hand:
- 0.08s, 0.15s and 0.2s with `ease-out` in page.css and select.css.
- `cubic-bezier(0.23,1,0.32,1)` three times (page.css:255, select.css:34, hub.css:25).
- 0.4s for the body colour change.
- Tools add 0.1s, 0.18s, 0.3s, 0.35s, 0.4s and 0.5s.

Fix: `--ease-out: cubic-bezier(0.23,1,0.32,1); --dur-press: 80ms; --dur-fast: 150ms; --dur-base: 200ms;`. One reduced-motion rule in page.css can then set them to 0 for transform motion.
SITEWIDE.

**S-04 · P2 · shared/ui · all themes**
Hard-coded colours outside themes.css break the "colours only through variables" rule:
- page.css:94 `rgb(14,16,14)` (Retro frame), :167/:171/:172 `rgba(0,0,0,.45/.55)` scrim and shadows, :157/:158 slider thumb shadow, :226 `rgba(75,48,0,…)` (Snap shadow).
- select.css:30 shadow `rgba(0,0,0,.55)`.
- hub.css:21, :127, :144, :146 (Snap shadow repeated).
- choordination/index.html:65 and chordigits.css:52 `rgba(42,6,16,.9)` (a Rouge colour typed twice).
- choordination:259 `rgba(255,66,77,…)` (Patreon colour typed rather than `--color-patreon`).
- piano.css: three black shadows. jam-machine.css: one.

The Snap and Rouge values duplicate theme colours, so a palette change would miss them.
Fix: add `--shadow-color` (per theme: black for dark themes, `rgba(75,48,0,…)` for Snap, the Pink border for Pink) and `--scrim` to themes.css. Use `color-mix(in srgb, var(--color-patreon) 40%, transparent)` for the glow.
SITEWIDE.

**S-05 · P2 · shared/ui · Pink, Snap (light themes)**
The modal scrim is black in every theme: `.centered-modal` box-shadow `0 0 0 100vmax rgba(0,0,0,.45)` (page.css:167) and `.modal-overlay` `rgba(0,0,0,.55)` (:171). themes.css already defines a themed `--bg-overlay` (Pink `rgba(247,215,236,.92)`, Snap `rgba(239,210,141,.92)`) that page.css never uses for windows. On the light themes a muddy grey veil darkens a peach or pink page.
Fix: use `color-mix(in srgb, var(--bg-page) 70%, transparent)` or a new `--scrim` per theme for both.
SITEWIDE.

**S-06 · P2 · shared/ui · all**
Segmented controls are not in the design system. The same control is written separately in:
- instrument-tuner.css:104-114
- ear-trainer.css:20-27 (`.tabs`) and :170-177 (`.seg`)
- harmony-trainer.css:148-154
- intervle.css:34-40 (a different look: a gapped track with pill tabs, 40px tall, below 44)
- pitch-training and piano have their own `.seg`

Ear Trainer's Course/Practice is a joined bordered bar. Intervle's Easy/Medium/Hard is a floating pill track. Both are `role="tab"`.
Fix: move `.seg` (joined, `aria-pressed`) and `.tabs` (`aria-selected`) into page.css with 44px min height, one focus style and one pressed style. Delete the five copies.
SITEWIDE.

**S-07 · P2 · shared/ui · all**
Focus styles drift:
- page.css:146 `2px` with `offset 3px`.
- select.css:26 offset `2px`.
- .range offset 6px.
- hub.css:129 `3px` (tool-card).
- course-path.css:72 on the note head with `--color-primary`, not `--color-right`.
- intervle offset 3px, ear-trainer offset 2px.
- `.lang-menu` offset −2px.

In Monochrome, `--color-right` is #d9d9d9 on white buttons such as `.btn-primary` (white): the ring disappears where it touches the button edge.
Fix: `--focus-ring: 2px solid var(--color-right); --focus-offset: 3px` on body, used everywhere. For bw, give the ring a dark inner halo (`box-shadow: 0 0 0 2px var(--bg-page)`) so it shows on white fills.
SITEWIDE.

**S-08 · Strength + P3 · shared/ui · .mic-msg**
The warning component (page.css:241-250) is good: tinted box, drawn mark, left-aligned, max 30em.
Gaps:
- `border-radius: 12px` is hard-coded rather than `var(--radius-control)`, so Rouge's blade corners and Pink's pills aren't followed. Only bw is patched (:250).
- There is one severity only (`--color-bad`). Advisory notes ("Use headphones") have no lighter variant, so tools use plain hint text or misuse it.
- In Monochrome `--color-bad` is #9a9a9a, so the "problem" box looks disabled rather than urgent.

Fix: `border-radius: var(--radius-control)` (capped with `min(…, 14px)` for Pink). Add a `.note-msg` variant using `--color-right`. For bw, use a white 2px border and a bold mark.
SITEWIDE.

**S-09 · P3 · shared/ui · all**
Reduced motion is mostly handled:
- page.css:263-271, select.css:40-42, hub.css:205-207, camera-look.css:34.
- ear-trainer, metronome, bpm, intervle, jam, harmony and choordination all have blocks.

Gaps:
- course-path.css:56 and :82-83 (the note head grows 1.15× on hover and 0.88× on press, with no reduced-motion block).
- chordigits.css:72-74 (`.title-btn` grows 1.03× on hover, no block anywhere in chordigits.css).
- page.css:143 Patreon `scale(1.03)` on hover is not in the reduced-motion block.
- piano.css:111 ring fade is opacity only, which is fine.

Fix: add those selectors to the reduced-motion blocks.
SITEWIDE (small).

**S-10 · P3 · shared/ui · themes.css**
- The header comment (themes.css:3-4) and the `:root` block say Liquid Glass is the default, but the product default is Rouge (page.js:111, `body data-theme="rouge"` in the HTML). Liquid only shows if JS and the inline script both fail. The comment misleads the next person.
- `--color-warn-*` is missing in Y2K and BW, which fall back to the Liquid values. That is fine for Y2K, but BW gets yellow-to-red warnings in a black-and-white theme.

Fix: correct the comment. Give BW a grey-to-white warn ramp, or say the fallback is intended.
SITEWIDE.

**S-11 · P2 · Theme quality**
1. **Rouge (default):** the strongest. Literata against Epilogue and asymmetric blade corners make a real identity. `--color-primary` #c52233 on #580c1f is a low-contrast fill (it reads as tinted, not lit), so the primary button only stands out through its text.
2. **Retrosnap:** distinct, warm, photographic. Navy titles on peach work.
3. **Retro CRT:** convincing. Everything uppercase mono makes long Spanish and Italian strings tiring (Spanish About window: 18 lines of mono).
4. **Soft Pink:** cohesive, with pill controls. The 2px borders on everything get heavy in dense windows.
5. **Monochrome:** good poster feel. The weak spots are focus rings (S-07), the grey "bad" colour (S-08) and `--color-good` = white, so right and wrong answers differ only by fill, not by any glyph.
6. **Y2K:** passable but generic: cyan and pink neon on navy with Rajdhani caps is the stock "cyber" look. It needs one owned motif (chrome gradient title, star sparkles, bubble buttons) to justify itself.
7. **Liquid Glass:** the weakest. It is generic glassmorphism with nothing about music in it, and `--color-left` is white, so selected segments are white blocks. Either give it a signature (refraction edge highlights, a specular top border on panels) or retire it now that Rouge is the default.

PER-THEME, SITEWIDE.

**S-12 · P3 · shared/ui · windows**
- Window headers and h2 sizes differ: modal h2 is 21px (page.css:178), the support-card h2 24px (:174), Chordigits' "How to play" h2 17px.
- Settings in every tool puts Theme and Language (hub-wide, rarely changed) first, above the tool's own settings. Harmony Trainer: Theme, Language, Sound, Start over. Jam: Theme, Language, Count-in. Chordigits: Theme, Language, then 16 tool and camera rows in a scrolling window.

Fix: tool settings first, then a divider, then "Look: Theme | Language" (the `.pair` row) last. In Chordigits, move "Camera picture" (5 sliders) behind a disclosure.
SITEWIDE.

##### Cross-tool consistency (shared chrome, 390x844, Rouge and Snap)

| Tool | Title size / case | Header order | Primary action (label @ y) | Notes |
|---|---|---|---|---|
| Choordination | 32px, own layout | n/a (portrait: rotate wall) | Start 184×42 | own chrome by design |
| Chordigits | 28px **UPPERCASE** in every theme (chordigits.css:76) | **About(title) · Home · Record · Help · Settings**, icons **36px** | Start the camera | turns the interface sideways in portrait |
| Piano | 21px | turns the interface sideways; actions in a side rail | n/a | footer links "scrub-link" 43px |
| Metronome | 21px | Home · About · Settings | Start @423 (mid) | panels |
| Vocal Tuner | 21px | same | Start listening @735 (bottom) | |
| Instrument Tuner | **20.5px** (shrinks to fit) | same | Start listening @735 | |
| Pitch Detector | 21px | same | Start listening @735 | |
| Pitch Training | 21px | same | Start @737 | |
| Ear Trainer | 21px | same | sticky Continue @776 | course bar |
| Harmony Trainer | 21px | same | sticky Continue @776 | course bar |
| BPM & Key Finder | 21px | same | Choose a song @143 (top) | |
| Intervle | 21px | same | Play @334 | tabs 40px tall |
| Jam Machine | 21px | same | Play @520 | key − / + 40×40; **`<title>` "Jam Machine" with no description, og or canonical** |

**C-01 · P2 · Chordigits · all themes**
The header breaks the shared pattern:
- Home is second, after a title button.
- The title is forced uppercase with 0.08em tracking, overriding `--title-transform` (Rouge, Snap, Pink and BW titles are sentence case everywhere else).
- Icon buttons shrink to 36×36 in compact mode (chordigits.css:145-146).

Fix: Home first; title follows the theme tokens (keep the size); icon buttons stay 44 (shrink the gap, not the target).
PER-TOOL.

**C-02 · P2 · All mic tools**
The primary action moves around: bottom-docked (tuners, Pitch Training, course tools), mid-panel (Metronome, Jam, Intervle), top (BPM). Labels: Start, Start listening, Play, Continue, Choose a song.
Fix: rule for "a tool that listens or plays continuously": a docked bottom bar using the tuners' pattern, label "Start" or "Start listening" with the mic icon, "Stop" while running. Metronome and Jam can keep inline Play next to their tempo, but the button should be the same `.btn-primary` size (they already are; only the position differs). Write this down in page.css's header comment.
SITEWIDE (rule), PER-TOOL (Metronome, Jam, Intervle).

**C-03 · P2 · Intervle, Jam Machine**
Targets below 44px:
- Intervle `.tab` min-height 40 (intervle.css:36).
- Jam `#key-down` / `#key-up` 40×40.

Fix: min-height 44, or `.round-btn` (48).
PER-TOOL.

**C-04 · P2 · Jam Machine**
The head is missing the description, og, canonical and theme-color metadata that every other tool has (jam-machine/index.html:1-30 has 2 such tags; Metronome and Harmony have 14). Its tab title is just "Jam Machine" and not "… | Open Music Tools". It is in sitemap.xml, so search engines get a bare page.
Fix: copy the head block pattern from metronome/index.html and add it to shared/ui/seo.js.
PER-TOOL.

**C-05 · P2 · Choordination, Chordigits, Piano · phone portrait**
Three ways to handle landscape-only tools:
- Choordination blocks with a rotate wall (H-03).
- Chordigits and Piano turn their own interface 90°, so the header reads sideways and the home button sits at the bottom-right edge.

Fix: pick one. Turning the interface works even with rotation locked; if Choordination can't, its wall needs an exit. Either way the Home button should keep a predictable place.
SITEWIDE (rule).

**C-06 · P3 · Loading text**
Wording drifts: "Loading sounds…" (jam-machine/strings.js:47) vs "Loading the sounds…" (harmony, chordigits) vs "Loading the piano sound…" (ear, intervle) vs "Loading the piano…" (pitch-detector) vs "Getting ready to listen…" (bpm). Load-failure texts also differ ("didn't load" vs "couldn't load").
Fix: two shared strings in shared/ui/strings.js: `loadingSounds`, `loadFailedSounds` ("…Check your connection, then press {action} again.").
SITEWIDE.

**C-07 · P3 · Footer**
Mostly the same (Support on Patreon · Privacy · Terms · Designed by @drephie, 12px). Two exceptions:
- Chordigits uses 11px.
- Piano uses its own `scrub-link` markup with tap areas 43×45 and 43×55.

Fix: shared `.tool-footer` everywhere.
PER-TOOL.

**C-08 · Strength · Settings and About windows**
The structure is the same everywhere: h2, ×, rows, and the About text with Patreon last. The h2 is 21px in all but Chordigits. Start/Stop wording ("Start", "Start listening", "Stop") is consistent in all three languages. The house-made home, info and gear icons are identical across the 11 standard tools.

##### Hard-coded colours and motion by tool (scan)

Counts are non-variable colour literals in CSS; keyframes are listed with whether reduced motion covers them.
- choordination: 14 colours (some Rouge-specific); keyframes covered.
- chordigits: 5 colours; transitions with **no** reduced-motion block.
- piano: 4 colours; 1 keyframe (opacity, fine).
- jam: 1 colour; bpm: `#000` once.
- All others: 0 colours. Metronome, ear, bpm, intervle, jam and harmony: reduced motion covered.
- Vocal Tuner, Instrument Tuner, Pitch Detector, Pitch Training: transitions only, no keyframes, so no reduced-motion block is needed beyond page.css.

---

#### Strengths (keep)

**Hub**
- The phone grouped list (one sheet with dividers and chevrons) is well made in every theme. In Snap and Pink the shadows are dropped so the stacked list reads as one sheet (hub.css:194-199).
- Planned tools are dashed, not links, and quieter, which is honest.
- No popup on the hub. FAQ answers are short and plain.

**Shared system**
- Theme tokens cover more than colour: fonts, corners, title case and spacing, frames, piano keys, good/bad/star states. A theme changes the character, not just a palette.
- The modal manager and closeOnBackdrop (swallows the tap underneath) are careful. The `.mic-msg` box looks right.
- Comments explain *why*, so the next person can extend it.

**Legal**
- A plain-language summary comes first, and the owner's details are in.

#### What I could not check
- Sound (Claude can't hear).
- Real mic and camera permission flows. The browser pane blocks capture, so I only saw Chordigits' "couldn't use your camera" state, which looked right: the warning box plus "Play without the camera" and "Retry".
- Exact colours during theme changes: other reviewers changed the shared theme and language in localStorage mid-run, and the hidden pane froze transitions.
- One possible problem I couldn't confirm: in Retro the hub's About window seemed to let page text show through (`--bg-select` alpha 0.97 plus a glow). Check it on a real device.
- Tablet width (601-860) on the hub and fitCards shrinking there.
- Real iOS Safari behaviour (safe areas, 100dvh).
- Hub at desktop width in only 1 theme (Snap); phone in all 7.

#### Provocative questions
1. If the person behind this is a singer and vocal coach, why are the first two things a phone visitor sees camera tools for counting chords on your fingers in Roman numerals? What would the hub look like if it opened with "What do you want to do today: sing in tune, train your ear, play along?"
2. Do you need seven themes, or four great ones? Liquid Glass and Y2K cost upkeep (fonts, contrast checks, frame CSS) and look like templates. Could you use that time for a type scale and a shared segmented control?
3. Vocal Tuner, Pitch Detector and Pitch Training overlap from a beginner's point of view. Should they be one "Sing" tool with three modes, so the hub has one obvious place for singers?
4. Every tool's Settings opens with Theme and Language, things you set once for the whole site. What would Settings feel like if it showed only what this tool does differently?
5. "Beta" and "Alpha" are on the hub but nowhere inside the tools. Who are the labels for: the visitor deciding whether to trust a tool, or the maker? If it's the visitor, what should they do differently with a Beta tool?

---

### A2: microphone and camera tools (design review)

Scope: /vocal-tuner/, /instrument-tuner/, /pitch-detector/, /pitch-training/, /harmony-trainer/, /bpm-key-finder/ (file drop, tab capture, YouTube), /chordigits/, /choordination/.
Method: built-in browser, own tab, 390x844 / 375x667 / 667x375 / 844x390 / 1280x800. getUserMedia mocked: NotAllowedError, NotFoundError, a silent MediaStream (listening, no sound), a never-resolving promise (waiting for permission). getDisplayMedia mocked: refused, and shared with no audio track. Themes switched through each tool's own theme select with localStorage writes stubbed in my tab (other reviewers were changing the shared look key, so `dataset.theme` alone gave stale canvases and mid-transition frames; findings below come only from settled frames).

#### Group scores (Nielsen, 0-4)

| # | Heuristic | Score | Why |
|---|---|---|---|
| 1 | Visibility of system status | 2 | Listening state with no sound gives no level/"can't hear you" cue in 5 of 6 mic tools. Pitch Training/Harmony hide *why* the mic failed until the run ends. Chordigits loading is one line; Choordination has a step list. |
| 2 | Match with real world | 3 | Plain wording, cents explained. But "Meet / Practise / Mix", "webcam", and browser-specific "Share tab audio" leak in. |
| 3 | User control and freedom | 3 | Stop/Cancel everywhere, no-camera fallbacks. Choordination boot screen has no way home and no settings. |
| 4 | Consistency and standards | 1 | Each tool shows mic/camera errors in a different place and style (6 patterns). Copy for the same "blocked" state differs. Portrait handling differs between the two camera tools. Mic sensitivity exists in 3 tools but not the 2 tuners. |
| 5 | Error prevention | 2 | No line before the browser prompt in any tool. Chordigits asks for camera + microphone on page load with no tap. |
| 6 | Recognition rather than recall | 3 | Start button always visible. The error text names the button to press, but Harmony's names one that doesn't exist. |
| 7 | Flexibility and efficiency | 3 | File drop, tab, YouTube, mic in BPM. Keyboard/touch fallbacks in Choordination. |
| 8 | Aesthetic and minimalist | 3 | Calm, clean first screens in all themes. The Harmony About is a wall of text. |
| 9 | Help users recover from errors | 2 | The tuners are good. Wrong advice for "no device" in BPM, Chordigits and Choordination. Wrong button name in Harmony. BPM's generic "try another file" after mic listening. |
| 10 | Help and documentation | 3 | About/How to play present everywhere. Phone-centric fix text ("Tap…") on desktop. |
| | **Total** | **25/40** | Decent. Consistency is the weak spot. |

Cognitive load: 2 failures (inconsistent pattern across tools; Pitch Training's first screen shows 5 decisions before Start: exercise, voice, start note, speed, Start). Moderate.

#### Personas

**Beginner singer (Dana, first time, phone, no theory).** Opens Vocal Tuner: the sphere says "Tap to start, then sing". Good. Taps Start, and iOS shows the mic prompt with no warning. If she taps Don't Allow, the error box explains aA > Website Settings. Good. If she allows but the phone mic is muted or the case covers it, the screen says "Sing a note" forever with no meter, and she assumes she is singing "nothing". In Pitch Training with a blocked mic she sings all 11 rounds, sees "Round done (no microphone: not scored)" each time, and only learns why at the very end. In Harmony she hits the voice finder, is blocked, and is told to "tap Again", but the button says "Listen again". In Harmony the course path uses "Meet / Practise / Mix" with no explanation.

**Phone-only user (Sam, portrait, Android Chrome).** Chordigits asks for camera **and** microphone the moment the page loads, with the UI drawn sideways. Choordination instead blocks portrait with "Rotate your device". Two camera tools, two opposite rules. With no camera (old tablet): Chordigits and Choordination tell him to "set the camera to Allow", which is not the problem. BPM tells him "This browser can't do that" when he has no mic.

**Impatient power user (Alex, desktop).** BPM tab capture and drop work well. Error text says "Tap…" and "(on an iPhone…)" on desktop. No Chrome/Firefox/Safari desktop wording.

#### Cross-tool comparison

##### Mic tools: start / waiting / denied / no device / listening-silent

| Tool | Start control | Error placement & style | Denied copy | No-device copy | Silent listening |
|---|---|---|---|---|---|
| Vocal Tuner | "Start listening" btn-primary 260px, bottom | `.mic-msg` box above button (bottom) | tuner text (aA…, tap Start listening) | correct | "Sing a note", no level meter |
| Instrument Tuner | same, 260px | `.mic-msg` box above button; strings shrink | same | correct | "Play…" no meter |
| Pitch Detector | same label, **240px** | `.mic-msg` at **top**, replaces prompt | same | correct | "Sing a note"; level meter only inside Settings |
| Pitch Training | "▶ Start" 240px (plays first) | `.status.msg` mid-screen, **only after the whole run** | same | correct | level only in Settings |
| Harmony Trainer | full-width sticky "▶ Start" + subtitle | voice finder: **plain text, no box**; lesson: status | names a button "Again" that is "Listen again" | names "Again" | level only in Settings |
| BPM & Key | "Listen with the microphone", secondary outline | **amber `.notice`, centred, no icon** | different wording ("Allow it in the browser's settings…") | **wrong: "This browser can't do that"** | has live level bar (good) |

Verdict: the three live tools (vocal, instrument, pitch detector) share one pattern but put the box in different places. The other three each invent their own.

##### Camera tools

| | Chordigits | Choordination |
|---|---|---|
| First run | Auto-requests camera **and mic** on load (chordigits.js:640) | Welcome card, waits for "Start the camera" tap |
| Portrait phone | Rotates the whole UI 90° | Blocks with "Rotate your device" |
| Loading | One status line ("Loading hand tracking…") | Step checklist ("Loading audio engine...", "Please allow webcam access.") |
| Error | `.mic-msg` box in a card; primary "Play without the camera" first, Retry second | Full screen: big brand, h2 + paragraph, no icon; **Retry first**, fallback second |
| No camera | Same "set the camera to Allow" text | Same "set the camera to Allow" text |
| Way home / settings before start | Yes (home, help, settings) | No (brand only) |

#### Findings

##### A2-01 P1: "No device" gives the wrong fix in BPM, Chordigits and Choordination
- Tools: bpm-key-finder, chordigits, choordination. All themes and languages, all sizes.
- Evidence: NotFoundError in BPM shows "This browser can't do that. Choose a file instead." because shared/analysis.js:109 maps `NotFoundError` to `'unsupported'`. Chordigits (chordigits.js:249 → `errCamera`) and Choordination (index.html:1728/1834 → `errCameraBody`) show "set the camera to Allow, then press Retry" for every failure, including no camera, camera in use by another app (NotReadableError), and an insecure context.
- Fix: in analysis.js:109 map NotFoundError to a new `'no-mic'` reason. In BPM add `noMic: "No microphone was found. Connect one, then try again."` (en/es/it). In both camera tools branch on `err.name`: NotAllowedError → current text; NotFoundError → "No camera was found…"; NotReadableError → "Another app is using the camera. Close it, then press Retry." Better: one shared `mediaErrorKey(err, 'camera'|'mic')` helper next to `pitchError` in shared/pitch.js:117 that all three call.
- SITEWIDE (shared helper) plus PER-TOOL strings.

##### A2-02 P1: Pitch Training and Harmony hide the mic problem until the run ends
- Tools: pitch-training (pitch-training.js:262-264, 308, 386), harmony-trainer (same pattern, harmony-trainer.js:599). All themes and sizes.
- Evidence: with the mic denied, Start plays the exercise. Every round says "Round done (no microphone: not scored)". The reason and the fix (`errDenied`) appear only after all 11 rounds, minutes later. A beginner keeps singing, thinking they are being scored.
- Fix: keep playing (good idea), but show the reason at once as a compact `.mic-msg` under the status: "No microphone: playing along without scoring. [How to allow it]". Keep the full fix text at the end. In code, set `errorKey = micErr` in the catch, and render it as `sub` while `run` exists instead of waiting for `stopRun`.
- PER-TOOL (x2).

##### A2-03 P1: No "is the mic hearing anything?" cue while listening
- Tools: vocal-tuner, instrument-tuner, pitch-detector, pitch-training, harmony-trainer. BPM is the exception (it has a live level bar).
- Evidence: with a silent stream, Vocal Tuner and Pitch Detector say "Sing a note" indefinitely. The `#level` meter exists but sits only inside Settings (pitch-detector/index.html:116, pitch-training/index.html:160, harmony-trainer/index.html:270). The tuners have no meter or sensitivity setting at all. A muted mic, a wrong input or a covered phone mic is indistinguishable from "you're not singing".
- Fix: (a) after about 6 s of listening with peak level under the noise floor, swap the prompt to a shared string: "Can't hear anything yet. Sing a little louder, or check the microphone isn't muted." (b) Show a thin live level line under the prompt during listening (reuse `.level` from Settings). Put both in a shared helper (shared/pitch.js already owns the stream).
- SITEWIDE.

##### A2-04 P1: Mic and camera errors look and sit differently in every tool
- Evidence: see the comparison tables above. `.mic-msg` (page.css:241) is used by Vocal/Instrument (bottom), Pitch Detector (top) and Chordigits (in a card). Pitch Training uses `.status.msg`. Harmony's voice finder uses plain `#find-result` text (harmony-trainer.js:324, no `.mic-msg` toggle). BPM uses an amber centred `.notice` with no icon (bpm-key-finder.css:13). Choordination uses a full-screen h2 + paragraph (index.html:1659). The copy also differs: tuners say "Tap the icon next to the web address…", BPM says "Allow it in the browser's settings for this site…".
- Fix: one rule. A blocking device problem is always `.mic-msg`, placed directly above the button that retries. Harmony: add `out.classList.toggle('mic-msg', !!found?.key?.startsWith('err'))` at harmony-trainer.js:324. BPM: render mic/tab errors with `.mic-msg` (keep the amber `.notice` for "nothing found"). Choordination: wrap `.error-body` in `.mic-msg` styling. Move `errDenied / errNoMic / errUnsupported / errBusy / errEnded / errInsecure` into shared/ui/strings.js with a `{button}` placeholder. They are duplicated today in 5 tool strings files and 5 `ERROR_KEYS` copies (vocal-tuner.js:25, instrument-tuner.js:26, pitch-detector.js:28, pitch-training.js:33, harmony-trainer.js:37).
- SITEWIDE.

##### A2-05 P1: Chordigits asks for camera and microphone on page load, with no tap or framing
- Tool: chordigits, all sizes.
- Evidence: chordigits.js:640 `startCamera()` runs on load, and lines 244-245 request `{video, audio}`. The first thing a visitor sees is a browser prompt for camera **and microphone**. The page says only "Allow the camera to play with your hands." (strings.js:27), with no mention of the mic. If the person allows the camera but refuses the mic, line 252 asks for the mic again (a second prompt on some browsers). Choordination waits for a tap but also bundles the mic silently (index.html:1752).
- Fix: show a first-run card like Choordination's (one line on what happens, a "Start the camera" primary, and a "Play without the camera" secondary). Ask for the camera only. Ask for the mic only when "Record my voice" is switched on (chordigits.js:485 already does this). Same in Choordination: drop `audio` from initCamera and ask when recording with voice starts. If the bundle stays, say so: "Your browser will ask for the camera and microphone (the mic is only for recording your voice)."
- PER-TOOL (x2).

##### A2-06 P2: The two camera tools disagree on portrait phones
- Evidence: Chordigits rotates the stage 90° (chordigits.css:19-28, chordigits.js:358-377), so a portrait user reads every word sideways with no hint to turn. Choordination shows a "Rotate your device" overlay and blocks.
- Fix: pick one. The cheaper and clearer choice is Chordigits' rotated stage plus a one-time toast "Turn your phone sideways", reusing Choordination's rotate icon. Or move Chordigits to Choordination's overlay. Document the choice in CLAUDE.md.
- PER-TOOL.

##### A2-07 P2: Harmony voice finder names a button that doesn't exist
- Tool: harmony-trainer, en/es/it.
- Evidence: denied → "…set the microphone to Allow, then tap Again." (strings.js:82, 188, 294; also errNoMic 83/189/295). The button reads "Listen again" / "Escuchar otra vez" / "Ascolta di nuovo" (strings.js:30/136/242). The text is also plain, not a `.mic-msg` box.
- Fix: use a `{button}` placeholder filled with the visible label (`t('findAgain')` here, `t('again')` in lessons). Apply `.mic-msg` (see A2-04).
- PER-TOOL.

##### A2-08 P2: No line before the permission prompt in any mic tool
- Evidence: the Vocal, Instrument and Pitch Detector idle text is "Tap to start, then sing/play". Pitch Training says "Tap Start, listen, then sing it back". The OS prompt then arrives unannounced. Only BPM's card and Harmony's voice finder mention privacy.
- Fix: one shared line under every Start (small, muted, shown only until permission is granted, using `navigator.permissions.query({name:'microphone'})` where supported): "Your browser will ask for the microphone. The sound stays on this device." Add it to shared/ui/strings.js.
- SITEWIDE.

##### A2-09 P2: Beta/Alpha status only shows on the hub
- Evidence: index.html:86, 93, 109-153 badge Choordination and Chordigits (Beta), Pitch Training and Harmony (Beta), and BPM (Alpha). None of these tool pages shows it. A visitor arriving from search doesn't know BPM is Alpha.
- Fix: a small `.beta-badge` next to the tool title in the header (shared page.css class, already styled for the hub). For Alpha, add one line in About: "Alpha: results can be off; tell us on Instagram".
- SITEWIDE.

##### A2-10 P2: Error fix text is phone-only
- Evidence: every denied string starts "Tap the icon next to the web address (on an iPhone: aA…)". On desktop (seen at 1280 in Chordigits) it still says "Tap". Chrome on iPhone doesn't use aA. Firefox/Safari desktop have no "Share tab audio" checkbox, and BPM's tabDenied/tabNoAudio say "tick Share tab audio" (bpm strings.js:45-46).
- Fix: pick the string by platform (`matchMedia('(pointer: coarse)')` plus an iOS check): desktop "Click the camera/mic icon in the address bar, choose Allow"; iPhone Safari "aA > Website Settings"; iPhone Chrome "⋯ > Settings > Site settings"; Android "the icon left of the address". For the tab button, only offer it when `canListenToTab()` (bpm-key-finder.js:417) is true, and word the hint "Share the tab's sound" generically.
- SITEWIDE (shared strings).

##### A2-11 P2: Choordination boot screen has no way home and no settings
- Evidence: the boot modal (index.html:632-640) shows only the brand and "Start the camera". There is no home, no language/theme, and no "play without camera" until the camera fails. Chordigits shows home/help/settings at all times.
- Fix: add the shared home icon-btn top-left and a secondary "Play without the camera" (touch on phone, keyboard on desktop) inside the boot card.
- PER-TOOL.

##### A2-12 P2: Loading states differ between the camera tools; Choordination copy is off-system
- Evidence: Choordination uses "Loading audio engine...", "Please allow webcam access." (index.html:890-891): three dots not "…", "webcam" not "camera", "audio engine" jargon. Chordigits uses "Loading hand tracking…" with no progress or steps.
- Fix: one copy set in both: "Loading the sounds…", "Loading hand tracking…", "Allow the camera to play with your hands." (Chordigits strings.js:27) and the same in es/it. Give Chordigits the same 3-step list (sounds, hand tracking, camera) using the Choordination step component, or both a single line. Pick one.
- PER-TOOL (x2).

##### A2-13 P2: BPM mic path ends in the "try another file" error
- Evidence: listening 30 s to a silent stream ended in "Something went wrong while listening. Try again, or try another file." (bpm strings.js:43). For a mic session, "another file" is wrong. A truly silent real mic may instead hit `nothingFound` (I could not verify with a real mic).
- Fix: split `failed` into `failedFile` and `failedListen` ("Something went wrong while listening. Try again, a little closer to the sound.").
- PER-TOOL.

##### A2-14 P2: Harmony course CTA renders as an empty red bar until JS runs, and stays empty if a module fails
- Evidence: on a reset connection (server overloaded by parallel runs) the page showed a 358x58 red bar with no label and nothing else. Console: "An unknown error occurred when fetching the script."
- Fix: give `#course-next` a static label in HTML (`data-i18n="start"` → "Start") and a `<noscript>`/onerror fallback line "Couldn't load. Refresh the page." in the shared page shell.
- PER-TOOL (pattern is SITEWIDE-worthy).

##### A2-15 P2: Instrument Tuner's strings collapse when the error box shows at 375
- Evidence: es, 375x667: the 5-line error box pushes the string area from about 430px to about 170px tall, and the string labels jump up (layout shift). Same at 390 en (strings move up about 100px).
- Fix: show the mic error in the prompt slot at the top (where "Tap to start, then play" sits, like Pitch Detector), or overlay it on the string area. That also aligns placement with A2-04.
- PER-TOOL.

##### A2-16 P3: Start button widths and labels drift
- Evidence: Vocal/Instrument listen-btn 260px. Pitch Detector and Pitch Training 240px. Harmony full width 358px with subtitle. BPM's mic button is a secondary outline labelled "Listen with the microphone". Radius is the same token.
- Fix: one `--listen-btn-w` (e.g. min(280px, 100%)) in page.css for the single-primary layout. Harmony can keep its course CTA.
- SITEWIDE.

##### A2-17 P3: `.seg` segmented control duplicated in 4 tool CSS files; its press scale ignores reduced motion
- Evidence: vocal-tuner.css:79-86, instrument-tuner.css:~104-110, pitch-detector.css:~70, pitch-training.css:~90 each define `.seg button:active { transform: scale(0.97) }`. page.css:264 reduced-motion only neutralises `.btn/.icon-btn/.round-btn`.
- Fix: move `.seg` to shared/ui/page.css and add `.seg button:active { transform:none }` in the reduced-motion block. Canvas motion (ball.js:40, strings-view.js:59, chordigits wave :386) already respects reduce. Good.
- SITEWIDE.

##### A2-18 P3: Harmony vocabulary and About length
- Evidence: the course path labels "Meet / Practise / Mix" (it "Scopri / Esercitati / Mescola") are unexplained. The About in it at 375 is about 4 screens of prose.
- Fix: one muted line under the first unit: "Meet: hear it. Practise: sing it. Mix: all together." Trim About to 3 short paragraphs and move the course explanation into the first lesson.
- PER-TOOL.

##### A2-19 P3: BPM drop state is only a dashed outline; old error stays visible
- Evidence: on dragover, `.pick.dropping` adds an outline (bpm-key-finder.css:20). The card text doesn't change, and a stale tab error stayed visible underneath.
- Fix: on `.dropping`, hide `.notice` and swap the hint to "Drop the song here".
- PER-TOOL.

##### A2-20 P3: Chordigits "Play without the camera" wraps to two lines at 1280 while Retry has room
- Fix: let the error-card actions use `flex: 1 1 auto` / min-width:max-content, or stack them.
- PER-TOOL.

#### Strengths
- Vocal Tuner: calm first screen with one clear action, sphere tappable to start (vocal-tuner.js:295), and a cents explanation in Settings.
- Instrument Tuner: tuning picker up top, strings shown before start so beginners see what will happen, and the same mic-msg as Vocal Tuner.
- Pitch Detector: graph and piano visible before start, so it is obvious what to expect. The error box takes the prompt's place cleanly.
- Pitch Training: shows the exercise notes before Start. The "plays anyway without mic" fallback is kind (just tell them sooner).
- Harmony Trainer: excellent "Before we start" (voice type with finder, headphones explained in plain words). Course path with clear progress.
- BPM & Key: best device flow in the group. Clear source choices, privacy line up front, live level bar, 30 s progress with early "Done" and Cancel, specific tab errors.
- Chordigits: always-visible home/help/settings, and a no-camera fallback as the primary on failure.
- Choordination: friendly welcome with 3 chunked rules, a loading checklist, and the fallback (touch/keyboard) as the primary button on camera failure.
- All 7 themes at 390: no horizontal overflow, no touch target under 40px outside the footer, and the error box readable in every theme (checked settled frames for Vocal Tuner; the overflow sweep was clean for Vocal, Instrument, Pitch Detector and Pitch Training).

#### Could not check
- Real permission prompts and real audio or video (the browser pane blocks capture; I can't hear). MediaPipe/Essentia real load times and their failure screens (models were never reached with a mocked denial).
- Real iOS/Android behaviour (prompt wording, aA menu, Chrome iOS).
- Choordination IS_MOBILE path: at 844x390 emulation it offered "Continue with keyboard mode" (index.html:769 detection may be UA-based; on a real phone it should say touch). Unverified.
- A full lesson in Harmony with the mic denied (code read only, harmony-trainer.js:599).
- Every theme screenshot for every tool: the shared look key was being changed by parallel reviewers, so I relied on numeric sweeps plus settled screenshots for a subset (Vocal: all 7; Pitch Detector: retro it; Instrument: rouge es; BPM: rouge, retro, y2k es; Harmony: snap it; Choordination: rouge, snap it; Chordigits: rouge, snap es).

---

### A3: Play & Practice tools design review (Piano, Metronome, Ear Trainer, Intervle, Jam Machine)

Reviewer: Assessment A3. Method: built-in browser tab at 390x844, 375x667, 844x390 (landscape phone) and 1280x800, all 7 themes at 390 for Piano / Metronome / Jam Machine (Ear Trainer and Intervle seen in rouge, liquid, snap, retro, pink), es + it at 375 (snap, retro), JS measurement of targets, overflow, computed colours, source read with grep. Repo untouched.

Note on the test setup: the theme in localStorage was being switched by other reviewers during my run (shared profile), so a few screenshots came out in snap when I had set rouge. Findings below are verified per theme by computed style where it mattered.

Personas used: Jordan (a beginner music learner, no theory), Casey (phone-only, one hand, gets interrupted), Sam (keyboard / screen reader / colour), Riley (stress tester).

---

#### Nielsen heuristics, this group overall (0-4)

| # | Heuristic | Score | Why |
|---|---|---|---|
| 1 | Visibility of system status | 3 | Good right/wrong feedback, progress bars, loading lines. Gaps: the ↺ retry round shows a full bar, a tap on a locked lesson does nothing, and the Jam .omt error is a 2.5 s toast away from the window. |
| 2 | Match with the real world | 3 | Plain wording ("Tap a dot: strong, normal or silent", half steps under interval names). Jargon leaks in Jam (IV/V/vi, 4/4 3/4 6/8, sus4, ♭VII) and in Intervle Hard (fine for Hard). |
| 3 | User control and freedom | 2 | Clear exits (× in lessons, Back, Esc). But a Jam Machine reload or tab discard **loses the whole jam**: chords, locks, sections. |
| 4 | Consistency and standards | 2 | `.seg` is defined 5 times with different backgrounds, text colours and heights. Tabs come in 3 visual patterns. Note-names order is flipped in Piano. Booleans use a switch in Jam but an On/Off seg in Ear Trainer. Two flame colours and three meanings of the flame. |
| 5 | Error prevention | 3 | Lessons can't be skipped, "Pick at least 2" works, Start over asks first. |
| 6 | Recognition rather than recall | 3 | Labels on most controls. But Advanced hides behind "100 BPM ⌄", Copy result is icon only, and the Intervle streak is a bare "🔥0". |
| 7 | Flexibility and efficiency | 3 | Keyboard shortcuts in all games (number keys, Space, Enter, typed answers in Intervle). Drag to reorder chords. |
| 8 | Aesthetic and minimalist | 3 | Calm, themed, strong typographic number displays. Some dead space (question card, Practice tab). Two identical tab bars stacked. |
| 9 | Error recovery | 2 | Piano / Jam / Intervle "load failed" lines are good. Bad .omt: "This file isn't a Jam Machine file." with no next step, gone in 2.5 s. |
| 10 | Help and documentation | 3 | Rich About windows with keyboard help, Learn cards in the course, one-line mode hints in Piano. The Jam lock hint says "Right-click" on phones. |

**Total: 27/40.** Solid. The weak spots are consistency (H4) and Jam Machine's lost state (H3).

Cognitive load checklist (whole group): 3 fails. Minimal choices: 12 interval tiles in Intervle Easy, and Jam with Advanced open. Hierarchy: two equal tab bars in Ear Trainer Practice. Working memory: the Intervle failed state gives no next step. Moderate.

---

#### Findings

Format: ID · severity · tool · theme / lang / size · evidence · fix · scope.

##### P1

**A3-01 · P1 · Jam Machine · all themes / all languages / all sizes: the jam is not saved; a reload, or a phone discarding the tab, loses everything**
Evidence: I built 18 bars and Verse/Chorus sections, then reloaded, and got a new random jam (a different key and chords on every reload across 7 themes). `jam-machine/jam-machine.js:51`: `save()` stores only style, instrument, kit, parts, countIn, advOpen and solfege. `jam` (`:63`) is never written. Casey switches to the camera app, iOS kills the tab, and the locked chords are gone. This is the only way to keep work besides .omt.
Fix: save `{key, newKey, bpm, meter, sections, cur}` with `saveSettings('jam-machine.jam.v1', …)` on every `render()` (it is already serialisable: `toFile()`), and restore it at start. Keep "New chords" as the way to get a fresh jam.
Scope: PER-TOOL.

**A3-02 · P1 · Jam Machine + Metronome · rouge+snap / en / 844x390 landscape and Jam at 390 with many bars: the main action (Play / Start) is below the fold**
Evidence: Metronome at 844x390: Start top = 486 px of a 390 px viewport (the giant BPM fills the screen; the `max-width:600px` phone rules don't apply). Jam at 844x390: Play top = 442. Jam at 390x844 with 18 bars: Play at y = 1625, so to start or stop playback you scroll past every bar. Ear Trainer already solved this with a sticky Continue (`course-next`, `position: sticky`).
Fix: (a) Jam: make `.actions` (`jam-machine/jam-machine.css:177`) `position: sticky; bottom: calc(8px + env(safe-area-inset-bottom))` with the panel background, on phones and short screens. (b) Metronome: add `@media (max-height: 500px)` in `metronome/metronome.css` with a 2-column compact layout (dots + BPM on the left, slider + Tap/Start on the right; bpm-input `clamp(40px, 14dvh, 72px)`), the way Piano's `body.compact` does.
Scope: PER-TOOL (one pattern: a "sticky primary action on short screens" helper could go into shared/ui/page.css as `.sticky-actions`).

**A3-03 · P1 · Ear Trainer (and Harmony Trainer) · rouge, pink, snap, retro / any / any: unearned stars are solid filled stars in a strong colour, so 1 star reads as 3**
Evidence: the lesson-done screen after 3/8 right showed one gold star and two equally solid stars, the middle (biggest) one unearned. Computed: rouge earned `rgb(245,196,81)` vs unearned `rgb(217,169,174)` (close lightness). snap `#ff7700` vs `rgb(74,93,107)` (unearned is darker and stronger than earned). pink `rgb(255,179,0)` vs `rgb(138,47,111)`. Meaning is carried by hue only (Sam), and the beginner (Jordan) can't tell how they did. `ear-trainer/ear-trainer.css:15-16`, `harmony-trainer/harmony-trainer.css:15-16` (duplicated rule).
Fix: unearned = outline only: `.star:not(.on) { color: transparent; stroke: var(--color-text-inactive); stroke-width: 1.5; opacity: .6 }` (or `opacity: .25`). Move `.star` and `.star.on` into `shared/ui/course-path.css` so both trainers share one rule. Also give the done text the count ("1 of 3 stars").
Scope: SITEWIDE (two tools, shared course-path.css).

**A3-04 · P1 · Ear Trainer · all themes / all languages / phone: the Course/Practice tab bar jumps ~255 px when you switch tab**
Evidence: Course tab: tabs top = 93 px. Practice tab: the same tabs at top = 348 px, because `.ear` is `justify-content: center` (`ear-trainer/ear-trainer.css:11`) and the Practice content is short. The thumb that just tapped "Practice" now has to find "Course" in a different place. The same centring makes the quiz card float mid-screen with the header gone.
Fix: `body[data-screen="home"] .ear { justify-content: flex-start; }` (keep centring for quiz / done / learn only). Give the practice panel a min-height or an intro line so the screen isn't empty.
Scope: PER-TOOL.

##### P2

**A3-05 · P2 · cross-tool · all: the segmented control is defined 5 times and drifts**
Evidence: `.seg` / `.seg button` in `piano/piano.css:69-79`, `ear-trainer/ear-trainer.css:170-176`, `intervle/intervle.css:121-127`, `jam-machine/jam-machine.css:78-81`, `harmony-trainer/harmony-trainer.css:148-154`. Differences: Jam unselected = `background: transparent; color: var(--color-text); font-weight 700; padding 0 4px` vs everyone else `var(--color-panel)` / `var(--color-btn-text)` / 600. Height: Piano `height:44px`, Harmony `min-height:42px` (below 44), others `min-height:44px`. Pink-theme override exists only in Piano and Jam. Press scale exists in Piano, Ear, Intervle and Jam, but not in Harmony.
Fix: move one `.seg` (44 px, panel background, btn-text, 600, `:active` scale 0.97, pink override, focus ring) into `shared/ui/page.css` and delete the 5 copies. Keep only size modifiers (`.seg.compact`).
Scope: SITEWIDE.

**A3-06 · P2 · cross-tool · all: three different "tabs" for the same idea**
Evidence: Ear Trainer `.tabs` = joined, bordered strip, 44 px, 600 weight, `--color-btn-text` (`ear-trainer.css:20-27`). Intervle `.tabs` = pill-in-track (gap 4 px, padding 4 px, no border), **40 px** tall (`intervle.css:34-40`, measured 114x40), 700 weight, inactive `--color-text-inactive`. Jam sections = separate pills plus a dashed "+" (`.sec`). On top of that, Ear Trainer's Practice screen stacks two identical tab bars (Course/Practice over Intervals/Chords/Scale steps), so the hierarchy is flat.
Fix: one shared `.tabs` in page.css, 44 px minimum. In Ear Trainer make the second level visually lighter (an underline or a chip style, or the same pill-in-track Intervle uses) so the levels read as parent and child.
Scope: SITEWIDE.

**A3-07 · P2 · cross-tool · Settings: the same note-names switch is in the opposite order in Piano**
Evidence: Piano settings: "C D E | Do Re Mi". Ear Trainer, Intervle, Jam: "Do Re Mi | C D E" (index.html settings markup). Muscle memory makes users tap the wrong one when moving between tools.
Fix: one order everywhere (suggest "C D E | Do Re Mi", or the user's language default first, but the same in all tools). Edit `piano/index.html`, or better the other three.
Scope: SITEWIDE.

**A3-08 · P2 · cross-tool · Settings: on/off settings use two different controls**
Evidence: Jam "Count-in" is a `.switch` toggle. Ear Trainer "The course (Beta)" and "Sounds for right and wrong" are On/Off segs. Piano "Names on the keys" is a Show/Hide seg.
Fix: pick one boolean control (the On/Off seg already dominates) and use it for Count-in.
Scope: SITEWIDE.

**A3-09 · P2 · cross-tool · the flame means three things and comes in two colours**
Evidence: Ear Trainer course "Streak: 0 / Day 1!" = days in a row (`course-path.css:14`, `--color-star`). Ear Trainer Streak game "🔥 2" = right answers in a row (`ear-trainer.css:14`, warn orange mix). Intervle "🔥 0" = days solved in a row for this mode, with no visible word (label only in aria, `intervle.js:243`). Harmony uses the course-path one. Jordan sees "🔥0" next to "#28" in Intervle and can't tell what it counts.
Fix: keep the flame for "days in a row" only, coloured `--color-star` everywhere. Give the streak game a different icon (a lightning bolt, or "2 in a row" text). Show a visible word in Intervle ("0 days"), as Ear Trainer's "Streak: 0" does.
Scope: SITEWIDE.

**A3-10 · P2 · cross-tool · wrong-answer feedback looks different in the two quiz tools**
Evidence: Ear Trainer wrong pick = filled `--color-bad` button with an × mark plus a shake (`ear-trainer.css:115`, `.shake`). Intervle wrong pick = opacity 0.32 plus strikethrough, no colour, no motion (`intervle.css:89`). Feedback headlines also differ: Ear "✓ Right!" / "× Not quite" in the UI font. Intervle "Not quite: Minor 2nd" in the display serif font.
Fix: a shared `.answer.good/.bad` look in page.css (bad = `--color-bad` outline + × mark + 0.5 opacity; good = `--color-good` fill + ✓). The same headline style. Reduced motion already drops the shake.
Scope: SITEWIDE.

**A3-11 · P2 · Ear Trainer · all / en / phone: the retry round shows a full bar and a tiny "↺"**
Evidence: after 8/8 with mistakes, the bar is 100 % green and the counter becomes "↺" (`ear-trainer.js:366`), while more questions keep coming. With wrong guesses this went 12+ rounds. A beginner thinks the lesson is broken.
Fix: replace "↺" with words, "Fix 2 more" (count the remaining misses), and show the bar's missing part in `--color-bad` striped. Add a one-line toast the first time: "Now the ones you missed."
Scope: PER-TOOL (Harmony Trainer's course may share it).

**A3-12 · P2 · Ear Trainer (course path, shared course-path) · all: a tap on a locked lesson does nothing**
Evidence: `button.note.locked` gets `cursor: default` and nothing else (`shared/ui/course-path.css:61`). The click gave no screen change, no message, no motion. Jordan taps "Chords" and assumes the app is frozen.
Fix: on a locked tap, show a short hint near the note: "Finish 'Higher or lower · Practise' first" (a small `aria-live` line), plus a 2 px nudge (no nudge with reduced motion). Add `aria-disabled="true"`.
Scope: SITEWIDE (course-path.js serves Ear and Harmony).

**A3-13 · P2 · Ear Trainer (Patreon prompt, shared page.js) · any / phone: the support window covers the lesson-done celebration**
Evidence: after finishing a lesson (more than 45 s of use), the "Support the Ear Trainer" window opened 3 s later right over the stars, before I'd seen them. `createSupportPrompt` (`shared/ui/page.js:142-183`) only treats quiz/learn as busy (`ear-trainer.js:946`), so the done screen counts as a "natural pause".
Fix: count `screen === 'done'` as busy in Ear Trainer and Harmony, so the prompt waits until they are back on the path. Or in page.js require that the user has navigated since the last "ended".
Scope: SITEWIDE (the rule is per tool; the pattern is shared).

**A3-14 · P2 · Intervle · all / en / 390: a finished mode has no next step, and "Copy result" is a hidden icon**
Evidence: after "Out of tries" on Easy the screen ends. No "Try Medium →", no share. The copy button (`#copy-btn`, two-squares icon) appears only when all 3 modes are done (`intervle.js:240`), as an unlabeled icon in the top line. When it appears, the date wraps to "Friday, December / 4" at 390 (`.day-date`, `intervle.css:21`). The "Copied!" toast sits under the calendar button and overlaps the Hard tab (`.copied`, `intervle.css:30`).
Fix: under the result add a primary "Next: Medium" button (or "Come back tomorrow" when all are done) and a labelled "Copy result" secondary button there. Keep the icon optional. `white-space: nowrap` on `.day-date` with a short date format (`{weekday: 'short', month: 'short', day: 'numeric'}`).
Scope: PER-TOOL.

**A3-15 · P2 · Jam Machine · all / en / phone: the chord window says "Right-click a chord to lock it" on a phone**
Evidence: `jam-machine/strings.js:32` `dragHint` is one string for every pointer. On touch there's no right-click (and the hold is used for drag).
Fix: two strings, `dragHintTouch: "Locked chords stay when you press New chords. Hold a chord, then drag it to move it."`, picked with `matchMedia('(pointer: coarse)')` (Piano already does this, `piano.js:507`). Add es/it.
Scope: PER-TOOL.

**A3-16 · P2 · Jam Machine · all / phone: Advanced is hidden behind "100 BPM ⌄", and the key − / + are 40 px**
Evidence: `#adv-btn` is labelled with the tempo, so nothing says "more options" (aria "100 BPM. Advanced" only for screen readers). `.transpose .round-btn { width: 40px; height: 40px }` (`jam-machine.css:48`), measured 40x40, below the 44 px rule. Neither − nor + says what it changes ("Key down a half step" is aria only).
Fix: label the button "Tempo & more ⌄" (or a visible "Advanced" word after the BPM). Use 44 px buttons and drop the duplicate `.transpose .round-btn` rule (line 47/48). A tiny "Key" caption above "A♭ major".
Scope: PER-TOOL.

**A3-17 · P2 · Jam Machine · all / phone: the .omt open error is a 2.5 s toast away from where the user is looking**
Evidence: with the "Copy, save or open" window open, a bad file shows "This file isn't a Jam Machine file." as a toast in the sheet head behind or over the window edge (`jam-machine.js:724-727, 765`). It vanishes after 2.5 s and gives no next step.
Fix: show the error inside the file window as the shared `.mic-msg` error box: "This file isn't a Jam Machine file. Pick a .omt file you saved from Jam Machine." Keep it until the next action.
Scope: PER-TOOL.

**A3-18 · P2 · Metronome · all / phone: beat dots shrink to 38 px at 7-12 beats**
Evidence: `.beat-dots.two-rows .beat-dot { max-width: 38px }` (`metronome/metronome.css:84`). Measured 38x38 with 4 px gaps at 12 beats. They are the "tap a dot: strong, normal or silent" control.
Fix: 6 per row × 44 px + 4 px gaps = 284 px fits at 320. Use `max-width: 44px` and `gap: 6px`.
Scope: PER-TOOL.

**A3-19 · P2 · Intervle + Ear Trainer · all / landscape 844x390: Play and the answers don't fit together**
Evidence: Intervle at 844x390: Play at 250, last tile bottom at 476, so you scroll between hearing and answering. Ear Trainer quiz in landscape auto-scrolls so the × and progress bar are off the top (scrollY 152).
Fix: a `@media (max-height: 500px)` compact layout: the question line and Play in one row, tiles in 4-6 columns, smaller day line. Ear: a progress row inline with the question.
Scope: PER-TOOL (twice).

**A3-20 · P2 · Ear Trainer · all / phone: the question card has ~140 px of dead space under the answers**
Evidence: in the quiz at 390x844, the card ends at y ≈ 600 while the answers end at y ≈ 452. The space is reserved for the feedback (`.feedback { min-height: 76px }` plus Next). It reads as unfinished, and the answer buttons sit above the thumb zone.
Fix: place the answers at the bottom of the card (`margin-top: auto`) so they land in the thumb zone and the feedback appears above them. Or reserve less height.
Scope: PER-TOOL (Harmony check too).

##### P3

**A3-21 · P3 · Jam Machine · `<title>` is just "Jam Machine"**: not localized, and it doesn't follow the "… – Free … | Open Music Tools" pattern the other tools use (`jam-machine/index.html:6`). Fix: same pattern plus i18n title. PER-TOOL.

**A3-22 · P3 · Piano / Ear Trainer · loading line has no `role="status"`**: `piano/index.html:94`, `ear-trainer/index.html:131` (Intervle and Jam have it). Screen readers don't hear "Loading the piano sound…". SITEWIDE (consistency).

**A3-23 · P3 · Ear Trainer · "Practice" tab vs "Practise" step**: British noun and verb, correct but it looks like a typo to most beginners (and the es/it versions are one word). Use "Practice" for both, or rename the step "Drill". PER-TOOL.

**A3-24 · P3 · Ear Trainer · Streak game over: "2 right. New best!"**: the new record sits in body text under "Game over". Celebrate it (star colour, its own line, a burst). The "Game over" framing is harsh for beginners: "Nice run!". PER-TOOL.

**A3-25 · P3 · Intervle · Hard prompt "B ♭ ."**: the drawn flat leaves a space before the full stop (`askHard` with `{note}`). Tighten the `.acc` margin, or end the sentence without the dot after a note name. PER-TOOL.

**A3-26 · P3 · Metronome · "100%" twice on the volume row**: the readout says 100 % and the 100 % mark label under the thumb repeats it (`metronome/index.html:126`). Label the mark "normal". PER-TOOL.

**A3-27 · P3 · Metronome · panels nearly touch (6 px) on phones while 85 px of empty space sits above**: `.met { gap: 6px }` (`metronome.css:72`) with `align-content: center`. Use 12 px (the spacing scale). PER-TOOL.

**A3-28 · P3 · reduced motion gaps**: Intervle `.answer:active scale(.95)`, `.past-row:hover translateY` and Jam `:active scale(.97)` stay on under `prefers-reduced-motion` (page.css removes press scale only for .btn/.icon-btn/.round-btn). The Piano mode-hint slides 6 px. Extend the page.css reduce block to `:is(.seg button, .tab, .answer, .chip, .sec, .choice):active { transform: none }`. SITEWIDE.

**A3-29 · P3 · Intervle Past games**: the three circles per day have no legend (Easy / Medium / Hard). A header row "E M H" would fix it. PER-TOOL.

---

#### Strengths (keep these)

**Piano**
- The sideways stage on an upright phone (`body.turned`) gives 68 px wide keys (282 px long) and still respects the safe areas. Clever for orientation-locked phones.
- The mode hint is a timed bubble that never catches taps (`pointer-events: none`). Loading and failure lines exist and are reused across tools.
- Desktop really uses the width (3+ octaves, scrub bar). Landscape compact puts everything in one 44 px bar.

**Metronome**
- Fits 375x667 in every theme and language without scrolling. A clear Start / Tap pair. "Andante: at a walking pace" teaches tempo words for free.
- Desktop uses a 2-column layout (main and settings), not a lonely column.
- The beat dots double as the accent editor, with a plain-language hint.

**Ear Trainer**
- The course path drawn as notes on a staff, with Meet / Practise / Mix lyrics, is charming and on-brand. Targets are 110x96.
- Feedback teaches ("Higher: the second note went up · C♯4 → C♯5"), marks the right answer when you were wrong, and the sticky Continue keeps the main action in the thumb zone.
- Reduced motion is handled the most thoroughly of the group (glow, stars, burst, shake, pop all off).

**Intervle**
- Half-step counts under every interval name are a great beginner bridge. The tries meter and the ✓/× marks on the mode tabs are glanceable.
- The typed answer box on desktop is a real power-user path. Hard's chord grid keeps 44 px targets even in retro + Italian at 375.

**Jam Machine**
- Big chord cards (175x100) with beat bars. Drawn sharps and flats look right in every theme. The desktop sidebar layout uses the space well.
- The chord window groups "Chords that fit" before "More chords", which is good progressive disclosure.
- Clear Copy / Save / Open window with an honest on-device note.

#### Cross-tool consistency summary

| Component | Piano | Metronome | Ear Trainer | Intervle | Jam | Harmony |
|---|---|---|---|---|---|---|
| Segmented | own .seg, 44 fixed, panel bg | n/a | own, 44, panel | own, 44, panel | own, 44, **transparent, text colour, 700** | own, **42** |
| Tabs | n/a | n/a | joined strip 44 | **pill track 40** | **section pills** | n/a |
| −/+ stepper | round 44 | round 44 | n/a | n/a | round 44, **key 40** | **joined box stepper** |
| Note-names order | **C D E first** | n/a | Do Re Mi first | Do Re Mi first | Do Re Mi first | n/a |
| Boolean setting | Show/Hide seg | n/a | On/Off seg | n/a | **switch** | seg |
| Wrong answer | n/a | n/a | red fill + × + shake | **strike + dim** | n/a | red + shake |
| Flame | n/a | n/a | course: star colour (days); game: orange (in a row) | orange (days per mode, no label) | n/a | star colour (days) |
| Stars | n/a | n/a | solid unearned | n/a | n/a | solid unearned |
| Toast | n/a | n/a | n/a | .copied | .toast (same CSS, copied) | n/a |
| Loading role=status | no | n/a | no | yes | yes | n/a |

#### Could not check
- Sound itself, and real sample-loading timing (I couldn't throttle the network in the pane). The loading lines were checked in markup and JS only.
- Real touch drag (long-press reorder in Jam) and true reduced-motion rendering. Reduced motion was checked from CSS and JS.
- Harmony Trainer beyond its CSS and settings markup (other reviewer's scope).
- Screen-reader announcement order (I read aria attributes only).
- Today's Intervle puzzle is now marked lost in the preview profile, and some Ear Trainer progress exists there.

---

### Assessment B — Impeccable detector evidence (Open Music Tools)

Repo read-only; nothing changed. Raw JSON: /private/tmp/claude-501/s/894417771647/scratchpad/assess/detect/
(source.json, url-<page>-<viewport>.json, status.txt).

#### What ran
- Source scan: `impeccable detect --json index.html hub privacy terms legal <14 tools> shared/ui` -> exit 2, 98 findings.
  hub/ and legal/ hold only CSS/JS (no HTML): accepted, nothing attributed to them directly. shared/ui CSS accepted
  (not rejected); its rules surface as `line 0` findings on every page that links it.
- URL scans: 16 pages x {390x844, 1280x800} + {/, /piano/, /metronome/}?lang=it at 375x667 = 35 scans, all exit 2, 141 findings.
- Failure + fix: first loop used `timeout`, absent on macOS (exit 127 every scan). Removed it, rerun clean (~3 s per scan).
- Live-server overlay NOT run (read-only).

#### Key context discovered
- Default theme is **rouge** (`<body data-theme="rouge">` on every page; page.js falls back to 'rouge').
  Source scan judges CSS for ALL themes (y2k, retro, liquid...); URL scan only sees rouge.
- radial-halo message names `#1d3346` (the Liquid Glass `:root` value, themes.css:59) even on rouge pages. Computed body
  background on /metronome/ is rouge's `radial-gradient(#74121d -> transparent), radial-gradient(#2a0610 ...)` on #580c1f
  (themes.css:300). So the halo exists, the reported colour is stale.

#### Counts
Source (98): dark-glow 47, repeating-stripes-gradient 16, radial-halo 15, bounce-easing 8, low-contrast 7, side-tab 2,
skipped-heading 1, shape-assembled-illustration 1, marquee 1.
URL (141): side-tab 37, radial-halo 33, undersized-ui-text 28, straggler 15, line-length 13, low-contrast 4, dark-glow 4,
gray-on-color 2, nested-cards 2, unbalanced-heading 2, repeating-stripes-gradient 1.

#### Findings and verdicts

##### Sitewide (shared/ui, hub, legal)
| Rule | Where | Verdict |
|---|---|---|
| dark-glow #ff424d "on dark page/background" (x2 per page, ~30) | `.btn.patreon-btn` shared/ui/page.css:134 (`0 6px 18px -6px` patreon 60%); HTML lines e.g. index.html:232, piano/index.html:170,179, metronome:162,171 etc. are the Patreon links in About/Support modals | FALSE POSITIVE: Patreon brand colour, offset drop shadow (not zero-offset halo), lives in hidden modals |
| radial-halo (every page, both viewports, 15 src + 33 URL) | themes.css:59 (liquid) / themes.css:300 (rouge default) | DELIBERATE THEME LIGHTING, soft FP. Rouge is a tonal wine-on-wine vignette, low chroma; colour in message is wrong (stale :root). Flag only if critique wants flatter ground |
| repeating-stripes-gradient (line 0, every page, 16 src) | themes.css:276 `--crt-scanline` (retro theme) and course-path.css:36 (staff lines) | FALSE POSITIVE: CRT scanlines in opt-in Retro theme; staff lines are music notation |
| low-contrast :hover 4.46:1 #fff4f1 on #cc3e4c | page.css:142 `.btn-primary:hover` color-mix(primary 86%, text) in rouge; surfaced at chordigits:75, choordination:639, ear-trainer:95, bpm-key-finder:60, harmony-trainer:91 | REAL, marginal (0.04 under AA). One-line fix in page.css hover mix |
| line-length ~87-92 ch (privacy x6, terms x5 @1280) | legal/legal.css:4,8 `.legal-main` 760px at 16px | REAL minor: cap measure ~65-70ch |
| line-length ~97 ch (home @1280) | hub/hub.css:54-55 `.hub-about` 44em at 15px | REAL minor |
| straggler (privacy x7, terms x3) | legal/legal.css:8 p/li have no `text-wrap: pretty` (hub has it) | REAL minor |
| unbalanced-heading privacy/terms h2 #6 @390 | legal/legal.css:6 no `text-wrap: balance` | REAL minor |
| dark-glow #2a0610 zero-offset on #theme-frame (choordination, chordigits, both vp) | src choordination:373, chordigits:43; #2a0610 is rouge `--key-black` / bg-image stop; page.css:91-94 only gives theme-frame shadows in y2k/retro | LIKELY FALSE POSITIVE: inset dark vignette, not a chromatic glow; could not tie to a rouge rule in page.css (choordination/chordigits inline CSS may add it). Low priority |

##### Per tool
| Tool | Rule | Where | Verdict |
|---|---|---|---|
| piano | side-tab (2 src + 35 URL) | piano/piano.css:92 `.key.white` inset 1px right shadow | FALSE POSITIVE: key divider between white keys |
| piano | undersized-ui-text 8.7-9.7 px black-key names (28 URL, all vps incl. IT "Sol♯") | piano/piano.css:95 `font-size: clamp(9px, calc(var(--kw)*0.22), 16px)` | REAL (legibility): black-key labels sit under 11px at phone and desktop; constrained by key width, consider hiding or floor at 10-11px |
| ear-trainer, harmony-trainer | bounce-easing `cubic-bezier(0.3,1.4,0.6,1)` on width | ear-trainer.css:86, harmony-trainer.css:24 (elements ear-trainer/index.html:117, harmony-trainer/index.html:108,124,140) | REAL: overshoot on a progress bar's width (also animates layout) |
| ear-trainer, harmony-trainer | bounce-easing `cubic-bezier(0.3,1.6,0.5,1)` star-in | ear-trainer.css:146, harmony-trainer.css:127 | JUDGEMENT: celebratory star pop; overshoot defensible, keep short |
| harmony-trainer | low-contrast `.note.next .lyric` #c52233 (rouge primary as text) @1280 | shared/ui/course-path.css:67 | REAL; detector's 1.1:1 is wrong (sampled staff gradient) but real ratio is ~2.5:1 on #580c1f / ~2.9:1 on #3d0815. Same rule in ear-trainer course path |
| harmony-trainer | low-contrast `.next-what` 4.2:1 #f6d5d5 on #c52233 @1280 | course-path.css:78 (13px, opacity .85) | REAL minor |
| harmony-trainer | repeating-stripes on body @1280 | course-path.css:36 staff | FALSE POSITIVE (staff lines) |
| bpm-key-finder | low-contrast + gray-on-color placeholder #757575 on #3d0815 (both vps) | #yt-input; no `::placeholder` rule in shared/ui or bpm-key-finder.css | REAL: UA-default grey placeholder, 3.7:1; theme it |
| bpm-key-finder | marquee `.progress.waiting` infinite | bpm-key-finder.css:34-35 | FALSE POSITIVE: indeterminate progress; reduced-motion stop exists at :120 |
| bpm-key-finder | straggler `p.pick-tip` "recording." | both vps | REAL minor (text-wrap: pretty) |
| choordination | low-contrast white on #ff424d 3.4:1 | choordination/index.html:675 `.patreon-glow-btn` (css :258) | REAL a11y but brand-constrained (Patreon's own coral/white) |
| choordination | dark-glow #ff424d `.patreon-glow-btn` | index.html:258-259 `0 4px 20px rgba(255,66,77,..)`, hover 30px | REAL tell (only true coloured glow on the site), on Patreon nag; brand-driven |
| choordination | dark-glow text-shadow `.cb-name` | index.html:275 `0 0 14px color-left 60%` (element :690) | JUDGEMENT: chord name over live camera; glow aids legibility; rouge-red halo is a glow tell though |
| choordination | low-contrast rotate h2 #c52233 on #300712 3.1:1 | index.html:707 / css :291 | FALSE POSITIVE: UA-size bold h2 = large text, 3:1 threshold met (barely) |
| choordination | skipped-heading h1 -> h3 Settings | index.html:364 (visually-hidden h1), :390 h3 | REAL minor a11y: modal titles mix h2/h3 |
| choordination | shape-assembled-illustration 512px SVG | index.html:1608 `LOGO_SVG` | FALSE POSITIVE: the app's logo mark |
| choordination | layout generally | own layout, not shared shell | not flagged by URL scan beyond theme-frame |
| chordigits | nested-cards #start-msg @390 | chordigits/index.html:73, page.css:241 `.mic-msg` | FALSE POSITIVE: error callout inside panel, not a card |
| chordigits | straggler #start-msg @390 | same | REAL minor |
| jam-machine | nested-cards `.seg.kit-seg` @1280 | mixer panel segmented control | FALSE POSITIVE: segmented control |
| vocal-tuner | dark-glow text-shadow #580c1f | vocal-tuner.css:29,41 `0 0 18px var(--bg-page)` (els index.html:57-58) | FALSE POSITIVE: knockout shadow in page colour for legibility over graph |
| all tool pages | dark-glow Patreon (lines ~120-300 in each index.html) | see sitewide | FALSE POSITIVE |

##### Clean in URL scans (only the sitewide radial-halo)
metronome, vocal-tuner, instrument-tuner, pitch-detector, pitch-training, ear-trainer, intervle; Italian runs of home/metronome
added nothing new; Italian piano only changes the label strings (Sol♯ at 9.7px).

#### Real-findings shortlist
Sitewide: primary-button hover 4.46:1 (page.css:142); legal measure ~90ch + no text-wrap pretty/balance (legal.css);
hub about measure ~97ch (hub.css:55); rouge primary #c52233 used as text on dark wine (course-path.css:67, ~2.5:1).
Per tool: piano black-key names 8.7px; ear/harmony bar-fill bounce; bpm placeholder 3.7:1; harmony next-what 4.2:1;
choordination patreon nag glow + 3.4:1 + h1->h3 skip; minor stragglers (bpm, chordigits).
