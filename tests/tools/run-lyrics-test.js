/* Command-line version of tests/lyrics.html (the rules only; the model needs a
 * browser). From the repo root:
 *
 *   /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc -m tests/tools/run-lyrics-test.js
 *
 * Prints one line per check and exits non-zero on failure.
 */
import * as L from '../../shared/lyrics-rules.js';
import { checkLyrics } from '../lyrics-cases.js';

let failed = 0;
const rows = checkLyrics(L);
for (const run of rows.later) rows.push(await run());
for (const row of rows) {
  print(`${row.failed ? 'FAIL' : 'pass'}  ${row.name}: ${row.checked} checked, ${row.failed} failed`);
  row.notes.forEach((n) => print('      ' + n));
  if (row.failed) failed++;
}
print(failed ? `FAIL: ${failed} checks failed` : 'PASS');
if (failed) quit(1);
