/* key-speed-changer/key-speed-changer.js: the Key & Speed Changer (spec:
 * specs/key-speed-changer.md). Open an MP3 or WAV on the device, move its key
 * and speed, try it, then make the changed song in the background
 * (./worker.js) and download it as the same kind of file.
 *   - Opening: ./rules.js tells MP3 from WAV and reads its quality; the
 *     browser decodes it at the file's own sample rate.
 *   - Trying it: Signalsmith Stretch's own AudioWorklet node
 *     (shared/vendor/signalsmith-stretch/), in an AudioContext at the song's
 *     rate, so key and speed changes are heard at once.
 *   - Making it: ./worker.js (./engine.js, and lamejs for an MP3), with the
 *     song's wave drawn stretching and rising or falling as it goes.
 * The song and the file made are never stored: only the settings are.
 */
import SignalsmithStretch from '../shared/vendor/signalsmith-stretch/SignalsmithStretch.mjs';
import { formatTime } from '../shared/analysis-rules.js';
import { LANGUAGES, mergeStrings, createI18n } from '../shared/ui/i18n.js';
import { HUB_STRINGS } from '../shared/ui/strings.js';
import { setupCustomSelects } from '../shared/ui/select.js';
import { createModalManager } from '../shared/ui/modal.js';
import { THEMES, LANGUAGE_NAMES, PATREON_URL, DESIGNER_URL, REPO_URL, loadSettings, saveSettings, applyTheme, aboutAndHelp, closeOnBackdrop, createSupportPrompt, loadLook, saveLook, watchLook, atLimit, songSlider, songDrop, showProblem, passingProblem, hideProblem, retellProblem, spaceIsFor, waitTitle, goHome } from '../shared/ui/page.js';
import { registerHubWorker } from '../shared/offline.js';
import { themeBars, themeBar, themeRest, themeBlocks } from '../shared/ui/song-wait.js';
import { startGlass } from '../shared/ui/glass.js';
import { pageSound, keepContext } from '../shared/audio-session.js';
import {
  KEY_MIN, KEY_MAX, SPEED_MIN, SPEED_MAX, SPEED_STEP, MAX_SECONDS, clampKey, clampSpeed, outputSeconds,
  fileKind, readWavInfo, readMp3Info, mp3Bitrate, wavBits, outputName, peaks,
} from './rules.js';
import { CHANGER_STRINGS } from './strings.js';

const $ = (id) => document.getElementById(id);
const SETTINGS_KEY = 'key-speed-changer.settings.v1';

pageSound({ isPlaying: () => playing, stop: () => { if (playing) stopPlaying(); } });

// --- SETTINGS (never the song, its key or speed, or the file made) ---
const settings = {};
Object.assign(settings, loadLook(loadSettings(SETTINGS_KEY)));
const save = () => saveSettings(SETTINGS_KEY, settings);

const i18n = createI18n({
  strings: mergeStrings(HUB_STRINGS, CHANGER_STRINGS),
  getLang: () => settings.lang,
  vars: { patreon: PATREON_URL, instagram: DESIGNER_URL, repo: REPO_URL },
});
const { t, tf } = i18n;

const views = { start: $('start-view'), song: $('song-view') };
const keyOut = $('key-out'), speedSlider = $('speed-slider'), speedOut = $('speed-out');
const playBtn = $('play-btn'), playLabel = $('play-label'), posSlider = $('pos-slider'), timesEl = $('times');
const changeBtn = $('change-btn'), cancelBtn = $('cancel-btn'), downloadBtn = $('download-btn'), againLink = $('download-again');
const stage = $('stage'), stageText = $('stage-text');
const themeSelect = $('theme-select'), langSelect = $('lang-select');
const settingsModal = $('settings-modal'), aboutModal = $('about-modal'), supportModal = $('support-modal'), leaveModal = $('leave-modal');

function show(view) { for (const [name, el] of Object.entries(views)) el.hidden = name !== view; }

// --- THE SONG ---
// song: { name, kind, sampleRate, channels: [Float32Array], seconds, bits, bitrate, wave }
let song = null, semitones = 0, speed = 100, opening = 0;

function startError(key, vars) {
  showOpening(false);
  if (song) { passingProblem($('song-error'), () => tf(key, vars || {})); return; }   // the song before stays as it was
  showProblem($('start-error'), () => tf(key, vars || {}));
  show('start');
}

// Decode at the file's own sample rate, so the new file keeps it.
async function decodeAt(bytes, sampleRate, channels) {
  const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const ctx = new Ctx(Math.max(1, Math.min(channels || 2, 32)), 1, sampleRate);
  return new Promise((resolve, reject) => {
    const p = ctx.decodeAudioData(bytes, resolve, () => reject(new Error('decode')));
    if (p && p.catch) p.catch(() => reject(new Error('decode')));
  });
}

// The button that was pressed says that the song is being opened.
function showOpening(on) {
  $('upload-btn').classList.toggle('opening', on);
  $('upload-btn').lastElementChild.textContent = t(on ? 'opening' : 'upload');
  $('opening').textContent = on ? t('opening') : '';
  if (song) $('file-name').textContent = on ? t('opening') : song.name;
}
async function openFile(file) {
  if (!file || making) return;
  stopPlaying();
  const my = ++opening;
  hideProblem($('start-error'));
  showOpening(true);
  let bytes;
  try { bytes = new Uint8Array(await file.arrayBuffer()); } catch { if (my === opening) startError('badFile'); return; }
  if (my !== opening) return;
  const kind = fileKind(bytes.subarray(0, 65536), file.name);
  if (!kind) { startError('notMp3Wav'); return; }
  const info = kind === 'wav' ? readWavInfo(bytes.subarray(0, 65536)) : readMp3Info(bytes.subarray(0, 65536));
  let buffer = null;
  try { buffer = await decodeAt(bytes.slice().buffer, info ? info.sampleRate : 44100, info && info.channels); } catch { /* tried below */ }
  if (!buffer && info) { try { buffer = await decodeAt(bytes.slice().buffer, 44100, 2); } catch { /* not a song */ } }
  if (my !== opening) return;
  if (!buffer || !buffer.length) { startError('badFile'); return; }
  if (buffer.duration > MAX_SECONDS + 0.5) { startError('tooLong', { max: MAX_SECONDS / 60 }); return; }
  const channels = [];
  for (let c = 0; c < buffer.numberOfChannels; c++) channels.push(new Float32Array(buffer.getChannelData(c)));
  showOpening(false);
  // Only now, so a file that can't be opened never asks.
  leaving(() => {
    forgetSong();
    song = {
      name: file.name, kind, sampleRate: buffer.sampleRate, channels, seconds: buffer.duration,
      bits: wavBits(info), bitrate: kind === 'mp3' ? mp3Bitrate(info, buffer.duration, bytes.length) : 0,
      wave: peaks(channels, 400),
    };
    semitones = 0; speed = 100; position = 0;
    $('file-name').textContent = file.name;
    $('file-name').title = file.name;
    show('song');
    showControls();
    showMade();
    updatePosition();
    $('key-up').focus({ preventScroll: true });
  });
}

// A new version not downloaded yet: ask before it is let go.
const unsaved = () => !!made && !made.taken;
let leaveFor = null, going = false; // going: Leave was pressed, so the browser doesn't ask again
function leaving(go, opener) {
  if (!unsaved()) { go(); return; }
  stopPlaying();
  leaveFor = go;
  modals.open(leaveModal, opener);
}
$('leave-stay').addEventListener('click', () => modals.hideAll());
$('leave-now').addEventListener('click', () => { modals.hideAll(false); leaveFor(); });
document.querySelector('.home-btn').addEventListener('click', (e) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !unsaved()) return;
  const link = e.currentTarget;
  e.preventDefault();
  leaving(() => { going = true; goHome(link); }, link);
});
window.addEventListener('pageshow', () => { going = false; });

function forgetSong() {
  stopPlaying();
  cancelMaking();
  dropMade();
  if (preview) { try { preview.node.disconnect(); preview.ctx.close(); } catch { /* closed */ } preview = null; }
  song = null;
}

// --- KEY AND SPEED ---
function showControls() {
  keyOut.textContent = semitones > 0 ? `+${semitones}` : String(semitones);
  keyOut.classList.toggle('changed', semitones !== 0);
  const n = Math.abs(semitones);
  let words = semitones === 0 ? t('keySame') : semitones > 0 ? (n === 1 ? t('keyHigher1') : tf('keyHigher', { n })) : (n === 1 ? t('keyLower1') : tf('keyLower', { n }));
  if (n === 12) words += ' ' + t('keyOctave');
  $('key-words').textContent = words;
  keyOut.setAttribute('aria-label', `${t('key')}: ${words}`);
  $('key-reset').hidden = semitones === 0;
  atLimit($('key-down'), semitones <= KEY_MIN);
  atLimit($('key-up'), semitones >= KEY_MAX);

  speedSlider.value = speed;
  speedSlider.style.setProperty('--fill', `calc(12px + (100% - 24px) * ${(speed - SPEED_MIN) / (SPEED_MAX - SPEED_MIN)})`);
  speedOut.textContent = `${speed}%`;
  const sw = speed === 100 ? t('speedSame') : speed < 100 ? t('slower') : t('faster');
  $('speed-words').textContent = sw;
  speedSlider.setAttribute('aria-valuetext', `${speed}%, ${sw}`);
  $('speed-reset').hidden = speed === 100;
  atLimit($('speed-down'), speed <= SPEED_MIN);
  atLimit($('speed-up'), speed >= SPEED_MAX);

  const nothing = semitones === 0 && speed === 100;
  changeBtn.disabled = nothing || making;
  $('change-hint').hidden = !nothing || making || !!made;
  updatePosition();
}

function setKeySpeed(k, s) {
  if (making) return;
  const nk = clampKey(k), ns = clampSpeed(s);
  if (nk === semitones && ns === speed) return;
  semitones = nk; speed = ns;
  showMade();
  showControls();
  if (playing) sendLive();
}
$('key-down').addEventListener('click', () => setKeySpeed(semitones - 1, speed));
$('key-up').addEventListener('click', () => setKeySpeed(semitones + 1, speed));
$('key-reset').addEventListener('click', () => { setKeySpeed(0, speed); $('key-up').focus(); });
$('speed-down').addEventListener('click', () => setKeySpeed(semitones, speed - SPEED_STEP));
$('speed-up').addEventListener('click', () => setKeySpeed(semitones, speed + SPEED_STEP));
$('speed-reset').addEventListener('click', () => { setKeySpeed(semitones, 100); speedSlider.focus(); });
speedSlider.addEventListener('input', () => setKeySpeed(semitones, Number(speedSlider.value)));

// --- TRYING IT: the library's own AudioWorklet node, live ---
let preview = null, playing = false, position = 0, startingPlay = 0;

// The song's channels at the context's rate (when the browser couldn't open
// a context at the song's own rate).
async function channelsAt(rate) {
  if (rate === song.sampleRate) return song.channels.map((c) => c.slice());
  const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const length = Math.ceil(song.seconds * rate);
  const off = new Ctx(song.channels.length, length, rate);
  const buf = off.createBuffer(song.channels.length, song.channels[0].length, song.sampleRate);
  song.channels.forEach((c, i) => buf.copyToChannel(c, i));
  const src = off.createBufferSource(); src.buffer = buf; src.connect(off.destination); src.start();
  const out = await off.startRendering();
  return Array.from({ length: out.numberOfChannels }, (_, i) => new Float32Array(out.getChannelData(i)));
}

function liveParams() {
  return { rate: speed / 100, semitones, tonalityHz: 0, formantCompensation: false, formantSemitones: 0 };
}
function sendLive() { if (preview && preview.node) preview.node.schedule(liveParams()); }

async function play() {
  if (!song || making) return;
  const my = ++startingPlay;
  playing = true;
  showPlaying();
  // The context is made and resumed in the tap itself (iPhones need it).
  if (!preview) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    let ctx;
    try { ctx = new Ctx({ sampleRate: song.sampleRate, latencyHint: 'playback' }); } catch { ctx = new Ctx(); }
    keepContext(ctx);
    preview = { ctx, node: null, ready: null, forSong: song };
  }
  const p = preview;
  p.ctx.resume();
  try {
    if (!p.ready) {
      p.ready = (async () => {
        // One input, left unconnected: with none, the library's worklet fails while paused.
        const node = await SignalsmithStretch(p.ctx, { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
        const chans = await channelsAt(p.ctx.sampleRate);
        await node.addBuffers(chans, chans.map((c) => c.buffer));
        node.setUpdateInterval(0.05, (time) => { if (preview === p && playing) onTime(time); });
        // The same limiter as the file's, so loud songs don't crackle.
        let end = p.ctx.destination;
        try {
          await p.ctx.audioWorklet.addModule(new URL('./limiter-worklet.js', import.meta.url));
          end = new AudioWorkletNode(p.ctx, 'ksc-limiter', { outputChannelCount: [2] });
          end.connect(p.ctx.destination);
        } catch (e) { console.error(e); end = p.ctx.destination; }
        node.connect(end);
        p.node = node;
      })();
    }
    await p.ready;
  } catch (e) {
    console.error(e);
    if (my === startingPlay) { playing = false; showPlaying(); }
    return;
  }
  if (my !== startingPlay || !playing || preview !== p) return;
  if (position >= song.seconds - 0.05) position = 0;
  p.node.schedule({ active: true, input: position, output: p.ctx.currentTime, ...liveParams() });
  keepScreenAwake(true);
}

function onTime(time) {
  position = Math.max(0, Math.min(song.seconds, time));
  if (time >= song.seconds) { position = song.seconds; stopPlaying(); }
  updatePosition();
}

function stopPlaying() {
  startingPlay++;
  if (preview && preview.node && playing) {
    position = Math.max(0, Math.min(song ? song.seconds : 0, preview.node.inputTime || position));
    preview.node.schedule({ active: false });
  }
  playing = false;
  showPlaying();
  keepScreenAwake(making);
}
const toggle = () => (playing ? stopPlaying() : play());
playBtn.addEventListener('click', toggle);

function showPlaying() {
  playBtn.classList.toggle('playing', playing);
  playBtn.setAttribute('aria-pressed', String(playing));
  playLabel.textContent = t(playing ? 'pause' : 'tryIt');
  playLabel.dataset.other = t(playing ? 'tryIt' : 'pause');
  playBtn.disabled = making;
  posSlider.disabled = making;
  $('player').hidden = making;  // the animation takes its place
}

// Times are the changed song's: a 3:00 song at 80 % lasts 3:45.
function updatePosition() {
  if (!song) return;
  const at = posHeld() ? Number(posSlider.value) : position;   // a held handle shows its own place
  const total = outputSeconds(song.seconds, speed), now = outputSeconds(at, speed);
  if (!posHeld()) {
    posSlider.max = song.seconds.toFixed(2);
    posSlider.value = position.toFixed(2);
  }
  posSlider.style.setProperty('--fill', `calc(12px + (100% - 24px) * ${song.seconds ? at / song.seconds : 0})`);
  timesEl.textContent = `${formatTime(now)} / ${formatTime(total)}`;
  posSlider.setAttribute('aria-valuetext', timesEl.textContent);
}
const posHeld = songSlider(posSlider, { playing: () => playing, show: updatePosition, jump: (seconds) => {
  if (!song) return;
  position = seconds;
  if (playing && preview && preview.node) preview.node.schedule({ input: position });
  updatePosition();
} });

// Keep the phone screen on while playing or making the file (where allowed).
let wakeLock = null, wakeWanted = false;
async function keepScreenAwake(on) {
  wakeWanted = on;
  try {
    if (on && !wakeLock && 'wakeLock' in navigator) {
      const lock = await navigator.wakeLock.request('screen');
      if (!wakeWanted) { lock.release(); return; }
      wakeLock = lock;
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } else if (!on && wakeLock) { const lock = wakeLock; wakeLock = null; await lock.release(); }
  } catch { wakeLock = null; }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && (playing || making)) keepScreenAwake(true);
});

// --- MAKING THE FILE ---
let worker = null, making = false, made = null, progress = 0;

async function makeIt() {
  if (!song || making || (semitones === 0 && speed === 100)) return;
  stopPlaying();
  making = true;
  showMade();
  progress = 0;
  $('make-error').hidden = true;
  $('change-hint').hidden = true;
  cancelBtn.hidden = false;
  showControls(); showPlaying();
  lockControls(true);
  cancelBtn.focus({ preventScroll: true });
  startStage();
  waitTitle('0%', t('title'));
  keepScreenAwake(true);
  const job = { semitones, speed, song };
  worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  const w = worker;
  const channels = song.channels.map((c) => c.slice());
  w.onmessage = ({ data }) => {
    if (w !== worker) return;
    if (data.progress !== undefined) { progress = data.progress; waitTitle(`${Math.floor(progress * 100)}%`, t('title')); return; }
    w.terminate(); worker = null;
    if (data.error || !data.blob) { console.error(data.error); finishMaking(null); return; }
    finishMaking({ ...job, blob: data.blob });
  };
  w.onerror = (e) => { if (w !== worker) return; console.error(e.message || e); w.terminate(); worker = null; finishMaking(null); };
  w.postMessage({
    channels, sampleRate: song.sampleRate, semitones, rate: speed / 100,
    kind: song.kind, bits: song.bits, bitrate: song.bitrate,
  }, channels.map((c) => c.buffer));
}
changeBtn.addEventListener('click', makeIt);

function finishMaking(result) {
  making = false;
  cancelBtn.hidden = true;
  lockControls(false);
  keepScreenAwake(false);
  if (!result || result.song !== song) {
    waitTitle(null);
    showMade();
    if (!result) { $('make-error').textContent = t('makeFailed'); $('make-error').hidden = false; }
    showControls(); showPlaying();
    return;
  }
  progress = 1;
  dropMade();
  made = { taken: false, blob: result.blob, url: '', name: outputName(song.name, result.semitones, result.speed), semitones: result.semitones, speed: result.speed };
  // A long song name is shortened in the middle, so what changed and the kind of file still show.
  const base = song.name.replace(/\.[^.]*$/, '');
  const short = base.length > 18 ? base.slice(0, 14).trimEnd() + '…' + made.name.slice(base.length) : made.name;
  for (const [link, label] of [[downloadBtn, $('download-name')], [againLink, $('download-again-name')]]) {
    link.download = link.title = made.name;
    label.textContent = short;
  }
  freshUrl();
  showMade(true);
  waitTitle.done(t);
  stageText.textContent = t('ready');
  settleStage();
  showControls(); showPlaying();
  if (!modals.current()) downloadBtn.focus({ preventScroll: true });
  downloadBtn.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' });
}

function cancelMaking() {
  if (!making) return;
  if (worker) { worker.terminate(); worker = null; }
  making = false;
  waitTitle(null);
  cancelBtn.hidden = true;
  lockControls(false);
  showMade();
  keepScreenAwake(false);
  showControls(); showPlaying();
}
cancelBtn.addEventListener('click', () => { cancelMaking(); changeBtn.focus(); });

// The file made stays, to download as often as wanted, until a new one is
// made or another song is opened. With its own key and speed on screen it is
// the big Download button; with others, a link under Make the new version.
function showMade(justMade = false) {
  const same = !!made && made.semitones === semitones && made.speed === speed;
  downloadBtn.hidden = making || !same;
  againLink.hidden = making || !made || same;
  changeBtn.hidden = making || same;
  $('change-row').hidden = making || same;
  $('make-error').hidden = true;
  downloadNote(false);
  if (!making && !justMade) stopStage();
}
// Each download gets its own address: some browsers ignore a second click on
// the same one. The old address lives a minute more, for a download under way.
function freshUrl() {
  const old = made.url;
  made.url = URL.createObjectURL(made.blob);
  downloadBtn.href = againLink.href = made.url;
  if (old) setTimeout(() => URL.revokeObjectURL(old), 60000);
}
for (const link of [downloadBtn, againLink]) link.addEventListener('click', () => { if (made) { made.taken = true; freshUrl(); downloadNote(true); } });
// What to do if the file didn't arrive (phones). On an iPhone or iPad nobody sees where it goes.
const applePhone = () => (/iPhone|iPad/.test(navigator.platform + navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) && !window.matchMedia('(min-width: 1000px)').matches;
function downloadNote(on) {
  const el = $('dl-note');
  el.hidden = !on;
  if (!on) { el.textContent = ''; return; }
  const words = tf('made', { name: made.name }) + (applePhone() ? ' ' + t('inFiles') : '');
  // A moment after it shows, so that it is read out.
  setTimeout(() => { if (!el.hidden && el.textContent !== words) el.textContent = words; }, 50);
}
// Closing the page would lose a file not downloaded yet.
window.addEventListener('beforeunload', (e) => { if (!going && (making || unsaved())) { e.preventDefault(); e.returnValue = ''; } });
function dropMade() {
  if (made) { const old = made.url; setTimeout(() => URL.revokeObjectURL(old), 60000); made = null; }
  for (const link of [downloadBtn, againLink]) { link.hidden = true; link.removeAttribute('href'); }
}

function lockControls(on) {
  for (const id of ['key-down', 'key-up', 'key-reset', 'speed-down', 'speed-up', 'speed-reset']) $(id).disabled = on;
  speedSlider.disabled = on;
  if (!on) showControls();
}

// --- THE LOADING ANIMATION: the song's wave stretching to the new speed and
// rising or falling with the key, coloured in as it is made ---
const canvas = $('wave'), g = canvas.getContext('2d');
let anim = 0, stageStart = 0, settled = 0, stageJob = null;
const reduced = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// What is being done, and how far: said once, the number moves on.
function showMaking(p) {
  const doing = t(p >= 0.995 ? 'finishing' : 'changing'), n = `${Math.floor(p * 100)}`;
  if (stageText.textContent !== doing) stageText.textContent = doing;
  if ($('stage-num').firstChild?.data !== n) $('stage-num').innerHTML = `${n}<small>%</small>`;
}
function startStage() {
  stage.hidden = false;
  stage.classList.remove('done');
  stageJob = { semitones, rate: speed / 100 };
  stageStart = performance.now(); settled = 0;
  showMaking(0);
  cancelAnimationFrame(anim);
  anim = requestAnimationFrame(drawStage);
}
function settleStage() { stage.classList.add('done'); settled = performance.now(); cancelAnimationFrame(anim); anim = requestAnimationFrame(drawStage); }
function stopStage() { cancelAnimationFrame(anim); anim = 0; stage.hidden = true; stageJob = null; }

const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 3));

function drawStage(now) {
  if (!song || !stageJob || stage.hidden) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = canvas.clientWidth, H = canvas.clientHeight;
  if (!W || !H) { anim = requestAnimationFrame(drawStage); return; }
  if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  const css = getComputedStyle(document.body);
  const cLeft = css.getPropertyValue('--color-left').trim() || '#7aa2ff';
  const cRight = css.getPropertyValue('--color-right').trim() || '#ff7ad9';
  const [cDim, faint] = themeRest(stage);
  const still = reduced();
  const t0 = (now - stageStart) / 1000;
  const p = making ? progress : 1;
  if (making) showMaking(p);

  // Bars in the theme's shape, from the song's wave.
  const theme = document.body.dataset.theme, { n, w: wide } = themeBars(theme, W);
  const { rate, semitones: k } = stageJob;
  const grow = 1 / rate, fit = Math.max(1, grow);
  const morph = still ? 1 : ease(t0 / 1.2);
  const span = W * (1 / fit + (grow / fit - 1 / fit) * morph);   // the wave's width, original -> new
  const x0 = (W - span) / 2, step = span / n, barW = Math.max(1.5, wide * step * n / W);
  // up for a higher key, down for a lower one: visible from one semitone
  const lift = k === 0 ? 0 : -Math.sign(k) * H * (0.05 + 0.13 * Math.abs(k) / 12) * (still ? 1 : ease(t0 / 0.9));
  const mid = H / 2;
  const front = p * n;
  const settle = settled ? Math.min(1, (now - settled) / 900) : 0;
  // The theme's two colours across the part already made, so both always show.
  const grad = g.createLinearGradient(x0, 0, Math.max(x0 + 24, x0 + Math.min(n, front) * step), 0);
  grad.addColorStop(0, cLeft); grad.addColorStop(1, cRight);
  for (let i = 0; i < n; i++) {
    const a = song.wave[Math.floor(i / n * song.wave.length)] || 0;
    const done = i < front;
    let h = Math.max(3, a * H * 0.62);
    let y = mid;
    if (done) {
      y += lift;
      if (!still) {
        // a ripple that rolls along behind the front, calming as it goes
        const behind = front - i;
        const wob = Math.exp(-behind / 18) * (1 - settle);
        h *= 1 + 0.22 * wob * Math.sin(t0 * 7 - i * 0.55);
        y += 4 * wob * Math.sin(t0 * 5 - i * 0.4);
        if (settled && settle < 1) h *= 1 + 0.12 * Math.sin(Math.PI * Math.max(0, Math.min(1, settle * 1.6 - i / n)));
      }
    }
    const x = x0 + (i + 0.5) * step - barW / 2;
    g.globalAlpha = done ? 1 : faint;
    g.fillStyle = done ? grad : cDim;
    themeBar(g, theme, x, y - h / 2, barW, h);
  }
  g.globalAlpha = 1;
  themeBlocks(g, theme, W, H);
  // The bright line where it's working
  if (making && p < 1) {
    const x = x0 + front * step;
    g.save();
    g.shadowColor = cRight; g.shadowBlur = still ? 0 : 14;
    g.fillStyle = cRight;
    g.fillRect(x - 1.5, H * 0.08, 3, H * 0.84);
    g.restore();
  }
  if (making || (settled && now - settled < 1500) || (!still && t0 < 1.3)) anim = requestAnimationFrame(drawStage);
  else anim = 0;
}
window.addEventListener('resize', () => { if (!stage.hidden && !anim) anim = requestAnimationFrame(drawStage); });

// --- ADDING A SONG: drop it or Upload ---
const fileInput = $('file-input');
$('upload-btn').addEventListener('click', () => { hideProblem($('start-error')); fileInput.click(); });
fileInput.addEventListener('change', () => { const f = fileInput.files && fileInput.files[0]; fileInput.value = ''; openFile(f); });
$('again-btn').addEventListener('click', (e) => leaving(() => {
  opening++;
  showOpening(false);
  forgetSong();
  hideProblem($('start-error'));
  show('start');
  $('upload-btn').focus();
}, e.currentTarget));
// Drop a file anywhere on the page (on the song screen too: it replaces the song).
songDrop({ zone: $('drop-zone'), onStart: () => !views.start.hidden, can: () => !making && !modals.current(), take: openFile });

// --- SETTINGS, ABOUT AND PATREON WINDOWS ---
const modals = createModalManager({
  modals: [settingsModal, aboutModal, supportModal, leaveModal],
  escapeAction: (m) => (m === supportModal && support.locked() ? 'ignore' : 'hide'),
});
closeOnBackdrop(modals);
document.querySelectorAll('.modal-header .close-btn').forEach((b) => b.addEventListener('click', () => modals.hideAll()));
// Playing or making the file counts as use, so the Patreon window never interrupts it.
const support = createSupportPrompt({ dialog: supportModal, modals, t, isBusy: () => playing, isWorking: () => making });
$('settings-btn').addEventListener('click', (e) => modals.open(settingsModal, e.currentTarget));
aboutAndHelp(modals);

themeSelect.innerHTML = THEMES.map(([value, key]) => `<option value="${value}" data-i18n="${key}"></option>`).join('');
langSelect.innerHTML = LANGUAGES.map((l) => `<option value="${l}">${LANGUAGE_NAMES[l]}</option>`).join('');
themeSelect.addEventListener('change', () => { settings.theme = themeSelect.value; applyTheme(settings.theme); save(); saveLook({ theme: settings.theme }); redrawStage(); });
langSelect.addEventListener('change', () => { settings.lang = langSelect.value; applyLanguage(); save(); saveLook({ lang: settings.lang }); });
watchLook((look) => {
  if (look.theme !== settings.theme) { settings.theme = themeSelect.value = look.theme; applyTheme(look.theme); setupCustomSelects(); redrawStage(); }
  if (look.lang !== settings.lang) { settings.lang = langSelect.value = look.lang; applyLanguage(); }
});
// The theme's colours change over about half a second: draw again after.
function redrawStage() { setTimeout(() => { if (!stage.hidden && !anim) anim = requestAnimationFrame(drawStage); }, 600); }

function applyLanguage() {
  retellProblem($('start-error'));
  retellProblem($('song-error'));
  i18n.apply();
  showPlaying();
  if (song) showControls();
  if ($('opening').textContent) showOpening(true);
  if (made) stageText.textContent = t('ready');
  if (!$('dl-note').hidden) downloadNote(true);
  setupCustomSelects();
}

// --- KEYBOARD: Space play/pause, O open, arrows key (up/down) and speed (left/right) ---
let spaceHandled = false;
document.addEventListener('keydown', (e) => {
  if (modals.current() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  const el = document.activeElement;
  const inSelect = !!(el && el.closest && el.closest('.custom-select'));
  if (inSelect || (el && el.tagName === 'INPUT' && el.type !== 'range')) return;
  const onSong = !views.song.hidden;
  if (e.key === ' ' && onSong) {
    if (spaceIsFor(playBtn)) return;
    e.preventDefault(); spaceHandled = true;
    if (!e.repeat) toggle();
    return;
  }
  if ((e.key === 'o' || e.key === 'O') && !e.repeat && !making) { fileInput.click(); return; }
  if (!onSong || (el && el.type === 'range')) return;
  const moves = { ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowRight: [0, SPEED_STEP], ArrowLeft: [0, -SPEED_STEP] };
  if (moves[e.key]) { e.preventDefault(); setKeySpeed(semitones + moves[e.key][0], speed + moves[e.key][1]); }
});
document.addEventListener('keyup', (e) => { if (e.key === ' ' && spaceHandled) { e.preventDefault(); spaceHandled = false; } });

// --- START ---
applyTheme(settings.theme);
themeSelect.value = settings.theme;
langSelect.value = settings.lang;
startGlass();
applyLanguage();
show('start');
registerHubWorker('../');
