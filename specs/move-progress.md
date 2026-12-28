# Move my progress: plan

**Status:** built, 2026-12-28; not yet tried between two real devices. Drephie asked for the plan and the build in one go, so Claude chose the details; anything here can still be changed. Items marked *(Claude's pick)* were not talked about.

## What it is for

Someone practises on their phone and on their computer, or gets a new phone. Their stars come along, without an account and without our site ever receiving them.

## What it does

**Settings of every course has a "Move my progress" button.** One go moves all four courses.

1. **On the old device:** a window shows a QR code, "Send the link" ("Copy the link" on computers) and "Save as a file" (a backup).
2. **On the new device:** point the camera at the code, open the link, paste it, or open the file. The window shows what each course has here and what it would have, and asks. Nothing changes before "Add it".
3. **The two are combined.** Nothing already earned on either device is lost, and adding the same code twice changes nothing.

| What | How two devices are combined |
|---|---|
| Stars of a lesson, best scores | the higher one |
| Streak | the days of both joined when they touch or overlap (one missed day forgiven, as in the course); else the more recent one |
| Today's lessons, lesson counts | the higher one, never the sum, so adding twice can't cheat |
| Music Theory's cards | all of both |
| Voice type, daily goal, Pitch Training's settings | come along only where this device has none of its own |

**Not moved:** the questions kept for Review (each device keeps its own) *(Claude's pick: they would make the code too dense to scan, and they fill up again)*; theme, language and microphone choices, which belong to the device.

## How it stays private

The progress is inside the link, after the `#`. Browsers never send that part to a site. It leaves the address bar as soon as the page has read it. The code is drawn on the device (`shared/qr.js`, our own). No new outside address, no server.

## Limits, said plainly

- It isn't automatic: whoever switches every day does it every time.
- On iPhone a tool added to the home screen keeps its own progress, apart from Safari, and a scanned code opens in the browser. So the window also takes a pasted link.

## Not in this version

Accounts or automatic sync; the daily games' streaks; the Review questions.

## Layout

A window of its own, on the pattern of the others. Computers: two columns, "To another device" (code, buttons) and "To this device" (paste, file). Phones: one under the other. The code is black on white in every theme, so cameras read it.

## Files

`shared/progress.js` (what is packed, checked and combined; pure, tested), `shared/progress-ids.js` (every lesson's place in the code: **only ever add at the end**), `shared/qr.js`, `shared/ui/move-progress.js` and `.css`. Tests: `tests/progress.html`, also from the terminal (`run-progress-test.js`); `tests/tools/move-test.py` (two browsers, every theme and language) and `tests/tools/qr-check.swift` (macOS reads the codes back).
