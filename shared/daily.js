/* shared/daily.js: the rules every daily game shares (Intervle, Falls Flat, Stringalong).
 * Pure: no DOM, no storage. Tested by tests/intervle.html, tests/falls-flat.html and tests/stringalong.html.
 *
 *   createDays([year, month 0-based, day]) -> { dayNumber(date), dateOf(n) }
 *     the puzzle number of a local date (1 = that first day; < 1 before it), and back
 *   TRIES                     3
 *   tryStatus(tries, answer)  'open' | 'won' | 'lost'
 *   daysInARow(today, resultOn)  the streak to show: days in a row won on their
 *     own day, up to today (or yesterday while today is still open).
 *     resultOn(n): 'won' (on its own day), 'lost' or anything else
 *   bestDaysInARow(today, resultOn)  the longest such run
 *   mergeResults(mine, stored, isWon) -> results   two tabs of a game, one saved list:
 *     { day: { level: { a: [tries], l } } } from both. For each day and level a won
 *     game beats one that isn't, then more tries beat fewer, then `stored`. An
 *     entry is taken whole. isWon(n, mode, tries): was it won?
 *   pastResults(today, resultOn, triesOn) -> { days, counts, played }   one level's
 *     past games, for the graph in shared/ui/daily.js. triesOn(n): how many tries.
 *     days: [{ n, result, tries }] oldest first, up to today: from the first game
 *       played, and never fewer than GRAPH_DAYS (or since puzzle #1). result: 'won',
 *       'lost', 'open' (started, not finished) or 'none' (not played)
 *     counts: { 1, 2, 3, lost }  how many games were won in 1, 2 and 3 tries, or lost
 *     played: how many were finished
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

export function mergeResults(mine, stored, isWon) {
  const out = {};
  for (const n of new Set([...Object.keys(stored), ...Object.keys(mine)])) {
    const a = mine[n] || {}, b = stored[n] || {};
    for (const mode of new Set([...Object.keys(b), ...Object.keys(a)])) {
      const x = a[mode], y = b[mode];
      let best = y || x;
      if (x && y) {
        const wonX = isWon(+n, mode, x.a), wonY = isWon(+n, mode, y.a);
        if (wonX !== wonY ? wonX : x.a.length > y.a.length) best = x;
      }
      (out[n] ||= {})[mode] = best;
    }
  }
  return out;
}

export const GRAPH_DAYS = 14;
export function pastResults(today, resultOn, triesOn) {
  const counts = { 1: 0, 2: 0, 3: 0, lost: 0 }, all = [];
  let first = today;
  for (let n = 1; n <= today; n++) {
    const tries = triesOn(n), result = tries ? resultOn(n) : 'none';
    if (tries) first = Math.min(first, n);
    if (result === 'won') counts[tries]++;
    if (result === 'lost') counts.lost++;
    all.push({ n, result, tries });
  }
  const days = all.slice(Math.max(0, Math.min(first, today - GRAPH_DAYS + 1) - 1));
  return { days, counts, played: counts[1] + counts[2] + counts[3] + counts.lost };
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
