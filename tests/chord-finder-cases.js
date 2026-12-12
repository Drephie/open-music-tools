/* tests/chord-finder-cases.js: checks of chord-finder/chords.js, shared by
 * tests/chord-finder.html and tests/tools/run-chord-finder-test.js (jsc).
 * checkRules(rules) -> [{ section, checked, failed, examples }]
 * Also exported: makeChroma(chords, { hop, noise }) (made-up notes over time
 * for a list of [seconds, root, type, bass?]) and scoreChords(found, truth).
 */
const mod12 = (n) => ((n % 12) + 12) % 12;
const IV = { maj: [0, 4, 7], min: [0, 3, 7], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], dim: [0, 3, 6], sus4: [0, 5, 7] };

// A tiny repeatable random (so jsc and the browser get the same numbers).
function random(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

export function makeChroma(chords, { hop = 0.1, noise = 0.15, seed = 1 } = {}) {
  const total = chords.reduce((s, c) => s + c[0], 0), n = Math.ceil(total / hop);
  const treble = new Float32Array(n * 12), bass = new Float32Array(n * 12), rnd = random(seed);
  let at = 0, ci = 0, end = chords[0][0];
  for (let f = 0; f < n; f++) {
    const t = f * hop;
    while (t >= end && ci < chords.length - 1) { ci++; at = end; end += chords[ci][0]; }
    const [, root, type, b] = chords[ci];
    for (let k = 0; k < 12; k++) { treble[f * 12 + k] = noise * rnd(); bass[f * 12 + k] = noise * 0.3 * rnd(); }
    if (root === null) continue;
    IV[type].forEach((i, j) => { treble[f * 12 + mod12(root + i)] += j === 0 ? 1 : 0.8; });
    // Harmonics: a bit of each chord note's fifth.
    for (const i of IV[type]) treble[f * 12 + mod12(root + i + 7)] += 0.15;
    bass[f * 12 + mod12(b ?? root)] += 1;
  }
  return { hop, offset: 0, treble, bass };
}

// Share of time (sampled every 0.1 s) where found has the truth's root and
// major/minor (7 and maj7 count as major, m7 as minor; others are skipped).
export function scoreChords(found, truth) {
  const cls = (type) => (type === 'maj' || type === '7' || type === 'maj7' ? 'maj' : type === 'min' || type === 'm7' ? 'min' : null);
  let right = 0, all = 0;
  for (const [a, b, root, type] of truth) {
    if (root === null || !cls(type)) continue;
    for (let t = a + 0.05; t < b; t += 0.1) {
      all++;
      const f = found.find((c) => t >= c.start && t < c.end);
      if (f && f.root === root && cls(f.type) === cls(type)) right++;
    }
  }
  return { right, all, share: all ? right / all : 0 };
}

export function checkRules(R) {
  const rows = [];
  const section = (name, fn) => {
    const row = { section: name, checked: 0, failed: 0, examples: [] };
    const check = (ok, text) => { row.checked++; if (!ok) { row.failed++; if (row.examples.length < 6) row.examples.push(text); } };
    try { fn(check); } catch (e) { row.failed++; row.examples.push('threw: ' + (e && e.message)); }
    rows.push(row);
  };
  const C = { tonic: 0, mode: 'maj' }, Am = { tonic: 9, mode: 'min' }, F = { tonic: 5, mode: 'maj' }, E = { tonic: 4, mode: 'maj' }, Eb = { tonic: 3, mode: 'maj' };

  section('Names spelled for the key', (check) => {
    const cases = [
      [{ root: 0, type: 'maj' }, C, false, 'C'], [{ root: 10, type: 'maj' }, C, false, 'Bb'], [{ root: 6, type: 'min' }, C, false, 'F#m'],
      [{ root: 8, type: 'maj' }, C, false, 'Ab'], [{ root: 3, type: 'maj' }, C, false, 'Eb'], [{ root: 4, type: 'maj' }, Am, false, 'E'],
      [{ root: 8, type: 'dim' }, Am, false, 'G#dim'], [{ root: 10, type: 'maj' }, F, false, 'Bb'], [{ root: 6, type: 'min' }, E, false, 'F#m'],
      [{ root: 8, type: '7' }, E, false, 'G#7'], [{ root: 1, type: 'maj' }, E, false, 'C#'], [{ root: 8, type: 'maj' }, Eb, false, 'Ab'],
      [{ root: 0, type: 'min' }, Eb, false, 'Cm'], [{ root: 10, type: 'maj7' }, C, false, 'Bbmaj7'], [{ root: 0, type: 'maj', bass: 4 }, C, false, 'C/E'],
      [{ root: 7, type: '7', bass: 5 }, C, false, 'G7/F'], [{ root: 3, type: 'maj', bass: 7 }, Eb, false, 'Eb/G'], [{ root: 9, type: 'min', bass: 4 }, C, false, 'Am/E'], [{ root: 3, type: 'maj', bass: 7 }, { tonic: 11, mode: 'maj' }, false, 'D#/G'], [{ root: 1, type: 'min', bass: 4 }, Eb, false, 'Dbm/E'], [{ root: 5, type: 'maj' }, { tonic: 11, mode: 'maj' }, false, 'F'], [{ root: 11, type: 'maj' }, { tonic: 5, mode: 'maj' }, false, 'B'],
      [{ root: 9, type: 'm7' }, C, true, 'La m7'], [{ root: 10, type: 'maj' }, C, true, 'Sib'], [{ root: 0, type: 'maj', bass: 4 }, C, true, 'Do/Mi'],
      [{ root: null, type: null }, C, false, 'N.C.'], [{ root: 1, type: 'maj' }, null, false, 'C#'], [{ root: 3, type: 'min' }, null, false, 'Ebm'],
      [{ root: 6, type: 'maj' }, null, false, 'F#'], [{ root: 10, type: 'maj' }, null, true, 'Sib'], [{ root: 7, type: 'sus4' }, C, false, 'Gsus4'],
    ];
    for (const [c, k, sol, want] of cases) { const got = R.chordName(c, k, sol).text; check(got === want, `${JSON.stringify(c)} -> ${got}, want ${want}`); }
  });

  section('Beat stretches', (check) => {
    const b = R.beatBounds([0.5, 1, 1.5, 2, 2.5], 3);
    check(JSON.stringify(b) === '[0,0.5,1,1.5,2,2.5,3]', 'beats ' + JSON.stringify(b));
    const none = R.beatBounds([], 2.2);
    check(none.length === 6 && none[0] === 0 && none[5] === 2.2, 'no beats: every 0.5 s ' + JSON.stringify(none));
    const fast = R.beatBounds([0, 0.2, 0.4, 0.6, 0.8, 1, 1.2, 1.4], 1.6);
    check(fast.length === 5, 'beats 0.2 s apart are joined in pairs ' + JSON.stringify(fast));
    const seg = R.beatChroma(makeChroma([[2, 0, 'maj']], { noise: 0 }), [0, 1, 2]);
    check(seg.length === 2 && seg[0].treble[0] === 1 && Math.abs(seg[0].bass.reduce((s, x) => s + x, 0) - 1) < 1e-6, 'scaled notes ' + JSON.stringify(seg[0]));
  });

  section('Made-up songs are read right', (check) => {
    const songs = [
      { key: C, chords: [[2, 0, 'maj'], [2, 7, 'maj'], [2, 9, 'min'], [2, 5, 'maj']] },
      { key: Am, chords: [[2, 9, 'min'], [2, 5, 'maj'], [2, 0, 'maj'], [2, 4, '7']] },
      { key: Eb, chords: [[2, 3, 'maj'], [2, 0, 'min'], [2, 8, 'maj'], [2, 10, '7'], [2, 1, 'maj']] },
      { key: C, chords: [[2, 0, 'maj'], [2, 5, 'maj', 9], [2, 7, '7'], [2, 0, 'maj', 4]] },
      { key: { tonic: 2, mode: 'maj' }, chords: [[2, 2, 'maj'], [2, 11, 'm7'], [2, 7, 'maj7'], [2, 9, 'sus4'], [2, 9, 'maj']] },
    ];
    songs.forEach((s, n) => {
      for (const seed of [1, 2, 3]) {
        const chroma = makeChroma(s.chords, { seed, noise: 0.3 });
        const total = s.chords.reduce((x, c) => x + c[0], 0);
        const beats = []; for (let t = 0; t < total; t += 0.5) beats.push(t);
        const found = R.readChords({ chroma, beats, seconds: total, key: s.key });
        let at = 0;
        const want = s.chords.map(([d, root, type, bass]) => { const c = { start: at, end: at + d, root, type, bass: bass ?? null }; at += d; return c; });
        const same = found.length === want.length && found.every((c, i) => c.root === want[i].root && c.type === want[i].type && c.bass === want[i].bass && Math.abs(c.start - want[i].start) < 0.01);
        check(same, `song ${n + 1} (seed ${seed}): ${found.map((c) => R.chordName(c, s.key).text + '@' + c.start).join(' ')}`);
      }
    });
    const quiet = makeChroma([[3, null, null], [3, 0, 'maj']], { noise: 0.0001 });
    const q = R.readChords({ chroma: quiet, beats: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5], seconds: 6, key: C });
    check(q.length === 2 && q[0].root === null && q[1].root === 0, 'silence is no chord: ' + q.map((c) => R.chordName(c).text).join(' '));
  });

  section('Fixing chords', (check) => {
    const list = [{ start: 0, end: 2, root: 0, type: 'maj', bass: null }, { start: 2, end: 4, root: 7, type: 'maj', bass: null }, { start: 4, end: 6, root: 0, type: 'maj', bass: null }];
    const a = R.setChord(list, 1, { root: 0, type: 'maj' });
    check(a.length === 1 && a[0].end === 6, 'a chord set like its neighbours joins them ' + JSON.stringify(a));
    check(list[1].root === 7, 'the list given is not changed');
    const b = R.setChord(list, 1, { root: 9, type: 'min', bass: 4 });
    check(b[1].root === 9 && b[1].type === 'min' && b[1].bass === 4, 'set ' + JSON.stringify(b[1]));
    const c = R.setChord(list, 1, { root: 9, type: 'min', bass: 9 });
    check(c[1].bass === null, 'a bass on the root is no slash');
    const d = R.joinNext(list, 0);
    check(d.length === 1 && d[0].root === 0 && d[0].end === 6, 'join with the next (then equal neighbours join) ' + JSON.stringify(d));
    const e = R.setChord(list, 1, { root: null });
    check(e[1].root === null && e[1].type === null, 'no chord');
    check(R.chordAt(list, 3) === 1 && R.chordAt(list, 0) === 0 && R.chordAt(list, 6) === 2 && R.chordAt([], 1) === -1, 'chordAt');
    const text = R.sheetText([...list, ...list, ...list].map((x, i) => ({ ...x, start: i * 2, end: i * 2 + 2 })), C);
    check(text === '0:00  C  G  C  C  G  C  C  G\n0:16  C', 'sheet text ' + JSON.stringify(text));
    check(JSON.stringify(R.chordNotes({ root: 9, type: 'm7', bass: 4 })) === '[40,57,60,64,67]', 'notes to hear Am7/E');
    check(R.chordNotes({ root: null }).length === 0, 'no notes for no chord');
  });
  return rows;
}
