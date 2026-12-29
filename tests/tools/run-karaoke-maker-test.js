/* Command-line version of tests/karaoke-maker.html. Uses macOS's built-in
 * JavaScriptCore shell (no Node).
 * From the repo root:
 *
 *   /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc -m tests/tools/run-karaoke-maker-test.js
 *
 * Prints one line per check and exits non-zero on failure.
 */

import * as rules from '../../karaoke-maker/rules.js';
import * as project from '../../shared/project.js';
import { checkKaraoke } from '../karaoke-maker-cases.js';

let failed = 0;
for (const row of checkKaraoke(rules, project)) {
  print(`${row.failed ? 'FAIL' : 'pass'}  ${row.section}: ${row.checked} checked, ${row.failed} failed`);
  row.examples.forEach(e => print('      ' + e));
  if (row.failed) failed++;
}
print(failed ? `FAIL: ${failed} checks failed` : 'PASS');
if (failed) quit(1);
