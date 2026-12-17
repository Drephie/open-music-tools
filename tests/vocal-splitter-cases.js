/* tests/vocal-splitter-cases.js: checks of the Vocal Splitter's rules
 * (vocal-splitter/rules.js), run by tests/vocal-splitter.html and
 * tests/tools/run-vocal-splitter-test.js (jsc). */
export function checkSplitter(R) {
  const rows = [];
  const section = (name, body) => {
    const row = { name, checked: 0, failed: 0, notes: [] };
    body((ok, note) => { row.checked++; if (!ok) { row.failed++; row.notes.push(note); } });
    rows.push(row);
  };
  section('File names', (check) => {
    for (const [args, want] of [
      [['My Song.mp3', 'voice', 'mp3'], 'My Song_Voice.mp3'],
      [['My Song.mp3', 'music', 'wav'], 'My Song_Instrumental.wav'],
      [['live 2.0 take.m4a', 'mix', 'mp3'], 'live 2.0 take_Mix.mp3'],
      [['Perché no', 'voice', 'mp3'], 'Perché no_Voice.mp3'],
      [['.mp3', 'music', 'mp3'], 'song_Instrumental.mp3'],
      [[undefined, 'mix', 'wav'], 'song_Mix.wav'],
    ]) { const got = R.partName(...args); check(got === want, `${args}: ${got}, want ${want}`); }
  });
  section('The rate a song is opened at', (check) => {
    for (const [rate, want] of [[44100, 44100], [48000, 48000], [96000, 48000], [192000, 48000], [88200, 44100], [22050, 44100], [32000, 44100], [24000, 44100]]) {
      const got = R.openRate({ sampleRate: rate }); check(got === want, `${rate}: ${got}, want ${want}`);
    }
    check(R.openRate(null) === 44100, 'a file nothing is known about');
  });
  section('Volumes', (check) => {
    check(R.gainOf(0) === 0 && R.gainOf(100) === 1 && R.gainOf(50) === 0.25, 'silent, full, half way');
    check(R.gainOf(-5) === 0 && R.gainOf(140) === 1 && R.gainOf('x') === 0, 'out of range');
    let last = -1; for (let n = 0; n <= 100; n++) { const g = R.gainOf(n); check(g > last, `${n} is not louder than ${n - 1}`); last = g; }
  });
  section('The wave that is drawn', (check) => {
    const loud = Float32Array.from({ length: 4000 }, (_, i) => (i < 1000 ? 0 : i < 2000 ? 0.1 : 0.4) * (i % 2 ? 1 : -1));
    const got = [...R.shape([loud, loud], 4)].map((v) => v.toFixed(2)).join(' ');
    check(got === '0.00 0.25 1.00 1.00', got);
    check(R.shape([new Float32Array(50)], 4).every((v) => v === 0), 'silence is flat');
    check(R.shape([new Float32Array(3).fill(0.5)], 8).every((v) => v >= 0 && v <= 1), 'a sound shorter than the wave');
  });
  section('Adding the parts, and never too loud', (check) => {
    const x = (...n) => new Float32Array(n), near = (a, b) => Math.abs(a - b) < 1e-6;
    const voice = [x(0.5, -0.9, 0, 0.2), x(0.1, 0.1, 0.1, 0.1)], music = [x(0.5, -0.9, 0.25, -0.2), x(0, 0, 0, -1.5)];
    const both = [{ channels: voice, gain: 1 }, { channels: music, gain: 1 }];
    check(near(R.loudest(both), 1.8), `both: ${R.loudest(both)}`);
    check(near(R.loudest([{ channels: music, gain: 0.5 }]), 0.75), 'one, on the right side, turned down');
    check(near(R.loudest([{ channels: voice, gain: 0 }, { channels: music, gain: 1 }]), 1.5), 'a silent part does not count');
    check(R.loudest([{ channels: voice, gain: 0 }]) === 0, 'nothing heard');
    check(R.scaleFor(0.5) === 1 && R.scaleFor(R.TOP) === 1 && near(R.scaleFor(1.96), 0.5), 'turned down only when needed');
    const [l, r] = R.slice(both, 0.5, 1, 4);
    check(l.length === 3 && near(l[0], -0.9) && near(l[1], 0.125) && near(l[2], 0) && near(r[2], -0.7), `${[...l]} | ${[...r]}`);
    const scale = R.scaleFor(R.loudest(both)), [a] = R.slice(both, scale, 0, 4);
    check(Math.max(...a.map(Math.abs)) <= R.TOP + 1e-6, 'the loudest stays under the top');
  });
  return rows;
}
