/* piano/record.js: records what you play (spec: specs/piano.md) with shared/recorder.js,
 * and makes the MP3 with the Vocal Splitter's encoder. Nothing leaves the device.
 *
 *   const takes = createTakes({ settings, t, stage, metronome, ready, rack, onChange })
 *     settings    recClick: the click goes into the file too; recVoice: so does the microphone
 *     ready()     a promise: the sound is awake and the piano loaded. Called inside the tap
 *     rack()      shared/sound.js's rack, or null
 *     onChange()  it began or ended: read .busy, .on
 *   takes.busy, .on, .stop() (the page is left: the recording is thrown away), .retell()
 *
 * With the metronome on, a bar is counted in: the click starts again from beat 1, the
 * recorder runs from the start, and the file is cut LEAD seconds before the bar after it,
 * so a note struck a little early keeps its beginning.
 */
import { createRecorder } from '../shared/recorder.js';
import { saveTake } from '../shared/ui/save-take.js';
import { createMicNotice } from '../shared/ui/mic-notice.js';

const LONGEST = 30 * 60, LEAD = 0.1, KBPS = 192, MP3_RATES = [32000, 44100, 48000];
const HEAD = 44, FRAME = 4;            // the recorder's WAV: 16 bits, two channels
const STRETCH = 1152 * 200;            // samples at a time, about 5 s: whole MP3 frames
const FADE = 0.02;                     // seconds at both ends, so that a cut never clicks
const KNEE = 0.72, TOP = 0.96, MOST = 2;   // piano and click together: straight up to KNEE, never past TOP
const $ = (id) => document.getElementById(id);

/* The WAV without its first `cut` seconds, as an MP3. A stretch at a time: half an hour fits any phone. */
export async function toMp3(wav, cut = 0, onProgress = () => {}) {
  const rate = new DataView(await wav.slice(0, HEAD).arrayBuffer()).getUint32(24, true);
  if (!MP3_RATES.includes(rate)) return null;
  const from = Math.max(0, Math.round(cut * rate)), total = Math.floor((wav.size - HEAD) / FRAME) - from, fade = FADE * rate;
  if (total <= 0) throw new Error('nothing recorded');
  const worker = new Worker(new URL('../vocal-splitter/worker.js', import.meta.url), { type: 'module' });
  const ask = (message, transfer = []) => new Promise((done, fail) => {
    worker.onmessage = ({ data }) => (data.error ? fail(new Error(data.error)) : done(data));
    worker.onerror = (e) => fail(new Error(e.message || 'the worker did not load'));
    worker.postMessage(message, transfer);
  });
  try {
    await ask({ start: { kind: 'mp3', sampleRate: rate, kbps: KBPS } });
    for (let at = 0; at < total; at += STRETCH) {
      const n = Math.min(STRETCH, total - at), start = HEAD + (from + at) * FRAME;
      const data = new Int16Array(await wav.slice(start, start + n * FRAME).arrayBuffer());
      const left = new Float32Array(n), right = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const g = Math.min(1, (at + i) / fade, (total - at - i) / fade) / 32768;
        left[i] = data[i * 2] * g;
        right[i] = data[i * 2 + 1] * g;
      }
      await ask({ add: [left, right] }, [left.buffer, right.buffer]);
      onProgress(Math.min(1, (at + n) / total));
    }
    return (await ask({ end: true })).blob;
  } finally { worker.terminate(); }
}

export function createTakes({ settings, t, stage, metronome, ready, rack, onChange }) {
  const btns = document.querySelectorAll('.rec-btn'), line = $('rec-line');
  const notice = createMicNotice({ t });
  // The cards are drawn on the stage, which is turned on an upright phone.
  const onStage = (id) => { const card = $(id); if (card) stage.append(card); };
  const say = (reason) => { notice.show(reason); onStage('mic-notice'); };
  let state = 'off', left = false, from = null, mix = null, timer = null, done = 0;

  const recorder = createRecorder({ name: 'piano', master: () => mix.out, voiceLost: () => say('voice') });
  const set = (to) => { state = to; show(); onChange(); };

  // The piano and the click, before the recorder: the click's gate is closed while it counts in.
  function mixer() {
    const curve = (u) => { const x = u * MOST, a = Math.abs(x); return a <= KNEE ? x : Math.sign(x) * (KNEE + (TOP - KNEE) * Math.tanh((a - KNEE) / (TOP - KNEE))); };
    const out = new Tone.WaveShaper(curve, 8193), into = new Tone.Gain(1 / MOST).connect(out), gate = new Tone.Gain(0).connect(into);
    const { master } = rack();
    master.connect(into);
    metronome.sendTo(gate);
    return { out, gate, dispose() { try { master.disconnect(into); } catch { /* already */ } metronome.sendTo(null); [gate, into, out].forEach((n) => n.dispose()); } };
  }

  async function start() {
    left = false;
    set('starting');
    notice.hide();
    $('take-card')?.querySelector('.close').click();   // the take before this one: saved
    await ready();
    if (!rack() || left) { set('off'); if (!left) say('recording'); return; }
    mix = mixer();
    if (!await recorder.start({ voice: settings.recVoice })) { mix.dispose(); mix = null; set('off'); say('recording'); return; }
    if (left) { end(); return; }
    from = metronome.playing ? metronome.countIn() : null;
    if (settings.recClick) mix.gate.gain.setValueAtTime(1, from === null ? Tone.immediate() : from - 0.03);
    set('on');
    timer = setInterval(tick, 100);
  }
  const clock = () => Tone.immediate();
  const counting = () => from !== null && clock() < from;
  function tick() {
    // The metronome was stopped in the middle of the count: the recording begins there.
    if (counting() && !metronome.playing) from = clock() + LEAD;
    if (seconds() >= LONGEST) { stop(); return; }
    show();
  }
  const seconds = () => (state !== 'on' ? 0 : from === null ? recorder.seconds : Math.max(0, clock() - from));

  async function end() {
    clearInterval(timer);
    timer = null;
    const early = counting();   // stopped while counting in: nothing was recorded
    set('saving');
    done = 0;
    let file = null;
    try {
      const take = await recorder.stop();
      mix?.dispose();
      mix = null;
      if (take && !left && !early) {
        file = take.file;
        if (file.type === 'audio/wav') {
          const cut = from === null || take.began === undefined ? 0 : from - LEAD - take.began;
          const mp3 = await toMp3(file, cut, (p) => { done = p; show(); });
          if (mp3) file = new File([mp3], file.name.replace(/wav$/, 'mp3'), { type: 'audio/mpeg' });
        }
      } else if (!take && !left && !early) say('recording');
    } catch (err) {
      console.warn('Recording:', err);   // the WAV is still there: a take is never lost
      if (!file) say('recording');
    }
    if (mix) { mix.dispose(); mix = null; }
    from = null;
    set('off');
    if (file && !left) {
      saveTake({ t, file });
      onStage('take-card');
      $('take-card')?.querySelector('.share').focus({ preventScroll: true });
    }
  }
  function stop() { if (state === 'on') end(); }

  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  function show() {
    const on = state === 'on', label = t(on ? 'recStop' : 'recStart');
    for (const b of btns) {
      b.classList.toggle('recording', on);
      b.classList.toggle('counting', on && counting());
      if (b.getAttribute('aria-label') !== label) b.setAttribute('aria-label', label);
      if (state === 'starting' || state === 'saving') b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
      b.querySelector('.rec-time').textContent = !on ? '' : counting() ? String(metronome.beat || 1) : fmt(seconds());
    }
    const text = state === 'saving' && done > 0 ? `${t('recSaving')} ${Math.round(done * 100)}%` : state === 'saving' ? t('recSaving') : on && counting() ? t('recCount') : '';
    if (line.textContent !== text) line.textContent = text;
    line.hidden = !text;
  }
  for (const b of btns) b.addEventListener('click', () => { if (state === 'on') stop(); else if (state === 'off') start(); });
  // Leaving would lose it: Leave or Stay.
  window.addEventListener('beforeunload', (e) => { if (state !== 'off') { e.preventDefault(); e.returnValue = ''; } });

  show();
  return {
    get busy() { return state !== 'off'; },
    get on() { return state === 'on'; },
    stop() { if (state === 'off') return; left = true; stop(); },
    retell: show,
  };
}
