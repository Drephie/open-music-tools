/* shared/audio-session.js: the page's hold on the phone's sound. Every tool that
 * makes sound or uses the microphone goes through here, so that they all follow
 * the same rules. (The rules for a page that is hidden or left come next: issue 2.2.)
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

let base = 'auto', recordings = 0;

export function pageSound({ type = 'playback' } = {}) {
  base = type;
  applyType();
}

export function soundType(type) { base = type; applyType(); }

export function keepContext(ctx) { return ctx; }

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
  try { if (navigator.audioSession) navigator.audioSession.type = recordings ? 'play-and-record' : base; } catch { /* not supported */ }
}
