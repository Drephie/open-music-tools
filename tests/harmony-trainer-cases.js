/* tests/harmony-trainer-cases.js: known-answer checks for the Harmony
 * Trainer's music (harmony-trainer/parts.js), course (course.js) and scoring
 * (score.js), with made-up singing whose pitch and timing are known, voice-like
 * tones through the pitch engine, and Listen back's memory (shared/pitch.js).
 *
 *   checkHarmony({ P, C, S, line, core, pitch, streak }) -> rows [{ section, checked, failed, stats, examples }]
 *     P = parts.js, C = course.js, S = score.js, line = shared/pitch-line.js,
 *     core = shared/pitch-worklet.js, pitch = shared/pitch.js, streak = shared/streak.js
 *     (without line and core, the end-to-end check is left out)
 *
 * Used by tests/harmony-trainer.html and tests/tools/run-harmony-trainer-test.js.
 */
import { TEST_SIGNALS } from './pitch-cases.js';

const { tone, noise, concat, mix } = TEST_SIGNALS;
const fmt = (x, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : String(x));
const mod = (n, m) => ((n % m) + m) % m;

// A repeatable random number list (for the questions).
function seeded(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export function checkHarmony({ P, C, S, line = null, core = null, pitch = null, streak = null }) {
  const rows = [];
  const row = (section) => { const r = { section, checked: 0, failed: 0, stats: '', examples: [] }; rows.push(r); return r; };
  const fail = (r, msg) => { r.failed++; if (r.examples.length < 8) r.examples.push(msg); };
  const check = (r, ok, msg) => { r.checked++; if (!ok) fail(r, msg); };

  // Every exercise in the course: each unit's, and the varied ones of the mix lessons and checkpoints.
  const specs = new Map();
  C.LESSONS.forEach((l, i) => { for (const e of C.lessonPlan(i).exercises) specs.set(JSON.stringify(e.spec), { spec: e.spec, where: l.id }); });

  // 1. The rules hold in every key and voice type.
  {
    const r = row('Every exercise in every key and voice type: your part is a chord note on every strong beat, stays in the key and within Do2..La6, and everything played fits the graph');
    let exercises = 0, built = 0, keysAll = 0;
    for (const { spec, where } of specs.values()) {
      exercises++;
      const keys = new Set();
      for (const voice of P.VOICE_ORDER) {
        const range = P.shiftRange(spec, voice);
        check(r, range.min <= range.max && range.max - range.min >= 6, `${where} ${voice}: shifts ${range.min}..${range.max}`);
        for (let k = range.min; k <= range.max; k++) {
          const e = P.buildExercise(spec, { voice, shift: k });
          built++;
          keys.add(e.key);
          const label = `${where} ${voice} shift ${k} (key ${e.key})`;
          for (const n of e.part) {
            check(r, P.inKey(n.midi, e.key, e.mode) && n.midi === P.pitchOf(n.s, e.transpose, e.mode), `${label}: part note ${n.midi} at beat ${n.b0} not in the key`);
            check(r, n.midi >= P.LOWEST && n.midi <= P.HIGHEST, `${label}: part note ${n.midi} outside Do2..La6`);
            for (const b of P.strongBeatsOf(n)) {
              const c = P.chordAt(e.chords, b);
              check(r, P.isChordStep(n.s, c.deg), `${label}: part ${n.midi} on strong beat ${b} is not a note of ${c.roman}`);
            }
          }
          for (const n of [...e.melody, ...e.others.flat()]) {
            check(r, P.inKey(n.midi, e.key, e.mode), `${label}: played note ${n.midi} not in the key`);
            check(r, n.midi >= P.VIEW_LOW && n.midi <= P.VIEW_HIGH, `${label}: played note ${n.midi} off the graph`);
          }
          for (const c of e.chords) check(r, c.notes.length === 3 && c.bass < c.notes[0] && c.notes.every((m) => P.inKey(m, e.key, e.mode)), `${label}: chord ${c.roman} notes ${c.notes} bass ${c.bass}`);
          // Never in unison with the melody on a strong beat, unless unison is the rule.
          if (spec.rule.kind !== 'interval' || mod(spec.rule.by, 7) !== 0) {
            for (const n of e.part) for (const b of P.strongBeatsOf(n)) {
              const m = e.melody.find((x) => x.b0 <= b && x.b1 > b);
              if (m) check(r, mod(m.midi - n.midi, 12) !== 0, `${label}: part on the melody's own note at beat ${b}`);
            }
          }
        }
      }
      if (keys.size === 12) keysAll++;
      else check(r, false, `${where}: only ${keys.size} keys reachable`);
    }
    r.stats = `${exercises} exercises, ${built} built (6 voice types × every − / + shift); ${keysAll} of them reach all 12 keys`;
  }

  // 2. The rules by hand, in Do major.
  {
    const r = row('The rules by hand (Do major): a 3rd above, moved to the chord\'s nearest note on strong beats (the scale in thirds), a 3rd below, a 6th below, the 5th and the 4th, holding a chord note, three voices, echoes');
    const steps = (spec) => P.buildSteps(spec);
    const names = ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'];
    const nm = (list) => list.map((n) => names[mod(n.s, 7)] + (n.s < 0 ? '-' : n.s >= 7 ? "'" : '')).join(' ');
    const want = (spec, mel, part, what) => {
      const s = steps(spec);
      check(r, nm(s.melody) === mel, `${what}: melody ${nm(s.melody)}, expected ${mel}`);
      check(r, nm(s.part) === part, `${what}: part ${nm(s.part)}, expected ${part}`);
    };
    const ex = (prog, pat, rule, more = {}) => ({ prog, melody: { pat, ...more }, rule, bpm: 80 });
    want(ex(null, 'scaleUp', { kind: 'interval', by: 2 }), 'Do Re Mi Fa Sol Fa Mi Re Do', 'Mi Fa Sol La Do\' La Sol Fa Mi', 'the scale in thirds (Sol + a 3rd = Si would clash with Do Mi Sol: Do)');
    want(ex('I-IV-V-I', 'hold', { kind: 'interval', by: 2 }, { on: 'root' }), 'Do Fa Sol Do', 'Mi La Si Mi', 'held roots, a 3rd above');
    want(ex('I-IV-V-I', 'hold', { kind: 'interval', by: -2 }, { on: 'third' }), 'Mi La Si Mi', 'Do Fa Sol Do', 'held 3rds, a 3rd below');
    want(ex('I-IV-V-I', 'hold', { kind: 'interval', by: 2, oct: -1 }, { on: 'root' }), 'Do Fa Sol Do', 'Mi- La- Si- Mi-', 'a 6th below');
    want(ex('I-IV-V-I', 'hold', { kind: 'interval', by: 4 }, { on: 'root' }), 'Do Fa Sol Do', 'Sol Do\' Re\' Sol', 'the 5th above roots');
    want(ex('I-IV-V-I', 'hold', { kind: 'interval', by: 3 }, { on: 'fifth' }), 'Sol Do Re Sol', 'Do\' Fa Sol Do\'', 'the 4th above 5ths');
    want(ex('I-IV-V-I', 'steps', { kind: 'interval', by: 2 }, { end: true }), 'Mi Fa Sol Fa Fa Sol La Sol Sol La Si La Mi', 'Sol La Do\' La La Si Do\' Si Si Do\' Re\' Do\' Sol', 'steps in thirds (on I the 3rd above Sol would be Si: Do)');
    want(ex('I-IV-V-I', 'hold', { kind: 'alt', by: [2, 4] }, { on: 'root' }), 'Do Fa Sol Do', 'Mi Do\' Si Sol', 'a 3rd, then a 5th when the chord changes');
    want(ex('I-IV-V-I', 'neighbor', { kind: 'hold', dir: 1 }, { on: 'near' }), 'Mi Fa Mi Re Do Re Do Si- Si- Do Si- La- Do Re Do Si-', 'Sol Fa Sol Sol', 'one chord note held above the moving melody');
    const v = steps(ex('I-IV-V-I', 'voices', { kind: 'voice', part: 0 }));
    check(r, nm(v.part) === 'Do Do Re Mi' && nm(v.others[0]) === 'Mi Fa Sol Sol' && nm(v.others[1]) === 'Sol La Si Do\'', `three voices, bottom: ${nm(v.part)} | ${nm(v.others[0])} | ${nm(v.others[1])}`);
    const echo = steps(ex('I-I-IV-IV', 'echo', { kind: 'echo' }));
    check(r, echo.part.every((n) => Math.floor(n.b0 / 4) % 2 === 1), `echo: your part only in the gaps: ${echo.part.map((n) => n.b0)}`);
    check(r, nm(echo.part.slice(0, 3)) === 'Do Mi Do', `echo: Mi Sol Mi back a 3rd below is Do Mi Do: ${nm(echo.part.slice(0, 3))}`);
  }

  // 3. Voice types.
  {
    const r = row('Voice types: your part\'s middle sits on the voice\'s middle (Soprano Sol4, Mezzo Mi4, Alto Re4, Tenor Sol3, Baritone Mi3, Bass Do3) within a half step; − / + moves everything by half steps; the melody goes where the harmony puts it');
    const mids = { soprano: 67, mezzo: 64, alto: 62, tenor: 55, baritone: 52, bass: 48 };
    for (const [v, m] of Object.entries(mids)) check(r, P.VOICES[v] === m, `${v}: ${P.VOICES[v]}, expected ${m}`);
    let moved = 0;
    for (const { spec, where } of specs.values()) {
      for (const voice of P.VOICE_ORDER) {
        const e = P.buildExercise(spec, { voice });
        const ms = e.part.map((n) => n.midi), mid = (Math.min(...ms) + Math.max(...ms)) / 2;
        // Where the voice's place doesn't fit everything (a bass under a wide part), the nearest place that does.
        if (e.shift === 0) check(r, Math.abs(mid - P.VOICES[voice]) <= 0.5, `${where} ${voice}: part middle ${mid}`);
        else { moved++; check(r, P.shiftRange(spec, voice).min === e.shift && e.shift > 0, `${where} ${voice}: moved by ${e.shift}`); }
        const up = P.buildExercise(spec, { voice, shift: e.shift + 1 });
        if (P.shiftRange(spec, voice).max >= e.shift + 1) check(r, up.part.every((n, i) => n.midi === e.part[i].midi + 1) && up.melody.every((n, i) => n.midi === e.melody[i].midi + 1), `${where} ${voice}: + doesn't move everything a half step`);
      }
    }
    const e = P.buildExercise({ prog: 'I-IV-V-I', melody: { pat: 'hold', on: 'root' }, rule: { kind: 'interval', by: 2 }, bpm: 60 }, { voice: 'tenor', shift: 99 });
    check(r, e.shift === P.shiftRange(e.spec, 'tenor').max, `a shift beyond the range is held at its end: ${e.shift}`);
    r.stats = `${moved} exercise × voice pairs moved up to fit (all for the lowest voices)`;
  }

  // 4. A round's timeline.
  {
    const r = row('A round: sing along (a count-in of four with your first note, then the melody and chords while you sing; round 1 your part softly too) and take turns (the melody and chords first, in round 1 your part alone after them, then the count-in, then nothing beneath you)');
    const e = P.buildExercise(C.SECTIONS[2].units[0].meet, { voice: 'alto' });
    const beat = 60 / e.bpm, D = e.beats * beat;
    const kinds = (plan, t0, t1) => new Set(plan.sounds.filter((s) => s.time >= t0 - 1e-9 && s.time < t1 - 1e-9).map((s) => s.kind));
    let p = P.roundPlan(e, { help: 'with', hearing: 'along' });
    check(r, p.countIn === 0 && Math.abs(p.sing - 4 * beat) < 1e-9 && Math.abs(p.result - p.sing - D) < 1e-9, `along: count-in ${p.countIn}, sing ${p.sing}, result ${p.result}`);
    check(r, p.sounds.filter((s) => s.kind === 'click').length === 4 && p.sounds.find((s) => s.kind === 'cue').midi === e.part[0].midi, 'along: four clicks and your first note');
    const k = kinds(p, p.sing, p.result);
    check(r, k.has('melody') && k.has('chord') && k.has('bass') && k.has('part'), `along, round 1: ${[...k]}`);
    p = P.roundPlan(e, { help: 'ear', hearing: 'along' });
    check(r, !kinds(p, p.sing, p.result).has('part'), 'along, by ear: your part does not play');
    p = P.roundPlan(e, { help: 'with', hearing: 'turns' });
    check(r, p.demo === 0 && p.partDemo > D - 1e-9 && p.countIn > p.partDemo + D - 1e-9, `turns, round 1: demo ${p.demo}, your part ${p.partDemo}, count-in ${p.countIn}`);
    check(r, [...kinds(p, p.partDemo, p.partDemo + D)].join() === 'part', `turns: your part alone: ${[...kinds(p, p.partDemo, p.partDemo + D)]}`);
    const under = kinds(p, p.sing, p.result + 1);
    check(r, under.size === 0, `turns: nothing beneath you while you sing: ${[...under]}`);
    p = P.roundPlan(e, { help: 'shown', hearing: 'turns' });
    check(r, p.partDemo === null && kinds(p, 0, D).has('melody'), 'turns, round 2: the melody and chords, no part alone');
    check(r, p.parts.every((q, i) => Math.abs(q.t0 - e.part[i].b0 * beat) < 1e-9), 'parts carry seconds from the first note sung');
    const bp = P.backingPlan(e);
    check(r, bp[0].time === 0 && bp.some((s) => s.kind === 'melody') && !bp.some((s) => s.kind === 'part' || s.kind === 'click'), 'Listen back plays the melody and chords from 0, without your part or clicks');
  }

  // 5. The course.
  {
    const r = row('The course: 9 sections, 31 units, 93 lessons and 9 checkpoints (section I: minor, its first unit questions only); meet (Learn card, 2 questions, one exercise sung with, shown, by ear), practise (1 question, two exercises shown then by ear, faster), mix (three by ear), checkpoint; speeds 60 to 100');
    const units = C.SECTIONS.reduce((n, s) => n + s.units.length, 0);
    check(r, C.SECTIONS.length === 9 && units === 31, `${C.SECTIONS.length} sections, ${units} units`);
    check(r, C.LESSONS.filter((l) => l.type !== 'check').length === 93 && C.LESSONS.filter((l) => l.type === 'check').length === 9, `${C.LESSONS.length} lessons`);
    check(r, C.SECTIONS.map((s) => s.id).join() === 'hear,hold,above,below,open,chords,three,backing,minor', C.SECTIONS.map((s) => s.id).join());
    let bpmMin = Infinity, bpmMax = 0;
    C.LESSONS.forEach((l, i) => {
      const plan = C.lessonPlan(i), sec = C.SECTIONS[l.section];
      if (sec.ear || (l.unit !== null && sec.units[l.unit].earOnly)) {
        check(r, plan.ear && plan.exercises.length === 0 && plan.questions.length === (l.type === 'check' ? 8 : 6), `${l.id}: ${plan.questions.length} questions`);
        check(r, (l.type === 'meet') === !!plan.learn, `${l.id}: Learn card ${!!plan.learn}`);
        return;
      }
      const rounds = plan.exercises.map((e) => e.rounds.join('/')).join(' ');
      const wantRounds = { meet: 'with/shown/ear', practise: 'shown/ear shown/ear', mix: 'ear ear ear', check: sec.units.filter((u) => !u.earOnly).map(() => 'ear').join(' ') }[l.type];
      check(r, rounds === wantRounds, `${l.id}: rounds ${rounds}`);
      check(r, plan.questions.length === { meet: 2, practise: 1, mix: 0, check: 2 * sec.units.filter((u) => u.earOnly).length }[l.type], `${l.id}: ${plan.questions.length} questions`);
      check(r, (l.type === 'meet') === !!plan.learn, `${l.id}: Learn card ${!!plan.learn}`);
      for (const e of plan.exercises) { bpmMin = Math.min(bpmMin, e.spec.bpm); bpmMax = Math.max(bpmMax, e.spec.bpm); }
      if (l.type === 'practise') { const u = sec.units[l.unit]; check(r, u.practise.every((s) => s.bpm > u.meet.bpm), `${l.id}: practise not faster than meet`); }
    });
    check(r, bpmMin === 60 && bpmMax === 100, `speeds ${bpmMin}..${bpmMax}`);
    // Within each section the speed grows unit by unit.
    for (const s of C.SECTIONS.filter((x) => !x.ear)) {
      const meets = s.units.filter((u) => !u.earOnly).map((u) => u.meet.bpm);
      check(r, meets.every((b, i) => i === 0 || b >= meets[i - 1]), `${s.id}: meet speeds ${meets}`);
    }
    for (const s of C.SECTIONS) for (const u of s.units) check(r, Array.isArray(u.learn) && u.learn.length >= 2, `${u.id}: Learn card buttons`);
    // What a question or a round says you sing is what the notes do (2026-12-26: a 6th below was called a 3rd below).
    const STEPS_OF = { w_same: 0, w_octup: 7, w_octdown: -7, w_3up: 2, w_3down: -2, w_4up: 3, w_5up: 4, w_6down: -5 };
    for (const l of C.LESSONS) {
      const plan = C.lessonPlan(l.index);
      for (const x of plan.exercises) check(r, /^w_[a-z0-9_]+$/.test(C.partName(x.spec) || ''), `${l.id}: part name ${C.partName(x.spec)}`);
      for (const x of [...plan.exercises.map((e) => ({ spec: e.spec, what: C.partName(e.spec) })), ...plan.questions.filter((q) => q.spec && q.what)]) {
        if (x.spec.rule.kind === 'interval') check(r, STEPS_OF[x.what] === x.spec.rule.by + 7 * (x.spec.rule.oct || 0), `${l.id}: called ${x.what}, by ${x.spec.rule.by} ${x.spec.rule.oct || ''}`);
      }
    }
    // Every interval asked in the unit is on its Learn card (2026-12-26: the 3rd and the 6th were not).
    const ivUnit = C.SECTIONS[0].units.find((u) => u.id === 'interval');
    for (const l of C.LESSONS.filter((x) => x.id.startsWith('hear.interval.'))) for (const q of C.lessonPlan(l.index).questions) if (q.ivs) check(r, q.ivs.every((iv) => ivUnit.learn.includes(iv)), `${l.id}: ${q.ivs} not all on the card`);
    // Singing "a 5th above" or "a 4th above" never means a tritone.
    for (const l of C.LESSONS) for (const x of C.lessonPlan(l.index).exercises) {
      if (x.spec.rule.kind !== 'interval' || ![3, 4].includes(x.spec.rule.by)) continue;
      const e = P.buildExercise(x.spec, { voice: 'alto' });
      for (const n of e.part) { const m = e.melody.find((y) => Math.abs(y.b0 - n.b0) < 1e-9); check(r, !m || mod(n.midi - m.midi, 12) !== 6, `${l.id}: a tritone at beat ${n.b0}`); }
    }
    // No answer so often that it can be guessed; "Major or minor?" tunes in more than one key.
    const rnd = seeded(41), keys = new Set();
    for (const l of C.LESSONS) {
      const plan = C.lessonPlan(l.index);
      if (!plan.ear) continue;
      for (let k = 0; k < 40; k++) {
        const got = {};
        for (const qs of plan.questions) {
          const q = C.fairQuestion(qs, got[qs.kind] || [], { random: rnd, voice: 'alto' });
          (got[qs.kind] ||= []).push(q.answer);
          if (qs.what === 'tune') keys.add(q.events.find((x) => x.kind === 'chord').notes[0]);
        }
        for (const [kind, a] of Object.entries(got)) check(r, !a.some((x) => a.filter((y) => y === x).length > 4) && !a.some((x, i) => i >= 3 && a.slice(i - 3, i).every((y) => y === x)), `${l.id} ${kind}: ${a}`);
      }
    }
    check(r, keys.size >= 8, `Major or minor tunes start on ${keys.size} notes`);
  }

  // 6. Questions.
  {
    const r = row('Hear before you sing: every lesson\'s questions in every voice type, 20 times each: the answer is one of the choices and fits the notes (above or below, the one with the note off the chord, a half step from it, the interval\'s size, the other version a step of the scale off)');
    let made = 0;
    const rand = seeded(7);
    C.LESSONS.forEach((l, i) => {
      for (const qs of C.lessonPlan(i).questions) {
        for (const voice of P.VOICE_ORDER) for (let k = 0; k < (qs.kind === 'pick' ? 3 : 20) ; k++) {
          const q = C.makeQuestion(qs, { random: rand, voice });
          // Tapping an answer afterwards plays that interval on the same low note; the right one is the question itself.
          if (q.kind === 'interval') for (const iv of q.choices) {
            const mine = C.intervalAs(q, iv), lo = mine[0].midi, sizes = { uni: [0], oct: [12], '5th': [7], '3rd': [3, 4], '6th': [8, 9] }[iv], hi = mine.find((e) => e.kind === 'part').midi;
            check(r, lo === q.events[0].midi && sizes.includes(hi - lo) && mine.every((e) => e.midi === (e.kind === 'part' ? hi : lo)) && (iv !== q.answer || JSON.stringify(mine) === JSON.stringify(q.events)), `${iv} tapped after ${q.answer}`);
          }
          made++;
          check(r, q.choices.includes(q.answer), `${l.id} ${q.kind}: answer ${q.answer} not in ${q.choices}`);
          const ev = (kind, opt) => q.events.filter((e) => e.kind === kind && (opt === undefined || e.opt === opt));
          if (q.kind === 'majmin') {
            const chord = ev('chord').find((x) => x.notes.length === 4);
            if (qs.what !== 'tune') {
              const [, r0, third, fifth] = chord.notes;
              check(r, third - r0 === (q.answer === 'minor' ? 3 : 4) && fifth - r0 === 7 && q.noKey, `${l.id} majmin: ${chord.notes} -> ${q.answer}`);
            } else {
              // The first chord is a minor triad for 'minor', a major one for 'major' (any inversion).
              const first = ev('chord')[0].notes, pcs = first.map((m) => ((m % 12) + 12) % 12);
              const triad = (third) => pcs.some((x) => pcs.includes((x + third) % 12) && pcs.includes((x + 7) % 12));
              check(r, ev('melody').length >= 8 && triad(q.answer === 'minor' ? 3 : 4) && !triad(q.answer === 'minor' ? 4 : 3), `${l.id} majmin tune: first chord ${first} -> ${q.answer}`);
            }
          } else if (q.kind === 'updown') {
            if (q.mode && q.mode !== 'major') check(r, ev('melody').concat(ev('part')).every((x) => P.inKey(x.midi, ((q.key % 12) + 12) % 12, q.mode)), `${l.id} updown in ${q.mode}: out of the key`);
            const both = ev('part')[0], mel = ev('melody').find((e) => e.at === both.at);
            check(r, (both.midi > mel.midi) === (q.answer === 'above') && both.midi !== mel.midi, `${l.id} updown: ${mel.midi} / ${both.midi} -> ${q.answer}`);
          } else if (q.kind === 'clash') {
            for (const opt of [1, 2]) {
              const pc = (m) => ((m % 12) + 12) % 12;
              // Off: your note isn't in the chord beneath it, but a half step from one of its notes (it rubs).
              const off = ev('part', opt).filter((p) => { const ch = ev('chord', opt).find((x) => x.at === p.at).notes.map(pc); const m = ev('melody', opt).find((x) => x.at === p.at); check(r, ch.includes(pc(m.midi)), `${l.id} clash: the melody's note is in its chord`); if (ch.includes(pc(p.midi))) return false; check(r, ch.some((c) => [1, 11].includes(pc(p.midi - c))), `${l.id} clash: the off note ${p.midi} is a half step from the chord`); return true; });
              check(r, off.length === (opt === q.answer ? 1 : 0), `${l.id} clash: option ${opt} has ${off.length} notes off (answer ${q.answer})`);
            }
          } else if (q.kind === 'interval') {
            const [lo, hi] = [ev('melody')[0].midi, ev('part')[0].midi];
            const size = hi - lo, want = { uni: [0], oct: [12], '5th': [7], '3rd': [3, 4], '6th': [8, 9] }[q.answer];
            check(r, want.includes(size), `${l.id} interval ${q.answer}: ${size} half steps`);
          } else if (q.kind === 'pick') {
            const a = ev('part', q.answer), b = ev('part', 3 - q.answer);
            check(r, a.length && a.length === b.length && a.every((x, j) => x.midi !== b[j].midi && Math.abs(x.midi - b[j].midi) <= (q.mode === 'harmonic' ? 3 : 2)), `${l.id} pick: right ${a.map((x) => x.midi)} other ${b.map((x) => x.midi)}`);
            check(r, ev('chord', 1).length > 0 && (ev('melody', 1).length > 0 || ev('other', 1).length > 0), `${l.id} pick: no backing`);
          }
          check(r, q.events.every((e) => (e.notes || [e.midi]).every((m) => m >= 28 && m <= 96)), `${l.id} ${q.kind}: a note out of range`);
        }
      }
    });
    for (const s of C.SECTIONS) for (const u of s.units) for (const voice of ['bass', 'soprano']) {
      const demos = C.learnDemos(u, voice);
      check(r, demos.length === u.learn.length && demos.every((d, i) => d.label === u.learn[i] && d.events.length > 0), `${u.id}: Learn card demos ${demos.map((d) => d.label)}`);
    }
    r.stats = `${made} questions made`;
  }

  // 7. Stars, the path, the streak.
  {
    const r = row('Stars from the by-ear rounds (3 at 90%, 2 at 70%, 1 below; no fail), lessons open one by one, checkpoints any time, 85% at a checkpoint fills its section; the streak and goal are shared/streak.js');
    check(r, C.starsFor(1) === 3 && C.starsFor(0.9) === 3 && C.starsFor(0.89) === 2 && C.starsFor(0.7) === 2 && C.starsFor(0.69) === 1 && C.starsFor(0) === 1, 'star thresholds');
    const none = C.LESSONS.map(() => 0);
    check(r, C.nextLesson(none) === 0 && C.lessonOpen(none, 0) && !C.lessonOpen(none, 1), 'first lesson open, the second locked');
    const ck = C.LESSONS.findIndex((l) => l.type === 'check' && l.section === 2);
    check(r, C.lessonOpen(none, ck), 'a checkpoint can always be tried');
    const after = C.checkpointSkip(none, ck, 2);
    check(r, C.LESSONS.every((l, j) => (l.section === 2 ? after[j] === 2 : after[j] === 0)), 'a passed checkpoint gives its stars to its section');
    check(r, C.CHECK_PASS === 0.85 && C.STAR_3 === 0.9 && C.STAR_2 === 0.7, 'thresholds 85%, 90%, 70%');
    check(r, C.FEEDBACK_LATE('meet', 'ear') && !C.FEEDBACK_LATE('meet', 'with') && !C.FEEDBACK_LATE('practise', 'shown') && C.FEEDBACK_LATE('mix', 'ear'), 'the bars fill as you sing in rounds 1 and 2, after the round by ear and in mix lessons');
    if (streak) {
      let s = streak.recordDay(null, '2026-11-20');
      s = streak.recordDay(s, '2026-11-21');
      check(r, streak.streakNow(s, '2026-11-22') === 2 && streak.streakNow(s, '2026-11-23') === 2 && streak.streakNow(s, '2026-11-24') === 0, 'a day in a row, one rest day forgiven');
      const d = streak.readDays({ streak: { last: 'bad', count: -1 }, goalSize: 4 });
      check(r, d.streak.last === null && d.streak.count === 0 && d.goalSize === 2, `saved days checked: ${JSON.stringify(d)}`);
    }
  }

  // 8. Scoring made-up singing.
  {
    const r = row('Scoring made-up singing: in tune (with scoops and vibrato), 30 cents low, 15 cents off (normal and precise), late by 0.4 s, slid to the melody, an octave lower, a step too far, a step too close, one note left out, silence');
    const e = P.buildExercise(C.SECTIONS[2].units[0].meet, { voice: 'tenor' });   // moving together in steps, a 3rd above
    const plan = P.roundPlan(e, { help: 'ear' });
    const parts = plan.parts;
    const sing = ({ lag = 0.05, off = () => 0, pitch = null, vib = 0, scoop = true, gap = () => false } = {}) => {
      const pts = [];
      const end = parts[parts.length - 1].t1 + 0.6;
      for (let t = -0.4; t <= end; t += 0.02) {
        const u = t - lag;
        const p = parts.find((q) => u >= q.t0 && u < q.t1 - 0.04);
        if (!p || gap(p.i)) { pts.push([t, NaN]); continue; }
        let m = pitch ? pitch(p) : p.midi;
        m += off(p.i) / 100;
        if (scoop && u - p.t0 < 0.08) m -= 0.5 * (1 - (u - p.t0) / 0.08);
        if (vib) m += (vib / 100) * Math.sin(2 * Math.PI * 5.5 * t);
        pts.push([t, m]);
      }
      return S.judgeRound(parts, pts, { tol: S.TOLERANCE.normal, key: e.key });
    };
    const states = (res) => res.results.map((x) => x.state[0]).join('');
    const n = parts.length;
    let res = sing({ vib: 40 });
    check(r, res.good === n && res.tip.kind === 'all', `in tune, scoops, vibrato ±40: ${states(res)} ${res.tip.kind}`);
    res = sing({ off: () => -30 });
    check(r, res.good === 0 && res.tip.kind === 'most' && res.tip.dir === 'low' && !res.tip.far, `30 cents low: ${states(res)} ${JSON.stringify(res.tip)}`);
    res = sing({ off: () => -65 });
    check(r, res.good === 0 && res.tip.kind === 'most' && res.tip.dir === 'low' && res.tip.far, `65 cents low: ${states(res)} ${JSON.stringify(res.tip)}`);
    res = sing({ off: (i) => (i < 2 ? -30 : 0) });
    check(r, res.good === n - 2 && (n < 4 || (res.tip.kind === 'few' && res.tip.parts.join() === '0,1')), `two notes 30 cents low: ${states(res)} ${JSON.stringify(res.tip)}`);
    res = sing({ off: () => 15 });
    check(r, res.good === n, `15 cents high counts within 25: ${states(res)}`);
    res = S.judgeRound(parts, [], { tol: S.TOLERANCE.precise, key: e.key });
    check(r, res.tip.kind === 'nothing', 'nothing sung (precise)');
    {
      const pts = [];
      for (let t = 0; t < parts[n - 1].t1; t += 0.02) { const p = parts.find((q) => t >= q.t0 && t < q.t1); pts.push([t, p ? p.midi + 0.15 : NaN]); }
      check(r, S.judgeRound(parts, pts, { tol: S.TOLERANCE.precise, key: e.key }).good === 0 && S.judgeRound(parts, pts, { tol: S.TOLERANCE.normal, key: e.key }).good === n, '15 cents off: in tune at 25, not at 10 (precise)');
    }
    res = sing({ lag: 0.4 });
    check(r, res.good === n, `late by 0.4 s still counts: ${states(res)}`);
    // Slid to the melody on the third note: its own note was Sol over Mi.
    const slide = parts.findIndex((p) => p.melMain !== null && p.melMain !== p.midi && p.i === 2);
    res = sing({ pitch: (p) => (p.i === slide ? p.melMain : p.midi) });
    check(r, res.tip.kind === 'slid' && res.tip.part === slide && res.good === n - 1, `slid to the melody on note ${slide + 1}: ${states(res)} ${JSON.stringify(res.tip)}`);
    res = sing({ pitch: (p) => p.midi - 12 });
    check(r, res.good === 0 && res.tip.kind === 'octave' && res.tip.dir === 'lower', `an octave lower: ${states(res)} ${JSON.stringify(res.tip)}`);
    // A step of the scale too far (a 4th above the melody instead of a 3rd) and too close (a 2nd).
    const stepAway = (p, d) => P.midiOf(P.stepOf(p.midi, e.key) + d, e.key);
    const target = parts.findIndex((p) => P.stepOf(p.midi, e.key) - P.stepOf(p.melMain, e.key) === 2);
    res = sing({ pitch: (p) => (p.i === target ? stepAway(p, 1) : p.midi) });
    check(r, res.tip.kind === 'far' && res.tip.part === target && res.tip.by === 4 && res.tip.want === 3, `a step too far on note ${target + 1}: ${JSON.stringify(res.tip)}`);
    res = sing({ pitch: (p) => (p.i === target ? stepAway(p, -1) : p.midi) });
    check(r, res.tip.kind === 'close' && res.tip.by === 2 && res.tip.want === 3, `a step too close: ${JSON.stringify(res.tip)}`);
    res = sing({ gap: (i) => i === 4 });
    check(r, res.tip.kind === 'quiet' && res.results[4].state === 'none' && res.good === n - 1, `one note left out: ${states(res)} ${res.tip.kind}`);
    res = sing({ off: (i) => (i === 1 ? -35 : 0) });
    check(r, res.tip.kind === 'one' && res.tip.part === 1 && res.tip.dir === 'low' && Math.abs(res.results[1].cents + 35) < 3, `one note 35 cents low: ${JSON.stringify(res.tip)} ${fmt(res.results[1].cents, 1)}`);
    // Fill as sung: a note sung in tune fills its whole bar.
    const sm = S.smooth([[0, NaN], [0.02, 60], [0.04, 61], [0.06, NaN], [0.08, 64]]);
    check(r, Number.isNaN(sm[0][1]) && sm[1][1] === 60.5 && sm[4][1] === 64, `smoothing stays within a stretch of singing: ${JSON.stringify(sm)}`);
    const fillPts = [];
    for (let t = 0; t < parts[0].t1; t += 0.02) fillPts.push([t, parts[0].midi]);
    const f = S.fillOf(parts[0], fillPts, 25);
    check(r, f.length === 1 && f[0][0] <= 0.02 && f[0][1] >= parts[0].t1 - 0.03, `fill: ${JSON.stringify(f)}`);
  }

  // 9. Through the pitch engine.
  if (line && core) {
    const r = row('Voice-like tones through the pitch engine and the voice\'s line into the score: a part a 3rd above sung in tune with vibrato and late, one note slid to the melody, an octave lower, in room noise');
    const sr = 48000, lead = 0.6;
    const toHz = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const e = P.buildExercise(C.SECTIONS[2].units[0].meet, { voice: 'alto' });
    const parts = P.roundPlan(e, { help: 'ear' }).parts;
    const run = ({ lag = 0.08, pitch = (p) => p.midi, vib = 0, room = false } = {}) => {
      const end = parts[parts.length - 1].t1;
      const freq = (u) => { const p = parts.find((q) => u >= q.t0 && u < q.t1) || parts[parts.length - 1]; return toHz(pitch(p)); };
      let voice = tone(sr, end + 0.3, { freq, shape: 'voice', rmsDb: -24, vibratoCents: vib, seed: 4 });
      if (room) voice = mix(voice, noise(sr, end + 0.3, -50, 3));
      const signal = concat(new Float32Array(Math.round(sr * (lead + lag))), voice, new Float32Array(sr / 2));
      const tr = line.createTrace();
      let win = 0;
      const stream = core.createPitchStream({ sampleRate: sr, minFreq: 50, maxFreq: 2000, onFrame: (f) => tr.push(f.time - win / 2, f.freq ? 69 + 12 * Math.log2(f.freq / 440) : NaN) });
      win = stream.windowSeconds;
      for (let i = 0; i < signal.length; i += 128) stream.push(signal.subarray(i, i + 128));
      tr.push(signal.length / sr + 1, NaN); tr.push(signal.length / sr + 1.02, NaN);
      const pts = [];
      tr.forEach(lead - 0.5, lead + end + 1, (t, m) => pts.push([t - lead, m]));
      return S.judgeRound(parts, pts, { tol: S.TOLERANCE.normal, key: e.key });
    };
    const states = (res) => res.results.map((x) => x.state[0]).join('');
    let res = run({ vib: 35, lag: 0.25 });
    check(r, res.good === parts.length, `in tune, vibrato ±35, 0.25 s late: ${states(res)}`);
    res = run({ pitch: (p) => (p.i === 2 ? p.melMain : p.midi) });
    check(r, res.tip.kind === 'slid' && res.tip.part === 2, `slid on the third note: ${states(res)} ${JSON.stringify(res.tip)}`);
    res = run({ pitch: (p) => p.midi - 12 });
    check(r, res.tip.kind === 'octave' && res.good === 0, `an octave lower: ${states(res)} ${JSON.stringify(res.tip)}`);
    res = run({ room: true });
    check(r, res.good === parts.length, `in room noise 26 dB under the voice: ${states(res)}`);
  }

  // 10. Listen back's memory.
  if (pitch) {
    const r = row('Listen back\'s memory (shared/pitch.js createSoundMemory): the latest seconds only, the sound between two times exactly, a new start after a gap, nothing after clear');
    const sr = 1000;
    const mem = pitch.createSoundMemory({ seconds: 2, sampleRate: sr });
    check(r, mem.recall(0, 1) === null, 'empty memory');
    const block = (from) => Float32Array.from({ length: 100 }, (_, i) => from + i);
    for (let k = 0; k < 30; k++) mem.push(block(k * 100), 10 + k * 0.1);   // 3 s of sound from t = 10, value = sample number
    const a = mem.recall(11.5, 12.0);
    check(r, a && a.samples.length === 500 && a.samples[0] === 1500 && a.samples[499] === 1999 && Math.abs(a.start - 11.5) < 1e-9, `11.5..12.0 s: ${a && [a.samples.length, a.samples[0], a.samples[a.samples.length - 1], a.start]}`);
    const b = mem.recall(10, 12);
    check(r, b && b.samples[0] === 1000 && Math.abs(b.start - 11) < 1e-9 && b.samples.length === 1000, `only the latest 2 s are kept: starts at ${b && b.start}`);
    mem.push(block(0), 20);
    const c = mem.recall(19, 21);
    check(r, c && c.samples.length === 100 && Math.abs(c.start - 20) < 1e-9, 'a gap starts afresh');
    mem.clear();
    check(r, mem.recall(0, 100) === null, 'cleared');
    check(r, pitch.KEEP_MAX === 60, 'at most 60 s');
  }

  {
    // Talking pitch -> voice type: everyday talking voices whose type is known
    // (MIDI of the talking pitch), and a higher voice never gets a lower type.
    const r = row('Voice type from talking (parts.js voiceFromSpeech): known talking pitches, always a voice type, higher talking never a lower type');
    const known = [[41, 'bass'], [45, 'baritone'], [48, 'tenor'], [55, 'alto'], [57, 'mezzo'], [60, 'soprano'], [30, 'bass'], [80, 'soprano']];
    for (const [m, want] of known) { const got = P.voiceFromSpeech(m); check(r, got === want, `talking at MIDI ${m}: ${got}, want ${want}`); }
    let last = -1;
    for (let m = 30; m <= 80; m += 0.25) {
      const v = P.voiceFromSpeech(m), k = P.VOICE_ORDER.indexOf(v);
      check(r, k >= 0 && k >= last, `talking at MIDI ${m}: ${v} after ${P.VOICE_ORDER[last]}`);
      last = k;
    }
  }
  {
    const r = row('Only the bars that went wrong (parts.js hardBars, onlyBars) and the speeds: every exercise, every pair of bars, the same notes at the same beats, slower');
    let offered = 0;
    C.LESSONS.forEach((l) => C.lessonPlan(l.index).exercises.forEach(({ spec }) => {
      const e = P.buildExercise(spec, { voice: 'tenor' }), bars = Math.floor(e.beats / 4), good = e.part.map(() => ({ state: 'in' }));
      check(r, P.hardBars(e, good) === null, `${l.id}: offered with nothing wrong`);
      Object.values(P.SPEEDS).forEach((x) => { const q = P.atSpeed(e, x); check(r, Math.abs(P.roundPlan(q).beat * x - P.roundPlan(e).beat) < 1e-9 && q.part === e.part, `${l.id}: speed ${x}`); });
      e.part.forEach((n, k) => {
        const res = good.map((g, i) => (i === k ? { state: 'low' } : g)), h = P.hardBars(e, res);
        if (bars < 4) { check(r, h === null, `${l.id}: ${bars} bars, offered`); return; }
        offered++;
        check(r, h && h.to - h.from === 2 && h.from >= 0 && h.to <= bars && n.b0 < h.to * 4 && n.b1 > h.from * 4, `${l.id}: note ${k} at ${n.b0}: ${JSON.stringify(h)}`);
      });
      for (let from = 0; bars >= 4 && from + 2 <= bars; from++) {
        const x = P.onlyBars(e, { from, to: from + 2 }), plan = P.roundPlan(x, { help: 'with' });
        check(r, x.beats === 8 && x.bpm < e.bpm && x.part.length > 0 && x.chords.length > 0, `${l.id} bars ${from}: ${x.part.length} notes`);
        [['part', e.part], ['melody', e.melody], ['chords', e.chords]].forEach(([key, all]) => x[key].forEach((n) => {
          const from0 = all.find((o) => o.midi === n.midi && JSON.stringify(o.notes) === JSON.stringify(n.notes) && o.b0 <= n.b0 + from * 4 && o.b1 >= n.b1 + from * 4);
          check(r, from0 && n.b0 >= 0 && n.b1 <= 8 && n.b1 > n.b0, `${l.id} bars ${from}, ${key}: ${n.midi ?? n.notes} at ${n.b0}`);
        }));
        const total = e.part.filter((n) => n.b0 >= from * 4 && n.b1 <= (from + 2) * 4).length;
        check(r, x.part.length >= total, `${l.id} bars ${from}: a whole note is missing`);
        check(r, plan.sounds.every((q) => q.time >= 0 && q.time < plan.result + 0.01) && plan.parts.every((q) => q.t1 <= plan.result - plan.sing + 1e-6), `${l.id} bars ${from}: the round's sounds`);
      }
    }));
    check(r, offered > 100, `only ${offered} tried`);
  }
  {
    // The key before the notes (parts.js keyIntro, roundPlan intro): the major
    // scale Do to Do then its chord, or the chord alone; the round moves later.
    const r = row('The key first (parts.js keyIntro, roundPlan intro): the major scale up then its chord, or the chord alone, in every key; the round moves later by its length');
    for (let T = -14; T <= 10; T++) {
      const a = P.keyIntro(T, { scale: true }), b = P.keyIntro(T, { scale: false });
      const sc = a.sounds.slice(0, 8).map((x) => x.notes[0]);
      check(r, a.sounds.length === 9 && sc.every((m, i) => m - sc[0] === [0, 2, 4, 5, 7, 9, 11, 12][i]) && ((sc[0] - 60 - T) % 12 + 12) % 12 === 0, `T ${T}: scale ${sc}`);
      const ch = a.sounds[8].notes;
      check(r, ch[0] === sc[0] - 12 && ch.slice(1).every((m, i) => m - sc[0] === [0, 4, 7][i]) && a.sounds[8].time > sc.length * 0.25, `T ${T}: chord ${ch}`);
      check(r, b.sounds.length === 1 && b.sounds[0].time === 0 && b.length < a.length, `T ${T}: chord alone`);
    }
    const ex = P.buildExercise(C.LESSONS.map((l, i) => C.lessonPlan(i)).find((p) => p.exercises.length).exercises[0].spec, { voice: 'alto' });
    for (const hearing of ['along', 'turns']) for (const intro of ['scale', 'chord']) {
      const a = P.roundPlan(ex, { help: 'with', hearing }), b = P.roundPlan(ex, { help: 'with', hearing, intro });
      const L = P.keyIntro(ex.transpose, { scale: intro === 'scale' }).length;
      check(r, Math.abs(b.sing - a.sing - L) < 1e-9 && Math.abs(b.result - a.result - L) < 1e-9 && Math.abs(b.countIn - a.countIn - L) < 1e-9 && b.intro === L, `${hearing} ${intro}: times moved by ${b.sing - a.sing}, want ${L}`);
      check(r, b.sounds.length === a.sounds.length + (intro === 'scale' ? 9 : 1) && b.sounds.filter((x) => x.kind !== 'key').every((x) => x.time >= L - 1e-9), `${hearing} ${intro}: sounds after the key`);
      check(r, JSON.stringify(a.parts) === JSON.stringify(b.parts), `${hearing} ${intro}: parts unchanged`);
    }
  }
  {
    // Minor keys (section I): the home note is La, the chords are named in minor,
    // harmonic minor raises Sol (and has no Sol), natural minor keeps Sol; the key
    // played first is the minor scale from La; every exercise ends on its home chord.
    const r = row('Minor keys (section I): home on La, chords named i iv v VI III VII (V in harmonic), harmonic minor has Sol♯ and never Sol, natural minor never Sol♯; the key first is the minor scale from La, then its chord');
    const sec = C.SECTIONS.find((x) => x.id === 'minor');
    const all = [];
    C.LESSONS.forEach((l, i) => { if (l.section === C.SECTIONS.indexOf(sec)) for (const e of C.lessonPlan(i).exercises) all.push([l.id, e.spec]); });
    check(r, all.length > 0 && all.every(([, sp]) => sp.mode === 'minor' || sp.mode === 'harmonic'), `section I: ${all.length} exercises, all minor`);
    check(r, all.some(([, sp]) => sp.mode === 'harmonic'), 'section I has harmonic minor');
    for (const [where, spec] of all) for (const voice of P.VOICE_ORDER) {
      const e = P.buildExercise(spec, { voice });
      const pcs = [...e.melody, ...e.part].map((n) => (((n.midi - e.key) % 12) + 12) % 12).concat(e.chords.flatMap((c) => c.notes.map((m) => (((m - e.key) % 12) + 12) % 12)));
      check(r, e.home === (e.key + 9) % 12, `${where} ${voice}: home ${e.home}, key ${e.key}`);
      check(r, e.chords[0].roman === 'i' && e.chords[0].deg === 5, `${where}: starts on ${e.chords[0].roman}`);
      if (e.mode === 'harmonic') check(r, pcs.includes(8) && !pcs.includes(7) && e.chords.some((c) => c.roman === 'V'), `${where} ${voice}: harmonic: Sol♯ ${pcs.includes(8)}, Sol ${pcs.includes(7)}`);
      else check(r, !pcs.includes(8) && e.chords.every((c) => ['i', 'iv', 'v', 'VI', 'III', 'VII'].includes(c.roman)), `${where} ${voice}: natural minor: ${e.chords.map((c) => c.roman)}`);
    }
    for (const mode of ['minor', 'harmonic']) for (let T = -12; T <= 0; T++) {
      const k = P.keyIntro(T, { scale: true, mode });
      const sc = k.sounds.slice(0, 8).map((x) => x.notes[0]);
      const want = mode === 'minor' ? [0, 2, 3, 5, 7, 8, 10, 12] : [0, 2, 3, 5, 7, 8, 11, 12];
      check(r, sc.every((m, i) => m - sc[0] === want[i]) && (((sc[0] - 60 - T) % 12) + 12) % 12 === 9, `${mode} T ${T}: scale ${sc}`);
      const ch = k.sounds[8].notes;
      check(r, ch[2] - ch[1] === 3 && ch[3] - ch[1] === 7 && ch[0] === ch[1] - 12, `${mode} T ${T}: chord ${ch}`);
    }
  }
  return rows;
}
