/* tests/ear-trainer-course-cases.js: checks of ear-trainer/course.js (the
 * course, Beta), shared by tests/ear-trainer.html and
 * tests/tools/run-ear-trainer-test.js.
 *
 *   checkCourse(c, theory) -> [{ section, checked, failed, examples }]
 *   c: the course module; theory: shared/theory.js
 *
 * Every lesson's questions are made many times (seeded, so a failure repeats)
 * and checked against what they claim: intervals and chords through nameNotes,
 * steps against the key the opening chords set, higher/lower, same/different,
 * step/leap, melodies and progressions by their notes. Then lesson runs, the
 * path, the move from the first version's stars, the streak days, the daily
 * goal and the review of mix-ups.
 */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function section(name) {
  const row = { section: name, checked: 0, failed: 0, examples: [] };
  row.check = (ok, msg) => {
    row.checked++;
    if (!ok) { row.failed++; if (row.examples.length < 8) row.examples.push(msg()); }
  };
  return row;
}
const pc = (n) => ((n % 12) + 12) % 12;
const STEPS = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
const J = JSON.stringify;

export function checkCourse(c, theory) {
  const rows = [];
  const random = seeded(777);

  // --- Nothing to guess (2026-12-26: the new sound was right 7 times in 10, sometimes 8 times out of 8) ---
  const fairness = section('lessons: no answer is right so often that it can be guessed, and no two lessons of a unit are the same');
  for (const l of c.LESSONS) {
    if (l.pools.some((p) => p.kind === 'melody')) continue;
    const right = {};
    let total = 0;
    for (let k = 0; k < 40; k++) {
      const run = c.createRun(l, { random }), list = {};
      let qn = null;
      while ((qn = run.next(qn))) { run.answer(qn, true); const key = qn.kind + (qn.ex || '') + (qn.target ?? ''); (list[key] ||= { n: qn.choices.length, a: [] }).a.push(String(qn.answer)); }
      for (const [key, { n, a }] of Object.entries(list)) {
        const most = Math.max(...a.map((x) => a.filter((y) => y === x).length));
        fairness.check(most <= (n > 2 ? 4 : l.pools.length > 1 ? 3 : 5), () => `${l.id} ${key}: one answer ${most} times in ${a.length}`);
        fairness.check(!a.some((x, i) => i >= 3 && a[i - 1] === x && a[i - 2] === x && a[i - 3] === x), () => `${l.id} ${key}: ${a}`);
        a.forEach((x) => { right[key + x] = (right[key + x] || 0) + 1; });
        total += a.length;
      }
    }
    if (l.pools.length === 1 && l.pools[0].answers && l.pools[0].answers.length === 2) {
      const share = Math.max(...Object.values(right)) / total;
      fairness.check(share < 0.6, () => `${l.id}: the same button is right ${Math.round(100 * share)}% of the time`);
    }
  }
  c.SECTIONS.forEach((s) => s.units.forEach((u) => {
    const same = ['meet', 'practise', 'mix'].map((x) => J(u.pools[x]));
    fairness.check(new Set(same).size === 3, () => `${u.id}: two lessons are the same`);
  }));
  rows.push(fairness);

  // --- A Mix starts with earlier mix-ups ---
  const firsts = section('a Mix starts with up to 2 earlier mix-ups it teaches, the oldest first');
  {
    const mix = c.LESSONS.find((l) => l.id === 'iv5.mix'), mk = (a, b, ex = 'intervals') => ({ ex, a, b, play: ex === 'intervals' ? 'up' : 'together', range: null, mode: null, ok: 0 });
    const got = c.mixFirst([mk(5, 7), mk('maj', 'min', 'chords'), mk(11, 12), mk(7, 5), mk(4, 7)], mix);
    firsts.check(got.length === 2 && got[0].review.a === 4 && got[1].review.a === 7, () => J(got.map((p) => p.review)));
    const run = c.createRun(mix, { random, first: got });
    [4, 7].forEach((a) => { const q = run.next(); firsts.check(q.answer === a && J(q.choices) === J(mix.pools[0].answers), () => `asked ${q.answer}, want ${a}`); run.answer(q, true); });
    firsts.check(c.mixFirst([mk(5, 7)], c.LESSONS.find((l) => l.id === 'iv5.practise')).length === 0, () => 'only in a Mix');
  }
  rows.push(firsts);

  // --- The course's shape ---
  const shape = section('course: 8 sections, 40 units of 3 lessons, a checkpoint per section, every unit a Learn card');
  shape.check(c.SECTIONS.length === 8, () => `${c.SECTIONS.length} sections`);
  const units = c.SECTIONS.reduce((n, s) => n + s.units.length, 0);
  shape.check(units === 40 && c.LESSONS.length === 40 * 3 + 8, () => `${units} units, ${c.LESSONS.length} lessons`);
  const ids = new Set();
  c.LESSONS.forEach((l, i) => {
    shape.check(l.index === i && !ids.has(l.id) && l.pools.length > 0 && ['meet', 'practise', 'mix', 'check'].includes(l.type), () => `lesson ${i} ${l.id}`);
    ids.add(l.id);
  });
  c.SECTIONS.forEach((s) => {
    shape.check(c.LESSONS.filter((l) => l.section === c.SECTIONS.indexOf(s) && l.type === 'check').length === 1, () => `${s.id}: checkpoints`);
    s.units.forEach((u) => shape.check(u.learn.demos.length >= 1 && u.learn.demos.every((d) => d.events.length && (d.label.key || d.label.ref)),
      () => `${u.id}: learn demos`));
  });
  rows.push(shape);

  // --- Every question of every lesson ---
  const rowFor = {};
  const row = (k, name) => (rowFor[k] ||= section(name));
  const range = section('course questions: every note in a singable piano range (E2..G5)');
  const majorRoots = (events, T, mode) => {
    const named = events.slice(0, 4).map((e) => theory.nameNotes(e.notes));
    const want = mode === 'minor' ? ['min', 'min', 'maj', 'min'] : ['maj', 'maj', 'maj', 'maj'];
    return named.every((n, i) => n.kind === 'chord' && n.form.id === want[i])
      && J(named.map((n) => pc(n.notes.find((x) => x.name === n.root).midi))) === J([pc(T), pc(T + 5), pc(T + 7), pc(T)]);
  };
  const checkQ = (qn, where) => {
    const all = qn.events.flatMap((e) => e.notes);
    range.check(all.every((m) => m >= 40 && m <= 79), () => `${where}: ${all}`);
    const isChoice = qn.kind === 'melody' ? qn.answer.every((d) => qn.choices.includes(d)) : qn.choices.includes(qn.answer);
    row('choice', 'course questions: the answer is one of the buttons, at least 2 buttons').check(isChoice && qn.choices.length >= 2,
      () => `${where}: ${J(qn.answer)} in ${J(qn.choices)}`);
    if (qn.kind === 'which') {
      const r = row('which', 'Which is it?: intervals and chords by nameNotes, steps in the key set by the chords');
      if (qn.ex === 'intervals') {
        const named = theory.nameNotes(qn.notes);
        r.check(qn.notes[1] - qn.notes[0] === qn.answer && named.kind === 'interval' && named.interval === qn.answer, () => `${where}: ${qn.answer} ${qn.notes}`);
      } else if (qn.ex === 'chords') {
        const named = theory.nameNotes(qn.notes);
        r.check(named.kind === 'chord' && named.form.id === qn.answer, () => `${where}: ${qn.answer} ${qn.notes}`);
      } else {
        r.check(majorRoots(qn.events, qn.root, qn.mode) && pc(qn.notes[0] - qn.root) === STEPS[qn.mode][qn.answer - 1],
          () => `${where}: ${qn.mode} home ${qn.root} step ${qn.answer} note ${qn.notes}`);
      }
    } else if (qn.kind === 'pick') {
      const r = row('pick', 'Pick the one: the target is really first or second, the other is different');
      const [a, b] = qn.parts;
      const t = qn.answer === 'first' ? a : b, o = qn.answer === 'first' ? b : a;
      r.check(t.answer === qn.target && o.answer !== qn.target && qn.events.length === a.events.length + b.events.length
        && qn.events.filter((e) => e.tag === 'second').every((e) => e.at > c.eventsLengthOf(a.events)), () => `${where}: ${J(qn.answer)} ${t.answer} ${o.answer}`);
    } else if (qn.kind === 'hl') {
      row('hl', 'Higher or lower: the second note really is').check((qn.notes[1] > qn.notes[0]) === (qn.answer === 'higher') && qn.notes[0] !== qn.notes[1], () => `${where}: ${qn.answer} ${qn.notes}`);
    } else if (qn.kind === 'sd') {
      row('sd', 'Same or different: the notes really are').check((qn.notes[1] === qn.notes[0]) === (qn.answer === 'same'), () => `${where}: ${qn.answer} ${qn.notes}`);
    } else if (qn.kind === 'step') {
      const gap = Math.abs(qn.notes[1] - qn.notes[0]);
      row('step', 'Step or leap: 1-2 half steps is a step, 3 or more a leap').check(gap > 0 && (gap <= 2) === (qn.answer === 'step'), () => `${where}: ${qn.answer} ${qn.notes}`);
    } else if (qn.kind === 'keymode') {
      row('keymode', 'Major or minor key: the chords are those of that key').check(majorRoots(qn.events, qn.root, qn.answer), () => `${where}: ${qn.answer}`);
    } else if (qn.kind === 'melody') {
      const notes = qn.events.slice(4).map((e) => e.notes[0]);
      row('melody', 'Melodies: the key is set, each note is the step asked, no step twice in a row').check(majorRoots(qn.events, qn.root, qn.mode)
        && notes.length === qn.answer.length && notes.every((n, i) => pc(n - qn.root) === STEPS[qn.mode][qn.answer[i] - 1] && (i === 0 || qn.answer[i] !== qn.answer[i - 1])),
      () => `${where}: ${qn.mode} ${J(qn.answer)} ${notes}`);
    } else if (qn.kind === 'prog') {
      const named = qn.events.map((e) => theory.nameNotes(e.notes.slice(1)));
      const OFF = { 1: 0, 4: 5, 5: 7, 6: 9 };
      const ok = qn.pattern[0] === 1 && qn.pattern[qn.pattern.length - 1] === qn.answer && named.every((n, i) => n.kind === 'chord'
        && n.form.id === (qn.pattern[i] === 6 ? 'min' : 'maj') && pc(n.notes.find((x) => x.name === n.root).midi) === pc(qn.root + OFF[qn.pattern[i]])
        && pc(qn.events[i].notes[0]) === pc(qn.root + OFF[qn.pattern[i]]));
      row('prog', 'Progressions: starts at home, each chord is the number it claims, the last is the answer').check(ok, () => `${where}: ${J(qn.pattern)} ${named.map((n) => n.name)}`);
    }
  };
  c.LESSONS.forEach((l) => {
    for (let k = 0; k < 40; k++) {
      const run = c.createRun(l, { random });
      let qn = null, n = 0;
      while ((qn = run.next(qn)) && n < 30) { checkQ(qn, `${l.id} #${k}.${n}`); run.answer(qn, random() < 0.7); n++; }
    }
  });
  rows.push(...Object.values(rowFor), range);

  // --- Lesson runs ---
  const runs = section('lessons: 8 questions, wrong ones come back until right, stars from first tries');
  for (let k = 0; k < 200; k++) {
    const l = c.LESSONS[Math.floor(random() * c.LESSONS.length)];
    const run = c.createRun(l, { random });
    let qn = null, firsts = 0, wrong = [], count = 0, firstRight = 0;
    while ((qn = run.next(qn))) {
      const isFirst = count < 8;
      const ok = random() < 0.6;
      if (isFirst) { firsts++; if (ok) firstRight++; }
      else runs.check(J(qn.answer) === J(wrong[0]), () => `${l.id}: repeat ${J(qn.answer)}, want ${J(wrong[0])}`);
      if (!isFirst) wrong.shift();
      if (!ok) wrong.push(qn.answer);
      run.answer(qn, ok);
      count++;
      if (count > 200) break;
    }
    runs.check(firsts === 8 && run.firstRight === firstRight && run.done() && wrong.length === 0, () => `${l.id}: ${firsts} first tries, ${count} asked`);
  }
  [[8, 3], [7, 3], [6, 2], [5, 2], [4, 1], [0, 1]].forEach(([r, s]) => runs.check(c.starsForRun(r) === s, () => `${r} of 8: ${c.starsForRun(r)}, want ${s}`));
  const meet = c.LESSONS.find((l) => l.type === 'meet' && l.pools.length === 2 && l.pools[0].kind === 'pick');
  const mr = c.createRun(meet, { random });
  const kinds = [];
  for (let i = 0; i < 8; i++) { const qn = mr.next(); kinds.push(qn.kind); mr.answer(qn, true); }
  runs.check(J(kinds) === J(['pick', 'which', 'pick', 'which', 'pick', 'which', 'pick', 'which']), () => `meet: ${kinds}`);
  rows.push(runs);

  // --- The path ---
  const path = section('path: lessons open one by one, checkpoints any time, a passed checkpoint fills its section');
  const none = c.LESSONS.map(() => 0);
  path.check(c.lessonOpenIn(none, 0) && !c.lessonOpenIn(none, 1) && c.nextLessonIn(none) === 0, () => 'start');
  const firstCheck = c.LESSONS.findIndex((l) => l.type === 'check');
  path.check(c.lessonOpenIn(none, firstCheck) && firstCheck === 12, () => `first checkpoint at ${firstCheck}`);
  const two = none.slice(); two[0] = 2; two[1] = 1;
  path.check(c.lessonOpenIn(two, 2) && !c.lessonOpenIn(two, 3) && c.nextLessonIn(two) === 2, () => 'two done');
  const skipped = c.checkpointSkip(none, firstCheck, 3);
  path.check(skipped.slice(0, 13).every((s) => s === 3) && skipped[13] === 0 && c.nextLessonIn(skipped) === 13, () => `skip: ${skipped.slice(0, 15)}`);
  const kept = two.slice(); kept[0] = 3;
  path.check(c.checkpointSkip(kept, firstCheck, 2)[0] === 3 && c.checkpointSkip(kept, firstCheck, 2)[1] === 1, () => 'skip keeps stars earned');
  rows.push(path);

  // --- From the first version's stars ---
  const mig = section("first version's stars move to the matching units");
  const empty = c.migrateStars({});
  mig.check(empty.length === c.LESSONS.length && empty.every((s) => s === 0), () => 'nothing to move');
  mig.check(c.migrateStars(null).every((s) => s === 0) && c.migrateStars({ intervals: 'x' }).every((s) => s === 0), () => 'junk');
  const one = c.migrateStars({ intervals: [2] });
  const at = (id) => c.LESSONS.findIndex((l) => l.id === id);
  mig.check(one[at('iv4_7.meet')] === 2 && one[at('iv4_7.mix')] === 2 && one[at('iv12.meet')] === 0 && one.slice(0, 13).every((s) => s === 3),
    () => `intervals lesson 1: ${one.slice(0, 20)}`);
  const full = c.migrateStars({ intervals: Array(16).fill(3), chords: Array(12).fill(1), degrees: Array(8).fill(2) });
  const secOf = (id) => c.LESSONS.filter((l) => l.section === c.SECTIONS.findIndex((s) => s.id === id)).map((l) => full[l.index]);
  mig.check(secOf('up').every((s) => s === 3) && secOf('down').every((s) => s === 3) && secOf('chords').every((s) => s === 1) && secOf('degrees').every((s) => s === 2)
    && secOf('melody').every((s) => s === 0), () => `everything: up ${secOf('up')} chords ${secOf('chords')} degrees ${secOf('degrees')}`);
  mig.check(c.nextLessonIn(full) === c.LESSONS.findIndex((l) => c.SECTIONS[l.section].id === 'melody'), () => `next after everything: ${c.nextLessonIn(full)}`);
  rows.push(mig);

  // --- Days ---
  const days = section('streak days and the daily goal, one missed day forgiven once a week');
  days.check(c.dayKey(new Date(2026, 0, 5)) === '2026-01-05' && c.daysBetween('2026-02-28', '2026-03-01') === 1 && c.daysBetween('2026-12-31', '2027-01-01') === 1
    && c.daysBetween('2028-02-28', '2028-03-01') === 2, () => 'dayKey, daysBetween');
  let s = c.recordDay(null, '2026-11-01');
  days.check(s.count === 1 && c.streakNow(s, '2026-11-01') === 1 && c.streakNow(s, '2026-11-02') === 1, () => J(s));
  s = c.recordDay(s, '2026-11-01');
  days.check(s.count === 1, () => 'twice the same day');
  s = c.recordDay(s, '2026-11-02');
  days.check(s.count === 2, () => J(s));
  days.check(c.streakNow(s, '2026-11-04') === 2 && c.streakNow(s, '2026-11-05') === 0, () => 'missed one day: still there; two: broken');
  s = c.recordDay(s, '2026-11-04');   // missed the 3rd: forgiven
  days.check(s.count === 3 && s.rest === '2026-11-04', () => J(s));
  s = c.recordDay(s, '2026-11-06');   // missed the 5th: only 2 days after a rest, not forgiven
  days.check(s.count === 1 && c.streakNow(s, '2026-11-06') === 1, () => J(s));
  days.check(c.streakNow({ last: '2026-11-04', count: 3, rest: '2026-11-04' }, '2026-11-06') === 0, () => 'second miss in a week breaks it');
  let s2 = { last: '2026-11-10', count: 9, rest: '2026-11-03' };
  s2 = c.recordDay(s2, '2026-11-12');
  days.check(s2.count === 10, () => 'a week later the rest day is free again');
  days.check(c.streakNow({ last: 'junk', count: 4 }, '2026-11-01') === 0 && c.recordDay({ last: 'junk' }, '2026-11-01').count === 1, () => 'junk');
  let g = c.addToGoal(null, '2026-11-01');
  g = c.addToGoal(g, '2026-11-01');
  days.check(c.goalToday(g, '2026-11-01') === 2 && c.goalToday(g, '2026-11-02') === 0 && c.addToGoal(g, '2026-11-02').done === 1, () => J(g));
  days.check(J(c.GOALS) === '[1,2,3,5]', () => 'goals');
  rows.push(days);

  // --- Going down and both at once in smaller steps (?new) ---
  const nw = section('?new: down and together in five small units each, two or three new intervals at a time, all twelve by the end; not in the course yet');
  nw.check(!c.NEW && !c.LESSONS.some((l) => /^[dt]_/.test(l.id)), () => 'in the course already');
  const down = c.buildSections(true)[2].units;
  nw.check(down.length === 11 && down[10].id === 'mixed', () => down.map((u) => u.id).join());
  [['d', 'down'], ['t', 'together']].forEach(([way, play]) => {
    const mine = down.filter((u) => u.id.startsWith(way + '_')), met = [];
    mine.forEach((u) => {
      const fresh = u.learn.demos.map((d) => d.label.ref[1]);
      nw.check(fresh.length >= 2 && fresh.length <= 3 && !fresh.some((a) => met.includes(a)), () => `${u.id}: new ${fresh}`);
      met.push(...fresh);
      Object.entries(u.pools).forEach(([type, pools]) => pools.forEach((pool) => {
        const asked = pool.kind === 'pick' ? [pool.target, ...pool.others] : pool.answers;
        nw.check(asked.every((a) => met.includes(a) || type === 'practise') && asked.length <= 8, () => `${u.id} ${type}: ${asked}`);
        for (let k = 0; k < 10; k++) {
          const qn = c.makeCourseQuestion(pool, { random }), want = pool.play;
          nw.check(want === play || (u.id.endsWith('_wide') && type === 'mix' && want === 'up'), () => `${u.id}: plays ${want}`);
          (qn.parts || [qn]).forEach((x) => {
            const ns = x.events.flatMap((e) => e.notes), gap = Math.abs(ns[1] - ns[0]);
            nw.check(ns.length === 2 && gap === x.answer && (want === 'together' ? x.events.length === 1 : want === 'down' ? ns[1] < ns[0] : ns[1] > ns[0]), () => `${u.id}: ${ns} for ${x.answer} ${want}`);
          });
        }
      }));
    });
    nw.check([...met].sort((a, b) => a - b).join() === '1,2,3,4,5,6,7,8,9,10,11,12', () => `${play}: ${met}`);
  });
  rows.push(nw);

  // --- Chord progressions in minor (?new): every chord named by theory.js ---
  const mp = section('?new: chord progressions in minor: i, iv, V, VI and VII are the chords they claim, over their own root; Review keeps the minor key');
  const minorUnits = c.buildSections(true).flatMap((x) => x.units).filter((u) => u.id.startsWith('mprog'));
  mp.check(minorUnits.length === 2 && !c.LESSONS.some((l) => l.id.startsWith('mprog')), () => minorUnits.map((u) => u.id).join());
  const MINOR_CHORDS = { 1: [0, 'min'], 4: [5, 'min'], 5: [7, 'maj'], 6: [8, 'maj'], 7: [10, 'maj'] };
  minorUnits.forEach((u) => Object.values(u.pools).flat().forEach((pool) => {
    for (let k = 0; k < 60; k++) {
      const qn = c.makeCourseQuestion(pool, { random });
      const ok = (x) => x.mode === 'minor' && x.pattern[0] === 1 && x.pattern[x.pattern.length - 1] === x.answer && x.choices.includes(x.answer) && x.events.every((e, i) => {
        const [off, form] = MINOR_CHORDS[x.pattern[i]], n = theory.nameNotes(e.notes.slice(1)), root = pc(x.root + off);
        return n.kind === 'chord' && n.form.id === form && pc(n.notes.find((y) => y.name === n.root).midi) === root && pc(e.notes[0]) === root && e.notes[0] < e.notes[1] && e.notes[0] >= 40;
      });
      mp.check(ok(qn), () => `${u.id}: ${J(qn.pattern)}`);
      const yours = qn.choices.find((x) => x !== qn.answer), kept = c.readMistakes(JSON.parse(J(c.noteMistake([], qn, yours))));
      mp.check(kept.length === 1 && kept[0].mode === 'minor' && kept[0].choices.includes(qn.answer), () => `${u.id}: kept ${J(kept)}`);
      const again = c.reviewPools([kept[0], kept[0], kept[0], kept[0], kept[0]]);
      mp.check(!again || ok(c.makeCourseQuestion(again[0], { random })), () => `${u.id}: in the review`);
    }
  }));
  rows.push(mp);

  // --- Review of mix-ups ---
  const rev = section('review: mix-ups noted, a lesson of them from 3, gone after 2 right');
  const lesson = c.LESSONS.find((l) => l.id === 'iv5.practise');
  let list = [];
  const qs = [];
  for (let k = 0; k < 60 && qs.length < 3; k++) {
    const qn = c.makeCourseQuestion(lesson.pools[0], { random });
    const wrong = qn.choices.find((x) => x !== qn.answer);
    if (qs.some((x) => x.answer === qn.answer)) continue;
    qs.push(qn);
    list = c.noteMistake(list, qn, wrong);
  }
  rev.check(list.length === 2 || list.length === 3, () => `noted ${list.length}`);
  list = c.noteMistake(list, qs[0], qs[0].answer);
  const chq = c.makeCourseQuestion({ kind: 'which', ex: 'chords', answers: ['maj', 'min', 'dim'] }, { random, answer: 'min' });
  list = c.noteMistake(list, chq, 'maj');
  list = c.noteMistake(list, chq, 'maj');
  rev.check(list.length >= 3 && list[0].a === 'min' && list[0].b === 'maj' && list.filter((m) => m.ex === 'chords').length === 1, () => J(list));
  const pools = c.reviewPools(list);
  rev.check(pools && pools.every((p) => p.answers.length === 2 && p.answers.includes(p.review.a) && p.answers.includes(p.review.b)), () => J(pools));
  rev.check(c.reviewPools(list.slice(0, 2)) === null, () => 'under 3: no review');
  const rq = c.makeCourseQuestion(pools[0], { random, answer: 'min' });
  let after = c.noteReviewRight(list, rq);
  rev.check(after.length === list.length && after[0].ok === 1, () => J(after[0]));
  after = c.noteReviewRight(after, c.makeCourseQuestion(pools[0], { random, answer: 'min' }));
  rev.check(after.length === list.length - 1 && !after.some((m) => m.ex === 'chords'), () => 'gone after 2 right');
  let many = [];
  for (let k = 0; k < 50; k++) many = c.noteMistake(many, c.makeCourseQuestion({ kind: 'which', ex: 'intervals', answers: c.ANSWERS_ALL_IV }, { random, answer: 1 + (k % 12) }), 1 + ((k + 3) % 12));
  rev.check(many.length <= 30, () => `${many.length} kept`);
  rows.push(rev);

  // --- Every kind of question can be reviewed ---
  const all = section('review: every kind of question in every lesson is noted, saved, read back, asked again and put right');
  const wrongFor = (qn) => (qn.kind === 'melody' ? qn.answer.map((d) => (d === qn.choices[0] ? qn.choices[1] : qn.choices[0])) : qn.choices.find((x) => x !== qn.answer));
  const noted1 = {};
  c.LESSONS.forEach((l) => l.pools.forEach((pool) => {
    for (let k = 0; k < 6; k++) {
      const qn = c.makeCourseQuestion(pool, { random }), yours = wrongFor(qn);
      if (c.isRight(qn, yours)) continue;
      const noted = c.noteMistake([], qn, yours);
      all.check(noted.length === 1, () => `${l.id} ${qn.kind}: not noted`);
      if (!noted.length) continue;
      all.check(J(c.readMistakes(JSON.parse(J(noted)))) === J(noted), () => `${l.id} ${qn.kind}: saved ${J(noted)}, read ${J(c.readMistakes(JSON.parse(J(noted))))}`);
      all.check(c.noteMistake(noted, qn, yours).length === 1 && c.noteMistake(noted, qn, qn.answer) === noted, () => `${l.id} ${qn.kind}: noted twice, or a right one noted`);
      (noted1[qn.kind] ||= []).push(noted[0]);
      // A review of only this one: asked again until it has been right twice.
      const run = c.createRun(c.reviewPools([noted[0], noted[0], noted[0]]), { random });
      let left = noted, prev = null, right = 0;
      for (let x = run.next(); x && left.length; x = run.next(prev)) {
        all.check(x.choices.length >= 2 && (x.kind === 'melody' ? x.answer.every((d) => x.choices.includes(d)) : x.choices.includes(x.answer)) && x.events.length > 0, () => `${l.id}: ${J(x.answer)} of ${J(x.choices)}`);
        if (x.kind === 'prog') all.check(x.pattern[x.pattern.length - 1] === x.answer && x.choices.includes(qn.answer), () => `${l.id}: ${J(x.pattern)}`);
        run.answer(x, true); left = c.noteReviewRight(left, x); right++; prev = x;
      }
      all.check(!left.length && right === 2, () => `${l.id} ${qn.kind}: still there after ${right} right`);
    }
  }));
  all.check(J(Object.keys(noted1).sort()) === J(['hl', 'keymode', 'melody', 'pick', 'prog', 'sd', 'step', 'which']), () => `kinds: ${Object.keys(noted1)}`);
  // Nobody can win a review by always giving the same answer.
  ['hl', 'sd', 'step', 'keymode', 'prog'].forEach((kind) => {
    let same = 0, n = 0;
    for (let k = 0; k < 40; k++) {
      const m = noted1[kind][k % noted1[kind].length], run = c.createRun(c.reviewPools([m, m, m]), { random }), said = {};
      for (let x = run.next(), a = 0; x && a < 8; a++) { said[x.answer] = (said[x.answer] || 0) + 1; run.answer(x, true); x = run.next(x); }
      n++; if (Math.max(...Object.values(said)) >= 7) same++;
    }
    all.check(!same, () => `${kind}: one answer right 7 times of 8 in ${same} of ${n}`);
  });
  const old = [{ ex: 'intervals', a: 5, b: 7, play: 'up', range: null, mode: null, ok: 1 }, { ex: 'constructor', a: 1, b: 2 }, { kind: 'melody', a: [1, 9], answers: [1, 2] }, { kind: 'hl', gapLo: 0, gapHi: 99 }, { kind: 'x' }, null, 3, { kind: 'keymode', ok: 7 }];
  all.check(J(c.readMistakes(old)) === J([old[0], { kind: 'keymode', ok: 0 }]), () => `saved before, or damaged: ${J(c.readMistakes(old))}`);
  all.check(J(c.readMistakes('x')) === '[]' && J(c.readMistakes(undefined)) === '[]', () => 'nothing saved');
  rows.push(all);

  return rows.map(({ check, ...r }) => r);
}
