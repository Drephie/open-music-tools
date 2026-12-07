/* music-theory/course.js: the Music Theory course (spec: specs/music-theory.md).
 * Pure functions: no DOM, no Tone, no storage (tested by tests/music-theory.html
 * and tests/tools/run-music-theory-test.js with JavaScriptCore).
 *
 * Notes are { l: letter 0..6 (C D E F G A B), o: octave (C4 = middle C), a:
 * '' | '#' | 'b' }. midiOf(note) -> MIDI (C4 = 60).
 *
 *   LEVELS           [{ id, sections }]: Level 1 only so far
 *   SECTIONS         [{ id, units: [{ id, kinds, learn }] }]: 5 sections, 2
 *                    units each. kinds: [[kind, options]] the unit's questions;
 *                    learn: the Learn card { view?, demos: [{ label, sound }] }
 *                    (its title and text are strings 'u_<id>' and 'u_<id>_t')
 *   LESSONS          every lesson in path order: { id, index, section, unit,
 *                    type: 'meet' | 'practise' | 'mix' | 'check', pools }
 *                    pools: [{ w, kind, opts }] (what its questions are made of)
 *   LESSON_LENGTH    15 questions; CHECK_PASS 14 first tries skip a section
 *   KINDS            the kinds of question (makers below)
 *   makeQuestion(kind, opts, random) -> a question (plain data, JSON-safe, so a
 *     missed one can be kept for Review):
 *     { kind, prompt: { key, vars }, view, sound, auto, input, choices, answer, after }
 *     prompt   a string key and its values (a value { l, a } is a note name,
 *              { t: key } a word)
 *     view     what is shown: { type: 'staff', staff: staffSvg options } |
 *              { type: 'keys', lo, hi, marks: [midi] } | { type: 'sign', acc } |
 *              { type: 'both', staff, keys } (a staff over a keyboard)
 *     sound    [{ notes: [midi], at, dur }] (Hear); auto: played at the start
 *     input    'choice' (buttons: choices [{ id, label }], label { t } | { note }
 *              | { num } | { staff }), 'keys' (tap the keyboard: answer
 *              { pc } any octave, or { midi }), 'tap' (tap a rhythm: answer
 *              the lengths in beats)
 *     after    sound played once answered (the note that was shown)
 *   isRight(q, entered)   entered: a choice id, a MIDI number (keys) or the tap
 *                         times in seconds (tap)
 *   rhythmOk(beats, taps) true when the taps' gaps follow the lengths (generous:
 *                         35% or a quarter of a beat)
 *   createRun(pools, { random, length })  one lesson being played: run.next()
 *     -> the next question or null when done; run.answer(q, ok); run.firstRight,
 *     run.asked (first tries), run.total; a wrong question comes back at the end
 *     until it is right; never two of the same kind in a row when avoidable
 *   starsForRun(firstRight, total)  3 (14–15 of 15), 2 (10–13), 1 (less)
 *   lessonOpenIn, nextLessonIn, checkpointSkip   the path (shared/ui/course-path.js)
 *   sectionDone(stars, si), levelDone(stars)
 *   MUSICIANS        ['piano', 'voice', 'drums', 'bass', 'guitar']: one joins the
 *                    band when each section is done; bandOf(stars) -> those joined
 *   bandEvents(band) -> [{ part, notes, at, dur, vel }] four bars made by rule
 *                    (I–IV–V–I in C; each part from the chord's notes), never composed
 *   BAND_LENGTH      seconds the band plays
 *   CARDS            [{ id, art }] the holographic cards; cardsWon(state) -> the ids
 *                    won now. state: { stars, streak, restUsed, perfect, lessons,
 *                    reviews, awards }
 *   AWARDS           the cards a lesson can earn again and again;
 *                    lessonAwards({ firstRight, total, bestRow, seconds, flawlessRun })
 *                    -> those this lesson earned; nextCard(state, owned) -> the
 *                    closest card not won yet (or null)
 *   noteMistake(list, q) -> the list with q first (at most 30, no doubles);
 *   reviewRun(list, { random }) -> a run of the kept questions (null under REVIEW_MIN)
 *   REVIEW_MIN       5
 *   GOALS, dayKey, recordDay, streakNow, addToGoal, goalToday (shared/streak.js)
 */
import { lessonOpenIn as pathOpen, nextLessonIn as pathNext, skipSection } from '../shared/ui/course-path.js';

export const LESSON_LENGTH = 15;
export const CHECK_PASS = 14;
export const REVIEW_MIN = 5;

const WHITE_PC = [0, 2, 4, 5, 7, 9, 11];
const ACC = { '': 0, '#': 1, b: -1 };
export const midiOf = (n) => 12 * (n.o + 1) + WHITE_PC[n.l] + (ACC[n.a || ''] || 0);
export const pcOf = (n) => ((midiOf(n) % 12) + 12) % 12;
const N = (l, o, a = '') => ({ l, o, a });
const range = (lo, hi) => { const out = []; for (let d = lo; d <= hi; d++) out.push(N(d % 7, Math.floor(d / 7))); return out; };
const dia = (n) => n.o * 7 + n.l;
const same = (a, b) => a.l === b.l && a.o === b.o && (a.a || '') === (b.a || '');

// Notes by staff (diatonic numbers: C4 = 28).
const TREBLE_IN = range(30, 38);   // E4 (bottom line) .. F5 (top line)
const TREBLE_ALL = range(28, 39);  // middle C .. G5
const BASS_IN = range(18, 26);     // G2 .. A3
const BASS_ALL = range(17, 28);    // F2 .. middle C
const GRAND_ALL = range(17, 39);
const BLACK = [N(0, 4, '#'), N(1, 4, '#'), N(3, 4, '#'), N(4, 4, '#'), N(5, 4, '#')];
const flatOf = (n) => N((n.l + 1) % 7, n.l === 6 ? n.o + 1 : n.o, 'b');   // C# -> Db
const KEYS_LO = 60, KEYS_HI = 71;   // the keyboard: one octave from middle C

// --- small helpers (random is a function like Math.random) ---
const pick = (list, random) => list[Math.floor(random() * list.length)];
function shuffle(list, random) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const one = (m, at = 0, dur = 0.9) => ({ notes: [m], at, dur });
const noteName = (n) => `${'CDEFGAB'[n.l]}${n.a || ''}`;
// A right answer and wrong ones, with no two the same name, in random order.
function choicesOf(right, wrong, count, random, label = (x) => ({ note: x })) {
  const seen = new Set([noteName(right)]);
  const others = [];
  for (const w of shuffle(wrong, random)) {
    if (others.length >= count - 1) break;
    if (seen.has(noteName(w))) continue;
    seen.add(noteName(w));
    others.push(w);
  }
  const all = shuffle([right, ...others], random);
  return { choices: all.map((x, i) => ({ id: i, label: label(x) })), answer: all.findIndex((x) => x === right) };
}
const staffView = (clef, notes, extra = {}) => ({ type: 'staff', staff: { clef, notes, ...extra } });
const whole = (n) => ({ letter: n.l, octave: n.o, acc: n.a || '', dur: 'w' });

// --- rhythm ---
const DUR = { w: 4, h: 2, q: 1, e: 0.5 };
const beatsOf = (s) => DUR[s.dur] * (s.dot ? 1.5 : 1);
const SYMS = { w: { dur: 'w' }, h: { dur: 'h' }, q: { dur: 'q' }, e: { dur: 'e' }, hd: { dur: 'h', dot: true }, qd: { dur: 'q', dot: true } };
const BEAT_LABEL = { 4: '4', 3: '3', 2: '2', 1.5: '1½', 1: '1', 0.5: '½' };
const RHYTHMS = {
  easy: [['q', 'q', 'h'], ['h', 'q', 'q'], ['q', 'q', 'q', 'q'], ['h', 'h'], ['q', 'h', 'q']],
  more: [['e', 'e', 'q', 'h'], ['q', 'e', 'e', 'h'], ['hd', 'q'], ['q', 'q', 'e', 'e', 'q'], ['qd', 'e', 'h'], ['e', 'e', 'e', 'e', 'h']],
};
export const BEAT_SECONDS = 0.75;   // 80 beats a minute
const rhythmSound = (syms, at0 = 0) => {
  let at = at0;
  return syms.map((s) => { const e = { notes: [72], at, dur: Math.max(0.15, beatsOf(SYMS[s]) * BEAT_SECONDS * 0.85) }; at += beatsOf(SYMS[s]) * BEAT_SECONDS; return e; });
};
const countIn = (n = 4) => Array.from({ length: n }, (_, i) => ({ notes: [84], at: i * BEAT_SECONDS, dur: 0.1, click: true }));

// A lesson's own notes: o.range = [low, high] in diatonic numbers (C4 = 28); o.easyRange for Meet;
// o.easyNotes = a list of diatonic numbers for Meet when they aren't next to each other (C4, D4, G5).
const rangeOf = (o) => {
  if (o.easy && o.easyNotes) return o.easyNotes.map((d) => N(d % 7, Math.floor(d / 7)));
  const sp = o.easy && o.easyRange ? o.easyRange : o.range;
  return sp ? range(sp[0], sp[1]) : null;
};

// --- the kinds of question ---
const MAKERS = {
  // Two notes: was the second higher or lower?
  hearHL(o, r) {
    const pool = range(28, 35);
    let a, b;
    do { a = pick(pool, r); b = pick(pool, r); } while (a === b || (o.easy && Math.abs(dia(a) - dia(b)) < 3));
    const hi = dia(b) > dia(a);
    return { prompt: { key: 'askHL' }, view: null, sound: [one(midiOf(a), 0, 0.7), one(midiOf(b), 0.8)], auto: true, input: 'choice',
      choices: [{ id: 'higher', label: { t: 'higher' } }, { id: 'lower', label: { t: 'lower' } }], answer: hi ? 'higher' : 'lower', after: null };
  },
  // Two or three keys are marked and played, then one of them again: tap the one you heard (by ear, not by place).
  hearKey(o, r) {
    const count = o.easy ? 2 : 3, gap = o.easy ? 4 : 2;
    let keys;
    do { keys = shuffle(range(28, 34), r).slice(0, count).sort((x, y) => dia(x) - dia(y)); }
    while (keys.some((k, i) => i && dia(k) - dia(keys[i - 1]) < gap));
    const n = pick(keys, r);
    // First each marked key, left to right (each lights up), then the mystery note: a match by ear, no perfect pitch needed.
    const refs = keys.map((k, i) => ({ ...one(midiOf(k), i * 0.75, 0.6), show: midiOf(k) }));
    return { prompt: { key: 'askHearKey' }, view: { type: 'keys', lo: KEYS_LO, hi: KEYS_HI, marks: keys.map(midiOf) }, sound: [...refs, { ...one(midiOf(n), keys.length * 0.75 + 0.6), mystery: true }], auto: true,
      input: 'keys', choices: null, answer: { midi: midiOf(n) }, after: null };
  },
  // Three notes: which way did the tune go?
  hearContour(o, r) {
    const shapes = o.easy ? ['up', 'down'] : ['up', 'down', 'upDown', 'downUp'];
    const shape = pick(shapes, r), gap = o.easy ? 2 : 1, pool = range(28, 35);
    const fits = { up: (a, b, c) => b - a >= gap && c - b >= gap, down: (a, b, c) => a - b >= gap && b - c >= gap,
      upDown: (a, b, c) => b - a >= gap && b - c >= gap, downUp: (a, b, c) => a - b >= gap && c - b >= gap }[shape];
    let ns;
    do { ns = [pick(pool, r), pick(pool, r), pick(pool, r)]; } while (!fits(...ns.map(dia)));
    return { prompt: { key: 'askContour' }, view: null, sound: ns.map((n, i) => one(midiOf(n), i * 0.65, 0.6)), auto: true, input: 'choice',
      choices: shapes.map((id) => ({ id, label: { t: 'contour_' + id } })), answer: shape, after: null, notes: ns };
  },
  // A white key marked: what is it called?
  keyName(o, r) {
    const letters = o.easy ? [0, 1, 2] : [0, 1, 2, 3, 4, 5, 6];
    const n = N(pick(letters, r), 4);
    const { choices, answer } = choicesOf(n, range(28, 34), 4, r);
    return { prompt: { key: 'askKeyName' }, view: { type: 'keys', lo: KEYS_LO, hi: KEYS_HI, marks: [midiOf(n)] }, sound: null, auto: false,
      input: 'choice', choices, answer, after: [one(midiOf(n))] };
  },
  // Tap a named white key.
  findKey(o, r) {
    const n = N(pick(o.easy ? [0, 1, 2, 3, 4] : [0, 1, 2, 3, 4, 5, 6], r), 4);
    return { prompt: { key: 'askFindKey', vars: { note: n } }, view: { type: 'keys', lo: KEYS_LO, hi: KEYS_HI, marks: [] }, sound: null, auto: false,
      input: 'keys', choices: null, answer: { pc: pcOf(n) }, after: null };
  },
  // Two notes on the staff: which sounds higher? (the higher one sits higher)
  staffHigher(o, r) {
    let a, b;
    do { a = pick(TREBLE_IN, r); b = pick(TREBLE_IN, r); } while (a === b || Math.abs(dia(a) - dia(b)) < (o.easy ? 3 : 1));
    return { prompt: { key: 'askStaffHigher' }, view: staffView('treble', [a, b].map(whole)), sound: null, auto: false, input: 'choice',
      choices: [{ id: 'first', label: { t: 'firstNote' } }, { id: 'second', label: { t: 'secondNote' } }], answer: dia(a) > dia(b) ? 'first' : 'second',
      after: [one(midiOf(a), 0, 0.42), one(midiOf(b), 0.45)] };
  },
  // A note on the staff: is it G (on the line the treble clef curls round)?
  isG(o, r) {
    const g = N(4, 4), n = r() < 0.5 ? g : pick(range(o.easy ? 29 : 30, o.easy ? 35 : 36).filter((x) => !same(x, g)), r);
    return { prompt: { key: 'askIsG', vars: { note: g } }, view: staffView('treble', [whole(n)]), sound: null, auto: false, input: 'choice',
      choices: [{ id: 'yes', label: { t: 'ansYes' } }, { id: 'no', label: { t: 'ansNo' } }], answer: same(n, g) ? 'yes' : 'no', after: [one(midiOf(n))] };
  },
  // A note on the staff: what is it?
  staffName(o, r) {
    const clef = o.clef || 'treble';
    const span = rangeOf(o);
    const pool = span || (clef === 'grand' ? GRAND_ALL : clef === 'bass' ? (o.easy ? BASS_IN : BASS_ALL) : (o.easy ? TREBLE_IN : TREBLE_ALL));
    const n = pick(pool, r);
    const { choices, answer } = choicesOf(n, span || range(28, 34), 4, r);
    return { prompt: { key: 'askStaffName' }, view: staffView(clef, [whole(n)]), sound: null, auto: false, input: 'choice', choices, answer, after: [one(midiOf(n))] };
  },
  // Which of three staves shows this note?
  staffPick(o, r) {
    const clef = o.clef || 'treble', pool = clef === 'bass' ? BASS_ALL : (o.easy ? TREBLE_IN : TREBLE_ALL);
    const n = pick(rangeOf(o) || pool, r);
    const { choices, answer } = choicesOf(n, o.range ? TREBLE_IN : pool, 3, r, (x) => ({ staff: { clef, notes: [whole(x)] } }));
    return { prompt: { key: 'askStaffPick', vars: { note: n } }, view: null, sound: null, auto: false, input: 'choice', choices, answer, after: [one(midiOf(n))] };
  },
  // A note on the staff: play it on the keyboard (any octave counts).
  staffPlay(o, r) {
    const clef = o.clef || 'treble';
    const n = pick(rangeOf(o) || (clef === 'grand' ? GRAND_ALL : clef === 'bass' ? BASS_ALL : TREBLE_ALL), r);
    return { prompt: { key: 'askStaffPlay' }, view: { type: 'both', staff: { clef, notes: [whole(n)] }, keys: { lo: KEYS_LO, hi: KEYS_HI, marks: [] } },
      sound: null, auto: false, input: 'keys', choices: null, answer: { pc: pcOf(n) }, after: [one(midiOf(n))] };
  },
  // Two notes: next door (a step), one between (a skip), or the same?
  stepSkip(o, r) {
    const pool = TREBLE_IN;   // inside the staff: no short lines yet
    const gaps = o.easy ? [1, 2] : [0, 1, 2];
    const gap = pick(gaps, r), up = r() < 0.5;
    let a, b;
    do { a = pick(pool, r); b = pool.find((x) => dia(x) === dia(a) + (up ? gap : -gap)); } while (!b);
    const notes = [a, b].map((n) => ({ letter: n.l, octave: n.o, dur: 'h' }));
    return { prompt: { key: 'askStepSkip' }, view: staffView('treble', notes), sound: null, auto: false, input: 'choice',
      choices: [{ id: 'step', label: { t: 'step' } }, { id: 'skip', label: { t: 'skip' } }, ...(o.easy ? [] : [{ id: 'same', label: { t: 'sameNote' } }])],
      answer: gap === 0 ? 'same' : gap === 1 ? 'step' : 'skip', after: [one(midiOf(a), 0, 0.42), one(midiOf(b), 0.45)] };
  },
  // A note or a rest: how many beats does it last?
  noteBeats(o, r) {
    const id = pick(o.easy ? ['w', 'h', 'q'] : ['w', 'h', 'q', 'e'], r), rest = !o.easy && r() < 0.4;
    const s = { ...SYMS[id], rest };
    return { prompt: { key: rest ? 'askRestBeats' : 'askNoteBeats' }, view: staffView('rhythm', [s]), sound: null, auto: false, input: 'choice',
      choices: [4, 2, 1, 0.5].filter((b) => !o.easy || b >= 1).map((b) => ({ id: String(b), label: { num: BEAT_LABEL[b] } })), answer: String(beatsOf(s)),
      after: rest ? null : rhythmSound([id]) };
  },
  // Two lengths: which lasts longer?
  longer(o, r) {
    const ids = shuffle(o.easy ? ['w', 'h', 'q'] : ['w', 'h', 'q', 'e'], r).slice(0, 2);
    const syms = ids.map((id) => ({ ...SYMS[id], rest: !o.easy && r() < 0.3 }));
    return { prompt: { key: 'askLonger' }, view: null, sound: null, auto: false, input: 'choice',
      choices: syms.map((s, i) => ({ id: i, label: { staff: { clef: 'rhythm', notes: [s] } } })),
      answer: beatsOf(syms[0]) > beatsOf(syms[1]) ? 0 : 1, after: null };
  },
  // A note or a rest (a silence)?
  noteOrRest(o, r) {
    const s = { ...SYMS[pick(['w', 'h', 'q', 'e'], r)], rest: r() < 0.5 };
    return { prompt: { key: 'askNoteRest' }, view: staffView('rhythm', [s]), sound: null, auto: false, input: 'choice',
      choices: [{ id: 'note', label: { t: 'aNote' } }, { id: 'rest', label: { t: 'aRest' } }], answer: s.rest ? 'rest' : 'note', after: null };
  },
  // A time signature: how many beats in each bar?
  timeSig(o, r) {
    const top = pick([2, 3, 4], r);
    const fill = { 2: [['q', 'q'], ['h']], 3: [['q', 'q', 'q'], ['h', 'q'], ['hd']], 4: [['q', 'q', 'q', 'q'], ['h', 'h'], ['w']] }[top];
    const notes = pick(fill, r).map((id) => SYMS[id]);
    return { prompt: { key: 'askTimeSig' }, view: staffView('rhythm', notes, { time: [top, 4], bar: true }), sound: null, auto: false, input: 'choice',
      choices: [2, 3, 4].map((b) => ({ id: String(b), label: { num: String(b) } })), answer: String(top), after: null };
  },
  // A bar with a note missing at its end: which one fits?
  barFill(o, r) {
    const top = pick([3, 4], r);
    const missing = pick(top === 4 ? [1, 2, 3] : [1, 2], r);
    const before = { 4: { 1: [['q', 'q', 'q'], ['h', 'q'], ['hd']], 2: [['q', 'q'], ['h']], 3: [['q']] }, 3: { 1: [['q', 'q'], ['h']], 2: [['q']] } }[top][missing];
    const notes = pick(before, r).map((id) => SYMS[id]);
    const opts = [['q', 1], ['h', 2], ['hd', 3], ['w', 4]];
    return { prompt: { key: 'askBarFill' }, view: staffView('rhythm', notes, { time: [top, 4], bar: true }),
      sound: null, auto: false, input: 'choice',
      choices: opts.map(([id]) => ({ id, label: { staff: { clef: 'rhythm', notes: [SYMS[id]] } } })), answer: opts.find(([, b]) => b === missing)[0], after: null };
  },
  // A dotted note (half as long again): how many beats?
  dotted(o, r) {
    const id = pick(o.easy ? ['hd', 'qd'] : ['hd', 'qd', 'h', 'q'], r);
    return { prompt: { key: 'askNoteBeats' }, view: staffView('rhythm', [SYMS[id]]), sound: null, auto: false, input: 'choice',
      choices: [3, 2, 1.5, 1].map((b) => ({ id: String(b), label: { num: BEAT_LABEL[b] } })), answer: String(beatsOf(SYMS[id])), after: rhythmSound([id]) };
  },
  // Tap the rhythm (after hearing it once, with four clicks first).
  tapRhythm(o, r) {
    const syms = pick(o.easy ? RHYTHMS.easy : [...RHYTHMS.easy, ...RHYTHMS.more], r);
    return { prompt: { key: 'askTap' }, view: staffView('rhythm', syms.map((id) => SYMS[id]), { time: [4, 4], bar: true }),
      sound: [...countIn(), ...rhythmSound(syms, 4 * BEAT_SECONDS)], auto: false, input: 'tap', choices: null,
      answer: syms.map((id) => beatsOf(SYMS[id])), after: null };
  },
  // A black key marked: which name fits?
  blackName(o, r) {
    const sharp = pick(BLACK, r), n = o.easy || r() < 0.5 ? sharp : flatOf(sharp);
    const wrong = [...BLACK, ...BLACK.map(flatOf), ...range(28, 34)].filter((x) => pcOf(x) !== pcOf(n));
    const { choices, answer } = choicesOf(n, wrong, 4, r);
    return { prompt: { key: 'askBlackName' }, view: { type: 'keys', lo: KEYS_LO, hi: KEYS_HI, marks: [midiOf(n)] }, sound: null, auto: false,
      input: 'choice', choices, answer, after: [one(midiOf(n))] };
  },
  // Tap a named black key (any octave).
  findSharp(o, r) {
    const sharp = pick(BLACK, r), n = o.easy || r() < 0.5 ? sharp : flatOf(sharp);
    return { prompt: { key: 'askFindKey', vars: { note: n } }, view: { type: 'keys', lo: KEYS_LO, hi: KEYS_HI, marks: [] }, sound: null, auto: false,
      input: 'keys', choices: null, answer: { pc: pcOf(n) }, after: null };
  },
  // What does this sign do?
  signMeaning(o, r) {
    const acc = pick(['#', 'b', 'n'], r);
    return { prompt: { key: 'askSign' }, view: { type: 'sign', acc }, sound: null, auto: false, input: 'choice',
      choices: [{ id: '#', label: { t: 'signUp' } }, { id: 'b', label: { t: 'signDown' } }, { id: 'n', label: { t: 'signWhite' } }], answer: acc, after: null };
  },
  // Two keys marked: a half step or a whole step?
  halfWhole(o, r) {
    let a, gap;
    do { a = KEYS_LO + Math.floor(r() * 10); gap = r() < 0.5 ? 1 : 2; } while (a + gap > KEYS_HI);
    return { prompt: { key: 'askHalfWhole' }, view: { type: 'keys', lo: KEYS_LO, hi: KEYS_HI, marks: [a, a + gap] }, sound: null, auto: false, input: 'choice',
      choices: [{ id: 'half', label: { t: 'halfStep' } }, { id: 'whole', label: { t: 'wholeStep' } }], answer: gap === 1 ? 'half' : 'whole',
      after: [one(a, 0, 0.42), one(a + gap, 0.45)] };
  },
  // A black key has two names: Do# is also…
  otherName(o, r) {
    const sharp = pick(BLACK, r), flip = r() < 0.5;
    const n = flip ? flatOf(sharp) : sharp, other = flip ? sharp : flatOf(sharp);
    const wrong = [...BLACK, ...BLACK.map(flatOf), ...range(28, 34)].filter((x) => pcOf(x) !== pcOf(n));
    const { choices, answer } = choicesOf(other, wrong, 4, r);
    return { prompt: { key: 'askOtherName', vars: { note: n } }, view: { type: 'keys', lo: KEYS_LO, hi: KEYS_HI, marks: [midiOf(n)] }, sound: null, auto: false,
      input: 'choice', choices, answer, after: [one(midiOf(n))] };
  },
  // A half or whole step up or down from a white key: which note?
  stepFrom(o, r) {
    const n = N(pick([0, 1, 2, 3, 4, 5, 6], r), 4), up = r() < 0.5, whole = r() < 0.5;
    const target = midiOf(n) + (up ? 1 : -1) * (whole ? 2 : 1);
    const next = up ? N((n.l + 1) % 7, n.l === 6 ? 5 : 4) : N((n.l + 6) % 7, n.l === 0 ? 3 : 4);
    // Spelled on the next letter when that fits (E up a half step is F), else as a sharp going up, a flat going down.
    const diff = target - midiOf(next);
    const right = Math.abs(diff) <= 1 && (diff === 0 || whole) ? { ...next, a: diff === 1 ? '#' : diff === -1 ? 'b' : '' }
      : { ...n, a: up ? '#' : 'b' };
    const wrong = [...range(28, 34), ...BLACK, ...BLACK.map(flatOf)].filter((x) => pcOf(x) !== ((target % 12) + 12) % 12);
    const { choices, answer } = choicesOf(right, wrong, 4, r);
    return { prompt: { key: `ask${whole ? 'Whole' : 'Half'}${up ? 'Up' : 'Down'}`, vars: { note: n } }, view: null, sound: null, auto: false,
      input: 'choice', choices, answer, after: [one(midiOf(n), 0, 0.42), one(target, 0.45)] };
  },
  // The grand staff: above or below middle C?
  aboveBelow(o, r) {
    const n = pick(GRAND_ALL.filter((x) => dia(x) !== 28), r);
    return { prompt: { key: 'askAboveBelow' }, view: staffView('grand', [whole(n)]), sound: null, auto: false, input: 'choice',
      choices: [{ id: 'above', label: { t: 'aboveC' } }, { id: 'below', label: { t: 'belowC' } }], answer: dia(n) > 28 ? 'above' : 'below', after: [one(60, 0, 0.42), one(midiOf(n), 0.45)] };
  },
};
export const KINDS = Object.keys(MAKERS);

export function makeQuestion(kind, opts = {}, random = Math.random) {
  return { kind, ...MAKERS[kind](opts, random) };
}

export function rhythmOk(beats, taps) {
  if (!Array.isArray(taps) || taps.length !== beats.length) return false;
  if (beats.length < 2) return true;
  const gaps = taps.slice(1).map((t, i) => t - taps[i]);
  const want = beats.slice(0, -1);
  const beat = gaps.reduce((a, b) => a + b, 0) / want.reduce((a, b) => a + b, 0);
  if (!(beat > 0.2 && beat < 2)) return false;
  return gaps.every((g, i) => Math.abs(g / beat - want[i]) <= Math.max(0.25, want[i] * 0.35));
}

export function isRight(q, entered) {
  if (q.input === 'keys') {
    const m = Number(entered);
    return q.answer.midi !== undefined ? m === q.answer.midi : ((m % 12) + 12) % 12 === q.answer.pc;
  }
  if (q.input === 'tap') return rhythmOk(q.answer, entered);
  return String(entered) === String(q.answer);
}

// --- the course ---
const U = (id, kinds, learn) => ({ id, kinds, learn });
const S = (id, units) => ({ id, units });
const play = (...ms) => ms.map((m, i) => one(m, i * 0.6, 0.55));
export const SECTIONS = [
  S('keyboard', [
    U('highLow', [['hearHL', {}], ['hearKey', {}], ['hearContour', {}]], { view: { type: 'keys', lo: 60, hi: 71, marks: [60, 71] }, demos: [{ label: { t: 'demoLow' }, sound: [one(60)] }, { label: { t: 'demoHigh' }, sound: [one(71)] }, { label: { t: 'demoUp' }, sound: play(60, 62, 64, 65, 67, 69, 71, 72) }] }),
    U('whiteKeys', [['keyName', {}], ['findKey', {}]], { view: { type: 'keys', lo: 60, hi: 71, marks: [60, 62, 64], labels: true }, demos: [{ label: { note: N(0, 4) }, sound: [one(60)] }, { label: { note: N(1, 4) }, sound: [one(62)] }, { label: { note: N(2, 4) }, sound: [one(64)] }] }),
  ]),
  S('treble', [
    U('staff', [['staffHigher', {}], ['stepSkip', {}]], { view: { type: 'staff', staff: { clef: 'treble', notes: [N(2, 4), N(3, 4), N(4, 4), N(5, 4), N(6, 4), N(0, 5)].map(whole) } }, demos: [{ label: { t: 'demoUp' }, sound: play(64, 65, 67, 69, 71, 72) }, { label: { t: 'demoStep' }, sound: play(64, 65) }, { label: { t: 'demoSkip' }, sound: play(64, 67) }] }),
    // Every note, three at a time, from the bottom line up (Drephie: teach every note, not just G and C).
    // Meet asks only the unit's three notes; Practise adds every note learned before.
    U('lowNotes', [['isG', {}], ['staffName', { range: [30, 32] }], ['staffPick', { range: [30, 32] }]], { view: { type: 'staff', staff: { clef: 'treble', notes: [N(2, 4), N(3, 4), N(4, 4)].map((n) => ({ ...whole(n), named: true })) } }, demos: [{ label: { t: 'demoUp' }, sound: play(64, 65, 67) }] }),
    U('midNotes', [['staffName', { range: [30, 35], easyRange: [33, 35] }], ['staffPick', { range: [30, 35], easyRange: [33, 35] }], ['staffPlay', { range: [30, 35], easyRange: [33, 35] }]], { view: { type: 'staff', staff: { clef: 'treble', notes: [N(5, 4), N(6, 4), N(0, 5)].map((n) => ({ ...whole(n), named: true })) } }, demos: [{ label: { t: 'demoUp' }, sound: play(69, 71, 72) }] }),
    U('topNotes', [['staffName', { range: [30, 38], easyRange: [36, 38] }], ['staffPick', { range: [30, 38], easyRange: [36, 38] }], ['staffPlay', { range: [30, 38], easyRange: [36, 38] }]], { view: { type: 'staff', staff: { clef: 'treble', notes: [N(1, 5), N(2, 5), N(3, 5)].map((n) => ({ ...whole(n), named: true })) } }, demos: [{ label: { t: 'demoUp' }, sound: play(74, 76, 77) }, { label: { t: 'demoLines' }, sound: play(64, 67, 71, 74, 77) }, { label: { t: 'demoSpaces' }, sound: play(65, 69, 72, 76) }] }),
    U('middleC', [['staffName', { range: [28, 39], easyNotes: [28, 29, 39] }], ['staffPlay', { range: [28, 39], easyNotes: [28, 29, 39] }], ['staffPick', { range: [28, 39], easyNotes: [28, 29, 39] }]], { view: { type: 'staff', staff: { clef: 'treble', notes: [N(0, 4), N(1, 4), N(4, 5)].map((n) => ({ ...whole(n), named: true })) } }, demos: [{ label: { note: N(0, 4) }, sound: [one(60)] }, { label: { note: N(1, 4) }, sound: [one(62)] }, { label: { note: N(4, 5) }, sound: [one(79)] }] }),
  ]),
  S('rhythm', [
    U('lengths', [['noteBeats', {}], ['longer', {}], ['noteOrRest', {}]], { view: { type: 'staff', staff: { clef: 'rhythm', notes: [SYMS.w, SYMS.h, SYMS.q, SYMS.e] } }, demos: [{ label: { t: 'demoWhole' }, sound: rhythmSound(['w']) }, { label: { t: 'demoHalf' }, sound: rhythmSound(['h', 'h']) }, { label: { t: 'demoQuarter' }, sound: rhythmSound(['q', 'q', 'q', 'q']) }] }),
    U('bars', [['timeSig', {}], ['barFill', {}], ['dotted', {}], ['tapRhythm', {}]], { view: { type: 'staff', staff: { clef: 'rhythm', notes: [SYMS.h, SYMS.q, SYMS.q], time: [4, 4], bar: true } }, demos: [{ label: { t: 'demoWaltz' }, sound: [...rhythmSound(['q', 'q', 'q', 'q', 'q', 'q'])].map((e, i) => ({ ...e, notes: [i % 3 ? 72 : 60] })) }, { label: { t: 'demoFour' }, sound: [...rhythmSound(['q', 'q', 'q', 'q', 'q', 'q', 'q', 'q'])].map((e, i) => ({ ...e, notes: [i % 4 ? 72 : 60] })) }] }),
  ]),
  S('sharps', [
    U('blackKeys', [['blackName', {}], ['findSharp', {}], ['signMeaning', {}]], { view: { type: 'keys', lo: 60, hi: 71, marks: [65, 66] }, demos: [{ label: { note: N(3, 4) }, sound: [one(65)] }, { label: { note: N(3, 4, '#') }, sound: [one(66)] }, { label: { note: N(6, 4, 'b') }, sound: [one(70)] }] }),
    U('steps', [['halfWhole', {}], ['otherName', {}], ['stepFrom', {}]], { view: { type: 'keys', lo: 60, hi: 71, marks: [64, 65] }, demos: [{ label: { t: 'halfStep' }, sound: play(64, 65) }, { label: { t: 'wholeStep' }, sound: play(64, 66) }] }),
  ]),
  S('bass', [
    U('bassClef', [['staffName', { clef: 'bass' }], ['staffPick', { clef: 'bass' }]], { view: { type: 'staff', staff: { clef: 'bass', notes: [whole(N(4, 2)), whole(N(6, 2)), whole(N(1, 3)), whole(N(3, 3)), whole(N(5, 3))] } }, demos: [{ label: { t: 'demoLines' }, sound: play(43, 47, 50, 53, 57) }, { label: { note: N(3, 3) }, sound: [one(53)] }] }),
    U('grandStaff', [['staffName', { clef: 'grand' }], ['aboveBelow', {}], ['staffPlay', { clef: 'grand' }]], { view: { type: 'staff', staff: { clef: 'grand', notes: [whole(N(0, 4)), { ...whole(N(0, 4)), staff: 'bass' }] } }, demos: [{ label: { note: N(0, 4) }, sound: [one(60)] }, { label: { t: 'demoBoth' }, sound: play(48, 55, 60, 64, 67, 72) }] }),
  ]),
];
export const LEVELS = [{ id: 'l1', sections: SECTIONS.map((s, i) => i) }];

export const LESSONS = [];
SECTIONS.forEach((sec, si) => {
  sec.units.forEach((unit, ui) => {
    const own = (easy) => unit.kinds.map(([kind, opts]) => ({ w: 1, kind, opts: { ...opts, easy } }));
    const earlier = [];
    SECTIONS.forEach((s2, sj) => s2.units.forEach((u2, uj) => { if (sj < si || (sj === si && uj < ui)) earlier.push(...u2.kinds); }));
    const mix = earlier.length
      ? [...own(false), ...earlier.map(([kind, opts]) => ({ w: unit.kinds.length / earlier.length, kind, opts }))]
      : own(false);
    [['meet', own(true)], ['practise', own(false)], ['mix', mix]].forEach(([type, pools]) => {
      LESSONS.push({ id: `${unit.id}-${type}`, index: LESSONS.length, section: si, unit: ui, type, pools });
    });
  });
  const pools = sec.units.flatMap((u) => u.kinds.map(([kind, opts]) => ({ w: 1, kind, opts })));
  LESSONS.push({ id: `${sec.id}-check`, index: LESSONS.length, section: si, unit: -1, type: 'check', pools });
});

// One lesson being played.
export function createRun(pools, { random = Math.random, length = LESSON_LENGTH, fixed = null } = {}) {
  const redo = [];
  let asked = 0, firstRight = 0, prevKind = null;
  const fresh = () => {
    if (fixed) return fixed[asked];
    const choices = pools.filter((p) => p.kind !== prevKind);
    const list = choices.length ? choices : pools;
    let x = random() * list.reduce((a, p) => a + p.w, 0);
    const p = list.find((pp) => (x -= pp.w) < 0) || list[list.length - 1];
    return makeQuestion(p.kind, p.opts, random);
  };
  const run = {
    total: fixed ? fixed.length : length,
    get asked() { return asked; },
    get firstRight() { return firstRight; },
    get redoCount() { return redo.length; },
    next() {
      let q = null;
      if (asked < run.total) { q = fresh(); q.first = true; asked++; } else if (redo.length) { q = redo.shift(); q.first = false; }
      if (q) prevKind = q.kind;
      return q;
    },
    answer(q, ok) {
      if (ok && q.first) firstRight++;
      if (!ok) redo.push({ ...q });
    },
    done: () => asked >= run.total && !redo.length,
  };
  return run;
}
export const starsForRun = (firstRight, total = LESSON_LENGTH) => {
  const share = firstRight / total;
  return share >= 14 / 15 - 1e-9 ? 3 : share >= 10 / 15 - 1e-9 ? 2 : 1;
};

export const lessonOpenIn = (stars, i) => pathOpen(LESSONS, stars, i);
export const nextLessonIn = (stars) => pathNext(LESSONS, stars);
export const checkpointSkip = (stars, i, got) => skipSection(LESSONS, stars, i, got);
export const sectionDone = (stars, si) => LESSONS.every((l) => l.section !== si || stars[l.index] > 0);
export const levelDone = (stars) => SECTIONS.every((_, si) => sectionDone(stars, si));

// --- the band ---
export const MUSICIANS = ['piano', 'voice', 'drums', 'bass', 'guitar'];
export const bandOf = (stars) => MUSICIANS.filter((_, si) => sectionDone(stars, si));
const BAND_BEAT = 0.6;   // 100 beats a minute
export const BAND_LENGTH = 16 * BAND_BEAT + 1.2;
// I–IV–V–I in C: each bar's chord (close, near middle C), its root and its notes low to high.
const BAND_CHORDS = [[60, 64, 67], [60, 65, 69], [59, 62, 67], [60, 64, 67]];
const ROOTS = [36, 41, 43, 36];
export function bandEvents(band) {
  const on = new Set(band);
  const ev = [];
  BAND_CHORDS.forEach((ch, bar) => {
    const t0 = bar * 4 * BAND_BEAT, last = bar === 3;
    if (on.has('piano')) {
      ev.push({ part: 'piano', notes: ch, at: t0, dur: 2 * BAND_BEAT * 0.95, vel: 0.5 });
      ev.push({ part: 'piano', notes: ch, at: t0 + 2 * BAND_BEAT, dur: (last ? 3 : 2) * BAND_BEAT * 0.95, vel: 0.45 });
    }
    if (on.has('bass')) {
      // Root, root, fifth, root (the last bar holds the root).
      const fifth = ROOTS[bar] + 7;
      (last ? [[ROOTS[bar], 0, 3]] : [[ROOTS[bar], 0, 1], [ROOTS[bar], 1, 1], [fifth, 2, 1], [ROOTS[bar], 3, 1]])
        .forEach(([m, b, d]) => ev.push({ part: 'bass', notes: [m], at: t0 + b * BAND_BEAT, dur: d * BAND_BEAT * 0.9, vel: 0.7 }));
    }
    if (on.has('drums')) {
      for (let b = 0; b < 4; b++) {
        if (last && b > 0) break;
        ev.push({ part: 'drums', notes: [b % 2 ? 'snare' : 'kick'], at: t0 + b * BAND_BEAT, dur: 0.1, vel: 0.8 });
        ev.push({ part: 'drums', notes: ['hat'], at: t0 + b * BAND_BEAT, dur: 0.05, vel: 0.4 });
        if (!last) ev.push({ part: 'drums', notes: ['hat'], at: t0 + (b + 0.5) * BAND_BEAT, dur: 0.05, vel: 0.25 });
      }
    }
    if (on.has('voice')) {
      // The chord's notes going up, then back to the middle one; the last bar comes home.
      const line = last ? [[72, 0, 1], [67, 1, 1], [64, 2, 1], [60, 3, 2]] : [[ch[1], 0, 1], [ch[2], 1, 1], [ch[0] + 12, 2, 1], [ch[2], 3, 1]];
      line.forEach(([m, b, d]) => ev.push({ part: 'voice', notes: [m], at: t0 + b * BAND_BEAT, dur: d * BAND_BEAT * 0.9, vel: 0.5 }));
    }
    if (on.has('guitar')) {
      // The chord's notes picked one after another, in eighths, an octave lower.
      const arp = [ch[0], ch[1], ch[2], ch[1], ch[0] + 12, ch[2], ch[1], ch[2]].map((m) => m - 12);
      (last ? arp.slice(0, 1) : arp).forEach((m, k) => ev.push({ part: 'guitar', notes: [m], at: t0 + k * BAND_BEAT / 2, dur: last ? 2 : BAND_BEAT, vel: 0.35 }));
    }
  });
  return ev.sort((a, b) => a.at - b.at);
}

// --- the holographic cards ---
// Some are won once (a streak, a section); the lesson awards (AWARDS) can be earned
// again in every lesson, and the end of a lesson shows them each time.
export const CARDS = [
  { id: 'first', art: 'note' }, { id: 'perfect', art: 'star' }, { id: 'combo10', art: 'bolt' }, { id: 'fast', art: 'clock' },
  { id: 'hattrick', art: 'stars3' }, { id: 'streak3', art: 'flame' }, { id: 'streak7', art: 'flame2' }, { id: 'streak30', art: 'flame3' },
  { id: 'rest', art: 'moon' }, { id: 'lessons10', art: 'book' }, { id: 'lessons50', art: 'books' }, { id: 'review', art: 'loop' },
  { id: 'gold', art: 'medal' },
  ...SECTIONS.map((s, si) => ({ id: `sec-${s.id}`, art: MUSICIANS[si], section: si })), { id: 'level1', art: 'trophy' },
];
export const AWARDS = ['perfect', 'combo10', 'fast', 'hattrick'];
export const FAST_SECONDS = 120;
export const HATTRICK = 3;
// What one finished lesson earned: no mistakes (all 15 right at the first try), 10 right
// in a row, all 15 in under 2 minutes with 3 stars, the 3rd lesson in a row with no mistakes.
export function lessonAwards({ firstRight = 0, total = 0, bestRow = 0, seconds = Infinity, flawlessRun = 0 }) {
  const full = total === LESSON_LENGTH;
  const out = [];
  if (full && firstRight === total) out.push('perfect');
  if (bestRow >= 10) out.push('combo10');
  if (full && seconds < FAST_SECONDS && starsForRun(firstRight, total) === 3) out.push('fast');
  if (flawlessRun > 0 && flawlessRun % HATTRICK === 0) out.push('hattrick');
  return out;
}
const goldCount = (stars) => stars.filter((s) => s === 3).length;
export function cardsWon(state) {
  const { stars = [], streak = 0, restUsed = false, perfect = false, lessons = 0, reviews = 0, awards = [] } = state;
  const won = new Set(awards.filter((a) => AWARDS.includes(a)));
  if (perfect) won.add('perfect');
  if (lessons > 0 || stars.some((s) => s > 0)) won.add('first');
  if (streak >= 3) won.add('streak3');
  if (streak >= 7) won.add('streak7');
  if (streak >= 30) won.add('streak30');
  if (restUsed) won.add('rest');
  if (lessons >= 10) won.add('lessons10');
  if (lessons >= 50) won.add('lessons50');
  if (reviews > 0) won.add('review');
  if (goldCount(stars) >= 10) won.add('gold');
  SECTIONS.forEach((s, si) => { if (sectionDone(stars, si)) won.add(`sec-${s.id}`); });
  if (levelDone(stars)) won.add('level1');
  return CARDS.map((c) => c.id).filter((id) => won.has(id));
}
// The card not won yet that is closest, to show as "Could be next". state as cardsWon,
// plus the last lesson's firstRight, total, bestRow and flawlessRun; owned: ids already won.
export function nextCard(state, owned) {
  const { stars = [], streak = 0, lessons = 0, firstRight = 0, total = 0, bestRow = 0, flawlessRun = 0 } = state;
  const near = {
    perfect: total ? firstRight / total : 0, combo10: bestRow / 10, hattrick: flawlessRun / HATTRICK, fast: 0.3,
    streak3: streak / 3, streak7: streak / 7, streak30: streak / 30, rest: 0.1,
    lessons10: lessons / 10, lessons50: lessons / 50, review: 0.2, gold: goldCount(stars) / 10,
    level1: stars.filter((s) => s > 0).length / stars.length,
  };
  SECTIONS.forEach((s, si) => {
    const ls = LESSONS.map((l, i) => [l, i]).filter(([l]) => l.section === si);
    near[`sec-${s.id}`] = ls.filter(([, i]) => stars[i] > 0).length / ls.length;
  });
  let best = null;
  CARDS.forEach((c) => { if (!owned.includes(c.id) && (near[c.id] ?? 0) < 1 && (!best || (near[c.id] ?? 0) > near[best])) best = c.id; });
  return best;
}

// --- Review: the questions missed, kept as they were asked ---
const sameQuestion = (a, b) => JSON.stringify({ ...a, first: 0 }) === JSON.stringify({ ...b, first: 0 });
export function noteMistake(list, q) {
  const clean = { ...q };
  delete clean.first;
  return [clean, ...list.filter((x) => !sameQuestion(x, clean))].slice(0, 30);
}
export const forgetMistake = (list, q) => list.filter((x) => !sameQuestion(x, q));
export const validQuestion = (q) => !!q && typeof q === 'object' && KINDS.includes(q.kind) && ['choice', 'keys', 'tap'].includes(q.input)
  && q.prompt && typeof q.prompt.key === 'string' && q.answer !== undefined && (q.input !== 'choice' || Array.isArray(q.choices));
export function reviewRun(list, { random = Math.random } = {}) {
  if (list.length < REVIEW_MIN) return null;
  return createRun([], { fixed: shuffle(list, random).slice(0, LESSON_LENGTH).map((q) => ({ ...q })) });
}

export { dayKey, daysBetween, recordDay, streakNow, addToGoal, goalToday, GOALS } from '../shared/streak.js';
export { SYMS, beatsOf };
