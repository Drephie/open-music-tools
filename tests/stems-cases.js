/* tests/stems-cases.js: checks of the vocals splitter's sums (shared/stems-rules.js),
 * run and the levels of the two parts (shared/stems-levels.js), run by tests/stems.html
 * and tests/tools/run-stems-test.js (jsc). */
// [note, moment, the voice's level, the music's], from tests/tools/learn-levels.py check
const LEVELS_IN_PYTHON = {
  quick: [[5, 0, 0.9994, 0.9914], [60, 100, 1.3794, 1.0153], [300, 174, 2.7254, 1.0180], [900, 347, 1.2322, 1.1002]],
  best: [[5, 0, 1.0074, 0.9970], [60, 100, 1.5419, 1.0001], [300, 345, 1.4209, 1.0389], [900, 689, 1.0525, 1.0578]],
};

export function checkStems(R, L, LEVELS) {
  const rows = [];
  const section = (name, body) => {
    const row = { name, checked: 0, failed: 0, notes: [] };
    body((ok, note) => { row.checked++; if (!ok) { row.failed++; row.notes.push(note); } });
    rows.push(row);
  };
  const { RATE, PIECE, BINS, FRAMES } = R, size = BINS * FRAMES;
  const tone = (n, hz, rate = RATE, level = 0.5) => Float32Array.from({ length: n }, (_, i) => level * Math.sin(2 * Math.PI * hz * i / rate));
  const worst = (a, b, from = 0, to = a.length) => { let w = 0; for (let i = from; i < to; i++) w = Math.max(w, Math.abs(a[i] - b[i])); return w; };

  section('Into the model and back', (check) => {
    let seed = 7;
    const noise = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
    const left = tone(PIECE, 440), right = Float32Array.from({ length: PIECE }, noise);
    const spec = R.toSpectrum(left, right);
    check(spec.length === 4 * size, 'size');
    // One number checked against the plain formula: note bin 41 (441 Hz) in a frame in the middle.
    const f = 170, b = 41, at = f * 1024 - 3072;
    let re = 0, im = 0;
    for (let i = 0; i < 4096; i++) { const w = 0.5 * (1 - Math.cos(2 * Math.PI * (i + 1) / 4097)); re += left[at + i] * w * Math.cos(2 * Math.PI * b * i / 4096); im -= left[at + i] * w * Math.sin(2 * Math.PI * b * i / 4096); }
    check(Math.abs(spec[b * FRAMES + f] - re) < 0.01 && Math.abs(spec[size + b * FRAMES + f] - im) < 0.01, 'the left channel\'s spectrum');
    let quiet = 0; for (let k = 0; k < FRAMES; k++) quiet = Math.max(quiet, Math.abs(spec[300 * FRAMES + k]));
    check(quiet < 5, 'the right channel leaks into the left');
    const keep = new Float32Array(4 * size); keep.fill(1, 0, size); keep.fill(1, 2 * size, 3 * size);
    const [l, r] = R.toSound(spec, keep);
    check(worst(l, left) < 2e-3, `left comes back (${worst(l, left)})`);
    // Noise loses only its very highest step (22050 Hz), which the model doesn't take.
    check(worst(r, right, 4096, PIECE - 4096) < 0.02, `right comes back (${worst(r, right, 4096, PIECE - 4096)})`);
    // Only the right kept, turned a quarter: the left is silent, the right is shifted by 90 degrees.
    const turn = new Float32Array(4 * size); turn.fill(1, 3 * size);
    const s2 = R.toSpectrum(right, left), [l2, r2] = R.toSound(s2, turn);
    check(Math.max(...l2.subarray(0, 100000)) < 1e-6, 'a mask of 0 is silence');
    const cos = Float32Array.from({ length: PIECE }, (_, i) => 0.5 * Math.cos(2 * Math.PI * 440 * i / RATE));
    check(worst(r2, cos, 8192, PIECE - 8192) < 3e-3, 'the mask turns the phase the right way');
  });

  section('The music under the voice, put back', (check) => {
    const spec = R.toSpectrum(tone(PIECE, 1000), tone(PIECE, 3000)), mask = new Float32Array(4 * size);
    check(R.refill(spec, mask).every((v) => v === 0), 'no voice: nothing is added');
    const at = (share, hz) => { mask.fill(share, 0, size); mask.fill(share, 2 * size, 3 * size); const m = R.refill(spec, mask), k = Math.round(hz * 4096 / RATE) * FRAMES + 170; return 20 * Math.log10(1 + (hz === 1000 ? m[k] : m[2 * size + k]) / (1 - share)); };
    // A voice as loud as the rest (0.5): between the table's 1.0 and 1.3 (and 1.2, 1.6 for 2000) times 0.75.
    const even = at(0.5, 1000), loud = at(0.85, 1000), high = at(0.85, 3000);
    check(even > 0.8 && even < 1.2, `a voice as loud as the music: ${even.toFixed(2)} dB`);
    check(loud > 3.2 && loud < 4.6 && high > loud && high < 5, `a much louder voice: ${loud.toFixed(2)} and, higher up, ${high.toFixed(2)} dB`);
    mask.fill(1, 0, size);
    check(R.refill(spec, mask).every((v) => Math.abs(v) < 1e-6 || v > 0) && R.refill(spec, mask).subarray(0, size).every((v) => v === 0), 'all voice: nothing to make louder');
  });

  section('Pieces of a song', (check) => {
    for (const total of [1000, PIECE, PIECE + 1, 2000000, 44100 * 240 + 77]) {
      const starts = R.pieces(total), sum = new Float32Array(total);
      for (const at of starts) { const g = R.fade(at, total); for (let i = at; i < Math.min(total, at + PIECE); i++) sum[i] += g[i - at]; }
      let off = 0; for (const v of sum) off = Math.max(off, Math.abs(v - 1));
      check(off < 1e-6, `the fades of ${total} samples add up (${off})`);
      check(starts[starts.length - 1] + PIECE >= total && (starts.length === 1 || starts[starts.length - 2] + PIECE < total), `covers ${total}, with no piece too many`);
    }
  });

  section('Another sample rate', (check) => {
    for (const [from, to] of [[48000, 44100], [44100, 48000], [96000, 44100], [22050, 44100]]) {
      for (const hz of [100, 5000, 10000]) {
        if (hz > Math.min(from, to) * 0.4) continue;
        const y = R.resample(tone(from, hz, from), from, to), want = tone(to, hz, to);
        check(y.length === to, `${from} to ${to}: length`);
        check(worst(y, want, 400, to - 400) < 1e-3, `${from} to ${to}: ${hz} Hz (${worst(y, want, 400, to - 400)})`);
      }
    }
    const high = R.resample(tone(96000, 30000, 96000), 96000, 44100);
    check(Math.max(...high.subarray(400, 40000)) < 2e-3, 'nothing too high folds back');
    const x = tone(1000, 440);
    check(R.resample(x, 44100, 44100) === x, 'the same rate changes nothing');
  });

  section('A voice kept in a project', (check) => {
    // A gliding voice over other notes, and the voice again with a wait before it.
    const n = 200000, voice = new Float32Array(n), song = new Float32Array(n);
    for (let i = 0, a = 0; i < n; i++) { a += 2 * Math.PI * (220 + 60 * Math.sin(i / 9000) + 8 * Math.sin(i / 1300)) / 44100; voice[i] = i > 40000 ? 0.2 * (Math.sin(a) + 0.5 * Math.sin(2 * a) + 0.3 * Math.sin(5 * a)) : 0; song[i] = voice[i] + 0.25 * Math.sin(i * 0.0157) + 0.2 * Math.sin(i * 0.0311) + 0.1 * Math.sin(i * 0.21); }
    const later = (d, g = 1) => Float32Array.from({ length: n }, (_, i) => (voice[i - d] || 0) * g);
    for (const [d, g] of [[0, 1], [1105, 1], [1105, 0.7], [-37, 1], [2257, 0.9]]) {
      const { lag, share } = R.findLag(song, later(d, g));
      check(lag === d && Math.abs(share * g - 1) < 0.1, `${d} samples late: ${lag}, ${share}`);
    }
    let seed = 3;
    const other = Float32Array.from({ length: n }, () => ((seed = seed * 16807 % 2147483647) / 2147483647 - 0.5) * 0.5);
    check(Math.abs(R.findLag(song, other).share) < 0.2, 'another song is not taken for this one');
    check(R.findLag(song, new Float32Array(n)).share === null, 'silence has no place');
    check(R.findLag(song.subarray(0, 3000), later(0).subarray(0, 3000)).share === null, 'a very short one is no trouble');
    // The mask that was used comes back from what it made.
    const left = new Float32Array(R.PIECE), right = new Float32Array(R.PIECE);
    for (let i = 0; i < R.PIECE; i++) { left[i] = song[i % n]; right[i] = song[(i + 77) % n] * 0.5; }
    const spec = R.toSpectrum(left, right), mask = R.voiceMask(spec, spec.map((v) => v * 0.6));
    let off = 0; const size = R.BINS * R.FRAMES;
    for (let k = 0; k < size; k += 11) if (spec[k] ** 2 + spec[k + size] ** 2 > 1e-3) off = Math.max(off, Math.abs(mask[k] - 0.6), Math.abs(mask[k + size]));
    check(off < 1e-3, `the mask is found again (${off})`);
    // An MP3's noise, where only the voice sings, is held back; music is not.
    const noisy = new Float32Array(4 * size), busy = new Float32Array(4 * size), sung = spec.map((v) => Math.abs(v) < 1e-3 ? 0 : v);
    for (let k = 0; k < 4 * size; k++) { noisy[k] = sung[k] * 0.97; busy[k] = sung[k] * 0.5; }
    const held = R.refill(sung, R.voiceMask(sung, noisy), true), kept = R.refill(sung, R.voiceMask(sung, busy), true), plain = R.refill(sung, R.voiceMask(sung, busy));
    const rest = (add, share) => { let e = 0, p = 1e-9; for (let k = 0; k < size; k++) { const g = sung[k] ** 2 + sung[k + size] ** 2; e += g * (share + add[k]) ** 2; p += g; } return e / p; };
    check(rest(held, 0.03) < 1e-4, `the noise goes (${rest(held, 0.03)})`);
    check(Math.abs(rest(kept, 0.5) / rest(plain, 0.5) - 1) < 0.03, 'the music stays');
  });

  section('The better model\'s spectrum, and back', (check) => {
    const best = R.SHAPES.best, part = best.bins * best.frames, left = tone(PIECE, 440), right = tone(PIECE, 3000);
    const spec = R.toSpectrum(left, right, best), keep = new Float32Array(4 * part);
    check(spec.length === 4 * part, 'size');
    const f = 300, b = 20, at = f * 512 - 1024;
    let re = 0, im = 0;
    for (let i = 0; i < 2048; i++) { const w = 0.5 * (1 - Math.cos(2 * Math.PI * i / 2048)); re += left[at + i] * w * Math.cos(2 * Math.PI * b * i / 2048); im -= left[at + i] * w * Math.sin(2 * Math.PI * b * i / 2048); }
    check(Math.abs(spec[b * best.frames + f] - re) < 0.01 && Math.abs(spec[part + b * best.frames + f] - im) < 0.01, 'the left channel\'s spectrum');
    keep.fill(1, 0, part); keep.fill(1, 2 * part, 3 * part);
    const [l, r] = R.toSound(spec, keep, best);
    check(worst(l, left, 8, PIECE - 8) < 1e-3 && worst(r, right, 8, PIECE - 8) < 1e-3, `both come back (${worst(l, left, 8, PIECE - 8)}, ${worst(r, right, 8, PIECE - 8)})`);
  });

  section('The levels of the two parts', (check) => {
    for (const [name, want] of Object.entries(LEVELS_IN_PYTHON)) {
      const shape = R.SHAPES[name], { bins, frames } = shape, part = bins * frames, net = L.readLevels(LEVELS[name]);
      // A made-up sound, the same as in tests/tools/learn-levels.py.
      const spec = new Float32Array(4 * part), mask = new Float32Array(4 * part);
      for (let c = 0; c < 4; c++) for (let b = 0; b < bins; b++) for (let f = 0; f < frames; f++) {
        const k = c * part + b * frames + f;
        spec[k] = 40 / (1 + b / 30) * Math.sin(b * 0.7 + f * 0.13 + c) * (1 + Math.sin(f * 0.05));
        mask[k] = c % 2 ? 0 : 0.5 + 0.45 * Math.sin(b * 0.02 + f * 0.03);
      }
      const { voice, more } = L.setLevels(spec, mask, shape, net);
      want.forEach(([b, f, gv, gm]) => {
        const k = b * frames + f, v = voice[k] / mask[k], m = (1 - voice[k] + more[k]) / (1 - mask[k]);
        check(Math.abs(v - gv) < 2e-3 && Math.abs(m - gm) < 2e-3, `${name}, note ${b}, moment ${f}: ${v.toFixed(4)} and ${m.toFixed(4)}, in Python ${gv} and ${gm}`);
      });
      // No sound: nothing breaks.
      const none = L.setLevels(new Float32Array(4 * part), mask, shape, net);
      check(none.voice.every(Number.isFinite) && none.more.every(Number.isFinite), `${name}: silence`);
    }
  });
  return rows;
}
