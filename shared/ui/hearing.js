/* shared/ui/hearing.js: is the microphone hearing anything? For the tools that
 * listen, so a muted or dead microphone doesn't look the same as "not singing
 * yet" (a "Sing a note" that never changes).
 *
 *   const hearing = createHearing({ quietMs })
 *   hearing.frame(rms)  on every frame of shared/pitch.js (onFrame's rms, 0..1)
 *   hearing.level       0..1: the loudness on a decibel scale (-60 dB to -12 dB
 *                       of full scale), quick to rise and slow to fall, for the
 *                       level line in the Start / Stop button
 *   hearing.quiet       true once nothing louder than a quiet room came in for
 *                       quietMs (default 6 s) since listening started or since
 *                       the last sound: show the micQuiet hint (shared/ui/strings.js)
 *   hearing.never       true until the first sound since reset(): after that a
 *                       silence is only a silence, not a muted microphone
 *   hearing.reset()     when listening starts or stops
 *   showHearing(button, hearing)  sets --level on the tool's .listen-btn (page.css
 *                       draws the line while the button is .on)
 *
 *   const steady = createSteadyWords()
 *   steady.update(state, cents, noteKey, nowMs) -> { state, cents }
 *                       the words a tuner shows, slow enough to read. state is
 *                       'tune' | 'low' | 'high' | 'muchLow' | 'muchHigh'. A new
 *                       note (noteKey) shows at once; another state once it has
 *                       lasted 150 ms; the number changes at most every 250 ms.
 *                       A pitch that never settles can't leave old words there:
 *                       after 400 ms the state seen most is shown
 *   steady.reset()      when there is no note
 *
 * Only the loudness number is looked at, in memory; nothing is recorded.
 */

const FLOOR_DB = -60, TOP_DB = -12;
const HEARD_RMS = 0.002;   // about -54 dB of full scale: anything a working microphone picks up in a quiet room

export function createHearing({ quietMs = 6000 } = {}) {
  let level = 0, lastHeard = 0, never = true;
  const now = () => performance.now();
  return {
    frame(rms) {
      const db = rms > 0 ? 20 * Math.log10(rms) : FLOOR_DB;
      const target = Math.max(0, Math.min(1, (db - FLOOR_DB) / (TOP_DB - FLOOR_DB)));
      level = target > level ? target : level + (target - level) * 0.12;
      if (rms > HEARD_RMS) { lastHeard = now(); never = false; }
    },
    get level() { return level; },
    get quiet() { return now() - lastHeard > quietMs; },
    get never() { return never; },
    reset() { level = 0; lastHeard = now(); never = true; },
  };
}

export function showHearing(button, hearing) {
  if (button) button.style.setProperty('--level', hearing.level.toFixed(3));
}

const LASTS_MS = 150, NUMBER_MS = 250, STALL_MS = 400;

export function createSteadyWords() {
  let shown = null, key = null, numberAt = 0, agreedAt = 0, holdUntil = 0;
  let next = null, nextAt = 0, seen = [];   // the state that wants to be shown, and all the states seen since the shown one
  const show = (state, cents, now) => {
    shown = { state, cents };
    numberAt = agreedAt = now;
    next = null;
    seen = [];
    return shown;
  };
  return {
    update(state, cents, noteKey, now) {
      if (!shown || noteKey !== key) { key = noteKey; holdUntil = 0; return show(state, cents, now); }
      if (state === shown.state) {
        agreedAt = now;
        next = null;
        seen = [];
        if (cents !== shown.cents && now - numberAt >= NUMBER_MS) { shown = { state, cents }; numberAt = now; }
        return shown;
      }
      if (state !== next) { next = state; nextAt = now; }
      seen.push({ state, cents, now });
      if (now < holdUntil) return shown;
      if (now - nextAt >= LASTS_MS) return show(state, cents, now);
      if (now - agreedAt < STALL_MS) return shown;
      const count = {};
      seen = seen.filter((s) => now - s.now <= STALL_MS);
      for (const s of seen) count[s.state] = (count[s.state] || 0) + 1;
      const most = seen.reduce((a, b) => (count[b.state] >= count[a.state] ? b : a));   // a tie: the latest
      holdUntil = now + NUMBER_MS;
      return show(most.state, most.cents, now);
    },
    reset() { shown = null; },
  };
}
