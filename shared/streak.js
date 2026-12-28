/* shared/streak.js: the days of a course: the streak and the daily goal
 * (moved from ear-trainer/course.js for the Harmony Trainer; each tool keeps
 * its own streak and goal in its own settings). Pure: no DOM, no storage.
 * Tested by tests/ear-trainer.html and tests/harmony-trainer.html.
 *
 *   dayKey(date = new Date())  'YYYY-MM-DD' in local time
 *   daysBetween(a, b)          whole days from day key a to day key b
 *   recordDay(streak, today) -> the new streak { last, count, rest } after a
 *     lesson today; one missed day is forgiven once a week (rest: the day it
 *     was forgiven)
 *   streakNow(streak, today)   the count to show (0 when it has broken)
 *   addToGoal(goal, today)  -> { day, done } with one more lesson today
 *   goalToday(goal, today)     lessons done today
 *   joinStreaks(a, b, today) -> one streak from two devices: the days of both when they
 *     touch or overlap (or one missed day can be forgiven), else the more recent
 *     one; never shorter today than either alone. The same two joined again change nothing
 *   GOALS                      [1, 2, 3, 5] (2 by default)
 *   readDays(saved)  -> { streak, goal, goalSize }  saved values checked, with defaults
 */
export const GOALS = [1, 2, 3, 5];

const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayNum = (key) => { const [y, m, d] = key.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 86400000); };
export const daysBetween = (a, b) => dayNum(b) - dayNum(a);
const validDay = (k) => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k);

// streak: { last: day of the last lesson, count, rest: day a missed day was forgiven }
export function recordDay(streak, today) {
  const s = streak && validDay(streak.last) ? streak : { last: null, count: 0, rest: null };
  if (!s.last) return { last: today, count: 1, rest: null };
  const gap = daysBetween(s.last, today);
  if (gap <= 0) return { ...s };
  if (gap === 1) return { ...s, last: today, count: s.count + 1 };
  if (gap === 2 && restFree(s, today)) return { last: today, count: s.count + 1, rest: today };
  return { last: today, count: 1, rest: s.rest };
}
const restFree = (s, today) => !validDay(s.rest) || daysBetween(s.rest, today) >= 7;
export function streakNow(streak, today) {
  if (!streak || !validDay(streak.last)) return 0;
  const gap = daysBetween(streak.last, today);
  if (gap <= 1) return streak.count;
  if (gap === 2 && restFree(streak, today)) return streak.count;
  return 0;
}
const EMPTY = { last: null, count: 0, rest: null };
const real = (s) => (s && validDay(s.last) && s.count > 0 ? { last: s.last, count: s.count, rest: validDay(s.rest) ? s.rest : null } : null);
// Of two, the longer; as long: the one with its forgiven day further back.
const longer = (a, b) => (a.count !== b.count ? (a.count > b.count ? a : b) : (a.rest || '') <= (b.rest || '') ? a : b);
export function joinStreaks(one, other, today) {
  const a = real(one), b = real(other);
  if (!a || !b) return a || b || { ...EMPTY };
  const joined = join(a, b);
  if (!today) return joined;
  // A day forgiven to join them can leave none for yesterday: then the one that is still going stays.
  const na = streakNow(a, today), nb = streakNow(b, today), alone = na === nb ? longer(a, b) : na > nb ? a : b;
  return streakNow(joined, today) >= Math.max(na, nb) ? joined : alone;
}
function join(a, b) {
  const [old, now] = a.last <= b.last ? [a, b] : [b, a], gap = daysBetween(old.last, now.last);
  if (gap === 0) return longer(a, b);
  // How many days lie between the last day of the older one and the first of the newer one.
  const missed = gap - now.count;
  if (missed <= 0) {
    // A day the newer one was forgiven, after the older one's last, isn't a day of the streak.
    const forgiven = now.rest && daysBetween(old.last, now.rest) > 1 && now.rest <= now.last ? 1 : 0;
    return longer(now, { ...now, count: old.count + gap - forgiven });
  }
  if (missed > 1) return now;
  // The newer one was forgiven a day itself: it began one day earlier than its count says.
  if (now.rest && now.rest > old.last && now.rest <= now.last) return { ...now, count: old.count + now.count };
  const first = dayBefore(now.last, now.count - 1);
  return restFree(old, first) ? { last: now.last, count: old.count + now.count, rest: first } : now;
}
const dayBefore = (key, n) => new Date((dayNum(key) - n) * 86400000).toISOString().slice(0, 10);
export const goalToday = (goal, today) => (goal && goal.day === today ? goal.done : 0);
export const addToGoal = (goal, today) => ({ day: today, done: goalToday(goal, today) + 1 });

export function readDays(saved) {
  const obj = (v) => (v && typeof v === 'object' ? v : {});
  const int = (v, lo, hi, d) => (Number.isInteger(v) && v >= lo && v <= hi ? v : d);
  const day = (v) => (validDay(v) ? v : null);
  const s = obj(saved), streak = obj(s.streak), goal = obj(s.goal);
  return {
    streak: { last: day(streak.last), count: int(streak.count, 0, 99999, 0), rest: day(streak.rest) },
    goal: { day: day(goal.day), done: int(goal.done, 0, 999, 0) },
    goalSize: GOALS.includes(s.goalSize) ? s.goalSize : 2,
  };
}
