/* Command-line version of tests/music-theory.html. Uses macOS's built-in
 * JavaScriptCore shell (no Node). From the repo root:
 *
 *   /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc -m tests/tools/run-music-theory-test.js
 *
 * Prints one line per check and exits non-zero on failure.
 */
import * as theory from '../../shared/theory.js';
import * as staff from '../../shared/ui/staff.js';
import * as C from '../../music-theory/course.js';
import { THEORY_STRINGS } from '../../music-theory/strings.js';
import { checkCourse } from '../music-theory-cases.js';

let failed = 0;
for (const row of checkCourse(C, staff, theory, THEORY_STRINGS)) {
  print(`${row.failed ? 'FAIL' : 'pass'}  ${row.section}: ${row.checked} checked, ${row.failed} failed`);
  row.examples.forEach(e => print('      ' + e));
  if (row.failed) failed++;
}
print(failed ? `FAIL: ${failed} checks failed` : 'PASS');
if (failed) quit(1);
