/* vocal-tuner/vocal-tuner.js: Pitch Detection, the old Vocal Tuner and Pitch
 * Detector in one page (specs/vocal-tuner.md, specs/pitch-detector.md,
 * specs/pitch-detection.md). One microphone, two views:
 *   Tuner: the note, the cents, the 3D wave ball (./ball.js);
 *   Graph: the line of your pitch over time with piano keys down the side
 *          (shared/pitch-line.js, shared/ui/pitch-graph.js, the piano is shared/sound.js).
 * The microphone and the pitch come from shared/pitch.js. Both views are fed by
 * every frame, whichever is showing, so switching while listening loses nothing
 * and the Graph can look back at what you sang while the Tuner was on.
 * This file is the screen: the two views, the settings, windows and keyboard.
 */
import { startPitch, createPitchSmoother, nearestNote, freqToMidi as toMidi, WAVEFORM_SIZE } from '../shared/pitch.js';
import { commonNoteName, midiToFreq, parseKey, MAJOR_SCALE_STEPS, MINOR_SCALE_STEPS } from '../shared/theory.js';
import { startAudio, createRack } from '../shared/sound.js';
import { LANGUAGES, mergeStrings, createI18n } from '../shared/ui/i18n.js';
import { HUB_STRINGS } from '../shared/ui/strings.js';
import { setupCustomSelects } from '../shared/ui/select.js';
import { createModalManager } from '../shared/ui/modal.js';
import { THEMES, LANGUAGE_NAMES, PATREON_URL, DESIGNER_URL, REPO_URL, loadSettings, saveSettings, applyTheme, aboutAndHelp, closeOnBackdrop, createSupportPrompt, loadLook, saveLook, watchLook, hubNames, watchNames, spaceIsFor } from '../shared/ui/page.js';
import { registerHubWorker } from '../shared/offline.js';
import { startGlass, isGlass } from '../shared/ui/glass.js';
import { createMicNotice, micErrorKey } from '../shared/ui/mic-notice.js';
import { withMouse } from '../shared/media-errors.js';
import { pageSound, soundType } from '../shared/audio-session.js';
import { waveShape } from '../shared/wave.js';
import { accidentalHtml, prettyName } from '../shared/ui/accidentals.js';
import { createHearing, showHearing, createSteadyWords } from '../shared/ui/hearing.js';
import { createTrace, laneNames, fitView, KEY_CHOICES, keyLabel, SENSITIVITY, createLoudnessGate, levelDb } from '../shared/pitch-line.js';
import { createGraphView } from '../shared/ui/pitch-graph.js';
import { createWaveBall, RING_POINTS } from './ball.js';
import { TUNER_STRINGS } from './strings.js';

const $ = (id) => document.getElementById(id);
const SETTINGS_KEY = 'vocal-tuner.settings.v1';
const OLD_GRAPH_KEY = 'pitch-detector.settings.v1';   // the Pitch Detector's own settings, passed on once
// In tune within ±10 cents, or ±5 in Hard mode (Drephie, after the phone test).
const tolerance = () => (settings.hard ? 5 : 10);
const MIN_FREQ = 50, MAX_FREQ = 2000;   // a little under La1 to about Si6
const LOWEST = 33, HIGHEST = 95;         // the notes the graph can show (La1..Si6)
const RING_EVERY = 0.065;                // seconds between new rings of the ball
const REF_SECONDS = 2;                   // a tapped piano key sounds this long
const REF_QUIET = 0.35;                  // and the line waits this much longer (the room's echo)
const nowS = () => performance.now() / 1000;

// --- SETTINGS (remembered in this browser only; nothing sung is kept) ---
function readSettings() {
  const s = loadSettings(SETTINGS_KEY), old = loadSettings(OLD_GRAPH_KEY);
  const pick = (name) => (name in s ? s[name] : old[name]);   // the Pitch Detector's choices count until this page saves its own
  return {
    solfege: typeof pick('solfege') === 'boolean' ? pick('solfege') : null,   // null: follows the language
    speed: s.speed === 'quick' ? 'quick' : 'calm',
    hard: s.hard === true,
    key: KEY_CHOICES.includes(pick('key')) ? pick('key') : 'none',
    sens: pick('sens') in SENSITIVITY ? pick('sens') : 'normal',
    view: s.view === 'graph' ? 'graph' : 'tuner',
  };
}
const settings = readSettings();
// Theme and language are one choice for the whole hub; what this tool saved before is passed on.
Object.assign(settings, loadLook(loadSettings(SETTINGS_KEY)));
const save = () => saveSettings(SETTINGS_KEY, settings);
if (hubNames()) settings.solfege = hubNames() === 'solfege';   // one choice for every tool
const solfege = () => (settings.solfege === null ? settings.lang !== 'en' : settings.solfege);

const i18n = createI18n({
  strings: mergeStrings(HUB_STRINGS, TUNER_STRINGS),
  getLang: () => settings.lang,
  vars: { patreon: PATREON_URL, instagram: DESIGNER_URL, repo: REPO_URL },
});
const { t, tf } = i18n;

// The view: ?view=graph (the old Pitch Detector address) first, then the one used last.
const askedView = new URLSearchParams(location.search).get('view');
let curView = askedView === 'graph' || askedView === 'tuner' ? askedView : settings.view;

const tunerEl = $('tuner-view'), stageEl = document.querySelector('.stage');
const noteEl = $('note'), nameEl = $('note-name'), octEl = $('note-oct'), promptEl = $('prompt'), sayEl = $('say'), dotEl = $('dot'), statusEl = $('status');
const gReadoutEl = document.querySelector('.g-readout'), gNoteEl = $('g-note'), gNameEl = $('g-note-name'), gOctEl = $('g-note-oct'), gCentsEl = $('g-cents'), gPromptEl = $('g-prompt');
const listenBtn = $('listen-btn'), listenLabel = $('listen-label'), pauseBtn = $('pause-btn');
const graphEl = $('graph'), graphCanvas = $('graph-canvas');
const viewSeg = $('view-seg');
const themeSelect = $('theme-select'), langSelect = $('lang-select'), keySelect = $('key-select'), namesSeg = $('names-seg'), movementSeg = $('movement-seg'), toleranceSeg = $('tolerance-seg'), sensSeg = $('sens-seg');
const levelEl = $('level');
const settingsModal = $('settings-modal'), aboutModal = $('about-modal'), helpModal = $('help-modal'), supportModal = $('support-modal');

// --- THE LINE (the Graph's) ---
// Times are on the page's clock (performance.now, in seconds). Frames carry the
// microphone's clock: `offset` maps one to the other (the smallest delay seen).
const trace = createTrace({ seconds: 120 });
let refs = [];               // { midi, t0, t1 }: notes heard from the piano
let quietUntil = 0;          // the line waits while a tapped key sounds
let paused = false, viewEnd = 0, frozenAt = 0;   // looking back: the right edge, and how far forward it can go
let offset = Infinity;

// --- LISTENING ---
let listener = null, wanted = false, errorKey = null;
let smoother = createPitchSmoother({ speed: settings.speed });     // the Tuner's note: Calm or Quick
const lineSmoother = createPitchSmoother({ speed: 'calm' });       // the Graph's note at the top
let tunerShown = null;       // { freq } for the Tuner, or null
let lineShown = null;        // { freq } for the note at the top of the Graph, or null
// Microphone sensitivity (Settings, Graph): sounds quieter than it are not singing.
const loudness = createLoudnessGate();
let rms = 0;

const idleText = () => t(withMouse() ? 'idleMouse' : 'idle');
const neverHeard = () => hearing.quiet && hearing.never;
const hearing = createHearing();   // a muted microphone shows: the line in the button, then a hint
function onFrame(frame) {
  rms = frame.rms;
  hearing.frame(frame.rms);
  tunerShown = smoother.push(frame);
  // The Graph: the loudness gate first, then the line (never while paused or while a piano key sounds).
  offset = Math.min(offset, nowS() - frame.time);
  const time = frame.time + offset;
  const freq = loudness.next(frame.freq, frame.rms, SENSITIVITY[settings.sens]);
  if (freq !== frame.freq) frame = { ...frame, freq };
  if (paused) return;
  if (time < quietUntil) { trace.break(time); lineShown = lineSmoother.push({ ...frame, freq: 0 }); return; }
  trace.push(time, frame.freq > 0 ? toMidi(frame.freq) : NaN);
  lineShown = lineSmoother.push(frame);
}

// The Graph's piano also plays with the iPhone's silent switch on. The Tuner makes
// no sound and leaves the session alone. While listening, shared/pitch.js sees to it.
const syncAudioSession = () => soundType(curView === 'graph' ? 'playback' : 'auto');
pageSound({ type: 'auto', isPlaying: () => wanted, stop: () => { if (wanted) stopListening(); if (rack) rack.silence(); } });

// Each start has a number: a microphone that arrives for an older start (Start,
// Stop, Start again while the browser is asking) is stopped, never left running.
const micNotice = createMicNotice({ t, retry: () => startListening() });
let startId = 0;
async function startListening() {
  if (wanted) return;
  micNotice.hide();
  wanted = true;
  const id = ++startId;
  errorKey = null;
  paused = false;
  showButtons();
  render(true);
  let l;
  try {
    // No await before this: the sound system must start inside the tap.
    l = await startPitch({
      onFrame, minFreq: MIN_FREQ, maxFreq: MAX_FREQ, waveform: true,
      onEnd: (reason) => { stopListening(); micNotice.show(reason); },
    });
  } catch (err) {
    if (id !== startId) return;
    wanted = false;
    errorKey = micNotice.show(err.reason) ? null : micErrorKey(err);
    showButtons();
    render(true);
    return;
  }
  if (!wanted || id !== startId) { l.stop(); return; }   // Stop (or Stop and Start) was tapped while the browser was asking
  listener = l;
  offset = Infinity;
  smoother.reset();
  lineSmoother.reset();
  loudness.reset();
  hearing.reset();
  tunerShown = lineShown = null;
  trace.break(nowS());
  keepScreenAwake(true);
  render(true);
  run();
}

function stopListening() {
  wanted = false;
  if (listener) { listener.stop(); listener = null; }
  trace.break(nowS());
  if (!paused) frozenAt = viewEnd = nowS();
  paused = false;
  tunerShown = lineShown = null;
  rms = 0;
  smoother.reset();
  lineSmoother.reset();
  loudness.reset();
  hearing.reset();
  showHearing(listenBtn, hearing);
  keepScreenAwake(false);
  showButtons();
  render(true);
  run();   // lets the ball settle back to rest
}

const toggle = () => (wanted ? stopListening() : startListening());

function setPaused(on) {
  if (!listener || on === paused) return;
  paused = on;
  if (on) frozenAt = viewEnd = nowS();
  trace.break(nowS());
  smoother.reset();
  lineSmoother.reset();
  loudness.reset();
  lineShown = null;
  showButtons();
  render(true);
  run();
}

function showButtons() {
  listenBtn.classList.toggle('on', wanted);
  listenBtn.setAttribute('aria-pressed', String(wanted));
  listenLabel.textContent = t(wanted ? 'stop' : 'start');
  pauseBtn.hidden = !wanted;
  pauseBtn.setAttribute('aria-pressed', String(paused));
  pauseBtn.setAttribute('aria-label', t(paused ? 'resume' : 'pause'));
}

// Listening stops when the page stays hidden for a second (another app,
// another tab), so the microphone sign goes off; Start listening again on
// return. A glance at the notifications doesn't stop it.
let hiddenTimer = 0;
document.addEventListener('visibilitychange', () => {
  clearTimeout(hiddenTimer);
  if (document.visibilityState === 'hidden' && wanted) hiddenTimer = setTimeout(stopListening, 1000);
});

// Keep the phone screen on while listening (where the browser allows it).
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

// --- THE GRAPH'S PIANO: tap a key to hear it ---
// The samples load the first time the Graph shows, so the Tuner alone never downloads them.
let rack = null, rackLoading = null, pending = null, pianoMsg = null, pressed = null, pressedUntil = 0;
function loadRack() {
  if (!rackLoading) {
    rackLoading = createRack()
      .then((r) => { rack = r; pianoMsg = null; render(true); })
      .catch(() => { rackLoading = null; pianoMsg = 'loadFailed'; render(true); });
  }
  return rackLoading;
}
// Browsers allow sound only after a tap (for a finger: its lift), a click or a key.
const unlockAudio = () => { if (typeof Tone !== 'undefined' && Tone.context.state !== 'running') startAudio(); };
['pointerup', 'touchend', 'click', 'keydown'].forEach((ev) => window.addEventListener(ev, unlockAudio, true));

function playKey(midi) {
  unlockAudio();
  midi = Math.max(LOWEST, Math.min(HIGHEST, midi));
  pressed = midi;
  pressedUntil = nowS() + REF_SECONDS;
  if (!rack) {
    pending = midi;
    pianoMsg = 'loading';
    loadRack().then(() => { if (rack && pending === midi) { pending = null; playKey(midi); } });
    render(true);
    run();
    return;
  }
  const now = nowS();
  rack.instruments.piano.releaseAll(Tone.immediate());
  rack.instruments.piano.triggerAttackRelease(midiToFreq(midi), REF_SECONDS - 0.3, Tone.immediate());
  if (listener && !paused) {
    refs.push({ midi, t0: now, t1: now + REF_SECONDS });
    quietUntil = now + REF_SECONDS + REF_QUIET;
    trace.break(now);
  }
  render(true);
  run();
}

// --- THE SCREEN: the Tuner and the Graph each draw their own text; only the one showing is drawn ---
const prettyHtml = accidentalHtml;
const render = (force = false) => (curView === 'graph' ? renderGraph(force) : renderTuner(force));

let tMidi = null, cents = 0, glow = 0, level = 0;
const steady = createSteadyWords(), steadyCents = createSteadyWords();   // what the Tuner's words and the Graph's number say; the dot, the ball and the line follow every reading
let tLast = { name: null, oct: null, prompt: null, say: null, at: null, note: null, tune: null, idle: null };
let lastSpoken = '', lastSpokenAt = 0;

// Text and classes change only when they need to; called every frame.
function renderTuner(force = false) {
  if (tunerShown) {
    const n = nearestNote(tunerShown.freq, 440, tMidi);
    tMidi = n.midi;
    cents = n.cents;
  } else tMidi = null;
  const c = Math.round(cents);
  const hasNote = tMidi !== null;
  const inTune = hasNote && Math.abs(c) <= tolerance();
  let words = null;
  if (hasNote) words = steady.update(inTune ? 'tune' : c < 0 ? 'low' : 'high', c, tMidi, performance.now());
  else steady.reset();
  const saysTune = hasNote && words.state === 'tune';

  // No note: a prompt inside the ball; a problem with the microphone: the words under it.
  let name = '', oct = '', say = '', prompt = '', quiet = false;
  if (errorKey) say = tf(errorKey, { button: t('start') });
  else if (!wanted) prompt = idleText();
  else if (!listener) prompt = t('waiting');
  else if (!hasNote) { prompt = t('sing'); if (neverHeard()) { say = t('micQuiet'); quiet = true; } }
  else {
    const n = commonNoteName(tMidi, solfege());
    name = n.name;
    oct = String(n.octave);
    const off = Math.abs(words.cents);
    say = saysTune ? t('inTune') : t(off === 1 ? `${words.state}1` : words.state).replace('{n}', off);
  }
  if (force || name !== tLast.name) { nameEl.innerHTML = prettyHtml(name); tLast.name = name; }
  if (force || oct !== tLast.oct) { octEl.textContent = oct; tLast.oct = oct; }
  if (force || prompt !== tLast.prompt) { promptEl.textContent = prompt; tLast.prompt = prompt; }
  if (force || say !== tLast.say) { sayEl.textContent = say; tLast.say = say; }
  if (force || !wanted !== tLast.idle) { tunerEl.classList.toggle('idle', !wanted); tLast.idle = !wanted; }
  sayEl.classList.toggle('mic-msg', !!errorKey);
  sayEl.classList.toggle('quiet-msg', quiet);
  const at = hasNote ? 50 + Math.max(-50, Math.min(50, cents)) : 50;
  if (force || Math.abs(at - tLast.at) > 0.05) { dotEl.style.setProperty('--at', `${at}%`); tLast.at = at; }
  if (force || hasNote !== tLast.note) { tunerEl.classList.toggle('has-note', hasNote); tLast.note = hasNote; }
  if (force || saysTune !== tLast.tune) { tunerEl.classList.toggle('in-tune', saysTune); tLast.tune = saysTune; }

  // Screen readers: the note and the words, at most once a second.
  const spoken = hasNote ? `${prettyName(name)} ${oct}: ${say}` : say || prompt;
  const now = performance.now();
  if (spoken !== lastSpoken && (now - lastSpokenAt > 1000 || !hasNote)) {
    statusEl.textContent = spoken;
    lastSpoken = spoken;
    lastSpokenAt = now;
  }
  return { hasNote, inTune };
}

let gMidi = null;
let gLast = { name: null, oct: null, cents: null, prompt: null, msg: null, looking: null };
function renderGraph(force = false) {
  const now = nowS();
  let name = '', oct = '', centsText = '', prompt = '', msg = false;
  const live = listener && !paused;
  if (errorKey) { prompt = tf(errorKey, { button: t('start') }); msg = true; }
  // The piano's own message (loading, couldn't load) never hides a note being sung.
  else if (pianoMsg && !(live && lineShown)) prompt = t(pianoMsg);
  else if (live && now < quietUntil) prompt = t('listen');
  else if (paused) prompt = t('paused');
  else if (!wanted) prompt = trace.size > 1 ? t('stopped') : idleText();
  else if (!listener) prompt = t('waiting');
  else if (!lineShown) prompt = t(neverHeard() ? 'micQuiet' : 'sing');
  else {
    // The note at the top keeps the line's octave (the line corrects octave slips).
    let f = lineShown.freq;
    const line = trace.latest;
    if (!Number.isNaN(line)) f *= Math.pow(2, Math.round((line - toMidi(f)) / 12));
    const n = nearestNote(f, 440, gMidi);
    gMidi = n.midi;
    const c = steadyCents.update('tune', Math.round(n.cents), gMidi, performance.now()).cents;
    const nn = commonNoteName(gMidi, solfege());
    name = nn.name;
    oct = String(nn.octave);
    const sign = c > 0 ? '+' : c < 0 ? '−' : '';
    centsText = t(Math.abs(c) === 1 ? 'cents1' : 'cents').replace('{n}', `${sign}${Math.abs(c)}`);
  }
  if (!name) { gMidi = null; steadyCents.reset(); }
  if (force || name !== gLast.name) { gNameEl.innerHTML = accidentalHtml(name); gNoteEl.hidden = !name; gLast.name = name; }
  if (force || oct !== gLast.oct) { gOctEl.textContent = oct; gLast.oct = oct; }
  if (force || centsText !== gLast.cents) { gCentsEl.textContent = centsText; gLast.cents = centsText; }
  if (force || prompt !== gLast.prompt) { gPromptEl.textContent = prompt; gPromptEl.hidden = !prompt; gPromptEl.classList.toggle('piano-keys', prompt === t('loading')); gLast.prompt = prompt; }
  if (force || msg !== gLast.msg) { gPromptEl.classList.toggle('mic-msg', msg); gReadoutEl.classList.toggle('msg', msg); gLast.msg = msg; graph.resize(); }   // the message takes the graph's room
  const looking = !live && trace.size > 1;
  if (force || looking !== gLast.looking) { document.body.classList.toggle('looking', looking); gLast.looking = looking; }

  // Screen readers: the note and the cents, at most once a second.
  const spoken = name ? `${prettyName(name)} ${oct}, ${centsText}` : prompt;
  if (spoken !== lastSpoken && (now - lastSpokenAt > 1 || !name)) {
    statusEl.textContent = spoken;
    lastSpoken = spoken;
    lastSpokenAt = now;
  }
}

// --- THE WAVE BALL (Tuner) ---
const canvas = $('ball');
const ball = createWaveBall(canvas);
const wave = new Float32Array(WAVEFORM_SIZE), ringShape = new Float32Array(RING_POINTS);
let centre = { x: 0, y: 0, r: 100 };

function measure() {
  if (curView === 'tuner') {
    ball.resize();
    const box = canvas.getBoundingClientRect(), st = stageEl.getBoundingClientRect();
    centre = { x: st.left - box.left + st.width / 2, y: st.top - box.top + st.height / 2, r: Math.min(st.width, st.height) * 0.42 };
    promptEl.style.setProperty('--prompt-w', `${Math.round(ball.restRadius(centre.r) * 1.75)}px`);
    fitNote();
  } else graph.resize();
  fitTitle();
}

// The title on one line, a little smaller in a long language and a wide font,
// but never below 18 px: then it wraps onto two lines instead.
const titleEl = document.querySelector('.tool-title');
function fitTitle() {
  titleEl.classList.remove('two-lines');
  titleEl.style.removeProperty('font-size');
  let size = parseFloat(getComputedStyle(titleEl).fontSize);
  while (size > 18 && titleEl.scrollWidth > titleEl.clientWidth) titleEl.style.fontSize = `${(size -= 0.5)}px`;
  if (titleEl.scrollWidth <= titleEl.clientWidth) return;
  titleEl.classList.add('two-lines');
  titleEl.style.removeProperty('font-size');
  size = parseFloat(getComputedStyle(titleEl).fontSize);
  const tooBig = () => titleEl.scrollWidth > titleEl.clientWidth || titleEl.getBoundingClientRect().height > 2.5 * size * 1.2;
  while (size > 11 && tooBig()) titleEl.style.fontSize = `${(size -= 0.5)}px`;
}

function readColors() {
  const cs = getComputedStyle(document.body);
  ball.setColors(cs.getPropertyValue('--color-tune-line'), cs.getPropertyValue('--color-tune'), isGlass());
  graph.setLook({ glass: isGlass(), text: cs.getPropertyValue('--color-text'), accent: cs.getPropertyValue('--color-tune'), page: cs.getPropertyValue('--bg-page'), font: cs.getPropertyValue('--font-main'), keys: { white: cs.getPropertyValue('--key-white'), whiteText: cs.getPropertyValue('--key-white-text'), black: cs.getPropertyValue('--key-black'), blackText: cs.getPropertyValue('--key-black-text') } });
}

// The note's size: the widest name (with an octave) must fit the stage, in this font.
function fitNote() {
  noteEl.style.removeProperty('--note-size');
  const probe = noteEl.cloneNode(false);
  probe.style.cssText = 'position:absolute;visibility:hidden;left:-9999px';
  document.body.appendChild(probe);
  let widest = 0;
  for (let m = 60; m < 72; m++) {
    const n = commonNoteName(m, solfege());
    probe.innerHTML = `${prettyHtml(n.name)}<span class="oct">4</span>`;
    widest = Math.max(widest, probe.getBoundingClientRect().width);
  }
  const size = parseFloat(getComputedStyle(probe).fontSize);
  probe.remove();
  const room = Math.min(stageEl.clientWidth * 0.9, centre.r * 2.1);
  if (room > 0 && widest > room) noteEl.style.setProperty('--note-size', `${Math.floor(size * room / widest)}px`);
}

// --- THE GRAPH ---
const graph = createGraphView(graphCanvas);
// The graph's bottom and top (MIDI), eased toward fitView of the notes on screen.
let low = 55, high = 69, names = laneNames(settings.key, solfege()), keyPcs = null;

function showKey() {
  names = laneNames(settings.key, solfege());
  if (settings.key === 'none') keyPcs = null;
  else {
    const k = parseKey(settings.key);
    keyPcs = (k.scaleType === 'min' ? MINOR_SCALE_STEPS : MAJOR_SCALE_STEPS).map((s) => (k.rootIdx + s) % 12);
  }
}

// The time at the graph's right edge: now while live, else where you are looking.
const graphEnd = () => (listener && !paused ? nowS() : viewEnd);
// How far back you can look: until the oldest point reaches the left edge.
function clampView(end) {
  const earliest = Number.isNaN(trace.oldest) ? frozenAt : Math.min(frozenAt, trace.oldest + graph.layout.seconds);
  return Math.max(earliest, Math.min(frozenAt, end));
}

let frameId = 0, lastTime = 0, ringClock = 0, skipped = true;
// Nobody is heard and the ball only breathes: every second frame is enough, and none behind a window.
const resting = () => curView !== 'graph' && !listener && level <= 0.005 && glow <= 0.01;
function run() {
  skipped = true;   // the next frame is drawn
  if (!frameId) { lastTime = performance.now(); frameId = requestAnimationFrame(tick); }
}

function tick(nowMs) {
  frameId = 0;
  skipped = resting() && !skipped;
  if (skipped) { frameId = requestAnimationFrame(tick); return; }
  const dt = Math.min(0.1, (nowMs - lastTime) / 1000);
  lastTime = nowMs;
  const keepGoing = curView === 'graph' ? tickGraph(dt) : tickTuner(dt);
  showHearing(listenBtn, hearing);
  if (keepGoing && !(resting() && document.documentElement.classList.contains('window-open'))) frameId = requestAnimationFrame(tick);
}

function tickTuner(dt) {
  const { hasNote, inTune } = renderTuner();

  // Size from loudness: -60 dBFS is the resting ball, -20 dBFS the full ball. Grows fast, shrinks slowly.
  const target = listener && rms > 0 ? Math.max(0, Math.min(1, (20 * Math.log10(rms) + 60) / 40)) : 0;
  level += (target - level) * Math.min(1, dt * (target > level ? 12 : 4));
  glow += ((inTune ? 1 : 0) - glow) * Math.min(1, dt * 6);

  ringClock += dt;
  if (ringClock >= RING_EVERY) {
    ringClock = 0;
    let shape = null;
    if (listener && level > 0.02) {
      listener.readWaveform(wave);
      shape = waveShape(wave, listener.sampleRate, hasNote ? tunerShown.freq : 0, ringShape);
    }
    // Round in tune, wilder the further off; sound with no note (talking, noise) is wild too.
    const chaos = hasNote ? Math.max(0, Math.min(1, (Math.abs(cents) - tolerance()) / 40)) : level > 0.05 ? 0.8 : 0;
    ball.pushRing(shape, chaos, glow);
  }
  ball.draw(dt, {
    level, lean: hasNote ? Math.max(-1, Math.min(1, cents / 50)) : 0, cx: centre.x, cy: centre.y, maxR: centre.r,
    presence: wanted ? 0.55 : 0.35, glow,
  });

  // The resting ball keeps breathing (the browser pauses this while the page is hidden).
  return !!listener || level > 0.005 || glow > 0.01 || ball.moving();
}

function tickGraph(dt) {
  renderGraph();
  if (pressed !== null && pending === null && nowS() > pressedUntil) pressed = null;
  const live = listener && !paused;
  const end = graphEnd();

  // The view fits the notes on screen (the line, and the notes heard from the
  // piano) with a margin (Drephie): it opens up at once for a jump, and
  // closes in slowly, so it never jitters.
  const t0 = end - graph.layout.seconds;
  refs = refs.filter((r) => r.t1 > trace.oldest || Number.isNaN(trace.oldest));
  const ext = trace.extent(t0, end);
  let min = ext ? ext.min : Infinity, max = ext ? ext.max : -Infinity;
  for (const r of refs) if (r.t1 > t0 && r.t0 < end) { min = Math.min(min, r.midi); max = Math.max(max, r.midi); }
  let moving = false;
  if (min <= max) {
    const fit = fitView(min, max, { lowest: LOWEST, highest: HIGHEST });
    low += (fit.low - low) * Math.min(1, dt * (fit.low < low ? 12 : 1.5));
    high += (fit.high - high) * Math.min(1, dt * (fit.high > high ? 12 : 1.5));
    moving = Math.abs(fit.low - low) > 0.01 || Math.abs(fit.high - high) > 0.01;
  }

  graph.draw({ trace, end, low, high, names, cName: laneNames('none', solfege())[0], keyPcs, refs, pressed, dot: live && !!lineShown });
  const metering = showLevel(dt);
  // Keep drawing while the line moves, a key is lit, the view is still fitting, or the level bar moves.
  return !!live || pressed !== null || moving || metering || pianoMsg === 'loading';
}

// Before listening, the ball is a big button too.
stageEl.addEventListener('click', () => { if (!wanted) startListening(); });

// Taps on the graph: a piano key plays; elsewhere, before listening, starts it;
// paused or stopped, dragging sideways looks back.
let drag = null;
graphCanvas.addEventListener('pointerdown', (e) => {
  if (e.button) return;
  const r = graphCanvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  if (graph.onKeys(x)) { playKey(Math.round(graph.midiAt(y))); return; }
  drag = { id: e.pointerId, x: e.clientX, end: viewEnd, moved: false };
  graphCanvas.setPointerCapture(e.pointerId);
});
graphCanvas.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  if (Math.abs(e.clientX - drag.x) > 6) drag.moved = true;
  if (!drag.moved || (listener && !paused)) return;
  viewEnd = clampView(drag.end - (e.clientX - drag.x) / graph.layout.pxPerSecond);
  run();
});
const endDrag = (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const tapped = !drag.moved;
  drag = null;
  if (tapped && !wanted && trace.size < 2) startListening();
};
graphCanvas.addEventListener('pointerup', endDrag);
graphCanvas.addEventListener('pointercancel', () => { drag = null; });

window.addEventListener('resize', () => { measure(); run(); });
document.fonts?.ready.then(() => { measure(); run(); });

// --- THE VIEW SWITCH ---
function setView(next, { remember = true } = {}) {
  if (next === curView && document.body.dataset.view === next) return;
  curView = next;
  document.body.dataset.view = next;
  [...viewSeg.children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === next)));
  // The Tuner has no pause: going back to it goes live again.
  if (next === 'tuner' && paused) setPaused(false);
  if (next === 'graph') loadRack();   // the piano samples, the first time only
  if (remember) { settings.view = next; save(); }
  syncAudioSession();
  measure();
  render(true);
  run();
}
[...viewSeg.children].forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));

// --- SETTINGS, ABOUT AND PATREON WINDOWS ---
const modals = createModalManager({
  modals: [settingsModal, aboutModal, helpModal, supportModal],
  onHidden: run,
  escapeAction: (m) => (m === supportModal && support.locked() ? 'ignore' : 'hide'),
});
closeOnBackdrop(modals);
document.querySelectorAll('.modal-header .close-btn').forEach((b) => b.addEventListener('click', () => modals.hideAll()));
// After 30 s untouched, coming back opens the Patreon window (at most every 40 min).
// Listening counts as use, so it never interrupts someone singing.
const support = createSupportPrompt({ dialog: supportModal, modals, t, isBusy: () => !!listener });
$('settings-btn').addEventListener('click', (e) => { modals.open(settingsModal, e.currentTarget); run(); });
aboutAndHelp(modals);
listenBtn.addEventListener('click', toggle);
pauseBtn.addEventListener('click', () => setPaused(!paused));

themeSelect.innerHTML = THEMES.map(([value, key]) => `<option value="${value}" data-i18n="${key}"></option>`).join('');
langSelect.innerHTML = LANGUAGES.map((l) => `<option value="${l}">${LANGUAGE_NAMES[l]}</option>`).join('');
function fillKeys() {
  keySelect.innerHTML = KEY_CHOICES.map((v) => {
    const k = keyLabel(v, solfege());
    const label = k ? t(k.type === 'min' ? 'keyMinor' : 'keyMajor').replace('{root}', prettyName(k.root)) : t('keyNone');
    return `<option value="${v}">${label}</option>`;
  }).join('');
  keySelect.value = settings.key;
}
function setTheme(theme) {
  settings.theme = theme;
  applyTheme(theme);
  readColors();
  measure();   // the theme's font changes the note's width
  run();
}
themeSelect.addEventListener('change', () => { setTheme(themeSelect.value); save(); saveLook({ theme: settings.theme }); });
langSelect.addEventListener('change', () => { settings.lang = langSelect.value; applyLanguage(); save(); saveLook({ lang: settings.lang }); });
keySelect.addEventListener('change', () => { settings.key = keySelect.value; save(); showKey(); run(); });
// Chosen on the home page or in another tool, in another tab or before coming Back here.
watchLook((look) => {
  if (look.theme !== settings.theme) { themeSelect.value = look.theme; setTheme(look.theme); setupCustomSelects(); }
  if (look.lang !== settings.lang) { settings.lang = langSelect.value = look.lang; applyLanguage(); }
});

// The level bar in Settings (Graph): -70..-10 dBFS across.
const levelPercent = (db) => Math.max(0, Math.min(100, (db + 70) / 60 * 100));
let shownLevel = 0;
function showLevel(dt) {
  if (modals.current() !== settingsModal) return false;
  const target = listener ? levelPercent(levelDb(rms)) : 0;
  shownLevel += (target - shownLevel) * Math.min(1, dt * (target > shownLevel ? 20 : 6));
  levelEl.style.setProperty('--level', `${shownLevel.toFixed(1)}%`);
  return !!listener || shownLevel > 0.5;
}

function showChoices() {
  [...namesSeg.children].forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.names === 'solfege') === solfege())));
  [...movementSeg.children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.speed === settings.speed)));
  [...toleranceSeg.children].forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.hard === 'true') === settings.hard)));
  [...sensSeg.children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sens === settings.sens)));
  [...viewSeg.children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === curView)));
  levelEl.style.setProperty('--mark', `${levelPercent(SENSITIVITY[settings.sens])}%`);
  tunerEl.style.setProperty('--tol', `${tolerance()}%`);   // the line spans ±50 cents, so 1 cent is 1%
}
function showNames(names) {
  settings.solfege = names === 'solfege';
  showChoices();
  showKey();
  fillKeys();
  setupCustomSelects();
  if (curView === 'tuner') fitNote();
  render(true);
  run();
}
[...namesSeg.children].forEach((b) => b.addEventListener('click', () => { showNames(b.dataset.names); save(); saveLook({ names: b.dataset.names }); }));
watchNames(showNames);
[...toleranceSeg.children].forEach((b) => b.addEventListener('click', () => {
  settings.hard = b.dataset.hard === 'true';
  save();
  showChoices();
}));
[...movementSeg.children].forEach((b) => b.addEventListener('click', () => {
  settings.speed = b.dataset.speed;
  smoother = createPitchSmoother({ speed: settings.speed });
  save();
  showChoices();
}));
[...sensSeg.children].forEach((b) => b.addEventListener('click', () => {
  settings.sens = b.dataset.sens;
  save();
  showChoices();
}));

function applyLanguage() {
  i18n.apply();
  fillKeys();
  showKey();
  showButtons();
  showChoices();
  fitTitle();
  if (curView === 'tuner') fitNote();
  render(true);
  setupCustomSelects();   // labels and option texts changed
  run();
}

// --- KEYBOARD: Space starts and stops; in the Graph, P pauses and the arrows look back ---
let spaceHandled = false;
document.addEventListener('keydown', (e) => {
  if (modals.current() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  const el = document.activeElement;
  if (el && el.closest && el.closest(e.key === ' ' ? '.custom-select' : '.custom-select, .seg')) return;
  if (e.key === ' ') {
    if (spaceIsFor($('listen-btn'))) return;
    e.preventDefault();   // start/stop, unless Tab brought the person to a button
    spaceHandled = true;
    if (!e.repeat) toggle();
  } else if (curView === 'graph' && (e.key === 'p' || e.key === 'P')) {
    if (listener) pauseBtn.click();
  } else if (curView === 'graph' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !(listener && !paused) && trace.size > 1) {
    e.preventDefault();
    viewEnd = clampView(viewEnd + (e.key === 'ArrowLeft' ? -1 : 1));
    run();
  }
});
// Some browsers press a focused button on Space's keyup: stop that too.
document.addEventListener('keyup', (e) => {
  if (e.key === ' ' && spaceHandled) { e.preventDefault(); spaceHandled = false; }
});

// --- START ---
document.body.dataset.view = curView;
applyTheme(settings.theme);
themeSelect.value = settings.theme;
langSelect.value = settings.lang;
readColors();
startGlass();
applyLanguage();
measure();
frozenAt = viewEnd = nowS();
syncAudioSession();
if (curView === 'graph') loadRack();   // the piano samples start loading now, so the first key is ready
run();
registerHubWorker('../');
