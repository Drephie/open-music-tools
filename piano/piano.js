/* piano/piano.js: the Piano (spec: specs/piano.md), built from Drephie's
 * Diapason prototype. Sound comes from shared/sound.js and chord names from
 * shared/theory.js; this file is the screen: the 88 keys and their scroll
 * bar, the chord name, the controls, the sideways layout on upright phones,
 * settings, windows and computer keys.
 */
import { startAudio, createRack, INSTRUMENTS } from '../shared/sound.js';
import { nameNotes, midiToFreq, INTERVAL_SHORT, SHARP_LETTERS, SHARP_SOLFEGE, BLACK_KEY_LEAN } from '../shared/theory.js';
import { LANGUAGES, mergeStrings, createI18n } from '../shared/ui/i18n.js';
import { HUB_STRINGS } from '../shared/ui/strings.js';
import { setupCustomSelects, setSelectRoom } from '../shared/ui/select.js';
import { createModalManager } from '../shared/ui/modal.js';
import { THEMES, LANGUAGE_NAMES, PATREON_URL, DESIGNER_URL, REPO_URL, loadSettings, saveSettings, applyTheme, aboutAndHelp, closeOnBackdrop, createSupportPrompt, loadLook, saveLook, watchLook, hubNames, watchNames, atLimit, soundLine } from '../shared/ui/page.js';
import { registerHubWorker } from '../shared/offline.js';
import { pageSound } from '../shared/audio-session.js';
import { keepAwake } from '../shared/wake-lock.js';
import { prettyChord as pretty, prettyChordHtml as prettyHtml } from '../shared/ui/accidentals.js';
import { startGlass } from '../shared/ui/glass.js';
import { createMetronome, readMetronome } from './metronome.js';
import { createTakes } from './record.js';
import { PIANO_STRINGS } from './strings.js';

const $ = (id) => document.getElementById(id);
const LOW = 21, HIGH = 108;   // A0 to C8: the 88 keys
const IS_BLACK = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0];
const MODES = ['hold', 'ring', 'drone'];
const SOUND_KEYS = { piano: 'sndPiano', epiano: 'sndEpiano', esynth: 'sndEsynth', pad: 'sndPad', organ: 'sndOrgan', harp: 'sndHarp', dreamy: 'sndDreamy' };
// Key sizes, biggest first. On a phone, how many white keys fill the screen
// (12 by default: C to the G above the next C, whatever the phone's width);
// elsewhere, the width a white key aims for, so a computer shows more keys.
const KEY_COUNTS = [7, 8, 9, 10, 11, 12, 13, 14, 15, 17];
const KEY_WIDTHS = [92, 80, 71, 64, 58, 53, 49, 45, 42, 38];
const DEFAULT_KEY_SIZE = 5;
// Computer keys (by position, so any keyboard layout works): an octave from C, and the C♯ and D above it.
const KEYMAP = { KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12, KeyO: 13, KeyL: 14 };
// The same places carry other letters on German and French keyboards: what is printed there
// instead of the QWERTY letter. Only the letters shown change, never which place plays what.
const LAYOUTS = { qwerty: {}, qwertz: { Y: 'Z', Z: 'Y' }, azerty: { Q: 'A', A: 'Q', W: 'Z', Z: 'W' } };
const SETTINGS_KEY = 'piano.settings.v1';

// On iPhone, play even when the silent switch is on (Safari 16.4+; ignored elsewhere).
pageSound({ isPlaying: () => sounding.size > 0 || metronome.playing || takes.busy, stop: () => { takes.stop(); metronome.stop(); releaseEverything(); stopAll(); if (rack) rack.silence(); } });

// --- SETTINGS (remembered in this browser only) ---
function readSettings() {
  const s = loadSettings(SETTINGS_KEY);
  const int = (v, lo, hi, def) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= lo && n <= hi ? n : def; };
  return {
    instrument: INSTRUMENTS.includes(s.instrument) ? s.instrument : 'piano',
    mode: MODES.includes(s.mode) ? s.mode : 'hold',
    names: typeof s.names === 'boolean' ? s.names : true,
    solfege: typeof s.solfege === 'boolean' ? s.solfege : null,   // null: follows the language
    keySize: int(s.keySize, 0, KEY_WIDTHS.length - 1, DEFAULT_KEY_SIZE),
    firstWhite: int(s.firstWhite, 0, 51, -1),   // the leftmost white key on screen; -1: around middle C
    volume: int(s.volume, 0, 100, 100),
    flip: s.flip === true,
    keyboard: Object.hasOwn(LAYOUTS, s.keyboard) ? s.keyboard : null,   // null: not chosen, so as the browser says
    ...readMetronome(s),
    recClick: s.recClick === true,   // the metronome's click in the recording
    recVoice: s.recVoice === true,   // the microphone too
  };
}
const settings = readSettings();
// Theme and language are one choice for the whole hub; what this tool saved before is passed on.
Object.assign(settings, loadLook(loadSettings(SETTINGS_KEY)));
const save = () => saveSettings(SETTINGS_KEY, settings);
// Do Re Mi in Spanish and Italian, C D E in English, until the Do/C switch is used.
if (hubNames()) settings.solfege = hubNames() === 'solfege';   // one choice for every tool
const solfege = () => (settings.solfege === null ? settings.lang !== 'en' : settings.solfege);

const i18n = createI18n({
  strings: mergeStrings(HUB_STRINGS, PIANO_STRINGS),
  getLang: () => settings.lang,
  vars: { patreon: PATREON_URL, instagram: DESIGNER_URL, repo: REPO_URL },
});
const { t } = i18n;

const stage = $('stage');
const kb = $('kb'), keysWrap = $('keys-wrap'), track = $('track'), thumb = $('thumb');
const readout = $('readout'), rootEl = $('chord-root'), qualEl = $('chord-qual');
const wordsEl = $('chord-words'), notesEl = $('chord-notes'), alsoEl = $('chord-also');
const soundSelect = $('sound-select'), modeSeg = $('mode-seg'), notationSeg = $('notation-seg'), namesSeg = $('names-seg');
const sound = soundLine($('loading'), t);
const themeSelect = $('theme-select'), langSelect = $('lang-select');
const volSlider = $('volume-slider'), volOut = $('volume-out');
const settingsModal = $('settings-modal'), aboutModal = $('about-modal'), metModal = $('met-modal'), helpModal = $('help-modal'), supportModal = $('support-modal');

// --- NOTE NAMES ---
// Theory spells with '#' and 'b'; the screen shows ♯ and ♭.
// (pretty and prettyHtml: shared/ui/accidentals.js; prettyHtml raises the signs for the big chord name.)
const octaveOf = (m) => Math.floor(m / 12) - 1;
const sharpName = (m, solf = solfege()) => pretty((solf ? SHARP_SOLFEGE : SHARP_LETTERS)[m % 12]);

// --- SOUND ---
let rack = null, rackLoading = null;
function loadRack() {
  if (!rackLoading) {
    rackLoading = createRack()
      .then((r) => { rack = r; rack.setVolume(settings.volume); sound.done(); })
      .catch(() => { rackLoading = null; sound.failed(); });
  }
  return rackLoading;
}
// shared/sound.js plans sounds 20 ms ahead, less than Tone's own timer (50 ms): the metronome's
// clicks would come late. The keys play at Tone.immediate(), so a longer look ahead never slows them.
const wakeSound = () => startAudio().then(() => { Tone.getContext().lookAhead = 0.2; });   // Tone.start() runs at once, inside the tap
function ensureAudio() {
  if (Tone.context.state !== 'running') wakeSound();
  if (!rack) {
    sound.asked();
    loadRack();
  }
}
// Browsers allow sound only after a tap, and for a finger they count the
// lift, not the touch: keys play on touch-down, so the first lift (anywhere)
// unlocks the sound too. A note struck before that sounds when it unlocks.
const unlockAudio = () => { if (Tone.context.state !== 'running') wakeSound(); };
['pointerup', 'touchend', 'click', 'keydown'].forEach((ev) => window.addEventListener(ev, unlockAudio, true));

// What is sounding: midi -> { inst, drone, timer }. Keys held down count per
// source (each finger, mouse and computer key), so two fingers on one key
// need both lifted.
const sounding = new Map();
const sources = new Map();   // source id -> midi
const holds = new Map();     // midi -> number of sources holding it
let pedal = false;           // Space held: released keys keep ringing (Hold mode)

// Ring: the note fades out gradually by itself from the moment it is struck,
// like a piano note dying away, and its key's light fades with it. Low notes
// fade more slowly: about 6 s at C2, 3.5 s at C4, 2.2 s at C6 (Drephie's choice).
const ringSeconds = (m) => 0.9 + 2 * Math.sqrt(440 / midiToFreq(m));
// How long each sound keeps its attack before the fade (the Pad swells in slowly).
const RING_HOLD = { piano: 0, epiano: 0.05, esynth: 0.05, pad: 0.45, organ: 0.06, harp: 0.02 };

function startNote(m, { ring = false, drone = false } = {}) {
  stopNote(m);
  const inst = rack ? rack.instruments[settings.instrument] : null;
  const f = midiToFreq(m);
  const hold = ring ? RING_HOLD[settings.instrument] ?? 0.05 : 0, fade = ring ? ringSeconds(m) : 0;
  const sampler = inst instanceof Tone.Sampler;
  if (inst) {
    // The Sampler fixes a note's fade when the note starts.
    const release = sampler ? inst.release : 0;
    if (sampler && ring) inst.release = fade;
    inst.triggerAttack(f, Tone.immediate());
    if (sampler && ring) inst.release = release;
  }
  const v = { inst, drone, ring, timers: [] };
  if (ring) {
    v.timers.push(setTimeout(() => {
      if (sounding.get(m) !== v || !inst) return;
      if (sampler) { inst.triggerRelease(f, Tone.immediate()); return; }
      // A synth's fade is its release: lengthen it for this one note only.
      const release = inst.get().envelope.release;
      inst.set({ envelope: { release: fade } });
      inst.triggerRelease(f, Tone.immediate());
      inst.set({ envelope: { release } });
    }, hold * 1000));
    v.timers.push(setTimeout(() => {
      if (sounding.get(m) !== v) return;
      sounding.delete(m);   // faded out
      paintKeys();
      scheduleRender();
    }, (hold + fade) * 1000));
  }
  sounding.set(m, v);
  // The key's light fades with the sound (restarted when the key is struck again).
  const el = keyEls.get(m);
  el.classList.remove('ring');
  if (ring) {
    el.style.setProperty('--ring', `${hold + fade}s`);
    void el.offsetWidth;
    el.classList.add('ring');
  }
}
function stopNote(m) {
  const v = sounding.get(m);
  if (!v) return;
  v.timers.forEach(clearTimeout);
  sounding.delete(m);
  if (v.inst) v.inst.triggerRelease(midiToFreq(m), Tone.immediate());
}
// Stops every sound (changing the mode or the sound does this).
function stopAll() {
  for (const m of [...sounding.keys()]) stopNote(m);
  if (rack) Object.values(rack.instruments).forEach((inst) => inst.releaseAll(Tone.immediate()));
  paintKeys();
  stayAwake();
}

// The screen stays on while a drone, the metronome or a recording goes on by itself.
const stayAwake = () => keepAwake(metronome.playing || takes.busy || [...sounding.values()].some((v) => v.drone));

function pressKey(source, m) {
  if (m < LOW || m > HIGH) return;
  ensureAudio();
  hideModeHint();
  if (sources.has(source)) releaseKey(source);
  sources.set(source, m);
  holds.set(m, (holds.get(m) || 0) + 1);
  if (settings.mode === 'drone') {
    if (sounding.get(m)?.drone) stopNote(m);
    else startNote(m, { drone: true });
    stayAwake();
  } else {
    startNote(m, { ring: settings.mode === 'ring' });
  }
  paintKeys();
  clearTimeout(renderTimer);
  render(true);
}
function releaseKey(source) {
  const m = sources.get(source);
  if (m === undefined) return;
  sources.delete(source);
  const left = (holds.get(m) || 1) - 1;
  if (left > 0) { holds.set(m, left); return; }
  holds.delete(m);
  if (settings.mode === 'hold' && !pedal) stopNote(m);
  paintKeys();
  scheduleRender();
}
function setPedal(down) {
  pedal = down;
  if (down || settings.mode !== 'hold') return;
  for (const m of [...sounding.keys()]) if (!holds.has(m)) stopNote(m);
  paintKeys();
  scheduleRender();
}
// Lifts every finger and key (the page lost focus or was hidden); drones stay.
function releaseEverything() {
  for (const source of [...sources.keys()]) releaseKey(source);
  pointerKeys.clear();
  setPedal(false);
}
window.addEventListener('blur', releaseEverything);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') releaseEverything();
});

// --- KEYS ---
const keyEls = new Map();      // midi -> element
const whiteIndex = new Map();  // midi -> white keys to its left
let whites = 0;
for (let m = LOW; m <= HIGH; m++) {
  const el = document.createElement('div');
  el.className = 'key ' + (IS_BLACK[m % 12] ? 'black' : 'white');
  if (m === 60) el.classList.add('middle-c');
  el.dataset.midi = m;
  el.innerHTML = '<span class="kletter computer-only"></span><span class="kname"></span>';
  whiteIndex.set(m, whites);
  if (!IS_BLACK[m % 12]) whites++;
  keyEls.set(m, el);
}
// White keys first, so the black ones sit on top.
for (const black of [0, 1]) for (const [m, el] of keyEls) if (IS_BLACK[m % 12] === black) kb.appendChild(el);

let spelled = new Map();   // midi -> name as the current chord spells it
function labelKeys() {
  for (const [m, el] of keyEls) {
    const lit = sounding.has(m) || holds.has(m);
    const name = lit && spelled.has(m) ? spelled.get(m) : sharpName(m);
    el.querySelector('.kname').textContent = settings.names ? name + (m % 12 === 0 && !(lit && spelled.has(m)) ? octaveOf(m) : '') : '';
  }
}
function paintKeys() {
  for (const [m, el] of keyEls) {
    const v = sounding.get(m);
    el.classList.toggle('drone', !!(v && v.drone));
    el.classList.toggle('ring', !!(v && v.ring));
    el.classList.toggle('on', (!!v && !v.drone && !v.ring) || (holds.has(m) && settings.mode === 'hold'));
  }
  labelKeys();
}
// The computer's keyboard: the one chosen in Settings, or else the one the browser reports
// (Chrome and Edge do; elsewhere QWERTY until it is chosen).
const keyboardSelect = $('keyboard-select');
let foundKeyboard = 'qwerty';
const printed = (letter) => LAYOUTS[settings.keyboard || foundKeyboard][letter] || letter;
function showKeyboard() {
  keyboardSelect.value = settings.keyboard || foundKeyboard;
  letterKeys();
  $('help-keys').textContent = t('helpKeys').replace(/\b[A-Z]\b/g, printed);
}
async function findKeyboard() {
  try {
    const map = await navigator.keyboard.getLayoutMap();
    foundKeyboard = map.get('KeyQ') === 'a' ? 'azerty' : map.get('KeyY') === 'z' ? 'qwertz' : 'qwerty';
  } catch { return; }
  if (settings.keyboard || foundKeyboard === 'qwerty') return;
  showKeyboard();
  setupCustomSelects();
}
// Small letters on the keys the computer keys play (computers only, via CSS).
let kbdBase = 60;
function letterKeys() {
  for (const el of keyEls.values()) el.querySelector('.kletter').textContent = '';
  for (const [code, i] of Object.entries(KEYMAP)) {
    const el = keyEls.get(kbdBase + i);
    if (el) el.querySelector('.kletter').textContent = printed(code.slice(3));
  }
}

// Key sizes and scrolling. The keys fill the width exactly; scrolling follows
// the finger smoothly and settles on a whole key, so no half key is left at
// the edge. pos: white keys scrolled past the left edge.
let W = 54, visible = 12, pos = 0, fitted = false;
const keysOut = $('keys-out');
function fitKeys() {
  const avail = keysWrap.clientWidth;
  if (!avail) return;
  const center = pos + visible / 2;
  visible = document.body.classList.contains('phone') ? KEY_COUNTS[settings.keySize]
    : Math.max(5, Math.round(avail / KEY_WIDTHS[settings.keySize]));
  W = avail / visible;
  keysOut.textContent = visible;
  const BW = W * 0.62;
  for (const [m, el] of keyEls) {
    const x = whiteIndex.get(m) * W;
    if (IS_BLACK[m % 12]) { el.style.left = `${x - BW / 2 + BLACK_KEY_LEAN[m % 12] * W}px`; el.style.width = `${BW}px`; }
    else { el.style.left = `${x}px`; el.style.width = `${W - 1.5}px`; }
  }
  kb.style.width = `${whites * W}px`;
  kb.style.setProperty('--kw', `${W}px`);
  if (settings.firstWhite < 0) {
    // First visit: start on middle C (C4 to the G above C5 on a phone), centred on wider screens.
    scrollKeys(whiteIndex.get(60) - Math.max(0, Math.floor((visible - 12) / 2)), { remember: false });
  } else if (fitted) {
    scrollKeys(center - visible / 2);   // keep the middle of the view where it was
  } else {
    scrollKeys(settings.firstWhite, { remember: false });
  }
  fitted = true;
  placeTicks();
}
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const EASE = '0.28s cubic-bezier(0.2, 0.7, 0.2, 1)';
// glide: animate there (taps on the bar, octave steps, settling after a drag).
// settle: end on a whole key and remember it; while dragging it stays false.
function scrollKeys(p, { glide = false, settle = true, remember = settle } = {}) {
  pos = Math.max(0, Math.min(settle ? Math.round(p) : p, whites - visible));
  const anim = glide && !reduceMotion.matches;
  kb.style.transition = anim ? `transform ${EASE}` : 'none';
  thumb.style.transition = anim ? `left ${EASE}` : 'none';
  kb.style.transform = `translateX(${-pos * W}px)`;
  drawThumb();
  if (settle) nameCutKeys();
  if (remember && settings.firstWhite !== pos) { settings.firstWhite = pos; save(); }
}
// On computers a black key at the very edge is cut in half: it still plays, but half a
// name reads as another name, so its letters go (its look stays).
function nameCutKeys() {
  const phone = document.body.classList.contains('phone');
  for (const [m, el] of keyEls) {
    const x = whiteIndex.get(m);
    el.classList.toggle('cut', !phone && IS_BLACK[m % 12] && (x === pos || x === pos + visible));
  }
}
function setKeySize(i) {
  settings.keySize = Math.max(0, Math.min(KEY_WIDTHS.length - 1, i));
  atLimit($('keys-fewer'), settings.keySize === 0);
  atLimit($('keys-more'), settings.keySize === KEY_WIDTHS.length - 1);
  fitKeys();
  save();
}

// The scroll bar: C1 to C7 marked, the thumb shows what is on screen.
const ticks = [];
for (let o = 1; o <= 7; o++) {
  const el = document.createElement('div');
  el.className = 'tick';
  track.appendChild(el);
  ticks.push({ el, midi: (o + 1) * 12, o });
}
function placeTicks() {
  for (const tk of ticks) tk.el.style.left = `${(whiteIndex.get(tk.midi) + 0.5) / whites * 100}%`;
}
function labelTicks() {
  for (const tk of ticks) tk.el.textContent = (solfege() ? 'Do' : 'C') + tk.o;
}
function drawThumb() {
  thumb.style.left = `${pos / whites * 100}%`;
  thumb.style.width = `${visible / whites * 100}%`;
  const mid = pos + visible / 2;
  let here = ticks[0];
  for (const tk of ticks) {
    const x = whiteIndex.get(tk.midi);
    tk.el.classList.toggle('here', x >= pos - 0.5 && x < pos + visible - 0.5);
    if (Math.abs(x + 3.5 - mid) < Math.abs(whiteIndex.get(here.midi) + 3.5 - mid)) here = tk;
  }
  track.setAttribute('aria-valuenow', here.o);
  track.setAttribute('aria-valuetext', (solfege() ? 'Do' : 'C') + here.o);
}
// Touching the bar glides there; taking hold of the handle moves nothing by itself;
// dragging follows the finger; letting go settles.
// A finger that slips off the keys while playing moves nothing until it has gone
// SLIP px along the bar, and opens no link; the handle always works.
const SLIP = 10, JUST_PLAYED = 400;
let lastLift = -Infinity;
const justPlayed = () => pointerKeys.size > 0 || performance.now() - lastLift < JUST_PLAYED;
let scrubbing = null, grab = 0, slipFrom = null;   // slipFrom: where a finger that may have slipped came down
function scrubTarget(e) {
  const p = toLocal(e.clientX, e.clientY), r = localRect(track);
  const frac = Math.max(0, Math.min(1, (p.x - r.left) / (r.right - r.left)));
  return frac * whites - visible / 2;
}
track.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  e.preventDefault();
  const p = toLocal(e.clientX, e.clientY), h = localRect(thumb);
  const onHandle = p.x >= h.left && p.x <= h.right;
  const slipped = e.pointerType === 'touch' && !onHandle && justPlayed();
  if (slipped && scrubbing !== null) return;   // another finger is moving the keyboard
  scrubbing = e.pointerId;
  try { track.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
  slipFrom = slipped ? p.x : null;
  if (slipped) return;
  grab = onHandle ? scrubTarget(e) - pos : 0;
  if (!onHandle) scrollKeys(scrubTarget(e), { glide: true });
});
track.addEventListener('pointermove', (e) => {
  if (scrubbing !== e.pointerId) return;
  if (slipFrom !== null) {
    if (Math.abs(toLocal(e.clientX, e.clientY).x - slipFrom) < SLIP) return;
    slipFrom = null;
    grab = scrubTarget(e) - pos;   // it follows from where the keyboard is: no leap
  }
  scrollKeys(scrubTarget(e) - grab, { settle: false });
});
['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => track.addEventListener(ev, (e) => {
  if (scrubbing !== e.pointerId) return;
  scrubbing = null;
  slipFrom = null;
  scrollKeys(pos, { glide: true });
}));
document.querySelectorAll('.scrub-link').forEach((a) => {
  let slipped = false, touch = false;
  a.addEventListener('pointerdown', (e) => { touch = e.pointerType === 'touch'; slipped = touch && justPlayed(); });
  a.addEventListener('click', (e) => { if (e.detail && touch && (slipped || justPlayed())) e.preventDefault(); });   // detail 0: Enter
});
track.addEventListener('keydown', (e) => {
  const step = { ArrowLeft: -7, ArrowRight: 7, PageUp: -7, PageDown: 7, Home: -99, End: 99 }[e.key];
  if (step === undefined) return;
  e.preventDefault();
  scrollKeys(pos + step, { glide: true });
});
// Mouse wheel or trackpad: sideways (or up and down) moves along the keyboard.
let wheelTimer = null;
function onWheel(e) {
  e.preventDefault();
  const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  scrollKeys(pos + d / W, { settle: false });
  clearTimeout(wheelTimer);
  wheelTimer = setTimeout(() => scrollKeys(pos, { glide: true }), 160);
}
keysWrap.addEventListener('wheel', onWheel, { passive: false });
track.addEventListener('wheel', onWheel, { passive: false });

// Fingers and mouse: every pointer plays its own key; sliding plays each key
// it crosses (not in Drone, where a tap starts or stops a key).
const pointerKeys = new Map();   // pointerId -> midi
const keyAt = (x, y) => {
  const el = document.elementFromPoint(x, y);
  const key = el && el.closest && el.closest('.key');
  return key ? Number(key.dataset.midi) : null;
};
keysWrap.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  const m = keyAt(e.clientX, e.clientY);
  if (m === null) return;
  e.preventDefault();
  try { keysWrap.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
  pointerKeys.set(e.pointerId, m);
  pressKey('p' + e.pointerId, m);
});
keysWrap.addEventListener('pointermove', (e) => {
  const prev = pointerKeys.get(e.pointerId);
  if (prev === undefined || settings.mode === 'drone') return;
  const m = keyAt(e.clientX, e.clientY);
  if (m === null || m === prev) return;
  pointerKeys.set(e.pointerId, m);
  pressKey('p' + e.pointerId, m);   // lets go of the key it left
});
function lift(e) {
  if (!pointerKeys.has(e.pointerId)) return;
  pointerKeys.delete(e.pointerId);
  lastLift = performance.now();
  releaseKey('p' + e.pointerId);
}
window.addEventListener('pointerup', lift);
window.addEventListener('pointercancel', lift);
keysWrap.addEventListener('contextmenu', (e) => e.preventDefault());
// No zoom gestures on the keys (iPhone Safari).
document.addEventListener('gesturestart', (e) => e.preventDefault());

// --- CHORD NAME ---
let renderTimer = null;
// Lifting a chord's fingers one by one shouldn't flash the in-between names.
const scheduleRender = () => { clearTimeout(renderTimer); renderTimer = setTimeout(() => render(false), 150); };
let lastResult = null;
function render(flash) {
  const midis = [...new Set([...sounding.keys(), ...holds.keys()])];
  if (midis.length) lastResult = nameNotes(midis, solfege());
  else if (!lastResult) lastResult = nameNotes([60], solfege());
  else if (flash === null) lastResult = nameNotes(lastResult.notes.map((n) => n.midi), solfege());   // names re-spelled (Do/C)
  showResult(lastResult);
  spelled = new Map(midis.length && lastResult.kind !== 'note' ? lastResult.notes.map((n) => [n.midi, pretty(n.name)]) : []);
  labelKeys();
  if (flash) {
    readout.classList.add('lit');
    requestAnimationFrame(() => requestAnimationFrame(() => readout.classList.remove('lit')));
  }
}
function showResult(r) {
  const notes = r.notes.map((n) => pretty(n.name) + n.octave).join(' · ');
  let big = '', qual = '', words = '', also = '';
  if (r.kind === 'note') {
    const n = r.notes[0];
    big = prettyHtml(n.name);
    qual = String(n.octave);
    words = `${sharpName(n.midi, !solfege())}${n.octave} · ${midiToFreq(n.midi).toFixed(1)} Hz`;
    if (r.enharmonic) also = `${t('also')}: ${pretty(r.enharmonic)}${n.octave}`;
  } else if (r.kind === 'interval') {
    big = INTERVAL_SHORT[r.interval];
    words = t('iv' + r.interval);
  } else if (r.kind === 'chord') {
    big = prettyHtml(r.root);
    qual = (solfege() && r.form.suffix ? ' ' : '') + r.form.suffix + (r.bass ? '/' + prettyHtml(r.bass) : '');
    words = `${pretty(r.root)} ${t('q_' + r.form.id)}` + (r.bass ? ', ' + t('inBass').replace('{note}', pretty(r.bass)) : '');
    also = r.alts.length ? `${t('also')}: ${r.alts.map(pretty).join(' · ')}` : '';
  } else {
    big = '—';
    words = t('noName');
  }
  rootEl.innerHTML = big;
  qualEl.innerHTML = qual;
  wordsEl.textContent = words;
  notesEl.textContent = r.kind === 'note' ? '' : notes;
  alsoEl.textContent = also;
  notesEl.hidden = !notesEl.textContent;
  alsoEl.hidden = !also;
  fitBig();
}
// The big name shrinks to fit its space (long names like C♯m7♭5/G).
function fitBig() {
  const big = rootEl.parentElement;
  big.style.fontSize = '';
  const room = readout.clientWidth * (document.body.classList.contains('compact') ? 0.62 : 0.7);
  if (big.scrollWidth > room && room > 0) {
    const base = parseFloat(getComputedStyle(big).fontSize);
    big.style.fontSize = `${Math.max(18, Math.floor(base * room / big.scrollWidth))}px`;
  }
}
document.fonts?.ready.then(() => { placeModeSwitch(); fitBig(); });

// --- LAYOUT: sideways on phones ---
// An upright phone shows the page turned (as after turning the phone to the
// left); "flip" turns it the other way. Sideways phones and computers just
// fit the window.
let turned = false, stageW = 0, stageH = 0, turnMatrix = null;
const coarse = matchMedia('(pointer: coarse)');
function layout() {
  const w = window.innerWidth, h = window.innerHeight;
  const phone = coarse.matches && Math.min(w, h) < 600;
  turned = phone && h > w;
  stageW = turned ? h : w;
  stageH = turned ? w : h;
  const body = document.body.classList;
  body.toggle('turned', turned);
  body.toggle('flipped', turned && settings.flip);
  body.toggle('phone', phone);
  body.toggle('compact', stageH <= 480);
  body.toggle('narrow', stageW < 640 && stageH > 480);
  stage.style.width = `${stageW}px`;
  stage.style.height = `${stageH}px`;
  turnMatrix = turned ? new DOMMatrixReadOnly(getComputedStyle(stage).transform) : null;
  placeModeSwitch();
  fitKeys();
  fitBig();
}
// On a sideways phone the mode switch sits in the top row beside the chord
// name. When that leaves the name too little room (small phones, longer words
// in Spanish or Italian), it moves down beside the scroll bar (body.tight).
const controls = document.querySelector('.controls'), scrubRow = document.querySelector('.scrub-row'), soundGroup = document.querySelector('.sound-group');
function placeModeSwitch() {
  const body = document.body.classList;
  if (body.contains('tight')) { body.remove('tight', 'tighter'); controls.prepend(modeSeg, soundGroup); }
  if (body.contains('compact') && readout.clientWidth < 140) { body.add('tight'); scrubRow.prepend(modeSeg); }
  if (body.contains('tight') && readout.clientWidth < 110) { body.add('tighter'); modeSeg.after(soundGroup); }   // the smallest phones: the sound too
}
// Screen point -> point on the (possibly turned) stage.
function toLocal(x, y) {
  if (!turnMatrix) return { x, y };
  const p = turnMatrix.inverse().transformPoint(new DOMPoint(x, y));
  return { x: p.x, y: p.y };
}
function localRect(el) {
  const r = el.getBoundingClientRect();
  const a = toLocal(r.left, r.top), b = toLocal(r.right, r.bottom);
  return { left: Math.min(a.x, b.x), right: Math.max(a.x, b.x), top: Math.min(a.y, b.y), bottom: Math.max(a.y, b.y) };
}
// Dropdown lists open up or down by the room on the stage, not on the screen.
setSelectRoom((trigger) => {
  const r = localRect(trigger);
  return { above: r.top, below: stageH - r.bottom };
});
window.addEventListener('resize', layout);
window.addEventListener('orientationchange', () => setTimeout(layout, 250));
coarse.addEventListener?.('change', layout);

// With rotation lock on, a phone held the other way round shows the piano
// upside down: the motion sensor turns it back where the browser offers it
// without asking (Android); elsewhere the turn-around button does.
window.addEventListener('devicemotion', (e) => {
  const g = e.accelerationIncludingGravity;
  if (!turned || !g || g.x === null || Math.abs(g.x) < 6 || Math.abs(g.x) < Math.abs(g.y)) return;
  const flip = g.x < 0;
  if (flip !== settings.flip) setFlip(flip);
});
function setFlip(on) {
  settings.flip = on;
  save();
  layout();
}
$('flip-btn').addEventListener('click', () => setFlip(!settings.flip));

// --- CONTROLS ---
soundSelect.addEventListener('change', () => {
  stopAll();
  settings.instrument = soundSelect.value;
  save();
});
function setMode(mode) {
  stopAll();
  settings.mode = mode;
  for (const b of modeSeg.children) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
  showModeHint(true);
  save();
}
// What the chosen mode does (the About window's sentences): a line under the
// bar on big screens; on phones it shows for a moment over the keys when the
// page opens or the mode changes, and goes at the first key.
const modeHint = $('mode-hint');
let hintTimer = null;
function showModeHint(flash = false) {
  const key = { hold: 'modeHold', ring: 'modeRing', drone: 'modeDrone' }[settings.mode] || 'modeHold';
  modeHint.replaceChildren();
  const name = document.createElement('strong');
  name.textContent = t(key);
  modeHint.append(name, ': ' + t(key + 'Hint'));
  if (!flash) return;
  modeHint.classList.add('show');
  clearTimeout(hintTimer);
  hintTimer = setTimeout(hideModeHint, 3000);
}
function hideModeHint() {
  clearTimeout(hintTimer);
  modeHint.classList.remove('show');
}
modeSeg.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b) setMode(b.dataset.mode);
});
// Settings: Note names (C D E or Do Re Mi) and Names on the keys (show or hide).
const pressIn = (seg, attr, value) => { for (const b of seg.children) b.setAttribute('aria-pressed', String(b.dataset[attr] === value)); };
namesSeg.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  settings.names = b.dataset.names === 'on';
  pressIn(namesSeg, 'names', settings.names ? 'on' : 'off');
  labelKeys();
  save();
});
notationSeg.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  settings.solfege = b.dataset.notation === 'solfege';
  save();
  saveLook({ names: b.dataset.notation });
  showNotation();
});
watchNames((names) => { settings.solfege = names === 'solfege'; showNotation(); });
function showNotation() {
  pressIn(notationSeg, 'notation', solfege() ? 'solfege' : 'letters');
  labelTicks();
  drawThumb();
  render(null);
}
// Liquid Glass: the lens of a switch slides to the chosen button, whatever its width (--x, --w: piano.css).
const lenses = new ResizeObserver((all) => { for (const seg of new Set(all.map((r) => r.target.closest('.seg')))) placeLens(seg); });
function placeLens(seg) {
  const b = seg.querySelector('[aria-pressed="true"]');
  if (!b || !b.offsetWidth) return;
  seg.style.setProperty('--x', `${b.offsetLeft}px`);
  seg.style.setProperty('--w', `${b.offsetWidth}px`);
}
for (const seg of document.querySelectorAll('.seg')) {
  for (const b of seg.children) lenses.observe(b);
  new MutationObserver(() => placeLens(seg)).observe(seg, { subtree: true, attributeFilter: ['aria-pressed'] });
}
$('keys-fewer').addEventListener('click', () => setKeySize(settings.keySize - 1));
$('keys-more').addEventListener('click', () => setKeySize(settings.keySize + 1));

function setVolume(v) {
  settings.volume = v;
  if (rack) rack.setVolume(v);
  volSlider.style.setProperty('--fill', `calc(12px + (100% - 24px) * ${v / 100})`);
  volOut.textContent = `${v}%`;
  save();
}
volSlider.addEventListener('input', () => setVolume(Number(volSlider.value)));
const metronome = createMetronome({ settings, save, t, wakeSound, onChange: () => stayAwake() });
const takes = createTakes({
  settings, t, stage, metronome, rack: () => rack,
  ready: () => { ensureAudio(); return Promise.all([wakeSound(), loadRack()]); },
  onChange: () => { metronome.lock(takes.busy); $('rec-click').disabled = $('rec-voice').disabled = takes.busy; stayAwake(); },
});
function setSwitch(id, key, on) {
  settings[key] = on;
  $(id).setAttribute('aria-checked', String(on));
  if (id === 'rec-voice') $('rec-voice-tip').hidden = !on;
  save();
}
for (const [id, key] of [['rec-click', 'recClick'], ['rec-voice', 'recVoice']]) {
  setSwitch(id, key, settings[key]);
  $(id).addEventListener('click', () => setSwitch(id, key, !settings[key]));
}

// --- SETTINGS, ABOUT AND PATREON WINDOWS ---
const modals = createModalManager({
  modals: [settingsModal, metModal, aboutModal, helpModal, supportModal],
  escapeAction: (m) => (m === supportModal && support.locked() ? 'ignore' : 'hide'),
});
closeOnBackdrop(modals);
document.querySelectorAll('.modal-header .close-btn').forEach((b) => b.addEventListener('click', () => modals.hideAll()));
// After 30 s untouched, coming back opens the Patreon window (at most every 40 min).
// A sounding note (held, ringing or a drone) counts as use, so it never interrupts.
// Players pause between phrases: 8 s without a touch before the window may come.
const support = createSupportPrompt({ dialog: supportModal, modals, t, isBusy: () => sounding.size > 0 || holds.size > 0 || metronome.playing || takes.busy });
document.querySelectorAll('.settings-btn').forEach((b) => b.addEventListener('click', (e) => modals.open(settingsModal, e.currentTarget)));
document.querySelectorAll('.met-btn').forEach((b) => b.addEventListener('click', (e) => modals.open(metModal, e.currentTarget)));
aboutAndHelp(modals);
// The phone layout has no name to press: its Help window leads to About.
$('help-about').addEventListener('click', () => modals.open(aboutModal, document.querySelector('.bar-icons .help-btn')));

themeSelect.innerHTML = THEMES.map(([value, key]) => `<option value="${value}" data-i18n="${key}"></option>`).join('');
langSelect.innerHTML = LANGUAGES.map((l) => `<option value="${l}">${LANGUAGE_NAMES[l]}</option>`).join('');
soundSelect.innerHTML = INSTRUMENTS.map((id) => `<option value="${id}" data-i18n="${SOUND_KEYS[id]}"></option>`).join('');
themeSelect.addEventListener('change', () => { settings.theme = themeSelect.value; applyTheme(settings.theme); save(); saveLook({ theme: settings.theme }); setTimeout(() => { placeModeSwitch(); fitBig(); }, 500); });
langSelect.addEventListener('change', () => { settings.lang = langSelect.value; applyLanguage(); save(); saveLook({ lang: settings.lang }); });
keyboardSelect.addEventListener('change', () => { settings.keyboard = keyboardSelect.value; save(); showKeyboard(); });
// Chosen on the home page or in another tool, in another tab or before coming Back here.
watchLook((look) => {
  if (look.theme !== settings.theme) { settings.theme = themeSelect.value = look.theme; applyTheme(look.theme); setupCustomSelects(); setTimeout(fitBig, 500); }
  if (look.lang !== settings.lang) { settings.lang = langSelect.value = look.lang; applyLanguage(); }
});

function applyLanguage() {
  i18n.apply();
  metronome.retell();
  takes.retell();
  sound.retell();
  showNotation();   // Do/C may follow the language
  showModeHint();
  showKeyboard();
  setupCustomSelects();   // labels and option texts changed
  placeModeSwitch();
  fitBig();
}

// --- COMPUTER KEYS: A W S E D F T G Y H U J K O L play, Z / X move an octave, Space lets notes ring ---
let spaceHandled = false;
document.addEventListener('keydown', (e) => {
  if (modals.current() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  // A sound's list keeps its own keys while it is open (shared/ui/select.js); closed, the keys play.
  if (e.code === 'Space') {
    e.preventDefault();   // Space is the pedal everywhere; Enter still presses a focused button
    spaceHandled = true;
    if (!e.repeat) setPedal(true);
    return;
  }
  if (e.code in KEYMAP) {
    e.preventDefault();
    const m = kbdBase + KEYMAP[e.code];
    if (!e.repeat && m <= HIGH) pressKey('k' + e.code, m);   // the highest octave ends at K, the piano's last key
    return;
  }
  if (e.code === 'KeyZ' || e.code === 'KeyX') {
    if (e.repeat) return;
    const next = Math.max(24, Math.min(96, kbdBase + (e.code === 'KeyZ' ? -12 : 12)));
    if (next === kbdBase) return;
    kbdBase = next;
    letterKeys();
    // Keep the computer keys' notes on screen.
    const lo = whiteIndex.get(kbdBase), hi = whiteIndex.get(Math.min(HIGH, kbdBase + 14));
    if (lo < pos || hi >= pos + visible) scrollKeys(lo - Math.max(0, Math.floor((visible - 8) / 2)), { glide: true });
  }
});
document.addEventListener('keyup', (e) => {
  if (e.code === 'Space') {
    setPedal(false);
    if (spaceHandled) { e.preventDefault(); spaceHandled = false; }   // some browsers press a focused button on keyup
  } else if (e.code in KEYMAP) {
    releaseKey('k' + e.code);
  }
});

// --- START ---
applyTheme(settings.theme);
themeSelect.value = settings.theme;
langSelect.value = settings.lang;
soundSelect.value = settings.instrument;
volSlider.value = settings.volume;
pressIn(namesSeg, 'names', settings.names ? 'on' : 'off');
for (const b of modeSeg.children) b.setAttribute('aria-pressed', String(b.dataset.mode === settings.mode));
findKeyboard();
layout();
setKeySize(settings.keySize);
setVolume(settings.volume);
applyLanguage();
render(false);
paintKeys();
showModeHint(true);
startGlass();
loadRack();   // the piano samples start loading now, so the first note is ready
registerHubWorker();
