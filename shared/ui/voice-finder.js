/* shared/ui/voice-finder.js: "Don't know your voice type?": five seconds of
 * everyday talking, and the voice type to start with (Harmony Trainer, Pitch
 * Training). Only the pitch numbers are looked at, in memory; nothing is recorded.
 * Its look is voice-finder.css, its words are in strings.js (find…, voice_…).
 *
 * The page has: a button #find-btn (aria-controls="find-box"), and #find-box (hidden)
 * with the button #find-go and the line #find-result (aria-live).
 *
 *   const finder = createVoiceFinder({ t, tf, listen, release, onVoice })
 *     listen()        opens the microphone, inside the tap -> { ok } or { ok: false, key }
 *                     (key: the message to show; none: something else already says it)
 *     release()       (optional) it is done with the microphone
 *     onVoice(voice)  what it found
 *   finder.frame(freq)  every pitch the microphone hears (Hz; 0: nothing)
 *   finder.stop()       the microphone stopped, or the page moved on
 *   finder.show()       writes its texts again (a new language)
 *   finder.busy()       it is listening
 */
import { freqToMidi } from '../pitch.js';
import { voiceFromSpeech } from '../voice-type.js';

const SECONDS = 5, ENOUGH = 0.8;   // seconds of voice needed
const nowS = () => performance.now() / 1000;

export function createVoiceFinder({ t, tf, listen, release = () => {}, onVoice }) {
  const $ = (id) => document.getElementById(id);
  const go = $('find-go'), out = $('find-result'), box = $('find-box'), opener = $('find-btn');
  let finding = null, found = null;   // found: the last answer, redrawn in a new language
  function show() {
    if (finding) return;
    out.textContent = !found ? '' : found.voice ? tf('findResult', { voice: t('voice_' + found.voice) }) : tf(found.key, { button: t('findAgain') });
    out.classList.toggle('mic-msg', !!found && !found.voice && found.key.startsWith('err'));   // a microphone problem: the shared warning box
    go.textContent = t(found ? 'findAgain' : 'findGo');
  }
  function stop() {
    if (!finding) return;
    finding = found = null;
    go.disabled = false;
    release();
    show();
  }
  opener.addEventListener('click', () => {
    const open = box.hidden;
    box.hidden = !open;
    opener.setAttribute('aria-expanded', String(open));
    if (open) go.focus(); else stop();
  });
  go.addEventListener('click', async () => {
    if (finding) return;
    go.disabled = true; out.textContent = '';
    const mine = finding = { heard: [], frames: 0, on: false };
    const res = await listen();
    if (finding !== mine) { if (!finding) release(); return; }   // closed while the browser was asking
    if (!res.ok) { finding = null; go.disabled = false; found = res.key ? { key: res.key } : null; show(); return; }
    mine.on = true;
    const start = nowS();
    const tick = () => {
      if (finding !== mine) return;
      const left = Math.ceil(SECONDS - (nowS() - start));
      if (left > 0) { go.textContent = tf('findListening', { n: left }); setTimeout(tick, 200); return; }
      const { heard, frames } = mine;
      finding = null;
      go.disabled = false;
      release();
      const secs = frames ? SECONDS * heard.length / frames : 0;
      heard.sort((a, b) => a - b);
      if (heard.length < 20 || secs < ENOUGH) { found = { key: 'findNothing' }; show(); return; }
      const voice = voiceFromSpeech(heard[heard.length >> 1]);
      found = { voice };
      show();
      onVoice(voice);
    };
    tick();
  });
  return {
    frame(freq) { if (finding && finding.on) { finding.frames++; if (freq > 0) finding.heard.push(freqToMidi(freq)); } },
    stop, show, busy: () => !!finding,
  };
}
