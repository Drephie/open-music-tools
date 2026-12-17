/* Runs the Vocal Splitter's checks in JavaScriptCore (no browser):
 *   /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc -m tests/tools/run-vocal-splitter-test.js
 */
import * as rules from '../../vocal-splitter/rules.js';
import { checkSplitter } from '../vocal-splitter-cases.js';

const rows = checkSplitter(rules);
for (const r of rows) { print(`${r.failed ? 'FAIL' : 'pass'}  ${r.name}: ${r.checked} checked, ${r.failed} failed`); r.notes.slice(0, 8).forEach((n) => print(`      ${n}`)); }
const failed = rows.some((r) => r.failed);
print(failed ? 'FAIL' : 'PASS');
if (failed) quit(1);
