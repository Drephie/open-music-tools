/* piano/metronome.js: the click to play along with (spec: specs/piano.md). Its window
 * (#met-modal) starts and stops it and sets the tempo, the beats and the click's volume;
 * it goes on when the window closes, and the bar's button (.met-btn) flashes on each beat.
 *
 *   const metronome = createMetronome({ settings, save, t, wakeSound, onChange })
 *     settings   the Piano's: metBpm, metBeats, metVolume are read and written
 *     wakeSound() starts the sound, inside the tap (a promise)
 *     onChange() it started or stopped
 *   metronome.countIn() -> the time (the AudioContext's clock) of the bar after the one that starts now:
 *                      it starts again from beat 1. Only while playing. .beat: the beat now, 1 to metBeats
 *   metronome.sendTo(node)   the clicks go there too (a recording); null: no more
 *   metronome.lock(on)       the tempo and the beats can't change: a recording runs
 *   metronome.playing, .stop(), .retell() (the texts, after the language changed)
 *   readMetronome(saved) -> those three settings, checked
 */
import { createClicks, startMetronome, createTapTempo, clampBpm } from '../shared/transport.js';
import { atLimit } from '../shared/ui/page.js';

const BEATS = [2, 3, 4, 6];
const $ = (id) => document.getElementById(id);

export function readMetronome(s) {
  const volume = Math.round(Number(s.metVolume ?? 70));
  return {
    metBpm: clampBpm(Math.round(Number(s.metBpm ?? 100))),
    metBeats: BEATS.includes(s.metBeats) ? s.metBeats : 4,
    metVolume: volume >= 0 && volume <= 100 ? volume : 70,
  };
}

export function createMetronome({ settings, save, t, wakeSound, onChange }) {
  const startBtn = $('met-start'), tapBtn = $('met-tap'), beatsSeg = $('met-beats');
  const bpmOut = $('met-bpm'), bpmSlider = $('met-bpm-slider'), volSlider = $('met-volume'), volOut = $('met-volume-out');
  const barBtns = document.querySelectorAll('.met-btn');
  let clicks = null, loop = null, playing = false, dark = null, beatNow = 0, target = null, locked = false;

  function flash(level) {
    clearTimeout(dark);
    for (const b of barBtns) b.dataset.beat = level;
    dark = setTimeout(() => { for (const b of barBtns) delete b.dataset.beat; }, 110);
  }
  async function start() {
    playing = true;
    show();
    onChange();
    await wakeSound();
    if (!playing) return;   // stopped while the sound was starting
    if (!clicks) { clicks = createClicks(); clicks.setVolume(settings.metVolume / 100); if (target) clicks.output.connect(target); }
    if (!loop) {
      // On a page too busy to plan a click in time, it comes a moment late; planned in the past it wouldn't sound.
      const inTime = { play: (sound, time, level) => clicks.play(sound, Math.max(time, Tone.immediate() + 0.005), level) };
      loop = startMetronome(inTime, {
        beatsPerBar: () => settings.metBeats,
        onBeat: (beat, time, level) => Tone.Draw.schedule(() => { if (playing) { beatNow = beat + 1; flash(level); } }, time),
      });
    }
    fromOne();
  }
  function fromOne() {
    const at = Tone.now() + 0.05;
    Tone.Transport.stop();   // back to 0, so every start begins a bar
    Tone.Transport.bpm.value = settings.metBpm;
    Tone.Transport.start(at);
    beatNow = 1;
    return at;
  }
  function stop() {
    if (!playing) return;
    playing = false;
    Tone.Transport.stop();
    clearTimeout(dark);
    for (const b of barBtns) delete b.dataset.beat;
    show();
    onChange();
  }

  function show() {
    startBtn.classList.toggle('playing', playing);
    $('met-start-label').textContent = t(playing ? 'metStop' : 'metStart');
    for (const b of barBtns) {
      b.classList.toggle('running', playing);
      b.setAttribute('aria-label', playing ? t('metOn').replace('{bpm}', settings.metBpm) : t('metronome'));
    }
  }
  function setBpm(v) {
    if (locked) v = settings.metBpm;
    settings.metBpm = clampBpm(Math.round(v));
    if (playing) Tone.Transport.bpm.value = settings.metBpm;
    bpmOut.textContent = settings.metBpm;
    bpmSlider.value = settings.metBpm;
    bpmSlider.style.setProperty('--fill', `calc(12px + (100% - 24px) * ${(settings.metBpm - 40) / 200})`);
    bpmSlider.setAttribute('aria-valuetext', `${settings.metBpm} BPM`);
    atLimit($('met-slower'), settings.metBpm <= 40);
    atLimit($('met-faster'), settings.metBpm >= 240);
    show();
    save();
  }
  function setBeats(n) {
    if (locked) n = settings.metBeats;
    settings.metBeats = n;
    for (const b of beatsSeg.children) b.setAttribute('aria-pressed', String(Number(b.dataset.beats) === n));
    save();
  }
  function setVolume(v) {
    settings.metVolume = v;
    if (clicks) clicks.setVolume(v / 100);
    volSlider.style.setProperty('--fill', `calc(12px + (100% - 24px) * ${v / 100})`);
    volOut.textContent = `${v}%`;
    save();
  }

  // − and +: one step when let go, and more while held.
  function stepper(btn, by) {
    let timer = null, held = false;
    const over = () => clearTimeout(timer);
    const again = () => { held = true; setBpm(settings.metBpm + by); if (!btn.hasAttribute('aria-disabled')) timer = setTimeout(again, 80); };
    btn.addEventListener('pointerdown', (e) => { if (e.button > 0) return; over(); held = false; timer = setTimeout(again, 420); });
    ['pointerup', 'pointerleave', 'pointercancel', 'blur'].forEach((ev) => btn.addEventListener(ev, over));
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
    btn.addEventListener('click', (e) => { if (!held || !e.detail) setBpm(settings.metBpm + by); held = false; });   // detail 0: Enter
  }
  stepper($('met-slower'), -1);
  stepper($('met-faster'), 1);
  bpmSlider.addEventListener('input', () => setBpm(Number(bpmSlider.value)));

  // Tapping counts when the finger comes down, so the timing is exact; a tap that became a scroll never was.
  const taps = createTapTempo();
  let finger = null, before = 0;
  function tap() {
    before = settings.metBpm;
    tapBtn.classList.remove('tapped');
    void tapBtn.offsetWidth;
    tapBtn.classList.add('tapped');
    const bpm = taps.tap();
    if (bpm) setBpm(bpm);
  }
  tapBtn.addEventListener('pointerdown', (e) => { if (e.button > 0) return; e.preventDefault(); finger = e.pointerId; tap(); });
  tapBtn.addEventListener('pointercancel', (e) => { if (e.pointerId !== finger) return; finger = null; taps.undo(); setBpm(before); });
  tapBtn.addEventListener('click', (e) => { if (!e.detail) tap(); });

  startBtn.addEventListener('click', () => (playing ? stop() : start()));
  beatsSeg.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setBeats(Number(b.dataset.beats)); });
  volSlider.addEventListener('input', () => setVolume(Number(volSlider.value)));

  volSlider.value = settings.metVolume;
  setBpm(settings.metBpm);
  setBeats(settings.metBeats);
  setVolume(settings.metVolume);
  return {
    get playing() { return playing; },
    get beat() { return beatNow; },
    stop, retell: show,
    countIn: () => fromOne() + settings.metBeats * 60 / settings.metBpm,
    sendTo(node) {
      if (target && clicks) try { clicks.output.disconnect(target); } catch { /* already */ }
      target = node;
      if (target && clicks) clicks.output.connect(target);
    },
    lock(on) {
      locked = on;
      for (const el of [tapBtn, bpmSlider, $('met-slower'), $('met-faster'), ...beatsSeg.children]) el.disabled = on;
    },
  };
}
