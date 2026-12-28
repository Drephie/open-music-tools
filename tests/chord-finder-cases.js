/* tests/chord-finder-cases.js: checks of shared/chords.js, shared by
 * tests/chord-finder.html and tests/tools/run-chord-finder-test.js (jsc).
 * checkRules(rules, notes, bars, snake) -> [{ section, checked, failed, examples }]
 *   (rules: chords.js; notes: shared/cqt.js; bars: bars.js; snake: snake.js)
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
// exact / named: the same root and the very same type, for every chord.
export function scoreChords(found, truth) {
  const cls = (type) => (['maj', '7', 'maj7', '6', 'add9', '9', 'maj9', '11', '13'].includes(type) ? 'maj' : ['min', 'm7', 'm6', 'm9'].includes(type) ? 'min' : null);
  let right = 0, all = 0, exact = 0, named = 0;
  for (const [a, b, root, type] of truth) {
    if (root === null) continue;
    for (let t = a + 0.05; t < b; t += 0.1) {
      const f = found.find((c) => t >= c.start && t < c.end);
      named++;
      if (f && f.root === root && f.type === type) exact++;
      if (!cls(type)) continue;
      all++;
      if (f && f.root === root && cls(f.type) === cls(type)) right++;
    }
  }
  return { right, all, share: all ? right / all : 0, exact, named };
}

// Made-up answers of the five chord models (shared/chord-model.js) for a list
// of [seconds, root, type, bass?]: each sure of the same chord, except that
// the chords numbered in `split` are heard a fifth higher by one model.
const HEARD = { maj: [0], min: [1], sus4: [2], sus2: [3], dim: [4], aug: [5], '7': [0, 2], m7: [1, 2], maj7: [0, 1], '9': [0, 2, 1], m9: [1, 2, 1], maj9: [0, 1, 1], '11': [0, 2, 1, 1], '13': [0, 2, 1, 1, 1], '7sus4': [2, 2], m7b5: [4, 2], dim7: [4, 3] };
export function makeHeard(chords, { hop = 512 / 22050, split = [] } = {}) {
  const total = chords.reduce((s, c) => s + c[0], 0), frames = Math.round(total / hop);
  const probs = Array.from({ length: 5 }, () => new Float32Array(frames * 100));
  const groups = [[0, 73], [73, 13], [86, 4], [90, 4], [94, 3], [97, 3]];
  probs.forEach((p, model) => {
    let ci = 0, end = chords[0][0];
    for (let f = 0; f < frames; f++) {
      while (f * hop >= end && ci < chords.length - 1) end += chords[++ci][0];
      let [, root, type, bass] = chords[ci];
      if (root !== null && model === 4 && split.includes(ci)) root = mod12(root + 7);
      const [triad, ...rest] = root === null ? [0] : HEARD[type];
      const at = root === null ? [0, 0, 0, 0, 0, 0] : [1 + triad * 12 + root, 1 + mod12(bass ?? root), ...[0, 1, 2, 3].map((i) => rest[i] || 0)];
      groups.forEach(([from, size], g) => { for (let k = 0; k < size; k++) p[f * 100 + from + k] = k === at[g] ? 0.9 : 0.1 / (size - 1); });
    }
  });
  return { hop, frames, probs };
}

export function checkRules(R, N, B, S, W, P, Y, T, J, V) {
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
      [{ root: 9, type: 'm7' }, C, true, 'Lam7'], [{ root: 10, type: 'maj' }, C, true, 'Sib'], [{ root: 0, type: 'maj', bass: 4 }, C, true, 'Do/Mi'],
      [{ root: null, type: null }, C, false, 'N.C.'], [{ root: 1, type: 'maj' }, null, false, 'C#'], [{ root: 3, type: 'min' }, null, false, 'Ebm'],
      [{ root: 6, type: 'maj' }, null, false, 'F#'], [{ root: 10, type: 'maj' }, null, true, 'Sib'], [{ root: 7, type: 'sus4' }, C, false, 'Gsus4'],
      [{ root: 11, type: 'm7b5' }, C, false, 'Bm7♭5'], [{ root: 2, type: '9' }, C, true, 'Re9'], [{ root: 6, type: '7sus4' }, { tonic: 11, mode: 'maj' }, false, 'F#7sus4'], [{ root: 8, type: 'dim7' }, Am, false, 'G#dim7'],
    ];
    for (const [c, k, sol, want] of cases) { const got = R.chordName(c, k, sol).text; check(got === want, `${JSON.stringify(c)} -> ${got}, want ${want}`); }
  });

  section('The models\' answers become chords', (check) => {
    const read = (chords, opt, beats = []) => R.readHeard({ heard: makeHeard(chords, opt), beats, seconds: chords.reduce((s, c) => s + c[0], 0) });
    const text = (list) => list.map((c) => R.chordName(c).text + (c.unsure ? '?' : '')).join(' ');
    // Every type the models can name, on every note.
    for (const type of Object.keys(HEARD)) for (let root = 0; root < 12; root++) {
      const got = read([[1, root, type]]);
      check(got.length === 1 && got[0].root === root && got[0].type === type && got[0].bass === null && !got[0].unsure, `${type} on ${root}: ${text(got)}`);
    }
    const slash = read([[2, 0, 'maj', 4], [2, 7, 'maj'], [2, 9, 'min', 7]]);
    check(text(slash) === 'C/E G Am/G', 'slash chords: ' + text(slash));
    const split = read([[2, 0, 'maj'], [2, 7, 'maj'], [2, 9, 'min']], { split: [1] });
    check(text(split) === 'C G? Am', 'one model of five hears another chord: ' + text(split));
    check(split[1].others.length === 1 && split[1].others[0].root === 2 && split[1].others[0].type === 'maj' && !split[0].others, 'and that chord is offered: ' + JSON.stringify(split[1].others));
    const late = read([[2.08, 0, 'maj'], [2, 7, 'maj']], {}, [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]);
    check(late.length === 2 && late[1].start === 2 && late[0].end === 2, 'a change next to a beat goes on it: ' + JSON.stringify(late));
    const between = read([[2.25, 0, 'maj'], [2, 7, 'maj']], {}, [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]);
    check(Math.abs(between[1].start - 2.25) < 0.03, 'a change between beats stays there: ' + between[1].start);
    const rest = read([[2, 0, 'maj'], [1, null], [2, 7, 'maj'], [3, null], [2, 0, 'maj']]);
    check(text(rest) === 'C G N.C. C' && Math.abs(rest[0].end - 3) < 0.03, 'a short rest keeps the chord before, a long one is no chord: ' + text(rest));
    const intro = read([[0.6, null], [2, 0, 'maj']]);
    check(intro.length === 1 && intro[0].start === 0, 'a very short quiet start: ' + text(intro));
    check(R.readHeard({ heard: { hop: 0.02, frames: 0, probs: [] }, beats: [], seconds: 0 }).length === 0, 'nothing heard');
  });

  if (N) section('Notes over time (cqt)', (check) => {
    const SR = 22050, tone = (hz, cents = 0) => Float32Array.from({ length: SR * 2 }, (_, i) => 0.3 * Math.sin((2 * Math.PI * hz * 2 ** (cents / 1200) * i) / SR));
    // Each C, E and A from C1 to A7 is loudest in its own third of a semitone.
    for (let midi = 24; midi <= 105; midi++) {
      if (![0, 4, 9].includes(midi % 12)) continue;
      const r = N.cqt(tone(440 * 2 ** ((midi - 69) / 12))), f = Math.floor(r.frames / 2);
      let top = 0; for (let b = 0; b < N.BINS; b++) if (r.data[f * N.BINS + b] > r.data[f * N.BINS + top]) top = b;
      check(top === (midi - 24) * 3, `note ${midi}: step ${top}, want ${(midi - 24) * 3}`);
      // The same loudness for every note, as in librosa: half the wave's height times the window's square root.
      const want = 0.15 * Math.sqrt((1 / ((2 ** (1 / 18) - 1) / (2 ** (1 / 18) + 1)) * SR) / (440 * 2 ** ((midi - 69) / 12)));
      const got = r.data[f * N.BINS + top];
      check(midi > 94 || Math.abs(got / want - 1) < 0.03, `note ${midi}: loudness ${got.toFixed(2)}, want ${want.toFixed(2)}`);
    }
    for (const cents of [-12, 0, 8]) {
      const t = N.estimateTuning(tone(440, cents));
      check(Math.abs(t * 100 / 3 - cents) < 2, `tuning ${cents} cents: ${(t * 100 / 3).toFixed(1)}`);
    }
    const half = N.halve(tone(1000)), part = half.subarray(2000, 8000);
    check(half.length === SR && Math.abs(Math.max(...part) - 0.3) < 0.005, 'halve keeps a 1000 Hz tone');
    check(N.cqt(new Float32Array(3000)).data.every((x) => x === 0), 'silence is all zeros');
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
    check(JSON.stringify(R.chordNotes({ root: 9, type: 'm7', bass: 4 })) === '[40,57,60,64,67]', 'notes to hear Am7/E');
    check(R.chordNotes({ root: null }).length === 0, 'no notes for no chord');
    const doubtful = list.map((x) => ({ ...x, unsure: true, others: [{ root: 2, type: 'maj', bass: null }] }));
    const sure = R.setChord(doubtful, 1, { root: 9, type: 'm9' });
    check(!sure[1].unsure && !sure[1].others && sure[0].unsure && sure[1].type === 'm9' && doubtful[1].unsure, 'a chord you set loses its question mark ' + JSON.stringify(sure[1]));
    check(!R.joinNext(doubtful, 0)[0].unsure, 'so does one you join');
    const cut = R.splitAt(doubtful, 2.75);
    check(cut.i === 2 && cut.chords.length === 4 && cut.chords[1].end === 2.75 && cut.chords[2].start === 2.75 && cut.chords[2].end === 4 && cut.chords[2].root === 7 && cut.chords[1].unsure && !cut.chords[2].unsure && doubtful.length === 3, 'a chord cut in two for a new one ' + JSON.stringify(cut));
    check(R.splitAt(list, 2) === null && R.splitAt(list, 3.95) === null && R.splitAt(list, 7) === null, 'not where one already begins');
    const put = R.setChord(cut.chords, 2, { root: 2, type: 'min' });
    check(put.length === 4 && put[2].root === 2 && put[3].start === 4, 'the new chord is there ' + JSON.stringify(put));
    const song = [0, 7, 0, 7, 5, 7].map((root, k) => ({ start: k * 2, end: k * 2 + 2, root, type: 'maj', bass: null, ...(k === 1 ? { unsure: true } : {}) }));
    const all = R.setEverywhere(song, 1, { root: 4, type: 'min' }, (c) => c.start === 10);
    check(all.starts.join() === '2,6' && all.chords[1].root === 4 && all.chords[3].type === 'min' && all.chords[5].root === 7 && !all.chords[1].unsure && song[1].root === 7, 'the same chord changed everywhere, but where it was settled ' + JSON.stringify(all));
    const later = R.moveStart(list, 1, 2.6);
    check(later[1].start === 2.6 && later[0].end === 2.6 && later[1].end === 4 && list[1].start === 2, 'a chord begins later, the one before it lasts longer ' + JSON.stringify(later));
    check(R.moveStart(list, 1, 1.2)[0].end === 1.2 && R.moveStart(list, 1, 0) === list && R.moveStart(list, 1, 4) === list && R.moveStart(list, 1, 2) === list, 'never past its neighbours');
    const first = R.moveStart(list, 0, 0.5);
    check(first.length === 4 && first[0].root === null && first[0].end === 0.5 && first[1].start === 0.5 && first[1].root === 0, 'nothing plays before a first chord moved later ' + JSON.stringify(first.slice(0, 2)));
  });

  section('Bars and beats', (check) => {
    // Chords from [beats, root] pairs, beats every 0.5 s from t0.
    const song = (list, { t0 = 0, beat = 0.5, every = beat, off = 0 } = {}) => {
      let at = t0;
      const chords = list.map(([n, root], i) => { const c = { start: i ? at + off : 0, end: 0, root, type: root === null ? null : 'maj', bass: null }; at += n * beat; return c; });
      chords.forEach((c, i) => { c.end = i + 1 < chords.length ? chords[i + 1].start : at; });
      const beats = []; for (let t = t0; t < at - 0.01; t += every) beats.push(t);
      return { chords, beats, seconds: at };
    };
    const counts = (c) => c.bars.map((b) => b.count).join(' ');
    const name = (s) => (i) => 'ABCDEFGHIJKL'[s.chords[i].root] ?? 'N.C.';
    const loop = (n, list) => Array.from({ length: n }, () => list).flat();

    let s = song(loop(4, [[4, 2], [4, 6], [8, 0]])), c = B.layOut(s);
    check(c.per === 4 && counts(c) === new Array(16).fill(4).join(' ') && c.bpm === 120 && c.steady, `four in a bar: ${c.per}, ${counts(c)}`);
    check(B.chordBeats(c, 0) === 4 && B.chordBeats(c, 2) === 8, 'each chord as long as it lasts');
    check(c.bars[3].segs.length === 1 && !c.bars[3].segs[0].first && c.bars[2].segs[0].first, 'a held chord goes on in the next bar');
    check(B.chartText(c, name(s)).split('\n')[0] === '0:00 | C / / / | G / / / | A / / / | / / / / |', 'text to copy: ' + B.chartText(c, name(s)).split('\n')[0]);
    check(B.chartText(c, name(s)).split('\n').length === 4, 'four bars a line');
    check(B.beatAt(c, 0) === 0 && B.beatAt(c, 1.26) === 2 && B.beatAt(c, 999) === 63, 'the beat at a time');

    s = song(loop(5, [[3, 2], [6, 6], [3, 0]])); c = B.layOut(s);
    check(c.per === 3 && c.bars.every((b) => b.count === 3), `three in a bar: ${c.per}`);
    c = B.layOut({ ...s, per: 4 });
    check(c.per === 4, 'the person chooses');

    s = song([[2, 4], ...loop(6, [[4, 2], [4, 6]])]); c = B.layOut(s);
    check(counts(c) === '2' + ' 4'.repeat(12), `a pick-up bar: ${counts(c)}`);
    s = song(loop(6, [[4, 2], [4, 6]]), { t0: 0.4 }); c = B.layOut(s);
    check(counts(c) === new Array(12).fill(4).join(' ') && c.bars[0].segs[0].first, `a moment of silence first is no bar: ${counts(c)}`);

    s = song(loop(6, [[4, 2], [4, 6]]), { off: -0.2 }); c = B.layOut(s);
    check(c.bars.every((b) => b.count === 4 && b.segs.length === 1), 'a chord a little before the beat belongs to it');
    s = song([[4, 2], [2, 6], [2, 0], [4, 2], [3.5, 6], [0.5, 4], [4, 2], [4, 6]]); c = B.layOut(s);
    check(c.bars[1].segs.map((g) => `${g.at}+${g.len}`).join(' ') === '0+2 2+2', 'two chords in a bar');
    check(c.bars.reduce((n, b) => n + b.segs.filter((g) => g.first).length, 0) === s.chords.length, 'every chord is on the chart');

    // One beat missed by the beat tracker: one short bar, then right again.
    s = song(loop(8, [[4, 2], [4, 6]])); s.beats = s.beats.map((t, i) => (i > 16 && i < 20 ? null : t)).filter((t) => t !== null);
    c = B.layOut(s);
    check(c.bars.length === 16 && c.bars.every((b) => b.count === 4), 'missing beats are filled in');
    s = song([...loop(4, [[4, 2], [4, 6]]), [3, 0], ...loop(4, [[4, 2], [4, 6]])]); c = B.layOut(s);
    check(c.bars.filter((b) => b.count !== 4).length === 1 && c.bars[16].segs[0].first, `a skipped beat moves the bars once: ${counts(c)}`);

    s = song(loop(8, [[8, 2], [8, 6]]), { beat: 0.4 }); c = B.layOut(s);
    check(c.bpm === 75 && c.bars.length === 16, `beats read twice too fast: ${c.bpm}`);
    c = B.layOut({ ...s, speed: 2 });
    check(c.bpm === 150 && c.bars.length === 32, `and back with x2: ${c.bpm}`);
    c = B.layOut({ ...s, speed: 0.5 });
    check(Math.abs(c.bpm - 37.5) <= 0.5, `and half: ${c.bpm}`);

    s = song(loop(6, [[4, 2], [4, 6]])); c = B.layOut({ ...s, anchors: [s.beats[2]] });
    check(c.bars[0].count === 2 && c.bars[1].first === 2, `a bar starts where you say: ${counts(c)}`);

    c = B.layOut({ ...s, beats: [] });
    check(!c.steady && c.bars.length > 0 && c.beats[1] === 0.5, 'no beats: every half second');
    c = B.layOut({ chords: [{ start: 0, end: 11, root: 2, type: 'maj', bass: null }], beats: [], seconds: 11 });
    check(c.bars.reduce((n, b) => n + b.count, 0) === 22, 'one chord, no beat');
    // Many quick chords never run past the end or vanish.
    const quick = Array.from({ length: 40 }, (_, i) => ({ start: i * 0.11, end: (i + 1) * 0.11, root: i % 12, type: 'maj', bass: null }));
    c = B.layOut({ chords: quick, beats: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4], seconds: 4.4 });
    check(c.bars.every((b) => b.segs.every((g) => g.at >= 0 && g.len > 0 && g.at + g.len <= b.count)), 'very quick chords stay inside their bars');
  });

  section('Other keys and key changes', (check) => {
    const C = { tonic: 0, mode: 'maj' }, D = { tonic: 2, mode: 'maj' };
    const chord = (start, end, root, type = 'maj', bass = null) => ({ start, end, root, type, bass });
    const up = R.moveChord(chord(0, 1, 11, 'm7', 2), 3);
    check(up.root === 2 && up.bass === 5 && up.type === 'm7', 'a chord moves with its bass');
    check(R.moveChord(chord(0, 1, 0), -1).root === 11 && R.moveChord(chord(0, 1, 0), -1).bass === null, 'down past C');
    const none = { start: 0, end: 1, root: null };
    check(R.moveChord(none, 5) === none && R.moveKey(null, 2) === null, 'no chord and no key stay');
    check(R.chordName(R.moveChord(chord(0, 1, 9), 1), R.moveKey(C, 1)).text === 'Bb' && R.chordName(R.moveChord(chord(0, 1, 4), 2), R.moveKey(C, 2)).text === 'F#', 'spelled for the new key');
    // C G Am F, then D A Bm G from 16 s; the key finder says 12 or 21.
    const song = [[0, 'maj'], [7, 'maj'], [9, 'min'], [5, 'maj'], [0, 'maj'], [7, 'maj'], [9, 'min'], [5, 'maj'], [2, 'maj'], [9, 'maj'], [11, 'min'], [7, 'maj'], [2, 'maj'], [9, 'maj'], [11, 'min'], [7, 'maj']].map(([r, ty], i) => chord(i * 2, i * 2 + 2, r, ty));
    for (const heard of [12, 16, 21]) {
      const [k] = R.placeKeyChanges([{ time: heard, key: D }], C, song);
      check(k.time === 16 && k.key === D, `key change heard at ${heard} s is put at 16 (${k.time})`);
    }
    const keys = [{ time: 0, key: C }, { time: 16, key: D }];
    check(R.keyAt(keys, 0) === C && R.keyAt(keys, 15.9) === C && R.keyAt(keys, 16) === D && R.keyAt(keys, 99) === D, 'the key at a time');
    check(R.placeKeyChanges([], C, song).length === 0 && R.placeKeyChanges(undefined, C, song).length === 0, 'no changes');
  });
  section('Snake', (check) => {
    const g = S.newGame({ cols: 8, rows: 6, random: () => 0, notesOf: () => 1 }), food = (q) => `${q.foods[0].x},${q.foods[0].y}`;
    check(g.snake.length === 3 && food(g) === '0,0' && !g.over, 'a new game');
    S.turn(g, 'left'); S.step(g);
    check(g.snake[0].join() === '3,3', 'straight back is ignored');
    S.turn(g, 'up'); S.turn(g, 'left'); S.turn(g, 'down'); S.step(g); S.step(g);
    check(g.snake[0].join() === '2,2' && g.dir === 'left', 'two quick turns are kept, a third is not');
    S.turn(g, 'up'); S.step(g); S.step(g); S.turn(g, 'left'); S.step(g);
    const ate = S.step(g);
    check(ate && ate.note === 0 && ate.chord && g.score === 1 && g.chords === 1 && g.snake.length === 4 && g.snake[0].join() === '0,0', 'eats and grows');
    check(!g.snake.some((p) => p.join() === food(g)), 'food is never on the snake');
    // Through every wall, out on the other side.
    for (const [dir, x, y, to] of [['left', 0, 2, '7,2'], ['right', 7, 2, '0,2'], ['up', 3, 0, '3,5'], ['down', 3, 5, '3,0']]) {
      const w = S.newGame({ cols: 8, rows: 6, random: () => 0 });
      w.snake = [[x, y]]; w.dir = dir; w.foods = [{ x: 5, y: 3, note: 0 }];
      check(!S.blocked(w) && !S.step(w) && !w.over && w.snake[0].join() === to, `${dir} through the wall: ${w.snake[0]}`);
    }
    const eat = S.newGame({ cols: 8, rows: 6 }); eat.snake = [[7, 2], [6, 2], [5, 2]]; eat.foods = [{ x: 0, y: 2, note: 1 }, { x: 4, y: 4, note: 0 }];
    check(S.step(eat).note === 1 && eat.snake.map(String).join(' ') === '0,2 7,2 6,2 5,2', 'it eats a note behind the wall');
    // Its own body is still a crash, also through a wall.
    const own = S.newGame({ cols: 8, rows: 6 }); own.snake = [[0, 2], [0, 3], [7, 3], [7, 2], [7, 1], [6, 1]]; own.dir = 'up'; own.foods = [{ x: 4, y: 4, note: 0 }]; S.turn(own, 'left');
    check(S.blocked(own), 'it sees a crash coming'); own.turns = [];
    check(!S.blocked(own), 'and that going on saves it'); S.turn(own, 'left'); S.step(own);
    check(own.over && !S.step(own) && own.score === 0, 'its own body ends it');
    const full = S.newGame({ cols: 4, rows: 1, random: () => 0.99, notesOf: () => 1 });
    full.snake = [[2, 0], [1, 0], [0, 0]]; full.foods = [{ x: 3, y: 0, note: 0 }];
    check(S.step(full) && full.over && !full.foods.length, 'a full board ends it');
    // Following its own tail is allowed.
    const tail = S.newGame({ cols: 5, rows: 5, random: () => 0.99 });
    tail.snake = [[1, 1], [1, 2], [2, 2], [2, 1]]; tail.dir = 'up'; tail.foods = [{ x: 4, y: 4, note: 0 }]; S.turn(tail, 'right'); S.step(tail);
    check(!tail.over && tail.snake[0].join() === '2,1', 'the tail moves out of the way');
    // Three notes make a chord, in any order; then the next chord's are there.
    const c = S.newGame({ cols: 12, rows: 5 });
    check(c.foods.map((f) => f.note).join() === '0,1,2' && new Set(c.foods.map((f) => `${f.x},${f.y}`)).size === 3, 'three notes on three squares');
    check(c.foods.every((f) => Math.abs(f.x - c.snake[0][0]) + Math.abs(f.y - c.snake[0][1]) > 2), 'none right in front of it');
    c.foods = [{ x: 4, y: 2, note: 2 }, { x: 5, y: 2, note: 0 }, { x: 6, y: 2, note: 1 }];
    const got = [S.step(c), S.step(c), S.step(c)];
    check(got.map((e) => `${e.note}${e.chord ? '!' : ''}`).join() === '2,0,1!' && c.chords === 1 && c.score === 3 && c.foods.length === 3, `a chord is complete: ${JSON.stringify(got)}`);
    // By itself it eats a good deal before it is stuck.
    let seed = 7, most = 0;
    const by = S.newGame({ cols: 19, rows: 11, random: () => (seed = seed * 16807 % 2147483647) / 2147483647 });
    for (let k = 0; k < 400 && !by.over; k++) { const dir = S.wander(by); if (dir !== by.dir) by.turns = [dir]; S.step(by); most = by.score; }
    check(most >= 12, `playing by itself it eats ${most}`);
  });
  if (V) section('Videos: only the song is recorded', (check) => {
    // A player told step by step: [ms, info]. Gives what to do and when.
    const run = (list, options = {}) => { const v = V.followVideo({ id: 'song', duration: 200, from: 0, ...options }), out = []; let now = 0; for (const [t, info] of list) { while (now + 250 < t) { now += 250; const a = v.feed({}, now); if (a) out.push(`${now} ${a}`); } now = t; const a = v.feed(info, now); if (a) out.push(`${now} ${a} ${v.at.toFixed(1)}`); } return out; };
    const clock = (from, to, at, more = {}) => { const list = []; for (let t = from; t < to; t += 270) list.push([t, { currentTime: at + (t - from) / 1000, ...more }]); return list; };
    const on = (t, at) => [[t, { playerState: 3, currentTime: at, duration: 200, videoData: { video_id: 'song' } }], [t + 300, { playerState: 1, currentTime: at, duration: 199.6, videoData: { video_id: 'song' } }]];
    const back = (t, at) => [[t, { playerState: 2, currentTime: at }], [t + 100, { playerState: 3, currentTime: at }], [t + 200, { playerState: 1, currentTime: at }]];
    const said = (out) => out.map((x) => x.split(' ')[1]).join();
    const plain = run([...on(100, 0), ...clock(450, 1200, 0.05), ...back(1250, 0), ...clock(1500, 20000, 0.05)]);
    check(said(plain) === 'start', `no ads: it starts once (${plain})`);
    const start = [...back(0, 0), ...clock(250, 8000, 0.05)].map(([t, i]) => [t, i]);
    // The three ways an ad can show: not playing, a clock that stands still, its own length and name.
    const ads = {
      'not playing': [[100, { playerState: -1, currentTime: 0, duration: 200 }]],
      'standing clock': [[100, { playerState: 1, currentTime: 0, duration: 200 }], ...clock(370, 15000, 0).map(([t]) => [t, { currentTime: 0 }])],
      'its own length': [[100, { playerState: 1, currentTime: 0, duration: 15 }], ...clock(370, 15000, 0.1)],
      'its own name': [[100, { playerState: 1, currentTime: 0, duration: 200, videoData: { video_id: 'advert' } }], ...clock(370, 15000, 0.1)],
    };
    // Muted, or its volume at 0: nothing to record. It goes back to where the sound stopped.
    for (const [name, off, onAgain] of [['muted', { muted: true }, { muted: false }], ['volume at 0', { volume: 0 }, { volume: 60 }]]) {
      const sound = run([...on(100, 0), ...clock(450, 1200, 0.05), ...back(1250, 0), ...clock(1500, 5000, 0.05), [5100, off], ...clock(5300, 9000, 3.85), [9100, onAgain], ...clock(9300, 9950, 7.7)]);
      check(said(sound) === 'start,pause,again' && Math.abs(parseFloat(sound[2].split(' ')[2]) - 3.5) < 0.3, `${name}: it waits, then goes back (${sound})`);
      const first = run([[50, off], ...on(100, 0), ...clock(450, 5000, 0.05), [5100, onAgain], ...clock(5300, 6000, 4.7)]);
      check(said(first) === 'start' && parseInt(first[0]) > 5100, `${name} from the start: it starts once there is sound (${first})`);
    }
    for (const [name, ad] of Object.entries(ads)) {
      const first = run([...ad, ...on(15100, 0), ...clock(15450, 16200, 0.05), ...start.map(([t, i]) => [t + 16250, i])]);
      check(said(first) === 'start' && parseInt(first[0]) > 15400, `an ad first, ${name}: ${first}`);
      // In the middle, at 100 s.
      const song = [...on(100, 0), ...clock(450, 1100, 0.05), ...back(1150, 0), ...clock(1400, 5000, 0.05), [5100, { currentTime: 3.8 }]];
      const mid = run([...song, ...ad.map(([t, i]) => [t + 5100, i.currentTime === 0 && name !== 'its own length' && name !== 'its own name' ? { ...i, currentTime: 3.8 } : i]), ...on(20200, 3.8), ...clock(20550, 21300, 3.85), ...back(21350, 3.8), ...clock(21600, 26000, 3.85)]);
      check(said(mid) === 'start,pause,again' && Math.abs(parseFloat(mid[2].split(' ')[2]) - 3.8) < 0.3 && parseInt(mid[1]) < 6700, `an ad in the middle, ${name}: ${mid}`);
    }
    const slow = run([...on(100, 0), ...clock(450, 1100, 0.05), ...back(1150, 0), ...clock(1400, 5000, 0.05), [5100, { playerState: 3 }], [8000, { playerState: 1, currentTime: 3.7 }], ...clock(8100, 12000, 3.8)]);
    check(slow.map((x) => x.split(' ').slice(0, 2).join(' ')).slice(1).join() === '5100 pause,8000 resume', `loading is left out: ${slow}`);
    const end = run([...on(100, 190), ...clock(450, 1100, 190.05), ...back(1150, 190), ...clock(1400, 12000, 190.05), [12100, { playerState: 0 }]], { from: 190 });
    check(said(end).startsWith('start,end'), `it ends with the song: ${end}`);
  });
  if (T) section('The beat model: the sound and its answers', (check) => {
    const x = new Float32Array(22050 * 3);
    for (let i = 0; i < x.length; i++) x[i] = 0.5 * Math.sin(2 * Math.PI * 1000 * i / 22050);
    const { frames, data } = T.beatMel(x), at = (f) => [...data.subarray(f * T.BEAT_BANDS, (f + 1) * T.BEAT_BANDS)];
    const row = at(75), top = row.indexOf(Math.max(...row));
    check(frames === 151 && data.length === frames * T.BEAT_BANDS, `50 pictures a second (${frames})`);
    check(top >= 36 && top <= 38, `1000 Hz is in its band (${top})`);
    check(at(40).every((v, i) => Math.abs(v - row[i]) < 0.02), 'a steady tone looks the same everywhere');
    for (const n of [200, 1488, 1489, 2000, 14000]) {
      const said = T.joinBeatPieces(n, T.beatPieces(n).map((start) => ({ start, out: Float32Array.from({ length: T.BEAT_FRAMES }, (_, i) => start + i) })));
      check(said.every((v, i) => v === i), `${n} frames: every one is answered, in its place`);
    }
    const line = new Float32Array(400).fill(-5);
    for (const f of [10, 35, 60, 61, 85]) line[f] = 3;
    line[36] = 1; line[34] = 1; line[100] = -0.1;
    check(T.pickBeats(line).map((b) => b.toFixed(2)).join() === '0.20,0.70,1.21,1.70', `the tops are the beats (${T.pickBeats(line)})`);
    check(T.pickBeats(new Float32Array(50).fill(-1)).length === 0, 'no beat, none told');
  });
  if (B) section('Which beats to believe', (check) => {
    const every = (gap, n = 100) => Array.from({ length: n }, (_, i) => i * gap);
    check(B.bestBeats(every(0.5), every(0.51)).length === 100 && B.bestBeats(every(0.5), every(0.51))[1] === 0.5, 'the model, when both agree');
    check(B.bestBeats(every(0.76), every(0.38))[1] === 0.76, 'the model, when the other one counts double');
    check(B.bestBeats(every(0.375), every(0.75))[1] === 0.75, 'the other, when the model counts double');
    check(!B.maybeDouble(every(0.5), every(0.51)) && B.maybeDouble(every(0.375), every(0.75)) && !B.maybeDouble(every(0.75), every(0.375)) && B.maybeDouble(every(0.5), []) && B.maybeDouble([], every(0.5)), 'the slow beat finder is asked only when the model may count double, or one heard nothing');
    check(B.bestBeats([0.1, 0.6], every(0.5))[1] === 0.5 && B.bestBeats(every(0.5), []).length === 100 && B.bestBeats([], []).length === 0, 'one of them heard no beat');
  });
  if (B) section('Beats on an even pulse', (check) => {
    const far = (got, want) => Math.max(...want.map((t) => Math.min(...got.map((x) => Math.abs(x - t))))), ms = (x) => `${Math.round(x * 1000)} ms`;
    const p = 60 / 123, want = Array.from({ length: 400 }, (_, i) => 0.3 + i * p), seconds = 0.1 + 400 * p;
    // Heard with small errors, and drifting off for the first 60 beats and the last 20.
    const heard = want.map((t, i) => (i < 60 ? 0.3 + i * p * 1.013 : i > 380 ? t + (i - 380) * 0.06 : t) + (((i * 7919) % 13) - 6) * 0.002).filter((t) => t < seconds);
    const even = B.steadyBeats(heard, seconds);
    check(far(even, want) < 0.02 && even.length === want.length, `a song to a click, heard with stumbles: ${even.length} beats, ${ms(far(even, want))} off at most`);
    const late = B.steadyBeats(heard, seconds, want.filter((_, i) => i % 4 === 2).map((t) => t + p / 2));
    check(far(late, want.slice(1, -1).map((t) => t + p / 2)) < 0.02, `chords that change between the beats move them by half a beat: ${ms(far(late, want.slice(1, -1).map((t) => t + p / 2)))}`);
    const some = B.steadyBeats(heard, seconds, want.filter((_, i) => i % 4 === 2).map((t, i) => t + (i % 3 ? 0 : p / 2)));
    check(far(some, want) < 0.02, 'a few early chords move nothing');
    // A tempo that breathes between 112 and 122, with a stumble of 8 beats.
    const free = []; for (let t = 0.2, i = 0; i < 300; i++) { free.push(t); t += 60 / (117 + 5 * Math.sin(i / 40)); }
    const led = B.steadyBeats(free.map((t, i) => (i > 150 && i < 159 ? t + 0.2 : t)), free[299] + 0.4);
    check(far(led, free) < 0.09, `a tempo that breathes is followed: ${ms(far(led, free))} off at most`);
    check(B.steadyBeats([], 60).length === 0 && B.steadyBeats([1, 2, 3], 4).join() === '1,2,3', 'no beats, or a few, stay as they are');
    const loop = Array.from({ length: 60 }, (_, i) => ({ start: i * 4 * p, end: (i + 1) * 4 * p, root: [0, 9, 5, 7][i % 4], type: 'maj' }));
    const odd = loop.map((c, i) => (i >= 20 && i < 23 ? { ...c, start: c.start - p } : c)).map((c, i, a) => ({ ...c, end: i + 1 < a.length ? a[i + 1].start : c.end }));
    const chart = B.layOut({ chords: odd, beats: Array.from({ length: 240 }, (_, i) => i * p), seconds: 240 * p });
    check(chart.bars.length === 60 && chart.bars.every((b) => b.count === 4), `three early chords cut no bar short: ${chart.bars.map((b) => b.count).join('')}`);
  });
  if (W) section('Words and chords', (check) => {
    const say = (text, start, each = 0.5) => ({ words: text.split(' ').map((w, i) => ({ text: w, start: start + i * each, end: start + i * each + 0.4 })) });
    const text = (lines) => lines.map((l) => l.words.map((w) => w.text).join(' ')).join(' / ');
    const heard = [say('walking down the rode', 10), say('singing my song', 14)];
    const o = { seconds: 60, from: 2 };
    const fixed = W.matchText('[Verse]\nWalking down the road,\n\nsinging my own song', heard, o);
    check(fixed.length === 3 && fixed[0].heading === 'Verse' && text(fixed.slice(1)) === 'Walking down the road, / singing my own song', 'the text as typed');
    check(fixed[1].words.map((w) => w.start).join() === '10,10.5,11,11.5', 'mended words keep their time');
    check(fixed[2].words[0].start === 14 && fixed[2].words[1].start === 14.5 && fixed[2].words[3].start === 15 && fixed[2].words[2].start >= 14.5 && fixed[2].words[2].end <= 15.01, 'a new word goes between its neighbours');
    check(W.linesText(fixed) === '[Verse]\nWalking down the road,\nsinging my own song', 'and back to text');
    const same = W.matchText(W.linesText(fixed), fixed, o);
    check(JSON.stringify(same) === JSON.stringify(fixed), 'opening and closing the text changes nothing');
    const typed = W.matchText('one two\nthree four\nfive six', [], { seconds: 62, from: 2 }).map((l) => l.words[0].start);
    check(typed.map((x) => Math.round(x)).join() === '2,22,42', `typed words spread over the song: ${typed}`);
    const all = W.matchText('a\nb c d e f\ng', [{ words: [{ text: 'c', start: 5, end: 5.2 }] }], { seconds: 10 }).flatMap((l) => l.words);
    check(all.every((w, i) => w.start >= 0 && w.end <= 10.001 && w.end >= w.start && (!i || w.start >= all[i - 1].start)), 'times always go forward');
    const NAMES = [
      ['Aretha Franklin - Amazing Grace (Official Video)', 'Aretha Franklin|Amazing Grace'], ['Amazing Grace - Aretha Franklin [Official Audio] HD', 'Amazing Grace|Aretha Franklin'],
      ['01 - Amazing_Grace', '|Amazing Grace'], ['03 Amazing Grace', '|Amazing Grace'], ['Some Singer – Some Song ft. Other Person (Lyrics)', 'Some Singer|Some Song'],
      ['Some Singer feat. Other Person - Some Song', 'Some Singer|Some Song'], ['Some Singer - Some Song | A Big Channel', 'Some Singer|Some Song'], ['Some Song | Some Singer', '|Some Song Some Singer'],
      ['Nome - Canzone (Video Ufficiale)', 'Nome|Canzone'], ['Nombre - Canción (Letra)', 'Nombre|Canción'], ['Nome - Canzone con testo', 'Nome|Canzone'], ['Some Singer - Some Song - 2011 Remaster', 'Some Singer|Some Song'],
      ['Some Singer - Some Song (Live at the Big Hall)', 'Some Singer|Some Song'], ['Some Singer - Some Song - Live at the Big Hall', 'Some Singer|Some Song'], ['Some Singer - Some Song Official Music Video 4K', 'Some Singer|Some Song'],
      // Names made of the same words stay whole.
      ['Official', '|Official'], ['Music', '|Music'], ['Some Singer - Official', 'Some Singer|Official'], ['Some Singer - Music', 'Some Singer|Music'], ['Official - Some Song', 'Official|Some Song'],
      ['Official - Music (Official Music Video)', 'Official|Music'], ['Some Singer - Lyrics', 'Some Singer|Lyrics'], ['Some Singer - Official Girl', 'Some Singer|Official Girl'], ['Roxy Music - Some Song', 'Roxy Music|Some Song'],
      ["(I Can't Get No) Satisfaction", "|I Can't Get No Satisfaction"], ['Live Forever', '|Live Forever'], ['Video Games', '|Video Games'], ['Video Killed the Radio Star', '|Video Killed the Radio Star'], ['Some Singer - Live', 'Some Singer|Live'],
      ['99 Luftballons', '|99 Luftballons'], ['7 rings', '|7 rings'], ['1-800-273-8255', ''], ['Simon & Garfunkel - America', 'Simon Garfunkel|America'], ['R.E.M. - Everybody Hurts', 'R.E.M.|Everybody Hurts'],
      ['Some Song [dQw4w9WgXcQ]', '|Some Song'], ['Some Song (1)', '|Some Song'], ['Track 01', ''], ['audio', ''], ['AUD-20261228-WA0003', ''], ['WhatsApp Audio 2026-12-28 at 10.11.12', ''], ['', ''],
    ];
    for (const [title, want] of NAMES) { const n = W.songName(title), got = n.artist || n.song ? `${n.artist}|${n.song}` : ''; check(got === want, `looked up by: ${title} -> ${got}`); }
    check(W.matchText('', heard, o).length === 0 && W.matchText(' \n\n ', heard, o).length === 0, 'no text, no words');
    const at = (lines) => lines.map((l) => l.words.map((w) => `${w.text}@${Math.round(w.start * 100) / 100}`).join(' ')).join(' / ');
    const one = W.setWord(heard, 0, 3, 'road,');
    check(at(one.lines) === 'walking@10 down@10.5 the@11 road,@11.5 / singing@14 my@14.5 song@15' && one.word.text === 'road,' && at(heard).includes('rode'), `one word changed where it stands: ${at(one.lines)}`);
    const two = W.setWord(heard, 1, 1, ' my  own ');
    check(at(two.lines).endsWith('singing@14 my@14.5 own@14.66 song@15') && two.word.text === 'own' && Math.abs(two.word.end - 14.9) < 1e-9, `two words share its time: ${at(two.lines)}`);
    const gone = W.setWord(heard, 0, 1, '  ');
    check(at(gone.lines) === 'walking@10 the@11 rode@11.5 / singing@14 my@14.5 song@15' && gone.word === null, 'no text takes the word out');
    check(W.setWord([say('oh', 1), say('my', 3)], 0, 0, '').lines.length === 1 && W.setWord(heard, 0, 0, 'walking').lines === heard, 'a line with no words left goes; the same text changes nothing');
    const song = (list, end) => list.map(([root, start], i) => ({ root, type: 'maj', bass: null, start, end: i + 1 < list.length ? list[i + 1][1] : end }));
    const chords = song([[0, 0], [5, 4], [7, 10.4], [0, 11.6], [5, 14.1], [7, 20], [0, 24], [5, 28]], 40);
    const rows = W.layWords({ lines: heard, chords, seconds: 40 }), name = (i) => 'CFGCFGCF'[i];
    check(rows.length === 4 && rows[0].chords.join() === '0,1' && rows[3].chords.join() === '5,6,7', `music before and after the words: ${JSON.stringify(rows.map((r) => r.chords || 'words'))}`);
    check(W.rowText(rows[1], name).join('|') === '        G        C|walking down the rode', `a chord still sounding isn't named again at the line's start: ${W.rowText(rows[1], name).join('|')}`);
    const where = (lines) => W.layWords({ lines, chords, seconds: 40 }).map((q) => (q.words ? q.words.filter((w) => w.chords.length).map((w) => w.chords.map((c) => c.i)).join() : q.chords.join())).join('|');
    check(where(one.lines) === where(heard) && where(two.lines) === where(heard), `the chords stay where they are: ${where(two.lines)}`);
    const used = rows.flatMap((r) => r.chords || r.words.flatMap((w) => w.chords.filter((c) => !c.held).map((c) => c.i)));
    check(used.join() === '0,1,2,3,4,5,6,7', `every chord once, in order: ${used}`);
    check(rows.every((r, i) => r.end >= r.start && (!i || Math.abs(r.start - rows[i - 1].end) < 1e-6)), 'the rows follow each other');
    check(W.wordAt(rows, 10.6).join() === '1,1' && W.wordAt(rows, 2).join() === '0,-1' && W.wordAt(rows, 11.55)[1] === 3, 'the word being sung');
    const close = W.rowText({ words: [{ text: 'a', chords: [{ i: 0, at: 0 }] }, { text: 'b', chords: [{ i: 1, at: 0 }] }] }, () => 'Cmaj7');
    check(close[0] === 'Cmaj7 Cmaj7' && close[1] === 'a     b', `long names push the words apart: ${close.join('|')}`);
    const split = W.rowText({ words: [{ text: 'morning', chords: [{ i: 0, at: 0 }, { i: 1, at: 3 }] }, { text: 'light', chords: [{ i: 1, at: 0 }] }] }, (i) => ['Am', 'Gsus4'][i]);
    check(split.join('|') === 'Am Gsus4 Gsus4|morning  light', `a chord over the second syllable: ${split.join('|')}`);
    const tight = W.rowText({ words: [{ text: 'amore', chords: [{ i: 0, at: 0 }, { i: 0, at: 1 }, { i: 0, at: 3 }] }] }, () => 'Do7');
    check(tight.join('|') === 'Do7 Do7 Do7|a---mo--re', `no room: hyphens inside the word: ${tight.join('|')}`);
    const lay = (list, lang) => W.layWords({ lines: [{ words: [{ text: 'amore', start: 10, end: 11.2 }, { text: 'mio', start: 14, end: 14.4 }] }], chords: song(list.map((t, i) => [i, t]), 20), seconds: 20, lang }).flatMap((q) => q.words || []).map((w) => `${w.text}${w.chords.map((x) => (x.held ? '' : `(${x.at})`)).join('')}`).join(' ');
    check(lay([0, 10.45, 10.75], 'it').includes('amore(1)(3)'), `each chord over its syllable: ${lay([0, 10.45, 10.75], 'it')}`);
    check(lay([0, 10.05, 12.5, 13.9], 'it').includes('amore(0) (0) mio(0)'), `a chord while nobody sings stands alone: ${lay([0, 10.05, 12.5, 13.9], 'it')}`);
    check(W.songText({ rows, name }).split('\n')[0] === 'C  F', 'the whole sheet as text');
    // At 100 beats a minute: on the beat, a word that comes just after the chord, one that waits
    // for half a beat (the chord stands before it), one that comes half a beat early and is held.
    const beatLay = (t, beat) => W.layWords({ lines: [say('one two six', 10, 1.2)], chords: song([[0, 0], [1, t]], 20), seconds: 20, lang: 'en', beat }).flatMap((q) => q.words || []).map((w) => `${w.text}${w.chords.map((x) => (x.held ? '' : '*')).join('')}`).join(' ');
    check(beatLay(11.2, 0.6) === 'one two* six' && beatLay(11.05, 0.6) === 'one two* six', `on the beat: ${beatLay(11.2, 0.6)}`);
    check(beatLay(10.9, 0.6) === 'one * two six', `a chord half a beat before its word stands before it: ${beatLay(10.9, 0.6)}`);
    check(beatLay(11.5, 0.6) === 'one two* six', `a word half a beat early, held over the chord: ${beatLay(11.5, 0.6)}`);
    check(beatLay(11.8, 0.6) === 'one two * six', `a chord long after its word stands after it: ${beatLay(11.8, 0.6)}`);
    const inside = W.layWords({ lines: [{ words: [{ text: 'amore', start: 10, end: 13, at: [10, 11, 12] }] }], chords: song([[0, 0], [1, 10.45], [2, 11.6], [3, 12.9]], 20), seconds: 20, lang: 'it' })[1].words;
    check(inside[0].chords.filter((x) => !x.held).map((x) => x.at).join() === '0,3' && inside[1].text === '' && inside[1].chords[0].i === 3, `between two syllables a chord goes over the nearer one: ${JSON.stringify(inside)}`);
  });
  if (W) section('Words with no time in the recording', (check) => {
    // Made-up lines, a word every 0.5 s, a line every 5 s from 10 s; all heard.
    const lines = ['slowly the river turns', 'under a paper moon', 'counting the boats again', 'nobody waits for me', 'lanterns along the wall', 'quiet before the rain'];
    const heardOf = (list, from = 10) => list.map((l, i) => ({ words: l.split(' ').map((text, k) => ({ text, start: from + i * 5 + k * 0.5, end: from + i * 5 + k * 0.5 + 0.4, known: true })) }));
    const extra = ['seven tired horses sleeping', 'in the garden of the mayor', 'while the copper bells are ringing'], o = (seconds, voice) => ({ seconds, lang: 'en', voice });
    const words = (put) => put.flatMap((l) => l.words), forward = (list) => list.every((w, i) => w.end >= w.start && (!i || w.start >= list[i - 1].start - 1e-9));
    const kept = (put, n) => words(put).slice(0, n).every((w, i) => Math.abs(w.start - words(heardOf(lines))[i].start) < 1e-6);
    // More lines than the recording has: after its end.
    const end = W.matchText([...lines, ...extra].join('\n'), heardOf(lines), o(38));
    check(kept(end, 24) && words(end).slice(24).every((w) => w.unsung && w.start === w.end) && forward(words(end)), `lines after the recording's end aren't squeezed in: ${words(end).slice(24).map((w) => w.start.toFixed(1)).join(' ')}`);
    // A verse the recording leaves out, between two heard lines.
    const mid = W.matchText([...lines.slice(0, 3), ...extra, ...lines.slice(3)].join('\n'), heardOf(lines), o(60)), mw = words(mid);
    check(mw.filter((w) => w.unsung).length === 16 && mw.filter((w) => !w.unsung).every((w, i) => Math.abs(w.start - words(heardOf(lines))[i].start) < 1e-6) && forward(mw), 'a verse that isn\'t sung takes no time, and the others keep theirs');
    // A recording of the first lines only, the whole text pasted.
    const part = W.matchText(lines.join('\n'), heardOf(lines.slice(0, 2)), o(18)), pw = words(part);
    check(pw.slice(0, 8).every((w) => !w.unsung) && Math.abs(pw[4].start - 15) < 1e-6 && pw.slice(8).every((w) => w.unsung) && forward(pw), `a shorter recording: the rest of the text waits: ${pw.map((w) => (w.unsung ? 'u' : w.start.toFixed(1))).join(' ')}`);
    // A long ending: with nobody singing there, no time; not known where the voice is, at the song's pace.
    const silent = new Uint8Array(60 * 50); for (let k = 0; k < 37 * 50; k++) silent[k] = 1;
    const outro = words(W.matchText([...lines, ...extra].join('\n'), heardOf(lines), o(60, silent))), open = words(W.matchText([...lines, ...extra].join('\n'), heardOf(lines), o(60)));
    check(outro.slice(24).every((w) => w.unsung), 'nobody sings in the ending: the extra lines take no time there');
    const pace = (open[open.length - 1].start - open[24].start) / (open.length - 25);
    check(open.slice(24).every((w) => !w.unsung) && pace > 0.3 && forward(open), `not known: they go at the song's pace (${pace.toFixed(2)} s a word), never faster`);
    // Laid under the chords: a line that isn't sung takes no chord, and isn't lit.
    const chords = Array.from({ length: 12 }, (_, i) => ({ root: i, type: 'maj', bass: null, start: i * 5, end: i * 5 + 5 }));
    const rows = W.layWords({ lines: mid, chords, seconds: 60, lang: 'en' }), bare = rows.filter((r) => r.words && r.words.every((w) => !w.text || w.unsung));
    check(bare.length === 3 && bare.every((r) => r.words.every((w) => !w.chords.length)), 'lines that aren\'t sung take no chord');
    check(rows.flatMap((r) => r.chords || r.words.flatMap((w) => w.chords.map((c) => c.i))).join() === chords.map((_, i) => i).join(), 'every chord still once, in order');
    const [r, w] = W.wordAt(rows, 26); check(r >= 0 && rows[r].words && !rows[r].words[w].unsung, 'the word lit is a sung one');
    // After reading along: a line squeezed onto the last notes.
    const was = [{ words: [{ text: 'one', start: 40, end: 40.4 }, { text: 'more', start: 40.5, end: 40.9 }, { text: 'line', start: 41, end: 41.4 }] }], squeezed = [{ words: was[0].words.map((x, k) => ({ ...x, start: 39.9 + k * 0.02, end: 39.92 + k * 0.02, known: true })) }];
    const sings = new Uint8Array(60 * 50).fill(1);
    check(W.keepPace(squeezed, was, 'en', sings)[0] === was[0], 'somebody sings where it was: it goes back there');
    check(W.keepPace(squeezed, was, 'en', silent)[0].words.every((x) => x.unsung), 'nobody sings there: it isn\'t sung');
    const fine = [{ words: was[0].words.map((x) => ({ ...x, known: true })) }];
    check(W.keepPace(fine, was, 'en', silent)[0] === fine[0] && W.keepPace(squeezed, [{ words: was[0].words.map((x) => ({ ...x, known: true })) }], 'en', silent)[0] === squeezed[0], 'a line at its pace, or one that was heard, stays');
    check(W.allTimes(mid, null)[0].words.every((x) => !x.unsung) && W.setWord(mid, 3, 0, 'nine').lines[3].words[0].unsung === true, 'unsung words give no time to others, and stay unsung when changed');
  });
  if (W) section('Syllables on the voice', (check) => {
    const line = (list, known = true) => [{ words: list.map(([text, start, end]) => ({ text, start, end, ...(known ? { known } : {}) })) }], times = (l) => l.flatMap((q) => q.words).map((w) => w.at.map((t) => t.toFixed(2)).join('+')).join(' ');
    const attacks = [[9.6, 0.3], [10.08, 1], [10.3, 1.2], [10.62, 1], [11.1, 0.2], [11.45, 1.1], [12, 1]];
    const fit = W.fitWords(line([['sole', 10, 10.5], ['mio', 10.7, 11], ['va', 11.4, 11.9]]), attacks, 'it');
    check(times(fit) === '10.08+10.30 10.62 11.45' && fit[0].words[0].start === 10.08, `each syllable goes to its attack: ${times(fit)}`);
    check(JSON.stringify(W.fitWords(fit, attacks, 'it')) === JSON.stringify(fit), 'a second time changes nothing');
    check(times(W.fitWords(line([['va', 10, 10.2], ['va', 10.2, 10.4]]), [[10.1, 1]], 'it')).split(' ').every((t, i, a) => !i || t > a[0]), 'two words never share an attack');
    check(W.fitWords(line([['va', 10, 10.2]]), [], 'it')[0].words[0].at === undefined && times(W.fitWords(line([['va', 10, 10.2]]), [[14, 2]], 'it')) === '10.00', 'no attack near: it stays');
    // A long word: its last syllable is the held one, so a chord on it stands inside the word.
    const quick = Array.from({ length: 8 }, (_, i) => ['la', 10 + i * 0.25, 10.2 + i * 0.25]), held = W.fitWords(line([...quick, ['within', 12, 13.2]]), [[12, 1]], 'en');
    check(times(held).endsWith('12.00+12.32'), `a held word's first syllable goes at the song's pace: ${times(held)}`);
    const on = W.layWords({ lines: held, chords: [{ root: 7, type: 'maj', bass: null, start: 12.2, end: 14 }], seconds: 14, lang: 'en' })[0].words.flatMap((w) => w.chords.map((c) => `${w.text}${c.at}`)).join();
    check(on === 'within4', `the chord stands over "in": ${on}`);
    const many = W.fitWords(line(Array.from({ length: 300 }, (_, i) => ['mare', i * 0.5, i * 0.5 + 0.45]), false), Array.from({ length: 900 }, (_, i) => [i * 0.17 + 0.03, 1]), 'it').flatMap((l) => l.words).flatMap((w) => w.at);
    check(many.length === 600 && many.every((t, i) => !i || t > many[i - 1]), 'a long song keeps its order');
    const told = W.matchText('sole mio va', fit, { seconds: 20, lang: 'it' });
    check(told[0].words[0].at.join() === '10.08,10.3' && W.setWord(fit, 0, 0, 'mare').lines[0].words[0].at === undefined, 'a word keeps its syllables until it is changed');
  });
  if (Y) section('Syllables', (check) => {
    const cut = (w, l) => { const at = Y.syllables(w, l); return at.map((a, i) => w.slice(a, at[i + 1])).join('-'); };
    const want = {
      it: "a-mo-re cuo-re que-sto per-ché so-gna-re fi-glia cie-lo pas-sa-to sem-pre in-con-tra-re stel-la l'a-ni-ma guar-da pia-no ac-qua mon-do, can-ta-re, bel-lis-si-ma na-scon-de-re die-tro stra-da più po-e-ta li-ber-tà giu-sto ma-gia quel-lo lon-ta-no at-tra-ver-so ab-brac-cia-mi",
      es: 'a-mor co-ra-zón que-rer gue-rra ca-lle llu-via dí-a ma-ña-na can-ción siem-pre tam-bién no-che tie-rra a-le-grí-a vi-da pa-la-bras gui-ta-rra hoy muy a-ho-ra es-tre-lla cie-lo ins-tan-te',
      en: "love some-thing run-ning sing-ing ta-ble beau-ti-ful ra-di-o to-night hap-py walked love-ly cry-ing a-way be-gin-ning me-lo-dy let-ters through world o-ver un-der cre-ate peo-ple qui-et fire na-tion al-ways don't dreams sto-ries",
    };
    for (const [lang, list] of Object.entries(want)) for (const w of list.split(' ')) { const got = cut(w.replace(/-/g, ''), lang); check(got === w, `${lang}: ${got}, want ${w}`); }
    check(Y.syllables('', 'it').join() === '0' && Y.syllables('…', 'en').join() === '0' && Y.syllables('日本', 'ja').join() === '0', 'what has no syllables is one');
    check(Y.guessLang('non so che cosa sia') === 'it' && Y.guessLang('yo no sé qué es') === 'es' && Y.guessLang('I know what the night is') === 'en' && Y.guessLang('la la la la') !== 'en' && Y.guessLang('') === null, 'the language by its small words');
  });
  if (W) section('The right words pasted over the heard ones', (check) => {
    // Three verses and a chorus sung three times; the second chorus nobody heard,
    // some words are heard wrong, and lines are broken in other places.
    const verse = (n) => [`slowly number${n} walks along`, `the harbour wall at seven`], chorus = ['bring the little lantern home', 'bring it over water'];
    const sung = [...verse(1), ...chorus, ...verse(2), ...chorus, ...verse(3), ...chorus], truth = [];
    sung.forEach((l, i) => l.split(' ').forEach((text, k) => truth.push({ text, start: 10 + i * 5 + k * 0.5, line: i })));
    const heard = truth.filter((w) => w.line < 6 || w.line > 7).map(({ text, start }) => ({ text: { harbour: 'arbor', seven: 'heaven', lantern: 'atom', along: 'a' }[text] || text, start, end: start + 0.45, known: true }));
    const opts = { seconds: 80, lang: 'en' }, put = W.matchText(sung.join('\n'), [{ words: heard.slice(0, 9) }, { words: heard.slice(9) }], opts), words = put.flatMap((l) => l.words);
    const off = words.map((w, i) => Math.abs(w.start - truth[i].start));
    check(put.length === 12 && W.linesText(put) === sung.join('\n'), 'the words stay as they were written');
    check(words.every((w, i) => truth[i].line === 6 || truth[i].line === 7 || off[i] < 0.3), `heard lines stand where they are sung (worst ${Math.max(...off.filter((_, i) => truth[i].line < 6 || truth[i].line > 7)).toFixed(2)} s)`);
    check(words.every((w, i) => truth[i].line < 6 || truth[i].line > 7 || off[i] < 3), `the chorus nobody heard goes between its neighbours (worst ${Math.max(...off).toFixed(2)} s)`);
    check(words.every((w, i) => w.end >= w.start && (!i || w.start >= words[i - 1].start)), 'times always go forward');
    check(W.knownShare(put) > 0.6 && W.knownShare(put) < 0.9 && W.knownShare(W.matchText('one two', [], opts)) === 0, `how many were heard: ${W.knownShare(put).toFixed(2)}`);
    const other = W.matchText('zebra quickly jumped\nxylophone music', [{ words: heard }], opts);
    check(W.knownShare(other) < 0.3, 'the words of another song are told apart');
    // A word mended in place, then everything pasted: both lists of times count.
    const mine = W.setWord([{ words: heard.slice(0, 4) }], 0, 3, 'onwards').lines, all = W.allTimes(mine, [{ words: heard }])[0].words;
    check(all.length === heard.length && all[3].text === 'onwards' && all[3].known === true && all.every((w, i) => !i || w.start >= all[i - 1].start), `every known time once: ${all.length} of ${heard.length}`);
    const long = Array.from({ length: 160 }, (_, i) => `line ${i % 40} of a very long song`), began = Date.now();
    W.matchText(long.join('\n'), [{ words: long.flatMap((l, i) => l.split(' ').map((text, k) => ({ text, start: i * 2 + k * 0.25, end: i * 2 + k * 0.25 + 0.2 }))) }], { seconds: 330 });
    check(Date.now() - began < 4000, `a very long song takes ${Date.now() - began} ms`);
  });
  if (J) section('Project files: the song as data', (check) => {
    const C = { tonic: 0, mode: 'maj' }, song = { title: 'A song', seconds: 20, keys: [{ time: 0, key: C }, { time: 10, key: { tonic: 2, mode: 'maj' } }], shift: -2, simple: false, beats: [0.5, 1, 1.5], per: 3, speed: 2, view: 'words',
      chords: [{ start: 0, end: 4, root: 0, type: 'maj', bass: 4 }, { start: 4, end: 10, root: 9, type: 'min', bass: null, unsure: true, others: [{ root: 5, type: 'maj7', bass: null }] }, { start: 10, end: 20, root: null, type: null, bass: null }], fixed: new Set([4]), anchors: [4],
      words: [{ heading: 'Verse', words: [] }, { words: [{ text: 'hey,', start: 1, end: 1.5, known: true }, { text: '<b>you</b>', start: 2, end: 2.5 }, { text: 'too', start: 2.5, end: 2.5, unsung: true }] }], heardWords: [{ words: [{ text: 'hey', start: 1, end: 1.5, known: true }] }], heardModel: 'big', wordsLang: 'en', unread: true };
    const there = () => JSON.parse(JSON.stringify(J.songData(song))), back = J.readSong(there(), 20);
    check(!!back && JSON.stringify([back.title, back.keys, back.shift, back.beats, back.per, back.speed, back.view, back.chords, [...back.fixed], back.anchors, back.words, back.heardWords, back.heardModel, back.wordsLang, back.unread]) === JSON.stringify([song.title, song.keys, song.shift, song.beats, song.per, song.speed, song.view, song.chords, [4], song.anchors, song.words, song.heardWords, 'big', 'en', true]), 'what goes in comes back');
    const bad = (change) => { const d = there(); change(d); return J.readSong(d, 20); };
    check([null, {}, { version: 1 }, [], 'x'].every((d) => J.readSong(d, 20) === null), 'not a song');
    check(bad((d) => { d.version = 2; }) === null && bad((d) => { d.chords[0].root = 12; }) === null && bad((d) => { d.chords[1].type = 'toString'; }) === null && bad((d) => { d.chords[1].start = 'a'; }) === null && bad((d) => { d.chords[1].start = 2; }) === null && bad((d) => { d.chords[2].end = 99; }) === null, 'chords that make no sense are refused');
    const odd = bad((d) => { d.shift = 99; d.per = 7; d.speed = 0; d.beats = [1, 'x', 0.5, null, 3]; d.words[1].words.push([{}, 1, 2], ['late', 3, 999], ['a b', 3, 4]); d.title = 5; d.wordsLang = '<i>'; d.keys[1].key = { tonic: 2, mode: 'maj', evil: 1 }; });
    check(odd.shift === 0 && odd.per === null && odd.speed === 1 && odd.beats.join() === '1' + ',3' && odd.words[1].words.length === 3 && odd.title === '5' && odd.wordsLang === null && Object.keys(odd.keys[1].key).length === 2, `odd values are left out: ${JSON.stringify(odd.beats)}`);
  });
  if (P) section('PDFs', (check) => {
    const str = (bytes) => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return s; };
    const sound = (bytes, what) => { // every object is where the list at the end says it is
      const s = str(bytes), at = Number(/startxref\n(\d+)/.exec(s)[1]), list = s.slice(at).match(/\d{10} 00000 n /g) || [];
      check(s.startsWith('%PDF-1.4') && s.slice(at, at + 4) === 'xref' && list.length > 6 && list.every((l, i) => s.slice(Number(l.slice(0, 10))).startsWith(`${i + 1} 0 obj`)), `${what}: the file is sound`);
      check([...s.matchAll(/\/Length (\d+) >>\nstream\n/g)].every((m) => s.slice(m.index + m[0].length + Number(m[1])).startsWith('\nendstream')), `${what}: the lengths are right`);
      return s;
    };
    const hex = (t) => `<${[...t].map((c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('')}>`;
    const chords = [], names = ['C', 'Am7', 'F♯m7♭5', 'G/B'];
    const any = (i) => Math.floor(((i * i + 1) * 0.6180339 % 1) * 4), called = (i) => names[any(i)]; // no row comes again
    for (let i = 0; i < 120; i++) chords.push({ root: i % 12, type: 'maj', bass: null, start: i * 2, end: i * 2 + 2 });
    const chart = B.layOut({ chords, beats: Array.from({ length: 480 }, (_, i) => i * 0.5), seconds: 240 });
    const bars = sound(P.barsPdf({ title: 'Canción (nº 1) \\ 日本', facts: ['Key: C major', '120 BPM'], chart, name: called }), 'bars');
    check((bars.match(/\/Type \/Page /g) || []).length === 2, `120 bars take ${(bars.match(/\/Type \/Page /g) || []).length} pages`);
    check((bars.match(new RegExp(`3 Tr [\\d.]+ Tz [^<]*${hex('#')} Tj 0 Tr`, 'g')) || []).length === chords.filter((c, i) => any(i) === 2).length, 'a copied sharp is a #');
    check(['1 / 2', '2 / 2'].every((n) => bars.includes(hex(n))) && bars.split(hex('Key: C major')).length === 2, 'every page says which it is, the later ones the key');
    const lengthy = str(P.barsPdf({ title: 'A very long name for a song '.repeat(5).trim(), facts: ['Key: C major, then D major from 1:00'.repeat(4)], chart, name: () => 'C' }));
    const right = [...lengthy.matchAll(/\/F(\d) ([\d.]+) Tf [\d.]+ g ([\d.]+) [\d.]+ Td <([0-9a-f]*)>/g)].map((m) => Number(m[3]) + P.createPdf('w').width(m[4].replace(/../g, (h) => String.fromCharCode(parseInt(h, 16))), { size: Number(m[2]), bold: m[1] === '2' }));
    check(Math.max(...right) <= P.WIDTH - 47, `a long title stays on the page: ${Math.round(Math.max(...right))}`);
    check(bars.includes(hex('Am7')) && bars.includes(hex('G/B')) && bars.includes(hex('m7')), 'the chord names are there');
    const lines = W.matchText(Array.from({ length: 70 }, (_, i) => `Esta línea número ${i} es larga, così lunga che non sta in una riga sola del foglio davvero`).join('\n'), [], { seconds: 240 });
    const words = sound(P.wordsPdf({ title: 'x', rows: W.layWords({ lines, chords, seconds: 240 }), name: called }), 'words');
    const doc = P.createPdf('w'), ends = [...words.matchAll(/\/F1 ([\d.]+) Tf 0.12 g ([\d.]+) [\d.]+ Td <([0-9a-f]*)>/g)].map((m) => Number(m[2]) + doc.width(m[3].replace(/../g, (h) => String.fromCharCode(parseInt(h, 16))), { size: Number(m[1]) }));
    check(ends.length > 500 && Math.max(...ends) <= P.WIDTH - 47 && Math.max(...ends) > P.WIDTH - 130, `the longest line ends at ${Math.round(Math.max(...ends))}`);
    // A chord over the second syllable begins where that syllable does.
    const one = str(P.wordsPdf({ title: 'x', rows: [{ words: [{ text: 'amore', chords: [{ i: 0, at: 1 }] }] }], name: () => 'Do' }));
    const x = (t) => Number(new RegExp(` ([\\d.]+) [\\d.]+ Td ${hex(t)}`).exec(one)[1]);
    check(x('a') === 48 && x('Do') === x('more') && Math.abs(x('more') - 48 - doc.width('a', { size: 16 })) < 0.02, `over its syllable: ${x('Do')}, ${x('more')}`);
    const short = W.matchText(Array.from({ length: 36 }, () => 'riga breve').join('\n'), [], { seconds: 240 });
    const columns = str(P.wordsPdf({ title: 'x', rows: W.layWords({ lines: short, chords, seconds: 240 }), name: called }));
    check((columns.match(/\/Type \/Page /g) || []).length === 1 && / 30\d[\d.]* [\d.]+ Td/.test(columns), 'short lines share the page in two columns');
    const both = sound(P.barsPdf({ title: 'x', chart, name: called, rows: W.layWords({ lines: short, chords, seconds: 240 }) }), 'bars, then words');
    check((both.match(/\/Type \/Page /g) || []).length === 3 + (columns.match(/\/Type \/Page /g) || []).length - 1 && both.includes(hex('riga')), 'the words come after the bars');
    const low = [...words.matchAll(/ ([\d.]+) Td/g)].map((m) => Number(m[1]));
    check(Math.min(...low) >= 25 && Math.max(...low) < 842, 'nothing outside the page');
    const sizes = [words, columns].flatMap((s) => [...s.matchAll(/\/F1 ([\d.]+) Tf 0.12 g/g)].map((m) => Number(m[1])));
    check(Math.min(...sizes) >= 13, `words big enough for a music stand: ${Math.min(...sizes)}`);
    const folds = (t) => JSON.stringify(P.foldRows([...t]).map((f) => [f.from, f.rows, f.times]));
    check(folds('aaab') === '[[0,1,3],[3,1,1]]' && folds('ababcab') === '[[0,2,2],[4,1,1],[5,1,1],[6,1,1]]' && folds('') === '[]' && folds('xabcdabcdx') === '[[0,1,1],[1,4,2],[9,1,1]]', `rows that come again are written once ${folds('ababcab')}`);
    const again = str(P.barsPdf({ title: 'x', chart, name: (i) => names[i % 4] }));
    check(again.split(hex('G/B')).length === 2 && again.includes(hex('×30')), 'the same four bars thirty times: one row, ×30');
    const turned = str(P.barsPdf({ title: 'x', chart, name: (i) => names[i % 4], keys: new Map([[60, 'Key: D']]) }));
    check(turned.split(hex('G/B')).length >= 3 && turned.includes(hex('Key: D')) && turned.includes(hex('×15')), 'a new key is never folded away');
  });
  return rows;
}
