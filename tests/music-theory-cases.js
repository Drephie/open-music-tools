/* tests/music-theory-cases.js: checks for music-theory/course.js (every lesson's
 * questions, stars, the run, streak, band, cards, Review) and shared/ui/staff.js,
 * shared by tests/music-theory.html and tests/tools/run-music-theory-test.js.
 * checkCourse(C, staff, theory) -> [{ section, checked, failed, examples }]
 */
export function checkCourse(C, staff, theory) {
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
  check('Keyboard answers: the key asked for (any octave)', ofKind('findKey', 'findSharp', 'staffPlay'), (q) => {
    const n = q.kind === 'staffPlay' ? noteOf(q.view.staff.notes[0]) : q.prompt.vars.note;
    if (q.answer.pc !== pc(C.midiOf(n))) return `${q.kind}: ${JSON.stringify(n)} answer ${q.answer.pc}`;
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
  check('Checkpoints can always be tried; passing one gives its section its stars', [0], () => {
    const stars = C.LESSONS.map(() => 0);
    const ck = C.LESSONS.find((l) => l.type === 'check' && l.section === 1);
    if (!C.lessonOpenIn(stars, ck.index)) return 'checkpoint locked';
    const after = C.checkpointSkip(stars, ck.index, 3);
    if (!C.sectionDone(after, 1) || C.sectionDone(after, 0)) return 'skip';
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
  return out;
}
