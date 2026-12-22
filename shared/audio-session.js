/* shared/audio-session.js: the page's hold on the phone's sound. Every tool that
 * makes sound or uses the microphone goes through here, so that they all follow
 * the same rules:
 *
 *   - Leaving the page always ends the sound and lets go of it. Safari keeps its
 *     small media player on the screen for any page whose AudioContext was never
 *     suspended (WebKit: AudioContext::isNowPlayingEligible).
 *   - While the page is only hidden (another tab, another app, the screen off),
 *     what is playing on purpose goes on. A silent page lets go of the sound
 *     after about a second, and takes it back on return.
 *   - A page brought back by the Back button stays let go until the next tap or
 *     key: woken without one, Safari would show its media player for a page that
 *     plays nothing. What the browser doesn't give back by itself on return also
 *     comes back at the next tap or key. Never a reload.
 *
 *   pageSound({ type = 'playback', isPlaying, stop })   once, when the page starts
 *     type         the audio session while nothing records. 'playback' also plays
 *                  with the iPhone's silent switch on; 'auto' for a page without sound
 *     isPlaying()  true while something plays on purpose, or records: a metronome,
 *                  a drone, a song, a question. The page keeps the sound then
 *     stop()       stops all of it and shows it as stopped: called when the page is
 *                  left, so a page brought back by the Back button is at rest
 *   keepContext(ctx) -> ctx   an AudioContext of the tool's own follows the rules
 *                  too. Tone's is found by itself.
 *   recordingSession() -> done()   call it right before asking for the microphone,
 *                  in the same tap: the session is 'play-and-record' until done().
 *                  Safari refuses the microphone to a 'playback' page. Several may
 *                  overlap. shared/pitch.js and shared/analysis.js do it themselves.
 *   soundType(type)   a new type while nothing records (Pitch Detection's two views)
 *
 * navigator.audioSession exists only in Safari; the rest works in every browser.
 * Tests: tests/sound-and-mic.html.
 */

const CHECK_MS = 500, QUIET_CHECKS = 2;   // hidden and silent for this long: let go

const contexts = new Set();
const asleep = new Set();    // the contexts put to sleep here while they were running
let base = 'auto', recordings = 0, away = false, left = false, timer = 0, quiet = 0;
let isPlaying = () => false, stopAll = () => {};

export function pageSound({ type = 'playback', isPlaying: playing, stop } = {}) {
  base = type;
  if (playing) isPlaying = playing;
  if (stop) stopAll = stop;
  applyType();
}

export function soundType(type) { base = type; applyType(); }

export function keepContext(ctx) { contexts.add(ctx); return ctx; }

export function recordingSession() {
  let on = true;
  recordings++;
  applyType();
  return () => {
    if (!on) return;
    on = false;
    recordings--;
    applyType();
  };
}

function applyType() {
  try { if (navigator.audioSession) navigator.audioSession.type = away ? 'auto' : recordings ? 'play-and-record' : base; } catch { /* not supported */ }
}

function all() {
  for (const ctx of contexts) if (ctx.state === 'closed') contexts.delete(ctx);
  const tone = window.Tone && window.Tone.getContext().rawContext;
  return tone && tone.suspend && tone.state !== 'closed' ? [...contexts, tone] : [...contexts];
}

function letGo() {
  clearInterval(timer);
  away = true;
  for (const ctx of all()) {
    if (ctx.state !== 'suspended') asleep.add(ctx);
    // Also one that never started: only a suspend from the page itself takes it off Safari's list.
    ctx.suspend().catch(() => {});
  }
  applyType();
}

function wake() {
  clearInterval(timer);
  away = false;
  left = false;
  applyType();
  resumeAll();
}

function resumeAll() {
  for (const ctx of all()) {
    // 'interrupted': Safari's word for a phone call or another app taking the sound.
    if (!asleep.has(ctx) && ctx.state !== 'interrupted') continue;
    ctx.resume().then(() => { if (!away && ctx.state === 'running') asleep.delete(ctx); }, () => {});
  }
}

function check() {
  if (recordings || isPlaying()) { quiet = 0; return; }
  if (++quiet >= QUIET_CHECKS) letGo();
}

if (typeof document !== 'undefined') {   // not in the terminal's tests, which have no page
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden') { if (!left) wake(); return; }
    clearInterval(timer);
    quiet = 0;
    timer = setInterval(check, CHECK_MS);
  });
  window.addEventListener('pagehide', (e) => {
    try { stopAll(); } catch (err) { console.error(err); }
    left = true;   // a page brought back from the browser's memory waits for a tap
    letGo();
    // Not kept in the browser's memory for the Back button: nothing will need it again.
    if (!e.persisted) for (const ctx of all()) ctx.close().catch(() => {});
  });
  ['pointerup', 'touchend', 'click', 'keydown'].forEach((ev) => window.addEventListener(ev, () => {
    if (away) wake(); else resumeAll();
  }, true));
}
