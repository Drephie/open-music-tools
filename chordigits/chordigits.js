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
import { createRecorder } from '../shared/recorder.js';
import { createPicture, filmSize } from '../shared/record-picture.js';
import { saveTake } from '../shared/ui/save-take.js';
import { pageSound } from '../shared/audio-session.js';
import { mountCameraLook } from '../shared/camera-look.js';
import { openVision } from '../shared/vision-files.js';
import { keepAwake } from '../shared/wake-lock.js';
import { CHORDIGITS_STRINGS } from './strings.js';

const $ = (id) => document.getElementById(id);
pageSound({ isPlaying: () => recorder.busy || !!sounding || !!(guide && guide.playing), stop: () => { if (guide) guide.stop(); letGo(); if (rack) rack.silence(); } });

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
let songKey = null, resting = false, heldAs = null; // Learn a song: its key now; a song is being read; what goes on over a change of key
let key = parseKey(settings.key), names = [], numerals = [];
let degree = 0, quality = 0, color = 0, handOctave = 0;
let lastUpper = null;

function keyContext() {
  key = parseKey(songKey || settings.key);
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
let rack = null, rackLoading = null;
function loadRack() {
  if (!rackLoading) {
    rackLoading = createRack().then((r) => {
      rack = r;
      rack.setVolume(settings.volume);
      if (statusKey === 'loadingSound') status(null);
    }).catch((err) => { rackLoading = null; console.warn('Chordigits: sound', err); showMsg('errAudio'); });
  }
  return rackLoading;
}
// Browsers allow sound only after a tap (for a finger, the lift): any tap or key unlocks it.
const unlockAudio = () => { if (window.Tone && Tone.context.state !== 'running') startAudio(); };
['pointerup', 'touchend', 'click', 'keydown'].forEach((ev) => window.addEventListener(ev, unlockAudio, true));

const handsSay = () => `${degree} ${quality} ${color} ${handOctave}`;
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
  if (sounding && heldAs === handsSay()) return;
  heldAs = null;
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
  picture.fading(info ? 0 : 800);   // the video fades it out too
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
  if (guide && guide.key(e)) { e.preventDefault(); return; }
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
  // for when a recording with "Record my voice" starts (shared/recorder.js).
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
  if (!cameraOn || recorder.busy) lastSeenMs = now;
  else if (document.hidden) { if (now - hiddenSinceMs >= HIDDEN_PAUSE_MS) pauseCamera('hidden'); }
  else if (now - lastSeenMs >= AWAY_PAUSE_MS) pauseCamera('away');
}, 1000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenSinceMs = performance.now(); return; }
  lastSeenMs = performance.now();
  if (cameraPause === 'hidden') startCamera();
});
let statusKey = null;
function status(k) { statusKey = k; const says = k ? t(k) : ''; if (statusEl.textContent !== says) statusEl.textContent = says; statusEl.classList.toggle('piano-keys', k === 'loadingSound'); statusEl.classList.toggle('hint', HINTS.includes(k)); }
// One line that says how to begin, until chords have sounded for 2 seconds in
// all: then never again in this visit. Never while recording.
const HINTS = ['showHands', 'playNumbers'], KNOWS_MS = 2000, NO_HAND_MS = 2000;
let heardMs = 0, lastHandMs = 0, lastTickMs = 0;
function hint(nowMs) {
  if (heardMs >= KNOWS_MS || recorder.busy || resting || (guide && guide.on)) return null;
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
  if (video.readyState < 2 || video.currentTime === lastVideoTime) return false;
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
  return true;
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
  if (!cameraOn || !handLandmarker || resting) {
    const k = hint(nowMs);
    if (k !== statusKey && (!statusKey || HINTS.includes(statusKey))) status(k);
    recorder.frame(nowMs, false);
    return;
  }
  const fresh = readHands(nowMs);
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
  recorder.frame(nowMs, fresh);
}

// --- LAYOUT: the page never turns vertical on a phone (as the Piano) ---
// An upright phone shows the stage turned the way the phone was last held
// sideways, so nothing jumps; sideways phones and computers fit the window.
const stage = $('stage'), coarse = matchMedia('(pointer: coarse)');
let stageW = innerWidth, stageH = innerHeight, turnMatrix = null, lastAngle = 90;
let filming = false, stageX = 0, stageY = 0;   // while a video is recorded the stage has the video's shape, in the middle of the window
function layout() {
  const w = innerWidth, h = innerHeight;
  const angle = screen.orientation ? screen.orientation.angle : window.orientation;
  if (w > h && typeof angle === 'number') lastAngle = angle;
  const phone = coarse.matches && Math.min(w, h) < 600, turned = phone && h > w;
  stageW = turned ? h : w; stageH = turned ? w : h;
  if (filming) ({ width: stageW, height: stageH } = filmSize(stageW, stageH, !phone && video.videoHeight > video.videoWidth));
  stageX = (w - (turned ? stageH : stageW)) / 2; stageY = (h - (turned ? stageW : stageH)) / 2;
  const b = document.body.classList;
  b.toggle('phone', phone); b.toggle('turned', turned); b.toggle('flipped', turned && (lastAngle === 270 || lastAngle === -90));
  b.toggle('filming', filming); b.toggle('compact', stageH <= 500); b.toggle('narrow', stageW < 640);
  stage.style.width = `${stageW}px`; stage.style.height = `${stageH}px`;
  stage.style.left = `${stageX}px`; stage.style.top = `${stageY}px`;
  turnMatrix = turned ? new DOMMatrixReadOnly(getComputedStyle(stage).transform) : null;
  sizeCanvas(); sizeWave();
}
// Dropdown lists open up or down by the room on the stage, not on the screen.
function toLocal(x, y) {
  x -= stageX; y -= stageY;
  return turnMatrix ? turnMatrix.inverse().transformPoint(new DOMPoint(x, y)) : { x, y };
}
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
  const amp = H * (0.012 + 0.13 * waveLevel), mid = H * (filming ? 0.66 : 0.5);   // in a video: under the face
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
  picture.changed(600);   // the camera's colours take half a second to change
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

// --- RECORDING (shared/recorder.js: the sound alone, or a video of the stage, your voice mixed in) ---
// The video shows the page as it is: the camera, the hands and the whole interface, with
// the running time, the numbers and the credit (Drephie, 2026-12-29). Only windows stay out.
const micNotice = createMicNotice({ t });
const picture = createPicture({
  video, canvases: { under: waveCanvas, over: canvas },
  stage: () => ({ width: stageW, height: stageH }), toStage: toLocal,
  still(pen) {
    pen.frame($('theme-frame'));
    pen.svg($('xmas-lights'));
    for (const part of ['#title-btn', '#record-btn', '.header-actions .home-btn', '#settings-btn', '#status', '.cdg-bar', '.support-link', '.designer-credit', '#chord']) pen.all(document.querySelector(part));
  },
});
const recorder = createRecorder({ name: 'chordigits', master: () => rack.master, picture, voiceLost: () => micNotice.show('voice'), onChange: showRecording });
let recTimer = null;
const fmtTime = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
function updateRecordButton() {
  recTime.textContent = recorder.on ? fmtTime(recorder.seconds) : '';
  recordBtn.classList.toggle('recording', recorder.on);
  recordBtn.title = t(recorder.on ? 'recStopAria' : 'recordAria');
  recordBtn.setAttribute('aria-label', recordBtn.title);
}
function showRecording() {
  clearInterval(recTimer);
  if (recorder.on) recTimer = setInterval(updateRecordButton, 500);
  if (recorder.finishing) { setFilming(false); if (guide) guide.recorded(); }
  updateRecordButton();
  $('busy').hidden = !recorder.finishing;
}
async function toggleRecording(opener) {
  if (recorder.on) {
    const take = await recorder.stop();
    if (take) saveTake({ t, file: take.file }); else micNotice.show('recording');
    return;
  }
  if (recorder.busy) return;
  await loadRack();
  if (!rack) return;
  recorder.prepare();
  $('rec-video').hidden = !recorder.canFilm();
  if (guide) guide.askClick($('rec-audio'));
  modals.open(recModal, opener);
}
recordBtn.addEventListener('click', (e) => toggleRecording(e.currentTarget));
function setFilming(on) { if (filming !== on) { filming = on; layout(); picture.changed(); } }
async function record(film) {
  modals.hideAll();
  micNotice.hide();
  setFilming(film);
  if (await recorder.start({ film, voice: $('rec-voice').checked, before: guide && guide.on ? guide.countIn : null })) return;
  if (guide) guide.recorded();
  setFilming(false);
  micNotice.show('recording');
}
$('rec-audio').addEventListener('click', () => record(false));
$('rec-video').addEventListener('click', () => record(true));

// --- WINDOWS ---
const modals = createModalManager({
  modals: [settingsModal, aboutModal, recModal, supportModal, helpModal, $('song-modal'), $('song-options')],
  onHidden: wakeWave,
  escapeAction: (m) => ((m === supportModal && support.locked()) || (guide && guide.escape(m)) ? 'ignore' : 'hide'),
});
closeOnBackdrop(modals);
document.querySelectorAll('.modal-header .close-btn').forEach((b) => b.addEventListener('click', () => modals.hideAll()));
// The Patreon window waits for a pause after playing (never during a chord).
const support = createSupportPrompt({ dialog: supportModal, modals, t, isBusy: () => !!sounding || recorder.busy || !!(guide && guide.busy) });
$('settings-btn').addEventListener('click', (e) => modals.open(settingsModal, e.currentTarget));
aboutAndHelp(modals);
$('start-camera').addEventListener('click', startCamera);
$('no-camera').addEventListener('click', () => { loadRack(); showMsg(null); });
$('how-ok').addEventListener('click', () => modals.hideAll());

// --- LEARN A SONG (shared/song-guide.js, loaded when it is wanted; spec: specs/song-guide.md) ---
// It lies over the stage and is not among the things the video draws.
var guide = null;   // var: the loop and the sound's end ask for it before this line has run
const marks = (els) => `<svg>${els.filter(Boolean).map((el) => {
  const r = el.getBoundingClientRect(), a = toLocal(r.left, r.top), z = toLocal(r.right, r.bottom);
  return `<rect x="${Math.round(Math.min(a.x, z.x)) - 3}" y="${Math.round(Math.min(a.y, z.y)) - 3}" width="${Math.round(Math.abs(a.x - z.x)) + 6}" height="${Math.round(Math.abs(a.y - z.y)) + 6}" rx="12"/>`;
}).join('')}</svg>`;
const songTool = {
  name: 'chordigits', stage, dialog: $('song-modal'), options: $('song-options'),
  get fits() { return !(coarse.matches && Math.min(innerWidth, innerHeight) < 600); },
  openWindow: (el, opener) => { modals.open(el, opener); el.scrollTop = 0; },
  closeWindows: () => modals.hideAll(),
  lang: () => settings.lang, solfege: inSolfege,
  // The two hands as you see yourself: the signs of "How it works", each on its own side.
  hands(step, say, sayN) {
    const asl = settings.sixSeven === 'asl' && step.degree >= 5, n = step.color;
    const sign = (at, words, sheet = '') => `<span><i${sheet} style="--at: ${at}"></i>${words}</span>`;
    const count = sign(asl ? step.degree + 3 : step.degree, step.degree + 1), way = step.quality > 0 ? 0 : step.quality < 0 ? 1 : 2;
    // With a colour: the hand as it has to be, with those fingers up (hands-colors.webp: palm, back, sideways, each with 1 to 3).
    const kind = n ? sign(way * 3 + n - 1, sayN(['withPalm', 'withBack', 'withEdge'][way], { fingers: n === 1 ? say('finger1') : sayN('fingerN', { n }) }), ' class="colors"') : sign(10 + way, say(['palm', 'back', 'edge'][way]));
    const right = settings.hand === 'right';
    return `<span class="cdg-signs sg-signs${right ? '' : ' swapped'}">${right ? kind + count : count + kind}</span>`;
  },
  // Without the camera: the buttons to press.
  aim(step) {
    if (cameraOn) return '';
    const other = step.quality !== quality ? step.quality || quality : 0;
    return marks([numbersEl.children[step.degree], other && document.querySelector(`#qualities [data-q="${other}"]`), step.color !== color && document.querySelector(`#colors [data-c="${step.color}"]`)]);
  },
  room() {
    const header = document.querySelector('.tool-header');
    return { side: Math.max(header.offsetLeft, stageW - header.offsetLeft - header.offsetWidth), top: header.offsetTop };
  },
  covered: () => [document.querySelector('.tool-header')],
  record: (opener) => toggleRecording(opener), seconds: () => (recorder.on ? recorder.seconds : null),
  settings: (opener) => modals.open(settingsModal, opener),
  played: () => (sounding ? sounding.midiNotes : null),
  begin() { stop(); heldAs = null; },
  end() { stop(); songKey = heldAs = null; keyContext(); },
  setKey(k, goesOn) {
    const id = `${k.rootIdx}_${k.scaleType}`;
    if (songKey !== id) { songKey = id; keyContext(); if (goesOn && sounding) heldAs = handsSay(); } else if (!goesOn) heldAs = null;
  },
  rest(on) { resting = on; if (on) { hands = []; handsPlaying = false; stop(); ctx.clearRect(0, 0, canvas.width, canvas.height); status(null); } },
};
$('song-btn').addEventListener('click', async (e) => {
  const opener = e.currentTarget;
  if (recorder.busy || opener.getAttribute('aria-busy') === 'true') return;
  opener.setAttribute('aria-busy', 'true');
  loadRack();
  try {
    if (!guide) { const { createSongGuide } = await import('../shared/song-guide.js'); const made = createSongGuide(songTool); await made.styled; guide = made; }
    if (startCard.classList.contains('intro')) showMsg(null);
    guide.open(opener);
  } catch (err) { console.warn('Chordigits: Learn a song', err); status('songFailed'); }
  opener.removeAttribute('aria-busy');
});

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
themeSelect.addEventListener('change', () => { settings.theme = themeSelect.value; applyTheme(settings.theme); readLook(); if (guide) guide.redraw(); saveLook({ theme: settings.theme }); });
langSelect.addEventListener('change', () => { settings.lang = langSelect.value; applyLanguage(); saveLook({ lang: settings.lang }); });
watchLook((l) => {
  if (l.theme !== settings.theme) { settings.theme = themeSelect.value = l.theme; applyTheme(l.theme); readLook(); setupCustomSelects(); }
  if (l.lang !== settings.lang) { settings.lang = langSelect.value = l.lang; applyLanguage(); }
});
const onChange = (el, fn) => el.addEventListener('change', () => { fn(el.value); });
onChange(keySelect, (v) => { settings.key = v; save(); stop(); keyContext(); });
const pressNames = () => [...namesSeg.children].forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.names === 'solfege') === inSolfege())));
const showNames = () => { pressNames(); keyContext(); keyOptions(); if (guide) guide.redraw(); };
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
onChange(handSelect, (v) => { settings.hand = v; save(); howToPlay(); numberSteady.reset(); typeSteady.reset(); if (guide) guide.redraw(); });
onChange(sixSelect, (v) => { settings.sixSeven = v; save(); howToPlay(); if (guide) guide.redraw(); });
browSwitch.addEventListener('click', () => { settings.brow = !settings.brow; showSwitches(); sustainBrow = false; howToPlay(); });

function applyLanguage() {
  i18n.apply();
  picture.changed();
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
  if (guide) guide.redraw();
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
