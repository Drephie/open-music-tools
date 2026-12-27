/* chordigits/chordigits.js: count chords on your fingers in front of the camera.
 * The number hand shows I to VII (shared/hands.js) and its height the octave;
 * the other hand shows its palm (major), its back (minor) or its edge (the
 * key's own chord), and its fingers the colour.
 * Without the camera, the numbers and choices are buttons and keys.
 * Spec: specs/chordigits.md. */
import { parseKey, keyRootName, keyChordNames, getChordInfo, voiceChord, keyTonicMidi, chordNumeral } from '../shared/theory.js';
import { readFingers, countFingers, chordNumber, palmFacing, heightBand, createSteady } from '../shared/hands.js';
import { startAudio, createRack, INSTRUMENTS } from '../shared/sound.js';
import { LANGUAGES, mergeStrings, createI18n } from '../shared/ui/i18n.js';
import { HUB_STRINGS } from '../shared/ui/strings.js';
import { cameraErrorKey, withMouse } from '../shared/media-errors.js';
import { setupCustomSelects, setSelectRoom } from '../shared/ui/select.js';
import { createModalManager } from '../shared/ui/modal.js';
import { prettyChord } from '../shared/ui/accidentals.js';
import { THEMES, LANGUAGE_NAMES, PATREON_URL, DESIGNER_URL, TIKTOK_URL, REPO_URL, loadSettings, saveSettings, applyTheme, aboutAndHelp, closeOnBackdrop, createSupportPrompt, loadLook, saveLook, watchLook, hubNames, watchNames } from '../shared/ui/page.js';
import { registerHubWorker } from '../shared/offline.js';
import { startGlass } from '../shared/ui/glass.js';
import { createMicNotice } from '../shared/ui/mic-notice.js';
import { askMicrophone, watchVoice } from '../shared/microphone.js';
import { pageSound, recordingSession } from '../shared/audio-session.js';
import { mountCameraLook } from '../shared/camera-look.js';
import { openVision } from '../shared/vision-files.js';
import { keepAwake } from '../shared/wake-lock.js';
import { CHORDIGITS_STRINGS } from './strings.js';

const $ = (id) => document.getElementById(id);
pageSound({ isPlaying: () => isRecording || !!sounding, stop: () => { letGo(); if (rack) rack.silence(); } });

// --- SETTINGS (only these are remembered; the rest starts fresh) ---
const SETTINGS_KEY = 'chordigits.settings.v2';
const saved = loadSettings(SETTINGS_KEY);
const pick = (v, list, def) => (list.includes(v) ? v : def);
const settings = {
  sound: pick(saved.sound, INSTRUMENTS, 'dreamy'),
  glide: saved.glide !== false,
  hand: pick(saved.hand, ['right', 'left'], 'right'),
  sixSeven: pick(saved.sixSeven, ['rock', 'asl'], 'rock'),
  key: /^(\d|1[01])_(maj|min)$/.test(saved.key) ? saved.key : '0_maj', notation: hubNames(), volume: 100, octave: 0, style: 'smooth', brow: true,
};
Object.assign(settings, loadLook({}));
const inSolfege = () => (settings.notation || (settings.lang === 'en' ? 'letters' : 'solfege')) === 'solfege';   // null: follows the language
const save = () => saveSettings(SETTINGS_KEY, { sound: settings.sound, glide: settings.glide, hand: settings.hand, sixSeven: settings.sixSeven, key: settings.key, seenHow: true });

const i18n = createI18n({
  strings: mergeStrings(HUB_STRINGS, CHORDIGITS_STRINGS),
  getLang: () => settings.lang,
  vars: { patreon: PATREON_URL, instagram: DESIGNER_URL, tiktok: TIKTOK_URL, repo: REPO_URL },
});
const { t } = i18n;

// The voice is recorded as it is: the browser's echo cancelling and noise
// cleaning muted it under the chords, even with headphones (Drephie's test).
const MIC = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };

const video = $('webcam'), canvas = $('overlay'), ctx = canvas.getContext('2d');
const numbersEl = $('numbers'), chordEl = $('chord'), chordName = $('chord-name'), chordSub = $('chord-sub'), chordLive = $('chord-live');
const statusEl = $('status'), startMsg = $('start-msg'), howList = $('how-list');
const startCard = $('start-card'), recordBtn = $('record-btn'), recTime = $('rec-time');
const settingsModal = $('settings-modal'), aboutModal = $('about-modal'), recModal = $('rec-modal'), supportModal = $('support-modal'), helpModal = $('help-modal');
const themeSelect = $('theme-select'), langSelect = $('lang-select'), keySelect = $('key-select'), namesSeg = $('names-seg');
const soundSelect = $('sound-select'), glideSwitch = $('glide-switch'), volumeSlider = $('volume-slider'), octaveSelect = $('octave-select');
const styleSelect = $('style-select'), handSelect = $('hand-select'), sixSelect = $('six-select'), browSwitch = $('brow-switch');

// --- THE CHORD: number (degree), major/minor (quality) and colour ---
// quality 0 = as in the key, 1 = major, -1 = minor; colour 0 plain, 1 7th, 2 sus4, 3 add9.
const KINDS = { 0: ['Triad', '7th', 'Sus4', 'Add9'], 1: ['Maj', 'Dom7', 'Sus4', 'MajAdd9'], [-1]: ['Min', 'Min7', 'Sus4', 'MinAdd9'] };
const COLOR_OF_COUNT = [0, 1, 2, 3, 0, 0]; // fist or 4-5 fingers: plain
let key = parseKey(settings.key), names = [], numerals = [];
let degree = 0, quality = 0, color = 0, handOctave = 0;
let lastUpper = null;

function keyContext() {
  key = parseKey(settings.key);
  const solfege = inSolfege();
  names = keyChordNames(key, solfege);
  numerals = key.chromatic ? names.map(() => '') : names.map((_, d) => chordNumeral(d, getChordInfo({ key, degree: d, modifiers: ['Triad', null] }).suffix));
  if (degree >= names.length) degree = 0;
  lastUpper = null;
  buildNumbers();
}
function chordNow() {
  const octave = Math.max(-1, Math.min(2, settings.octave + handOctave));
  const info = getChordInfo({ key, degree, modifiers: [KINDS[quality][color], null], octave, solfege: inSolfege() });
  // The number without the colour: iii also when it sounds with an add9.
  info.numeral = key.chromatic ? '' : chordNumeral(degree, getChordInfo({ key, degree, modifiers: [KINDS[quality][0], null] }).suffix);
  return settings.style === 'smooth' ? voiceChord(info, { prevUpper: lastUpper, tonicMidi: keyTonicMidi(key, octave) }) : info;
}

// --- SOUND ---
let rack = null, rackLoading = null, recorder = null, streamDest = null;
function loadRack() {
  if (!rackLoading) {
    rackLoading = createRack().then((r) => {
      rack = r;
      rack.setVolume(settings.volume);
      recorder = new Tone.Recorder();
      rack.master.connect(recorder);
      streamDest = Tone.getContext().rawContext.createMediaStreamDestination();
      rack.master.connect(streamDest);
      if (statusKey === 'loadingSound') status(null);
    }).catch((err) => { rackLoading = null; console.warn('Chordigits: sound', err); showMsg('errAudio'); });
  }
  return rackLoading;
}
// Browsers allow sound only after a tap (for a finger, the lift): any tap or key unlocks it.
const unlockAudio = () => { if (window.Tone && Tone.context.state !== 'running') startAudio(); };
['pointerup', 'touchend', 'click', 'keydown'].forEach((ev) => window.addEventListener(ev, unlockAudio, true));

let sounding = null;        // the chord playing now: { freqs, label, ... }
let sustainKey = false, sustainBrow = false, sustained = false; // sustained: a stopped chord still ringing
const sustain = () => sustainKey || sustainBrow;
const gliding = () => settings.glide && settings.sound === 'dreamy';
function releaseAll() {
  if (!rack) return;
  const now = Tone.immediate();
  rack.releaseGlide(now);
  for (const inst of Object.values(rack.instruments)) inst.releaseAll(now);
}
function play() {
  if (!rack) { loadRack(); status('loadingSound'); return; } // the sounds are still loading
  const info = chordNow();
  if (sounding && sounding.freqs.join() === info.freqs.join()) return;
  if (info.upper) lastUpper = info.upper;
  sounding = info;
  wakeWave();
  showChord(info);
  const now = Tone.immediate();
  if (gliding()) rack.glideTo(info.freqs, now);
  else {
    if (!sustain()) releaseAll();
    rack.instruments[settings.sound].triggerAttack(info.freqs, now);
  }
}
function stop() {
  if (!sounding) return;
  sounding = null;
  wakeWave();
  if (sustain()) sustained = true; else releaseAll();
  showChord(null);
}

// --- WHAT YOU SEE ---
function showChord(info) {
  if (info) {
    chordEl.hidden = false;
    chordEl.classList.remove('fading');
    chordName.textContent = info.name;
    chordSub.textContent = [info.numeral, info.noteNames.join(' · ')].filter(Boolean).join('  ·  ');
    chordLive.textContent = `${t('playing')}: ${info.name}`;
  } else {
    chordEl.classList.add('fading');
    chordLive.textContent = '';
  }
  lightUp();
}
function lightUp() {
  [...numbersEl.children].forEach((b, i) => b.classList.toggle('on', !!sounding && i === degree));
  document.querySelectorAll('#qualities .chip').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.q) === quality)));
  document.querySelectorAll('#colors .chip').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.c) === color)));
}
function buildNumbers() {
  numbersEl.classList.toggle('chromatic', key.chromatic);
  numbersEl.innerHTML = names.map((n, i) => `<button class="btn num-btn" data-d="${i}">${numerals[i] ? `<b>${numerals[i]}</b><span>${n}</span>` : `<b>${n}</b>`}</button>`).join('');
  lightUp();
}
function howToPlay() {
  const right = settings.hand === 'right';
  // Pictures of the signs, as you see yourself on screen (the lines say the same in words). Places in hands.webp:
  // 0-6 the numbers 1 to 7, 7 a fist, 8-9 sign language's 6 and 7, 10 palm, 11 back, 12 sideways.
  const asl = settings.sixSeven === 'asl', signs = (list) => `<span class="cdg-signs${list.length === 3 ? ' kinds' : ''}${right ? '' : ' swapped'}" aria-hidden="true">${list.map(([at, word]) => `<span><i style="--at: ${at}"></i>${word}</span>`).join('')}</span>`;
  const lines = [
    `${signs([[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [asl ? 8 : 5, 6], [asl ? 9 : 6, 7], [7, t('signStop')]])}<strong>${t(right ? 'rightHand' : 'leftHand')}:</strong> ${t(asl ? 'howNumberAsl' : 'howNumber')}`,
    `${signs([[10, t('qMaj')], [11, t('qMin')], [12, t('signKey')]])}<strong>${t(right ? 'leftHand' : 'rightHand')}:</strong> ${t('howKind')}`,
    t('howPlay'),
  ];
  if (settings.brow) lines.push(t('howSustain'));
  howList.innerHTML = lines.map((l) => `<li>${l}</li>`).join('');
  howList.classList.toggle('left-handed', !right);   // each hand's column is on that hand's side
  $('how-mode').textContent = t(right ? 'modeRight' : 'modeLeft');
}
let msgKey = null;
// The start card: 'intro' before the camera is asked for (a tap on Start the
// camera asks; Drephie, 2026-12-05), else why the camera or hand tracking failed.
function showMsg(k) {
  msgKey = k;
  const intro = k === 'intro';
  startCard.hidden = !k;
  startCard.classList.toggle('intro', intro);
  $('start-intro').hidden = !intro;
  startMsg.hidden = intro;
  startMsg.textContent = k && !intro ? t(k) : '';
  const startBtn = $('start-camera');
  startBtn.textContent = t(intro ? 'startCamera' : k === 'cameraPaused' ? 'cameraResume' : 'retry');
  startBtn.classList.toggle('btn-primary', intro);
  $('no-camera').classList.toggle('btn-primary', !intro);
}

// --- PLAYING WITHOUT THE CAMERA: hold a number; tap major/minor and colour ---
const held = new Map(); // pointerId -> degree
numbersEl.addEventListener('pointerdown', (e) => {
  if (e.button) return;
  const b = e.target.closest('.num-btn');
  if (!b) return;
  e.preventDefault();
  try { b.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  held.set(e.pointerId, Number(b.dataset.d));
  degree = Number(b.dataset.d);
  play();
});
const lift = (e) => {
  if (!held.delete(e.pointerId)) return;
  if (held.size) { degree = [...held.values()].pop(); play(); } else stop();
};
['pointerup', 'pointercancel'].forEach((ev) => numbersEl.addEventListener(ev, lift));
const replay = () => { if (sounding) { sounding = null; play(); } else lightUp(); };
// Major and minor switch on and off: neither is the key's own chord.
$('qualities').addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (b) { const q = Number(b.dataset.q); quality = quality === q ? 0 : q; replay(); } });
$('colors').addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (b) { color = Number(b.dataset.c); replay(); } });

// Keyboard: hold 1-7 (up to 0, - and = in Chromatic), Q W E, A S D F, Space sustains.
const NUM_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'];
const Q_KEYS = { KeyW: 1, KeyE: -1 }, C_KEYS = { KeyA: 0, KeyS: 1, KeyD: 2, KeyF: 3 };
const keysDown = [];
document.addEventListener('keydown', (e) => {
  if (modals.current() || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.closest && e.target.closest('input, select, textarea, .custom-select')) return;
  if (e.code === 'Space') { e.preventDefault(); sustainKey = true; return; }
  if (e.repeat) return;
  const d = NUM_KEYS.indexOf(e.code);
  if (d >= 0 && d < names.length) { keysDown.push(d); degree = d; play(); return; }
  if (e.code in Q_KEYS) { quality = quality === Q_KEYS[e.code] ? 0 : Q_KEYS[e.code]; replay(); }
  else if (e.code in C_KEYS) { color = C_KEYS[e.code]; replay(); }
});
document.addEventListener('keyup', (e) => {
  if (e.code === 'Space') { sustainKey = false; endSustain(); return; }
  const d = NUM_KEYS.indexOf(e.code);
  const i = keysDown.indexOf(d);
  if (i < 0) return;
  keysDown.splice(i, 1);
  if (keysDown.length) { degree = keysDown[keysDown.length - 1]; play(); } else stop();
});
function endSustain() { if (sustained && !sustain() && !sounding) { releaseAll(); sustained = false; } }
// A hidden page or a lost window can't hear the key or finger coming up.
const letGo = () => { keysDown.length = 0; held.clear(); sustainKey = false; stop(); };
window.addEventListener('blur', letGo);
document.addEventListener('visibilitychange', () => { if (document.hidden) letGo(); });

// --- CAMERA AND HAND TRACKING (MediaPipe, on this device) ---
let handLandmarker = null, faceLandmarker = null, stream = null, cameraOn = false, starting = false;
// MediaPipe loads only when the camera starts, so the page works at once without it.
let trackingComing = null;
function loadTracking() {
  if (handLandmarker && faceLandmarker) return Promise.resolve();
  if (!trackingComing) trackingComing = (async () => {
    const { HandLandmarker, FaceLandmarker, vision, hand, face, close } = await openVision((p) => waited(p * 0.94));
    handLandmarker = await HandLandmarker.createFromOptions(vision, { baseOptions: { modelAssetBuffer: hand, delegate: 'GPU' }, runningMode: 'VIDEO', numHands: 2 });
    waited(0.97);
    faceLandmarker = await FaceLandmarker.createFromOptions(vision, { baseOptions: { modelAssetBuffer: face, delegate: 'GPU' }, outputFaceBlendshapes: true, runningMode: 'VIDEO', numFaces: 1 });
    close();
    waited(1);
  })().finally(() => { trackingComing = null; });
  return trackingComing;
}
// The ring: how much has arrived, and what is being waited for.
const waitEl = $('wait'), SLOW_MS = 12000;
let waitKey = null, slowTimer = null;
function waited(p) {
  $('wait-ring').style.setProperty('--p', p.toFixed(3));
  $('wait-ring').setAttribute('aria-valuenow', Math.floor(p * 100));
  $('wait-num').textContent = Math.floor(p * 100);
}
function waitFor(k) {
  waitKey = k;
  waitEl.hidden = !k;
  $('wait-say').textContent = k ? t(k) : '';
  $('wait-skip').classList.toggle('on', k === 'askCamera' || k === 'waitSlow');
  clearTimeout(slowTimer);
  if (k === 'waitTip') slowTimer = setTimeout(() => waitFor('waitSlow'), SLOW_MS);
}
let camJob = 0; // one more with every start, and when the wait is left: what an older one brings is dropped
async function startCamera() {
  if (starting || cameraOn) return;
  const my = ++camJob;
  starting = true;
  loadRack();
  showMsg(null);
  status(null);
  waited(handLandmarker && faceLandmarker ? 1 : 0);
  // Ask for the camera only, while the models load: the microphone is asked
  // for when a recording with "Record my voice" starts (connectVoice).
  let asking = true;
  const cam = navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 } }).finally(() => { asking = false; });
  const failed = (what, key) => (err) => { console.warn(`Chordigits: ${what}`, err); throw Object.assign(new Error(what), { key: key(err) }); };
  const models = loadTracking().then(() => { if (asking && my === camJob) waitFor('askCamera'); });
  const giveBack = () => cam.then((late) => late.getTracks().forEach((tr) => tr.stop()), () => {}); // also when Allow is pressed later
  waitFor(handLandmarker && faceLandmarker ? 'askCamera' : 'waitTip');
  try { // what goes wrong is said at once, not after the rest has loaded
    const [got] = await Promise.all([cam.catch(failed('camera', (err) => cameraErrorKey(err, 'errCamera'))), models.catch(failed('tracking', () => 'errModels'))]);
    if (my !== camJob) { giveBack(); return; }
    stream = got;
  } catch (err) {
    giveBack();
    if (my !== camJob) return;
    starting = false; waitFor(null); showMsg(err.key); return;
  }
  video.srcObject = stream;
  await new Promise((res) => (video.readyState >= 2 ? res() : video.addEventListener('loadeddata', res, { once: true })));
  if (my !== camJob) return;
  starting = false;
  cameraOn = true;
  keepAwake(true);
  cameraPause = null;
  lastSeenMs = performance.now();
  calib = { done: false, startedAt: 0, samples: [] };
  if (key.chromatic) { settings.key = keySelect.value = '0_maj'; keyContext(); }
  keyOptions();
  document.body.classList.add('camera-on');
  lastHandMs = performance.now();
  showCamSwitch();
  waitFor(null);
  sizeCanvas();
}
// The wait is left: the numbers play on. Hand tracking goes on loading for the next time.
$('wait-skip').addEventListener('click', () => {
  camJob++;
  starting = false;
  if (stream) { stream.getTracks().forEach((tr) => tr.stop()); stream = video.srcObject = null; }
  cameraPause = null;
  withoutCamera();
  waitFor(null);
  showMsg(null);
  numbersEl.querySelector('button').focus({ preventScroll: true });
});
// The camera pauses (Drephie, 2026-12-07; as in Choordination) after 15 s in a
// hidden tab (back by itself on return) or 2 min with no hand or face in view
// (back on a tap). Never while recording.
const HIDDEN_PAUSE_MS = 15000, AWAY_PAUSE_MS = 120000;
let lastSeenMs = 0, hiddenSinceMs = 0, cameraPause = null;
function pauseCamera(why) {
  cameraPause = why;
  cameraOn = false;
  keepAwake(false);
  stream.getTracks().forEach((tr) => tr.stop());
  stream = video.srcObject = null;
  hands = [];
  handsPlaying = false;
  stop();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (why === 'away') { showMsg('cameraPaused'); $('start-camera').focus(); }
  showCamSwitch();
}
// Settings: the camera off, and on again. Turned off here it stays off, also
// after coming back to the tab; the numbers below play on.
const camSwitch = document.createElement('button');
camSwitch.type = 'button';
camSwitch.className = 'cam-look-reset cam-switch';
function showCamSwitch() { camSwitch.textContent = t(cameraOn ? 'stopCamera' : 'startCamera'); }
camSwitch.addEventListener('click', () => {
  if (!cameraOn) { modals.hideAll(); startCamera(); return; }
  pauseCamera('off');
  withoutCamera();
});
function withoutCamera() {
  document.body.classList.remove('camera-on');
  face.present = sustainBrow = false;
  endSustain();
  handOctave = 0;
  status(null);
  keyOptions();
}
setInterval(() => {
  const now = performance.now();
  if (!cameraOn || isRecording) lastSeenMs = now;
  else if (document.hidden) { if (now - hiddenSinceMs >= HIDDEN_PAUSE_MS) pauseCamera('hidden'); }
  else if (now - lastSeenMs >= AWAY_PAUSE_MS) pauseCamera('away');
}, 1000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenSinceMs = performance.now(); return; }
  lastSeenMs = performance.now();
  if (cameraPause === 'hidden') startCamera();
});
let statusKey = null;
function status(k) { statusKey = k; statusEl.textContent = k ? t(k) : ''; statusEl.classList.toggle('piano-keys', k === 'loadingSound'); statusEl.classList.toggle('hint', HINTS.includes(k)); }
// One line that says how to begin, until chords have sounded for 2 seconds in
// all: then never again in this visit. Never while recording.
const HINTS = ['showHands', 'playNumbers'], KNOWS_MS = 2000, NO_HAND_MS = 2000;
let heardMs = 0, lastHandMs = 0, lastTickMs = 0;
function hint(nowMs) {
  if (heardMs >= KNOWS_MS || isRecording) return null;
  if (cameraOn) return nowMs - lastHandMs >= NO_HAND_MS ? 'showHands' : null;
  return withMouse() && !starting && startCard.hidden ? 'playNumbers' : null;
}

// Each hand's reading is one number, held steady (createSteady), so a chord
// changes only once both hands are still:
//   number hand: 0 = fist, else chord number + 10 * (height band + 1)
//   other hand:  10 * (palm or back + 1) + colour
const numberSteady = createSteady(), typeSteady = createSteady();
let handsPlaying = false, hands = [], lastVideoTime = -1, frameAt = 0, frame = 0;
const memory = { Left: {}, Right: {} };
const face = { present: false, brow: 0 };
let calib = { done: true, startedAt: 0, samples: [] }, browThreshold = 0.5;

function readHands(nowMs) {
  if (video.readyState < 2 || video.currentTime === lastVideoTime) return;
  lastVideoTime = video.currentTime;
  frameAt = nowMs;
  const res = handLandmarker.detectForVideo(video, nowMs);
  const sides = res.handednesses || res.handedness || [];
  const all = res.landmarks || [];
  hands = all.map((lm, i) => {
    // MediaPipe's labels assume a mirrored picture; the camera's isn't. With
    // two hands, where they are decides (your left is the picture's +x side):
    // a label can flip when the back of a hand faces the camera.
    const raw = sides[i]?.[0]?.categoryName;
    const side = all.length === 2 ? (lm[0].x > all[1 - i][0].x ? 'Left' : 'Right')
      : raw === 'Left' ? 'Right' : raw === 'Right' ? 'Left' : (lm[0].x > 0.5 ? 'Left' : 'Right');
    const world = res.worldLandmarks?.[i];
    if (!world) return { lm, side, code: null };
    const m = memory[side];
    m.fingers = readFingers(world, m.fingers);
    if (side === numberSide()) {
      const n = chordNumber(m.fingers, world, settings.sixSeven);
      m.band = heightBand(lm[9].y, m.band);
      return { lm, side, code: n ? n + 10 * (m.band + 1) : 0 };
    }
    m.facing = palmFacing(world, side, m.facing);
    return { lm, side, code: 10 * (m.facing + 1) + COLOR_OF_COUNT[countFingers(m.fingers)] };
  });
  if (hands.length) lastSeenMs = nowMs;
  // The face is read for the eyebrows, and now and then with no hands in view,
  // to know someone is still there.
  if (faceLandmarker && ++frame % (settings.brow ? 2 : 30) === 0 && (settings.brow || !hands.length)) readBrows(nowMs);
}
function readBrows(nowMs) {
  const cats = faceLandmarker.detectForVideo(video, nowMs).faceBlendshapes?.[0]?.categories;
  face.present = !!cats;
  if (cats) lastSeenMs = nowMs;
  face.brow = cats ? cats.find((c) => c.categoryName === 'browInnerUp')?.score || 0 : 0;
  // A relaxed face for 2 s sets where "raised" begins, for this person.
  if (!calib.done && face.present) {
    if (!calib.startedAt) calib.startedAt = Date.now();
    calib.samples.push(face.brow);
    if (Date.now() - calib.startedAt >= 2000 && calib.samples.length >= 8) {
      browThreshold = Math.min(0.7, Math.max(0.35, calib.samples.reduce((a, b) => a + b, 0) / calib.samples.length + 0.25));
      calib.done = true;
    }
  }
}
const numberSide = () => (settings.hand === 'right' ? 'Right' : 'Left');

function tick(nowMs) {
  requestAnimationFrame(tick);
  if (sounding && rack) heardMs += Math.min(100, nowMs - lastTickMs);
  lastTickMs = nowMs;
  if (!cameraOn || !handLandmarker) {
    const k = hint(nowMs);
    if (k !== statusKey && (!statusKey || HINTS.includes(statusKey))) status(k);
    return;
  }
  readHands(nowMs);
  if (hands.length && nowMs - frameAt > 1000) hands = []; // the camera froze: never hold notes on an old picture
  let numberRaw = null, typeRaw = null;
  for (const h of hands) { if (h.side === numberSide()) numberRaw = h.code; else typeRaw = h.code; }
  const numberNow = numberSteady.update(numberRaw, nowMs);
  const typeNow = typeSteady.update(typeRaw, nowMs);
  const settled = (raw, now) => raw == null || raw === now;
  if (!(numberNow > 0)) handsPlaying = false;
  else if (settled(numberRaw, numberNow) && settled(typeRaw, typeNow)) {
    handsPlaying = true;
    degree = Math.min(numberNow % 10, names.length) - 1;
    handOctave = Math.floor(numberNow / 10) - 1;
    const tc = typeNow == null ? 10 : typeNow, q = Math.floor(tc / 10) - 1, c = tc % 10;
    // Lit at once even when the chord stays the same (IV is F sideways or palm).
    if (q !== quality || c !== color) { quality = q; color = c; lightUp(); }
  }
  if (settings.brow && face.present && calib.done) {
    if (!sustainBrow && face.brow > browThreshold) sustainBrow = true;
    else if (sustainBrow && face.brow < browThreshold - 0.1) sustainBrow = false;
  } else sustainBrow = false;
  endSustain();
  if (handsPlaying) play(); else if (sounding && !held.size && !keysDown.length) stop();
  // Browsers start sound only after a tap or a key: hands alone can't do it.
  const soundOff = !window.Tone || Tone.context.state !== 'running', calibrating = !calib.done && settings.brow;
  if (hands.length || calibrating) lastHandMs = nowMs;
  status(soundOff ? 'tapForSound' : !rack && handsPlaying ? 'loadingSound' : calibrating ? 'calibrating' : sustain() && sounding ? 'sustainOn' : hint(nowMs));
  draw();
}

// --- LAYOUT: the page never turns vertical on a phone (as the Piano) ---
// An upright phone shows the stage turned the way the phone was last held
// sideways, so nothing jumps; sideways phones and computers fit the window.
const stage = $('stage'), coarse = matchMedia('(pointer: coarse)');
let stageW = innerWidth, stageH = innerHeight, turnMatrix = null, lastAngle = 90;
function layout() {
  const w = innerWidth, h = innerHeight;
  const angle = screen.orientation ? screen.orientation.angle : window.orientation;
  if (w > h && typeof angle === 'number') lastAngle = angle;
  const phone = coarse.matches && Math.min(w, h) < 600, turned = phone && h > w;
  stageW = turned ? h : w; stageH = turned ? w : h;
  const b = document.body.classList;
  b.toggle('phone', phone); b.toggle('turned', turned); b.toggle('flipped', turned && (lastAngle === 270 || lastAngle === -90));
  b.toggle('compact', stageH <= 500); b.toggle('narrow', stageW < 640);
  stage.style.width = `${stageW}px`; stage.style.height = `${stageH}px`;
  turnMatrix = turned ? new DOMMatrixReadOnly(getComputedStyle(stage).transform) : null;
  sizeCanvas(); sizeWave();
}
// Dropdown lists open up or down by the room on the stage, not on the screen.
function toLocal(x, y) { return turnMatrix ? turnMatrix.inverse().transformPoint(new DOMPoint(x, y)) : { x, y }; }
setSelectRoom((trigger) => {
  const r = trigger.getBoundingClientRect(), a = toLocal(r.left, r.top), z = toLocal(r.right, r.bottom);
  return { above: Math.min(a.y, z.y), below: stageH - Math.max(a.y, z.y) };
});
addEventListener('resize', layout);
addEventListener('orientationchange', () => setTimeout(layout, 250));

// --- THE CHORD'S WAVE across the screen ---
// Drawn from the notes playing (the sum of their waves, slowed right down), so
// every chord has its own shape; it glides to the next chord and settles into
// a calm line when nothing plays. Still, not moving, with reduce motion on.
const waveCanvas = $('wave'), wctx = waveCanvas.getContext('2d');
const stillWave = matchMedia('(prefers-reduced-motion: reduce)');
const waveNotes = []; // { f, a } shown now, low to high
let waveLevel = 0, waveTime = 0, waveLast = 0, waveFrame = 0, waveSkip = false;
function sizeWave() { const r = devicePixelRatio || 1; waveCanvas.width = stageW * r; waveCanvas.height = stageH * r; wakeWave(); }
// With no chord it is drawn every second frame; behind a window, or with reduce motion on,
// once and then not until something changes. The next frame after this one is always drawn.
function wakeWave() {
  waveSkip = true;
  if (!waveFrame) { waveLast = performance.now(); waveFrame = requestAnimationFrame(drawWave); }
}
stillWave.addEventListener('change', wakeWave);
function drawWave(now) {
  const rests = !sounding && waveLevel <= 0.01;
  waveSkip = rests && !waveSkip;
  waveFrame = waveSkip || !rests || !(stillWave.matches || document.documentElement.classList.contains('window-open')) ? requestAnimationFrame(drawWave) : 0;
  if (waveSkip) return;
  const dt = Math.min(0.05, Math.max(0, (now - waveLast) / 1000)); waveLast = now;
  const target = sounding ? sounding.freqs : [];
  waveLevel += ((sounding ? 1 : 0) - waveLevel) * Math.min(1, dt * (sounding ? 7 : 2.2));
  for (let i = 0; i < Math.max(target.length, waveNotes.length); i++) {
    const n = waveNotes[i] || (waveNotes[i] = { f: target[i] || 220, a: 0 });
    if (target[i]) n.f += (target[i] - n.f) * Math.min(1, dt * 9); // glides like the Dreamy synth
    n.a += ((target[i] ? 1 : 0) - n.a) * Math.min(1, dt * 7);
  }
  if (!stillWave.matches) waveTime += dt;
  const W = waveCanvas.width, H = waveCanvas.height, r = devicePixelRatio || 1;
  wctx.clearRect(0, 0, W, H);
  const low = Math.min(...waveNotes.filter((n) => n.a > 0.05).map((n) => n.f), 110);
  const span = 2.5 / low, drift = waveTime * 0.004; // 2.5 periods of the lowest note, drifting slowly
  const sum = waveNotes.reduce((s, n) => s + n.a, 0) || 1;
  const amp = H * (0.012 + 0.13 * waveLevel), mid = H * 0.5;
  wctx.beginPath();
  for (let x = 0; x <= W; x += 3 * r) {
    const t = (x / W) * span + drift;
    let y = 0;
    for (const n of waveNotes) y += n.a * Math.sin(2 * Math.PI * n.f * t);
    // a little movement even when quiet, so the line breathes
    y = y / sum + (1 - waveLevel) * Math.sin(2 * Math.PI * (x / W * 2 + waveTime * 0.25));
    x ? wctx.lineTo(x, mid + y * amp) : wctx.moveTo(x, mid + y * amp);
  }
  wctx.lineJoin = 'round'; wctx.lineCap = 'round';
  wctx.strokeStyle = look.right; wctx.shadowColor = look.right;
  wctx.globalAlpha = 0.25 + 0.65 * waveLevel;
  wctx.lineWidth = 3 * r; wctx.shadowBlur = (look.blur + 10) * r;
  wctx.stroke();
  wctx.globalAlpha = 1; wctx.shadowBlur = 0;
}

// --- DRAWING THE HANDS AND WHAT THEY SHOW ---
const BONES = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
let look = {};
function readLook() {
  const cs = getComputedStyle(document.body);
  const g = (v) => cs.getPropertyValue(v).trim();
  look = { left: g('--color-left'), right: g('--color-right'), text: g('--color-text'), bg: g('--bg-page'), font: g('--font-display'), blur: parseInt(g('--shadow-blur'), 10) || 0,
    under: ['snap', 'pink'].includes(document.body.dataset.theme) ? 'rgba(255, 255, 255, 0.75)' : 'rgba(0, 0, 0, 0.55)' };   // under the hand's lines, so they show on any picture
  wakeWave();
}
function sizeCanvas() { canvas.width = stageW; canvas.height = stageH; }
// The picture fills the window (object-fit: cover) and is mirrored, like a mirror.
function toCanvas(p) {
  const vw = video.videoWidth || 1280, vh = video.videoHeight || 720, W = canvas.width, H = canvas.height;
  const s = Math.max(W / vw, H / vh);
  return { x: W / 2 - (p.x - 0.5) * vw * s, y: H / 2 + (p.y - 0.5) * vh * s };
}
const KIND_WORD = { 1: 'qMaj', [-1]: 'qMin' }, COLOR_WORD = ['cPlain', 'c7', 'cSus', 'cAdd9'];
function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (const h of hands) {
    const pts = h.lm.map(toCanvas);
    const col = h.side === numberSide() ? look.right : look.left;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.lineWidth = 7; ctx.strokeStyle = look.under; ctx.beginPath();
    for (const [a, b] of BONES) { ctx.moveTo(pts[a].x, pts[a].y); ctx.lineTo(pts[b].x, pts[b].y); }
    ctx.stroke();
    ctx.lineWidth = 3; ctx.strokeStyle = col; ctx.shadowColor = col; ctx.shadowBlur = look.blur;
    for (const [a, b] of BONES) { ctx.beginPath(); ctx.moveTo(pts[a].x, pts[a].y); ctx.lineTo(pts[b].x, pts[b].y); ctx.stroke(); }
    ctx.shadowBlur = 0; ctx.fillStyle = look.text; ctx.lineWidth = 1.5; ctx.strokeStyle = look.under;
    for (const p of pts) { ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(p.x, p.y, 4.75, 0, Math.PI * 2); ctx.stroke(); }
    if (h.code == null) continue;
    let text;
    if (h.side === numberSide()) {
      const n = h.code % 10, band = Math.floor(h.code / 10) - 1;
      text = n ? (numerals[n - 1] || String(n)) + (band > 0 ? ' ↑' : band < 0 ? ' ↓' : '') : ''; // a fist: nothing
    } else {
      // Only what changes the chord: major (palm) or minor (back), and the colour.
      const q = Math.floor(h.code / 10) - 1, c = h.code % 10;
      text = [q ? t(KIND_WORD[q]) : '', c ? t(COLOR_WORD[c]) : ''].filter(Boolean).join(' · ');
    }
    if (!text) continue;
    const big = h.side === numberSide(), k = stageH <= 500 ? 0.7 : 1; // smaller on a phone
    ctx.font = `700 ${Math.round((big ? 34 : 18) * k)}px ${look.font}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    const x = pts[9].x, y = Math.min(...pts.map((p) => p.y)) - 12, w = ctx.measureText(text).width + 20 * k, hgt = (big ? 44 : 30) * k;
    ctx.fillStyle = look.bg; ctx.globalAlpha = 0.72;
    ctx.beginPath(); (ctx.roundRect || ctx.rect).call(ctx, x - w / 2, y - hgt + 4, w, hgt, 10); ctx.fill();
    ctx.globalAlpha = 1; ctx.lineWidth = 2; ctx.strokeStyle = col; ctx.stroke();   // whose label: the box has the hand's colour
    ctx.fillStyle = look.text;
    ctx.fillText(text, x, y);
  }
}

// --- RECORDING (as in Choordination: audio only or screen + audio, your voice mixed in) ---
let isRecording = false, recStart = 0, recTimer = null, recMode = 'audio', recStarting = false;
let screenRecorder = null, screenStream = null, screenChunks = [];
let micSrc = null, micGain = null, micStream = null, micOnly = null;
const fmtTime = (ms) => { const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function updateRecordButton() {
  recTime.textContent = isRecording ? fmtTime(Date.now() - recStart) : '';
  recordBtn.classList.toggle('recording', isRecording);
  recordBtn.title = t(isRecording ? 'recStopAria' : 'recordAria');
  recordBtn.setAttribute('aria-label', recordBtn.title);
}
const micNotice = createMicNotice({ t });
let doneVoice = () => {}, stopWatching = () => {};
async function connectVoice() {
  micNotice.hide();
  if (!$('rec-voice').checked) return;
  let s = stream && stream.getAudioTracks().length ? stream : null;
  if (!s) {
    doneVoice = recordingSession();
    try { s = micOnly = await askMicrophone(MIC); }
    catch (err) { console.warn('Chordigits: microphone', err); doneVoice(); micNotice.show('voice'); return; }
    stopWatching = watchVoice(s.getAudioTracks()[0], () => micNotice.show('voice'));
  }
  // The microphone goes only into the recording, never to the speakers.
  const raw = Tone.getContext().rawContext;
  if (micStream !== s) {
    try { if (micSrc) micSrc.disconnect(); } catch { /* ignore */ }
    micSrc = raw.createMediaStreamSource(s); micGain = raw.createGain(); micSrc.connect(micGain); micStream = s;
  }
  micGain.connect(streamDest);
  Tone.connect(micGain, recorder);
}
function disconnectVoice() {
  stopWatching();
  try { if (micGain) micGain.disconnect(); } catch { /* ignore */ }
  if (micOnly) { micOnly.getTracks().forEach((tr) => tr.stop()); if (micStream === micOnly) { micSrc = micGain = micStream = null; } micOnly = null; }
  doneVoice();
}
function wav(buffer) {
  const ch = Math.min(2, buffer.numberOfChannels || 1), rate = buffer.sampleRate, n = buffer.length, size = n * ch * 2;
  const dv = new DataView(new ArrayBuffer(44 + size));
  const str = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); dv.setUint32(4, 36 + size, true); str(8, 'WAVE'); str(12, 'fmt '); dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true); dv.setUint16(22, ch, true); dv.setUint32(24, rate, true); dv.setUint32(28, rate * ch * 2, true);
  dv.setUint16(32, ch * 2, true); dv.setUint16(34, 16, true); str(36, 'data'); dv.setUint32(40, size, true);
  const data = Array.from({ length: ch }, (_, c) => buffer.getChannelData(c));
  for (let i = 0, o = 44; i < n; i++) for (let c = 0; c < ch; c++, o += 2) { const v = Math.max(-1, Math.min(1, data[c][i])); dv.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true); }
  return new Blob([dv.buffer], { type: 'audio/wav' });
}
function download(blob, ext) {
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = 'chordigits-' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + '.' + ext;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
const busy = (on) => { $('busy').hidden = !on; };
const nextPaint = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
function beginRecording() { isRecording = true; recStart = Date.now(); recTimer = setInterval(updateRecordButton, 500); updateRecordButton(); }
recordBtn.addEventListener('click', async (e) => {
  if (recStarting) return;
  if (isRecording) { stopRecording(); return; }
  await loadRack();
  if (!recorder) return;
  $('rec-screen').hidden = !navigator.mediaDevices?.getDisplayMedia;
  modals.open(recModal, e.currentTarget);
});
$('rec-audio').addEventListener('click', async () => {
  modals.hideAll();
  recStarting = true; await connectVoice(); recStarting = false;
  recMode = 'audio'; recorder.start(); beginRecording();
});
$('rec-screen').addEventListener('click', async () => {
  modals.hideAll();
  let s;
  try { s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: false }); } catch { return; }
  recStarting = true; await connectVoice(); recStarting = false;
  recMode = 'screen'; screenStream = s;
  const mixed = new MediaStream([...s.getVideoTracks(), ...streamDest.stream.getAudioTracks()]);
  const mime = ['video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m)) || '';
  screenChunks = [];
  screenRecorder = new MediaRecorder(mixed, { videoBitsPerSecond: 8000000, audioBitsPerSecond: 128000, ...(mime ? { mimeType: mime } : {}) });
  screenRecorder.ondataavailable = (ev) => { if (ev.data && ev.data.size) screenChunks.push(ev.data); };
  screenRecorder.onstop = async () => {
    busy(true); await nextPaint();
    const type = screenRecorder.mimeType || mime || 'video/webm';
    download(new Blob(screenChunks, { type }), type.includes('mp4') ? 'mp4' : 'webm');
    screenChunks = []; screenStream.getTracks().forEach((tr) => tr.stop()); screenStream = screenRecorder = null;
    busy(false);
  };
  s.getVideoTracks()[0].addEventListener('ended', () => { if (isRecording && recMode === 'screen') stopRecording(); });
  screenRecorder.start();
  beginRecording();
});
async function stopRecording() {
  clearInterval(recTimer); isRecording = false; updateRecordButton();
  if (recMode === 'screen') { if (screenRecorder && screenRecorder.state !== 'inactive') screenRecorder.stop(); disconnectVoice(); return; }
  const blob = await recorder.stop();
  disconnectVoice();
  busy(true); await nextPaint();
  try { download(wav(await Tone.getContext().rawContext.decodeAudioData(await blob.arrayBuffer())), 'wav'); }
  catch (err) { console.warn('Chordigits: WAV', err); download(blob, blob.type.includes('mp4') ? 'm4a' : 'webm'); }
  busy(false);
}

// --- WINDOWS ---
const modals = createModalManager({
  modals: [settingsModal, aboutModal, recModal, supportModal, helpModal],
  onHidden: wakeWave,
  escapeAction: (m) => (m === supportModal && support.locked() ? 'ignore' : 'hide'),
});
closeOnBackdrop(modals);
document.querySelectorAll('.modal-header .close-btn').forEach((b) => b.addEventListener('click', () => modals.hideAll()));
// The Patreon window waits for a pause after playing (never during a chord).
const support = createSupportPrompt({ dialog: supportModal, modals, t, isBusy: () => !!sounding });
$('settings-btn').addEventListener('click', (e) => modals.open(settingsModal, e.currentTarget));
aboutAndHelp(modals);
$('start-camera').addEventListener('click', startCamera);
$('no-camera').addEventListener('click', () => { loadRack(); showMsg(null); });
$('how-ok').addEventListener('click', () => modals.hideAll());

// --- SETTINGS WINDOW ---
function keyOptions() {
  const solfege = inSolfege();
  keySelect.innerHTML = `<option value="chromatic"${cameraOn ? ' disabled' : ''}>${t('chromatic')}</option>`
    + ['maj', 'min'].map((type) => Array.from({ length: 12 }, (_, i) => `<option value="${i}_${type}">${prettyChord(keyRootName(i, type, solfege))} ${t(type === 'maj' ? 'major' : 'minor')}</option>`).join('')).join('');
  keySelect.value = settings.key;
  setupCustomSelects();
}
themeSelect.innerHTML = THEMES.map(([value, k]) => `<option value="${value}" data-i18n="${k}"></option>`).join('');
langSelect.innerHTML = LANGUAGES.map((l) => `<option value="${l}">${LANGUAGE_NAMES[l]}</option>`).join('');
soundSelect.innerHTML = INSTRUMENTS.map((id) => `<option value="${id}" data-i18n="inst${id[0].toUpperCase()}${id.slice(1)}"></option>`).join('');
themeSelect.addEventListener('change', () => { settings.theme = themeSelect.value; applyTheme(settings.theme); readLook(); saveLook({ theme: settings.theme }); });
langSelect.addEventListener('change', () => { settings.lang = langSelect.value; applyLanguage(); saveLook({ lang: settings.lang }); });
watchLook((l) => {
  if (l.theme !== settings.theme) { settings.theme = themeSelect.value = l.theme; applyTheme(l.theme); readLook(); setupCustomSelects(); }
  if (l.lang !== settings.lang) { settings.lang = langSelect.value = l.lang; applyLanguage(); }
});
const onChange = (el, fn) => el.addEventListener('change', () => { fn(el.value); });
onChange(keySelect, (v) => { settings.key = v; save(); stop(); keyContext(); });
const pressNames = () => [...namesSeg.children].forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.names === 'solfege') === inSolfege())));
const showNames = () => { pressNames(); keyContext(); keyOptions(); };
[...namesSeg.children].forEach((b) => b.addEventListener('click', () => { settings.notation = b.dataset.names; saveLook({ names: settings.notation }); showNames(); }));
watchNames((v) => { settings.notation = v; showNames(); });
onChange(soundSelect, (v) => { stop(); releaseAll(); settings.sound = v; save(); });
const showSwitches = () => { glideSwitch.setAttribute('aria-checked', String(settings.glide)); browSwitch.setAttribute('aria-checked', String(settings.brow)); };
glideSwitch.addEventListener('click', () => { stop(); releaseAll(); settings.glide = !settings.glide; showSwitches(); save(); });
function showVolume() {
  volumeSlider.style.setProperty('--fill', `calc(12px + (100% - 24px) * ${settings.volume / 125})`);
  $('volume-out').textContent = `${settings.volume}%`;
  volumeSlider.setAttribute('aria-valuetext', `${settings.volume}%`);
}
volumeSlider.addEventListener('input', () => { settings.volume = Number(volumeSlider.value); showVolume(); if (rack) rack.setVolume(settings.volume); });
onChange(octaveSelect, (v) => { settings.octave = Number(v); lastUpper = null; stop(); });
onChange(styleSelect, (v) => { settings.style = v; lastUpper = null; stop(); });
onChange(handSelect, (v) => { settings.hand = v; save(); howToPlay(); numberSteady.reset(); typeSteady.reset(); });
onChange(sixSelect, (v) => { settings.sixSeven = v; save(); howToPlay(); });
browSwitch.addEventListener('click', () => { settings.brow = !settings.brow; showSwitches(); sustainBrow = false; howToPlay(); });

function applyLanguage() {
  i18n.apply();
  pressNames();
  howToPlay();
  keyContext();
  keyOptions();
  updateRecordButton();
  mountCameraLook($('cam-look'), t);
  showCamSwitch();
  const camTop = document.createElement('div'), camTitle = document.querySelector('.cam-look-title');   // its title and the button on one row
  camTop.className = 'cam-top';
  camTitle.replaceWith(camTop);
  camTop.append(camTitle, camSwitch);
  if (msgKey) showMsg(msgKey);
  if (statusKey) status(statusKey);
  if (waitKey) waitFor(waitKey);
  if (sounding) showChord(sounding);
}

// --- START ---
applyTheme(settings.theme);
readLook();
if (document.fonts && document.fonts.ready) document.fonts.ready.then(readLook);
themeSelect.value = settings.theme;
langSelect.value = settings.lang;
soundSelect.value = settings.sound;
showSwitches();
handSelect.value = settings.hand;
sixSelect.value = settings.sixSeven;
octaveSelect.value = String(settings.octave);
volumeSlider.value = settings.volume;
showVolume();
startGlass();
applyLanguage();
loadRack();
// The camera is the way to play, but it's asked for only after a tap on Start
// the camera (Drephie, 2026-12-05). If this browser already allows it, it
// starts at once: no question is shown then.
showMsg('intro');
navigator.permissions?.query({ name: 'camera' }).then((p) => { if (p.state === 'granted' && msgKey === 'intro') startCamera(); }).catch(() => {});
if (!saved.seenHow) { modals.open(helpModal); helpModal.scrollTop = 0; save(); } // How to play, on the first visit only
layout();
requestAnimationFrame(tick);
wakeWave();
registerHubWorker();
