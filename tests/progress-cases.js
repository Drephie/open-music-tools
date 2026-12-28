/* The checks of shared/progress.js, progress-ids.js, qr.js and joinStreaks
 * (streak.js), for tests/progress.html and tests/tools/run-progress-test.js.
 * checkProgress({ P, IDS, S, Q, music, ear, harmony }) -> [{ section, checked, failed, examples }]
 */
export function checkProgress({ P, IDS, S, Q, music, ear, harmony }) {
  const rows = [];
  let seed = 7;
  const random = () => { seed = Math.imul(seed ^ seed >>> 15, 2246822519) + 0x6d2b79f5 | 0; return (seed >>> 0) / 4294967296; };
  const upTo = (n) => Math.floor(random() * (n + 1)), one = (list) => list[upTo(list.length - 1)];
  const section = (name, fn) => {
    const row = { section: name, checked: 0, failed: 0, examples: [] };
    fn((ok, what) => { row.checked++; if (!ok) { row.failed++; if (row.examples.length < 5) row.examples.push(typeof what === 'function' ? what() : what); } });
    rows.push(row);
  };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const TODAY = '2026-12-28', ago = (n) => new Date(Date.parse(TODAY) - n * 86400000).toISOString().slice(0, 10);
  const KEYS = P.KEYS, loader = (store) => (key) => store[key] || {};
  const VOICES = ['bass', 'baritone', 'tenor', 'alto', 'mezzo', 'soprano'];

  // What the four tools save, made up. full: every lesson done.
  const stars = (id, full) => Object.fromEntries(IDS[id].map((l) => [l, full ? 3 : random() < 0.5 ? upTo(3) : 0]).filter(([, n]) => n));
  const days = () => ({ streak: { last: ago(upTo(9)), count: 1 + upTo(400), rest: random() < 0.5 ? ago(upTo(9)) : null }, goal: { day: ago(upTo(2)), done: upTo(9) }, goalSize: one([1, 2, 3, 5]) });
  const device = (full = false) => ({
    [KEYS.m]: { stars: stars('m', full), ...days(), days: { count: upTo(900), last: ago(1) }, restUsed: random() < 0.5, perfect: random() < 0.5, reviews: upTo(90), flawlessRun: upTo(9), lessons: upTo(999), cards: IDS.cards.filter(() => full || random() < 0.5), mistakes: [{ kind: 'x' }], sound: false },
    [KEYS.e]: { tab: 'chords', stars: { intervals: Array.from({ length: 16 }, () => upTo(3)), chords: Array.from({ length: 12 }, () => upTo(3)), degrees: Array.from({ length: 8 }, () => upTo(3)) }, best: { intervals: upTo(99), chords: upTo(99), degrees: upTo(99) }, course: { on: true, stars: stars('e', full), ...days(), mistakes: [{ kind: 'hl' }] } },
    [KEYS.h]: { stars: stars('h', full), ...days(), voice: one(VOICES), shift: Object.fromEntries(VOICES.map((v) => [v, upTo(12) - 6])), hearing: 'along' },
    [KEYS.p]: { voice: one(VOICES), asked: true, start: 40 + upTo(30), far: one([3, 5, 7, 12]), speed: one(['slow', 'medium', 'fast']), sens: 'low' },
  });

  section('every lesson and card has its place in the code (missing ones: add them AT THE END of their list in shared/progress-ids.js)', (check) => {
    [['m', music], ['e', ear], ['h', harmony]].forEach(([id, course]) => course.LESSONS.forEach((l) => check(IDS[id].includes(l.id), `${id}: ${l.id}`)));
    music.CARDS.forEach((c) => check(IDS.cards.includes(c.id), `cards: ${c.id}`));
    Object.entries(IDS).forEach(([id, list]) => check(new Set(list).size === list.length, `${id}: one twice`));
  });
  section('the places never move (codes people keep would break)', (check) => {
    const print = (list) => list.reduce((h, id) => [...id].reduce((x, c) => Math.imul(x ^ c.charCodeAt(0), 16777619), h), 2166136261) >>> 0;
    Object.entries(PLACES).forEach(([id, [length, value]]) => check(print(IDS[id].slice(0, length)) === value, () => `${id}: ${IDS[id].length} places, ${print(IDS[id].slice(0, length))}`));
  });

  section('packed and read back the same', (check) => {
    for (let i = 0; i < 400; i++) {
      const p = P.readProgress(loader(device(i < 5))), code = P.pack(p), back = P.unpack(code, TODAY);
      check(!back.error && same(back.progress, p), () => `${back.error || ''} ${code}`);
      check(/^[\w.-]+$/.test(code), code);
      check(P.findCode(`https://openmusictools.org/es/ear-trainer/#progress=${code}`) === code && P.findCode(`  ${code}\n`) === code, code);
    }
    const none = P.readProgress(loader({}));
    check(P.isEmpty(none) && same(P.unpack(P.pack(none), TODAY).progress, none), 'nothing saved');
    check(!P.isEmpty(P.readProgress(loader(device()))), 'something saved');
  });
  section('a damaged, cut or made-up code is refused', (check) => {
    const code = P.pack(P.readProgress(loader(device(true))));
    for (let i = 1; i < code.length; i++) check(!!P.unpack(code.slice(0, i), TODAY).error, `cut at ${i}`);
    for (let i = 0; i < code.length; i++) { const c = code[i] === 'a' ? 'b' : 'a'; check(P.unpack(code.slice(0, i) + c + code.slice(i + 1), TODAY).error === 'broken', `changed at ${i}`); }
    ['', 'x', '....', '1.2.3', 'https://example.com/', null, undefined].forEach((x) => check(!P.findCode(x) && !!P.unpack(x, TODAY).error, String(x)));
  });
  section('values that make no sense are left out', (check) => {
    const bad = { stars: 5, streak: [], goal: 'x', days: null, cards: 'all', lessons: -4, reviews: 1e12, voice: 'constructor', shift: 3, course: [], best: null, asked: true, start: NaN, far: {}, speed: '__proto__' };
    const p = P.readProgress(() => bad);
    check(P.isEmpty(p), () => JSON.stringify(p));
    check(P.isEmpty(P.readProgress(() => null)), 'null');
    const late = device(); late[KEYS.m].streak = { last: '2031-01-01', count: 9, rest: null };
    check(P.unpack(P.pack(P.readProgress(loader(late))), TODAY).progress.m.streak.last === null, 'a day in the future');
  });

  section('two devices: nothing earned is lost, twice is the same as once, either way round', (check) => {
    for (let i = 0; i < 300; i++) {
      const mine = i % 10 === 0 ? {} : device(), theirs = P.readProgress(loader(device()));
      if (i % 7 === 0) delete mine[KEYS.e];
      const before = P.readProgress(loader(mine)), out = P.changes(loader(mine), theirs, TODAY), after = { ...mine, ...out }, now = P.readProgress(loader(after));
      ['m', 'e', 'h'].forEach((id) => IDS[id].forEach((l) => check((now[id].stars[l] || 0) === Math.max(before[id].stars[l] || 0, theirs[id].stars[l] || 0), l)));
      check(now.m.cards.length >= Math.max(before.m.cards.length, theirs.m.cards.length), 'cards');
      ['m', 'e', 'h'].forEach((id) => check(S.streakNow(now[id].streak, TODAY) >= Math.max(S.streakNow(before[id].streak, TODAY), S.streakNow(theirs[id].streak, TODAY)), 'streak'));
      check(same(P.changes(loader(after), theirs, TODAY), {}), () => `twice: ${JSON.stringify(P.changes(loader(after), theirs, TODAY)).slice(0, 300)}`);
      check(same(P.changes(loader(after), now, TODAY), {}), 'its own');
      const a = P.combine(before, theirs, TODAY), b = P.combine(theirs, before, TODAY);
      check(['m', 'e', 'h'].every((id) => same(a[id].stars, b[id].stars) && same(a[id].streak, b[id].streak)) && same(a.m.cards, b.m.cards), 'either way round');
    }
  });
  section('what isn’t moved stays as it was', (check) => {
    const mine = device(), before = JSON.stringify(mine), out = P.changes(loader(mine), P.readProgress(loader(device(true))));
    check(JSON.stringify(mine) === before, 'the saved objects themselves are untouched');
    check(same(out[KEYS.m].mistakes, mine[KEYS.m].mistakes) && out[KEYS.m].sound === false, 'Music Theory');
    check(same(out[KEYS.e].course.mistakes, mine[KEYS.e].course.mistakes) && out[KEYS.e].tab === 'chords' && out[KEYS.e].course.on === true, 'Ear Trainer');
    check(out[KEYS.h].hearing === 'along' && out[KEYS.h].voice === mine[KEYS.h].voice, 'Harmony Trainer');
    check(!out[KEYS.p], 'Pitch Training has its own voice');
    const fresh = P.changes(loader({}), P.readProgress(loader(mine)));
    check(fresh[KEYS.p].voice === mine[KEYS.p].voice && fresh[KEYS.p].asked === true && fresh[KEYS.h].voice === mine[KEYS.h].voice && fresh[KEYS.h].goalSize === mine[KEYS.h].goalSize, 'a new device gets them');
    const unknown = device(); unknown[KEYS.m].stars.tomorrow = 3;
    check(P.changes(loader(unknown), P.readProgress(loader(device(true))))[KEYS.m].stars.tomorrow === 3, 'a lesson the code doesn’t know');
  });
  section('the Ear Trainer’s first lessons still count', (check) => {
    const old = { stars: { intervals: Array(16).fill(3) } }, theirs = P.readProgress(loader(device()));
    check(P.changes(loader({ [KEYS.e]: old }), theirs)[KEYS.e].course.carry === true, 'here');
    check(P.changes(loader({}), P.readProgress(loader({ [KEYS.e]: old })))[KEYS.e].course.carry === true, 'there');
    check(P.readProgress(loader(device())).e.carry === false, 'already taken over');
  });

  section('streaks joined', (check) => {
    const s = (last, count, rest = null) => ({ last, count, rest }), join = (a, b) => { const j = S.joinStreaks(a, b, TODAY); return `${j.last} ${j.count}`; };
    const cases = [
      [s(ago(1), 10), s(ago(0), 1), `${ago(0)} 11`, 'the next day on the new phone'],
      [s(ago(0), 10), s(ago(0), 1), `${ago(0)} 10`, 'both today'],
      [s(ago(0), 11), s(ago(1), 10), `${ago(0)} 11`, 'an older copy of itself'],
      [s(ago(2), 10), s(ago(0), 1), `${ago(0)} 11`, 'one missed day, forgiven'],
      [s(ago(2), 10, ago(4)), s(ago(0), 1), `${ago(0)} 1`, 'forgiven already this week'],
      [s(ago(5), 30), s(ago(0), 2), `${ago(0)} 2`, 'broken: the recent one'],
      [s(ago(3), 5), s(ago(0), 6), `${ago(0)} 8`, 'overlapping'],
      [s(null, 0), s(ago(0), 6), `${ago(0)} 6`, 'nothing here'],
      [s(null, 0), s(null, 0), 'null 0', 'nothing at all'],
    ];
    cases.forEach(([a, b, want, what]) => { check(join(a, b) === want, `${what}: ${join(a, b)}, not ${want}`); check(join(b, a) === want, `${what}, turned round: ${join(b, a)}`); });
    // Days shared out over two devices: joined, never more days than there were.
    for (let i = 0; i < 3000; i++) {
      let a = null, b = null, all = 0;
      const often = 0.5 + random() / 2;
      for (let d = 40; d >= 0; d--) {
        const onA = random() < often * 0.7, onB = random() < often * 0.7;
        if (onA) a = S.recordDay(a, ago(d));
        if (onB) b = S.recordDay(b, ago(d));
        if (onA || onB) all++;
      }
      const j = S.joinStreaks(a, b, TODAY), alone = Math.max(S.streakNow(a, TODAY), S.streakNow(b, TODAY));
      check(S.streakNow(j, TODAY) >= alone, () => `less than one alone: ${JSON.stringify([a, b, j])}`);
      check(j.count <= all, () => `too many: ${JSON.stringify([a, b, j, all])}`);
      check(same(S.joinStreaks(j, a, TODAY), j) && same(S.joinStreaks(j, b, TODAY), j), () => `again: ${JSON.stringify([a, b, j, S.joinStreaks(j, a, TODAY), S.joinStreaks(j, b, TODAY)])}`);
    }
  });

  section('the QR code: size, white edge, and the fullest progress still easy to scan', (check) => {
    const sizes = [[14, 21], [26, 25], [42, 29], [62, 33], [84, 37], [106, 41], [122, 45], [152, 49], [180, 53], [213, 57], [251, 61], [287, 65], [331, 69], [997, 117]];
    sizes.forEach(([n, size]) => { check(Q.qrMatrix('a'.repeat(n)).length === size, `${n} letters`); if (n < 997) check(Q.qrMatrix('a'.repeat(n + 1)).length === size + 4, `${n + 1} letters`); });
    check(Q.qrMatrix('a'.repeat(998)) === null, 'too long');
    const { d, size } = Q.qrPath(Q.qrMatrix('a'));
    check(size === 29 && d.startsWith('M4 4h7v1h-7z'), d.slice(0, 20));
    const link = `https://openmusictools.org/es/harmony-trainer/#progress=${P.pack(P.readProgress(loader(device(true))))}`, rows = Q.qrMatrix(link);
    check(rows && rows.length <= 73, `${link.length} characters, ${rows && rows.length} squares`);
  });
  return rows;
}
// How many places there were when a list was last checked, and their fingerprint. Only for a list that got longer may these change.
const PLACES = { m: [93, 1954932372], e: [128, 2823702047], h: [102, 3746264942], cards: [24, 3415809759] };
