/* Command-line version of tests/harmony-trainer.html. Uses macOS's built-in
 * JavaScriptCore shell (no Node). From the repo root:
 *
 *   /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc -m tests/tools/run-harmony-trainer-test.js
 *
 * Prints one line per check and exits non-zero on failure.
 */
import * as P from '../../harmony-trainer/parts.js';
import * as C from '../../harmony-trainer/course.js';
import * as S from '../../harmony-trainer/score.js';
import * as line from '../../shared/pitch-line.js';
import * as core from '../../shared/pitch-worklet.js';
import * as pitch from '../../shared/pitch.js';
import * as streak from '../../shared/streak.js';
import { checkHarmony } from '../harmony-trainer-cases.js';

let failed = 0;
for (const row of checkHarmony({ P, C, S, line, core, pitch, streak })) {
  print(`${row.failed ? 'FAIL' : 'pass'}  ${row.section}: ${row.checked} checked, ${row.failed} failed`);
  if (row.stats) print('      ' + row.stats);
  row.examples.forEach((e) => print('      ! ' + e));
  if (row.failed) failed++;
}
print(failed ? `FAIL: ${failed} checks failed` : 'PASS');
if (failed) quit(1);
