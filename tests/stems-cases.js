/* tests/stems-cases.js: checks of the vocals splitter's sums (shared/stems-rules.js),
 * run by tests/stems.html and tests/tools/run-stems-test.js (jsc). */
export function checkStems(R) {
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
  return rows;
}
