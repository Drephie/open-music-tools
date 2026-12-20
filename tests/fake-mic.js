/* tests/fake-mic.js: made-up microphones for tests/sound-and-mic.html and
 * tests/tools/sound-test.py (a plain script, run before the page's own).
 *
 *   fakeMic.next = ['muted', 'tone']   what the next requests get, in order; the
 *     last one stays: 'tone' (a 220 Hz note), 'muted' (open, silent, and the
 *     browser says so), 'zeros' (open, silent, and nobody says so), 'never' (no
 *     answer), 'refused', 'asleep' (a tone, but the page's AudioContext stops and
 *     can't be woken), 'dozing' (the same, but resume() wakes it)
 *   fakeMic.asked    how many times the page asked
 *   fakeMic.end()    the open microphone ends by itself
 *   fakeMic.mute()   the open microphone is muted from now on
 *   fakeMic.open()   how many are still open: 0 after Stop
 *   fakeMic.types    the audio session's type at each request
 * As Safari does, it refuses the microphone while the audio session is 'playback'.
 */
(() => {
  const Ctx = window.AudioContext, pages = [], tracks = [];
  let mic = null;
  window.AudioContext = class extends Ctx { constructor(...a) { super(...a); pages.push(this); } };
  if (!navigator.audioSession) Object.defineProperty(navigator, 'audioSession', { value: { type: 'auto' } });
  const fake = window.fakeMic = { next: ['tone'], asked: 0, types: [], open: () => tracks.filter((t) => t.readyState === 'live').length };
  const mute = (track, gain) => { gain.gain.value = 0; Object.defineProperty(track, 'muted', { value: true, configurable: true }); track.dispatchEvent(new Event('mute')); };
  let last = null;
  fake.end = () => { last.track.stop(); last.track.dispatchEvent(new Event('ended')); };
  fake.mute = () => mute(last.track, last.gain);
  const realAsk = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = async (wanted) => {
    if (!wanted.audio) return realAsk(wanted);
    fake.asked++;
    fake.types.push(navigator.audioSession.type);
    if (!['auto', 'play-and-record'].includes(navigator.audioSession.type)) throw new DOMException('AudioSession category is not compatible with audio capture.', 'InvalidStateError');
    const kind = fake.next.length > 1 ? fake.next.shift() : fake.next[0];
    if (kind === 'never') return new Promise(() => {});
    if (kind === 'refused') throw new DOMException('no', 'NotAllowedError');
    mic = mic || new Ctx();
    await mic.resume();
    const tone = mic.createOscillator(), gain = mic.createGain(), out = mic.createMediaStreamDestination(), track = out.stream.getAudioTracks()[0];
    tone.frequency.value = 220;
    gain.gain.value = kind === 'zeros' || kind === 'muted' ? 0 : 0.2;
    tone.connect(gain).connect(out);
    tone.start();
    tracks.push(track);
    last = { track, gain };
    if (kind === 'muted') mute(track, gain);
    if (kind === 'asleep' || kind === 'dozing') {
      const page = pages.filter((c) => c.state !== 'closed').at(-1);
      if (kind === 'asleep') page.resume = () => new Promise(() => {});
      setTimeout(() => Ctx.prototype.suspend.call(page), 300);
    }
    return out.stream;
  };
  navigator.permissions.query = async () => ({ state: 'granted' });
})();
