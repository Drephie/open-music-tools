/* shared/daily.js: the rules every daily game shares (Intervle, Falls Flat).
 * Pure: no DOM, no storage. Tested by tests/intervle.html and tests/falls-flat.html.
 *
 *   createDays([year, month 0-based, day]) -> { dayNumber(date), dateOf(n) }
 *     the puzzle number of a local date (1 = that first day; < 1 before it), and back
 *   TRIES                     3
 *   tryStatus(tries, answer)  'open' | 'won' | 'lost'
 *   daysInARow(today, resultOn)  the streak to show: days in a row won on their
 *     own day, up to today (or yesterday while today is still open).
 *     resultOn(n): 'won' (on its own day), 'lost' or anything else
 *   bestDaysInARow(today, resultOn)  the longest such run
 */
const DAY = 86400000;
const utc = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());   // DST-proof day count
export const createDays = (start) => ({
  dayNumber: (date) => Math.round((utc(date) - Date.UTC(...start)) / DAY) + 1,
  dateOf: (n) => new Date(start[0], start[1], start[2] + n - 1),
});

export const TRIES = 3;
export function tryStatus(tries, answer) {
  if (tries.some((a) => a === answer)) return 'won';
  return tries.length >= TRIES ? 'lost' : 'open';
}

export function daysInARow(today, resultOn) {
  let n = today, count = 0;
  if (resultOn(n) === 'lost') return 0;
  if (resultOn(n) !== 'won') n--;
  while (n >= 1 && resultOn(n) === 'won') { count++; n--; }
  return count;
}
export function bestDaysInARow(today, resultOn) {
  let best = 0, run = 0;
  for (let n = 1; n <= today; n++) { run = resultOn(n) === 'won' ? run + 1 : 0; best = Math.max(best, run); }
  return best;
}
