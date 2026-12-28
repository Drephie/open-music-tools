/* tests/stringalong-cases.js: checks for stringalong/game.js and songs.js, shared by
 * tests/stringalong.html and tests/tools/run-stringalong-test.js.
 * checkGame(game, songs, daily) -> [{ section, checked, failed, examples }]
 * The boards are solved here by a second solver, written apart from the game's own.
 */
// The first days, written down: if these change, people's saved lines no longer fit their boards.
export const PINNED = {
  1: 'angels|69.72.69.69.69.72.70:4.2.0.1.5.6.3|67.69.65.67.72.69.69:5.3.6.4.1.0.2|70.69.70.72.67.72.74.69.65.72.70.67.67.69.70.69:9.6.3.2.1.0.5.10.7.11.15.14.13.12.8.4',
  2: 'deck|65.69.67.67.70.69.65.72:7.4.1.3.0.2.5.6|76.77.76.74.69.74.72.72.71:4.8.7.5.2.1.0.3.6|74.67.65.74.74.69.74.70.72:6.3.0.4.8.7.5.1.2',
  3: 'joy|67.65.71.64.69.72.62.60:5.2.4.0.1.3.6.7|67.69.71.69.71.72:0.3.1.2.4.5|69.67.67.65.71.69.67.64.71.72.67.64.72.72.72.65:12.13.8.5.6.10.15.11.14.9.4.0.1.2.3.7',
  4: 'wenceslas|67.65.65.65.60.65.65:6.5.3.0.1.2.4|65.65.60.62.64.62:3.2.5.4.1.0|72.70.69.67.62.60.69.65.67.62.64.65.65:0.1.2.3.6.8.7.4.5.9.10.12.11',
  5: 'twinkle|60.69.67.67.60.69.67:4.0.3.6.5.1.2|65.60.65.62.64.64.62:0.2.4.5.6.3.1|62.67.64.67.65.65.65.64.62.67.65.64.64.67:1.3.6.10.11.12.8.13.9.5.4.7.2.0',
  6: 'ode|67.67.65.64.65.62.64.64:3.7.4.1.0.2.6.5|64.65.64.60.64.62.62.62.60:7.6.4.8.5.2.1.0.3|62.60.64.62.67.64.60.62.65.67.64.60.65.64.60:10.13.12.9.4.8.5.0.1.6.3.2.7.11.14',
  7: 'cucaracha|60.60.69.60.69.65.65.60.60.60:1.0.3.6.2.7.8.9.5.4|62.60.62.64.64.65.65:5.6.4.3.2.0.1|72.67.64.60.74.72.67.60.70.69.65.60:11.7.3.2.1.0.4.5.8.9.6.10',
  8: 'king|60.62.64.59.60.64.57:6.3.0.1.2.4.5|63.63.59.62.62.58:1.2.0.3.5.4|69.64.60.64.67.62.64.64.57.60.60.67.59:8.12.9.5.3.2.1.0.4.6.10.7.11',
};

export function checkGame(game, songs, daily) {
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
  const { START, PARTS, dayNumber, dateOf, songOf, boardOf, goodUntil, stuck, solves, nextPad, joins, validPart, mergeDays, parsePart } = game;
  const { SONGS } = songs;
  const YEARS = 10, days = Array.from({ length: 366 * YEARS }, (_, i) => i + 1);

  // Every board of the first three years.
  const seen = new Set(), boards = [];
  for (const n of days.slice(0, 366 * 3)) {
    const { song, visit } = songOf(n), key = song.id + visit;
    if (seen.has(key)) continue;
    seen.add(key);
    for (let p = 0; p < PARTS; p++) boards.push([n, p, song.id]);
  }
  const memo = new Map(), get = (n, p) => { const k = `${n}/${p}`; if (!memo.has(k)) memo.set(k, boardOf(n, p)); return memo.get(k); };
  const touching = (b, i, k) => i !== k && Math.abs(b.cells[i][0] - b.cells[k][0]) <= 1 && Math.abs(b.cells[i][1] - b.cells[k][1]) <= 1;
  // Second solver: from the LAST note back to the start, sets of pads as bits.
  function countWays(b) {
    const n = b.tune.length;
    let states = new Map();
    b.midi.forEach((m, i) => { if (m === b.tune[n - 1]) states.set(`${1 << i},${i}`, 1); });
    for (let step = n - 2; step >= 0; step--) {
      const next = new Map();
      for (const [key, ways] of states) {
        const [mask, at] = key.split(',').map(Number);
        for (let i = 0; i < n; i++) {
          if (mask & (1 << i) || b.midi[i] !== b.tune[step] || !touching(b, i, at)) continue;
          const k = `${mask | (1 << i)},${i}`;
          next.set(k, (next.get(k) || 0) + ways);
        }
      }
      states = next;
    }
    let total = 0;
    for (const [key, ways] of states) if (Number(key.split(',')[1]) === b.start) total += ways;
    return total;
  }

  check('Every board has a pad for each note, in reach of a phone, and its tune\'s own notes', boards, ([n, p, id]) => {
    const b = get(n, p), name = `${id} part ${p + 1}`, m = b.music.notes.map((x) => x.midi);
    if (b.cells.length !== m.length || b.midi.length !== m.length) return `${name}: ${b.cells.length} pads, ${m.length} notes`;
    if (b.cols > 4 || b.rows > 5) return `${name}: ${b.cols} x ${b.rows}`;
    if (new Set(b.cells.map(String)).size !== b.cells.length) return `${name}: two pads in one place`;
    if ([...b.midi].sort().join() !== [...m].sort().join() || b.tune.join() !== m.join()) return `${name}: other notes`;
    if (b.midi[b.start] !== m[0]) return `${name}: the start isn't the first note`;
    return '';
  });
  check('Exactly one line sings each tune (second solver)', boards, ([n, p, id]) => { const w = countWays(get(n, p)); return w === 1 ? '' : `${id} part ${p + 1}: ${w} lines`; });
  check('Drawn pad by pad, the right line joins, never sticks early, and wins', boards, ([n, p, id]) => {
    const b = get(n, p), line = [];
    for (const i of b.path) {
      if (line.length && stuck(b, line)) return `${id} part ${p + 1}: stuck after ${line.length}`;
      if (line.length && solves(b, line)) return `${id} part ${p + 1}: won too early`;
      if (!joins(b, line, i)) return `${id} part ${p + 1}: pad ${i} doesn't join`;
      line.push(i);
    }
    return solves(b, line) && goodUntil(b, line) === line.length ? '' : `${id} part ${p + 1}: doesn't win`;
  });
  // A small fixed random generator, so a failure can be found again.
  const rnd = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
  check('Random wrong lines fail at their first wrong note, and hints always lead home', boards, ([n, p, id]) => {
    const b = get(n, p), r = rnd(n * 7 + p + 1), name = `${id} part ${p + 1}`;
    for (let go = 0; go < 6; go++) {
      let line = [b.start];
      while (!stuck(b, line)) { const free = b.midi.map((_, i) => i).filter((i) => joins(b, line, i)); if (!free.length) return `${name}: not stuck, but nothing joins`; line.push(free[Math.floor(r() * free.length)]); }
      let first = line.findIndex((i, k) => b.midi[i] !== b.tune[k]);
      if (first < 0) first = line.length;
      if (goodUntil(b, line) !== first) return `${name}: good until ${goodUntil(b, line)}, not ${first}`;
      if (solves(b, line) !== (first === b.tune.length)) return `${name}: a wrong line wins`;
      for (let k = 0; k <= b.tune.length + 1 && !solves(b, line); k++) {
        const h = nextPad(b, line);
        if (h.pad === null) return `${name}: no hint`;
        line = [...line.slice(0, h.keep), h.pad];
      }
      if (!solves(b, line)) return `${name}: hints don't finish`;
    }
    return '';
  });
  check('Only a free neighbour joins the line', boards.slice(0, 60), ([n, p, id]) => {
    const b = get(n, p);
    for (let i = 0; i < b.midi.length; i++) for (let k = 0; k < b.midi.length; k++) if (!!joins(b, [i], k) !== (i === b.start || true) && touching(b, i, k)) return `${id}: ${i} ${k}`; else if (joins(b, [i], k) && !touching(b, i, k)) return `${id}: ${i} jumps to ${k}`;
    return joins(b, [b.path[0], b.path[1]], b.path[0]) ? `${id}: a pad twice` : '';
  });

  check('Day #1 is 23 December 2026 and the numbers follow the calendar', days, (n) => {
    const d = dateOf(n), late = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59), early = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 1);
    if (n === 1 && [d.getFullYear(), d.getMonth(), d.getDate()].join() !== START.join()) return `#1 is ${d}`;
    return dayNumber(late) === n && dayNumber(early) === n ? '' : `#${n}: ${dayNumber(late)}`;
  });
  check('No song comes back within ten days', days, (n) => {
    for (let k = 1; k <= 10 && n - k > 0; k++) if (songOf(n).song.id === songOf(n - k).song.id) return `#${n} ${songOf(n).song.id}, ${k} days after`;
    return '';
  });
  check('Christmas songs only from 18 to 26 December', days, (n) => {
    const d = dateOf(n), xmas = d.getMonth() === 11 && d.getDate() >= 18 && d.getDate() <= 26;
    return !!songOf(n).song.xmas === xmas ? '' : `#${n} ${d.toDateString()}: ${songOf(n).song.id}`;
  });
  check('Happy Birthday is free everywhere only from 2027', days.slice(0, 60), (n) => (songOf(n).song.id === 'birthday' && dateOf(n).getFullYear() < 2027 ? `#${n}` : ''));
  check('The first days are the ones written down', Object.entries(PINNED), ([n, line]) => {
    const now = [0, 1, 2].map((p) => { const b = boardOf(+n, p); return `${b.midi.join('.')}:${b.path.join('.')}`; }).join('|');
    return `${songOf(+n).song.id}|${now}` === line ? '' : `#${n}: ${songOf(+n).song.id}|${now}`;
  });

  check('Every song has a title, three phrases that can be sung, and chords that last as long', SONGS, (s) => {
    const names = typeof s.title === 'string' ? [s.title] : ['en', 'es', 'it'].map((l) => s.title[l]);
    if (names.some((x) => !x || x.includes('\''))) return `${s.id}: title ${names}`;
    if (s.parts.length !== PARTS) return `${s.id}: ${s.parts.length} parts`;
    for (const part of s.parts) {
      const m = parsePart(part), last = m.chords[m.chords.length - 1], range = m.notes.map((x) => x.midi);
      if (m.notes.length < 6 || m.notes.length > 16) return `${s.id}: ${m.notes.length} notes`;
      if (Math.max(...range) - Math.min(...range) > 17) return `${s.id}: too wide`;
      if (last && Math.abs(last.at + last.beats - m.beats) > 0.01) return `${s.id}: chords ${last.at + last.beats}, tune ${m.beats}`;
      if (s.bpm < 50 || s.bpm > 240) return `${s.id}: ${s.bpm} bpm`;
    }
    return '';
  });

  const P = { t: 2, h: 1, e: 1, d: 0, s: [3, 1], v: [3] };
  check('Saved games: good ones pass, broken ones are repaired, two tabs agree', [
    () => (JSON.stringify(validPart(P)) === JSON.stringify(P) ? '' : JSON.stringify(validPart(P))),
    () => ([null, 5, 'x'].some((x) => validPart(x)) ? 'nonsense passes' : ''),
    () => { const p = validPart({ t: -1, h: 'a', d: 0, s: 'no', v: [3, 3, 99, -1] }); return JSON.stringify(p) === '{"t":0,"h":0,"e":0,"d":0,"s":[],"v":[3]}' ? '' : JSON.stringify(p); },
    () => { const m = mergeDays({ 1: { parts: [{ ...P, d: 1 }], l: 0 } }, { 1: { parts: [P], l: 0 }, 2: { parts: [P], l: 0 } }); return m[1].parts[0].d === 1 && m[2] ? '' : JSON.stringify(m); },
    () => { const m = mergeDays({ 1: { parts: [P], l: 0 } }, { 1: { parts: [{ ...P, d: 1 }], l: 1 } }); return m[1].parts[0].d === 1 && m[1].l === 1 ? '' : JSON.stringify(m); },
    () => (daily.daysInARow(6, (n) => (n >= 4 ? 'won' : 'open')) === 3 ? '' : 'streak'),
  ], (f) => f());
  return out;
}
