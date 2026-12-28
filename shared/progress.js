/* shared/progress.js: "Move my progress" between devices: what the four courses
 * have saved, as a short code for a link, a QR code or a file, and two devices'
 * progress combined (spec: specs/move-progress.md). Pure: no DOM, no storage.
 * The window is shared/ui/move-progress.js. Tested by tests/progress.html.
 *
 *   KEYS                    { m, e, h, p }: the localStorage key of Music Theory,
 *                           the Ear Trainer, the Harmony Trainer and Pitch Training
 *   readProgress(load)      load(key) -> the object a tool saved. -> progress:
 *                           { m, e, h, p }, every value checked
 *   pack(progress)          -> the code: letters, digits, - _ and . only
 *   unpack(code, today)     -> { progress }, or { error: 'broken' | 'newer' }
 *                           (newer: made by a later version of the site)
 *   findCode(text)          the code inside a pasted link or a saved file, or null
 *   combine(mine, theirs, today)   -> progress: nothing earned on either is lost, and the
 *                           same one twice changes nothing
 *   changes(load, theirs, today)   -> { key: the object to save }, only for tools that change;
 *                           everything else a tool saved stays as it was
 *   starCount(progress, id), lessonCount(progress, id)   for 'm', 'e' and 'h'
 *   isEmpty(progress)       nothing in it worth moving
 *
 * What isn't moved, and why: the spec. The code: FORMAT, then numbers in base 36
 * and stars packed three lessons to a letter, in the order of progress-ids.js,
 * with a dot between them, then a checksum. A new field goes at the end of a new
 * FORMAT; unpack must go on reading the old ones, because people keep files.
 */
import { IDS } from './progress-ids.js';
import { joinStreaks, GOALS } from './streak.js';

export const KEYS = { m: 'music-theory.settings.v1', e: 'ear-trainer.settings.v1', h: 'harmony-trainer.settings.v1', p: 'pitch-training.settings.v1' };
const FORMAT = 1, LETTERS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_';
// The order of these lists is part of the code: only add at the end.
const VOICES = ['bass', 'baritone', 'tenor', 'alto', 'mezzo', 'soprano'], SPEEDS = ['slow', 'medium', 'fast'];
const CLASSIC = { intervals: 16, chords: 12, degrees: 8 }, EXERCISES = Object.keys(CLASSIC);   // the Ear Trainer's first lessons, practised without the course

const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const int = (v, lo, hi, def = 0) => (Number.isInteger(v) && v >= lo && v <= hi ? v : def);
const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
const day = (v) => (isDay(v) ? v : null);
const MANY = 999999;

const readStreak = (v) => { const s = obj(v); return { last: day(s.last), count: int(s.count, 0, 99999), rest: day(s.rest) }; };
const readGoal = (v) => { const g = obj(v); return { day: day(g.day), done: int(g.done, 0, 999) }; };
const readStars = (id, saved) => { const s = obj(saved), out = {}; IDS[id].forEach((l) => { const n = int(s[l], 0, 3); if (n) out[l] = n; }); return out; };
const readCourse = (id, s) => ({ stars: readStars(id, s.stars), streak: readStreak(s.streak), goal: readGoal(s.goal), goalSize: GOALS.includes(s.goalSize) ? s.goalSize : 0 });

export function readProgress(load) {
  const m = obj(load(KEYS.m)), e = obj(load(KEYS.e)), h = obj(load(KEYS.h)), p = obj(load(KEYS.p));
  const course = obj(e.course), days = obj(m.days), shift = obj(h.shift), classic = obj(e.stars), best = obj(e.best);
  const voice = VOICES.includes(h.voice) ? h.voice : null, sung = VOICES.includes(p.voice) && p.asked === true;
  const first = Object.fromEntries(EXERCISES.map((ex) => [ex, Array.from({ length: CLASSIC[ex] }, (_, i) => int(obj(classic)[ex]?.[i], 0, 3))]));
  return {
    m: { ...readCourse('m', m), days: { count: int(days.count, 0, 99999), last: day(days.last) }, restUsed: m.restUsed === true, perfect: m.perfect === true,
      reviews: int(m.reviews, 0, MANY), flawlessRun: int(m.flawlessRun, 0, MANY), lessons: int(m.lessons, 0, MANY), cards: IDS.cards.filter((c) => Array.isArray(m.cards) && m.cards.includes(c)) },
    // carry: stars of the first lessons that the course hasn't taken over yet (the Ear Trainer does it when it opens).
    e: { ...readCourse('e', course), classic: first, best: EXERCISES.map((ex) => int(best[ex], 0, 99999)),
      carry: (!course.stars || course.carry === true) && Object.values(first).flat().some(Boolean) },
    h: { ...readCourse('h', h), voice, shift: VOICES.map((v) => (voice ? int(shift[v], -12, 12) : 0)) },
    p: sung ? { voice: p.voice, start: int(p.start, 24, 96), far: int(p.far, 1, 24), speed: SPEEDS.includes(p.speed) ? p.speed : 'medium' } : null,
  };
}

// --- THE CODE ---
const num = (n) => n.toString(36);
const dayNum = (d) => (d ? num(Math.round(Date.parse(d) / 86400000)) : '0');
// Two bits a value, three values a letter; zeros at the end are left out.
function packTwos(values) {
  let out = '';
  for (let i = 0; i < values.length; i += 3) out += LETTERS[(values[i] || 0) | (values[i + 1] || 0) << 2 | (values[i + 2] || 0) << 4];
  return out.replace(/0+$/, '') || '0';
}
function checksum(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h ^ h >>> 15) >>> 0).toString(36).slice(-4).padStart(4, '0');
}
const packCourse = (id, c) => [packTwos(IDS[id].map((l) => c.stars[l] || 0)), dayNum(c.streak.last), num(c.streak.count), dayNum(c.streak.rest), dayNum(c.goal.day), num(c.goal.done), num(c.goalSize)];

export function pack({ m, e, h, p }) {
  const fields = [num(FORMAT),
    ...packCourse('m', m), num(m.days.count), dayNum(m.days.last), num((m.restUsed ? 1 : 0) | (m.perfect ? 2 : 0)), num(m.reviews), num(m.flawlessRun), num(m.lessons), packTwos(IDS.cards.map((c) => (m.cards.includes(c) ? 1 : 0))),
    ...packCourse('e', e), num(e.carry ? 1 : 0), packTwos(EXERCISES.flatMap((ex) => e.classic[ex])), ...e.best.map(num),
    ...packCourse('h', h), num(VOICES.indexOf(h.voice) + 1), h.shift.some(Boolean) ? h.shift.map((n) => LETTERS[n + 12]).join('') : '0',
    num(p ? VOICES.indexOf(p.voice) + 1 : 0), num(p ? p.start : 0), num(p ? p.far : 0), num(p ? SPEEDS.indexOf(p.speed) : 0)];
  const text = fields.join('.');
  return `${text}.${checksum(text)}`;
}

export function unpack(code, today) {
  const cut = String(code).lastIndexOf('.'), text = String(code).slice(0, Math.max(0, cut)), fields = text.split('.');
  if (cut < 0 || checksum(text) !== code.slice(cut + 1)) return { error: 'broken' };
  if (parseInt(fields[0], 36) > FORMAT) return { error: 'newer' };
  let at = 1, newer = false, bad = false;
  const next = () => { if (at >= fields.length) bad = true; return fields[at++] || '0'; };
  const n = (lo, hi) => { const f = next(); return /^[0-9a-z]{1,8}$/.test(f) ? int(parseInt(f, 36), lo, hi) : 0; };
  // A day after tomorrow comes from a clock that was wrong: it would hold the streak still.
  const latest = Math.round(Date.parse(today) / 86400000) + 1;
  const d = () => { const v = n(1, latest); return v ? new Date(v * 86400000).toISOString().slice(0, 10) : null; };
  const twos = (length) => {
    const out = [...next()].flatMap((c) => { const v = LETTERS.indexOf(c); if (v < 0) bad = true; return [v & 3, v >> 2 & 3, v >> 4 & 3]; });
    if (out.slice(length).some(Boolean)) newer = true;
    return Array.from({ length }, (_, i) => out[i] || 0);
  };
  const course = (id) => {
    const values = twos(IDS[id].length), stars = Object.fromEntries(IDS[id].map((l, i) => [l, values[i]]).filter(([, v]) => v));
    const c = { stars, streak: { last: d(), count: n(0, 99999), rest: d() }, goal: { day: d(), done: n(0, 999) }, goalSize: n(0, 99) };
    if (!c.streak.last) c.streak = { last: null, count: 0, rest: null };
    if (!GOALS.includes(c.goalSize)) c.goalSize = 0;
    return c;
  };
  const m = { ...course('m'), days: { count: n(0, 99999), last: d() } }, flags = n(0, 3);
  Object.assign(m, { restUsed: !!(flags & 1), perfect: !!(flags & 2), reviews: n(0, MANY), flawlessRun: n(0, MANY), lessons: n(0, MANY) });
  const won = twos(IDS.cards.length);
  m.cards = IDS.cards.filter((_, i) => won[i]);
  const ear = course('e'), carry = n(0, 1) === 1, first = twos(EXERCISES.reduce((sum, ex) => sum + CLASSIC[ex], 0));
  let from = 0;
  const classic = Object.fromEntries(EXERCISES.map((ex) => [ex, first.slice(from, from += CLASSIC[ex])]));
  const e = { ...ear, classic, best: EXERCISES.map(() => n(0, 99999)), carry };
  const h = { ...course('h'), voice: VOICES[n(0, VOICES.length) - 1] || null }, shifts = next();
  h.shift = VOICES.map((_, i) => (shifts.length === VOICES.length && h.voice ? int(LETTERS.indexOf(shifts[i]) - 12, -12, 12) : 0));
  const voice = VOICES[n(0, VOICES.length) - 1], start = n(24, 96), far = n(1, 24), speed = SPEEDS[n(0, 2)];
  if (bad || at !== fields.length) return { error: 'broken' };
  return newer ? { error: 'newer' } : { progress: { m, e, h, p: voice ? { voice, start, far, speed } : null } };
}

export const findCode = (text) => { const found = /(?:^|progress=)([0-9a-z]+(?:\.[\w-]+){20,})\s*$/.exec(String(text).trim()); return found && found[1]; };

// --- TWO DEVICES ---
const starsOf = (c) => Object.values(c.stars).reduce((sum, n) => sum + n, 0);
const most = (a, b) => a.map((v, i) => Math.max(v, b[i]));
const lateDay = (a, b) => (!a ? b : !b || a >= b ? a : b);
function combineCourse(id, a, b, today) {
  const stars = Object.fromEntries(IDS[id].map((l) => [l, Math.max(a.stars[l] || 0, b.stars[l] || 0)]).filter(([, v]) => v));
  const goal = a.goal.day === b.goal.day ? { day: a.goal.day, done: Math.max(a.goal.done, b.goal.done) } : { ...(lateDay(a.goal.day, b.goal.day) === a.goal.day ? a : b).goal };
  return { stars, streak: joinStreaks(a.streak, b.streak, today), goal, goalSize: !starsOf(a) && starsOf(b) && b.goalSize ? b.goalSize : a.goalSize };
}
export function combine(a, b, today) {
  return {
    m: { ...combineCourse('m', a.m, b.m, today), days: { count: Math.max(a.m.days.count, b.m.days.count), last: lateDay(a.m.days.last, b.m.days.last) },
      restUsed: a.m.restUsed || b.m.restUsed, perfect: a.m.perfect || b.m.perfect,
      reviews: Math.max(a.m.reviews, b.m.reviews), flawlessRun: Math.max(a.m.flawlessRun, b.m.flawlessRun),
      lessons: Math.max(a.m.lessons, b.m.lessons), cards: IDS.cards.filter((c) => a.m.cards.includes(c) || b.m.cards.includes(c)) },
    e: { ...combineCourse('e', a.e, b.e, today), classic: Object.fromEntries(EXERCISES.map((ex) => [ex, most(a.e.classic[ex], b.e.classic[ex])])), best: most(a.e.best, b.e.best), carry: a.e.carry || b.e.carry },
    h: { ...combineCourse('h', a.h, b.h, today), voice: a.h.voice || b.h.voice, shift: a.h.voice ? a.h.shift : b.h.shift },
    p: a.p || b.p,
  };
}

// Both sides list their fields in the order of readProgress.
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export function changes(load, theirs, today) {
  const mine = readProgress(load), all = combine(mine, theirs, today), out = {};
  const course = (id) => ({ stars: { ...obj(id === 'e' ? obj(load(KEYS.e)).course?.stars : load(KEYS[id]).stars), ...all[id].stars }, streak: all[id].streak, goal: all[id].goal, ...(all[id].goalSize ? { goalSize: all[id].goalSize } : {}) });
  if (!same(mine.m, all.m)) {
    const { days, restUsed, perfect, reviews, flawlessRun, lessons } = all.m, saved = obj(load(KEYS.m)), kept = Array.isArray(saved.cards) ? saved.cards : [];
    out[KEYS.m] = { ...saved, ...course('m'), days, restUsed, perfect, reviews, flawlessRun, lessons, cards: [...kept, ...all.m.cards.filter((c) => !kept.includes(c))] };
  }
  if (!same(mine.e, all.e)) {
    const saved = obj(load(KEYS.e));
    out[KEYS.e] = { ...saved, stars: { ...obj(saved.stars), ...all.e.classic }, best: { ...obj(saved.best), ...Object.fromEntries(EXERCISES.map((ex, i) => [ex, all.e.best[i]])) },
      course: { ...obj(saved.course), ...course('e'), carry: all.e.carry } };
  }
  if (!same(mine.h, all.h)) out[KEYS.h] = { ...obj(load(KEYS.h)), ...course('h'), ...(all.h.voice ? { voice: all.h.voice, shift: Object.fromEntries(VOICES.map((v, i) => [v, all.h.shift[i]])) } : {}) };
  if (!same(mine.p, all.p)) {
    const { voice, start, far, speed } = all.p;   // without a start or how far, Pitch Training uses the voice type's own
    out[KEYS.p] = { ...obj(load(KEYS.p)), voice, speed, start: start || undefined, far: far || undefined, asked: true };
  }
  return out;
}

export const starCount = (progress, id) => starsOf(progress[id]);
export const lessonCount = (progress, id) => Object.keys(progress[id].stars).length;
export const isEmpty = (p) => ['m', 'e', 'h'].every((id) => !starsOf(p[id])) && !p.e.carry && !p.e.best.some(Boolean) && !p.m.cards.length && !p.h.voice && !p.p;
