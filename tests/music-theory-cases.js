/* tests/music-theory-cases.js: checks for music-theory/course.js (every lesson's
 * questions, stars, the run, streak, band, cards, Review) and shared/ui/staff.js,
 * shared by tests/music-theory.html and tests/tools/run-music-theory-test.js.
 * checkCourse(C, staff, theory) -> [{ section, checked, failed, examples }]
 */
import { whyOf, WITHOUT_WHY } from '../music-theory/why.js';
export function checkCourse(C, staff, theory, strings = null) {
  const out = [];
  const check = (section, items, fn) => {
    const row = { section, checked: 0, failed: 0, examples: [] };
    for (const it of items) {
      row.checked++;
      let err;
      try { err = fn(it); } catch (e) { err = String(e && e.stack || e); }
      if (err) { row.failed++; if (row.examples.length < 5) row.examples.push(err); }
    }
    out.push(row);
  };
  // A seeded random, so a failure can be found again.
  const seeded = (seed) => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pc = (m) => ((m % 12) + 12) % 12;
  const noteOf = (s) => ({ l: s.letter, o: s.octave, a: s.acc || '' });
  const beats = (s) => ({ w: 4, h: 2, q: 1, e: 0.5 }[s.dur] * (s.dot ? 1.5 : 1));
  const rightChoice = (q) => q.choices.find((c) => String(c.id) === String(q.answer));

  // --- The course's shape ---
  const unitCount = C.SECTIONS.reduce((n, sec) => n + sec.units.length, 0);
  check(`${unitCount * 3 + C.SECTIONS.length} lessons: each unit Meet, Practise, Mix; each section ends with a Checkpoint; ids unique`, [C.LESSONS], (L) => {
    if (L.length !== unitCount * 3 + C.SECTIONS.length) return `${L.length} lessons`;
    if (new Set(L.map((l) => l.id)).size !== L.length) return 'ids repeat';
    for (const [si, sec] of C.SECTIONS.entries()) {
      const mine = L.filter((l) => l.section === si);
      const want = [...sec.units.flatMap(() => ['meet', 'practise', 'mix']), 'check'];
      if (mine.map((l) => l.type).join() !== want.join()) return `section ${si}: ${mine.map((l) => l.type)}`;
    }
    if (L.some((l, i) => l.index !== i)) return 'index out of order';
  });
  check('Every unit has a Learn card with sound buttons', C.SECTIONS.flatMap((s) => s.units), (u) => {
    if (!u.learn || !u.learn.demos.length) return `${u.id}: no demos`;
    if (u.learn.demos.some((d) => !d.sound || !d.sound.length || !d.label)) return `${u.id}: empty demo`;
  });

  // --- Every lesson, played 20 times with different random numbers ---
  const asked = [];
  C.LESSONS.forEach((l) => {
    for (let k = 0; k < 20; k++) {
      const run = C.createRun(l.pools, { random: seeded(l.index * 100 + k) });
      let q, prev = null;
      while ((q = run.next())) {
        asked.push({ q, lesson: l.id, prev, multi: new Set(l.pools.map((p) => p.kind)).size > 1 });
        prev = q.kind;
        run.answer(q, true);
      }
    }
  });
  check('Each lesson asks 15 questions, all well formed', C.LESSONS, (l) => {
    const qs = asked.filter((a) => a.lesson === l.id);
    if (qs.length !== 15 * 20) return `${l.id}: ${qs.length / 20} per run`;
    const bad = qs.find((a) => !C.validQuestion(a.q));
    if (bad) return `${l.id}: ${JSON.stringify(bad.q)}`;
  });
  check('Never the same kind twice in a row when the lesson has more than one kind', asked.filter((a) => a.multi), (a) => (a.prev === a.q.kind ? `${a.lesson}: ${a.q.kind} twice` : null));
  check('Buttons: the answer is one of them, and no two look the same', asked.filter((a) => a.q.input === 'choice'), ({ q }) => {
    if (!rightChoice(q)) return `${q.kind}: answer ${q.answer} not among ${JSON.stringify(q.choices)}`;
    if (new Set(q.choices.map((c) => JSON.stringify(c.label))).size !== q.choices.length) return `${q.kind}: two the same ${JSON.stringify(q.choices)}`;
    if (q.choices.length < 2 || q.choices.length > 4) return `${q.kind}: ${q.choices.length} buttons`;
  });
  check('Every question is right with its own answer and wrong with another', asked, ({ q }) => {
    if (q.input === 'choice') {
      const other = q.choices.find((c) => String(c.id) !== String(q.answer));
      if (!C.isRight(q, q.answer) || C.isRight(q, other.id)) return `${q.kind}: ${JSON.stringify(q)}`;
    } else if (q.input === 'keys') {
      const m = q.answer.midi !== undefined ? q.answer.midi : 60 + q.answer.pc;
      if (!C.isRight(q, m) || !C.isRight(q, m + 12) === (q.answer.pc !== undefined) || C.isRight(q, m + 1)) return `${q.kind}: ${JSON.stringify(q.answer)}`;
    } else {
      let t = 0;
      const taps = q.answer.map((b) => { const at = t; t += b * 0.75; return at; });
      if (!C.isRight(q, taps) || C.isRight(q, taps.slice(1))) return `tap: ${q.answer}`;
    }
  });

  // --- The music in the questions, checked against shared/theory.js ---
  const ofKind = (...kinds) => asked.filter((a) => kinds.includes(a.q.kind)).map((a) => a.q);
  check('Note names on buttons are spelled right (theory.spellOnLetter) and sound as asked', ofKind('keyName', 'staffName', 'blackName'), (q) => {
    const want = q.kind === 'staffName' ? C.midiOf(noteOf(q.view.staff.notes[0])) : q.view.marks[0];
    const n = rightChoice(q).label.note;
    if (pc(C.midiOf(n)) !== pc(want)) return `${q.kind}: ${JSON.stringify(n)} for ${want}`;
    const name = theory.spellOnLetter(n.l, pc(C.midiOf(n)), false);
    if (name !== 'CDEFGAB'[n.l] + (n.a || '')) return `${q.kind}: spelled ${name}`;
    if (q.choices.some((c) => c !== rightChoice(q) && pc(C.midiOf(c.label.note)) === pc(want))) return `${q.kind}: a second right name among the buttons`;
  });
  check('Black keys: the other name is the same key on the next letter', ofKind('otherName'), (q) => {
    const a = q.prompt.vars.note, b = rightChoice(q).label.note;
    if (pc(C.midiOf(a)) !== pc(C.midiOf(b)) || a.l === b.l) return `${JSON.stringify(a)} / ${JSON.stringify(b)}`;
    if (q.choices.some((c) => c !== rightChoice(q) && pc(C.midiOf(c.label.note)) === pc(C.midiOf(a)))) return 'a second right name';
  });
  check('Half and whole steps up and down: the right note, spelled on a nearby letter', ofKind('stepFrom'), (q) => {
    const from = q.prompt.vars.note, to = rightChoice(q).label.note;
    const step = q.prompt.key.includes('Whole') ? 2 : 1, dir = q.prompt.key.endsWith('Up') ? 1 : -1;
    if (pc(C.midiOf(to)) !== pc(C.midiOf(from) + dir * step)) return `${q.prompt.key} ${JSON.stringify(from)} -> ${JSON.stringify(to)}`;
    const dl = (to.l - from.l + 7) % 7;
    if (![0, dir > 0 ? 1 : 6].includes(dl)) return `letter ${from.l} -> ${to.l}`;
    if (step === 2 && dl === 0) return `a whole step on the same letter: ${JSON.stringify(to)}`;
  });
  check('Tap the named key: the key asked for', ofKind('findKey', 'findSharp'), (q) => {
    const n = q.prompt.vars.note;
    if (q.answer.pc !== pc(C.midiOf(n))) return `${q.kind}: ${JSON.stringify(n)} answer ${q.answer.pc}`;
  });
  check('Play the note on the staff: its very key, in its own octave; the same letter elsewhere is a hint, not the answer', ofKind('staffPlay'), (q) => {
    const want = C.midiOf(noteOf(q.view.staff.notes[0])), { lo, hi } = q.view.keys;
    if (q.answer.midi !== want || q.after[0].notes[0] !== want) return `${want}: answer ${q.answer.midi}, then ${q.after[0].notes[0]}`;
    if (want < lo || want > hi) return `${want} outside the keyboard ${lo}-${hi}`;
    for (let m = lo; m <= hi; m++) if (C.sameLetter(q, m) !== (m !== want && pc(m) === pc(want))) return `${want}: the key ${m} gives the wrong hint`;
    if (!q.view.keys.middle || lo > 60 || hi < 60) return 'middle C is not marked';
    if ([1, 3, 6, 8, 10].includes(pc(lo)) || [1, 3, 6, 8, 10].includes(pc(hi))) return `the keyboard ends on a black key: ${lo}-${hi}`;
  });
  // Meet and Practise ask enough of them to tell; Mix and the Checkpoints must use the same keyboards.
  const keyboards = new Set(), keysOf = (q) => `${q.view.keys.lo}-${q.view.keys.hi}`;
  check('Play the note on the staff: the keyboard never gives the note away (one for each exercise and staff)', C.LESSONS.filter((l) => /-(meet|practise)$/.test(l.id)), (l) => {
    const seen = new Map();
    for (const { q } of asked.filter((a) => a.lesson === l.id && a.q.kind === 'staffPlay')) seen.set(keysOf(q), (seen.get(keysOf(q)) || new Set()).add(q.answer.midi));
    for (const [keys, notes] of seen) { keyboards.add(keys); if (notes.size < 3) return `${l.id}: the keyboard ${keys} only ever means ${[...notes]}`; }
    if (seen.size > (l.id.startsWith('grandStaff') ? 2 : 1)) return `${l.id}: ${seen.size} keyboards`;
  });
  check('Play the note on the staff: Mix and Checkpoint show the same keyboards', ofKind('staffPlay'), (q) => (keyboards.has(keysOf(q)) ? null : `${keysOf(q)} is new`));
  check('Every note that sounds on a keyboard question is a key you can see', asked.filter((a) => a.q.view && ['keys', 'both'].includes(a.q.view.type)), ({ q }) => {
    const { lo, hi } = q.view.keys || q.view;
    const out = [...(q.sound || []), ...(q.after || [])].flatMap((e) => e.notes).find((m) => m < lo || m > hi);
    if (out !== undefined) return `${q.kind}: ${out} sounds, the keyboard shows ${lo}-${hi}`;
  });
  check('Review: "Play this note" kept by an older version is asked with the real keyboard', [[5, 'treble', 72, 60, 79], [5, 'grand', 72, 60, 79], [2, 'grand', 43, 41, 60]], ([o, clef, midi, lo, hi]) => {
    const letter = midi === 43 ? 4 : 0;
    const old = { kind: 'staffPlay', prompt: { key: 'askStaffPlay' }, view: { type: 'both', staff: { clef, notes: [{ letter, octave: o, acc: '', dur: 'w' }] }, keys: { lo: 60, hi: 71, marks: [] } },
      sound: null, auto: false, input: 'keys', choices: null, answer: { pc: pc(midi) }, after: [{ notes: [midi], at: 0, dur: 0.9 }] };
    const q = C.repairQuestion(old);
    if (!C.validQuestion(q) || q.answer.midi !== midi || q.view.keys.lo !== lo || q.view.keys.hi !== hi) return JSON.stringify(q);
    if (C.repairQuestion(q) !== q) return 'repaired twice';
    const other = C.makeQuestion('findKey', {}, seeded(1));
    if (C.repairQuestion(other) !== other) return 'another kind was changed';
    C.repairQuestion({ kind: 'staffPlay', answer: null });   // a spoilt one doesn't stop the page
  });
  check('Higher or lower: the answer follows the two notes', ofKind('hearHL'), (q) => {
    const [a, b] = q.sound.map((e) => e.notes[0]);
    if (a === b || (b > a) !== (q.answer === 'higher')) return `${a} ${b} ${q.answer}`;
  });
  check('Which key did you hear: the marked keys play first, left to right, then one of them again; the keys are apart', ofKind('hearKey'), (q) => {
    const m = q.view.marks, heard = q.sound[q.sound.length - 1].notes[0];
    if (q.answer.midi !== heard || !m.includes(heard)) return `${m} heard ${heard}`;
    if (m.length < 2 || new Set(m).size !== m.length) return `marks ${m}`;
    if (m.some((x, i) => i && x - m[i - 1] < 3)) return `keys too close: ${m}`;
    const refs = q.sound.slice(0, -1);
    if (refs.map((e) => e.notes[0]).join() !== m.join() || refs.some((e) => e.show !== e.notes[0])) return `the marked keys are not played first, in order: ${JSON.stringify(q.sound)}`;
    if (q.sound[q.sound.length - 1].at <= refs[refs.length - 1].at + refs[refs.length - 1].dur) return 'no pause before the mystery note';
    if (!q.sound[q.sound.length - 1].mystery || refs.some((e) => e.mystery)) return 'only the last note is marked as the mystery note (it lights the ?)';
  });
  check('Which way did the tune go: the shape matches the three notes', ofKind('hearContour'), (q) => {
    const [a, b, c] = q.sound.map((e) => e.notes[0]);
    const shape = b > a ? (c > b ? 'up' : c < b ? 'upDown' : '') : b < a ? (c < b ? 'down' : c > b ? 'downUp' : '') : '';
    if (shape !== q.answer) return `${a} ${b} ${c}: ${q.answer}`;
  });
  check('No pointless questions: no "tap the higher key", no "line or space?"', [C.KINDS], (k) => (k.includes('keysHL') || k.includes('lineSpace') ? `${k.filter((x) => x === 'keysHL' || x === 'lineSpace')} is back` : null));
  check('Which note sounds higher on the staff: the one that sits higher', ofKind('staffHigher'), (q) => {
    const [a, b] = q.view.staff.notes.map((n) => C.midiOf(noteOf(n)));
    return a !== b && (a > b ? 'first' : 'second') === q.answer ? null : `${a} ${b} ${q.answer}`;
  });
  check('Is this note G: yes only for G4, the line the treble clef curls round', ofKind('isG'), (q) => {
    const n = q.view.staff.notes[0], isG = n.letter === 4 && n.octave === 4;
    if (staff.staffStep(4, 4, 'treble') !== 2) return 'G4 is not the second line';
    return (isG ? 'yes' : 'no') === q.answer ? null : `${JSON.stringify(n)}: ${q.answer}`;
  });
  // The treble staff, three notes at a time: Meet asks only the unit's own notes (names on the buttons too), Practise only notes already taught.
  const span = (lo, hi) => Array.from({ length: hi - lo + 1 }, (_, k) => lo + k);
  const TREBLE_UNITS = { lowNotes: [span(30, 32), span(30, 32)], midNotes: [span(33, 35), span(30, 35)], topNotes: [span(36, 38), span(30, 38)], middleC: [[28, 29, 39], span(28, 39)] };
  check('Treble staff, 3 notes at a time: Meet asks only its own notes, Practise only notes already taught', asked.filter((a) => /^(lowNotes|midNotes|topNotes|middleC)-(meet|practise)$/.test(a.lesson) && ['staffName', 'staffPick', 'staffPlay'].includes(a.q.kind)), ({ q, lesson }) => {
    const [unit, type] = lesson.split('-'), allowed = TREBLE_UNITS[unit][type === 'meet' ? 0 : 1];
    const n = q.kind === 'staffPick' ? q.prompt.vars.note : noteOf(q.view.staff.notes[0]);
    if (!allowed.includes(n.o * 7 + n.l)) return `${lesson} ${q.kind}: ${JSON.stringify(n)}`;
    if (q.kind === 'staffName' && q.choices.some((c) => !allowed.includes(c.label.note.o * 7 + c.label.note.l)) && type === 'meet') return `${lesson}: a name not taught yet`;
  });
  check('No lesson asks a treble note before its Meet lesson has shown it (Mix and Checkpoint too)', asked.filter((a) => ['staffName', 'staffPick', 'staffPlay', 'isG'].includes(a.q.kind) && (a.q.view?.staff?.clef || 'treble') === 'treble'), ({ q, lesson }) => {
    const L = C.LESSONS.find((l) => l.id === lesson), sec = C.SECTIONS[L.section];
    if (sec.id !== 'treble') return null;
    const shown = new Set(), units = sec.units.map((u) => u.id);
    const upto = L.unit === -1 ? units.length - 1 : L.unit - (L.type === 'meet' ? 1 : 0);
    units.slice(0, upto + 1).forEach((u) => (TREBLE_UNITS[u]?.[0] || []).forEach((d) => shown.add(d)));
    if (L.type === 'meet' && TREBLE_UNITS[units[L.unit]]) TREBLE_UNITS[units[L.unit]][0].forEach((d) => shown.add(d));
    const n = q.kind === 'staffPick' ? q.prompt.vars.note : noteOf(q.view.staff.notes[0]);
    return shown.has(n.o * 7 + n.l) || (q.kind === 'isG' && n.l !== 4) ? null : `${lesson} ${q.kind}: ${JSON.stringify(n)} not shown yet`;
  });
  check('Every treble note from middle C to G5 is taught in a Meet lesson', [0], () => {
    const met = new Set(Object.values(TREBLE_UNITS).flatMap(([m]) => m));
    const missing = span(28, 39).filter((d) => !met.has(d));
    return missing.length ? `never taught: ${missing}` : null;
  });
  // The bass staff in the same steps (2026-12-26; before, all nine notes at once and three never shown).
  const BASS_UNITS = { bassLow: [span(18, 20), span(18, 20)], bassMid: [span(21, 23), span(18, 23)], bassTop: [span(24, 26), span(18, 26)], bassClef: [[17, 27, 28], span(17, 28)] };
  check('Bass staff, 3 notes at a time: Meet asks only its own notes, Practise only notes already taught, from F2 to middle C', asked.filter((a) => /^(bassLow|bassMid|bassTop|bassClef)-(meet|practise)$/.test(a.lesson)), ({ q, lesson }) => {
    const [unit, type] = lesson.split('-'), allowed = BASS_UNITS[unit][type === 'meet' ? 0 : 1];
    const n = q.kind === 'staffPick' ? q.prompt.vars.note : noteOf(q.view.staff.notes[0]);
    if (!allowed.includes(n.o * 7 + n.l)) return `${lesson} ${q.kind}: ${JSON.stringify(n)}`;
    const staves = q.kind === 'staffPick' ? q.choices.map((c) => c.label.staff) : [q.view.staff];
    if (staves.some((s) => s.clef !== 'bass')) return `${lesson}: another clef`;
    if (staves.some((s) => s.notes.some((x) => x.octave * 7 + x.letter < 17 || x.octave * 7 + x.letter > 28))) return `${lesson}: a note far from the staff`;
  });
  check('Learn cards show what their Meet lesson asks: the staff notes with their names, every rest, the dotted notes', C.SECTIONS.flatMap((x) => x.units), (u) => {
    const drawn = u.learn.view.staff ? u.learn.view.staff.notes : [];
    const want = (TREBLE_UNITS[u.id] || BASS_UNITS[u.id] || [[]])[0];
    if (want.some((d) => !drawn.some((n) => n.named && n.octave * 7 + n.letter === d))) return `${u.id}: a note is missing`;
    if (u.id === 'lengths' && ['w', 'h', 'q', 'e'].some((d) => !drawn.some((n) => n.dur === d && n.rest) || !drawn.some((n) => n.dur === d && !n.rest && n.name))) return 'a length or its rest is missing';
    if (u.id === 'dots' && ['h', 'q'].some((d) => !drawn.some((n) => n.dur === d && n.dot))) return 'a dotted note is missing';
  });
  check('No dotted notes before the unit about them', asked.filter((a) => /^(lengths|bars)-/.test(a.lesson)), ({ q, lesson }) => (/"dot":true/.test(JSON.stringify([q.view, q.choices])) ? `${lesson} ${q.kind}` : null));
  check('A tapped rhythm has three notes or more (with two, any taps would be right)', ofKind('tapRhythm'), (q) => (q.answer.length >= 3 ? null : `${q.answer}`));
  check('The same question never comes back within the next three, in lessons with enough of them', C.LESSONS, (l) => {
    const same = (q) => JSON.stringify([q.prompt, q.view, q.choices ? q.choices.find((c) => String(c.id) === String(q.answer)).label : q.answer, q.auto ? q.sound : 0]);
    for (let k = 0; k < 10; k++) {
      const run = C.createRun(l.pools, { random: seeded(9000 + l.index * 10 + k) }), seen = [];
      let q;
      while ((q = run.next())) { run.answer(q, true); if (seen.slice(-3).includes(same(q))) return `${l.id}: ${q.kind} again`; seen.push(same(q)); }
    }
  });
  check('Stars from before the bass staff and the rhythm were split still count: no section, musician or level is lost', [0], () => {
    const added = /^(dots|bassLow|bassMid|bassTop)-/;
    const before = Object.fromEntries(C.LESSONS.filter((l) => !added.test(l.id)).map((l) => [l.id, 2]));
    const stars = (saved) => C.LESSONS.map((l) => saved[l.id] || 0), now = stars(C.carryStars(before));
    if (!C.courseDone(now) || C.bandOf(now).length !== C.MUSICIANS.length) return 'something was taken away';
    const half = stars(C.carryStars({ 'bassClef-meet': 1 })), id = (x) => half[C.LESSONS.findIndex((l) => l.id === x)];
    if (id('bassLow-meet') !== 1 || id('bassLow-practise') !== 0) return 'half a unit';
    if (Object.keys(C.carryStars({})).length) return 'stars out of nothing';
  });
  check('A Mix starts with up to three earlier mistakes it can ask, the oldest first', [0], () => {
    const mix = C.LESSONS.find((l) => l.id === 'bars-mix'), miss = [1, 2, 3, 4].map((k) => C.makeQuestion('timeSig', {}, seeded(k))).concat(C.makeQuestion('triadKind', { set: ['maj', 'min'] }, seeded(5)));
    const first = C.mixFirst(miss, mix.pools);
    if (first.length !== 3 || first.some((q) => q.kind !== 'timeSig') || first[0] !== miss[3]) return first.map((q) => q.kind).join();
    const run = C.createRun(mix.pools, { random: seeded(1), first });
    for (const f of first) { const q = run.next(); if (q.kind !== f.kind || !q.first) return 'not first'; run.answer(q, true); }
    if (run.total !== 15 || run.firstRight !== 3) return 'the count';
  });
  check('No signature is C major, and it is asked', ofKind('sigName').filter((q) => q.answer === '0').slice(0, 5).concat(null).slice(0, 5), (q) => (q && rightChoice(q).label.key.l === 0 && !rightChoice(q).label.key.a ? null : 'C major is not asked'));
  check('Step or skip: the distance between the two notes on the staff, both inside the staff', ofKind('stepSkip'), (q) => {
    if (q.view.staff.notes.some((n) => { const st = staff.staffStep(n.letter, n.octave, 'treble'); return st < 0 || st > 8; })) return 'a note outside the staff';
    const [a, b] = q.view.staff.notes, d = Math.abs((a.octave * 7 + a.letter) - (b.octave * 7 + b.letter));
    if ({ 0: 'same', 1: 'step', 2: 'skip' }[d] !== q.answer) return `${d}: ${q.answer}`;
  });
  check('Lengths: beats of each note and rest; the longer one', ofKind('noteBeats', 'dotted', 'longer'), (q) => {
    if (q.kind === 'longer') {
      const [a, b] = q.choices.map((c) => beats(c.label.staff.notes[0]));
      if (a === b || (a > b ? 0 : 1) !== q.answer) return `${a} ${b} ${q.answer}`;
    } else if (Number(q.answer) !== beats(q.view.staff.notes[0])) return `${JSON.stringify(q.view.staff.notes[0])}: ${q.answer}`;
  });
  check('Bars: the time signature\'s beats; the note that fills the bar', ofKind('timeSig', 'barFill'), (q) => {
    const s = q.view.staff, sum = s.notes.reduce((a, n) => a + beats(n), 0);
    if (q.kind === 'timeSig') return sum === s.time[0] && Number(q.answer) === s.time[0] ? null : `${s.time} ${sum} ${q.answer}`;
    const fill = beats(rightChoice(q).label.staff.notes[0]);
    return sum + fill === s.time[0] ? null : `${s.time}: ${sum} + ${fill}`;
  });
  check('Tapped rhythms fill one bar of 4/4', ofKind('tapRhythm'), (q) => (q.answer.reduce((a, b) => a + b, 0) === 4 ? null : `${q.answer}`));
  check('Half or whole step: the two marked keys', ofKind('halfWhole'), (q) => {
    const d = Math.abs(q.view.marks[1] - q.view.marks[0]);
    return ({ 1: 'half', 2: 'whole' }[d] === q.answer) ? null : `${q.view.marks}: ${q.answer}`;
  });
  check('Above or below middle C', ofKind('aboveBelow'), (q) => {
    const m = C.midiOf(noteOf(q.view.staff.notes[0]));
    return m !== 60 && (m > 60) === (q.answer === 'above') ? null : `${m}: ${q.answer}`;
  });
  check('Every staff in a question draws (staff.staffSvg)', asked.filter((a) => a.q.view && (a.q.view.staff || a.q.view.type === 'sign')), ({ q }) => {
    const svg = staff.staffSvg(q.view.staff || { clef: 'treble', notes: [] });
    return svg.startsWith('<svg') && svg.includes('viewBox') ? null : `${q.kind}: ${svg.slice(0, 80)}`;
  });

  // --- The drawings in words, for screen readers ---
  if (strings) for (const lang of ['en', 'es', 'it']) {
    const t = (k) => { if (!(k in strings[lang])) throw new Error(`no string ${k}`); return strings[lang][k]; };
    const tf = (k, v) => t(k).replace(/\{(\w+)\}/g, (m, x) => (x in v ? v[x] : m));
    const say = (st) => staff.staffText(st, t, tf);
    check(`Drawings in words (${lang}): every one has them, and the answers of a question all differ`, asked, ({ q }) => {
      const words = [];
      if (q.view && q.view.staff) words.push(say(q.view.staff));
      const answers = q.input === 'choice' ? q.choices.filter((c) => c.label.staff).map((c) => say(c.label.staff)) : [];
      if ([...words, ...answers].some((w) => !w || /undefined|NaN|\{/.test(w))) return `${q.kind}: ${[...words, ...answers]}`;
      return new Set(answers).size === answers.length ? null : `${q.kind}: ${answers.join(' = ')}`;
    });
  }
  if (strings) check('Drawings in words: places', [
    ['treble', { letter: 2, octave: 4 }, 'Treble clef, line 1 from the bottom'], ['treble', { letter: 0, octave: 4 }, 'Treble clef, short line 1 below the staff'],
    ['treble', { letter: 1, octave: 4 }, 'Treble clef, just below the staff'], ['treble', { letter: 4, octave: 5 }, 'Treble clef, just above the staff'],
    ['treble', { letter: 5, octave: 5 }, 'Treble clef, short line 1 above the staff'], ['bass', { letter: 5, octave: 2, acc: 'b' }, 'Bass clef, space 1 from the bottom with a flat'],
  ], ([clef, n, words]) => {
    const got = staff.staffText({ clef, notes: [n] }, (k) => strings.en[k], (k, v) => strings.en[k].replace(/\{(\w+)\}/g, (m, x) => v[x]));
    return got === words ? null : `${got} / ${words}`;
  });

  // --- Level 2: intervals, scales, key signatures, triads ---
  const nameOf = (n) => 'CDEFGAB'[n.l] + (n.a || '');
  const letters = (a, b) => (b.o * 7 + b.l) - (a.o * 7 + a.l);
  const L2 = C.SECTIONS.slice(C.LEVELS[0].sections.length).flatMap((x) => x.units.flatMap((u) => u.kinds.map(([k]) => k)));
  const keyOf = (n) => C.midiOf(n) % 12;
  // A major scale as shared/theory.js spells it: the key's degrees, letter by letter.
  const scaleNames = (tonic) => [0, 2, 4, 5, 7, 9, 11].map((st, i) => theory.spellOnLetter(tonic.l + i, pc(C.midiOf(tonic) + st), false));
  check('The levels hold every section once, in order, each with its musician, its name cards and a level card', [0], () => {
    if (C.LEVELS.flatMap((l) => l.sections).join() !== C.SECTIONS.map((_, i) => i).join()) return 'sections';
    if (C.MUSICIANS.length !== C.SECTIONS.length) return `${C.MUSICIANS.length} musicians, ${C.SECTIONS.length} sections`;
    if (C.CARDS.some((c) => !c.art)) return 'a card without a picture';
    if (C.LEVELS.some((_, k) => !C.CARDS.find((c) => c.id === `level${k + 1}`))) return 'a level without a card';
  });
  check('Level 1 done: only Level 1, its card, and the next lesson is in Level 2', [0], () => {
    const stars = C.LESSONS.map((l) => (C.levelOfSection(l.section) === 0 ? 3 : 0));
    if (!C.levelDone(stars, 0) || C.levelDone(stars, 1) || C.courseDone(stars)) return 'done';
    const won = C.cardsWon({ stars });
    if (!won.includes('level1') || won.includes('level2')) return won.join();
    if (C.levelOfSection(C.LESSONS[C.nextLessonIn(stars)].section) !== 1) return 'next lesson';
  });
  check('Every Level 2 kind is asked', L2, (k) => (ofKind(k).length ? null : k));
  check('Intervals by number: letters counted with both ends', ofKind('ivNumber'), (q) => {
    const [a, b] = q.view.staff.notes.map(noteOf);
    return letters(a, b) + 1 === Number(q.answer) ? null : `${nameOf(a)} ${nameOf(b)}: ${q.answer}`;
  });
  check('Intervals by name: letters and half steps both right, only one right button', ofKind('ivName', 'ivHear'), (q) => {
    const [a, b] = q.kind === 'ivName' ? q.view.marks : q.sound.slice(-2).map((e) => e.notes[0]);
    if (C.INTERVALS[q.answer][1] !== b - a) return `${a} ${b}: ${q.answer}`;
    if (q.choices.filter((c) => C.INTERVALS[c.id][1] === b - a).length !== 1) return 'two right buttons';
  });
  check('Intervals to tap: the note is spelled on the right letter, the right number of half steps up', ofKind('ivTapNumber', 'ivBuild'), (q) => {
    const a = q.prompt.vars.note, b = q.answer.note, iv = q.prompt.vars.iv.t;
    const semis = C.midiOf(b) - C.midiOf(a), steps = letters(a, b);
    if (q.answer.midi !== C.midiOf(b)) return 'key and name differ';
    if (q.answer.midi > q.view.hi || q.view.marks[0] < q.view.lo) return 'off the keyboard';
    if (iv.startsWith('ivn_')) return steps + 1 === Number(iv.slice(4)) && !b.a ? null : `${iv}: ${nameOf(a)} ${nameOf(b)}`;
    const [l, st] = C.INTERVALS[iv.slice(3)];
    if (steps !== l || semis !== st) return `${iv}: ${nameOf(a)} ${nameOf(b)}`;
    return theory.spellOnLetter(b.l, keyOf(b), false) === nameOf(b) ? null : `spelled ${nameOf(b)}`;
  });
  check('By ear in Meet: every choice plays first, its button lit, then one again; later only the one to name', ofKind('ivHear', 'triadHear'), (q) => {
    const refs = q.sound.filter((e) => e.choice !== undefined).map((e) => e.choice), myst = q.sound.filter((e) => e.mystery);
    if (!refs.length) return myst.length || q.prompt.key === 'askHearFirst' ? 'no references' : null;
    if (refs.join() !== q.choices.map((c) => c.id).join()) return `references ${refs}`;
    if (myst.length !== 1 || q.sound.some((e, i) => i && e.at < q.sound[i - 1].at)) return 'the ? note';
    const at = q.sound.findIndex((e) => e.choice === q.answer), end = q.sound.indexOf(myst[0]);
    if (q.sound[at].notes.join() !== q.sound[end].notes.join()) return 'the last one is not the answer';
  });
  check('Major scales in 13 keys: spelled as theory.js spells them', Object.keys(C.KEY_NOTES_BY_SIG).map(Number), (sig) => {
    const sc = C.majorScale(sig), want = scaleNames(sc[0]);
    if (sc.some((n) => !n)) return `${sig}: a double sign`;
    if (sc.slice(0, 7).map(nameOf).join() !== want.join()) return `${sig}: ${sc.map(nameOf)} / ${want}`;
    const signs = sc.slice(0, 7).filter((n) => n.a);
    if (signs.length !== Math.abs(sig) || signs.some((n) => n.a !== (sig > 0 ? '#' : 'b'))) return `${sig}: ${signs.map(nameOf)}`;
  });
  check('Scale questions: the step, the next note, the numbered note, the odd one out', ofKind('scaleStep', 'scaleNext', 'scaleNote', 'scaleOdd'), (q) => {
    if (q.kind === 'scaleStep') {
      const [a, b] = q.view.staff.notes.filter((n) => n.cls === 'hl').map((n) => C.midiOf(noteOf(n)));
      return { 1: 'half', 2: 'whole' }[b - a] === q.answer ? null : `${a} ${b} ${q.answer}`;
    }
    const names = scaleNames(q.prompt.vars.key), right = nameOf(rightChoice(q).label.note);
    const inKey = q.choices.filter((c) => names.includes(nameOf(c.label.note)));
    if (q.kind === 'scaleOdd') return !names.includes(right) && inKey.length === q.choices.length - 1 ? null : `${names}: ${right}`;
    const i = q.kind === 'scaleNext' ? q.view.staff.notes.length : q.prompt.vars.n - 1;
    return names[i % 7] === right ? null : `${names} at ${i}: ${right}`;
  });
  check('Is this a major scale: yes only when its steps are whole whole half whole whole whole half', ofKind('scaleHear'), (q) => {
    const ms = q.sound.slice(-8).map((e) => e.notes[0]), steps = ms.slice(1).map((m, i) => m - ms[i]).join('');
    return (steps === '2212221') === (q.answer === 'yes') ? null : `${steps}: ${q.answer}`;
  });
  check('Key signatures: the right key, and the signs sit where the key needs them', ofKind('sigName', 'sigPick'), (q) => {
    const sig = Number(q.answer), shown = q.kind === 'sigName' ? q.view.staff.sig : rightChoice(q).label.staff.sig;
    if (shown !== sig) return `${shown} / ${sig}`;
    const key = q.kind === 'sigName' ? rightChoice(q).label.key : q.prompt.vars.key;
    const want = scaleNames(key).filter((n) => n.length > 1).map((n) => n[0]).sort().join();
    const got = staff.sigSteps(sig).map((st) => 'CDEFGAB'[(30 + st) % 7]).sort().join();   // step 0 is E4 = 30
    return want === got ? null : `${nameOf(key)}: ${got} / ${want}`;
  });
  check('A note in a key: named with the signature, drawn without a sign', ofKind('sigNote'), (q) => {
    const n = q.view.staff.notes[0], names = scaleNames(C.KEY_NOTES_BY_SIG[q.view.staff.sig]), right = nameOf(rightChoice(q).label.note);
    if (n.acc) return 'a sign is drawn';
    return names.find((x) => x[0] === 'CDEFGAB'[n.letter]) === right ? null : `${names}: ${right}`;
  });
  const QUAL = { maj: '4,3', min: '3,4', dim: '3,3', aug: '4,4' };
  const gaps = (ms) => ms.slice(1).map((m, i) => m - ms[i]).join();
  check('Triads: every other letter; major, minor, diminished and augmented by their half steps', ofKind('triadPick', 'triadMissing', 'triadTap', 'triadKind', 'triadHear', 'triadName', 'triadTurn'), (q) => {
    if (q.kind === 'triadPick') {
      const isTriad = (c) => { const n = c.label.staff.notes.map(noteOf); return letters(n[0], n[1]) === 2 && letters(n[1], n[2]) === 2; };
      return q.choices.filter(isTriad).length === 1 && isTriad(rightChoice(q)) ? null : JSON.stringify(q.choices);
    }
    if (q.kind === 'triadMissing' || q.kind === 'triadTap') {
      const n = q.kind === 'triadTap' ? q.answer.note : rightChoice(q).label.note, third = /Third/.test(q.prompt.key);
      return (n.l - q.prompt.vars.note.l + 7) % 7 === (third ? 2 : 4) && (q.kind !== 'triadTap' || q.answer.midi === C.midiOf(n) && n.o * 7 + n.l > q.prompt.vars.note.o * 7 + q.prompt.vars.note.l && q.answer.midi <= q.view.hi) ? null : `${nameOf(n)} on ${nameOf(q.prompt.vars.note)}`;
    }
    if (q.kind === 'triadKind') return gaps(q.view.marks) === QUAL[q.answer] ? null : `${q.view.marks}: ${q.answer}`;
    if (q.kind === 'triadHear') return gaps(q.sound[q.sound.length - 1].notes) === QUAL[q.answer] ? null : `${q.answer}`;
    const tri = q.view.staff.notes.map(noteOf), ms = tri.map(C.midiOf);
    if (q.kind === 'triadName') {
      const c = rightChoice(q).label.chord, named = theory.nameNotes(ms, false);
      if (c.l !== tri[0].l || c.a !== (tri[0].a || '') || gaps(ms) !== QUAL[c.q]) return `${tri.map(nameOf)}: ${JSON.stringify(c)}`;
      return c.q === 'aug' || named.root === nameOf(tri[0]) ? null : `${tri.map(nameOf)}: theory.js says ${named.name}`;
    }
    const to = C.midiOf(rightChoice(q).label.note), third = ((to - ms[0]) % 12 + 12) % 12;
    return third === (q.prompt.key === 'askToMinor' ? 3 : 4) && rightChoice(q).label.note.l === tri[1].l ? null : `${tri.map(nameOf)}: ${nameOf(rightChoice(q).label.note)}`;
  });
  check('Level 2 spells no E#, B#, Cb, Fb and no double signs; every marked key is on the keyboard', asked.filter((a) => L2.includes(a.q.kind)), ({ q }) => {
    const ns = [...(q.choices || []).map((c) => c.label.note).filter(Boolean), ...(q.answer.note ? [q.answer.note] : []), ...Object.values(q.prompt.vars || {}).filter((v) => v && v.l !== undefined)];
    const odd = ns.map(nameOf).find((n) => ['E#', 'B#', 'Cb', 'Fb'].includes(n));
    if (odd && !(q.view && q.view.staff && Math.abs(q.view.staff.sig) >= 6)) return `${q.kind}: ${odd}`;
    if (q.view && q.view.marks && q.view.marks.some((m) => m < q.view.lo || m > q.view.hi)) return `${q.kind}: ${q.view.marks}`;
  });
  check('Staff: key signatures and chords draw as asked', [0], () => {
    const base = staff.staffSvg({ notes: [] }), two = staff.staffSvg({ sig: 2, notes: [] }), flats = staff.staffSvg({ sig: -3, notes: [], clef: 'bass' });
    if (base.includes('st-sig') || !two.includes('st-sig') || !flats.includes('st-sig')) return 'signature';
    if (staff.sigSteps(2).join() !== '8,5' || staff.sigSteps(-3).join() !== '4,7,3' || staff.sigSteps(1, 'bass').join() !== '6') return 'sign places';
    const w = (notes) => Number(staff.staffSvg({ notes }).match(/viewBox="\S+ \S+ (\S+)/)[1]);
    const c = [{ letter: 0, octave: 4 }, { letter: 2, octave: 4, stack: true }, { letter: 4, octave: 4, stack: true }];
    if (w(c) !== w(c.slice(0, 1))) return 'a chord takes one place';
    if (c.some((n) => n.x !== undefined)) return 'the notes given are changed';
  });

  // --- The staff drawing ---
  check('Staff places: E4 and G2 are the bottom lines; middle C has one ledger line in treble', [0], () => {
    if (staff.staffStep(2, 4, 'treble') !== 0 || staff.staffStep(4, 2, 'bass') !== 0) return 'bottom lines';
    if (staff.staffStep(3, 5, 'treble') !== 8 || staff.staffStep(5, 3, 'bass') !== 8) return 'top lines F5, A3';
    if (staff.staffStep(0, 4, 'treble') !== -2 || staff.staffStep(0, 4, 'bass') !== 10) return 'middle C';
    const ledgers = (svg) => (svg.match(/class="st-line"/g) || []).length;
    if (ledgers(staff.staffSvg({ notes: [{ letter: 0, octave: 4 }] })) !== 6) return 'C4: 5 lines + 1 ledger';
    if (ledgers(staff.staffSvg({ notes: [{ letter: 5, octave: 5 }] })) !== 6) return 'A5: 5 lines + 1 ledger';
    const named = staff.staffSvg({ notes: [{ letter: 4, octave: 4, dur: 'w', name: 'G' }, { letter: 0, octave: 4, dur: 'w', name: 'C<' }] });
    if ((named.match(/<text/g) || []).length !== 2 || !named.includes('>G<') || !named.includes('C&lt;')) return 'note names under the staff';
    if (staff.grandStaffOf(0, 4) !== 'treble' || staff.grandStaffOf(6, 3) !== 'bass') return 'grand staff split';
  });

  // --- Stars, the run, Review ---
  check('Stars from first tries: 14–15 = 3, 10–13 = 2, less = 1', [[15, 3], [14, 3], [13, 2], [10, 2], [9, 1], [0, 1]], ([r, s]) => (C.starsForRun(r, 15) === s ? null : `${r}: ${C.starsForRun(r, 15)}`));
  check('A wrong answer comes back at the end until it is right; first tries counted once', [0], () => {
    const run = C.createRun(C.LESSONS[0].pools, { random: seeded(7) });
    let q, n = 0, wrongOnce = 0;
    while ((q = run.next())) {
      n++;
      const ok = !(q.first && n % 3 === 0);
      if (!ok) wrongOnce++;
      run.answer(q, ok);
    }
    if (n !== 15 + wrongOnce) return `${n} asked, ${wrongOnce} wrong`;
    if (run.firstRight !== 15 - wrongOnce) return `firstRight ${run.firstRight}`;
  });
  check('Review: kept questions, newest first, no doubles, at most 30; needs 5', [0], () => {
    let list = [];
    const qs = Array.from({ length: 40 }, (_, i) => C.makeQuestion('staffName', {}, seeded(i)));
    qs.forEach((q) => { list = C.noteMistake(list, q); });
    list = C.noteMistake(list, qs[39]);
    if (list.length !== 30) return `${list.length} kept`;
    if (JSON.stringify(list[0]) !== JSON.stringify(qs[39])) return 'not newest first';
    if (C.reviewRun(list.slice(0, 4))) return 'review with 4';
    const run = C.reviewRun(list.slice(0, 6), { random: seeded(1) });
    if (!run || run.total !== 6) return `review length ${run && run.total}`;
    if (C.forgetMistake(list, list[3]).length !== 29) return 'forget';
  });
  check('Every question knows the unit whose card explains it; a mistake kept before units were is still the same one', C.LESSONS, (l) => {
    const run = C.createRun(l.pools, { random: seeded(l.index + 1) });
    for (let k = 0; k < 15; k++) {
      const q = run.next(), u = C.unitById(q.unit);
      if (!u || !u.kinds.some(([kind]) => kind === q.kind)) return `${l.id}: ${q.kind} from ${q.unit}`;
      const { unit, ...old } = q;
      if (C.noteMistake([old], q).length !== 1 || C.forgetMistake([old], q).length) return `${l.id}: a mistake without its unit isn't found`;
      run.answer(q, true);
    }
  });
  check('Checkpoints can always be tried; passing one gives its section its stars', [0], () => {
    const stars = C.LESSONS.map(() => 0);
    const ck = C.LESSONS.find((l) => l.type === 'check' && l.section === 1);
    if (!C.lessonOpenIn(stars, ck.index)) return 'checkpoint locked';
    const after = C.checkpointSkip(stars, ck.index, 3);
    if (!C.sectionDone(after, 1) || C.sectionDone(after, 0)) return 'skip';
  });

  check('With a section\'s lessons done its Checkpoint is a normal lesson; before that it is for skipping', [0], () => {
    const stars = C.LESSONS.map((l) => (l.section === 0 && l.type !== 'check' ? 1 : 0));
    if (!C.lessonsDone(stars, 0) || C.sectionDone(stars, 0)) return 'lessons done';
    stars[0] = 0;
    if (C.lessonsDone(stars, 0)) return 'one lesson missing';
  });

  // --- The days ---
  check('Streak: one missed day forgiven once a week; the goal counts today', [0], () => {
    let s = C.recordDay(null, '2026-12-01');
    s = C.recordDay(s, '2026-12-02');
    s = C.recordDay(s, '2026-12-04');
    if (s.count !== 3 || s.rest !== '2026-12-04') return `rest day: ${JSON.stringify(s)}`;
    s = C.recordDay(s, '2026-12-06');
    if (s.count !== 1) return `second rest in a week: ${JSON.stringify(s)}`;
    if (C.streakNow(C.recordDay(null, '2026-12-01'), '2026-12-05') !== 0) return 'broken streak shows 0 (the page shows Welcome back)';
    const g = C.addToGoal(C.addToGoal({ day: null, done: 0 }, '2026-12-07'), '2026-12-07');
    if (C.goalToday(g, '2026-12-07') !== 2 || C.goalToday(g, '2026-12-08') !== 0) return 'goal';
  });

  // --- The band and the cards ---
  check('The band: one musician per finished section, in order', [0], () => {
    const stars = C.LESSONS.map(() => 0);
    if (C.bandOf(stars).length) return 'band at start';
    C.LESSONS.forEach((l) => { if (l.section <= 1) stars[l.index] = 1; });
    if (C.bandOf(stars).join() !== 'piano,voice') return C.bandOf(stars).join();
  });
  check('The band plays only its musicians, inside its length, in the band\'s range', [[], ['piano'], ['piano', 'drums'], C.MUSICIANS], (band) => {
    const ev = C.bandEvents(band);
    if (band.length && !ev.length) return 'silent';
    if (ev.some((e) => !band.includes(e.part))) return 'a part not in the band';
    if (ev.some((e) => e.at < 0 || e.at + e.dur > C.BAND_LENGTH)) return 'outside its length';
    if (ev.some((e) => e.part !== 'drums' && e.notes.some((m) => m < 28 || m > 96))) return 'note out of range';
    if (ev.some((e, i) => i && e.at < ev[i - 1].at)) return 'not in time order';
  });
  check('Cards are won by what they say', [0], () => {
    const none = C.cardsWon({ stars: C.LESSONS.map(() => 0) });
    if (none.length) return `won at start: ${none}`;
    const all = C.cardsWon({ stars: C.LESSONS.map(() => 3), streak: 30, restUsed: true, lessons: 50, reviews: 1, awards: C.AWARDS });
    if (all.length !== C.CARDS.length) return `all: ${all.length} of ${C.CARDS.length}`;
    const three = C.cardsWon({ stars: C.LESSONS.map(() => 0), streak: 3, lessons: 1 });
    if (three.join() !== 'first,streak3') return three.join();
    if (!C.cardsWon({ perfect: true }).includes('perfect')) return 'the old Flawless flag is lost';
    if (new Set(C.CARDS.map((c) => c.id)).size !== C.CARDS.length) return 'two cards with one id';
  });
  check('Lesson awards: no mistakes, 10 in a row, quick, 3 lessons with no mistakes', [0], () => {
    const n = C.LESSON_LENGTH;
    const a = (o) => C.lessonAwards(o).join();
    if (a({ firstRight: n, total: n, bestRow: n, seconds: 300, flawlessRun: 1 }) !== 'perfect,combo10') return 'flawless lesson: ' + a({ firstRight: n, total: n, bestRow: n, seconds: 300, flawlessRun: 1 });
    if (a({ firstRight: n - 1, total: n, bestRow: 9, seconds: 300 }) !== '') return 'a mistake, 9 in a row';
    if (a({ firstRight: n - 1, total: n, bestRow: 9, seconds: 100 }) !== 'fast') return 'quick with 3 stars';
    if (a({ firstRight: n - 3, total: n, bestRow: 5, seconds: 100 }) !== '') return 'quick without 3 stars';
    if (!a({ firstRight: n, total: n, bestRow: n, seconds: 300, flawlessRun: 3 }).includes('hattrick')) return 'third flawless lesson';
    if (a({ firstRight: n, total: n, bestRow: n, seconds: 300, flawlessRun: 4 }).includes('hattrick')) return 'fourth is not a new hat trick';
    if (a({ firstRight: 6, total: 6, bestRow: 6, seconds: 30 }) !== '') return 'a short Review';
    if (C.AWARDS.some((id) => !C.CARDS.find((c) => c.id === id))) return 'an award without a card';
  });
  check('"Could be next" is a card not won yet, the closest', [0], () => {
    const stars = C.LESSONS.map(() => 0);
    if (C.nextCard({ stars, streak: 2, lessons: 1 }, ['first']) !== 'streak3') return 'streak at 2 of 3: ' + C.nextCard({ stars, streak: 2, lessons: 1 }, ['first']);
    if (C.nextCard({ stars, firstRight: 14, total: 15, lessons: 1 }, ['first']) !== 'perfect') return '14 of 15';
    if (C.nextCard({}, C.CARDS.map((c) => c.id)) !== null) return 'all won';
  });
  check('Tapping a rhythm: steady taps pass at any speed, a wrong gap or a missing tap fails', [0], () => {
    const b = [1, 1, 2], at = (beat) => [0, beat, 2 * beat];
    if (!C.rhythmOk(b, at(0.5)) || !C.rhythmOk(b, at(1.1))) return 'steady';
    if (!C.rhythmOk([0.5, 0.5, 1, 2], [0, 0.4, 0.75, 1.5])) return 'a little uneven';
    if (C.rhythmOk([1, 1, 2], [0, 2, 2.5])) return 'a long gap where a short one is';
    if (C.rhythmOk(b, [0, 0.7])) return 'missing tap';
  });
  // --- "Why?" (music-theory/why.js): every reason is true, says the right answer, and has its words ---
  if (strings) {
    const nm = (n) => 'CDEFGAB'[n.l] + (n.a || '');
    const lab = (l) => (l.note ? nm(l.note) : l.key ? `${nm(l.key)} major` : l.chord ? nm(l.chord) + { maj: '', min: 'm', dim: 'dim', aug: 'aug' }[l.chord.q] : l.chords ? l.chords.map((c) => lab({ chord: c })).join(l.sep || ' – ') : l.text || l.num || strings.en[l.t]);
    const word = (v) => (v && v.list ? v.list.map(nm).join(' ') : v && v.label ? lab(v.label) : v && v.t ? strings.en[v.t] : v && typeof v === 'object' ? nm(v) : String(v));
    const say = (w) => strings.en[w.key].replace(/\{(\w+)\}/g, (m, k) => (w.vars && k in w.vars ? word(w.vars[k]) : m));
    const units = C.ALL_SECTIONS.flatMap((s) => s.units), every = [];   // the drafts too
    units.forEach((u, k) => u.kinds.forEach(([kind, o]) => { for (let n = 0; n < 40; n++) every.push(C.makeQuestion(kind, { ...o, easy: n % 2 === 0 }, seeded(k * 1000 + n))); }));
    check('Why?: every kind of question has a reason, or is on the list of those without; its words exist in three languages', every, (q) => {
      const w = whyOf(q);
      if (WITHOUT_WHY.includes(q.kind)) return w ? `${q.kind}: a reason it should not have` : null;
      if (!w) return `${q.kind}: no reason`;
      for (const la of ['en', 'es', 'it']) {
        const text = strings[la][w.key];
        if (!text) return `${la}: no string ${w.key}`;
        const holes = [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(), en = [...strings.en[w.key].matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();
        if (holes !== en) return `${la} ${w.key}: ${holes} for ${en}`;
      }
      const text = say(w);
      if (/[{}]|undefined|NaN|null/.test(text)) return `${q.kind}: ${text}`;
      if (text.split(' ').length > 14) return `${q.kind}: too long: ${text}`;
      const c = q.choices && q.choices.find((x) => String(x.id) === String(q.answer));
      if (c && (c.label.note || c.label.key || c.label.chord || c.label.num) && !text.includes(q.kind === 'circleFifth' ? nm(c.label.key) + '.' : lab(c.label))) return `${q.kind}: "${text}" does not say ${lab(c.label)}`;
      if (q.input === 'keys' && !text.includes(nm(q.answer.note || q.prompt.vars.note))) return `${q.kind}: "${text}" does not say the key`;
    });
    // The drafts: the order of sharps and flats, and the circle, against the scales themselves.
    const signsOf = (n) => { const sig = Object.keys(C.KEY_NOTES_BY_SIG).find((x) => nm(C.KEY_NOTES_BY_SIG[x]) === nm(n)); return C.majorScale(sig).slice(0, 7).filter((x) => x.a).map(nm); };
    check('The order of sharps and flats, and the circle of fifths: every answer is true, and only one is', every.filter((q) => /^(sigNext|sigCount|sigLast|circle)/.test(q.kind)), (q) => {
      const c = q.choices.find((x) => String(x.id) === String(q.answer)), v = q.prompt.vars || {}, order = q.prompt.key.includes('Sharp') ? 'F#C#G#D#A#E#' : 'BbEbAbDbGbCb';
      if (new Set(q.choices.map((x) => (x.label.key ? pc(C.midiOf(x.label.key)) : lab(x.label)))).size !== 4) return `${q.kind}: choices ${q.choices.map((x) => lab(x.label))}`;
      const fifthUp = (a, b) => (C.midiOf(b) - C.midiOf(a) + 24) % 12 === 7 && (b.l - a.l + 7) % 7 === 4;
      const ok = {
        sigNext: () => nm(c.label.note) === order.slice(2 * Math.abs(q.view.staff.sig), 2 * Math.abs(q.view.staff.sig) + 2),
        sigCount: () => signsOf(v.key).length === Number(c.label.num) && signsOf(v.key).every((x) => x[1] === (q.prompt.key === 'askCountSharps' ? '#' : 'b')),
        sigLast: () => { const mine = signsOf(v.key); return nm(c.label.note) === order.slice(2 * mine.length - 2, 2 * mine.length) && mine.includes(nm(c.label.note)); },
        circleMore: () => { const a = signsOf(v.key), b = signsOf(c.label.key); return b.length === a.length + 1 && b.every((x) => x[1] === (q.prompt.key === 'askMoreSharp' ? '#' : 'b')); },
        circleFifth: () => (q.prompt.key === 'askFifthUp' ? fifthUp(v.note, c.label.key) : fifthUp(c.label.key, v.note)),
        circleGap: () => { const k = C.CIRCLE.indexOf(q.view.gap), at = (i) => C.KEY_NOTES_BY_SIG[C.CIRCLE[(i + 12) % 12]]; return pc(C.midiOf(c.label.key) - C.midiOf(at(k - 1))) === 7 && pc(C.midiOf(at(k + 1)) - C.midiOf(c.label.key)) === 7; },
      }[q.kind]();
      return ok ? null : `${q.kind}: ${JSON.stringify(q.prompt)} -> ${lab(c.label)}`;
    });
    // Level 3, against the scale's own notes: a chord belongs to a key when all its notes do.
    const notesIn = (c) => { const t = c.q === 'maj' ? [4, 7] : c.q === 'min' ? [3, 7] : [3, 6]; return [0, ...t].map((x) => pc(C.midiOf(c) + x)); };
    const keyPcs = (n) => { const sig = Object.keys(C.KEY_NOTES_BY_SIG).find((x) => nm(C.KEY_NOTES_BY_SIG[x]) === nm(n)); return C.majorScale(sig).slice(0, 7).map((x) => pc(C.midiOf(x))); };
    const belongs = (c, key) => notesIn(c).every((x) => keyPcs(key).includes(x));
    const degree = (c, key) => keyPcs(key).indexOf(pc(C.midiOf(c))) + 1;
    const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, 'vii°': 7 };
    const isNumeral = (c, key, r) => belongs(c, key) && degree(c, key) === ROMAN[r.toLowerCase()] && (r === r.toUpperCase()) === (c.q === 'maj') && r.includes('°') === (c.q === 'dim');
    const ends = (list) => { const [a, b] = list.slice(-2).map((r) => ROMAN[r.toLowerCase()]); return b === 5 ? 'wait' : a === 5 && b === 1 ? 'done' : a === 4 && b === 1 ? 'amen' : a === 5 && b === 6 ? 'surprise' : '?'; };
    check('Level 3, the chords of a key: every answer is true, and only one is', every.filter((q) => /^(dc|rn|td|lead|end|row)/.test(q.kind)), (q) => {
      const v = q.prompt.vars || {}, right = q.choices.filter((x) => String(x.id) === String(q.answer)), bad = (m) => `${q.kind}: ${m} ${JSON.stringify(v)} -> ${q.choices.map((x) => lab(x.label))}, answer ${q.answer}`;
      if (right.length !== 1 || new Set(q.choices.map((x) => lab(x.label))).size !== q.choices.length) return bad('choices');
      const only = (ok) => q.choices.every((x) => ok(x) === (x === right[0]));
      const rule = {
        dcBuild: () => only((x) => belongs(x.label.chord, v.key) && degree(x.label.chord, v.key) === v.n), dcBelongs: () => only((x) => belongs(x.label.chord, v.key)), dcOut: () => only((x) => !belongs(x.label.chord, v.key)),
        dcKind: () => only((x) => belongs({ ...C.majorScale(Object.keys(C.KEY_NOTES_BY_SIG).find((k) => nm(C.KEY_NOTES_BY_SIG[k]) === nm(v.key)))[v.n - 1], q: x.id }, v.key)),
        dcWhich: () => only((x) => belongs({ ...C.majorScale(0)[x.label.num - 1], q: { askDcMaj: 'maj', askDcMin: 'min', askDcDim: 'dim' }[q.prompt.key] }, C.majorScale(0)[0])),
        rnName: () => only((x) => isNumeral(x.label.chord, v.key, v.r)), rnWhich: () => only((x) => isNumeral(v.x.label.chord, v.key, x.label.text)),
        tdName: () => only((x) => isNumeral(x.label.chord, v.key, q.prompt.key === 'askTonic' ? 'I' : 'V')), leadNote: () => only((x) => pc(C.midiOf(v.key) - C.midiOf(x.label.note)) === 1 && nm(x.label.note) !== nm(v.key)),
        endHome: () => (pc(q.sound[q.sound.length - 1].notes[0]) === pc(q.sound[0].notes[0])) === (q.answer === 'home'),
        endHear: () => { const at = (e) => pc(e.notes[0] - q.sound[0].notes[0]), [a, b] = q.sound.slice(-2).map(at); return { '7,0': 'done', '5,0': 'amen', '5,7': 'wait', '7,9': 'surprise' }[`${a},${b}`] === q.answer; },
        endName: () => { const r = [v.a, v.b].map((x) => x.label.text || Object.keys(ROMAN).flatMap((y) => [y, y.toUpperCase()]).find((y) => isNumeral(x.label.chord, v.key, y))); return ends(r) === q.answer; },
        rowName: () => only((x) => x.label.chords.every((c, i) => isNumeral(c, v.key, v.r.split(' – ')[i]))), rowWhich: () => only((x) => x.label.text.split(' – ').every((y, i) => isNumeral(v.x.label.chords[i], v.key, y))),
      }[q.kind]();
      if (!rule) return bad('wrong');
      return [...(q.sound || []), ...(q.after || [])].every((e) => e.notes.every((m) => m >= 40 && m <= 84)) ? null : bad('a sound out of range');
    });
    check('Drafts are out of the course, and finished sections stay finished when they come in', [0], () => {
      if (C.SECTIONS.some((s) => s.units.some((u) => u.draft)) || C.LESSONS.some((l) => /^(sigOrder|circle|dc|numerals|tonicDom|endings|fourChords|keyChords|homeAway)/.test(l.id))) return 'a draft is in the course';
      const c = C.carryStars({ 'sigFlats-meet': 2, 'sigFlats-practise': 3, 'sigFlats-mix': 1 });
      return c['circle-mix'] === 1 && c['sigOrder-practise'] === 3 ? null : JSON.stringify(c);
    });
    // Every place on the staves, written out by hand.
    const treble = { 28: 'The short line under the staff is middle C.', 29: 'Just under the bottom line is D.', 30: 'The bottom line is E.', 31: 'The first space from the bottom is F.', 32: 'The second line from the bottom is G.', 33: 'The second space from the bottom is A.', 34: 'The middle line is B.', 35: 'The third space from the bottom is C.', 36: 'The fourth line from the bottom is D.', 37: 'The top space is E.', 38: 'The top line is F.', 39: 'Just above the top line is G.' };
    const B = ' in the bass clef', bass = { 17: `Just under the bottom line${B} is F.`, 18: `The bottom line${B} is G.`, 19: `The first space from the bottom${B} is A.`, 20: `The second line from the bottom${B} is B.`, 21: `The second space from the bottom${B} is C.`, 22: `The middle line${B} is D.`, 23: `The third space from the bottom${B} is E.`, 24: `The fourth line from the bottom${B} is F.`, 25: `The top space${B} is G.`, 26: `The top line${B} is A.`, 27: `Just above the top line${B} is B.`, 28: 'The short line above the staff is middle C.' };
    const places = [...Object.entries(treble).map((e) => ['treble', ...e]), ...Object.entries(bass).map((e) => ['bass', ...e]), ...Object.entries({ ...bass, ...treble, 28: 'The short line between the two staves is middle C.' }).map((e) => ['grand', ...e])];
    check('Why?: every line and space', places, ([clef, d, want]) => {
      const got = say(whyOf({ kind: 'staffName', view: { staff: { clef, notes: [{ letter: d % 7, octave: Math.floor(d / 7) }] } } }));
      return got === want ? null : `${clef} ${d}: ${got}`;
    });
    // The white keys beside the black ones, from the keyboard itself.
    check('Why?: every white key', [0, 1, 2, 3, 4, 5, 6], (l) => {
      const want = ['just left of the two', 'between the two', 'just right of the two', 'just left of the three', 'between the first and second of the three', 'between the second and third of the three', 'just right of the three'][l];
      const got = say(whyOf({ kind: 'findKey', prompt: { vars: { note: { l, o: 4 } } } }));
      return got === `${'CDEFGAB'[l]} is ${want} black keys.` ? null : got;
    });
    // The signatures: the notes named are the scale's own sharps or flats, in the order they are written.
    check('Why?: key signatures', [-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6], (sig) => {
      const signs = C.signatureNotes(sig).map(nm), scale = C.majorScale(sig).slice(0, 7).filter((n) => n.a).map(nm);
      if ([...signs].sort().join() !== [...scale].sort().join()) return `${sig}: ${signs} for ${scale}`;
      if (signs.join(' ') !== (sig > 0 ? 'F# C# G# D# A# E#' : 'Bb Eb Ab Db Gb Cb').split(' ').slice(0, Math.abs(sig)).join(' ')) return `${sig}: order ${signs}`;
      const w = whyOf({ kind: 'sigName', answer: String(sig) }), y = w.vars.y && nm(w.vars.y);
      if (sig > 0 && y !== signs[signs.length - 1]) return `${sig}: last sharp ${y}`;
      if (sig < -1 && y !== signs[signs.length - 2]) return `${sig}: last flat but one ${y}`;
    });
    // The numbers, counted again on the keyboard.
    check('Why?: counts, half steps, beats and sums', every, (q) => {
      const w = whyOf(q), v = (w && w.vars) || {}, c = q.choices && q.choices.find((x) => String(x.id) === String(q.answer)), m = (n) => C.midiOf(n), val = (x) => ({ '½': 0.5, '1½': 1.5 }[x] || Number(x));
      const staffNotes = q.view && q.view.staff && q.view.staff.notes.map((n) => ({ l: n.letter, o: n.octave, a: n.acc }));
      const bad = {
        ivNumber: () => v.list.list.length !== Number(v.n) || m(v.list.list[v.list.list.length - 1]) !== m(staffNotes[1]),
        ivTapNumber: () => m(v.list.list[v.list.on]) !== q.answer.midi || v.list.list.length !== v.n,
        ivName: () => v.n !== q.view.marks[1] - q.view.marks[0], ivBuild: () => m(v.a) + v.n !== q.answer.midi,
        scaleNote: () => nm(v.list.list[v.list.on]) !== nm(c.label.note) || v.list.list.some((n, i, l) => i && ![1, 2].includes(m(n) - m(l[i - 1]))),
        scaleNext: () => m(v.x) - m(v.p) !== (w.key === 'whyNextHalf' ? 1 : 2), scaleOdd: () => v.x.l !== v.y.l || nm(v.x) === nm(v.y),
        scaleHear: () => q.answer === 'no' && ![3, 6, 7].includes(v.n), scaleStep: () => q.answer === 'half' && ![3, 7].includes(v.a),
        triadKind: () => v.a !== q.view.marks[1] - q.view.marks[0] || v.b !== q.view.marks[2] - q.view.marks[1],
        triadName: () => v.a !== m(staffNotes[1]) - m(staffNotes[0]) || v.b !== m(staffNotes[2]) - m(staffNotes[1]),
        triadMissing: () => nm(v.list.list[v.list.on]) !== nm(c.label.note), triadTap: () => m(v.list.list[v.list.on]) !== q.answer.midi,
        triadTurn: () => (w.key === 'whyMinor' ? 3 : 4) !== m(v.x) - m(staffNotes[0]),
        barFill: () => val(v.a) + val(v.b) !== v.n || { q: 1, h: 2, hd: 3, w: 4 }[q.answer] !== val(v.b),
        dotted: () => val(v.c) !== Number(q.answer) || (v.a && val(v.a) + val(v.b) !== val(v.c)), longer: () => (val(v.a) > val(v.b) ? 0 : 1) !== q.answer,
        noteBeats: () => !strings.en[w.key].includes(`${c.label.num} beat`),
        stepFrom: () => (m(v.x) - m(v.n) + 12) % 12 !== { whyRight: 1, whyLeft: 11, whyRight2: 2, whyLeft2: 10 }[w.key],
        blackName: () => (m(v.x) - m(v.n) + 12) % 12 !== { whyRight: 1, whyLeft: 11 }[w.key], findSharp: () => (m(v.x) - m(v.n) + 12) % 12 !== { whyRight: 1, whyLeft: 11 }[w.key],
        otherName: () => pc(m(v.a) + 1) !== pc(m(v.x)) || pc(m(v.b) - 1) !== pc(m(v.x)) || pc(m(v.x)) !== pc(m(v.y)),
        stepSkip: () => ({ whyStep: 1, whySkipL: 2, whySkipS: 2, whySame: 0 }[w.key] !== Math.abs(staffNotes[1].o * 7 + staffNotes[1].l - staffNotes[0].o * 7 - staffNotes[0].l)),
      }[q.kind];
      return bad && bad() ? `${q.kind}: ${say(w)}` : null;
    });
  }
  return out;
}
