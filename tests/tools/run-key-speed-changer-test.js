/* Command-line version of tests/key-speed-changer.html: the Key & Speed
 * Changer's rules, and its engine on made-up tones measured with the pitch
 * detector (the decoding and the page need a browser). Uses macOS's built-in
 * JavaScriptCore shell (no Node). From the repo root:
 *
 *   /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc -m tests/tools/run-key-speed-changer-test.js
 *
 * Prints one line per check and exits non-zero on failure.
 */
import * as rules from '../../key-speed-changer/rules.js';
import * as engine from '../../key-speed-changer/engine.js';
import * as pitch from '../../shared/pitch-worklet.js';
import { Mp3Encoder } from '../../shared/vendor/lamejs/lamejs.js';
import { checkRules, checkEngine } from '../key-speed-changer-cases.js';

let failed = 0;
const rows = [...await checkRules(rules, { Mp3Encoder }), ...await checkEngine(engine, pitch)];
for (const row of rows) {
  print(`${row.failed ? 'FAIL' : 'pass'}  ${row.section}: ${row.checked} checked, ${row.failed} failed`);
  row.examples.forEach((e) => print('      ' + e));
  if (row.failed) failed++;
}
print(failed ? `FAIL: ${failed} checks failed` : 'PASS');
if (failed) quit(1);
