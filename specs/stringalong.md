# Stringalong: spec

**Status: built in the night of 28 December 2026**, on Drephie's "completely new daily puzzle game, full creative liberty". A cabinet of six (puzzle designer, feel maker, beginner, ear teacher, habit designer, engineer) chose the idea out of twelve and agreed on the design 6 to 6. Waiting for Drephie's eyes and ears.

**One line:** a famous song hides on three small boards; draw one line through every pad so that the line sings it.

## Who it is for
Anyone with ears. No notes, no names, no reading, no theory. Unlike Intervle and Falls Flat you don't answer a question: you make the tune with your finger.

## The day
- One song a day, the same for everyone, new at midnight on the device's clock. Day #1 is 23 December 2026. Christmas songs from 18 to 26 December only.
- Three parts, each a phrase of the song: short, medium, long. A finished part opens the next one. The song's name, its composer and its year show only at the end.
- 37 songs, all in the public domain (`stringalong/songs.js`), written by hand and checked against a second, blind transcription. A song that comes back lies on a new board.

## A part
- One round pad for each note of the tune. The line starts on the glowing pad and goes to any neighbour, also diagonally; it may cross itself.
- **Listen** plays the tune, as often as wanted, never by itself. Below the board, a dash for each note, as long as the note, fills up while drawing.
- A pad is filled as high as its note. Part 1 shows this from the start; in parts 2 and 3 a pad is blank until touched, and then remembered.
- Sliding back takes pads off, for free. A pad out of reach only sounds.
- **The one rule:** when the line can go no further it sings by itself, whether it is full or stuck. That is a **take**. A wrong note plops and falls off with all that follows; the right ones stay. Right notes with pads left out: "Right notes, wrong way".
- Nothing says right or wrong while drawing: the ear decides. You can't lose.
- **Hint** goes back to the last good place and lights the next pad.
- A **heart**: the part was finished without Listen and without a hint.

## The end
The three lines sing one after the other with piano chords, and the name comes with the last chord. The board stays playable like a harp. Copy result: takes, hearts and hints, never the song's name. The **Songbook** holds every day; a finished one shows its song. Past days don't count for the streak.

## Why these rules (measured)
- Without diagonals the boards have 1 to 36 ways to fill them, and picking any pad of the right height wins more than half the time: you could solve it with the sound off. With diagonals there are 60 to over 2000 ways, and exactly one sings the tune (checked for every board by two separate solvers).
- A fixed number of tries was dropped: losing a melody halfway felt like punishment. Fewer takes is the reward.

## Not in it, on purpose
Lyrics, note names, a timer, points, sounds that say "wrong".

## Left for later (the cabinet's other ideas)
Two tunes tangled on one board (Sundays?); rings that turn until a chord sounds right; a train of notes to put in order.

## The name
"Legato" was the cabinet's favourite, but an iPhone game called Legatune (one-line puzzles) exists. Stringalong: string + sing-along, and "to string along" for the traps. It is one word in every language.
