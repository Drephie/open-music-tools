/* tests/karaoke-maker-cases.js: the Karaoke Maker's rules (karaoke-maker/rules.js), checked
 * by tests/karaoke-maker.html and tests/tools/run-karaoke-maker-test.js. The words are made up.
 *   checkKaraoke(rules, project) -> [{ section, checked, failed, examples }]
 */
const line = (...words) => ({ words: words.map(([text, start, end, more]) => ({ text, start, end, ...more })) });
const SONG = () => [
  line(['Paper', 10, 10.6, { known: true }], ['boats', 10.7, 11.2, { known: true }], ['are', 11.3, 11.5, { known: true }], ['sailing', 12.5, 13.5, { known: true, at: [12.5, 12.8] }]),
  line(['Down', 14, 14.4, { known: true }], ['the', 14.4, 14.6], ['rainy', 14.6, 15.2], ['street', 15.2, 16]),
  line(['Left', 16, 16, { unsung: true }], ['out', 16, 16, { unsung: true }]),
  line(['Home', 24, 25, { known: true }]),
];
const texts = (lines) => lines.map((l) => l.words.map((w) => w.text).join(' '));
const inOrder = (lines) => { const all = lines.flatMap((l) => l.words); return all.every((w, i) => w.end >= w.start && (!i || w.start >= all[i - 1].start) && (!i || w.unsung || all[i - 1].unsung || w.start >= all[i - 1].end - 1e-9)); };

export function checkKaraoke(rules, project) {
  const { sungRows, stageAt, lineFrom, litPart, playSpan, setLine, splitLine, joinLine, withoutHeadings, songFile, readSongFile, KIND } = rules, out = [];
  const section = (name, run) => {
    const row = { section: name, checked: 0, failed: 0, examples: [] };
    run((what, ok, more = '') => { row.checked++; if (!ok) { row.failed++; if (row.examples.length < 6) row.examples.push(`${what} ${more === '' ? '' : JSON.stringify(more)}`); } });
    out.push(row);
  };

  section('Which line is on', (check) => {
    const rows = sungRows(SONG());
    check('a line the recording leaves out is not sung', rows.map((r) => r.line).join() === '0,1,3', rows);
    check('no words: no line', stageAt([], 5).row === -1);
    check('the first line from the start', stageAt(rows, 0).row === 0);
    check('the next line comes after the last word and before the first', stageAt(rows, 13.4).row === 0 && stageAt(rows, 13.9).row === 1, [stageAt(rows, 13.4), stageAt(rows, 13.9)]);
    check('after a silence it comes a second after the last word', stageAt(rows, 16.9).row === 1 && stageAt(rows, 17.1).row === 2);
    check('it stays on the last line', stageAt(rows, 500).row === 2);
    let last = 0, back = 0;
    for (let t = 0; t < 40; t += 0.05) { const { row } = stageAt(rows, t); if (row < last) back++; last = row; }
    check('never a line back while time goes on', back === 0, back);
    check('going to a line: it is on, and not sung yet', rows.every((r, i) => stageAt(rows, lineFrom(rows, i)).row === i && lineFrom(rows, i) <= r.start), rows.map((r, i) => lineFrom(rows, i)));
    check('a line is on while it is sung', rows.every((r, i) => stageAt(rows, r.start).row === i && stageAt(rows, r.end - 0.01).row === i));
  });

  section('The three dots', (check) => {
    const rows = sungRows(SONG()), dots = (t) => stageAt(rows, t).dots;
    check('three while it is far', dots(0) === 3 && dots(6.9) === 3);
    check('then one less each second', [7.5, 8.5, 9.5].map(dots).join() === '3,2,1', [7.5, 8.5, 9.5].map(dots));
    check('none once it is sung', dots(10) === 0 && dots(12) === 0);
    check('none between two lines close together', dots(13.8) === 0);
    check('again after a silence inside the song', dots(18) === 3 && dots(23.5) === 1 && dots(24) === 0);
    check('none before a song that starts at once', stageAt([{ start: 2, end: 3, words: [] }], 0).dots === 0);
  });

  section('How much of a word is lit', (check) => {
    const [first] = SONG(), long = first.words[3], short = first.words[1];
    check('nothing before, all after', litPart(long, 12, 'en') === 0 && litPart(long, 14, 'en') === 1);
    check('half of a word of one syllable, half way', Math.abs(litPart(short, 10.95, 'en') - 0.5) < 0.01, litPart(short, 10.95, 'en'));
    check('its first syllable is full when the second begins', Math.abs(litPart(long, 12.8, 'en') - 4 / 7) < 0.15, litPart(long, 12.8, 'en'));
    let before = 0, bad = 0;
    for (let t = 12.4; t < 13.7; t += 0.01) { const now = litPart(long, t, 'en'); if (now < before - 1e-9 || now > 1) bad++; before = now; }
    check('only ever more, never over 1', bad === 0, bad);
    check('a word with no time is never lit', litPart({ text: 'x', start: 1, end: 1, unsung: true }, 5, 'en') === 0);
    check('a word without length is lit at once', litPart({ text: 'x', start: 1, end: 1 }, 1.01, 'en') === 1);
  });

  section('Hearing one line', (check) => {
    const lines = SONG();
    check('a little before and after', playSpan(lines[1], 30).map((x) => x.toFixed(1)).join() === '13.6,16.4', playSpan(lines[1], 30));
    check('never outside the song', playSpan(line(['a', 0.1, 1]), 1.2).join() === '0,1.2');
  });

  section('Writing a line again', (check) => {
    const lines = SONG(), same = setLine(lines, 0, ' Paper  boats are sailing ', 'en');
    check('nothing changed: the same lines', same === lines);
    const one = setLine(lines, 0, 'Paper goats are sailing', 'en')[0].words;
    check('a wrong word: the new one has its time', one[1].text === 'goats' && one[1].start === 10.7 && one[1].end === 11.2 && one[1].known, one);
    check('the others are untouched', [0, 2, 3].every((k) => JSON.stringify(one[k]) === JSON.stringify(lines[0].words[k])), one);
    const two = setLine(lines, 0, 'Paper little boats are sailing', 'en')[0].words;
    check('one word more, no room: it shares its neighbour’s time', two.length === 5 && two[0].start === 10 && Math.abs(two[1].end - 10.6) < 1e-9 && two[1].start > two[0].start, two);
    const gap = setLine(lines, 0, 'Paper boats are slowly sailing', 'en')[0].words;
    check('one word more, in the room there is', gap[3].start === 11.5 && gap[3].end === 12.5 && gap[4].at.length === 2, gap);
    const front = setLine(lines, 0, 'The paper boats are sailing', 'en')[0].words;
    check('a word before the first', front[0].text === 'The' && front[0].start === 10 && front[1].text === 'paper' && Math.abs(front[1].end - 10.6) < 1e-9 && front[2].start === 10.7, front);
    const less = setLine(lines, 0, 'Paper sailing', 'en')[0].words;
    check('words taken out', less.length === 2 && less[1].start === 12.5, less);
    const all = setLine(lines, 0, 'Something else altogether', 'en')[0].words;
    check('a whole new line fills the old one’s time', all.length === 3 && all[0].start === 10 && Math.abs(all[2].end - 13.5) < 1e-9, all);
    const marks = setLine(lines, 0, 'paper, boats are sailing!', 'en')[0].words;
    check('only commas and capitals: every time stays', marks.every((w, k) => w.start === lines[0].words[k].start) && marks[3].text === 'sailing!' && marks[3].at, marks);
    check('no text: the line goes away', texts(setLine(lines, 1, '  ', 'en')).length === 3);
    const left = setLine(lines, 2, 'Left right out', 'en')[2].words;
    check('a line that isn’t sung stays that way', left.length === 3 && left.every((w) => w.unsung && w.start === w.end), left);
    check('lines before and after are the same objects', setLine(lines, 1, 'Up the street', 'en')[0] === lines[0]);
    check('the lines given are not changed', JSON.stringify(lines) === JSON.stringify(SONG()));
    // Many made-up edits: the times must stay in order and inside the line.
    let seed = 7, bad = [];
    const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
    const POOL = 'oh the paper boats goats are sailing sail away tonight è perché corazón 123 — street'.split(' ');
    for (let k = 0; k < 3000; k++) {
      const l = [0, 1, 3][rnd(3)], words = lines[l].words.map((w) => w.text);
      for (let e = rnd(4); e >= 0; e--) { const at = rnd(words.length + 1), how = rnd(3); if (how === 0) words.splice(at, 0, POOL[rnd(POOL.length)]); else if (how === 1) words.splice(at, 1); else words.splice(at, 1, POOL[rnd(POOL.length)]); }
      if (!words.length) continue;
      const now = setLine(lines, l, words.join(' '), 'en'), mine = now[l].words, old = lines[l].words;
      const ok = mine.map((w) => w.text).join(' ') === words.join(' ') && inOrder([now[l]]) && mine.every((w) => w.start >= old[0].start - 1e-9 && w.end <= old[old.length - 1].end + 1e-9 && Number.isFinite(w.start) && (!w.at || w.at.every((x) => x >= w.start - 1e-9 && x <= w.end + 1e-9)));
      if (!ok) bad.push([words.join(' '), mine]);
    }
    check('3000 made-up edits stay in order', !bad.length, bad.slice(0, 2));
  });

  section('Lines cut and joined', (check) => {
    const lines = SONG();
    check('cut', texts(splitLine(lines, 0, 2)).slice(0, 2).join('|') === 'Paper boats|are sailing');
    check('not at its ends', splitLine(lines, 0, 0) === lines && splitLine(lines, 0, 4) === lines);
    check('joined', texts(joinLine(lines, 1))[0] === 'Paper boats are sailing Down the rainy street');
    check('the first has none before it', joinLine(lines, 0) === lines);
    check('cut and joined again: as it was', JSON.stringify(joinLine(splitLine(lines, 1, 3), 2)) === JSON.stringify(lines));
    check('no headings', withoutHeadings([{ heading: 'Chorus', words: [] }, ...lines]).length === 4);
  });

  section('The saved file', (check) => {
    const song = { title: 'My song', seconds: 30, words: SONG(), heardWords: SONG(), heardModel: 'big', wordsLang: 'en', shift: -3 };
    const file = JSON.parse(JSON.stringify({ kind: KIND, data: songFile(song) })), back = readSongFile(file, 30);
    check('everything comes back', back.title === 'My song' && JSON.stringify(back.words) === JSON.stringify(song.words) && back.heardModel === 'big' && back.wordsLang === 'en', back);
    const keyOf = (shift) => readSongFile({ kind: KIND, data: { ...songFile(song), shift } }, 30).shift;
    check('the key comes back, a wrong one is the song’s own', back.shift === -3 && [undefined, 13, 1.5, '2'].every((n) => keyOf(n) === 0));
    const chords = { kind: 'chord-finder', data: project.songData({ title: 'With chords', seconds: 30, keys: [{ time: 0, key: null }], shift: 2, beats: [], chords: [], fixed: [], anchors: [], per: null, speed: 1, view: 'words', words: [{ heading: 'Verse', words: [] }, ...SONG()], heardWords: null }) };
    const other = readSongFile(JSON.parse(JSON.stringify(chords)), 30);
    check('a Chord Finder project gives its words, without headings, and its key', other && other.title === 'With chords' && other.shift === 2 && other.words.length === 4, other);
    check('another tool’s file: no', readSongFile({ kind: 'jam', data: {} }, 30) === null && readSongFile({ kind: KIND, data: { version: 99 } }, 30) === null && readSongFile({ kind: KIND, data: null }, 30) === null);
    const odd = readSongFile({ kind: KIND, data: { version: 1, title: { a: 1 }, words: [{ words: [['ok', 1, 2, 1], ['late', 900, 901], ['back', 5, 4], [3, 1, 2], ['<b>', 2, 3]] }, 'x', null], wordsLang: '<script>' } }, 30);
    check('odd values are left out', odd.words.length === 1 && odd.words[0].words.map((w) => w.text).join() === 'ok,<b>' && odd.wordsLang === null, odd);
  });
  return out;
}
