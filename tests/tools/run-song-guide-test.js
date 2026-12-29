/* Command-line version of tests/song-guide.html. Uses macOS's built-in
 * JavaScriptCore shell (no Node).
 * From the repo root:
 *
 *   /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc -m tests/tools/run-song-guide-test.js
 *
 * Prints one line per check and exits non-zero on failure.
 */

import * as rules from '../../shared/song-guide-rules.js';
import * as theory from '../../shared/theory.js';
import * as chords from '../../shared/chords.js';
import * as bars from '../../shared/bars.js';
import * as words from '../../shared/song-words.js';
import { checkGuide } from '../song-guide-cases.js';

let failed = 0;
for (const row of checkGuide({ rules, theory, chords, bars, words })) {
  print(`${row.failed ? 'FAIL' : 'pass'}  ${row.section}: ${row.checked} checked, ${row.failed} failed`);
  row.examples.forEach(e => print('      ' + e));
  if (row.failed) failed++;
}
print(failed ? `FAIL: ${failed} checks failed` : 'PASS');
if (failed) quit(1);
