/* music-theory/course.js: the Music Theory course (spec: specs/music-theory.md).
 * Pure functions: no DOM, no Tone, no storage (tested by tests/music-theory.html
 * and tests/tools/run-music-theory-test.js with JavaScriptCore).
 *
 * Notes are { l: letter 0..6 (C D E F G A B), o: octave (C4 = middle C), a:
 * '' | '#' | 'b' }. midiOf(note) -> MIDI (C4 = 60).
 *
 *   LEVELS           [{ id, sections }]: Level 1 (sections 0–4) and 2 (5–8);
 *                    levelOfSection(si) -> its level's index
 *   SECTIONS         [{ id, units: [{ id, kinds, learn }] }]. kinds: [[kind, options]] the unit's questions;
 *                    learn: the Learn card { view?, demos: [{ label, sound }] }
 *                    (its title and text are strings 'u_<id>' and 'u_<id>_t')
 *   LESSONS          every lesson in path order: { id, index, section, unit,
 *                    type: 'meet' | 'practise' | 'mix' | 'check', pools }
 *                    pools: [{ w, kind, opts, unit }] (what its questions are made of; unit: whose they are)
 *   unitById(id)     the unit, or null
 *   LESSON_LENGTH    15 questions; CHECK_PASS 14 first tries skip a section
 *   KINDS            the kinds of question (makers below)
 *   makeQuestion(kind, opts, random) -> a question (plain data, JSON-safe, so a
 *     missed one can be kept for Review):
 *     { kind, prompt: { key, vars }, view, sound, auto, input, choices, answer, after }
 *     prompt   a string key and its values (a value { l, a } is a note name,
 *              { t: key } a word)
 *     view     what is shown: { type: 'staff', staff: staffSvg options } |
 *              { type: 'keys', lo, hi, marks: [midi] } | { type: 'sign', acc } |
 *              { type: 'both', staff, keys } (a staff over a keyboard; keys: { lo, hi,
 *              marks, middle: true to mark middle C })
 *     sound    [{ notes: [midi], at, dur }] (Hear); auto: played at the start.
 *              An event may light things as it sounds: show: midi (a key),
 *              choice: id (its button), mystery: true (the "?")
 *     input    'choice' (buttons: choices [{ id, label }], label { t } | { note }
 *              | { num } | { staff } | { key: a major key's note } |
 *              { chord: { l, a, q: 'maj' | 'min' | 'dim' | 'aug' } }), 'keys' (tap the keyboard: answer
 *              { pc } any octave, or { midi }; note: its name), 'tap' (tap a rhythm: answer
 *              the lengths in beats)
 *     after    sound played once answered (the note that was shown)
 *     unit     (added by createRun) the id of the unit it comes from: its Learn card
 *   isRight(q, entered)   entered: a choice id, a MIDI number (keys) or the tap
 *                         times in seconds (tap)
 *   sameLetter(q, midi)   on a keyboard question: the right note in another octave
 *   rhythmOk(beats, taps) true when the taps' gaps follow the lengths (generous:
 *                         35% or a quarter of a beat)
 *   createRun(pools, { random, length })  one lesson being played: run.next()
 *     -> the next question or null when done; run.answer(q, ok); run.firstRight,
 *     run.asked (first tries), run.total; a wrong question comes back at the end
 *     until it is right; never two of the same kind in a row when avoidable
 *     (first: questions to ask before the others: a Mix starts with earlier mistakes;
 *     no question twice while the lesson has others)
 *   mixFirst(mistakes, pools) -> up to 3 kept mistakes this Mix can ask, oldest first
 *   carryStars(saved) the stars of units that were split keep counting
 *   starsForRun(firstRight, total)  3 (14–15 of 15), 2 (10–13), 1 (less)
 *   lessonOpenIn, nextLessonIn, checkpointSkip   the path (shared/ui/course-path.js)
 *   sectionDone(stars, si), lessonsDone(stars, si) (the Checkpoint not
 *                    counted), levelDone(stars, levelIndex = 0), courseDone(stars)
 *   INTERVALS, TRIADS, majorScale(sig), KEY_NOTES_BY_SIG   Level 2's building
 *                    blocks (sig: 1..6 sharps, -1..-6 flats, 0 none)
 *   MUSICIANS        ['piano', 'voice', 'drums', …]: one joins the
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
 *   repairQuestion(q) -> q as it is asked now (a question kept by an older version)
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
// One octave that starts on the note given (on the white key below it when it is black), so "above" is to its right.
const keysFrom = (n) => { const lo = midiOf(n) - (n.a ? 1 : 0); return { type: 'keys', lo, hi: lo + 12, marks: [midiOf(n)] }; };
// The keyboard under a note on the staff: the note's real place, from middle C up to the highest note the exercise
// can ask, or from F2 up to middle C for the bass staff. It follows the exercise, never the note: one octave chosen
// for each note would give it away. middle: true marks middle C, so it is clear which octave is shown.
const keysUnder = (n, o = {}) => {
  const bass = o.clef === 'bass' || (o.clef === 'grand' && dia(n) < 28);
  const top = o.range ? o.range[1] : 39;
  return { lo: bass ? 41 : 60, hi: bass ? 60 : midiOf(N(top % 7, Math.floor(top / 7))), marks: [], middle: true };
};
const WIDE_HI = 76;                 // up to E5, to show an interval or a chord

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

// --- intervals, scales, key signatures, triads (Level 2) ---
// A note `steps` letters and `semis` half steps above n, or null when it would need a double sign.
const above = (n, steps, semis) => {
  const d = dia(n) + steps, m = N(d % 7, Math.floor(d / 7)), diff = midiOf(n) + semis - midiOf(m);
  return Math.abs(diff) <= 1 ? { ...m, a: ['b', '', '#'][diff + 1] } : null;
};
// E#, B#, Cb and Fb are white keys with a second name: left out until later levels.
const plain = (n) => !!n && !['E#', 'B#', 'Cb', 'Fb'].includes(noteName(n));
// Each interval: [letters up, half steps].
export const INTERVALS = { m2: [1, 1], M2: [1, 2], m3: [2, 3], M3: [2, 4], P4: [3, 5], P5: [4, 7], m6: [5, 8], M6: [5, 9], m7: [6, 10], M7: [6, 11], P8: [7, 12] };
const ivAbove = (n, iv) => above(n, ...INTERVALS[iv]);
// Triads: half steps from the root to the third and to the fifth.
export const TRIADS = { maj: [4, 7], min: [3, 7], dim: [3, 6], aug: [4, 8] };
const triadOn = (n, q) => [n, above(n, 2, TRIADS[q][0]), above(n, 4, TRIADS[q][1])];
// Major keys by signature (1..6 sharps, -1..-6 flats), the tonic where its scale fits the treble staff.
export const KEY_NOTES_BY_SIG = { 0: N(0, 4), 1: N(4, 4), 2: N(1, 4), 3: N(5, 4), 4: N(2, 4), 5: N(6, 3), 6: N(3, 4, '#'), '-1': N(3, 4), '-2': N(6, 3, 'b'), '-3': N(2, 4, 'b'), '-4': N(5, 4, 'b'), '-5': N(1, 4, 'b'), '-6': N(4, 4, 'b') };
export const majorScale = (sig) => [0, 2, 4, 5, 7, 9, 11, 12].map((st, i) => above(KEY_NOTES_BY_SIG[sig], i, st));
// The sharps (sig > 0) or flats of a signature, in the order they are always written.
export const signatureNotes = (sig) => Array.from({ length: Math.abs(sig) }, (_, i) => N((sig > 0 ? 3 + 4 * i : 6 + 3 * i) % 7, 4, sig > 0 ? '#' : 'b'));
const WHITES = range(28, 34);
const STARTS = [...WHITES, N(6, 4, 'b'), N(2, 4, 'b'), N(5, 4, 'b'), N(3, 4, '#'), N(0, 4, '#')];
const tw = (key) => ({ t: key });
// One after another, then together: how an interval is played. at0: when it starts.
const ivSound = (a, b, at0 = 0) => [one(midiOf(a), at0, 0.4), one(midiOf(b), at0 + 0.45, 0.6)];
const chordSound = (notes, at0 = 0, dur = 1.2) => [{ notes: notes.map(midiOf), at: at0, dur }];
// By ear, without perfect pitch: in a Meet lesson every choice plays first (its button lights up: e.choice),
// then one of them again (e.mystery lights the "?").
function byEar(ids, right, soundOf, length, easy) {
  if (!easy) return soundOf(right, 0);
  const refs = ids.flatMap((id, i) => soundOf(id, i * length).map((e, k) => (k ? e : { ...e, choice: id })));
  return [...refs, ...soundOf(right, ids.length * length + 0.6).map((e, k) => (k ? e : { ...e, mystery: true }))];
}
const stackOf = (notes, extra = {}) => notes.map((n, i) => ({ ...whole(n), ...extra, ...(i ? { stack: true } : {}) }));
const sigStaff = (sig, notes = []) => ({ clef: 'treble', sig, notes });
// The circle of fifths, clockwise from the top: each key a 5th above the one before.
export const CIRCLE = [0, 1, 2, 3, 4, 5, 6, -5, -4, -3, -2, -1];
// Four keys to choose from: the right one and its nearest neighbours on the circle (never two names of one key).
function keyChoices(sig, from, r) {
  const at = (x) => ((x % 12) + 12) % 12, near = [-2, -1, 1, 2, 3, -3, 4, -4].map((d) => sig + d).filter((x) => Math.abs(x) <= 6 && x !== from && at(x) !== at(sig));
  const ids = shuffle([sig, ...shuffle(near.filter((x, i) => near.findIndex((y) => at(y) === at(x)) === i), r).slice(0, 3)], r);
  return { choices: ids.map((k) => ({ id: String(k), label: { key: KEY_NOTES_BY_SIG[k] } })), answer: String(sig) };
}
const fifthSound = (a, b) => [...chordSound(triadOn(KEY_NOTES_BY_SIG[a], 'maj'), 0, 0.7), ...chordSound(triadOn(KEY_NOTES_BY_SIG[b], 'maj'), 0.8, 1.1)];
// The chords of a major key (d: 0..6), and how they are written.
const DEGREE_Q = ['maj', 'min', 'min', 'maj', 'maj', 'min', 'dim'];
export const NUMERALS = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'];
export const chordOf = (sig, d) => ({ ...majorScale(sig)[d], q: DEGREE_Q[d] });
const otherKind = (c) => ({ ...c, q: c.q === 'maj' ? 'min' : 'maj' });   // the same root, a chord the key doesn't have
const chordName = (c) => noteName(c) + c.q;
function chordChoices(right, wrong, r, label = (c) => ({ chord: c }), name = chordName) {
  const all = [right];
  for (const x of wrong) if (all.length < 4 && !all.some((y) => name(y) === name(x))) all.push(x);
  return { choices: shuffle(all, r).map((x) => ({ id: name(x), label: label(x) })), answer: name(right) };
}
// A few chords of a key one after another, close to each other near middle C, each over its root.
function chordsSound(sig, list, at0 = 0, step = 0.75) {
  return list.map((d, i) => {
    const tri = triadOn(majorScale(sig)[d], DEGREE_Q[d]).map((n) => midiOf(n) % 12), root = tri[0];
    return { notes: [40 + ((root - 40 % 12 + 12) % 12), ...tri.map((pc) => 58 + ((pc - 58 % 12 + 12) % 12)).sort((a, b) => a - b)], at: at0 + i * step, dur: i === list.length - 1 ? 1.4 : step - 0.05 };
  });
}
// The four ways a phrase ends, each after a way there; the last two chords are the ending.
export const ENDINGS = { done: [0, 3, 4, 0], wait: [0, 5, 3, 4], amen: [0, 5, 3, 0], surprise: [0, 3, 4, 5] };
// Everyday orders of a key's chords (by rule, no song's).
const ORDERS = [[0, 4, 5, 3], [0, 5, 3, 4], [5, 3, 0, 4], [0, 3, 4, 0], [0, 5, 1, 4], [0, 3, 5, 4], [0, 4, 3, 0]];
const inLetters = (sig) => (list) => ({ chords: list.map((d) => chordOf(sig, d)) });
const inNumerals = (list) => ({ text: list.map((d) => NUMERALS[d]).join(' – ') });
const degreeKinds = ['maj', 'min', 'dim'];
const sigFrom = (o, r) => pick(o.easy ? o.easySigs : o.sigs, r);
// Wrong notes that could be mistaken for n: its letter with another sign, and its neighbours.
const lookalikes = (n) => ['', '#', 'b'].map((a) => ({ ...n, a })).concat([above(n, 1, 1), above(n, 1, 2), N((n.l + 6) % 7, 4)])
  .filter((x) => plain(x) && pcOf(x) !== pcOf(n));

// --- rhythm ---
const DUR = { w: 4, h: 2, q: 1, e: 0.5 };
const beatsOf = (s) => DUR[s.dur] * (s.dot ? 1.5 : 1);
const SYMS = { w: { dur: 'w' }, h: { dur: 'h' }, q: { dur: 'q' }, e: { dur: 'e' }, hd: { dur: 'h', dot: true }, qd: { dur: 'q', dot: true } };
const BEAT_LABEL = { 4: '4', 3: '3', 2: '2', 1.5: '1½', 1: '1', 0.5: '½' };
const RHYTHMS = {
  // Three notes or more: with two there is only one gap, and any two taps would be right.
  easy: [['q', 'q', 'h'], ['h', 'q', 'q'], ['q', 'q', 'q', 'q'], ['q', 'h', 'q']],
  more: [['e', 'e', 'q', 'h'], ['q', 'e', 'e', 'h'], ['q', 'q', 'e', 'e', 'q'], ['e', 'e', 'e', 'e', 'h']],
  dots: [['qd', 'e', 'h'], ['h', 'qd', 'e'], ['qd', 'e', 'q', 'q'], ['q', 'q', 'qd', 'e']],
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
    const g = N(4, 4), n = r() < 0.5 ? g : pick(range(30, o.easy ? 35 : 36).filter((x) => !same(x, g)), r);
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
    const { choices, answer } = choicesOf(n, o.range ? (clef === 'bass' ? BASS_IN : TREBLE_IN) : pool, 3, r, (x) => ({ staff: { clef, notes: [whole(x)] } }));
    return { prompt: { key: 'askStaffPick', vars: { note: n } }, view: null, sound: null, auto: false, input: 'choice', choices, answer, after: [one(midiOf(n))] };
  },
  // A note on the staff: play that very key (the same letter in another octave isn't it: see sameLetter).
  staffPlay(o, r) {
    const clef = o.clef || 'treble';
    const n = pick(rangeOf(o) || (clef === 'grand' ? GRAND_ALL : clef === 'bass' ? BASS_ALL : TREBLE_ALL), r);
    return { prompt: { key: 'askStaffPlay' }, view: { type: 'both', staff: { clef, notes: [whole(n)] }, keys: keysUnder(n, o) },
      sound: null, auto: false, input: 'keys', choices: null, answer: { midi: midiOf(n), note: n }, after: [one(midiOf(n))] };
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
    const fill = { 2: [['q', 'q'], ['h']], 3: [['q', 'q', 'q'], ['h', 'q'], ['q', 'h']], 4: [['q', 'q', 'q', 'q'], ['h', 'h'], ['w']] }[top];
    const notes = pick(fill, r).map((id) => SYMS[id]);
    return { prompt: { key: 'askTimeSig' }, view: staffView('rhythm', notes, { time: [top, 4], bar: true }), sound: null, auto: false, input: 'choice',
      choices: [2, 3, 4].map((b) => ({ id: String(b), label: { num: String(b) } })), answer: String(top), after: null };
  },
  // A bar with a note missing at its end: which one fits? o.dots: dotted notes too.
  barFill(o, r) {
    const top = pick([3, 4], r);
    const missing = pick(top === 4 && o.dots ? [1, 2, 3, 3] : [1, 2], r);
    const before = { 4: { 1: [['q', 'q', 'q'], ['h', 'q'], ...(o.dots ? [['hd']] : [])], 2: [['q', 'q'], ['h']], 3: [['q']] }, 3: { 1: [['q', 'q'], ['h']], 2: [['q']] } }[top][missing];
    const notes = pick(before, r).map((id) => SYMS[id]);
    const opts = [['q', 1], ['h', 2], ...(o.dots ? [['hd', 3]] : []), ['w', 4]];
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
  // Tap the rhythm (after hearing it once, with four clicks first). o.dots: with a dotted note.
  tapRhythm(o, r) {
    const syms = pick(o.dots ? RHYTHMS.dots : o.easy ? RHYTHMS.easy : [...RHYTHMS.easy, ...RHYTHMS.more], r);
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
    const up = r() < 0.5, whole = r() < 0.5;
    // Meet: a whole step goes from a white key to a white key (not E up, B up, F down or C down).
    const n = N(pick([0, 1, 2, 3, 4, 5, 6].filter((l) => !(o.easy && whole) || !(up ? [2, 6] : [0, 3]).includes(l)), r), 4);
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
  // --- Level 2 ---
  // Two notes on the staff: the interval's number (count both). o.max: the widest, in letters.
  ivNumber(o, r) {
    const max = o.easy ? o.easyMax : o.max;
    const num = 2 + Math.floor(r() * (max - 1)), a = pick(range(28, 39 - (num - 1)), r), b = N((dia(a) + num - 1) % 7, Math.floor((dia(a) + num - 1) / 7));
    const nums = [2, 3, 4, 5, 6, 7, 8].filter((k) => k <= Math.max(max, 5)).sort((x, y) => Math.abs(x - num) - Math.abs(y - num)).slice(0, 4).sort((x, y) => x - y);
    return { prompt: { key: 'askIvNumber' }, view: staffView('treble', [a, b].map((n) => ({ ...whole(n), named: !!o.easy }))), sound: null, auto: false, input: 'choice',
      choices: nums.map((k) => ({ id: String(k), label: { t: 'ivn_' + k } })), answer: String(num), after: ivSound(a, b) };
  },
  // Tap the note a 3rd (4th, 5th…) above, on the white keys.
  ivTapNumber(o, r) {
    const num = 2 + Math.floor(r() * ((o.easy ? o.easyMax : Math.min(o.max, 7)) - 1)), a = pick(WHITES, r);
    const b = N((a.l + num - 1) % 7, a.l + num - 1 > 6 ? 5 : 4);
    return { prompt: { key: 'askIvTapNumber', vars: { iv: tw('ivn_' + num), note: a } }, view: keysFrom(a), sound: null, auto: false,
      input: 'keys', choices: null, answer: { midi: midiOf(b), note: b }, after: ivSound(a, b) };
  },
  // Two keys marked: which interval? (count the half steps)
  ivName(o, r) {
    const set = o.easy && o.easySet ? o.easySet : o.set, iv = pick(set, r);
    let a, b;
    do { a = pick(o.easy ? WHITES : STARTS, r); b = ivAbove(a, iv); } while (!plain(b) || midiOf(b) > WIDE_HI);
    const ids = [iv, ...shuffle(set.filter((x) => x !== iv), r).slice(0, 3)].sort((x, y) => INTERVALS[x][1] - INTERVALS[y][1]);
    return { prompt: { key: 'askIvName' }, view: { type: 'keys', lo: KEYS_LO, hi: WIDE_HI, marks: [midiOf(a), midiOf(b)] }, sound: null, auto: false, input: 'choice',
      choices: ids.map((id) => ({ id, label: { t: 'iv_' + id } })), answer: iv, after: ivSound(a, b) };
  },
  // Tap the note a minor 3rd (perfect 5th…) above.
  ivBuild(o, r) {
    const iv = pick((o.easy && o.easySet ? o.easySet : o.set).filter((x) => x !== 'P8'), r);
    let a, b;
    do { a = pick(o.easy ? WHITES : STARTS, r); b = ivAbove(a, iv); } while (!plain(b));
    return { prompt: { key: 'askIvBuild', vars: { iv: tw('iv_' + iv), note: a } }, view: keysFrom(a), sound: null, auto: false,
      input: 'keys', choices: null, answer: { midi: midiOf(b), note: b }, after: ivSound(a, b) };
  },
  // By ear: which interval? o.groups: the choices offered together.
  ivHear(o, r) {
    const ids = pick(o.easy && o.easyGroups ? o.easyGroups : o.groups, r), iv = pick(ids, r);
    let a;
    do { a = pick(WHITES, r); } while (!ids.every((id) => plain(ivAbove(a, id))));
    return { prompt: { key: o.easy ? 'askHearFirst' : 'askIvHear' }, view: null, sound: byEar(ids, iv, (id, at) => ivSound(a, ivAbove(a, id), at), 1.3, o.easy), auto: true, input: 'choice',
      choices: ids.map((id) => ({ id, label: { t: 'iv_' + id } })), answer: iv, after: null };
  },
  // A major scale with two neighbours lit: half or whole step?
  scaleStep(o, r) {
    const sc = majorScale(sigFrom(o, r)), half = r() < 0.45, i = pick(half ? [2, 6] : [0, 1, 3, 4, 5], r);
    return { prompt: { key: 'askScaleStep' }, view: staffView('treble', sc.map((n, k) => ({ ...whole(n), named: true, ...(k === i || k === i + 1 ? { cls: 'hl' } : {}) }))), sound: null, auto: false, input: 'choice',
      choices: [{ id: 'half', label: { t: 'halfStep' } }, { id: 'whole', label: { t: 'wholeStep' } }], answer: half ? 'half' : 'whole', after: ivSound(sc[i], sc[i + 1]) };
  },
  // A major scale so far: which note comes next?
  scaleNext(o, r) {
    const sc = majorScale(sigFrom(o, r)), i = 2 + Math.floor(r() * 5), n = sc[i];
    const { choices, answer } = choicesOf(n, lookalikes(n), 3, r);
    return { prompt: { key: 'askScaleNext', vars: { key: sc[0] } }, view: staffView('treble', sc.slice(0, i).map((x) => ({ ...whole(x), named: true }))), sound: null, auto: false, input: 'choice',
      choices, answer, after: sc.slice(0, i + 1).map((x, k) => one(midiOf(x), k * 0.22, 0.25)) };
  },
  // By ear: a major scale, or one with a wrong note? In Meet the right one plays first.
  scaleHear(o, r) {
    const sc = majorScale(pick([0, -1, 1], r)).map(midiOf), yes = r() < 0.5, bad = pick([2, 5, 6], r);
    const heard = yes ? sc : sc.map((m, k) => (k === bad ? m - 1 : m));
    const run = (ms, at0) => ms.map((m, k) => one(m, at0 + k * 0.27, 0.27));
    const sound = o.easy ? [...run(sc, 0), ...run(heard, 2.9).map((e, k) => (k ? e : { ...e, mystery: true }))] : run(heard, 0);
    return { prompt: { key: o.easy ? 'askScaleSame' : 'askScaleHear' }, view: null, sound, auto: true, input: 'choice',
      choices: [{ id: 'yes', label: { t: 'ansYes' } }, { id: 'no', label: { t: 'ansNo' } }], answer: yes ? 'yes' : 'no', after: null };
  },
  // Note 5 of G major is…
  scaleNote(o, r) {
    const sc = majorScale(sigFrom(o, r)), i = 1 + Math.floor(r() * 6), n = sc[i];
    const { choices, answer } = choicesOf(n, [...lookalikes(n), ...sc.slice(0, 7).filter((x) => pcOf(x) !== pcOf(n))], 4, r);
    return { prompt: { key: 'askScaleNote', vars: { key: sc[0], n: i + 1 } }, view: null, sound: null, auto: false, input: 'choice', choices, answer,
      after: sc.slice(0, i + 1).map((x, k) => one(midiOf(x), k * 0.22, 0.25)) };
  },
  // Which of four notes isn't in the key?
  scaleOdd(o, r) {
    const sig = sigFrom(o, r), sc = majorScale(sig).slice(0, 7), pcs = sc.map(pcOf);
    // The plain note where the key has a sharp or flat (F in G major), or a black key next to a scale note.
    const out = sc.flatMap((n) => (n.a ? [{ ...n, a: '' }] : [{ ...n, a: sig < 0 ? 'b' : '#' }])).filter((x) => plain(x) && !pcs.includes(pcOf(x)));
    const { choices, answer } = choicesOf(pick(out, r), sc, 4, r);
    return { prompt: { key: 'askScaleOdd', vars: { key: sc[0] } }, view: null, sound: null, auto: false, input: 'choice', choices, answer,
      after: [...sc, above(sc[0], 7, 12)].map((x, k) => one(midiOf(x), k * 0.22, 0.25)) };
  },
  // A key signature: which major key?
  sigName(o, r) {
    const sig = sigFrom(o, r), set = o.easy ? [...o.easySigs, 4 * Math.sign(o.easySigs[0])] : o.sigs;
    const ids = shuffle([sig, ...shuffle(set.filter((x) => x !== sig), r).slice(0, 3)], r);
    return { prompt: { key: 'askSigName' }, view: { type: 'staff', staff: sigStaff(sig) }, sound: null, auto: false, input: 'choice',
      choices: ids.map((k) => ({ id: String(k), label: { key: KEY_NOTES_BY_SIG[k] } })), answer: String(sig), after: chordSound(triadOn(KEY_NOTES_BY_SIG[sig], 'maj')) };
  },
  // Which signature belongs to this key?
  sigPick(o, r) {
    const sig = sigFrom(o, r), set = o.easy ? o.easySigs : o.sigs;
    const ids = shuffle([sig, ...shuffle(set.filter((x) => x !== sig), r).slice(0, 2)], r);
    return { prompt: { key: 'askSigPick', vars: { key: KEY_NOTES_BY_SIG[sig] } }, view: null, sound: null, auto: false, input: 'choice',
      choices: ids.map((k) => ({ id: String(k), label: { staff: sigStaff(k) } })), answer: String(sig), after: chordSound(triadOn(KEY_NOTES_BY_SIG[sig], 'maj')) };
  },
  // A note in a key: what is it called? (the signature counts for every note of that name)
  sigNote(o, r) {
    const sigs = (o.easy ? o.easySigs : o.sigs).filter((x) => Math.abs(x) <= 5), sig = pick(sigs, r);
    const inKey = majorScale(sig).slice(0, 7), signed = r() < 0.65;
    const pool = range(30, 38).map((x) => ({ ...x, a: inKey.find((k) => k.l === x.l).a })).filter((x) => !!x.a === signed);
    const n = pick(pool, r);
    const { choices, answer } = choicesOf(n, lookalikes(n), 3, r);
    return { prompt: { key: 'askSigNote' }, view: { type: 'staff', staff: sigStaff(sig, [{ ...whole(n), acc: '' }]) }, sound: null, auto: false, input: 'choice', choices, answer, after: [one(midiOf(n))] };
  },
  // A signature on the staff: which sharp (flat) is added next?
  sigNext(o, r) {
    const dir = r() < 0.5 ? 1 : -1, shown = 1 + Math.floor(r() * (o.easy ? 2 : 5)), n = signatureNotes(dir * (shown + 1))[shown];
    const { choices, answer } = choicesOf(n, signatureNotes(dir * 6).filter((x) => x.l !== n.l), 4, r);
    return { prompt: { key: dir > 0 ? 'askNextSharp' : 'askNextFlat' }, view: { type: 'staff', staff: sigStaff(dir * shown) }, sound: null, auto: false, input: 'choice', choices, answer, after: [one(midiOf(n))] };
  },
  // How many sharps (flats) does A major have?
  sigCount(o, r) {
    const n = 1 + Math.floor(r() * (o.easy ? 3 : 6)), sig = r() < 0.5 ? n : -n;
    const lo = Math.max(1, Math.min(3, n - Math.floor(r() * 4)));
    return { prompt: { key: sig > 0 ? 'askCountSharps' : 'askCountFlats', vars: { key: KEY_NOTES_BY_SIG[sig] } }, view: null, sound: null, auto: false, input: 'choice',
      choices: range(lo, lo + 3).map((_, i) => ({ id: String(lo + i), label: { num: String(lo + i) } })), answer: String(n), after: chordSound(triadOn(KEY_NOTES_BY_SIG[sig], 'maj')) };
  },
  // Which is the last sharp (flat) of A major?
  sigLast(o, r) {
    const n = 2 + Math.floor(r() * (o.easy ? 2 : 5)), sig = r() < 0.5 ? n : -n, all = signatureNotes(sig), last = all[n - 1];
    const { choices, answer } = choicesOf(last, signatureNotes(Math.sign(sig) * 6).filter((x) => x.l !== last.l), 4, r);
    return { prompt: { key: sig > 0 ? 'askLastSharp' : 'askLastFlat', vars: { key: KEY_NOTES_BY_SIG[sig] } }, view: null, sound: null, auto: false, input: 'choice', choices, answer, after: [one(midiOf(last))] };
  },
  // Which key has one sharp (flat) more than D major?
  circleMore(o, r) {
    const dir = r() < 0.5 ? 1 : -1, from = dir * Math.floor(r() * (o.easy ? 3 : 6));
    return { prompt: { key: dir > 0 ? 'askMoreSharp' : 'askMoreFlat', vars: { key: KEY_NOTES_BY_SIG[from] } }, view: null, sound: null, auto: false, input: 'choice',
      ...keyChoices(from + dir, from, r), after: fifthSound(from, from + dir) };
  },
  // Up (down) a 5th from D: which key?
  circleFifth(o, r) {
    const up = r() < 0.5, dir = up ? 1 : -1, reach = o.easy ? 2 : 5, from = Math.floor(r() * (2 * reach + 1)) - reach;
    return { prompt: { key: up ? 'askFifthUp' : 'askFifthDown', vars: { note: KEY_NOTES_BY_SIG[from] } }, view: null, sound: null, auto: false, input: 'choice',
      ...keyChoices(from + dir, from, r), after: fifthSound(from, from + dir) };
  },
  // The circle with a gap: which key is missing?
  circleGap(o, r) {
    const sig = pick(o.easy ? [-3, -2, -1, 1, 2, 3] : CIRCLE.filter((x) => x), r);
    return { prompt: { key: 'askCircleGap' }, view: { type: 'circle', gap: sig }, sound: null, auto: false, input: 'choice', ...keyChoices(sig, null, r), after: fifthSound(sig - 1, sig) };
  },
  // --- Level 3: the chords of a key ---
  // Which chord is built on the 2nd note of C major?
  dcBuild(o, r) {
    const sig = sigFrom(o, r), d = 1 + Math.floor(r() * (o.easy ? 5 : 6)), right = chordOf(sig, d), rest = shuffle(range(0, 5).map((_, k) => chordOf(sig, k)), r);
    return { prompt: { key: 'askDcBuild', vars: { key: majorScale(sig)[0], n: d + 1 } }, view: null, sound: null, auto: false, input: 'choice',
      ...chordChoices(right, o.easy ? rest : [otherKind(right), ...rest], r), after: chordsSound(sig, [d]) };
  },
  // Which chord belongs to G major? (the others have a note the key doesn't have)
  dcBelongs(o, r) {
    const sig = sigFrom(o, r), d = Math.floor(r() * 6), wrong = shuffle(range(0, 5).map((_, k) => k).filter((k) => k !== d), r).map((k) => otherKind(chordOf(sig, k)));
    return { prompt: { key: 'askDcBelongs', vars: { key: majorScale(sig)[0] } }, view: null, sound: null, auto: false, input: 'choice', ...chordChoices(chordOf(sig, d), wrong, r), after: chordsSound(sig, [0, d]) };
  },
  // Which one does not?
  dcOut(o, r) {
    const sig = sigFrom(o, r), d = Math.floor(r() * 6), out = otherKind(chordOf(sig, d)), wrong = shuffle(range(0, 5).map((_, k) => k).filter((k) => k !== d), r).map((k) => chordOf(sig, k));
    return { prompt: { key: 'askDcOut', vars: { key: majorScale(sig)[0] } }, view: null, sound: null, auto: false, input: 'choice', ...chordChoices(out, wrong, r), after: chordSound(triadOn(out, out.q)) };
  },
  // The chord on the 6th note: major, minor or diminished?
  dcKind(o, r) {
    const sig = sigFrom(o, r), d = Math.floor(r() * 7);
    return { prompt: { key: 'askDcKind', vars: { key: majorScale(sig)[0], n: d + 1 } }, view: null, sound: null, auto: false, input: 'choice',
      choices: degreeKinds.map((id) => ({ id, label: { t: 'tr_' + id } })), answer: DEGREE_Q[d], after: chordsSound(sig, [d]) };
  },
  // On which note is there a minor chord?
  dcWhich(o, r) {
    const d = Math.floor(r() * 7), q = DEGREE_Q[d], wrong = shuffle(DEGREE_Q.map((x, k) => k).filter((k) => DEGREE_Q[k] !== q), r).slice(0, 3);
    return { prompt: { key: { maj: 'askDcMaj', min: 'askDcMin', dim: 'askDcDim' }[q] }, view: null, sound: null, auto: false, input: 'choice',
      choices: [d, ...wrong].sort((a, b) => a - b).map((k) => ({ id: String(k + 1), label: { num: String(k + 1) } })), answer: String(d + 1), after: chordsSound(0, [d]) };
  },
  // What is IV in D major?
  rnName(o, r) {
    const sig = sigFrom(o, r), d = Math.floor(r() * (o.easy ? 6 : 7)), right = chordOf(sig, d), rest = shuffle(range(0, 5).map((_, k) => chordOf(sig, k)), r);
    return { prompt: { key: 'askRnName', vars: { key: majorScale(sig)[0], r: NUMERALS[d] } }, view: null, sound: null, auto: false, input: 'choice',
      ...chordChoices(right, o.easy ? rest : [otherKind(right), ...rest], r), after: chordsSound(sig, [0, d]) };
  },
  // Am in C major is…? (also: capitals or small letters)
  rnWhich(o, r) {
    const sig = sigFrom(o, r), d = Math.floor(r() * (o.easy ? 6 : 7)), right = NUMERALS[d], swapped = right === right.toUpperCase() ? right.toLowerCase() : right.replace('°', '').toUpperCase();
    return { prompt: { key: 'askRnWhich', vars: { key: majorScale(sig)[0], x: { label: { chord: chordOf(sig, d) } } } }, view: null, sound: null, auto: false, input: 'choice',
      ...chordChoices(right, [...(o.easy ? [] : [swapped]), ...shuffle(NUMERALS.slice(0, 6), r)], r, (x) => ({ text: x }), (x) => x), after: chordsSound(sig, [0, d]) };
  },
  // The tonic or the dominant of a key.
  tdName(o, r) {
    const sig = sigFrom(o, r), d = r() < 0.4 ? 0 : 4;
    return { prompt: { key: d ? 'askDominant' : 'askTonic', vars: { key: majorScale(sig)[0] } }, view: null, sound: null, auto: false, input: 'choice',
      ...chordChoices(chordOf(sig, d), shuffle([0, 3, 4, 5, 1].filter((k) => k !== d), r).map((k) => chordOf(sig, k)), r), after: chordsSound(sig, d ? [4, 0] : [0]) };
  },
  // The note that leans up to home: the 7th.
  leadNote(o, r) {
    const sc = majorScale(sigFrom(o, r)), n = sc[6], { choices, answer } = choicesOf(n, [...lookalikes(n).filter((x) => pcOf(x) !== pcOf(sc[0])).slice(0, 1), sc[1], sc[3], sc[4]], 4, r);
    return { prompt: { key: 'askLeadNote', vars: { key: sc[0] } }, view: null, sound: null, auto: false, input: 'choice', choices, answer, after: [one(midiOf(n), 0, 0.6), one(midiOf(sc[7]), 0.6, 1)] };
  },
  // By ear: does it end at home?
  endHome(o, r) {
    const home = r() < 0.5, list = pick(home ? [[0, 3, 4, 0], [0, 5, 4, 0]] : [[0, 5, 3, 4], [0, 3, 0, 4], ...(o.easy ? [] : [[0, 4, 0, 3]])], r);
    return { prompt: { key: 'askEndHome' }, view: null, sound: chordsSound(sigFrom(o, r), list), auto: true, input: 'choice',
      choices: ['home', 'away'].map((id) => ({ id, label: { t: 'ends_' + id } })), answer: home ? 'home' : 'away', after: null };
  },
  // From the last two chords, written: how does it end?
  endName(o, r) {
    const id = pick(Object.keys(ENDINGS), r), [a, b] = ENDINGS[id].slice(-2), sig = sigFrom(o, r), letters = r() < 0.6;
    const label = (d) => ({ label: letters ? { chord: chordOf(sig, d) } : { text: NUMERALS[d] } });
    return { prompt: { key: letters ? 'askEndIn' : 'askEnd', vars: { ...(letters ? { key: majorScale(sig)[0] } : {}), a: label(a), b: label(b) } }, view: null, sound: null, auto: false, input: 'choice',
      choices: Object.keys(ENDINGS).map((x) => ({ id: x, label: { t: 'end_' + x } })), answer: id, after: chordsSound(sig, [a, b]) };
  },
  // The same by ear.
  endHear(o, r) {
    const ids = o.easy ? pick([['done', 'wait'], ['done', 'surprise'], ['wait', 'surprise']], r) : pick([['done', 'wait', 'surprise'], ['done', 'wait', 'amen', 'surprise']], r), id = pick(ids, r);
    return { prompt: { key: 'askEndHear' }, view: null, sound: chordsSound(sigFrom(o, r), ENDINGS[id]), auto: true, input: 'choice',
      choices: ids.map((x) => ({ id: x, label: { t: 'end_' + x } })), answer: id, after: null };
  },
  // I – V – vi – IV in G major: which chords?
  rowName(o, r) {
    const sig = sigFrom(o, r), list = pick(ORDERS, r), wrong = shuffle(ORDERS.filter((x) => x !== list), r);
    return { prompt: { key: 'askRowName', vars: { key: majorScale(sig)[0], r: inNumerals(list).text } }, view: null, sound: null, auto: false, input: 'choice',
      ...chordChoices(list, wrong, r, inLetters(sig), String), after: chordsSound(sig, list) };
  },
  // And back: which numerals?
  rowWhich(o, r) {
    const sig = sigFrom(o, r), list = pick(ORDERS, r), wrong = shuffle(ORDERS.filter((x) => x !== list), r);
    return { prompt: { key: 'askRowWhich', vars: { key: majorScale(sig)[0], x: { label: inLetters(sig)(list) } } }, view: null, sound: null, auto: false, input: 'choice',
      ...chordChoices(list, wrong, r, inNumerals, String), after: chordsSound(sig, list) };
  },
  // Which of three stacks is a triad (every other note)?
  triadPick(o, r) {
    const a = pick(range(29, 33), r), up = (...st) => [a, ...st.map((k) => N((dia(a) + k) % 7, Math.floor((dia(a) + k) / 7)))];
    const wrong = shuffle(o.easy ? [[3, 6], [3, 5]] : [[2, 5], [3, 5], [2, 6], [3, 6]], r).slice(0, 2);
    const ids = shuffle([[2, 4], ...wrong], r);
    return { prompt: { key: 'askTriadPick' }, view: null, sound: null, auto: false, input: 'choice',
      choices: ids.map((st) => ({ id: st.join(), label: { staff: { clef: 'treble', notes: stackOf(up(...st)) } } })), answer: '2,4', after: chordSound(up(2, 4)) };
  },
  // Root, third, fifth: one is missing.
  triadMissing(o, r) {
    const root = pick(WHITES.filter((x) => x.l !== 6), r), at = (k) => N((root.l + k) % 7, root.l + k > 6 ? 5 : 4);
    const tri = [root, at(2), at(4)], gone = o.easy ? 1 : pick([1, 2], r), n = tri[gone];
    const { choices, answer } = choicesOf(n, WHITES.filter((x) => !tri.some((y) => y.l === x.l)), 4, r);
    return { prompt: { key: gone === 1 ? 'askTriadThird' : 'askTriadFifth', vars: { note: root } }, view: staffView('treble', stackOf(tri.filter((_, k) => k !== gone))), sound: null, auto: false, input: 'choice',
      choices, answer, after: chordSound(tri) };
  },
  // Tap the third or the fifth of a triad on the white keys.
  triadTap(o, r) {
    const root = pick(WHITES.filter((x) => x.l !== 6), r), fifth = r() < 0.5, k = root.l + (fifth ? 4 : 2), n = N(k % 7, k > 6 ? 5 : 4);
    return { prompt: { key: fifth ? 'askTapFifth' : 'askTapThird', vars: { note: root } }, view: keysFrom(root), sound: null, auto: false,
      input: 'keys', choices: null, answer: { midi: midiOf(n), note: n }, after: [one(midiOf(root), 0, 0.4), one(midiOf(n), 0.45, 0.6)] };
  },
  // Three keys marked: which kind of triad?
  triadKind(o, r) {
    const q = pick(o.set, r);
    let tri;
    do { tri = triadOn(pick(o.easy ? WHITES : STARTS, r), q); } while (!tri.every(plain) || midiOf(tri[2]) > WIDE_HI);
    return { prompt: { key: 'askTriadKind' }, view: { type: 'keys', lo: KEYS_LO, hi: WIDE_HI, marks: tri.map(midiOf) }, sound: null, auto: false, input: 'choice',
      choices: o.set.map((id) => ({ id, label: { t: 'tr_' + id } })), answer: q, after: chordSound(tri) };
  },
  // By ear: which kind of triad?
  triadHear(o, r) {
    const ids = pick(o.groups, r), q = pick(ids, r);
    let root;
    do { root = pick(WHITES, r); } while (!ids.every((id) => triadOn(root, id).every(plain)));
    return { prompt: { key: o.easy ? 'askHearFirst' : 'askTriadHear' }, view: null, sound: byEar(ids, q, (id, at) => chordSound(triadOn(root, id), at, 1.1), 1.4, o.easy), auto: true, input: 'choice',
      choices: ids.map((id) => ({ id, label: { t: 'tr_' + id } })), answer: q, after: null };
  },
  // A triad on the staff: what is it called? (C, Cm, Cdim, Caug)
  triadName(o, r) {
    const q = pick(o.set, r);
    let tri;
    do { tri = triadOn(pick(o.easy ? WHITES : STARTS, r), q); } while (!tri.every(plain));
    const chord = (n, k) => ({ chord: { l: n.l, a: n.a || '', q: k } }), others = shuffle(o.set.filter((x) => x !== q), r);
    const notRoot = pick(tri.slice(1), r);
    const labels = shuffle([chord(tri[0], q), chord(tri[0], others[0]), chord(notRoot, q), others[1] ? chord(tri[0], others[1]) : chord(notRoot, others[0])], r);
    return { prompt: { key: 'askTriadName' }, view: staffView('treble', stackOf(tri)), sound: null, auto: false, input: 'choice',
      choices: labels.map((label, i) => ({ id: i, label })), answer: labels.findIndex((x) => x.chord.l === tri[0].l && x.chord.a === (tri[0].a || '') && x.chord.q === q), after: chordSound(tri) };
  },
  // From major to minor (or back): what does the third become?
  triadTurn(o, r) {
    const toMinor = o.easy || r() < 0.6, from = toMinor ? 'maj' : 'min', to = toMinor ? 'min' : 'maj';
    let a, b;
    do { const root = pick(o.easy ? WHITES : STARTS, r); a = triadOn(root, from); b = triadOn(root, to); } while (!a.every(plain) || !b.every(plain));
    const { choices, answer } = choicesOf(b[1], [...lookalikes(b[1]), above(b[1], 1, 1), above(b[1], 1, 2)].filter((x) => plain(x) && pcOf(x) !== pcOf(b[1])), 3, r);
    return { prompt: { key: toMinor ? 'askToMinor' : 'askToMajor', vars: { note: a[0], third: a[1] } }, view: staffView('treble', stackOf(a)), sound: null, auto: false, input: 'choice',
      choices, answer, after: [...chordSound(a, 0, 0.7), ...chordSound(b, 0.8, 1.1)] };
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

export const sameLetter = (q, midi) => q.input === 'keys' && q.answer.midi !== undefined && midi !== q.answer.midi && (midi - q.answer.midi) % 12 === 0;

// --- the course ---
const U = (id, kinds, learn) => ({ id, kinds, learn });
const S = (id, units) => ({ id, units });
const play = (...ms) => ms.map((m, i) => one(m, i * 0.6, 0.55));
// Units with draft: true are only there with ?new in the address, until Drephie has tried them
// (music-theory.js: every lesson is open then, and nothing is saved).
export const NEW = typeof location !== 'undefined' && new URLSearchParams(location.search).has('new');
const draft = (unit) => ({ ...unit, draft: true });
const KEY9 = { sigs: [0, 1, 2, 3, 4, -1, -2, -3, -4], easySigs: [0, 1, -1] };   // Level 3: up to four sharps or flats
export const ALL_SECTIONS = [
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
    U('lengths', [['noteBeats', {}], ['longer', {}], ['noteOrRest', {}]], { view: { type: 'staff', staff: { clef: 'rhythm', notes: ['w', 'h', 'q', 'e'].flatMap((id) => [{ ...SYMS[id], name: BEAT_LABEL[DUR[id]] }, { ...SYMS[id], rest: true }]) } }, demos: [{ label: { t: 'demoWhole' }, sound: rhythmSound(['w']) }, { label: { t: 'demoHalf' }, sound: rhythmSound(['h', 'h']) }, { label: { t: 'demoQuarter' }, sound: rhythmSound(['q', 'q', 'q', 'q']) }, { label: { t: 'demoEighth' }, sound: rhythmSound(['e', 'e', 'e', 'e']) }] }),
    U('bars', [['timeSig', {}], ['barFill', {}], ['tapRhythm', {}]], { view: { type: 'staff', staff: { clef: 'rhythm', notes: [SYMS.h, SYMS.q, SYMS.q], time: [4, 4], bar: true } }, demos: [{ label: { t: 'demoWaltz' }, sound: [...rhythmSound(['q', 'q', 'q', 'q', 'q', 'q'])].map((e, i) => ({ ...e, notes: [i % 3 ? 72 : 60] })) }, { label: { t: 'demoFour' }, sound: [...rhythmSound(['q', 'q', 'q', 'q', 'q', 'q', 'q', 'q'])].map((e, i) => ({ ...e, notes: [i % 4 ? 72 : 60] })) }] }),
    U('dots', [['dotted', {}], ['barFill', { dots: true }], ['tapRhythm', { dots: true }]], { view: { type: 'staff', staff: { clef: 'rhythm', notes: ['h', 'hd', 'q', 'qd'].map((id) => ({ ...SYMS[id], name: BEAT_LABEL[beatsOf(SYMS[id])] })) } }, demos: [{ label: { t: 'demoDotHalf' }, sound: rhythmSound(['hd', 'q']) }, { label: { t: 'demoDotQuarter' }, sound: rhythmSound(['qd', 'e', 'h']) }] }),
  ]),
  S('sharps', [
    U('blackKeys', [['blackName', {}], ['findSharp', {}], ['signMeaning', {}]], { view: { type: 'keys', lo: 60, hi: 71, marks: [65, 66] }, demos: [{ label: { note: N(3, 4) }, sound: [one(65)] }, { label: { note: N(3, 4, '#') }, sound: [one(66)] }, { label: { note: N(6, 4, 'b') }, sound: [one(70)] }] }),
    U('steps', [['halfWhole', {}], ['otherName', {}], ['stepFrom', {}]], { view: { type: 'keys', lo: 60, hi: 71, marks: [64, 65] }, demos: [{ label: { t: 'halfStep' }, sound: play(64, 65) }, { label: { t: 'wholeStep' }, sound: play(64, 66) }] }),
  ]),
  S('bass', [
    // The same way as the treble staff: three notes at a time from the bottom line up, then outside the staff.
    U('bassLow', [['staffName', { clef: 'bass', range: [18, 20] }], ['staffPick', { clef: 'bass', range: [18, 20] }], ['staffPlay', { clef: 'bass', range: [18, 20] }]], { view: { type: 'staff', staff: { clef: 'bass', notes: [N(4, 2), N(5, 2), N(6, 2)].map((n) => ({ ...whole(n), named: true })) } }, demos: [{ label: { t: 'demoUp' }, sound: play(43, 45, 47) }] }),
    U('bassMid', [['staffName', { clef: 'bass', range: [18, 23], easyRange: [21, 23] }], ['staffPick', { clef: 'bass', range: [18, 23], easyRange: [21, 23] }], ['staffPlay', { clef: 'bass', range: [18, 23], easyRange: [21, 23] }]], { view: { type: 'staff', staff: { clef: 'bass', notes: [N(0, 3), N(1, 3), N(2, 3)].map((n) => ({ ...whole(n), named: true })) } }, demos: [{ label: { t: 'demoUp' }, sound: play(48, 50, 52) }] }),
    U('bassTop', [['staffName', { clef: 'bass', range: [18, 26], easyRange: [24, 26] }], ['staffPick', { clef: 'bass', range: [18, 26], easyRange: [24, 26] }], ['staffPlay', { clef: 'bass', range: [18, 26], easyRange: [24, 26] }]], { view: { type: 'staff', staff: { clef: 'bass', notes: [N(3, 3), N(4, 3), N(5, 3)].map((n) => ({ ...whole(n), named: true })) } }, demos: [{ label: { t: 'demoUp' }, sound: play(53, 55, 57) }, { label: { t: 'demoLines' }, sound: play(43, 47, 50, 53, 57) }, { label: { t: 'demoSpaces' }, sound: play(45, 48, 52, 55) }] }),
    U('bassClef', [['staffName', { clef: 'bass', range: [17, 28], easyNotes: [17, 27, 28] }], ['staffPick', { clef: 'bass', range: [17, 28], easyNotes: [17, 27, 28] }], ['staffPlay', { clef: 'bass', range: [17, 28], easyNotes: [17, 27, 28] }]], { view: { type: 'staff', staff: { clef: 'bass', notes: [N(3, 2), N(6, 3), N(0, 4)].map((n) => ({ ...whole(n), named: true })) } }, demos: [{ label: { note: N(3, 2) }, sound: [one(41)] }, { label: { note: N(6, 3) }, sound: [one(59)] }, { label: { note: N(0, 4) }, sound: [one(60)] }] }),
    U('grandStaff', [['staffName', { clef: 'grand' }], ['aboveBelow', {}], ['staffPlay', { clef: 'grand' }]], { view: { type: 'staff', staff: { clef: 'grand', notes: [whole(N(0, 4)), { ...whole(N(0, 4)), staff: 'bass' }] } }, demos: [{ label: { note: N(0, 4) }, sound: [one(60)] }, { label: { t: 'demoBoth' }, sound: play(48, 55, 60, 64, 67, 72) }] }),
  ]),
  // --- Level 2: Building blocks ---
  S('intervals', [
    U('ivCount', [['ivNumber', { max: 8, easyMax: 5 }], ['ivTapNumber', { max: 7, easyMax: 5 }]], { view: { type: 'staff', staff: { clef: 'treble', notes: [N(0, 4), N(1, 4), N(2, 4)].map((n, i) => ({ ...whole(n), named: true, ...(i === 1 ? {} : { cls: 'hl' }) })) } }, demos: [{ label: tw('ivn_2'), sound: ivSound(N(0, 4), N(1, 4)) }, { label: tw('ivn_3'), sound: ivSound(N(0, 4), N(2, 4)) }, { label: tw('ivn_5'), sound: ivSound(N(0, 4), N(4, 4)) }] }),
    U('ivThirds', [['ivName', { set: ['m2', 'M2', 'm3', 'M3'] }], ['ivHear', { groups: [['m3', 'M3'], ['m2', 'M2']], easyGroups: [['m3', 'M3']] }], ['ivBuild', { set: ['m2', 'M2', 'm3', 'M3'], easySet: ['m3', 'M3'] }]], { view: { type: 'keys', lo: 60, hi: 71, marks: [60, 63, 64] }, demos: [{ label: tw('iv_m3'), sound: ivSound(N(0, 4), N(2, 4, 'b')) }, { label: tw('iv_M3'), sound: ivSound(N(0, 4), N(2, 4)) }, { label: tw('iv_m2'), sound: ivSound(N(0, 4), N(1, 4, 'b')) }, { label: tw('iv_M2'), sound: ivSound(N(0, 4), N(1, 4)) }] }),
    U('ivPerfect', [['ivName', { set: ['m3', 'M3', 'P4', 'P5', 'P8'], easySet: ['P4', 'P5', 'P8'] }], ['ivHear', { groups: [['P4', 'P5', 'P8']], easyGroups: [['P4', 'P8'], ['P5', 'P8'], ['P4', 'P5']] }], ['ivBuild', { set: ['m3', 'M3', 'P4', 'P5'], easySet: ['P4', 'P5'] }]], { view: { type: 'keys', lo: 60, hi: 76, marks: [60, 65, 67, 72] }, demos: [{ label: tw('iv_P4'), sound: ivSound(N(0, 4), N(3, 4)) }, { label: tw('iv_P5'), sound: ivSound(N(0, 4), N(4, 4)) }, { label: tw('iv_P8'), sound: ivSound(N(0, 4), N(0, 5)) }] }),
    U('ivSixths', [['ivName', { set: ['P5', 'm6', 'M6', 'm7', 'M7', 'P8'], easySet: ['m6', 'M6', 'm7', 'M7'] }], ['ivHear', { groups: [['m6', 'M6'], ['m7', 'M7'], ['M6', 'M7'], ['m6', 'P8']], easyGroups: [['m6', 'M6'], ['m7', 'M7']] }], ['ivBuild', { set: ['P5', 'm6', 'M6', 'm7', 'M7'], easySet: ['m6', 'M6', 'm7', 'M7'] }]], { view: { type: 'keys', lo: 60, hi: 76, marks: [60, 68, 69, 70, 71] }, demos: [{ label: tw('iv_m6'), sound: ivSound(N(0, 4), N(5, 4, 'b')) }, { label: tw('iv_M6'), sound: ivSound(N(0, 4), N(5, 4)) }, { label: tw('iv_m7'), sound: ivSound(N(0, 4), N(6, 4, 'b')) }, { label: tw('iv_M7'), sound: ivSound(N(0, 4), N(6, 4)) }] }),
  ]),
  S('majorScale', [
    U('scalePattern', [['scaleStep', { sigs: [0, 1, -1], easySigs: [0] }], ['scaleNext', { sigs: [0, 1, -1], easySigs: [0] }], ['scaleHear', {}]], { view: { type: 'staff', staff: { clef: 'treble', notes: majorScale(0).map((n) => ({ ...whole(n), named: true })) } }, demos: [{ label: { t: 'demoScale' }, sound: play(60, 62, 64, 65, 67, 69, 71, 72) }, { label: { t: 'demoScaleDown' }, sound: play(72, 71, 69, 67, 65, 64, 62, 60) }] }),
    U('scaleKeys', [['scaleNext', { sigs: [1, 2, 3, 4, -1, -2, -3, -4], easySigs: [1, -1, 2] }], ['scaleNote', { sigs: [0, 1, 2, 3, 4, -1, -2, -3, -4], easySigs: [1, -1, 2] }], ['scaleOdd', { sigs: [1, 2, 3, 4, -1, -2, -3, -4], easySigs: [1, -1, 2] }]], { view: { type: 'staff', staff: { clef: 'treble', notes: majorScale(1).map((n) => ({ ...whole(n), named: true, ...(n.a ? { cls: 'hl' } : {}) })) } }, demos: [1, -1, 2].map((k) => ({ label: { key: KEY_NOTES_BY_SIG[k] }, sound: majorScale(k).map((n, i) => one(midiOf(n), i * 0.35, 0.35)) })) }),
  ]),
  S('signatures', [
    U('sigSharps', [['sigName', { sigs: [0, 1, 2, 3, 4, 5], easySigs: [1, 2, 3, 0] }], ['sigPick', { sigs: [0, 1, 2, 3, 4, 5], easySigs: [1, 2, 3, 0] }], ['sigNote', { sigs: [1, 2, 3, 4, 5], easySigs: [1, 2, 3] }]], { view: { type: 'staff', staff: sigStaff(2, [{ ...whole(N(1, 5)), cls: 'hl', named: true }]) }, demos: [1, 2, 3].map((k) => ({ label: { key: KEY_NOTES_BY_SIG[k] }, sound: chordSound(triadOn(KEY_NOTES_BY_SIG[k], 'maj')) })) }),
    U('sigFlats', [['sigName', { sigs: [-1, -2, -3, -4, -5, -6, 0, 1, 2, 3], easySigs: [-1, -2, -3, 0] }], ['sigPick', { sigs: [-1, -2, -3, -4, -5, -6, 0, 1, 2, 3], easySigs: [-1, -2, -3, 0] }], ['sigNote', { sigs: [-1, -2, -3, -4, -5, 1, 2, 3], easySigs: [-1, -2, -3] }]], { view: { type: 'staff', staff: sigStaff(-3, [{ ...whole(N(2, 5)), acc: '', cls: 'hl' }]) }, demos: [-1, -2, -3].map((k) => ({ label: { key: KEY_NOTES_BY_SIG[k] }, sound: chordSound(triadOn(KEY_NOTES_BY_SIG[k], 'maj')) })) }),
    draft(U('sigOrder', [['sigNext', {}], ['sigCount', {}], ['sigLast', {}]], { view: { type: 'staff', staff: { clef: 'treble', notes: signatureNotes(6).map((n) => ({ ...whole({ ...n, o: n.l > 4 ? 4 : 5 }), named: true })) } },
      demos: [{ label: { t: 'demoSharps' }, sound: play(...signatureNotes(6).map((n) => midiOf(n))) }, { label: { t: 'demoFlats' }, sound: play(...signatureNotes(-6).map((n) => midiOf(n))) }] })),
    draft(U('circle', [['circleGap', {}], ['circleMore', {}], ['circleFifth', {}]], { view: { type: 'circle', counts: true },
      demos: [1, -1].map((d) => ({ label: { t: d > 0 ? 'demoFifthsUp' : 'demoFifthsDown' }, sound: [0, 1, 2, 3].flatMap((k) => chordSound(triadOn(KEY_NOTES_BY_SIG[d * k], 'maj'), k * 0.8, k === 3 ? 1.2 : 0.7)) })) })),
  ]),
  S('triads', [
    U('triadBuild', [['triadPick', {}], ['triadMissing', {}], ['triadTap', {}]], { view: { type: 'staff', staff: { clef: 'treble', notes: [...[N(0, 4), N(2, 4), N(4, 4)].map((n) => ({ ...whole(n), named: true })), ...stackOf([N(0, 4), N(2, 4), N(4, 4)], { cls: 'hl' })] } }, demos: [{ label: { t: 'demoOneByOne' }, sound: play(60, 64, 67) }, { label: { t: 'demoTogether' }, sound: chordSound([N(0, 4), N(2, 4), N(4, 4)]) }] }),
    U('triadMajMin', [['triadKind', { set: ['maj', 'min'] }], ['triadHear', { groups: [['maj', 'min']] }], ['triadName', { set: ['maj', 'min'] }], ['triadTurn', {}]], { view: { type: 'keys', lo: 60, hi: 71, marks: [60, 64, 67] }, demos: [{ label: { t: 'tr_maj' }, sound: chordSound(triadOn(N(0, 4), 'maj')) }, { label: { t: 'tr_min' }, sound: chordSound(triadOn(N(0, 4), 'min')) }] }),
    U('triadDimAug', [['triadKind', { set: ['maj', 'min', 'dim', 'aug'] }], ['triadHear', { groups: [['maj', 'aug'], ['min', 'dim'], ['dim', 'aug']] }], ['triadName', { set: ['maj', 'min', 'dim', 'aug'] }]], { view: { type: 'staff', staff: { clef: 'treble', notes: [...stackOf(triadOn(N(0, 4), 'dim')), ...stackOf(triadOn(N(0, 4), 'aug'))] } }, demos: ['min', 'dim', 'maj', 'aug'].map((q) => ({ label: { t: 'tr_' + q }, sound: chordSound(triadOn(N(0, 4), q)) })) }),
  ]),
  // --- Level 3: Chords and keys (drafts: specs/music-theory-level3.md) ---
  { ...S('keyChords', [
    U('dcEvery', [['dcBuild', KEY9], ['dcBelongs', KEY9], ['dcOut', KEY9]], { view: { type: 'staff', staff: { clef: 'treble', notes: [0, 1, 2, 3, 4, 5, 6].flatMap((d) => stackOf(triadOn(majorScale(0)[d], DEGREE_Q[d]))) } }, demos: [{ label: { t: 'demoAllChords' }, sound: chordsSound(0, [0, 1, 2, 3, 4, 5, 6, 0]) }] }),
    U('dcKinds', [['dcKind', KEY9], ['dcWhich', KEY9], ['dcBuild', KEY9]], { view: { type: 'staff', staff: { clef: 'treble', notes: [0, 1, 2, 3, 4, 5, 6].flatMap((d) => stackOf(triadOn(majorScale(0)[d], DEGREE_Q[d]))) } }, demos: [{ label: { t: 'demoMajors' }, sound: chordsSound(0, [0, 3, 4]) }, { label: { t: 'demoMinors' }, sound: chordsSound(0, [1, 2, 5]) }, { label: { t: 'demoDim' }, sound: chordsSound(0, [6, 0]) }] }),
    U('numerals', [['rnName', KEY9], ['rnWhich', KEY9], ['dcKind', KEY9]], { view: { type: 'staff', staff: { clef: 'treble', notes: [0, 1, 2, 3, 4, 5, 6].flatMap((d) => stackOf(triadOn(majorScale(0)[d], DEGREE_Q[d]))) } }, demos: [{ label: { t: 'demoOneFourFive' }, sound: chordsSound(0, [0, 3, 4, 0]) }] }),
  ]), draft: true },
  { ...S('homeAway', [
    U('tonicDom', [['tdName', KEY9], ['endHome', KEY9], ['leadNote', KEY9]], { view: { type: 'staff', staff: { clef: 'treble', notes: [4, 0].flatMap((d) => stackOf(triadOn(majorScale(0)[d], DEGREE_Q[d]))) } }, demos: [{ label: { t: 'demoAway' }, sound: chordsSound(0, [0, 3, 4]) }, { label: { t: 'demoHome' }, sound: chordsSound(0, [0, 3, 4, 0]) }] }),
    U('endings', [['endName', KEY9], ['endHear', KEY9]], { view: null, demos: [...Object.keys(ENDINGS).map((id) => ({ label: { t: 'end_' + id }, sound: chordsSound(0, ENDINGS[id]) }))] }),
    U('fourChords', [['rowName', KEY9], ['rowWhich', KEY9]], { view: { type: 'staff', staff: { clef: 'treble', notes: [0, 4, 5, 3].flatMap((d) => stackOf(triadOn(majorScale(0)[d], DEGREE_Q[d]))) } }, demos: [{ label: { t: 'demoRow1' }, sound: chordsSound(0, [0, 4, 5, 3]) }, { label: { t: 'demoRow2' }, sound: chordsSound(0, [0, 5, 3, 4]) }] }),
  ]), draft: true },
];
export const SECTIONS = ALL_SECTIONS.filter((s) => NEW || !s.draft).map((s) => ({ ...s, units: s.units.filter((u) => NEW || !u.draft) }));
// Units that were part of another one until 2026-12-26, or came after it in a section some had finished: whoever had done that one keeps its stars here too,
// so nobody loses a finished section, a musician or a level. carryStars(saved) works on { lesson id: stars }.
const SPLIT_FROM = { dots: 'bars', bassLow: 'bassClef', bassMid: 'bassClef', bassTop: 'bassClef', sigOrder: 'sigFlats', circle: 'sigFlats' };
export const carryStars = (saved) => {
  const out = { ...saved };
  Object.entries(SPLIT_FROM).forEach(([unit, old]) => ['meet', 'practise', 'mix'].forEach((type) => {
    if (!out[`${unit}-${type}`] && out[`${old}-${type}`]) out[`${unit}-${type}`] = out[`${old}-${type}`];
  }));
  return out;
};
export const LEVELS = [{ id: 'l1', sections: [0, 1, 2, 3, 4] }, { id: 'l2', sections: [5, 6, 7, 8] }, ...(NEW ? [{ id: 'l3', sections: [9, 10] }] : [])];
export const levelOfSection = (si) => LEVELS.findIndex((l) => l.sections.includes(si));

export const unitById = (id) => SECTIONS.flatMap((s) => s.units).find((u) => u.id === id) || null;
export const LESSONS = [];
SECTIONS.forEach((sec, si) => {
  sec.units.forEach((unit, ui) => {
    const own = (easy) => unit.kinds.map(([kind, opts]) => ({ w: 1, kind, opts: { ...opts, easy }, unit: unit.id }));
    const earlier = [];
    SECTIONS.forEach((s2, sj) => s2.units.forEach((u2, uj) => { if (sj < si || (sj === si && uj < ui)) earlier.push(...u2.kinds.map(([kind, opts]) => [kind, opts, u2.id])); }));
    const mix = earlier.length
      ? [...own(false), ...earlier.map(([kind, opts, from]) => ({ w: unit.kinds.length / earlier.length, kind, opts, unit: from }))]
      : own(false);
    [['meet', own(true)], ['practise', own(false)], ['mix', mix]].forEach(([type, pools]) => {
      LESSONS.push({ id: `${unit.id}-${type}`, index: LESSONS.length, section: si, unit: ui, type, pools });
    });
  });
  const pools = sec.units.flatMap((u) => u.kinds.map(([kind, opts]) => ({ w: 1, kind, opts, unit: u.id })));
  LESSONS.push({ id: `${sec.id}-check`, index: LESSONS.length, section: si, unit: -1, type: 'check', pools });
});

// One lesson being played.
// What makes a question the same one for the person answering: its words, its picture and its answer.
const askedAs = (q) => JSON.stringify([q.prompt, q.view, q.choices ? q.choices.find((c) => String(c.id) === String(q.answer))?.label : q.answer, q.auto ? q.sound : 0]);
export function createRun(pools, { random = Math.random, length = LESSON_LENGTH, fixed = null, first = [] } = {}) {
  const redo = [], seen = new Map();   // seen: each question asked -> when
  let asked = 0, firstRight = 0, prevKind = null;
  const fresh = () => {
    if (fixed) return fixed[asked];
    if (asked < first.length) return { ...first[asked] };
    const choices = pools.filter((p) => p.kind !== prevKind);
    const list = choices.length ? choices : pools;
    let x = random() * list.reduce((a, p) => a + p.w, 0);
    const p = list.find((pp) => (x -= pp.w) < 0) || list[list.length - 1];
    // One not asked yet in this lesson; when all have been, the one asked longest ago.
    let best = null, age = Infinity;
    for (let k = 0; k < 16 && age >= 0; k++) {
      const q = makeQuestion(p.kind, p.opts, random), at = seen.get(askedAs(q)) ?? -1;
      if (at < age) { best = q; age = at; }
    }
    if (p.unit) best.unit = p.unit;   // whose card explains it (kept with a mistake, for Review)
    return best;
  };
  const run = {
    total: fixed ? fixed.length : length,
    get asked() { return asked; },
    get firstRight() { return firstRight; },
    get redoCount() { return redo.length; },
    next() {
      let q = null;
      if (asked < run.total) { q = fresh(); q.first = true; seen.set(askedAs(q), asked); asked++; } else if (redo.length) { q = redo.shift(); q.first = false; }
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
// Its lessons all done, the Checkpoint not counted: then the Checkpoint is a lesson like the others, and
// 14 of 15 is only asked of someone skipping ahead.
export const lessonsDone = (stars, si) => LESSONS.every((l) => l.section !== si || l.type === 'check' || stars[l.index] > 0);
export const levelDone = (stars, k = 0) => LEVELS[k].sections.every((si) => sectionDone(stars, si));
export const courseDone = (stars) => LEVELS.every((_, k) => levelDone(stars, k));

// --- the band ---
export const MUSICIANS = ['piano', 'voice', 'drums', 'bass', 'guitar', 'strings', 'organ', 'epiano', 'synth'];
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
    // Level 2's players are soft: strings hold the chord, the organ its root and fifth, the electric piano
    // answers on beats 2 and 4, the synth repeats the chord's top note on the off-beats.
    if (on.has('strings')) ev.push({ part: 'strings', notes: ch, at: t0, dur: (last ? 3 : 3.8) * BAND_BEAT, vel: 0.22 });
    if (on.has('organ')) ev.push({ part: 'organ', notes: [ROOTS[bar] + 12, ROOTS[bar] + 19], at: t0, dur: (last ? 3 : 3.8) * BAND_BEAT, vel: 0.2 });
    if (on.has('epiano') && !last) [1, 3].forEach((b) => ev.push({ part: 'epiano', notes: ch.map((m) => m + 12), at: t0 + b * BAND_BEAT, dur: 0.5 * BAND_BEAT, vel: 0.28 }));
    if (on.has('synth') && !last) [0, 1, 2, 3].forEach((b) => ev.push({ part: 'synth', notes: [ch[2] + 12], at: t0 + (b + 0.5) * BAND_BEAT, dur: 0.3 * BAND_BEAT, vel: 0.2 }));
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
  ...SECTIONS.map((s, si) => ({ id: `sec-${s.id}`, art: MUSICIANS[si], section: si })).filter((c) => c.art),   // the drafts of Level 3 have no musicians yet
  { id: 'level1', art: 'trophy' }, { id: 'level2', art: 'blocks' },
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
  LEVELS.forEach((_, k) => { if (levelDone(stars, k)) won.add(`level${k + 1}`); });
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
  };
  LEVELS.forEach((lv, k) => {
    const ls = LESSONS.filter((l) => lv.sections.includes(l.section));
    near[`level${k + 1}`] = ls.filter((l) => stars[l.index] > 0).length / ls.length;
  });
  SECTIONS.forEach((s, si) => {
    const ls = LESSONS.map((l, i) => [l, i]).filter(([l]) => l.section === si);
    near[`sec-${s.id}`] = ls.filter(([, i]) => stars[i] > 0).length / ls.length;
  });
  let best = null;
  CARDS.forEach((c) => { if (!owned.includes(c.id) && (near[c.id] ?? 0) < 1 && (!best || (near[c.id] ?? 0) > near[best])) best = c.id; });
  return best;
}

// --- Review: the questions missed, kept as they were asked ---
// The unit isn't compared: mistakes kept before 2026-12-26 don't have it.
const bare = ({ first, unit, ...q }) => JSON.stringify(q);
const sameQuestion = (a, b) => bare(a) === bare(b);
export function noteMistake(list, q) {
  const clean = { ...q };
  delete clean.first;
  return [clean, ...list.filter((x) => !sameQuestion(x, clean))].slice(0, 30);
}
export const forgetMistake = (list, q) => list.filter((x) => !sameQuestion(x, q));
// "Play this note" was kept with a keyboard of one octave, where a high C was the middle one (until 2026-12-20): drawn again.
export const repairQuestion = (q) => {
  const s = q.view?.staff?.notes?.[0];
  if (q.kind !== 'staffPlay' || !s || q.answer?.midi !== undefined) return q;
  const n = N(s.letter, s.octave, s.acc || '');
  return { ...q, view: { ...q.view, keys: keysUnder(n, { clef: q.view.staff.clef }) }, answer: { midi: midiOf(n), note: n } };
};
export const validQuestion = (q) => !!q && typeof q === 'object' && KINDS.includes(q.kind) && ['choice', 'keys', 'tap'].includes(q.input)
  && q.prompt && typeof q.prompt.key === 'string' && q.answer !== undefined && (q.input !== 'choice' || Array.isArray(q.choices));
export const mixFirst = (list, pools) => list.filter((q) => pools.some((p) => p.kind === q.kind)).slice(-3).reverse();
export function reviewRun(list, { random = Math.random } = {}) {
  if (list.length < REVIEW_MIN) return null;
  return createRun([], { fixed: shuffle(list, random).slice(0, LESSON_LENGTH).map((q) => ({ ...q })) });
}

export { dayKey, daysBetween, recordDay, streakNow, addToGoal, goalToday, GOALS } from '../shared/streak.js';
export { SYMS, beatsOf };
