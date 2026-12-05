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
 *   hearing.reset()     when listening starts or stops
 *   showHearing(button, hearing)  sets --level on the tool's .listen-btn (page.css
 *                       draws the line while the button is .on)
 *
 * Only the loudness number is looked at, in memory; nothing is recorded.
 */

const FLOOR_DB = -60, TOP_DB = -12;
const HEARD_RMS = 0.002;   // about -54 dB of full scale: anything a working microphone picks up in a quiet room

export function createHearing({ quietMs = 6000 } = {}) {
  let level = 0, lastHeard = 0;
  const now = () => performance.now();
  return {
    frame(rms) {
      const db = rms > 0 ? 20 * Math.log10(rms) : FLOOR_DB;
      const target = Math.max(0, Math.min(1, (db - FLOOR_DB) / (TOP_DB - FLOOR_DB)));
      level = target > level ? target : level + (target - level) * 0.12;
      if (rms > HEARD_RMS) lastHeard = now();
    },
    get level() { return level; },
    get quiet() { return now() - lastHeard > quietMs; },
    reset() { level = 0; lastHeard = now(); },
  };
}

export function showHearing(button, hearing) {
  if (button) button.style.setProperty('--level', hearing.level.toFixed(3));
}
