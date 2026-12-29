/* tests/song-guide-cases.js: the song guide's rules (shared/song-guide-rules.js), checked by
 * tests/song-guide.html and tests/tools/run-song-guide-test.js.
 *   checkGuide({ rules, theory, chords, bars, words, hands }) -> [{ section, checked, failed, examples }]
 */
const at = (list, key = 2) => list.map(([root, type, start], i) => ({ start, end: list[i + 1] ? list[i + 1][2] : start + key, root, type, bass: null }));
const beats = (seconds, gap = 0.5) => Array.from({ length: Math.floor(seconds / gap) + 1 }, (_, i) => i * gap);

export function checkGuide({ rules, theory, chords, bars, words }) {
  const { planGuide, nearest, handOptions, wheelOptions, stepInfo, isPlayed, stepAt, beatsLeft, guidePieces, pieceAt } = rules, out = [];
  const section = (name, run) => {
    const row = { section: name, checked: 0, failed: 0, examples: [] };
    run((what, ok, more = '') => { row.checked++; if (!ok) { row.failed++; if (row.examples.length < 6) row.examples.push(`${what} ${more === '' ? '' : JSON.stringify(more)}`); } });
    out.push(row);
  };
  const C = [{ time: 0, key: { tonic: 0, mode: 'maj' } }], chart = (list, seconds = 40) => bars.layOut({ chords: list, beats: beats(seconds), seconds, per: 4 });
  const plan = (tool, list, keys = C) => planGuide({ tool, chords: list, keys, chart: chart(list) });
  const pcsOf = (c) => new Set(chords.CHORD_TYPES.find((x) => x.id === c.type).iv.map((n) => (c.root + n) % 12));
  const allKeys = Array.from({ length: 24 }, (_, i) => ({ tonic: i % 12, mode: i < 12 ? 'maj' : 'min' }));
  const short = (c) => `${c.root}${c.type}`;

  section('Every kind of chord on every note, in all 24 keys, in both tools', (check) => {
    for (const key of allKeys) for (const tool of ['chordigits', 'choordination']) for (let root = 0; root < 12; root++) for (const { id } of chords.CHORD_TYPES) {
      const song = at([[root, id, 0]], 4), { steps } = plan(tool, song, [{ time: 0, key }]), step = steps[0], what = `${tool} ${key.tonic}${key.mode} ${short(song[0])}`;
      const info = stepInfo(step), want = pcsOf(song[0]), have = new Set(info.midiNotes.map((n) => n % 12));
      check(`${what}: the guide's own notes count as played`, isPlayed(step, info.midiNotes));
      check(`${what}: smooth chords count too`, isPlayed(step, theory.voiceChord(info, { tonicMidi: 48 }).midiNotes));
      check(`${what}: exact means the same notes`, step.exact === (step.root === root && want.size === have.size && [...want].every((p) => have.has(p))), [...have]);
      check(`${what}: the main note stays when the tool has it`, step.root === root || (tool === 'chordigits' && !handOptions(step.key).some((o) => o.root === root)), step.root);
      check(`${what}: something in common`, [...want].filter((p) => have.has(p)).length >= 2, [...have]);
    }
  });

  section('Chordigits: which hands', (check) => {
    const hand = (root, type, key = C) => { const s = plan('chordigits', at([[root, type, 0]]), key).steps[0]; return [s.degree + 1, s.quality, s.color].join(' '); };
    const cases = [[0, 'maj', '1 0 0', 'C: one finger, sideways'], [2, 'min', '2 0 0', 'Dm: the key\'s own'], [2, 'maj', '2 1 0', 'D: palm'], [5, 'min', '4 -1 0', 'Fm: back'], [7, '7', '5 0 1', 'G7: the key\'s own 7th'],
      [2, '7', '2 1 1', 'D7: palm and a finger'], [0, 'maj7', '1 0 1', 'Cmaj7'], [0, '7', '1 1 1', 'C7: palm, not Cmaj7'], [7, '13', '5 0 1', 'G13 as G7'], [7, '9', '5 0 1', 'G9 as G7'], [9, 'm9', '6 0 1', 'Am9 as Am7'], [0, 'add9', '1 0 3', 'Cadd9'],
      [5, 'sus4', '4 0 2', 'Fsus4'], [2, 'maj7', '2 1 0', 'Dmaj7 as D, never D7'], [11, 'dim', '7 0 0', 'Bdim'], [11, 'm7b5', '7 0 1', 'Bm7b5'], [9, 'm6', '6 0 0', 'Am6 as Am'], [10, 'maj', '5 -1 1', 'Bb isn\'t in C: Gm7 has all its notes']];
    for (const [root, type, want, what] of cases) check(what, hand(root, type) === want, hand(root, type));
    check('E in A minor: palm', hand(4, 'maj', [{ time: 0, key: { tonic: 9, mode: 'min' } }]) === '5 1 0');
    check('no key found: C major', plan('chordigits', at([[0, 'maj', 0]]), [{ time: 0, key: null }]).steps[0].degree === 0);
  });

  section('Choordination: one wheel for the song', (check) => {
    const inKey = plan('choordination', at([[0, 'maj', 0], [9, 'min', 2], [5, 'maj', 4], [7, '7', 6]]));
    check('the key\'s own chords need two kinds', inKey.modifiers.join() === 'Triad,7th', inKey.modifiers);
    check('and the key\'s seven notes', !inKey.steps[0].key.chromatic && inKey.changed === 0);
    const out1 = plan('choordination', at([[0, 'maj', 0], [10, 'maj', 2], [5, 'min', 4]]));
    check('Bb in C: all twelve notes, nothing changed', out1.steps.every((s) => s.key.chromatic && s.exact) && out1.changed === 0, out1);
    const many = plan('choordination', at(chords.CHORD_TYPES.map((x, i) => [0, x.id, i * 2])));
    check('never more than 8 kinds, all in the menu\'s order', many.modifiers.length <= 8 && many.modifiers.join() === theory.CHORD_MODIFIERS.filter((m) => many.modifiers.includes(m)).join(), many.modifiers);
    check('every chord is on the wheel', many.steps.every((s) => many.modifiers.includes(s.modifier)));
    const lift = plan('choordination', at([[0, 'maj', 0], [1, 'maj', 2]]), [...C, { time: 2, key: { tonic: 1, mode: 'maj' } }]);
    check('a key change: twelve notes', lift.steps.every((s) => s.key.chromatic && s.exact));
    check('a song without chords still has a wheel', plan('choordination', at([[null, 'maj', 0]])).modifiers.length === 1);
  });

  section('Steps', (check) => {
    const lift = plan('chordigits', at([[0, 'maj', 0], [7, 'maj', 4], [1, 'maj', 8], [8, 'maj', 12]]), [...C, { time: 8, key: { tonic: 1, mode: 'maj' } }]);
    check('a key change keeps the same fingers', lift.steps.map((s) => s.degree + 1).join() === '1,5,1,5' && lift.changed === 0 && lift.steps[2].key.rootIdx === 1, lift.steps);
    const joined = plan('chordigits', at([[7, '7', 0], [7, '13', 2], [0, 'maj', 4]]));
    check('two chords played the same are one step', joined.steps.length === 2 && joined.steps[0].end === 4 && joined.changed === 1 && joined.different === 3, joined);
    const rest = plan('chordigits', at([[0, 'maj', 0], [null, 'maj', 2], [7, 'maj', 6], [null, 'maj', 8], [0, 'maj', 8.3]]));
    check('a long silence is a step, a short one isn\'t', rest.steps.map((s) => (s.rest ? '-' : s.degree + 1)).join() === '1,-,5,1' && rest.steps[2].end === 8.3, rest.steps);
    check('let go: only silence is right', isPlayed(rest.steps[1], []) && isPlayed(rest.steps[1], null) && !isPlayed(rest.steps[1], [60]));
    check('another inversion with a wrong bass isn\'t the chord', !isPlayed(rest.steps[0], [52, 55, 60]) && !isPlayed(rest.steps[0], [48, 51, 55]) && !isPlayed(rest.steps[0], [48, 52, 55, 59]));
    check('which step', [stepAt(rest.steps, -1), stepAt(rest.steps, 1.9), stepAt(rest.steps, 2), stepAt(rest.steps, 99)].join() === '0,0,1,3');
    check('no chords: no steps', plan('chordigits', []).steps.length === 0);
  });

  section('Beats and lines', (check) => {
    const song = at([[0, 'maj', 0], [7, 'maj', 2], [9, 'min', 4], [5, 'maj', 6]], 34), c = chart(song);
    check('beats left', [beatsLeft(c, 0, 2), beatsLeft(c, 0.6, 2), beatsLeft(c, 1.51, 2), beatsLeft(c, 2, 2), beatsLeft(c, 0, 1.97)].join() === '4,3,1,0,4', [beatsLeft(c, 0, 2), beatsLeft(c, 0.6, 2), beatsLeft(c, 1.51, 2), beatsLeft(c, 2, 2), beatsLeft(c, 0, 1.97)]);
    const none = guidePieces([], c, 40);
    check('without words: 4 bars each', none[0].start === 0 && none[1].start === 8 && none[none.length - 1].end === 40, none);
    const lines = [{ words: [{ text: 'Paper', start: 4.2, end: 5 }, { text: 'boats', start: 5, end: 6 }] }, { heading: 'Chorus', words: [] }, { words: [{ text: 'sailing', start: 8.6, end: 9.5 }] }];
    const rows = words.layWords({ lines, chords: song, seconds: 40, lang: 'en', beat: 0.5 }), cut = guidePieces(rows, c, 40);
    check('with words: from the beat a line begins on', cut.some((p) => p.start === 4 && rows[p.row] && rows[p.row].words) && cut.some((p) => p.start === 8.5), cut);
    check('one after the other, to the end', cut[0].start === 0 && cut[cut.length - 1].end === 40 && cut.every((p, i) => !i || p.start === cut[i - 1].end), cut);
    check('no heading is a piece', cut.every((p) => p.row < 0 || !rows[p.row].heading));
    check('which piece', pieceAt(cut, 0) === 0 && pieceAt(cut, 39) === cut.length - 1);
  });
  return out;
}
