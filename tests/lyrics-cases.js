/* Checks of shared/lyrics-rules.js, with made-up sound and words. Used by
 * tests/lyrics.html and tests/tools/run-lyrics-test.js. */

// How two lists of words differ: { wer: share of wrong, missing or extra words, hits: [[i, j], ...] the right ones }.
export function compareWords(truth, heard) {
  const n = truth.length, m = heard.length, W = m + 1, d = new Uint16Array((n + 1) * W);
  for (let i = 0; i <= n; i++) d[i * W] = i;
  for (let j = 0; j <= m; j++) d[j] = j;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) d[i * W + j] = Math.min(d[(i - 1) * W + j] + 1, d[i * W + j - 1] + 1, d[(i - 1) * W + j - 1] + (truth[i - 1] === heard[j - 1] ? 0 : 1));
  const hits = [];
  for (let i = n, j = m; i && j;) {
    const same = truth[i - 1] === heard[j - 1];
    if (d[i * W + j] === d[(i - 1) * W + j - 1] + (same ? 0 : 1)) { i--; j--; if (same) hits.unshift([i, j]); } else if (d[i * W + j] === d[(i - 1) * W + j] + 1) i--; else j--;
  }
  return { wer: n ? d[n * W + m] / n : 0, hits };
}
export const plainWord = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}']/gu, '').replace(/^'+|'+$/g, '');

// The checks that wait for answers come last: await each of out.later.
export function checkLyrics(L) {
  const out = [], shares = [];
  const section = (name, run) => {
    const row = { name, checked: 0, failed: 0, notes: [] };
    run((ok, note) => { row.checked++; if (!ok) { row.failed++; if (row.notes.length < 6) row.notes.push(note); } });
    out.push(row);
  };
  const hum = (seconds, parts) => { const x = new Float32Array(seconds * L.RATE); for (const [a, b, v = 0.2] of parts) for (let i = Math.round(a * L.RATE); i < b * L.RATE; i++) x[i] = v * Math.sin(i * 0.1); return x; };

  section('Where somebody sings', (check) => {
    check(L.findSinging(new Float32Array(L.RATE * 5)).pieces.length === 0, 'silence is sung');
    check(L.findSinging(hum(20, [[0, 20, 0.002]])).pieces.length === 0, 'what is left of the instruments is sung');
    check(L.findSinging(new Float32Array(0)).pieces.length === 0, 'an empty song is sung');
    const { pieces, voiced } = L.findSinging(hum(60, [[5, 8], [9, 12], [30, 33]]));
    check(pieces.length === 2 && Math.abs(pieces[0][0] - 4.8) < 0.1 && Math.abs(pieces[0][1] - 12.3) < 0.1 && Math.abs(pieces[1][0] - 29.8) < 0.1, `pieces ${JSON.stringify(pieces)}`);
    check(Math.abs(voiced(7, 8.9) - 8) < 0.05, `the voice stops at ${voiced(7, 8.9)}`);
    const long = L.findSinging(hum(100, [[1, 99]])).pieces;
    check(long.length >= 4 && long.every(([a, b]) => b - a <= 28.6) && long[0][0] < 1 && long[long.length - 1][1] > 98.9, `a long note ${JSON.stringify(long)}`);
  });
  section('The sound as the model wants it', (check) => {
    const tone = new Float32Array(L.RATE * 2).map((_, i) => 0.5 * Math.sin(2 * Math.PI * 1000 * i / L.RATE)), mel = L.toMel(tone);
    let top = 0; for (let m = 0; m < 80; m++) if (mel[m * 3000 + 100] > mel[top * 3000 + 100]) top = m;
    check(mel.length === 240000 && top >= 24 && top <= 28, `1000 Hz is in band ${top}`);
    const loudest = mel.reduce((a, b) => Math.max(a, b), -9), quietest = mel.reduce((a, b) => Math.min(a, b), 9);
    check(Math.abs(loudest - quietest - 2) < 1e-4, `the picture spans ${loudest - quietest}, not 2`);
    check(Math.abs(L.toMel(new Float32Array(160))[5] + 1.5) < 1e-6, 'silence is not -1.5');
  });
  section('Tokens into words', (check) => {
    const words = L.joinTokens(['Hel', 'lo', ',', 'Ġit', "'s", 'Ġcos', 'ÃŃ', 'Ġ', 'âĻª', 'ĠseÃ±', 'or'], [1, 1.1, 1.3, 2, 2.1, 3, 3.1, 3.4, 3.5, 4, 4.2, 5]);
    check(words.map((w) => w.text).join('|') === "Hello,|it's|cosí♪|señor", words.map((w) => w.text).join('|'));
    check(words[0].start === 1 && words[0].end === 2 && words[3].start === 4 && words[3].end === 5, 'wrong times');
    check(L.loopLength([1, 2, 3, 1, 2, 3]) === 0 && L.loopLength([9, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2]) === 2 && L.loopLength([5, 5, 5, 5, 5, 5]) === 1, 'loops');
  });
  section('When each word is sung', (check) => {
    const at = [10, 25, 60, 100, 130], frames = 160;
    const rows = at.map((c, i) => [0, 1].map((h) => new Float32Array(frames).map((_, j) => Math.exp(-(((j - c - 4) / 6) ** 2)) + 0.01 * ((i * 7 + j * 13 + h) % 5))));
    const got = L.wordStarts(rows, frames).starts;
    check(got.every((f, i) => i === 0 || (f >= got[i - 1] && Math.abs(f - at[i]) <= 18)), `starts ${got}`);
    // Four words after a wait of two seconds; the first one also looks at the very beginning.
    const bump = (j, c, w = 4) => Math.exp(-(((j - c) / w) ** 2)), sung = [124, 150, 170, 190], N = 220, list = ['This', 'Ġis', 'Ġmade', 'Ġup'];
    const wait = [...sung, 212].map((c, i) => [new Float32Array(N).map((_, j) => bump(j, c) + (i ? 0 : 1.5 * bump(j, 3)) + 0.01 * ((i * 7 + j * 13) % 5))]);
    const path = L.wordStarts(wait, N), fixed = L.afterGaps(list, path, N, (f) => f < 12 || f >= 118, 7);
    check(path.starts[0] < 10 && fixed[0] >= 105 && fixed[0] <= 126, `the first word after a wait starts at ${fixed[0]} (before: ${path.starts[0]})`);
    check(fixed.slice(1).join() === path.starts.slice(1).join(), 'the others stay');
    const middle = L.afterGaps(['Ġa', 'Ġb', 'Ġc'], { starts: [0, 20, 140, 160], map: Float32Array.from({ length: 4 * N }, (_, q) => { const i = Math.floor(q / N), j = q % N; return bump(j, [5, 125, 145, 165][i]); }) }, N, () => true, 7);
    check(middle[0] === 0 && middle[1] >= 115 && middle[1] <= 125 && middle[2] === 140, `a word in the middle ${middle}`);
  });
  section('Where the voice attacks', (check) => {
    const x = new Float32Array(L.RATE * 6);
    for (const [at, f] of [[1, 300], [1.5, 420], [2.4, 350], [4, 500]]) for (let i = 0; i < L.RATE * 0.4; i++) { const t = i / L.RATE; x[Math.round(at * L.RATE) + i] += 0.3 * Math.min(1, t / 0.01) * Math.exp(-16 * t) * (Math.sin(2 * Math.PI * f * t) + 0.5 * Math.sin(4 * Math.PI * f * t)); }
    const got = L.pickAttacks(L.attackCurve(L.toMel(x), 600)).filter((a) => a[1] > 0.6);
    check(got.length === 4 && [1, 1.5, 2.4, 4].every((t, i) => Math.abs(got[i][0] - t) < 0.04), `attacks at ${got.map((a) => a[0])}`);
    check(L.pickAttacks(L.attackCurve(L.toMel(new Float32Array(L.RATE)), 100)).length === 0, 'silence has none');
  });
  section('Written words as the model writes', (check) => {
    const ids = new Map(['Ġ', 'l', 'o', 'v', 'e', 'Ġlov', 'Ġlove', 'r', 'Ã', '¨', 'Ã¨', 'Ġc'].map((t, i) => [t, i]));
    check(L.toTokens('lover', ids).join() === '6,7' && L.toTokens('cè', ids).join() === '11,10' && L.toTokens('x', ids).join() === '0', `${L.toTokens('lover', ids)} | ${L.toTokens('cè', ids)}`);
  });
  shares.push(async () => {
    const row = { name: 'Which words are sung in which piece', checked: 0, failed: 0, notes: [] }, check = (ok, note) => { row.checked++; if (!ok) { row.failed++; row.notes.push(note); } };
    // Three pieces; the rough times put a line on the wrong side, the model knows better.
    const sung = [8, 20, 24], words = Array.from({ length: 24 }, (_, i) => ({ start: i < 12 ? 1 + i * 0.6 : 12 + (i - 12) * 0.8, known: i === 1 || i === 22 })), starts = [0, 8, 20];
    const look = async (k, from, to) => { const said = [0], stops = []; for (let i = from; i <= to; i++) { if (i < to) said.push(said[i - from] - (i >= starts[k] && i < sung[k] ? 0.5 : 6)); stops.push(i === sung[k] ? -0.2 : -5); } return { said, stops, looks: k }; };
    const got = await L.shareOut({ pieces: [[0, 8], [9, 18], [19, 25]], words, lines: [4, 4, 4, 4, 4, 4], look });
    check(got && got.map((p) => `${p.from}-${p.to}`).join() === '0-8,8-20,20-24', `shared out: ${got && got.map((p) => `${p.from}-${p.to}`)}`);
    const one = await L.shareOut({ pieces: [[0, 8]], words: words.slice(0, 5), lines: [5], look: async () => ({ said: [0, -1, -2, -3, -4, -5], stops: [0, 0, 0, 0, 0, 0], looks: 1 }) });
    check(one.length === 1 && one[0].to === 5, 'one piece has them all');
    const none = await L.shareOut({ pieces: [[0, 8]], words, lines: [24], look: async () => ({ said: [0], stops: [0] }) });
    check(none === null, 'no way through is told');
    return row;
  });
  section('Words into lines', (check) => {
    const say = (text, start, each = 0.4, gaps = {}) => text.split(' ').map((w, i) => { const s = start + i * each + (gaps[i] || 0); return { text: w, start: s, end: s + 0.35 }; });
    const show = (lines) => lines.map((l) => l.words.map((w) => w.text).join(' ')).join(' / ');
    check(show(L.toLines([...say('one two three', 0), ...say('four five', 3)])) === 'one two three / four five', 'a breath');
    check(show(L.toLines(say('Here I go again. And here I stay,', 0))) === 'Here I go again / And here I stay', show(L.toLines(say('Here I go again. And here I stay,', 0))));
    const long = L.toLines(say('a b c d e f g h i j k l m n o p q r s t', 0));
    check(long.every((l) => l.words.length <= 11) && long.flatMap((l) => l.words).length === 20, show(long));
    check(L.toLines([]).length === 0, 'no words');
  });
  out.later = shares;
  return out;
}
