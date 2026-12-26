/* harmony-trainer/course.js: the Harmony Trainer's course (spec:
 * specs/harmony-trainer.md): 9 sections, 31 units of 3 lessons (meet,
 * practise, mix) and a checkpoint per section. Pure: no DOM, no Tone, no
 * storage. Notes are MIDI numbers (C4 = 60); the music comes from ./parts.js
 * (made by rule, never composed).
 * Tested by tests/harmony-trainer.html and tests/tools/run-harmony-trainer-test.js.
 *
 *   SECTIONS  [{ id, ear, units: [{ id, what, ear, meet, practise, learn, earOnly }] }]
 *     ear: true for section A (hearing only: questions, no singing)
 *     unit.what   the part's name for "Which one is …?" (a strings key, 'w_…')
 *     unit.ear    question kinds before you sing: 'updown' | 'pick'
 *     unit.meet   the exercise spec of its first lesson; unit.practise [spec, spec]
 *     unit.learn  the Learn card's buttons: ['melody', 'part', 'both'] or, in
 *                 section A, ['both', 'clash'] or interval names
 *     Strings: 's_<section id>' (its name), 'u_<unit id>' (the unit's name and
 *     the Learn card's title), 'u_<unit id>_t' (the Learn card's text).
 *   LESSONS   every lesson in path order: { id, index, section, unit, type:
 *             'meet' | 'practise' | 'mix' | 'check' } (81 + 8 checkpoints)
 *   lessonPlan(i) -> { lesson, learn, ear, questions: [qspec], exercises: [{ spec, rounds }] }
 *     learn: the unit (its Learn card first) or null; exercises' unit: the id
 *     of the unit it comes from (its name); ear: true for a
 *     questions-only lesson. rounds: help per round ('with' | 'shown' | 'ear',
 *     parts.js roundPlan). Meet: Learn card, 2 questions, one exercise sung 3
 *     times (with, shown, by ear); practise: 1 question, two exercises a
 *     little faster sung twice (shown, by ear); mix: three exercises from this
 *     unit and the one before, by ear; checkpoint: one exercise per unit, by
 *     ear. Section A: Learn card and 6 questions; checkpoint 8. Section I (minor):
 *     its first unit (earOnly: Major or minor?) is questions only, 6 a lesson;
 *     the checkpoint adds 2 of them to its exercises.
 *   partName(spec)  what you sing in it, a strings key ('w_3up'), read from the exercise's rule
 *   FEEDBACK_LATE(type, help)  true: the bars fill only after the round (by ear, mix, check)
 *   makeQuestion(qspec, { random, voice }) -> { kind, prompt, what, choices, answer, events, key }
 *     kinds: 'updown' (is the second voice above or below: 'above' | 'below'),
 *     'clash' (which of two clashes: 1 | 2; one has your note a half step off,
 *     above or below, while the chord beneath holds the right note, so they rub),
 *     'interval' (which interval: 'uni' | 'oct' | '5th' | '3rd' | '6th'),
 *     'pick' (which one is your part: 1 | 2; the other is a step off).
 *     'majmin' (major or minor: 'major' | 'minor'; what: 'chord', 'arp' or 'tune'; noKey:
 *     true, the key isn't played first). updown and pick follow the spec's mode.
 *     events: [{ at, dur, kind: 'melody' | 'part' | 'other' | 'chord', midi | notes, opt }]
 *     in seconds; opt: 1 or 2 for the two versions of 'clash' and 'pick'.
 *     key: the transpose (parts.js midiOf), for the key played first (keyIntro).
 *   fairQuestion(qspec, before, opts)  makeQuestion, but no answer so often that it can be guessed
 *   learnDemos(unit, voice) -> [{ label, events }]  the Learn card's buttons
 *   STAR_3 = 0.9, STAR_2 = 0.7, CHECK_PASS = 0.85
 *   starsFor(share)  3 (90% in tune or right at the first try), 2 (70%), 1
 *   CHECK_PASS: a checkpoint passed at 85% gives its stars to every lesson of its section
 *   lessonOpen(stars, i), nextLesson(stars), checkpointSkip(stars, i, got):
 *     shared/ui/course-path.js's rules on this course's lessons
 *   intervalAs(q, iv) -> the events of a "Which interval?" question with another interval on the same low note
 *   IV_SEMIS  { uni: 0, oct: 12, '5th': 7, '3rd': 4, '6th': 9 } (the interval names' sizes)
 */
import { buildExercise, midiOf, pitchOf, MODES, VOICES } from './parts.js';
import { lessonOpenIn, nextLessonIn, skipSection } from '../shared/ui/course-path.js';

const ex = (prog, pat, rule, bpm, { mode, ...more } = {}) => ({ prog, melody: { pat, ...more }, rule, bpm, ...(mode ? { mode } : {}) });
const MIN = { mode: 'minor' }, HARM = { mode: 'harmonic' };
const by = (n, oct = 0) => ({ kind: 'interval', by: n, oct });
const voices = (part) => ({ kind: 'voice', part });
const UP3 = by(2), DOWN3 = by(-2);
const SING = ['melody', 'part', 'both'];

// Open sounds: the note below would make the 5th or the 4th a tritone (Si–Fa), so those melodies turn upwards ('up').
export const SECTIONS = [
  { id: 'hear', ear: true, units: [
    { id: 'updown', learn: ['melody', 'part', 'both'] },
    { id: 'clash', learn: ['both', 'clash'] },
    { id: 'interval', learn: ['uni', 'oct', '5th', '3rd', '6th'] },
  ] },
  { id: 'hold', units: [
    { id: 'unison', what: 'w_uni', ear: ['pick', 'pick'], meet: ex('I2', 'hold', by(0), 60, { on: 'root' }),
      practise: [ex('I-IV-V-I', 'hold', by(7), 63, { on: 'near' }), ex('I-V-I', 'hold', by(-7), 66, { on: 'near' })] },
    { id: 'fifth', what: 'w_5up', ear: ['updown', 'pick'], meet: ex('I2', 'hold', by(4), 60, { on: 'root' }),
      practise: [ex('I-IV-I', 'hold', by(4), 66, { on: 'root' }), ex('I-V-I', 'halves', by(4), 70, { on: 'root' })] },
    { id: 'third-up', what: 'w_3up', ear: ['updown', 'pick'], meet: ex('I2', 'hold', UP3, 63, { on: 'root' }),
      practise: [ex('I-IV-V-I', 'hold', UP3, 70, { on: 'root' }), ex('I3', 'halves', UP3, 74, { on: 'near' })] },
    { id: 'third-down', what: 'w_3down', ear: ['updown', 'pick'], meet: ex('I2', 'hold', DOWN3, 66, { on: 'third' }),
      practise: [ex('I-IV-V-I', 'hold', DOWN3, 74, { on: 'third' }), ex('I-V-I', 'halves', DOWN3, 80, { on: 'near' })] },
  ] },
  { id: 'above', units: [
    { id: 'together', what: 'w_3up', ear: ['updown', 'pick'], meet: ex('I-IV-V-I', 'steps', UP3, 66, { end: true }),
      practise: [ex('I-V-vi-IV', 'steps', UP3, 72, { end: true }), ex('I-IV-I-V', 'neighbor', UP3, 74, { on: 'near' })] },
    { id: 'scale', what: 'w_3up', ear: ['pick', 'pick'], meet: ex(null, 'scaleUp', UP3, 70),
      practise: [ex(null, 'scaleDown', UP3, 80), ex(null, 'scale8', UP3, 76)] },
    { id: 'arps', what: 'w_3up', ear: ['pick', 'pick'], meet: ex('I-IV-V-I', 'arp', UP3, 84, { end: true }),
      practise: [ex('I-vi-IV-V', 'run', UP3, 88), ex('I-IV-V-I', 'arp8', UP3, 92, { end: true })] },
  ] },
  { id: 'below', units: [
    { id: 'third-below', what: 'w_3down', ear: ['updown', 'pick'], meet: ex('I-IV-V-I', 'halves', DOWN3, 60, { on: 'near', end: true }),
      practise: [ex('I-V-I', 'steps', DOWN3, 66, { end: true }), ex('I-vi-IV-V', 'neighbor', DOWN3, 72, { on: 'near' })] },
    { id: 'sixth-below', what: 'w_6down', ear: ['updown', 'pick'], meet: ex('I-IV-V-I', 'halves', by(2, -1), 72, { on: 'near', end: true }),
      practise: [ex('I-V-vi-IV', 'steps', by(2, -1), 80, { end: true }), ex('I-IV-I-V', 'arp', by(2, -1), 84)] },
    { id: 'below-mixed', what: 'w_3down', ear: ['pick', 'pick'], meet: ex('I-IV-V-I', 'arp', DOWN3, 88, { end: true }),
      practise: [ex('I-vi-IV-V', 'run', DOWN3, 92), ex('I-IV-V-I', 'leap', DOWN3, 100, { end: true })] },
  ] },
  { id: 'open', units: [
    { id: 'fifth-open', what: 'w_5up', ear: ['updown', 'pick'], meet: ex('I-IV-V-I', 'hold', by(4), 60, { on: 'root' }),
      practise: [ex('I-vi-IV-V', 'hold', by(4), 72, { on: 'root' }), ex('I-IV-I-V', 'neighbor', by(4), 80, { on: 'root', turn: 'up' })] },
    { id: 'fourth', what: 'w_4up', ear: ['updown', 'pick'], meet: ex('I-IV-V-I', 'hold', by(3), 72, { on: 'fifth' }),
      practise: [ex('I-V-vi-IV', 'hold', by(3), 80, { on: 'fifth' }), ex('I-IV-I-V', 'neighbor', by(3), 84, { on: 'fifth', turn: 'up' })] },
    { id: 'open-moving', what: 'w_open', ear: ['pick', 'pick'], meet: ex('I-IV-V-I', 'rootFifth', { kind: 'open' }, 80),
      practise: [ex('I-vi-IV-V', 'rootFifth4', { kind: 'open' }, 92), ex('I-IV-I-V', 'rootFifth4', { kind: 'open' }, 100)] },
  ] },
  { id: 'chords', units: [
    { id: 'hold-note', what: 'w_chord', ear: ['updown', 'pick'], meet: ex('I-IV-V-I', 'neighbor', { kind: 'hold', dir: 1 }, 66, { on: 'near' }),
      practise: [ex('I-vi-IV-V', 'steps', { kind: 'hold', dir: 1 }, 72), ex('I-V-vi-IV', 'arp', { kind: 'hold', dir: 1 }, 80)] },
    { id: 'switch', what: 'w_chord', ear: ['pick', 'pick'], meet: ex('I-IV-V-I', 'hold', { kind: 'alt', by: [2, 4] }, 66, { on: 'root' }),
      practise: [ex('I-vi-IV-V', 'neighbor', { kind: 'alt', by: [2, 4] }, 76, { on: 'root' }), ex('I-IV-I-V', 'halves', { kind: 'alt', by: [2, 4] }, 84, { on: 'root' })] },
    { id: 'line', what: 'w_chord', ear: ['updown', 'pick'], meet: ex('I-IV-V-I', 'steps', { kind: 'hold', dir: -1, per: 'half' }, 72, { end: true }),
      practise: [ex('I-V-vi-IV', 'arp', { kind: 'hold', dir: -1, per: 'half' }, 84), ex('I-vi-IV-V', 'run', { kind: 'hold', dir: -1, per: 'half' }, 92)] },
    { id: 'pop', what: 'w_3up', ear: ['pick', 'pick'], meet: ex('I-V-vi-IV', 'steps', UP3, 80),
      practise: [ex('I-V-vi-IV', 'arp', UP3, 88), ex('I-V-vi-IV', 'run', UP3, 100)] },
  ] },
  { id: 'three', units: [
    { id: 'bottom', what: 'w_bottom', ear: ['pick', 'pick'], meet: ex('I-IV-V-I', 'voices', voices(0), 60),
      practise: [ex('I-vi-IV-V', 'voices', voices(0), 66), ex('I-IV-I-V|vi-IV-V-I', 'voices', voices(0), 72)] },
    { id: 'middle', what: 'w_middle', ear: ['pick', 'pick'], meet: ex('I-IV-V-I', 'voices', voices(1), 66),
      practise: [ex('I-V-vi-IV', 'voices', voices(1), 72), ex('I-vi-IV-V|I-V-IV-I', 'voices', voices(1), 80)] },
    { id: 'top', what: 'w_top', ear: ['pick', 'pick'], meet: ex('I-IV-V-I', 'voices', voices(2), 72),
      practise: [ex('I-vi-IV-V', 'voices', voices(2), 80), ex('I-IV-I-V|vi-IV-V-I', 'voices', voices(2), 88)] },
    { id: 'switch-parts', what: 'w_chord', ear: ['pick', 'pick'], meet: ex('I-IV-V-I', 'voices', voices([0, 1, 2, 1]), 80),
      practise: [ex('I-V-vi-IV', 'voices', voices([2, 1, 0, 1]), 88), ex('I-vi-IV-V|I-V-IV-I', 'voices', voices([0, 1, 2, 1]), 100)] },
  ] },
  { id: 'backing', units: [
    { id: 'oohs', what: 'w_chord', ear: ['updown', 'pick'], meet: ex('I-IV-V-I', 'steps', { kind: 'hold', dir: -1 }, 72, { end: true }),
      practise: [ex('I-V-vi-IV', 'arp', { kind: 'hold', dir: -1 }, 84), ex('I-vi-IV-V', 'run', { kind: 'hold', dir: -1 }, 96)] },
    { id: 'echo', what: 'w_3down', ear: ['pick', 'pick'], meet: ex('I-I-IV-IV', 'echo', { kind: 'echo' }, 72),
      practise: [ex('I-I-V-V', 'echo', { kind: 'echo' }, 84), ex('vi-vi-IV-IV', 'echo', { kind: 'echo' }, 96)] },
    { id: 'answer', what: 'w_3down', ear: ['pick', 'pick'], meet: ex('I-I-V-V', 'answer', { kind: 'answer' }, 72),
      practise: [ex('I-I-IV-IV', 'answer', { kind: 'answer' }, 84), ex('vi-vi-IV-IV', 'answer', { kind: 'answer' }, 100)] },
  ] },
  // Section I (Drephie, 2026-11-26): natural minor first, then harmonic.
  { id: 'minor', units: [
    { id: 'majmin', earOnly: true, learn: ['major', 'minor'] },
    { id: 'minor-above', what: 'w_3up', ear: ['updown', 'pick'], meet: ex('i-iv-v-i', 'hold', UP3, 63, { on: 'root', ...MIN }),
      practise: [ex('i-VI-III-VII', 'steps', UP3, 72, { end: true, ...MIN }), ex('i-iv-v-i', 'arp', UP3, 80, { end: true, ...MIN })] },
    { id: 'minor-below', what: 'w_3down', ear: ['updown', 'pick'], meet: ex('i-iv-v-i', 'halves', DOWN3, 66, { on: 'near', end: true, ...MIN }),
      practise: [ex('i-VI-III-VII', 'steps', by(2, -1), 76, { end: true, ...MIN }), ex('i-VI-VII-i', 'arp', DOWN3, 84, { end: true, ...MIN })] },
    { id: 'minor-chords', what: 'w_chord', ear: ['updown', 'pick'], meet: ex('i-iv-v-i', 'neighbor', { kind: 'hold', dir: 1 }, 66, { on: 'near', ...MIN }),
      practise: [ex('i-iv-V-i', 'halves', UP3, 72, { on: 'near', end: true, ...HARM }), ex('i-VI-III-VII', 'steps', { kind: 'hold', dir: -1 }, 80, MIN)] },
  ] },
];
for (const s of SECTIONS) for (const u of s.units) if (!u.learn) u.learn = SING;

// Mix and checkpoint exercises use another progression where the pattern allows it.
const OTHER_PROG = { 'I2': 'I-IV-I', 'I3': 'I-IV-V-I', 'I-IV-I': 'I-V-I', 'I-V-I': 'I-IV-I', 'I-IV-V-I': 'I-ii-V-I', 'I-V-vi-IV': 'vi-IV-I-V',
  'I-vi-IV-V': 'I-IV-vi-V', 'I-IV-I-V': 'I-IV-V-I', 'I-IV-I-V|vi-IV-V-I': 'I-vi-IV-V|I-V-IV-I', 'I-vi-IV-V|I-V-IV-I': 'I-IV-I-V|vi-IV-V-I',
  'I-I-IV-IV': 'I-I-V-V', 'I-I-V-V': 'vi-vi-IV-IV', 'vi-vi-IV-IV': 'I-I-IV-IV',
  'i-iv-v-i': 'i-VI-VII-i', 'i-VI-III-VII': 'i-VI-iv-V', 'i-VI-VII-i': 'i-iv-v-i', 'i-iv-V-i': 'i-VI-iv-V', 'i-VI-iv-V': 'i-iv-V-i' };
const varied = (spec, bpmUp = 0) => ({ ...spec, prog: spec.prog ? (OTHER_PROG[spec.prog] || spec.prog) : null, bpm: Math.min(100, spec.bpm + bpmUp) });

export const LESSONS = [];
SECTIONS.forEach((s, si) => {
  s.units.forEach((u, ui) => {
    for (const type of ['meet', 'practise', 'mix']) LESSONS.push({ id: `${s.id}.${u.id}.${type}`, section: si, unit: ui, type });
  });
  LESSONS.push({ id: `${s.id}.check`, section: si, unit: null, type: 'check' });
});
LESSONS.forEach((l, i) => { l.index = i; });

export const STAR_3 = 0.9, STAR_2 = 0.7, CHECK_PASS = 0.85;
export const starsFor = (share) => (share >= STAR_3 - 1e-9 ? 3 : share >= STAR_2 - 1e-9 ? 2 : 1);
export const FEEDBACK_LATE = (type, help) => help === 'ear' || type === 'mix' || type === 'check';

// The unit before this one (in this section, or the last of the section before).
function unitBefore(si, ui) {
  if (ui > 0) return SECTIONS[si].units[ui - 1].earOnly ? null : SECTIONS[si].units[ui - 1];
  for (let s = si - 1; s >= 0; s--) if (!SECTIONS[s].ear) return SECTIONS[s].units[SECTIONS[s].units.length - 1];
  return null;
}

// Questions for section A: each unit's kind, mixed in its mix lesson and the checkpoint.
const EAR_Q = {
  updown: { meet: { kind: 'updown', steps: [4, 7] }, practise: { kind: 'updown', steps: [2, 5] }, mix: { kind: 'updown', steps: [2, 4, 5, 7] } },
  clash: { meet: { kind: 'clash', len: 1 }, practise: { kind: 'clash', len: 3 }, mix: { kind: 'clash', len: 3 } },
  majmin: { meet: { kind: 'majmin', what: 'chord' }, practise: { kind: 'majmin', what: 'arp' }, mix: { kind: 'majmin', what: 'tune' } },
  interval: { meet: { kind: 'interval', ivs: ['uni', 'oct', '5th'] }, practise: { kind: 'interval', ivs: ['uni', 'oct', '5th', '3rd'] }, mix: { kind: 'interval', ivs: ['uni', 'oct', '5th', '3rd', '6th'] } },
};

// What you sing in an exercise, as a strings key: from its rule, so the words always match the notes.
export function partName(spec) {
  const { kind, by, oct, dir, part } = spec.rule;
  if (kind === 'interval') return oct === -1 ? 'w_6down' : { 0: 'w_same', 7: 'w_octup', '-7': 'w_octdown', 2: 'w_3up', '-2': 'w_3down', 3: 'w_4up', 4: 'w_5up' }[by];
  if (kind === 'voice') return Array.isArray(part) ? `w_parts_${part.join('')}` : ['w_bottom', 'w_middle', 'w_top'][part];
  return kind === 'alt' ? 'w_alt' : kind === 'open' ? 'w_5or4' : kind === 'hold' ? (dir > 0 ? 'w_holdup' : 'w_holddown') : 'w_3down';
}

export function lessonPlan(i) {
  const lesson = LESSONS[i], sec = SECTIONS[lesson.section], unit = lesson.unit === null ? null : sec.units[lesson.unit];
  if (sec.ear) {
    let questions;
    if (lesson.type === 'check') questions = Array.from({ length: 8 }, (_, k) => EAR_Q[sec.units[k % 3].id].mix);
    else if (lesson.type === 'mix') {
      // This unit's harder questions, every other one from the unit before.
      const before = sec.units[Math.max(0, lesson.unit - 1)];
      questions = Array.from({ length: 6 }, (_, k) => (k % 2 ? EAR_Q[before.id].practise : EAR_Q[unit.id].mix));
    }
    else questions = Array.from({ length: 6 }, () => EAR_Q[unit.id][lesson.type]);
    return { lesson, learn: lesson.type === 'meet' ? unit : null, ear: true, questions, exercises: [] };
  }
  if (unit && unit.earOnly) {
    // A questions-only unit in a singing section (Major or minor?): 6 questions, harder in the mix.
    const qs = lesson.type === 'mix' ? Array.from({ length: 6 }, (_, k) => EAR_Q[unit.id][k % 2 ? 'practise' : 'mix']) : Array.from({ length: 6 }, () => EAR_Q[unit.id][lesson.type]);
    return { lesson, learn: lesson.type === 'meet' ? unit : null, ear: true, questions: qs, exercises: [] };
  }
  const q = (u, kind, spec = u.meet) => ({ kind, unit: u.id, spec, what: spec.rule.kind === 'interval' ? partName(spec) : u.what });
  if (lesson.type === 'meet') {
    return { lesson, learn: unit, ear: false, questions: unit.ear.map((k) => q(unit, k)), exercises: [{ spec: unit.meet, unit: unit.id, rounds: ['with', 'shown', 'ear'] }] };
  }
  if (lesson.type === 'practise') {
    return { lesson, learn: null, ear: false, questions: [q(unit, unit.ear[unit.ear.length - 1], unit.practise[0])],
      exercises: unit.practise.map((spec) => ({ spec, unit: unit.id, rounds: ['shown', 'ear'] })) };
  }
  if (lesson.type === 'mix') {
    const before = unitBefore(lesson.section, lesson.unit) || unit;
    return { lesson, learn: null, ear: false, questions: [],
      exercises: [[unit, varied(unit.practise[1], 4)], [before, varied(before.practise[0], 4)], [unit, varied(unit.meet, 12)]].map(([u, spec]) => ({ spec, unit: u.id, rounds: ['ear'] })) };
  }
  return { lesson, learn: null, ear: false, questions: sec.units.filter((u) => u.earOnly).flatMap((u) => [EAR_Q[u.id].mix, EAR_Q[u.id].mix]),
    exercises: sec.units.filter((u) => !u.earOnly).map((u) => ({ spec: varied(u.practise[1]), unit: u.id, rounds: ['ear'] })) };
}

// --- QUESTIONS ---
export const IV_SEMIS = { uni: 0, oct: 12, '5th': 7, '3rd': 4, '6th': 9 };
const IV_STEPS = { uni: 0, oct: 7, '5th': 4, '3rd': 2, '6th': 5 };
const pickOf = (list, random) => list[Math.floor(random() * list.length) % list.length];

// A key whose Do sits a little under the voice's middle.
function questionKey(voice, random) {
  const mid = VOICES[voice] || VOICES.soprano;
  const k = Math.floor(random() * 12) % 12;
  let tonic = 48 + k;
  while (tonic < mid - 7) tonic += 12;
  while (tonic > mid + 4) tonic -= 12;
  return tonic - 60;   // the transpose for midiOf
}
const triad = (T, deg) => [0, 2, 4].map((o) => midiOf(deg + o, T) - 12);

// In the key, like the question itself: a 3rd may be minor. Only the 5th is always 7 half steps (on Si the key's own is a tritone).
export const intervalAs = (q, iv) => {
  const lo = q.events[0].midi, base = [0, 1, 2, 3, 4, 5, 6].find((b) => midiOf(b, q.key) === lo);
  const hi = iv === '5th' ? lo + 7 : midiOf(base + IV_STEPS[iv], q.key);
  return q.events.map((e) => (e.kind === 'part' ? { ...e, midi: hi } : e));
};
export function makeQuestion(qs, { random = Math.random, voice = 'soprano' } = {}) {
  if (qs.kind === 'updown') {
    const T = questionKey(voice, random), mode = (qs.spec && qs.spec.mode) || 'major', h = MODES[mode].home;
    const m = pickOf([h, h + 2, h + 4], random), st = pickOf(qs.steps || [2, 4, 5, 7], random), up = random() < 0.5;
    const mel = pitchOf(m, T, mode), sec = pitchOf(m + (up ? st : -st), T, mode);
    return { kind: 'updown', prompt: 'q_updown', choices: ['above', 'below'], answer: up ? 'above' : 'below', key: T, mode,
      events: [{ at: 0, dur: 1.1, kind: 'melody', midi: mel }, { at: 1.3, dur: 1.8, kind: 'melody', midi: mel }, { at: 1.3, dur: 1.8, kind: 'part', midi: sec }] };
  }
  if (qs.kind === 'clash') {
    const T = questionKey(voice, random);
    const len = qs.len || 1, bad = random() < 0.5 ? 1 : 2, which = Math.floor(random() * len) % len;
    const start = len === 1 ? pickOf([0, 2], random) : 0;
    const off = random() < 0.5 ? -1 : 1;
    const dur = len === 1 ? 1.6 : 0.7, gap = 0.5, D = len * dur;
    const events = [];
    for (const opt of [1, 2]) {
      const at0 = (opt - 1) * (D + gap);
      for (let k = 0; k < len; k++) {
        const s = len === 1 ? start : [0, 2, 4][k];
        // The chord holds both notes (Sol and Si: the V chord), so your note a
        // half step off (never a chord note) rubs against the chord's own copy.
        events.push({ at: at0 + k * dur, dur, kind: 'chord', notes: triad(T, s === 4 ? 4 : 0), opt });
        events.push({ at: at0 + k * dur, dur, kind: 'melody', midi: midiOf(s, T), opt });
        events.push({ at: at0 + k * dur, dur, kind: 'part', midi: midiOf(s + 2, T) + (opt === bad && k === which ? off : 0), opt });
      }
    }
    return { kind: 'clash', prompt: 'q_clash', choices: [1, 2], answer: bad, events, key: T };
  }
  if (qs.kind === 'majmin') {
    // Major or minor: the same chord with a major or a minor 3rd (Do Mi Sol or Do Mi♭ Sol);
    // 'arp': its notes one by one, then together; 'tune': a melody with its chords
    // in a major key or in its relative minor (Do major or La minor). No key first: it would tell.
    const T = questionKey(voice, random), minor = random() < 0.5, answer = minor ? 'minor' : 'major';
    const r = midiOf(0, T), tri = [r, r + (minor ? 3 : 4), r + 7];
    let events;
    if (qs.what === 'tune') {
      const spec = minor ? ex('i-iv-v-i', 'steps', UP3, 92, { end: true, ...MIN }) : ex('I-IV-V-I', 'steps', UP3, 92, { end: true });
      // In a different key each time: always Do and La would tell.
      const e = buildExercise(spec, { voice, shift: Math.floor(random() * 9) - 4 }), beat = 60 / e.bpm;
      events = [...e.chords.map((c) => ({ at: c.b0 * beat, dur: (c.b1 - c.b0) * beat, kind: 'chord', notes: c.notes })),
        ...e.melody.map((n) => ({ at: n.b0 * beat, dur: (n.b1 - n.b0) * beat, kind: 'melody', midi: n.midi }))];
    } else if (qs.what === 'arp') {
      events = [...[...tri, r + 12].map((m, k) => ({ at: k * 0.4, dur: 0.38, kind: 'melody', midi: m })), { at: 1.7, dur: 1.6, kind: 'chord', notes: [r - 12, ...tri] }];
    } else events = [{ at: 0, dur: 1.8, kind: 'chord', notes: [r - 12, ...tri] }];
    return { kind: 'majmin', prompt: 'q_majmin', choices: ['major', 'minor'], answer, events, key: T, noKey: true };
  }
  if (qs.kind === 'interval') {
    const T = questionKey(voice, random);
    const iv = pickOf(qs.ivs, random);
    const base = pickOf(iv === '5th' ? [0, 1, 2, 3, 4, 5] : [0, 1, 2, 3, 4, 5, 6], random);
    const lo = midiOf(base, T), hi = midiOf(base + IV_STEPS[iv], T);
    return { kind: 'interval', prompt: 'q_interval', choices: qs.ivs.slice(), answer: iv, key: T,
      events: [{ at: 0, dur: 0.9, kind: 'melody', midi: lo }, { at: 1.0, dur: 0.9, kind: 'part', midi: hi }, { at: 2.1, dur: 1.8, kind: 'melody', midi: lo }, { at: 2.1, dur: 1.8, kind: 'part', midi: hi }] };
  }
  if (qs.kind === 'pick') {
    const e = buildExercise(qs.spec, { voice });
    const beat = 60 / e.bpm, until = Math.min(e.beats, e.chords[0].b1 + (e.chords[1] ? e.chords[1].b1 - e.chords[1].b0 : 0), 8);
    const right = random() < 0.5 ? 1 : 2, dir = random() < 0.5 ? 1 : -1;
    const D = until * beat, gap = 0.6, events = [];
    const inWin = (n) => n.b0 < until - 1e-9;
    for (const opt of [1, 2]) {
      const at0 = (opt - 1) * (D + gap), seg = (n) => ({ at: at0 + n.b0 * beat, dur: (Math.min(n.b1, until) - n.b0) * beat, opt });
      for (const c of e.chords.filter(inWin)) events.push({ ...seg(c), kind: 'chord', notes: c.notes });
      for (const n of e.melody.filter(inWin)) events.push({ ...seg(n), kind: 'melody', midi: n.midi });
      for (const line of e.others) for (const n of line.filter(inWin)) events.push({ ...seg(n), kind: 'other', midi: n.midi });
      for (const n of e.part.filter(inWin)) {
        // The other version: every note a step of the scale off (too far or too close).
        let midi = n.midi;
        if (opt !== right) midi = pitchOf(n.s + dir, e.transpose, e.mode);
        events.push({ ...seg(n), kind: 'part', midi });
      }
    }
    return { kind: 'pick', prompt: 'q_pick', what: qs.what, choices: [1, 2], answer: right, events, key: e.transpose, mode: e.mode };
  }
  throw new Error(`unknown question ${qs.kind}`);
}

// A question for a lesson that has had others: before = the answers of the same kind so far.
// Never the same answer more than 3 times in a row, nor more than 4 times when there are two to choose from.
export function fairQuestion(qs, before = [], opts = {}) {
  const fair = (q) => !(before.length >= 3 && before.slice(-3).every((a) => a === q.answer)) && before.filter((a) => a === q.answer).length < 4;
  let q = makeQuestion(qs, opts);
  for (let k = 0; k < 30 && !fair(q); k++) q = makeQuestion(qs, opts);
  return q;
}

// --- THE LEARN CARD'S BUTTONS ---
export function learnDemos(unit, voice = 'soprano') {
  if (unit.id === 'majmin') {
    // The same melody, in Do major and then in La minor (its relative minor: the same notes, La as home).
    return [['major', ex('I-IV-V-I', 'steps', UP3, 84, { end: true })], ['minor', ex('i-iv-v-i', 'steps', UP3, 84, { end: true, ...MIN })]].map(([label, spec]) => {
      const e = buildExercise(spec, { voice }), beat = 60 / e.bpm;
      return { label, events: [...e.chords.map((c) => ({ at: c.b0 * beat, dur: (c.b1 - c.b0) * beat, kind: 'chord', notes: c.notes })),
        ...e.melody.map((n) => ({ at: n.b0 * beat, dur: (n.b1 - n.b0) * beat, kind: 'melody', midi: n.midi }))] };
    });
  }
  if (!unit.meet) {
    const T = questionKey(voice, () => 0.4);
    const mel = midiOf(0, T), part = midiOf(2, T);
    if (unit.id === 'interval') return unit.learn.map((iv) => ({ label: iv, events: [{ at: 0, dur: 1.6, kind: 'melody', midi: mel }, { at: 0, dur: 1.6, kind: 'part', midi: mel + IV_SEMIS[iv] }] }));
    const chord = { at: 0, dur: 1.8, kind: 'chord', notes: triad(T, 0) };
    if (unit.id === 'clash') return [{ label: 'both', events: [chord, { at: 0, dur: 1.8, kind: 'melody', midi: mel }, { at: 0, dur: 1.8, kind: 'part', midi: part }] },
      { label: 'clash', events: [chord, { at: 0, dur: 1.8, kind: 'melody', midi: mel }, { at: 0, dur: 1.8, kind: 'part', midi: part + 1 }] }];
    return [{ label: 'melody', events: [{ at: 0, dur: 1.6, kind: 'melody', midi: mel }] }, { label: 'part', events: [{ at: 0, dur: 1.6, kind: 'part', midi: part }] },
      { label: 'both', events: [{ at: 0, dur: 1.6, kind: 'melody', midi: mel }, { at: 0, dur: 1.6, kind: 'part', midi: part }] }];
  }
  const e = buildExercise(unit.meet, { voice }), beat = 60 / e.bpm;
  const ev = (n, kind) => ({ at: n.b0 * beat, dur: (n.b1 - n.b0) * beat, kind, midi: n.midi });
  const backing = [...e.chords.map((c) => ({ at: c.b0 * beat, dur: (c.b1 - c.b0) * beat, kind: 'chord', notes: c.notes })),
    ...e.melody.map((n) => ev(n, 'melody')), ...e.others.flatMap((l) => l.map((n) => ev(n, 'other')))];
  const part = e.part.map((n) => ev(n, 'part'));
  return [{ label: 'melody', events: backing }, { label: 'part', events: part }, { label: 'both', events: [...backing, ...part] }];
}

// --- THE PATH ---
export const lessonOpen = (stars, i) => lessonOpenIn(LESSONS, stars, i);
export const nextLesson = (stars) => nextLessonIn(LESSONS, stars);
export const checkpointSkip = (stars, i, got) => skipSection(LESSONS, stars, i, got);
