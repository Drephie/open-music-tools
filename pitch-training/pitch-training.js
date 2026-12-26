/* pitch-training/pitch-training.js: Pitch Training (spec:
 * specs/pitch-training.md). The exercises and rounds are ./exercises.js and
 * the scoring ./score.js; the microphone is shared/pitch.js, the voice's line
 * shared/pitch-line.js, the graph shared/ui/pitch-graph.js; the piano is
 * shared/sound.js and the clicks shared/transport.js. This file is the
 * screen: the controls, running the rounds (sounds scheduled a moment ahead on
 * the audio clock, everything else on the page's clock), the status line, the
 * two views, the settings, windows and keyboard.
 */
import { startPitch, freqToMidi as toMidi } from '../shared/pitch.js';
import { midiToFreq } from '../shared/theory.js';
import { startAudio, createRack } from '../shared/sound.js';
import { createClicks } from '../shared/transport.js';
import { LANGUAGES, mergeStrings, createI18n } from '../shared/ui/i18n.js';
import { HUB_STRINGS } from '../shared/ui/strings.js';
import { setupCustomSelects } from '../shared/ui/select.js';
import { createModalManager } from '../shared/ui/modal.js';
import { accidentalHtml, prettyName } from '../shared/ui/accidentals.js';
import { THEMES, LANGUAGE_NAMES, PATREON_URL, DESIGNER_URL, REPO_URL, loadSettings, saveSettings, applyTheme, closeOnBackdrop, createSupportPrompt, loadLook, saveLook, watchLook, hubNames, watchNames, spaceIsFor } from '../shared/ui/page.js';
import { registerHubWorker } from '../shared/offline.js';
import { startGlass, isGlass } from '../shared/ui/glass.js';
import { createVoiceFinder } from '../shared/ui/voice-finder.js';
import { VOICE_ORDER } from '../shared/voice-type.js';
import { createMicNotice, micErrorKey } from '../shared/ui/mic-notice.js';
import { pageSound } from '../shared/audio-session.js';
import { createTrace, fitView, SENSITIVITY, createLoudnessGate, levelDb } from '../shared/pitch-line.js';
import { createGraphView } from '../shared/ui/pitch-graph.js';
import { EXERCISES, NEW, LEVELS, exerciseById, digits, VOICES, SPEEDS, FAR_CHOICES, clampStart, startRange, roundStarts, roundPlan, keyNames, startName } from './exercises.js';
import { TOLERANCE, LATE, judgeRound, judgePart, prepare, fillOf, summary } from './score.js';
import { TRAINING_STRINGS } from './strings.js';

const $ = (id) => document.getElementById(id);
const SETTINGS_KEY = 'pitch-training.settings.v1';
const MIN_FREQ = 50, MAX_FREQ = 2000;      // a little under La1 to above Si6
const VIEW_LOW = 33, VIEW_HIGH = 95;        // the notes the graph can show (La1..Si6)
const AHEAD = 0.12;                         // sounds are handed to the audio clock this far ahead (s)
const LEAD = 0.5;                           // the first round starts this long after Start is ready
const nowS = () => performance.now() / 1000;
const pcOf = (m) => ((Math.round(m) % 12) + 12) % 12;

// --- SETTINGS (remembered in this browser only; nothing sung and no score is kept) ---
function readSettings() {
  const s = loadSettings(SETTINGS_KEY);
  const ex = exerciseById(s.ex).id;
  const far = FAR_CHOICES.includes(s.far) ? s.far : 5;
  // The voice type chosen here, else the one chosen in the Harmony Trainer; with neither, the first Start asks.
  const own = Object.hasOwn(VOICES, s.voice) ? s.voice : null, there = loadSettings('harmony-trainer.settings.v1').voice;
  const voice = own || (Object.hasOwn(VOICES, there) ? there : 'soprano');
  return {
    ex, voice, far, asked: s.asked === true || !!own || voice === there,
    start: clampStart(Number.isFinite(s.start) ? s.start : VOICES[voice], exerciseById(ex), far),
    speed: Object.hasOwn(SPEEDS, s.speed) ? s.speed : 'medium',
    hearing: s.hearing === 'along' ? 'along' : 'listen',
    view: s.view === 'scroll' ? 'scroll' : 'whole',
    precise: s.precise === true,
    solfege: typeof s.solfege === 'boolean' ? s.solfege : null,   // null: follows the language
    sens: Object.hasOwn(SENSITIVITY, s.sens) ? s.sens : 'normal',
  };
}
const settings = readSettings();
// Theme and language are one choice for the whole hub.
Object.assign(settings, loadLook(loadSettings(SETTINGS_KEY)));
const save = () => !NEW && saveSettings(SETTINGS_KEY, settings);   // with ?new (exercises Drephie hasn't tried yet) nothing is saved
if (hubNames()) settings.solfege = hubNames() === 'solfege';   // one choice for every tool
const solfege = () => (settings.solfege === null ? settings.lang !== 'en' : settings.solfege);
const tol = () => (settings.precise ? TOLERANCE.precise : TOLERANCE.normal);

const i18n = createI18n({
  strings: mergeStrings(HUB_STRINGS, TRAINING_STRINGS),
  getLang: () => settings.lang,
  vars: { patreon: PATREON_URL, instagram: DESIGNER_URL, repo: REPO_URL },
});
const { t, tf } = i18n;

const statusEl = document.querySelector('.status'), mainEl = $('status-main'), subEl = $('status-sub'), againEl = $('status-last'), dotEl = $('beat-dot'), srEl = $('sr-status');
const goBtn = $('go-btn'), goLabel = $('go-label');
const exSelect = $('ex-select'), voiceSelect = $('voice-select'), speedSeg = $('speed-seg');
const startDown = $('start-down'), startUp = $('start-up'), startNote = $('start-note'), startNameEl = $('start-name'), startOctEl = $('start-oct');
const canvas = $('graph-canvas');
const themeSelect = $('theme-select'), langSelect = $('lang-select');
const namesSeg = $('names-seg'), hearSeg = $('hear-seg'), viewSeg = $('view-seg'), tolSeg = $('tol-seg'), farSeg = $('far-seg'), sensSeg = $('sens-seg'), levelEl = $('level');
const settingsModal = $('settings-modal'), aboutModal = $('about-modal'), supportModal = $('support-modal');

// --- SOUND: the piano, the clicks and the gliding tone for slides ---
let rack = null, rackLoading = null, clicks = null, glide = null, pianoMsg = null;
function loadRack() {
  if (!rackLoading) {
    rackLoading = createRack()
      .then((r) => {
        rack = r;
        clicks = createClicks();
        clicks.setVolume(0.6);
        // A piano can't glide: slides are played by a soft tone that can.
        glide = new Tone.Synth({ oscillator: { type: 'triangle' }, envelope: { attack: 0.06, decay: 0.1, sustain: 0.9, release: 0.25 } }).connect(r.master);
        glide.volume.value = -6;
        if (pianoMsg === 'loadFailed') pianoMsg = null;
        render(true);
        return r;
      })
      .catch((err) => { rackLoading = null; pianoMsg = 'loadFailed'; render(true); throw err; });
  }
  return rackLoading;
}
// Browsers allow sound only after a tap (for a finger: its lift), a click or a key.
const unlockAudio = () => { if (Tone.context.state !== 'running') startAudio(); };
['pointerup', 'touchend', 'click', 'keydown'].forEach((ev) => window.addEventListener(ev, unlockAudio, true));

pageSound({ isPlaying: () => wanted || finder.busy(), stop: () => { finder.stop(); if (wanted) stopRun(); else silence(); } });

// How late the speakers are: sounds are started this much early, so they are
// heard when the screen shows them.
function outLatency() {
  const c = Tone.context.rawContext;
  return Math.min(0.3, Math.max(0, (c && (c.outputLatency || c.baseLatency)) || 0));
}

function playSound(s, lat) {
  const at = Tone.immediate() + Math.max(0, s.at - lat - nowS());
  if (s.kind === 'click') clicks.play('wood', at, s.level);
  else if (s.kind === 'note') rack.instruments.piano.triggerAttackRelease(midiToFreq(s.midi), Math.max(0.3, s.dur * 0.92), at);
  else if (s.kind === 'glide') {
    const [first, ...rest] = s.points;
    glide.triggerAttack(midiToFreq(first[1]), at);
    for (const [pt, m] of rest) glide.frequency.exponentialRampToValueAtTime(midiToFreq(m), at + (pt - s.at));
    glide.triggerRelease(at + s.dur);
  }
}

function silence() {
  if (!rack) return;
  const now = Tone.immediate();
  rack.silence();   // cut at once, reverb tail included
  glide.frequency.cancelScheduledValues(now);
  glide.triggerRelease(now);
}

// A single note: the starting note, or a piano key on the graph.
let pendingNote = null, pressed = null, pressedUntil = 0;
function playNote(midi) {
  unlockAudio();
  if (!rack) {
    pendingNote = midi;
    pianoMsg = 'loading';
    render(true);
    loadRack().then(() => { if (pendingNote === midi) { pendingNote = null; pianoMsg = null; playNote(midi); } }).catch(() => {});
    return;
  }
  rack.instruments.piano.releaseAll(Tone.immediate());
  rack.instruments.piano.triggerAttackRelease(midiToFreq(midi), 1.6, Tone.immediate());
  pressed = midi;
  pressedUntil = nowS() + 1.6;
  render(true);
  requestDraw();
}

// --- THE MICROPHONE AND THE LINE ---
// Times are on the page's clock (performance.now, in seconds). Frames carry the
// microphone's clock: `offset` maps one to the other (the smallest delay seen),
// and half the analysis window is taken off (a frame describes the sound in its window).
const trace = createTrace({ seconds: 120 });
const loudness = createLoudnessGate();
let listener = null, wanted = false, errorKey = null, offset = Infinity, rms = 0;
// No microphone (refused, missing, busy): the exercise still plays to sing along, unscored.
let noMic = false, micErr = null;

function onFrame(frame) {
  offset = Math.min(offset, nowS() - frame.time);
  const time = frame.time + offset - (listener ? listener.windowSeconds / 2 : 0.025);
  rms = frame.rms;
  const freq = loudness.next(frame.freq, frame.rms, SENSITIVITY[settings.sens]);
  // Only the singing is drawn and scored: from just before a round's first
  // note to its last note's end (plus the time a late singer may take).
  const r = run && roundAt(time);
  const singing = r && time >= r.t0 + r.plan.sing - 0.3 && time <= r.t0 + r.plan.result + LATE + 0.1;
  trace.push(time, singing && freq > 0 ? toMidi(freq) : NaN);
}

// --- RUNNING THE ROUNDS ---
// run: { ex, rounds: [{ i, start, plan, t0, result, live, fill, octave }], sounds, next, end, good, total }
let run = null, lastRun = null, timer = 0;

function makeRun(t0) {
  const ex = exerciseById(settings.ex), bpm = SPEEDS[settings.speed];
  let at = t0;
  const sounds = [];
  const rounds = roundStarts(settings.start, settings.far).map((start, i) => {
    const plan = roundPlan(ex, start, bpm, settings.hearing);
    const r = { i, start, plan, t0: at, result: null, live: [], fill: null, octave: 0, liveAt: 0 };
    for (const s of plan.sounds) {
      const abs = { ...s, at: at + s.time };
      if (s.points) abs.points = s.points.map(([pt, m]) => [at + pt, m]);
      sounds.push(abs);
    }
    at += plan.end;
    return r;
  });
  return { ex, rounds, sounds, next: 0, end: at, good: 0, total: 0, stopped: false };
}

function roundAt(time) {
  const rs = run.rounds;
  return rs.find((r) => time < r.t0 + r.plan.end) || rs[rs.length - 1];
}

function phaseAt(now) {
  if (!run) return null;
  const r = roundAt(now), p = r.plan, k = now - r.t0;
  let phase;
  if (p.demo !== null && k < p.countIn) phase = 'listen';
  else if (k < p.sing) phase = 'count';
  else if (!r.result) phase = 'sing';
  else phase = 'result';
  return { r, k, phase };
}

function pointsOf(r) {
  const s = r.t0 + r.plan.sing, last = r.t0 + r.plan.result + LATE + 0.15, pts = [];
  trace.forEach(s - 0.5, last, (time, m) => { if (time >= s - 0.5 && time <= last) pts.push([time - s, m]); });
  return pts;
}

function judge(r) {
  if (noMic) { r.result = { good: 0, total: 0, octave: 0, results: [], unscored: true }; return; }
  r.result = judgeRound(r.plan.parts, pointsOf(r), tol());
  r.octave = r.result.octave;
  run.good += r.result.good;
  run.total += r.result.total;
  announce(`${tf('inTune', { n: r.result.good, total: r.result.total })}. ${tipText(r)}`);
}

// Every 25 ms while running: hand the next sounds to the audio clock, score
// the rounds that have ended, and finish after the last one.
function tick() {
  if (!run) return;
  const now = nowS(), lat = outLatency();
  while (run.next < run.sounds.length && run.sounds[run.next].at - lat < now + AHEAD) playSound(run.sounds[run.next++], lat);
  for (const r of run.rounds) if (!r.result && now > r.t0 + r.plan.result + LATE + 0.05) judge(r);
  if (now >= run.end) stopRun(true);
}

// Each start has a number: a microphone that arrives for an older start (Start,
// Stop, Start again while the browser is asking) is stopped, never left running.
const micNotice = createMicNotice({ t, retry: () => (modals.current() === voiceModal ? $('find-go').click() : startRun()) });
let startId = 0;
async function startRun() {
  if (wanted) return;
  micNotice.hide();
  wanted = true;
  const id = ++startId;
  errorKey = null;
  noMic = false;
  micErr = null;
  lastRun = null;
  canvas.style.cursor = '';
  startAudio();                 // inside the tap: the sound system may start
  showButtons();
  render(true);
  let l;
  try {
    // No await before this: the microphone's sound system must start inside the tap.
    l = await startPitch({
      onFrame, minFreq: MIN_FREQ, maxFreq: MAX_FREQ,
      onEnd: (reason) => { stopRun(); micNotice.show(reason); },
    });
  } catch (err) {
    if (id !== startId) return;
    if (micNotice.show(err.reason)) { stopRun(); return; }
    // The exercise plays anyway, to sing along; why there is no microphone shows at the end.
    noMic = true;
    micErr = micErrorKey(err);
  }
  if (!noMic) {
    if (!wanted || id !== startId) { l.stop(); return; }   // Stop (or Stop and Start) was tapped while the browser was asking
    listener = l;
    offset = Infinity;
    loudness.reset();
  }
  if (!wanted || id !== startId) return;
  keepScreenAwake(true);
  if (!rack) {
    pianoMsg = 'loading';
    render(true);
    try { await loadRack(); } catch { stopRun(); return; }
    pianoMsg = null;
    if (!wanted || id !== startId) return;
  }
  trace.break(nowS());
  run = makeRun(nowS() + LEAD);
  lastSpoken = '';
  timer = setInterval(tick, 25);
  tick();
  render(true);
  requestDraw();
}

function stopRun(finished = false) {
  wanted = false;
  clearInterval(timer);
  timer = 0;
  if (run) {
    if (finished) for (const r of run.rounds) if (!r.result) judge(r);
    run.stopped = !finished;
    run.noMic = noMic;
    if (finished && !noMic) run.sum = summary(run.rounds.map((r) => ({ start: r.start, parts: r.plan.parts, results: r.result.results })));
    lastRun = run;
    run = null;
  }
  silence();
  if (listener) { listener.stop(); listener = null; }
  trace.break(nowS());
  keepScreenAwake(false);
  if (pianoMsg === 'loading') pianoMsg = null;
  if (noMic) errorKey = micErr;   // now say why there was no microphone, and how to allow it
  showButtons();
  render(true);
  if (lastRun && finished && !lastRun.noMic) announce(`${doneText(lastRun)}. ${sumText(lastRun)}`);
  requestDraw();
}

const toggle = () => (wanted ? stopRun() : settings.asked ? startRun() : askVoice(goBtn, true));

function showButtons() {
  goBtn.classList.toggle('on', wanted);
  goBtn.setAttribute('aria-pressed', String(wanted));
  goLabel.textContent = t(wanted ? 'stop' : 'start');
}

// Listening stops when the page stays hidden for a second (another app,
// another tab), so the microphone sign goes off.
let hiddenTimer = 0;
document.addEventListener('visibilitychange', () => {
  clearTimeout(hiddenTimer);
  if (document.visibilityState === 'hidden' && (wanted || finder.busy())) hiddenTimer = setTimeout(() => { finder.stop(); if (wanted) stopRun(); }, 1000);
});

// Keep the phone screen on while running (where the browser allows it).
let wakeLock = null;
let wakeWanted = false;
async function keepScreenAwake(on) {
  wakeWanted = on;
  try {
    if (on && !wakeLock && 'wakeLock' in navigator) {
      const lock = await navigator.wakeLock.request('screen');
      // Stopped while the browser was granting it: let the screen sleep after all.
      if (!wakeWanted) { lock.release(); return; }
      wakeLock = lock;
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } else if (!on && wakeLock) {
      const lock = wakeLock;
      wakeLock = null;
      await lock.release();
    }
  } catch { wakeLock = null; }
}

// --- THE STATUS LINE ---
function noteName(r, m) { return prettyName(keyNames(r.start, solfege(), exerciseById(settings.ex))[pcOf(m)] || ''); }

// A few notes low or high: named when they are one or two ("Mi and Sol were a little low").
function fewText(tip, names) {
  const end = (tip.dir === 'low' ? 'Low' : 'High') + (tip.far ? 'Far' : '');
  const each = [...new Set(names)];
  if (each.length > 2 || each.includes('')) return t('tipFew' + end);
  return tf((each.length === 1 ? 'tipOne' : 'tipTwo') + end, { note: each[0], other: each[1] });
}

function tipText(r) {
  const tip = r.result.tip;
  if (tip.kind === 'all') return t('tipAll');
  if (tip.kind === 'nothing') return t('tipNothing');
  if (tip.kind === 'quiet') return t('tipQuiet');
  if (tip.kind === 'mixed') return t('tipMixed');
  if (tip.kind === 'few') return fewText(tip, tip.parts.map((i) => { const q = r.plan.parts[i]; return q.m0 === q.m1 ? noteName(r, q.m0) : ''; }));
  if (tip.kind === 'most') return t((tip.dir === 'low' ? 'tipMostLow' : 'tipMostHigh') + (tip.far ? 'Far' : ''));
  const p = r.plan.parts[tip.part];
  const note = p.m0 !== p.m1 ? t(p.m1 > p.m0 ? 'slideUp' : 'slideDown') : noteName(r, p.m0);
  const key = tip.dir === 'low' ? (tip.far ? 'tipOneLowFar' : 'tipOneLow') : (tip.far ? 'tipOneHighFar' : 'tipOneHigh');
  return tf(key, { note });
}

function octaveText(k) {
  if (!k) return '';
  const n = Math.abs(k);
  return n === 1 ? t(k < 0 ? 'octLower' : 'octHigher') : tf(k < 0 ? 'octsLower' : 'octsHigher', { n });
}

// "Well done" only from 70% in tune.
const doneText = (r) => tf(r.total > 0 && r.good / r.total >= 0.7 ? 'done' : 'inTune', { n: r.good, total: r.total });
// What to work on, once the last round is over: the note that was off most often (or which way the misses
// leaned), and from which starting note it got harder.
function sumText({ sum }) {
  if (!sum) return t('doneSub');
  if (sum.nothing) return t('tipNothing');
  const out = [], n = sum.note;
  if (n) {
    const note = { first: 'noteFirst', last: 'noteLast', top: 'noteTop', slideUp: 'slideUp', slideDown: 'slideDown', nth: 'noteNth' }[n.where];
    out.push(tf((n.dir === 'low' ? 'sumLow' : 'sumHigh') + (n.far ? 'Far' : ''), { note: tf(note, { n: n.part + 1 }), n: n.n, g: n.of }));
  } else if (sum.lean) out.push(t(sum.lean === 'low' ? 'leanLow' : 'leanHigh'));
  if (sum.harder) out.push(tf(sum.harder.dir === 'up' ? 'harderUp' : 'harderDown', { note: startLabel(sum.harder.start).text }));
  return out.join(' ') || t('doneSub');
}
// The last round's result stays readable while the next one is played
// (when you sing along at once: while you sing it).
function lastRoundText(ph) {
  const prev = ph && ph.r.i > 0 && ph.phase === (ph.r.plan.demo === null ? 'sing' : 'listen') ? run.rounds[ph.r.i - 1] : null;
  return prev && prev.result && !prev.result.unscored ? tf('lastRound', { n: prev.result.good, total: prev.result.total, tip: tipText(prev) }) : '';
}

const roundsText = () => tf('idleSub', { n: 2 * settings.far + 1, far: settings.far });
const startLabel = (midi) => { const n = startName(midi, solfege(), exerciseById(settings.ex)); return { name: n.name, octave: n.octave, text: `${prettyName(n.name)}${n.octave}` }; };

let last = { main: null, sub: null, again: null, dot: null, msg: null };
let lastSpoken = '';
function announce(text) { if (text && text !== lastSpoken) { srEl.textContent = text; lastSpoken = text; } }

// Text changes only when it needs to; called every frame and on every change.
function render(force = false) {
  const now = nowS();
  let main = '', sub = '', dot = null, msg = false, spoken = '';
  const ph = phaseAt(now);
  if (errorKey) { main = tf(errorKey, { button: t('start') }); msg = true; if (lastRun && lastRun.noMic) sub = t('noMicDone'); }
  else if (pianoMsg === 'loadFailed') { main = t('loadFailed'); msg = true; }
  else if (wanted && !listener && !noMic) main = t('waiting');
  else if (pianoMsg === 'loading') main = t('loading');
  else if (ph) {
    const { r, k, phase } = ph, total = run.rounds.length, round = tf('roundOf', { n: r.i + 1, total });
    const beat = r.plan.beat;
    if (phase === 'listen') { main = t('listen'); const off = noMic && r.i === 0; sub = `${round} · ${off ? t('micOff') : tf('fromNote', { note: startLabel(r.start).text })}`; spoken = off ? `${main} ${t('micOff')}` : main; }
    else if (phase === 'count') {
      const n = Math.max(0, Math.min(3, Math.floor((k - r.plan.countIn) / beat)));
      main = t('yourTurn');
      sub = `<span class="count">${[1, 2, 3, 4].map((i) => `<i class="${i === n + 1 ? 'on' : ''}">${i}</i>`).join('')}</span>`;
      dot = 1 - 0.75 * Math.min(1, (((k - r.plan.countIn) / beat) % 1) * 2.5);
      spoken = main;
    } else if (phase === 'sing') {
      main = t('sing');
      const oct = octaveText(r.octave);
      sub = oct ? `${round} · ${oct}` : round;
      dot = k < r.plan.result ? 1 - 0.75 * Math.min(1, (((k - r.plan.sing) / beat) % 1) * 2.5) : 0.25;
    } else if (r.result.unscored) {
      main = t('noMicRound');
      sub = round;
    } else {
      main = tf('inTune', { n: r.result.good, total: r.result.total });
      const oct = octaveText(r.result.octave);
      sub = tipText(r) + (oct ? ` · ${oct}` : '');
    }
  } else if (lastRun && !lastRun.stopped) { main = doneText(lastRun); sub = sumText(lastRun); }
  else if (lastRun) { main = t('stopped'); sub = lastRun.total ? tf('inTune', { n: lastRun.good, total: lastRun.total }) : roundsText(); }
  else { main = t('idle'); sub = roundsText(); }

  if (force || main !== last.main) { mainEl.textContent = main; mainEl.classList.toggle('piano-keys', main === t('loading')); last.main = main; }
  if (force || sub !== last.sub) { subEl.innerHTML = sub; subEl.hidden = !sub; last.sub = sub; }
  const again = lastRoundText(ph);
  if (force || again !== last.again) { againEl.innerHTML = again; againEl.hidden = !again; last.again = again; }
  // On a phone it takes the round's line while the piano plays: there is no room for both.
  statusEl.classList.toggle('with-last', !!again && ph.phase === 'listen');
  const dotOn = dot !== null;
  if (force || dotOn !== (last.dot !== null)) dotEl.hidden = !dotOn;
  if (dotOn) dotEl.style.opacity = dot.toFixed(2);
  last.dot = dot;
  if (force || msg !== last.msg) { statusEl.classList.toggle('msg', msg); last.msg = msg; }
  if (spoken) announce(spoken);
  else if (msg || (!ph && !(lastRun && !lastRun.stopped))) announce(main);
}

// --- THE GRAPH ---
const view = createGraphView(canvas);
let low = 57, high = 70;

function readLook() {
  const cs = getComputedStyle(document.body);
  view.setLook({
    glass: isGlass(), wait: parseFloat(cs.getPropertyValue('--note-wait')) || 0,
    text: cs.getPropertyValue('--color-text'), accent: cs.getPropertyValue('--color-tune'), line: cs.getPropertyValue('--color-tune-line'),
    page: cs.getPropertyValue('--bg-page'), font: cs.getPropertyValue('--font-main'),
    keys: { white: cs.getPropertyValue('--key-white'), whiteText: cs.getPropertyValue('--key-white-text'), black: cs.getPropertyValue('--key-black'), blackText: cs.getPropertyValue('--key-black-text') },
  });
}

// The round on screen when nothing runs: the last one sung, or the first one of the exercise as set.
function idleRound() {
  if (lastRun) {
    const sung = lastRun.rounds.filter((r) => r.result);
    if (sung.length) return sung[sung.length - 1];
  }
  const plan = roundPlan(exerciseById(settings.ex), settings.start, SPEEDS[settings.speed], settings.hearing);
  return { i: 0, start: settings.start, plan, t0: 0, result: null, live: [], fill: null, octave: 0 };
}

// While a round is sung: the stretches in tune so far, and each note's state once it is over.
function updateLive(r, now) {
  if (now - r.liveAt < 0.1) return;
  r.liveAt = now;
  const { octave, points } = prepare(r.plan.parts, pointsOf(r));
  r.octave = octave;
  const k = now - r.t0 - r.plan.sing;
  r.fill = r.plan.parts.map((p) => (p.t0 <= k ? fillOf(p, points, tol()) : null));
  r.plan.parts.forEach((p, i) => { if (!r.live[i] && k > p.t1 + LATE + 0.05) r.live[i] = judgePart(p, points, tol()); });
}

// How a note looks. copy: 'demo' (the piano's notes in the scrolling view),
// 'sing' (yours there), or none (the whole-exercise view, which shows both in turn).
function stateOf(r, i, ph, copy) {
  const p = r.plan.parts[i];
  const sounding = ph && ph.r === r && ph.phase === 'listen' && ph.k - r.plan.demo >= p.t0 && ph.k - r.plan.demo < p.t1;
  if (copy === 'demo') return sounding ? 'sound' : 'idle';
  const res = r.result ? r.result.results[i] : r.live[i];
  if (res) return res.state === 'in' ? 'in' : res.state === 'close' ? 'close' : 'turn';
  if (copy === 'sing') return 'turn';
  if (!ph || ph.r !== r) return 'idle';
  if (ph.phase === 'listen') return sounding ? 'sound' : 'idle';
  return 'turn';
}

const targetOf = (r, i, state, shift = 0, fillOn = true) => {
  const p = r.plan.parts[i];
  return { m0: p.m0, m1: p.m1, t0: p.t0 + shift, t1: p.t1 + shift, state, fill: fillOn && r.fill && r.fill[i] ? r.fill[i].map(([a, b]) => [a + shift, b + shift]) : null };
};

let frameId = 0, lastTime = 0;
function requestDraw() {
  if (!frameId) { lastTime = performance.now(); frameId = requestAnimationFrame(frame); }
}

function frame(nowMs) {
  frameId = 0;
  const dt = Math.min(0.1, (nowMs - lastTime) / 1000);
  lastTime = nowMs;
  const now = nowS(), ph = phaseAt(now);
  render();
  if (pressed !== null && now > pressedUntil) pressed = null;

  let r, targets, start, end, cursor = null, shift = 0, dot = false;
  if (ph && ph.phase === 'sing') updateLive(ph.r, now);
  if (!ph || settings.view === 'whole') {
    // The whole exercise: one round's pattern across the graph, swept once while
    // the piano plays it and once while you sing.
    r = ph ? ph.r : idleRound();
    const D = r.plan.parts[r.plan.parts.length - 1].t1, pad = 0.35 * r.plan.beat;
    start = -pad; end = D + pad;
    shift = r.t0 + r.plan.sing;
    targets = r.plan.parts.map((_, i) => targetOf(r, i, stateOf(r, i, ph)));
    if (ph && ph.phase === 'listen') cursor = ph.k - r.plan.demo;
    else if (ph && ph.phase === 'sing' && ph.k < r.plan.result) { cursor = ph.k - r.plan.sing; dot = true; }
  } else {
    // Scrolling: the notes slide from the right toward a fixed line, both the
    // piano's (listen, then sing) and yours.
    r = ph.r;
    const span = view.layout.seconds;
    start = now - 0.3 * span; end = start + span; cursor = now;
    targets = [];
    for (const q of run.rounds) {
      if (q.t0 > end || q.t0 + q.plan.end < start - 1) continue;
      if (q.plan.demo !== null) q.plan.parts.forEach((_, i) => targets.push(targetOf(q, i, stateOf(q, i, ph, 'demo'), q.t0 + q.plan.demo, false)));
      q.plan.parts.forEach((_, i) => targets.push(targetOf(q, i, stateOf(q, i, ph, 'sing'), q.t0 + q.plan.sing)));
    }
    dot = ph.phase === 'sing';
  }

  // The view fits the notes on screen, with a margin; it moves up and down with the rounds.
  let min = Infinity, max = -Infinity;
  for (const tg of targets) if (tg.t1 > start && tg.t0 < end) { min = Math.min(min, tg.m0, tg.m1); max = Math.max(max, tg.m0, tg.m1); }
  let moving = false;
  if (min <= max) {
    const fit = fitView(min, max, { lowest: VIEW_LOW, highest: VIEW_HIGH });
    low += (fit.low - low) * Math.min(1, dt * 6);
    high += (fit.high - high) * Math.min(1, dt * 6);
    moving = Math.abs(fit.low - low) > 0.01 || Math.abs(fit.high - high) > 0.01;
  }

  // The voice's line, moved into the notes' octave (any octave counts).
  // A round not sung yet shows no line.
  const k = r.result ? r.result.octave : r.octave;
  const line = !ph && !r.result ? { forEach() {} } : k ? { forEach: (a, b, fn) => trace.forEach(a, b, (time, m) => fn(time, m - 12 * k)) } : trace;
  const pcs = [...new Set(r.plan.parts.flatMap((p) => [pcOf(p.m0), pcOf(p.m1)]))];
  const names = keyNames(r.start, solfege(), exerciseById(settings.ex));
  view.draw({ trace: line, start, end, low, high, names, cName: keyNames(60, solfege())[0], keyPcs: pcs, pressed, dot, targets, cursor, traceShift: shift });
  const metering = showLevel(dt);
  if (run || moving || metering || pressed !== null) frameId = requestAnimationFrame(frame);
}

// A piano key on the graph plays its note when nothing runs.
canvas.addEventListener('pointerdown', (e) => {
  if (e.button) return;
  const rect = canvas.getBoundingClientRect(), x = e.clientX - rect.left, y = e.clientY - rect.top;
  if (!wanted && view.onKeys(x)) playNote(Math.round(view.midiAt(y)));
});
canvas.addEventListener('pointermove', (e) => { canvas.style.cursor = !wanted && view.onKeys(e.clientX - canvas.getBoundingClientRect().left) ? 'pointer' : ''; });

window.addEventListener('resize', () => { measure(); requestDraw(); });
document.fonts?.ready.then(() => { measure(); requestDraw(); });

function measure() {
  view.resize();
  fitTitle();
}

// The title on one line, smaller in a long language and a wide font; when
// that would make it tiny, on two lines.
const titleEl = document.querySelector('.tool-title');
function fitTitle() {
  titleEl.classList.remove('two-lines');
  titleEl.style.removeProperty('font-size');
  let size = parseFloat(getComputedStyle(titleEl).fontSize);
  // Never below 18 px on one line: a long title wraps onto two lines instead.
  while (size > 18 && titleEl.scrollWidth > titleEl.clientWidth) titleEl.style.fontSize = `${(size -= 0.5)}px`;
  if (titleEl.scrollWidth <= titleEl.clientWidth) return;
  titleEl.classList.add('two-lines');
  titleEl.style.removeProperty('font-size');
  size = parseFloat(getComputedStyle(titleEl).fontSize);
  const tooBig = () => titleEl.scrollWidth > titleEl.clientWidth || titleEl.getBoundingClientRect().height > 2.5 * size * 1.2;
  while (size > 11 && tooBig()) titleEl.style.fontSize = `${(size -= 0.5)}px`;
}

// --- THE CONTROLS ON THE SCREEN ---
// Changing the exercise, voice, starting note or speed stops a running warm-up.
function changed() {
  if (wanted) stopRun();
  lastRun = null;
  save();
  showChoices();
  render(true);
  requestDraw();
}

function fillExercises() {
  exSelect.innerHTML = LEVELS.map((lv) => `<optgroup label="${t(`lvl_${lv}`)}">${EXERCISES.filter((e) => e.level === lv).map((e) => `<option value="${e.id}">${t(`ex_${e.id}`)} · ${digits(e)}</option>`).join('')}</optgroup>`).join('');
  exSelect.value = settings.ex;
  voiceSelect.innerHTML = Object.keys(VOICES).map((v) => `<option value="${v}">${t(`voice_${v}`)}</option>`).join('') + `<option value="find">${t('voiceFind')}</option>`;
  voiceSelect.value = settings.voice;
}
exSelect.addEventListener('change', () => {
  settings.ex = exSelect.value;
  settings.start = clampStart(settings.start, exerciseById(settings.ex), settings.far);
  changed();
});
function setVoice(v) {
  settings.voice = v;
  settings.asked = true;
  settings.start = clampStart(VOICES[v], exerciseById(settings.ex), settings.far);
  changed();
}
voiceSelect.addEventListener('change', () => {
  if (voiceSelect.value !== 'find') { setVoice(voiceSelect.value); return; }
  voiceSelect.value = settings.voice;   // the list keeps showing the voice in use
  setupCustomSelects();
  if (wanted) stopRun();
  askVoice(voiceSelect.parentElement.querySelector('.select-selected'));
});
function moveStart(by) {
  const next = clampStart(settings.start + by, exerciseById(settings.ex), settings.far);
  if (next === settings.start) return;
  settings.start = next;
  changed();
  playNote(settings.start);
}
startDown.addEventListener('click', () => moveStart(-1));
startUp.addEventListener('click', () => moveStart(1));
startNote.addEventListener('click', () => { if (!wanted) playNote(settings.start); });
[...speedSeg.children].forEach((b) => b.addEventListener('click', () => { settings.speed = b.dataset.speed; changed(); }));

function showStart() {
  const n = startLabel(settings.start), range = startRange(exerciseById(settings.ex), settings.far);
  startNameEl.innerHTML = accidentalHtml(n.name);
  startOctEl.textContent = String(n.octave);
  startNote.setAttribute('aria-label', tf('startHear', { note: n.text }));
  startDown.disabled = settings.start <= range.min;
  startUp.disabled = settings.start >= range.max;
}

function showChoices() {
  const press = (seg, key, value) => [...seg.children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[key] === value)));
  press(speedSeg, 'speed', settings.speed);
  press(namesSeg, 'names', solfege() ? 'solfege' : 'letters');
  press(hearSeg, 'hear', settings.hearing);
  press(viewSeg, 'view', settings.view);
  press(tolSeg, 'tol', settings.precise ? 'precise' : 'normal');
  press(farSeg, 'far', String(settings.far));
  press(sensSeg, 'sens', settings.sens);
  levelEl.style.setProperty('--mark', `${levelPercent(SENSITIVITY[settings.sens])}%`);
  showStart();
}

// --- THE VOICE TYPE: asked at the first Start; later from the list ("Find my voice…") ---
const voiceModal = $('voice-modal'), voiceChips = $('voice-chips'), voiceGo = $('voice-go');
let voicePicked = false, thenStart = false, findMic = null;
function showVoice() {
  voiceChips.innerHTML = VOICE_ORDER.map((v) => `<button type="button" class="chip" data-voice="${v}" aria-pressed="${voicePicked && settings.voice === v}">${t('voice_' + v)}</button>`).join('');
  voiceGo.textContent = t(thenStart ? 'start' : 'voiceDone');
  voiceGo.disabled = !voicePicked;
}
function askVoice(opener, start = false) {
  thenStart = start;
  voicePicked = settings.asked;
  showVoice();
  finder.show();
  modals.open(voiceModal, opener);
}
function pickVoice(v) {
  setVoice(v);
  voiceSelect.value = v;
  setupCustomSelects();
  voicePicked = true;
  showVoice();
}
voiceChips.addEventListener('click', (e) => {
  const v = e.target.closest('[data-voice]')?.dataset.voice;
  if (!v) return;
  pickVoice(v);
  voiceChips.querySelector(`[data-voice="${v}"]`).focus();
});
voiceGo.addEventListener('click', () => { modals.hideAll(); if (thenStart) startRun(); });
const finder = createVoiceFinder({
  t, tf, onVoice(v) { pickVoice(v); voiceGo.scrollIntoView({ block: 'end' }); },   // the answer and Start, on a small phone too
  async listen() {
    micNotice.hide();
    try {
      loudness.reset();
      findMic = await startPitch({ minFreq: MIN_FREQ, maxFreq: MAX_FREQ, onFrame: (f) => finder.frame(loudness.next(f.freq, f.rms, SENSITIVITY[settings.sens])),
        onEnd: (reason) => { finder.stop(); micNotice.show(reason); } });
      return { ok: true };
    } catch (err) { return { ok: false, key: micNotice.show(err.reason) ? null : micErrorKey(err) }; }   // the card says it, or a line in the window
  },
  release() { if (findMic) { findMic.stop(); findMic = null; } },
});

// --- SETTINGS, ABOUT AND PATREON WINDOWS ---
const modals = createModalManager({
  modals: [settingsModal, aboutModal, supportModal, voiceModal],
  onHidden: (was) => { if (was.includes(voiceModal)) { finder.stop(); micNotice.hide(); if (!settings.asked) { settings.asked = true; save(); } } },   // closed without choosing: not asked twice
  escapeAction: (m) => (m === supportModal && support.locked() ? 'ignore' : 'hide'),
});
closeOnBackdrop(modals);
document.querySelectorAll('.modal-header .close-btn').forEach((b) => b.addEventListener('click', () => modals.hideAll()));
// After 30 s untouched, coming back opens the Patreon window (at most every 40 min).
// A running warm-up counts as use, so it never interrupts singing.
const support = createSupportPrompt({ dialog: supportModal, modals, t, isBusy: () => wanted || finder.busy() });
$('settings-btn').addEventListener('click', (e) => { modals.open(settingsModal, e.currentTarget); requestDraw(); });
$('about-btn').addEventListener('click', (e) => modals.open(aboutModal, e.currentTarget));
goBtn.addEventListener('click', toggle);

themeSelect.innerHTML = THEMES.map(([value, key]) => `<option value="${value}" data-i18n="${key}"></option>`).join('');
langSelect.innerHTML = LANGUAGES.map((l) => `<option value="${l}">${LANGUAGE_NAMES[l]}</option>`).join('');
farSeg.innerHTML = FAR_CHOICES.map((n) => `<button type="button" data-far="${n}">${n}</button>`).join('');
function setTheme(theme) {
  settings.theme = theme;
  applyTheme(theme);
  readLook();
  measure();
  requestDraw();
}
themeSelect.addEventListener('change', () => { setTheme(themeSelect.value); save(); saveLook({ theme: settings.theme }); });
langSelect.addEventListener('change', () => { settings.lang = langSelect.value; applyLanguage(); save(); saveLook({ lang: settings.lang }); });
// Chosen on the home page or in another tool, in another tab or before coming Back here.
watchLook((look) => {
  if (look.theme !== settings.theme) { themeSelect.value = look.theme; setTheme(look.theme); setupCustomSelects(); }
  if (look.lang !== settings.lang) { settings.lang = langSelect.value = look.lang; applyLanguage(); }
});

// Choices that change how a warm-up runs stop a running one; the others apply at once.
const segChoice = (seg, key, apply, stops) => [...seg.children].forEach((b) => b.addEventListener('click', () => {
  apply(b.dataset[key]);
  if (stops && wanted) stopRun();
  save();
  showChoices();
  render(true);
  requestDraw();
}));
segChoice(namesSeg, 'names', (v) => { settings.solfege = v === 'solfege'; saveLook({ names: v }); });
watchNames((v) => { settings.solfege = v === 'solfege'; showChoices(); render(true); requestDraw(); });
segChoice(hearSeg, 'hear', (v) => { settings.hearing = v; }, true);
segChoice(viewSeg, 'view', (v) => { settings.view = v; });
segChoice(tolSeg, 'tol', (v) => { settings.precise = v === 'precise'; });
segChoice(farSeg, 'far', (v) => { settings.far = Number(v); settings.start = clampStart(settings.start, exerciseById(settings.ex), settings.far); }, true);
segChoice(sensSeg, 'sens', (v) => { settings.sens = v; });

// The level bar in Settings: -70..-10 dBFS across.
const levelPercent = (db) => Math.max(0, Math.min(100, (db + 70) / 60 * 100));
let shownLevel = 0;
function showLevel(dt) {
  if (modals.current() !== settingsModal) return false;
  const target = listener ? levelPercent(levelDb(rms)) : 0;
  shownLevel += (target - shownLevel) * Math.min(1, dt * (target > shownLevel ? 20 : 6));
  levelEl.style.setProperty('--level', `${shownLevel.toFixed(1)}%`);
  return !!listener || shownLevel > 0.5;
}

function applyLanguage() {
  i18n.apply();
  fillExercises();
  showButtons();
  showChoices();
  fitTitle();
  render(true);
  if (modals.current() === voiceModal) showVoice();
  finder.show();
  setupCustomSelects();   // labels and option texts changed
  requestDraw();
}

// --- KEYBOARD: Space starts and stops, the up and down arrows move the starting note ---
let spaceHandled = false;
document.addEventListener('keydown', (e) => {
  if (modals.current() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  const el = document.activeElement;
  if (el && el.closest && el.closest(e.key === ' ' ? '.custom-select' : '.custom-select, .seg')) return;
  if (e.key === ' ') {
    if (spaceIsFor(goBtn)) return;
    e.preventDefault();   // start/stop, unless Tab brought the person to a button
    spaceHandled = true;
    if (!e.repeat) toggle();
  } else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !wanted) {
    e.preventDefault();
    moveStart(e.key === 'ArrowUp' ? 1 : -1);
  }
});
// Some browsers press a focused button on Space's keyup: stop that too.
document.addEventListener('keyup', (e) => {
  if (e.key === ' ' && spaceHandled) { e.preventDefault(); spaceHandled = false; }
});

// --- START ---
applyTheme(settings.theme);
themeSelect.value = settings.theme;
langSelect.value = settings.lang;
readLook();
startGlass();
applyLanguage();
measure();
requestDraw();
loadRack().catch(() => {});   // the piano samples start loading now, so Start is ready sooner
registerHubWorker('../');
