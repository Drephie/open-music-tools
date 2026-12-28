/* Command-line version of tests/progress.html. Uses macOS's built-in
 * JavaScriptCore shell (no Node). From the repo root:
 *
 *   /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc -m tests/tools/run-progress-test.js
 *
 * Prints one line per check and exits non-zero on failure.
 */
import * as P from '../../shared/progress.js';
import { IDS } from '../../shared/progress-ids.js';
import * as S from '../../shared/streak.js';
import * as Q from '../../shared/qr.js';
import * as music from '../../music-theory/course.js';
import * as ear from '../../ear-trainer/course.js';
import * as harmony from '../../harmony-trainer/course.js';
import { checkProgress } from '../progress-cases.js';

let failed = 0;
for (const row of checkProgress({ P, IDS, S, Q, music, ear, harmony })) {
  print(`${row.failed ? 'FAIL' : 'pass'}  ${row.section}: ${row.checked} checked, ${row.failed} failed`);
  row.examples.forEach((e) => print('      ' + e));
  if (row.failed) failed++;
}
print(failed ? `FAIL: ${failed} checks failed` : 'PASS');
if (failed) quit(1);
