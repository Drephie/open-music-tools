/* Runs the vocals splitter's checks in JavaScriptCore (no browser):
 *   /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc -m tests/tools/run-stems-test.js
 */
import * as rules from '../../shared/stems-rules.js';
import * as levels from '../../shared/stems-levels.js';
import { LEVELS } from '../../shared/stems-levels-data.js';
import { checkStems } from '../stems-cases.js';

const rows = checkStems(rules, levels, LEVELS);
for (const r of rows) { print(`${r.failed ? 'FAIL' : 'pass'}  ${r.name}: ${r.checked} checked, ${r.failed} failed`); r.notes.slice(0, 8).forEach((n) => print(`      ${n}`)); }
const failed = rows.some((r) => r.failed);
print(failed ? 'FAIL' : 'PASS');
if (failed) quit(1);
