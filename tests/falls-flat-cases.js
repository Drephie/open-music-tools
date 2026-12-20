/* tests/falls-flat-cases.js: checks for falls-flat/game.js, shared by
 * tests/falls-flat.html and tests/tools/run-falls-flat-test.js.
 * checkGame(game, theory, daily) -> [{ section, checked, failed, examples }]
 */
// The first days, written down: if these change, people's saved games no longer match their puzzles.
export const PINNED = {
  easy: ['53maj:-40,0,0', '55maj:0,0,-40', '57min:0,0,40', '54min:0,-43,0', '56maj:0,40,0', '52min:40,0,0', '59min:0,-43,0', '48maj:0,40,0'],
  medium: ['597:25,0,0,0', '547:0,0,0,-21', '516:0,0,0,25', '49m7:0,0,-25,0', '58maj7:0,-25,0,0', '50maj7:0,0,0,25', '546:0,0,0,-26', '55m7:0,-23,0,0'],
  hard: ['52maj9:-15,0,0,0,0', '57m9:0,0,0,0,15', '559:0,0,0,-15,-15', '579:0,0,0,-15,0', '49maj9:0,0,15,0,0', '57maj9:0,-24,0,15,0', '58maj9:0,-24,0,0,0', '59maj9:0,0,0,0,-15'],
};

export function checkGame(game, theory, daily) {
  const out = [];
  const check = (section, items, fn) => {
    const row = { section, checked: 0, failed: 0, examples: [] };
    for (const it of items) {
      row.checked++;
      let err;
      try { err = fn(it); } catch (e) { err = String(e); }
      if (err) { row.failed++; if (row.examples.length < 5) row.examples.push(err); }
    }
    out.push(row);
  };
  const { puzzle, MODES, CHORDS, TYPES, OFF, PURE, PURE_GAP } = game;
  const days = Array.from({ length: 365 * 3 }, (_, i) => i + 1);
  const all = MODES.flatMap((mode) => days.map((n) => [mode, n]));
  const show = (mode, n) => { const p = puzzle(mode, n); return `${mode} #${n} ${p.root}${p.type} ${p.cents}`; };

  check('The notes are the chord they claim, in range, and spelled as that chord', all, ([mode, n]) => {
    const p = puzzle(mode, n);
    if (!TYPES[mode].includes(p.type) || p.notes.map((m) => m - p.root).join() !== CHORDS[p.type].join()) return show(mode, n);
    if (p.root < 48 || p.root > 59) return `${show(mode, n)}: out of range`;
    const named = theory.nameNotes(p.notes, false);
    if (named.kind !== 'chord' || named.bass || named.root !== named.notes[0].name) return `${show(mode, n)}: named ${named.name}`;
  });
  check('One note is off (two on some Hard days), most are in tune, and the answer says which', all, ([mode, n]) => {
    const p = puzzle(mode, n), off = p.cents.map((c, i) => [c, i]).filter(([c]) => c);
    if (off.length !== p.count || off.length * 2 >= p.notes.length) return show(mode, n);
    if (p.count === 2 && mode !== 'hard') return show(mode, n);
    if (p.answer !== off.map(([c, i]) => i + (c > 0 ? '+' : '-')).join() || !game.validAnswer(p.answer, mode)) return `${show(mode, n)}: ${p.answer}`;
    if (game.answerOf(game.marksOf(p.answer)) !== p.answer) return `${p.answer}: round trip`;
  });
  check('A wrong note is never near a pure tuning, where it would sound better', all, ([mode, n]) => {
    const p = puzzle(mode, n);
    for (const [i, c] of p.cents.entries()) {
      if (!c) continue;
      if ((PURE[CHORDS[p.type][i]] || []).some((x) => Math.abs(c - x) < PURE_GAP)) return show(mode, n);
      if (Math.abs(c) < OFF[mode] * 0.8 || Math.abs(c) > 45) return `${show(mode, n)}: ${c}`;
    }
  });
  check('Every note of every chord can be too high and too low', MODES, (mode) => {
    for (const type of TYPES[mode]) for (const s of CHORDS[type]) for (const dir of [1, -1]) {
      const c = game.safeCents(s, dir, OFF[mode]);
      if (Math.sign(c) !== dir) return `${mode} ${type} ${s} ${dir}: ${c}`;
    }
  });
  check('Two wrong notes never move together a 5th apart', days, (n) => {
    const p = puzzle('hard', n), off = p.cents.map((c, i) => i).filter((i) => p.cents[i]);
    if (p.count === 2 && p.notes[off[1]] - p.notes[off[0]] === 7 && p.cents[off[0]] * p.cents[off[1]] > 0) return show('hard', n);
  });
  check('Each day differs from the one before: another root, another answer', all, ([mode, n]) => {
    if (n === 1) return;
    const a = puzzle(mode, n - 1), b = puzzle(mode, n);
    if (a.root === b.root || a.answer === b.answer) return `${show(mode, n - 1)} / ${show(mode, n)}`;
  });
  check('Over a year, every note and both ways come up about as often', MODES, (mode) => {
    const counts = {};
    let total = 0;
    for (const n of days.slice(0, 365)) for (const m of puzzle(mode, n).answer.split(',')) { counts[m] = (counts[m] || 0) + 1; total++; }
    const kinds = CHORDS[TYPES[mode][0]].length * 2, even = total / kinds;
    if (Object.keys(counts).length !== kinds || Object.values(counts).some((c) => c < even * 0.6 || c > even * 1.5)) return `${mode}: ${JSON.stringify(counts)}`;
  });
  check('Two notes are off two days a week in Hard', [days.slice(0, 364)], (l) => {
    const c = l.filter((n) => puzzle('hard', n).count === 2).length;
    if (c !== 104) return `${c} of 364`;
  });
  check('The puzzles are the ones written down (saved games depend on them)', Object.entries(PINNED), ([mode, list]) => {
    const got = list.map((_, i) => { const p = puzzle(mode, i + 1); return `${p.root}${p.type}:${p.cents}`; });
    if (got.join(' ') !== list.join(' ')) return `${mode}: ${got.join(' ')}`;
  });
  check('Tries, marks and saved answers', [
    () => game.status([], '1+') === 'open' && game.status(['0+', '1+'], '1+') === 'won' && game.status(['0+', '1-', '2+'], '1+') === 'lost',
    () => game.answerOf({ 3: 1, 1: -1 }) === '1-,3+',
    // A dragged note: a third of the way to a place is enough, a shaky finger isn't; it can cross the line in one go.
    () => [[0, 0, 0], [0.3, 0, 0], [0.4, 0, 1], [1, 0, 1], [-0.3, 0, 0], [-0.4, 0, -1], [1, 1, 1], [0.7, 1, 1], [0.6, 1, 0], [-0.3, 1, 0], [-0.4, 1, -1], [-0.7, -1, -1], [-0.6, -1, 0], [0.3, -1, 0], [0.4, -1, 1]]
      .every(([at, from, want]) => game.nearest(at, from) === want),
    () => game.rightMarks('1-,3+', '1-,2+') === 1 && game.rightMarks('1+,3+', '1-,2+') === 0 && game.rightMarks('1-,2+', '1-,2+') === 2,
    () => game.validAnswer('2-', 'easy') && !game.validAnswer('3-', 'easy') && game.validAnswer('0+,4-', 'hard') && !game.validAnswer('x', 'hard') && !game.validAnswer(3, 'hard'),
  ], (f) => (f() ? '' : String(f)));
  check('Day numbers and dates', [[game.START, 1], [[game.START[0], game.START[1], game.START[2] + 30], 31]], ([d, want]) => {
    const n = game.dayNumber(new Date(...d, 23, 59));
    if (n !== want || game.dayNumber(game.dateOf(n)) !== n) return `${d}: ${n}, want ${want}`;
  });
  // w won, l lost, - not played; the last letter is today
  check('Streaks', [['ww', 2, 2], ['ww-', 2, 2], ['ww--', 0, 2], ['wwl', 0, 2], ['wwwlw', 1, 3], ['-', 0, 0], ['w', 1, 1]], ([s, now, best]) => {
    const on = (n) => ({ w: 'won', l: 'lost' })[s[n - 1]] || 'open';
    const a = daily.daysInARow(s.length, on), b = daily.bestDaysInARow(s.length, on);
    if (a !== now || b !== best) return `${s}: ${a}, best ${b}`;
  });
  // 1, 2, 3 solved in that many tries, L lost, o started, - not played; the last letter is today.
  // Want: the first day shown, 1 try, 2 tries, 3 tries, lost
  check('The graph of past games: no games, one, many, days missed, games lost or not finished', [
    ['', 1, 0, 0, 0, 0], ['-', 1, 0, 0, 0, 0], ['2', 1, 0, 1, 0, 0], ['1-L3o', 1, 1, 0, 1, 1], ['-'.repeat(40), 27, 0, 0, 0, 0],
    ['-'.repeat(30) + '1', 18, 1, 0, 0, 0], ['-'.repeat(9) + '3' + '-'.repeat(30) + 'L2', 10, 0, 1, 1, 1], ['o' + '-'.repeat(19), 1, 0, 0, 0, 0], ['12L-'.repeat(300), 1, 300, 300, 0, 300],
  ], ([s, first, ...want]) => {
    const r = daily.pastResults(s.length, (n) => ({ L: 'lost', o: 'open' })[s[n - 1]] || 'won', (n) => ({ L: 3, o: 1, '-': 0 })[s[n - 1]] ?? Number(s[n - 1]));
    const got = [r.counts[1], r.counts[2], r.counts[3], r.counts.lost], sum = got.reduce((a, b) => a + b, 0);
    if (got.join() !== want.join() || r.played !== sum) return `${s.slice(-20)}: ${got}, ${r.played} played`;
    if (!s) return r.days.length ? 'days before the game began' : '';
    if (r.days[0].n !== first || r.days[r.days.length - 1].n !== s.length) return `${s.slice(-20)}: days ${r.days[0].n} to ${r.days[r.days.length - 1].n}`;
    const bad = r.days.find((d, i) => d.n !== first + i || d.result !== ({ L: 'lost', o: 'open', '-': 'none' }[s[d.n - 1]] || 'won'));
    return bad ? `${s.slice(-20)}: ${JSON.stringify(bad)}` : '';
  });
  return out;
}
