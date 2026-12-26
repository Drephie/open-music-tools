/* Music Theory: the reason after a wrong answer, worked out from the question by rule (specs/why-and-card.md).
 * whyOf(q) -> { key, vars } or null (nothing useful to add: the page says "The answer: …" as before).
 *   key   a string in strings.js. Every reason says the right answer too, so it takes the place of "The answer: …".
 *   vars  a note { l, o, a } · a word { t } · an answer's label { label } · notes in a row { list, on }: `on` is the
 *         one asked for · a number or a string as it is.
 * It reads only what a question has always had, so mistakes kept before this existed get their reason too.
 * Tested against the notes in tests/music-theory-cases.js. */
import { midiOf, INTERVALS, TRIADS, KEY_NOTES_BY_SIG, majorScale, signatureNotes, chordOf, NUMERALS } from './course.js';

const dia = (n) => n.o * 7 + n.l;
const at = (d, a = '') => ({ l: ((d % 7) + 7) % 7, o: Math.floor(d / 7), a });
const plainOf = (n) => ({ ...n, a: '' });
const fromStaff = (s) => ({ l: s.letter, o: s.octave, a: s.acc || '' });
const row = (n, count) => Array.from({ length: count }, (_, i) => at(dia(n) + i));
const NUMS = { 0.5: '½', 1.5: '1½' };
const num = (b) => NUMS[b] || String(b);
const DUR = { w: 4, h: 2, q: 1, e: 0.5 };
const beatsOf = (s) => DUR[s.dur] * (s.dot ? 1.5 : 1);
const sum = (list) => list.reduce((a, s) => a + beatsOf(s), 0);
const rightChoice = (q) => q.choices.find((c) => String(c.id) === String(q.answer));

// Where a note sits on its staff, counted from the bottom line.
export function placeOf(n, clef) {
  const d = dia(n), mid = 28;
  if (clef === 'grand' && d === mid) return 'Between';
  const bass = clef === 'bass' || (clef === 'grand' && d < mid), k = d - (bass ? 18 : 30);
  if (d === mid) return bass ? 'Above' : 'Below';
  if (k === -1) return 'Under';
  if (k === 9) return 'Over';
  return k >= 0 && k <= 8 ? (k % 2 ? 'S' : 'L') + (Math.floor(k / 2) + 1) : null;
}
function place(n, clef) {
  const p = placeOf(n, clef), bass = clef === 'bass' || (clef === 'grand' && dia(n) < 28);
  return p && { key: 'why' + p, vars: { x: n, c: bass && /^[LSUO]/.test(p) ? { t: 'whyInBass' } : '' } };
}
const whiteKey = (n) => (n.a ? { key: n.a === '#' ? 'whyRight' : 'whyLeft', vars: { n: plainOf(n), x: n } } : { key: 'whyKey' + n.l, vars: { x: n } });
const signature = (sig) => {
  const key = { label: { key: KEY_NOTES_BY_SIG[sig] } };
  if (!sig) return { key: 'whyNoSig', vars: { key } };
  if (sig === -1) return { key: 'whyOneFlat', vars: { key } };
  // Sharps: a half step under the key's name (its 7th note). Flats: the key's own name.
  return sig > 0 ? { key: 'whyLastSharp', vars: { key, y: majorScale(sig)[6] } } : { key: 'whyLastFlats', vars: { key, y: KEY_NOTES_BY_SIG[sig] } };
};
const sigOfKey = (n) => Number(Object.keys(KEY_NOTES_BY_SIG).find((s) => KEY_NOTES_BY_SIG[s].l === n.l && (KEY_NOTES_BY_SIG[s].a || '') === (n.a || '')));
const fifth = (from, to) => ({ key: to > from ? 'whyMoreSharp' : 'whyMoreFlat', vars: { a: KEY_NOTES_BY_SIG[from], key: { label: { key: KEY_NOTES_BY_SIG[to] } } } });
// The six everyday chords of the question's key (the 7th's, rarely used, left out).
const chordRow = (q) => { const sig = sigOfKey(q.prompt.vars.key); return { label: { chords: [0, 1, 2, 3, 4, 5].map((d) => chordOf(sig, d)), sep: ' ' } }; };
const triad = (root, on) => ({ key: 'whyEvery', vars: { list: { list: [0, 2, 4].map((k) => at(dia(root) + k)), on } } });

const WHY = {
  keyName: (q) => whiteKey(rightChoice(q).label.note),
  findKey: (q) => whiteKey(q.prompt.vars.note),
  staffHigher: (q) => ({ key: q.answer === 'first' ? 'whyFirst' : 'whySecond' }),
  isG: (q) => ({ key: q.answer === 'yes' ? 'whyIsG' : 'whyNotG', vars: { x: q.prompt.vars.note } }),
  staffName: (q) => place(fromStaff(q.view.staff.notes[0]), q.view.staff.clef),
  staffPick: (q) => place(q.prompt.vars.note, q.choices[0].label.staff.clef),
  staffPlay: (q) => place(q.answer.note, q.view.staff.clef),
  stepSkip: (q) => ({ key: q.answer === 'step' ? 'whyStep' : q.answer === 'same' ? 'whySame' : dia(fromStaff(q.view.staff.notes[0])) % 2 ? 'whySkipS' : 'whySkipL' }),
  noteBeats: (q) => { const s = q.view.staff.notes[0]; return { key: (s.rest ? 'whyRest_' : 'whyDur_') + s.dur }; },
  longer: (q) => { const [a, b] = q.choices.map((c) => num(beatsOf(c.label.staff.notes[0]))); return { key: 'whyLonger', vars: { a, b } }; },
  noteOrRest: (q) => ({ key: q.answer === 'note' ? 'whyNote' : { w: 'whyRestBlock', h: 'whyRestBlock', q: 'whyRestZig', e: 'whyRestSlant' }[q.view.staff.notes[0].dur] }),
  timeSig: (q) => ({ key: 'whyTime', vars: { n: q.answer } }),
  barFill: (q) => { const n = q.view.staff.time[0], a = sum(q.view.staff.notes); return { key: 'whyBar', vars: { n, a: num(a), b: num(n - a) } }; },
  dotted: (q) => {
    const s = q.view.staff.notes[0], a = DUR[s.dur];
    return s.dot ? { key: 'whyDot', vars: { a: num(a), b: num(a / 2), c: num(a * 1.5) } } : { key: 'whyNoDot', vars: { c: num(a) } };
  },
  blackName: (q) => whiteKey(rightChoice(q).label.note),
  findSharp: (q) => whiteKey(q.prompt.vars.note),
  signMeaning: (q) => ({ key: { '#': 'whySharp', b: 'whyFlat', n: 'whyNatural' }[q.answer] }),
  halfWhole: (q) => ({ key: q.answer === 'half' ? 'whyHalf' : 'whyWhole' }),
  otherName: (q) => {
    const x = q.prompt.vars.note, y = rightChoice(q).label.note, sharp = x.a === '#' ? x : y, flat = x.a === '#' ? y : x;
    return { key: 'whyTwoNames', vars: { a: plainOf(sharp), b: plainOf(flat), x, y } };
  },
  stepFrom: (q) => ({ key: { askHalfUp: 'whyRight', askHalfDown: 'whyLeft', askWholeUp: 'whyRight2', askWholeDown: 'whyLeft2' }[q.prompt.key], vars: { n: q.prompt.vars.note, x: rightChoice(q).label.note } }),
  aboveBelow: (q) => ({ key: q.answer === 'above' ? 'whyUpper' : 'whyLower', vars: { c: at(28) } }),
  ivNumber: (q) => ({ key: 'whyCount', vars: { list: { list: row(fromStaff(q.view.staff.notes[0]), Number(q.answer)) }, n: q.answer, iv: { label: rightChoice(q).label } } }),
  ivTapNumber: (q) => { const a = q.prompt.vars.note, n = dia(q.answer.note) - dia(a) + 1; return { key: 'whyCountTo', vars: { n, list: { list: row(a, n), on: n - 1 } } }; },
  ivName: (q) => { const n = INTERVALS[q.answer][1]; return { key: n === 1 ? 'whyApart1' : 'whyApart', vars: { n, iv: { label: rightChoice(q).label } } }; },
  ivBuild: (q) => { const a = q.prompt.vars.note, n = q.answer.midi - midiOf(a); return { key: n === 1 ? 'whyGoUp1' : 'whyGoUp', vars: { n, a, x: q.answer.note } }; },
  scaleStep: (q) => { const i = q.view.staff.notes.findIndex((n) => n.cls === 'hl'); return q.answer === 'half' ? { key: 'whyScaleHalf', vars: { a: i + 1, b: i + 2 } } : { key: 'whyScaleWhole' }; },
  scaleNext: (q) => { const p = fromStaff(q.view.staff.notes[q.view.staff.notes.length - 1]), x = rightChoice(q).label.note; return { key: midiOf(x) - midiOf(p) === 1 ? 'whyNextHalf' : 'whyNextWhole', vars: { p, x } }; },
  scaleHear: (q) => {
    if (q.answer === 'yes') return { key: 'whyScaleYes' };
    const heard = q.sound.slice(-8).map((e) => e.notes[0]);
    return { key: 'whyScaleNo', vars: { n: [0, 2, 4, 5, 7, 9, 11, 12].findIndex((st, i) => heard[i] !== heard[0] + st) + 1 } };
  },
  scaleNote: (q) => { const { key, n } = q.prompt.vars; return { key: 'whyCountTo', vars: { n, list: { list: majorScale(sigOfKey(key)).slice(0, n), on: n - 1 } } }; },
  scaleOdd: (q) => { const key = q.prompt.vars.key, x = rightChoice(q).label.note; return { key: 'whyOdd', vars: { key: { label: { key } }, x, y: majorScale(sigOfKey(key)).find((n) => n.l === x.l) } }; },
  sigName: (q) => signature(Number(q.answer)),
  sigPick: (q) => { const sig = Number(q.answer), key = { label: { key: q.prompt.vars.key } }; return sig ? { key: 'whySigHas', vars: { key, list: { list: signatureNotes(sig) } } } : { key: 'whySigNone', vars: { key } }; },
  sigNote: (q) => { const x = rightChoice(q).label.note; return x.a ? { key: 'whySigTurns', vars: { p: plainOf(x), x } } : { key: 'whySigLeaves', vars: { x } }; },
  sigNext: (q) => { const sig = q.view.staff.sig, k = Math.abs(sig); return { key: 'whyOrder', vars: { list: { list: signatureNotes(Math.sign(sig) * (k + 1)), on: k } } }; },
  sigCount: (q) => { const key = q.prompt.vars.key; return { key: 'whyCountSigns', vars: { key: { label: { key } }, list: { list: signatureNotes(sigOfKey(key)) }, n: q.answer } }; },
  sigLast: (q) => { const key = q.prompt.vars.key, list = signatureNotes(sigOfKey(key)); return { key: 'whySigHas', vars: { key: { label: { key } }, list: { list, on: list.length - 1 } } }; },
  circleMore: (q) => fifth(sigOfKey(q.prompt.vars.key), Number(q.answer)),
  circleFifth: (q) => {
    const to = Number(q.answer), from = sigOfKey(q.prompt.vars.note), up = to > from;
    const list = majorScale(up ? from : to).slice(0, 5);
    return { key: up ? 'whyCountTo' : 'whyCountDown', vars: { n: 5, list: { list: up ? list : list.reverse(), on: 4 } } };
  },
  circleGap: (q) => ({ key: 'whyUpFifth', vars: { a: KEY_NOTES_BY_SIG[Number(q.answer) - 1], key: { label: rightChoice(q).label } } }),
  dcBuild: (q) => { const sc = majorScale(sigOfKey(q.prompt.vars.key)), d = q.prompt.vars.n - 1; return { key: 'whyDcBuild', vars: { a: sc[d], list: { list: [0, 2, 4].map((k) => sc[(d + k) % 7]) }, x: { label: rightChoice(q).label } } }; },
  dcBelongs: (q) => ({ key: 'whyDcAll', vars: { key: { label: { key: q.prompt.vars.key } }, row: chordRow(q) } }),
  dcOut: (q) => ({ key: 'whyDcOut', vars: { key: { label: { key: q.prompt.vars.key } }, x: { label: rightChoice(q).label }, row: chordRow(q) } }),
  dcKind: (q) => ({ key: 'whyDcKind_' + q.answer }),
  dcWhich: (q) => ({ key: { askDcMaj: 'whyDcKind_maj', askDcMin: 'whyDcKind_min', askDcDim: 'whyDcKind_dim' }[q.prompt.key] }),
  rnName: (q) => ({ key: 'whyRnName', vars: { r: q.prompt.vars.r, n: NUMERALS.indexOf(q.prompt.vars.r) + 1, x: { label: rightChoice(q).label } } }),
  rnWhich: (q) => ({ key: 'whyRn_' + (q.answer.includes('°') ? 'dim' : q.answer === q.answer.toUpperCase() ? 'maj' : 'min'), vars: { n: NUMERALS.indexOf(q.answer) + 1, r: { label: rightChoice(q).label } } }),
  tdName: (q) => ({ key: q.prompt.key === 'askTonic' ? 'whyTonic' : 'whyDominant', vars: { x: { label: rightChoice(q).label } } }),
  leadNote: (q) => ({ key: 'whyLeadNote', vars: { x: rightChoice(q).label.note, key: q.prompt.vars.key } }),
  endName: (q) => ({ key: 'whyEnd_' + q.answer, vars: { x: { label: rightChoice(q).label } } }),
  rowName: (q) => ({ key: 'whyRow', vars: { r: q.prompt.vars.r, x: { label: rightChoice(q).label } } }),
  rowWhich: (q) => ({ key: 'whyRow', vars: { r: { label: rightChoice(q).label }, x: q.prompt.vars.x } }),
  triadPick: (q) => ({ key: dia(fromStaff(rightChoice(q).label.staff.notes[0])) % 2 ? 'whySpaces' : 'whyLines' }),
  triadMissing: (q) => triad(q.prompt.vars.note, q.prompt.key === 'askTriadThird' ? 1 : 2),
  triadTap: (q) => triad(q.prompt.vars.note, q.prompt.key === 'askTapThird' ? 1 : 2),
  triadKind: (q) => { const [a, b] = TRIADS[q.answer]; return { key: 'whyThirds', vars: { a, b: b - a, q: { label: rightChoice(q).label } } }; },
  triadName: (q) => { const label = rightChoice(q).label, [a, b] = TRIADS[label.chord.q]; return { key: 'whyThirds', vars: { a, b: b - a, q: { label } } }; },
  triadTurn: (q) => ({ key: q.prompt.key === 'askToMinor' ? 'whyMinor' : 'whyMajor', vars: { x: rightChoice(q).label.note } }),
};
// Not here: by ear (higher or lower, the tune's way, intervals and chords) and tapping, where words add nothing.
export const WITHOUT_WHY = ['hearHL', 'hearKey', 'hearContour', 'tapRhythm', 'ivHear', 'triadHear', 'endHome', 'endHear'];
export const whyOf = (q) => (WHY[q.kind] ? WHY[q.kind](q) : null);
