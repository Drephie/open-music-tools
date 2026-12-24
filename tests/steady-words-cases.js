/* tests/steady-words-cases.js: known-answer checks for the words of the two
 * tuners (createSteadyWords and createHearing in shared/ui/hearing.js), with a
 * made-up clock.
 *
 *   checkSteadyWords(hearing) -> rows [{ section, checked, failed, stats, examples }]
 *
 * Used by the pages and terminal scripts of the Instrument Tuner and the Pitch Detector.
 */
export function checkSteadyWords({ createSteadyWords, createHearing }) {
  const rows = [];
  const row = (section) => { const r = { section, checked: 0, failed: 0, stats: '', examples: [] }; rows.push(r); return r; };
  const check = (r, ok, msg) => { r.checked++; if (!ok) { r.failed++; if (r.examples.length < 8) r.examples.push(msg); } };
  const stateOf = (c, tol = 5) => (Math.abs(c) <= tol ? 'tune' : c < -50 ? 'muchLow' : c > 50 ? 'muchHigh' : c < 0 ? 'low' : 'high');
  // centsAt(ms) -> cents, or null for no note; returns the changes [{ at, state, cents }] of what is shown.
  function play(centsAt, ms, { step = 16, key = () => 60, steady = createSteadyWords(), each } = {}) {
    const changes = [];
    let last = '';
    for (let at = 0; at <= ms; at += step) {
      const c = centsAt(at);
      if (c === null) { steady.reset(); last = ''; continue; }
      const s = steady.update(stateOf(c), c, key(at), at);
      if (each) each(at, c, s);
      const text = s.state === 'tune' ? 'tune' : `${s.state} ${s.cents}`;
      if (text !== last) { changes.push({ at, state: s.state, cents: s.cents }); last = text; }
    }
    return changes;
  }
  const list = (ch) => ch.map((c) => `${c.at}:${c.state} ${c.cents}`).join(', ');

  {
    const r = row('Steady words: a note, a new note and a note after silence show at once');
    let ch = play(() => -20, 100);
    check(r, ch.length === 1 && ch[0].at === 0 && ch[0].cents === -20, list(ch));
    ch = play((t) => (t < 48 ? -20 : 12), 100, { key: (t) => (t < 48 ? 60 : 61) });
    check(r, ch.length === 2 && ch[1].at === 48 && ch[1].state === 'high', list(ch));
    ch = play((t) => (t < 48 ? -20 : t < 64 ? null : 0), 100);
    check(r, ch.length === 2 && ch[1].at === 64 && ch[1].state === 'tune', list(ch));
  }
  {
    const r = row('Steady words: another state only once it has lasted 150 ms; the number at most every 250 ms');
    let ch = play((t) => (t >= 500 && t < 640 ? 0 : -20), 1500);
    check(r, ch.length === 1, `140 ms of in tune showed: ${list(ch)}`);
    ch = play((t) => (t >= 496 ? 0 : -20), 1500);
    check(r, ch.length === 2 && ch[1].at >= 646 && ch[1].at <= 664, `in tune from 496 ms: ${list(ch)}`);
    ch = play((t) => -40 + Math.floor(t / 16) % 9, 3000);
    check(r, ch.length > 5 && ch.every((c, i) => !i || c.at - ch[i - 1].at >= 250), `numbers: ${list(ch)}`);
  }
  {
    const r = row('Steady words: a pitch that never settles never leaves old words there');
    for (const every of [40, 100]) for (const step of [8, 16, 33]) {
      const ch = play((t) => (t < 1000 ? -20 : Math.floor((t - 1000) / every) % 2 ? 14 : 0), 5000, { step });
      const gone = ch.find((c) => c.state !== 'low');
      check(r, gone && gone.at <= 1450, `every ${every} ms: ${list(ch)}`);
      check(r, ch.every((c, i) => !i || c.at - ch[i - 1].at >= 250), `every ${every} ms, too quick: ${list(ch)}`);
    }
  }
  {
    const r = row('Steady words: the word and its number always agree');
    let seed = 7;
    const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    let wrong = 0, shownFor = 0, state = null, tooShort = 0;
    play((t) => Math.round(60 * Math.sin(t / 700) + 30 * (rand() - 0.5)), 60000, { each: (at, c, s) => {
      if (stateOf(s.cents) !== s.state) wrong++;
      if (s.state !== state) { if (state && at - shownFor < 150) tooShort++; state = s.state; shownFor = at; }
    } });
    check(r, wrong === 0, `${wrong} times the number was not the word's`);
    check(r, tooShort === 0, `${tooShort} words shown for less than 150 ms`);
  }
  {
    const r = row('Hearing: "never" until the first sound, and again after a reset');
    const h = createHearing();
    h.frame(0.0001);
    check(r, h.never === true, 'a silent microphone was heard');
    h.frame(0.05); h.frame(0);
    check(r, h.never === false, 'a sound was not heard');
    h.reset();
    check(r, h.never === true, 'reset did not forget');
  }
  return rows;
}
