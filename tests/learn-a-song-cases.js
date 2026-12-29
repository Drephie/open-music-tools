/* tests/learn-a-song-cases.js: Learn a Song's rules against known answers.
 * Used by tests/learn-a-song.html and tests/tools/run-learn-a-song-test.js. */

const pc = (n) => ((n % 12) + 12) % 12;
const C = (root, type = 'maj', bass = null) => ({ root, type, bass });

export function checkShapes(shapes, chordTypes) {
  const rows = [];
  const section = (name, run) => {
    const row = { section: name, checked: 0, failed: 0, examples: [] };
    const ok = (good, text) => { row.checked++; if (!good) { row.failed++; if (row.examples.length < 8) row.examples.push(text); } };
    const same = (got, want, text) => ok(JSON.stringify(got) === JSON.stringify(want), `${text}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`);
    run(ok, same);
    rows.push(row);
  };
  const { planShapes, handNotes, simpleChord, fingersFor, noteName, chordKey, move, shapesOf, LOW, HIGH } = shapes;
  const all = []; // every chord, plain and with every bass note
  for (let root = 0; root < 12; root++) for (const t of chordTypes) for (let bass = -1; bass < 12; bass++) if (bass !== root) all.push(C(root, t.id, bass < 0 ? null : bass));
  const notesOf = (c) => new Set(chordTypes.find((t) => t.id === c.type).iv.map((i) => pc(c.root + i)));

  section('every chord fits the hands and the keys shown', (ok) => {
    for (const hands of ['both', 'right']) for (const c of all) {
      const [s] = planShapes([c], { hands }), text = `${chordKey(c)} ${hands}: ${s && s.right} + ${s && s.left}`;
      const r = s.right, want = notesOf(c), played = new Set([...r.map(pc), ...(s.left === null ? [] : [pc(s.left)])]);
      ok(r.length >= 3 && r.length <= 4 && r[r.length - 1] - r[0] < 12, `a hand's reach: ${text}`);
      ok(r[0] >= LOW && r[r.length - 1] <= HIGH + (hands === 'right' && c.bass !== null ? 4 : 0), `on the keys: ${text}`);
      ok(s.fingers.length === r.length && s.fingers.every((f, i) => f >= 1 && f <= 5 && (!i || f > s.fingers[i - 1])), `fingers go up: ${text} ${s.fingers}`);
      const bass = c.bass ?? c.root;
      ok([...played].every((n) => want.has(n) || n === bass), `no strange note: ${text}`);
      if (hands === 'both') ok(s.left >= 41 && s.left < 53 && s.left < r[0] && pc(s.left) === bass, `the bass: ${text}`);
      if (hands === 'both' && want.has(bass)) ok(played.size === want.size, `every note of the chord: ${text}`);
      if (hands === 'right' && want.has(bass) && bass !== c.root) ok(pc(r[0]) === bass, `the bass is the lowest: ${text}`);
      if (hands === 'right' && !want.has(bass)) ok(s.skipped, `says the bass is left out: ${text}`);
    }
  });
  section('every shape can be picked', (ok) => {
    for (const hands of ['both', 'right']) for (const c of all) for (let i = 0; i < shapesOf(c, hands); i++) {
      const [s] = planShapes([c], { hands, picks: { [chordKey(c)]: i } });
      ok(s.inversion === i && pc(s.right[0]) === handNotes(c, hands).right[i] && s.right[s.right.length - 1] <= 76, `${chordKey(c)} ${hands} shape ${i}: ${JSON.stringify(s)}`);
    }
  });
  section('simple chords', (ok, same) => {
    const want = { maj: 'maj', min: 'min', 7: 'maj', m7: 'min', maj7: 'maj', dim: 'dim', sus4: 'sus4', sus2: 'sus2', aug: 'aug', 6: 'maj', m6: 'min', add9: 'maj', 9: 'maj', m9: 'min', maj9: 'maj', 11: 'sus4', 13: 'maj', '7sus4': 'sus4', m7b5: 'dim', dim7: 'dim' };
    for (const t of chordTypes) same(simpleChord(C(2, t.id, 7)), C(2, want[t.id]), t.id);
    same(simpleChord(C(null, null)), C(null, null), 'no chord');
  });
  section('known shapes', (ok, same) => {
    const right = (list, o) => planShapes(list, o).map((s) => s && s.right);
    same(right([C(0), C(5), C(7), C(0)]), [[60, 64, 67], [60, 65, 69], [59, 62, 67], [60, 64, 67]], 'C F G C');
    same(right([C(0), C(9, 'min'), C(5), C(7)]), [[60, 64, 67], [60, 64, 69], [60, 65, 69], [59, 62, 67]], 'C Am F G');
    same(right([C(0), C(null, null), C(0)]), [[60, 64, 67], null, [60, 64, 67]], 'a silence keeps the hand where it was');
    same(planShapes([C(0, 'maj', 4)])[0].left, 52, 'C/E: the left hand on E');
    same(right([C(0, 'maj', 4)], { hands: 'right' }), [[64, 67, 72]], 'C/E, right hand only');
    same(handNotes(C(0, '9')).right, [2, 4, 7, 10], 'C9: the left hand has the C');
    same(handNotes(C(0, '9'), 'right').right, [0, 2, 4, 10], 'C9, right hand only: no G');
    same(handNotes(C(0, '9', 4)).right, [0, 2, 7, 10], 'C9/E');
  });
  section('fingers', (ok, same) => {
    for (const [notes, want] of [[[60, 64, 67], [1, 3, 5]], [[64, 67, 72], [1, 2, 5]], [[55, 60, 64], [1, 3, 5]], [[57, 60, 64], [1, 3, 5]], [[60, 64, 69], [1, 2, 5]], [[60, 65, 67], [1, 4, 5]], [[59, 62, 65], [1, 3, 5]], [[60, 64, 67, 70], [1, 2, 3, 5]], [[64, 67, 70, 72], [1, 2, 4, 5]]]) same(fingersFor(notes), want, String(notes));
  });
  // Made-up songs, the same every time.
  let seed = 7;
  const random = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
  const songs = Array.from({ length: 150 }, () => { const few = Array.from({ length: 3 + random(6) }, () => all[random(all.length)]); return Array.from({ length: 30 }, () => few[random(few.length)]); });
  section('the closest shape at every change', (ok) => {
    for (const hands of ['both', 'right']) for (const song of songs.slice(0, 80)) {
      const plan = planShapes(song, { hands });
      for (let i = 1; i < song.length; i++) {
        if (hands === 'right' && song[i].bass !== null) continue; // its lowest note decides
        let best = Infinity;
        for (let k = 0; k < shapesOf(song[i], hands); k++) {
          const [s] = planShapes([song[i]], { hands, picks: { [chordKey(song[i])]: k } });
          for (const by of [-12, 0, 12]) { const r = s.right.map((n) => n + by); if (r[0] >= LOW && r[r.length - 1] <= HIGH) best = Math.min(best, move({ right: r }, plan[i - 1])); }
        }
        ok(move(plan[i], plan[i - 1]) === best, `${chordKey(song[i - 1])} to ${chordKey(song[i])}: ${move(plan[i], plan[i - 1])}, could be ${best}`);
      }
    }
  });
  const total = (plan) => plan.slice(1).reduce((s, p, i) => s + move(p, plan[i]), 0);
  section('simple: one shape for each chord, and less to move than the basic ones', (ok) => {
    for (const hands of ['both', 'right']) for (const song of songs) {
      const plan = planShapes(song, { hands, simple: true }), seen = {};
      plan.forEach((s) => { const was = seen[s.key] = seen[s.key] || s.right.join(); ok(was === s.right.join() && s.right.length === 3, `${s.key}: ${was} and ${s.right}`); });
      const basic = planShapes(song, { hands, simple: true, picks: Object.fromEntries(plan.map((s) => [s.key, 0])) });
      ok(total(plan) <= total(basic), `moves ${total(plan)}, the basic shapes ${total(basic)}`);
    }
  });
  section('names on the keys', (ok, same) => {
    const maj = (tonic) => ({ tonic, mode: 'maj' }), min = (tonic) => ({ tonic, mode: 'min' });
    const names = (c, key, solfege) => chordTypes.find((t) => t.id === c.type).iv.map((i) => noteName(pc(c.root + i), c, key, solfege)).join(' ');
    same(names(C(5, 'maj'), maj(0), true), 'Fa La Do', 'F in C');
    same(names(C(10, 'maj7'), maj(5), true), 'Sib Re Fa La', 'Bbmaj7 in F');
    same(names(C(4, 'maj'), min(9), false), 'E G# B', 'E in A minor');
    same(names(C(4, 'min'), maj(0), true), 'Mi Sol Si', 'Em in C');
    same(names(C(1, 'maj'), maj(6), false), 'C# F G#', 'C# in F#: F, not E#');
    same(names(C(8, 'min'), maj(3), false), 'Ab B Eb', 'Abm in Eb: B, not Cb');
    same(names(C(0, 'aug'), maj(0), false), 'C E G#', 'C aug');
    same(names(C(7, '7'), min(0), true), 'Sol Si Re Fa', 'G7 in C minor');
    for (let tonic = 0; tonic < 12; tonic++) for (const c of all) for (const i of chordTypes.find((t) => t.id === c.type).iv) {
      const n = pc(c.root + i), name = noteName(n, c, maj(tonic), false), acc = name.slice(1);
      ok(acc.length <= 1 && pc({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[name[0]] + (acc === '#' ? 1 : acc === 'b' ? -1 : 0)) === n, `${chordKey(c)} note ${n}: ${name}`);
    }
  });
  return rows;
}

// What there is to learn in a song: learn-a-song/lesson.js.
export function checkLesson(lesson, shapes, layOut) {
  const rows = [];
  const section = (name, run) => {
    const row = { section: name, checked: 0, failed: 0, examples: [] };
    run((got, want, text) => { row.checked++; if (JSON.stringify(got) !== JSON.stringify(want)) { row.failed++; row.examples.push(`${text}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`); } });
    rows.push(row);
  };
  const { playedChords, chordCards, mainChords, changeCards, stepsBetween, songPieces, beatsLeft } = lesson;
  const at = (chord, start, end) => ({ ...chord, start, end }), none = { root: null, type: 'maj', bass: null };
  const plan = (played, opts = {}) => shapes.planShapes(played, { hands: 'both', ...opts });
  // C F C F C G7, a silence, C, C/E
  const song = [at(C(0), 0, 2), at(C(5), 2, 4), at(C(0), 4, 6), at(C(5), 6, 8), at(C(0), 8, 10), at(C(7, '7'), 10, 11), at(none, 11, 12), at(C(0), 12, 14), at(C(0, 'maj', 4), 14, 15)];
  section('the chords as they are played', (same) => {
    const brief = (l) => l.map((c) => [c.root, c.type, c.bass, c.start, c.end]);
    same(brief(playedChords(song)), brief(song), 'as in the song');
    same(brief(playedChords(song, { simple: true }).slice(-2)), [[null, 'maj', null, 11, 12], [0, 'maj', null, 12, 15]], 'simple: C and C/E are one');
    same(brief(playedChords(song, { shift: 2 }))[8], [2, 'maj', 6, 14, 15], 'two half steps up: D/F#');
    same(song[8].root, 0, 'the song itself stays');
  });
  section('the chords to learn, the longest heard first', (same) => {
    const cards = chordCards(song, plan(song));
    same(cards.map((c) => [c.chord.root, c.chord.type, c.chord.bass, c.seconds]), [[0, 'maj', null, 8], [5, 'maj', null, 4], [7, '7', null, 1], [0, 'maj', 4, 1]], 'cards');
    same(mainChords(cards), { n: 2, percent: 86 }, '80% of the song');
    same(mainChords(cards.slice(0, 1)), { n: 1, percent: 100 }, 'one chord');
    same(mainChords([]), { n: 0, percent: 0 }, 'no chords');
    same(chordCards([song[6]], plan([song[6]])), [], 'a silence is no chord');
  });
  section('the changes to learn, the most common first', (same) => {
    const cards = changeCards(song, plan(song));
    same(cards.map((c) => [c.from.chord.root, c.to.chord.root, c.times]), [[0, 5, 4], [0, 7, 1], [0, 0, 1]], 'both ways are one, and no change over a silence');
    same(changeCards([song[0]], plan([song[0]])), [], 'one chord has no change');
  });
  section('what the fingers do in a change', (same) => {
    const hand = (right, left = null) => ({ right, left });
    same(stepsBetween(hand([60, 64, 67], 36), hand([60, 65, 69], 41)), { stays: [60], moves: [[36, 41], [64, 65], [67, 69]] }, 'C to F');
    same(stepsBetween(hand([60, 64, 67]), hand([59, 62, 65, 67])), { stays: [67], moves: [[60, 59], [64, 65], [null, 62]] }, 'a fourth finger comes in');
    same(stepsBetween(hand([59, 62, 65, 67]), hand([60, 64, 67])), { stays: [67], moves: [[59, 60], [65, 64], [62, null]] }, 'and goes');
    same(stepsBetween(hand([60, 64, 67]), hand([60, 64, 67])), { stays: [60, 64, 67], moves: [] }, 'the same chord');
  });
  section('pieces and beats', (same) => {
    const beats = Array.from({ length: 41 }, (_, i) => i * 0.5);
    const chart = { per: 4, beats, bars: Array.from({ length: 10 }, (_, i) => ({ first: i * 4, count: 4, segs: [] })) };
    same(songPieces(chart, 4), [{ first: 0, count: 16, start: 0, end: 8 }, { first: 16, count: 16, start: 8, end: 16 }, { first: 32, count: 8, start: 16, end: 20 }], '10 bars in fours');
    const early = { ...chart, bars: [{ first: 0, count: 1, segs: [] }, ...Array.from({ length: 4 }, (_, i) => ({ first: 1 + i * 4, count: 4, segs: [] }))] };
    same(songPieces(early, 2).map((p) => [p.first, p.count]), [[0, 9], [9, 8]], 'a short first bar goes with the first piece');
    same([0, 0.4, 0.6, 1.9].map((t) => beatsLeft(chart, t, 2)), [4, 4, 3, 1], 'beats left until 2 s');
    same(beatsLeft(chart, 0, 1.97), 4, 'a chord a hair before its beat');
    same(beatsLeft(chart, 1.99, 2), 1, 'never 0');
    const real = layOut({ chords: song, beats: Array.from({ length: 31 }, (_, i) => i * 0.5), seconds: 15, per: 4, speed: 1, anchors: [] });
    for (const n of [2, 4, 8]) { const p = songPieces(real, n); same(p.slice(1).every((x, i) => x.start === p[i].end) && p[0].start === real.beats[0], true, `no gaps between pieces of ${n}`); same(p.reduce((s, x) => s + x.count, 0), real.bars.reduce((s, b) => s + b.count, 0), `every beat is in a piece of ${n}`); }
  });
  return rows;
}
