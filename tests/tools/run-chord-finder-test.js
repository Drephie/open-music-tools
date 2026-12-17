/* Command-line version of tests/chord-finder.html (the rules only; the real
 * songs need a browser). Uses macOS's built-in JavaScriptCore shell (no Node).
 * From the repo root:
 *
 *   /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc -m tests/tools/run-chord-finder-test.js
 *
 * Prints one line per check and exits non-zero on failure.
 */

import * as rules from '../../shared/chords.js';
import * as bars from '../../shared/bars.js';
import * as snake from '../../chord-finder/snake.js';
import * as words from '../../chord-finder/words.js';
import * as pdf from '../../chord-finder/pdf.js';
import * as syllables from '../../chord-finder/syllables.js';
import * as notes from '../../shared/cqt.js';
import * as beats from '../../shared/beat-rules.js';
import * as video from '../../chord-finder/video-song.js';
import * as project from '../../shared/project.js';
import { checkRules } from '../chord-finder-cases.js';

let failed = 0;
for (const row of checkRules(rules, notes, bars, snake, words, pdf, syllables, beats, project, video)) {
  print(`${row.failed ? 'FAIL' : 'pass'}  ${row.section}: ${row.checked} checked, ${row.failed} failed`);
  row.examples.forEach(e => print('      ' + e));
  if (row.failed) failed++;
}
print(failed ? `FAIL: ${failed} checks failed` : 'PASS');
if (failed) quit(1);
