/* Command-line version of tests/stringalong.html. Uses macOS's built-in
 * JavaScriptCore shell (no Node).
 * From the repo root:
 *
 *   /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc -m tests/tools/run-stringalong-test.js
 *
 * Prints one line per check and exits non-zero on failure.
 */
import * as songs from '../../stringalong/songs.js';
import * as game from '../../stringalong/game.js';
import * as daily from '../../shared/daily.js';
import { checkGame } from '../stringalong-cases.js';

let failed = 0;
for (const row of checkGame(game, songs, daily)) {
  print(`${row.failed ? 'FAIL' : 'pass'}  ${row.section}: ${row.checked} checked, ${row.failed} failed`);
  row.examples.forEach(e => print('      ' + e));
  if (row.failed) failed++;
}
print(failed ? `FAIL: ${failed} checks failed` : 'PASS');
if (failed) quit(1);
