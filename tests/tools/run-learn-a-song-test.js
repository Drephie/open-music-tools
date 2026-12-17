/* Command-line version of tests/learn-a-song.html (the rules, and the chord
 * listener on made-up tones; real piano sounds need a browser). Uses macOS's
 * built-in JavaScriptCore shell (no Node). From the repo root:
 *
 *   /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc -m tests/tools/run-learn-a-song-test.js
 *
 * Prints one line per check and exits non-zero on failure.
 */
import * as shapes from '../../learn-a-song/shapes.js';
import { CHORD_TYPES } from '../../shared/chords.js';
import { layOut } from '../../shared/bars.js';
import * as lesson from '../../learn-a-song/lesson.js';
import { checkShapes, checkLesson } from '../learn-a-song-cases.js';
import * as rules from '../../shared/chord-ear-rules.js';
import { checkEar, checkQuiet, madeUpPiano, ROOMS } from '../chord-ear-trial.js';

let failed = 0;
const rate = 44100;
const ear = () => [...checkQuiet(rules, rate), ...checkEar({ rules, piano: madeUpPiano(rate), rate, shapes, chordTypes: CHORD_TYPES, count: 10, rooms: { room: ROOMS.room } })];
for (const row of [...checkShapes(shapes, CHORD_TYPES), ...checkLesson(lesson, shapes, layOut), ...ear()]) {
  print(`${row.failed ? 'FAIL' : 'pass'}  ${row.section}: ${row.checked} checked, ${row.failed} failed`);
  row.examples.forEach((e) => print('      ' + e));
  if (row.failed) failed++;
}
print(failed ? `FAIL: ${failed} checks failed` : 'PASS');
if (failed) quit(1);
