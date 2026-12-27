/* vocal-splitter/vocal-splitter.js: the Vocal Splitter (spec:
 * specs/vocal-splitter.md). Open a song on the device, split it into its voice
 * and its instrumental, hear them with their own volumes, download them.
 *   - Splitting: shared/stems.js, started as soon as the song is open. What it
 *     needs is fetched on the same screen, the first time.
 *   - Listening: chord-finder/player.js. With both volumes full it plays the
 *     song itself.
 *   - Files: ./files.js (and ./worker.js), from the rules in ./rules.js.
 *   - Best or Quick: two models. Best is offered where the graphics chip can do it,
 *     and chosen at first on computers; on phones Quick is.
 * The song and its parts are never stored: only MP3 or WAV, and Best or Quick, are
 * remembered.
 */
import { formatTime } from '../shared/analysis-rules.js';
import { canSplit, canSplitBest, splitSong } from '../shared/stems.js';
import { createSongPlayer } from '../chord-finder/player.js';
import { fileKind, readWavInfo, readMp3Info, MAX_SECONDS } from '../key-speed-changer/rules.js';
import { LANGUAGES, mergeStrings, createI18n } from '../shared/ui/i18n.js';
import { HUB_STRINGS } from '../shared/ui/strings.js';
import { setupCustomSelects } from '../shared/ui/select.js';
import { createModalManager } from '../shared/ui/modal.js';
import { THEMES, LANGUAGE_NAMES, PATREON_URL, DESIGNER_URL, REPO_URL, loadSettings, saveSettings, applyTheme, aboutAndHelp, closeOnBackdrop, createSupportPrompt, loadLook, saveLook, watchLook, songSlider, songDrop, showProblem, passingProblem, hideProblem, retellProblem, spaceIsFor, waitTitle, goHome } from '../shared/ui/page.js';
import { registerHubWorker } from '../shared/offline.js';
import { themeBars, themeBar, themeRest, themeBlocks } from '../shared/ui/song-wait.js';
import { startGlass } from '../shared/ui/glass.js';
import { pageSound } from '../shared/audio-session.js';
import { openRate, partName, gainOf, loudest, scaleFor, shape } from './rules.js';
import { makeFile } from './files.js';
import { SPLITTER_STRINGS } from './strings.js';

const $ = (id) => document.getElementById(id);
const SETTINGS_KEY = 'vocal-splitter.settings.v1';
const PARTS = ['voice', 'music'];

pageSound({ isPlaying: () => playing, stop: () => stopPlaying() });

// --- SETTINGS (never the song, its parts or the volumes) ---
const settings = {
  kind: loadSettings(SETTINGS_KEY).kind === 'wav' ? 'wav' : 'mp3',
  quality: ['best', 'quick'].includes(loadSettings(SETTINGS_KEY).quality) ? loadSettings(SETTINGS_KEY).quality : null, // null: not chosen yet
};
Object.assign(settings, loadLook(loadSettings(SETTINGS_KEY)));
const save = () => saveSettings(SETTINGS_KEY, settings);

const i18n = createI18n({
  strings: mergeStrings(HUB_STRINGS, SPLITTER_STRINGS),
  getLang: () => settings.lang,
  vars: { patreon: PATREON_URL, instagram: DESIGNER_URL, repo: REPO_URL },
});
const { t, tf } = i18n;

const views = { start: $('start-view'), split: $('split-view'), song: $('song-view') };
const playBtn = $('play-btn'), posSlider = $('pos-slider'), timesEl = $('times');
const themeSelect = $('theme-select'), langSelect = $('lang-select');
const settingsModal = $('settings-modal'), aboutModal = $('about-modal'), supportModal = $('support-modal'), leaveModal = $('leave-modal');

let view = 'start';
function show(name) { view = name; for (const [key, el] of Object.entries(views)) el.hidden = key !== name; }
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// --- BEST OR QUICK ---
let canBest = false;
const bestReady = canSplitBest().then((can) => { canBest = can; $('quality').hidden = !can; showQuality(); });
const quality = () => (!canBest ? 'quick' : settings.quality || (window.matchMedia('(pointer: coarse)').matches ? 'quick' : 'best'));
function showQuality() {
  const now = quality();
  for (const b of $('quality-seg').children) b.setAttribute('aria-pressed', String(b.dataset.quality === now));
  $('quality-hint').textContent = t(now === 'best' ? 'bestHint' : 'quickHint');
}
for (const b of $('quality-seg').children) b.addEventListener('click', () => { settings.quality = b.dataset.quality; save(); showQuality(); });

// --- OPENING A SONG ---
// song: { name, buffer, wave, voice, music (AudioBuffers, once split), waves, scale }
let song = null, opening = 0;

function startError(key, vars = {}) {
  showOpening(false);
  if (key && view === 'song') { passingProblem($('song-error'), () => tf(key, vars)); return; }   // the song before stays as it was
  if (key) showProblem($('start-error'), () => tf(key, vars)); else hideProblem($('start-error'));
}

async function decodeAt(bytes, sampleRate) {
  const ctx = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(2, 1, sampleRate);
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
  if (song && view === 'song') $('file-name').textContent = on ? t('opening') : song.name;
}
const channelsOf = (buffer) => [0, Math.min(1, buffer.numberOfChannels - 1)].map((c) => buffer.getChannelData(c));

async function openFile(file) {
  if (!file || splitting || making) return;
  const my = ++opening;
  startError(null);
  if (view === 'song') stopPlaying(); else { forgetSong(); show('start'); }
  if (!canSplit()) { startError('tooOld'); return; }
  showOpening(true);
  let buffer = null;
  try {
    const bytes = await file.arrayBuffer(), head = new Uint8Array(bytes, 0, Math.min(65536, bytes.byteLength));
    const kind = fileKind(head, file.name);
    // Read before decoding, which empties `bytes`.
    const rate = openRate(kind === 'wav' ? readWavInfo(head) : kind === 'mp3' ? readMp3Info(head) : null);
    buffer = await decodeAt(bytes, rate);
  } catch { /* not a song: said below */ }
  if (my !== opening) return;
  if (!buffer || !buffer.length) { startError('badFile'); return; }
  if (buffer.duration > MAX_SECONDS + 0.5) { startError('tooLong', { max: MAX_SECONDS / 60 }); return; }
  showOpening(false);
  // Only now, so a file that can't be opened never asks.
  leaving(() => {
    forgetSong();
    song = { name: file.name, buffer, wave: shape(channelsOf(buffer), 400), taken: false };
    for (const id of ['file-name', 'split-name']) { $(id).textContent = file.name; $(id).title = file.name; }
    splitIt();
  });
}
// A split takes minutes: under way, or with nothing downloaded from it, ask before it is let go.
const unsaved = () => !!song && !!song.voice && !song.taken;
let leaveFor = null, going = false; // going: Leave was pressed, so the browser doesn't ask again
function leaving(go, opener) {
  if (!splitting && !unsaved()) { go(); return; }
  stopPlaying();
  leaveFor = go;
  leaveWords();
  modals.open(leaveModal, opener);
}
// The splitting goes on behind the window, so its words follow.
function leaveWords() {
  for (const [id, key] of [['leave-body', splitting ? 'leaveSplitting' : 'leaveBody'], ['leave-now', splitting ? 'leaveAnyway' : 'leaveNow']]) {
    $(id).dataset.i18n = key;
    $(id).textContent = t(key);
  }
}
document.querySelector('.home-btn').addEventListener('click', (e) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !(splitting || unsaved())) return;
  const link = e.currentTarget;
  e.preventDefault();
  leaving(() => { going = true; goHome(link); }, link);
});
window.addEventListener('pageshow', () => { going = false; });
$('leave-stay').addEventListener('click', () => modals.hideAll());
$('leave-now').addEventListener('click', () => { modals.hideAll(false); leaveFor(); });
window.addEventListener('beforeunload', (e) => { if (!going && (splitting || unsaved())) { e.preventDefault(); e.returnValue = ''; } });

function forgetSong() {
  stopPlaying();
  if (making) making.abort();
  making = null;
  forgetFile();
  player.clear();
  song = null; position = 0;
}
function startAgain() {
  opening++;
  forgetSong();
  startError(null);
  show('start');
  $('upload-btn').focus();
}

// --- SPLITTING ---
// splitting: { stop, p, loading (fetching what it needs), begun (the first piece is being split), slow }
let splitting = null, splitProblem = null;

function showSplitting() {
  if (!splitting) return;
  const { p, loading, begun, slow } = splitting, n = Math.floor(p * 100);
  const doing = t(loading ? 'loadingTools' : begun || p ? 'splitting' : 'starting');
  if ($('split-text').textContent !== doing) $('split-text').textContent = doing;
  $('split-num').innerHTML = loading || p ? `${n}<small>%</small>` : '';
  const why = t(loading ? 'loadingWhy' : slow ? 'splitSlow' : 'splitWhy');
  if ($('split-why').textContent !== why) $('split-why').textContent = why;
  $('split-track').setAttribute('aria-valuenow', n);
  waitTitle(loading || p ? `${n}%` : '', t('title'));
}

async function splitIt() {
  const mine = song, job = splitting = { stop: new AbortController(), p: 0, loading: false, begun: false, slow: false };
  const asked = performance.now();
  let began = asked; // when the splitting itself started
  splitProblem = null;
  $('split-work').hidden = $('cancel-btn').hidden = false; $('split-failed').hidden = true;
  show('split');
  showSplitting();
  startStage();
  keepAwake();
  $('cancel-btn').focus({ preventScroll: true });
  // The MP3 maker too, so that nothing is downloaded after this screen.
  const mp3 = import('../shared/vendor/lamejs/lamejs.js').catch(() => {});
  let out = null, asBest = false;
  try {
    await bestReady;
    asBest = quality() === 'best';
    out = await splitSong(mine.buffer, {
      quality: quality(),
      signal: job.stop.signal,
      onDownload(p) {
        // Already here: it says 1 at once, and there is nothing to show.
        job.loading = p < 1 && performance.now() - asked > 300;
        job.p = job.loading ? p : 0;
        if (p >= 1) began = performance.now();
        showSplitting();
      },
      onStart() { job.loading = false; job.begun = true; showSplitting(); },
      onProgress(p) {
        job.loading = false;
        job.p = p;
        const took = (performance.now() - began) / 1000;
        job.slow = took > 15 && took > p * mine.buffer.duration;
        showSplitting();
      },
    });
    await mp3;
  } catch (e) {
    if (e.message !== 'cancelled') { console.error(e); splitProblem = e.message === 'download' ? 'splitOffline' : 'splitFailed'; }
  }
  if (splitting !== job) return;
  splitting = null;
  waitTitle(null);
  stopStage();
  keepAwake();
  if (!out) {
    if (!splitProblem) { startAgain(); return; }
    if (modals.current() === leaveModal) modals.hideAll(false);   // nothing left to lose
    $('split-error').textContent = t(splitProblem);
    $('split-work').hidden = $('cancel-btn').hidden = true; $('split-failed').hidden = false;
    $('retry-btn').focus();
    return;
  }
  // Best didn't work on this device: not tried again by itself.
  mine.fellBack = asBest && out.quality !== 'best';
  if (mine.fellBack) { settings.quality = 'quick'; save(); showQuality(); }
  ready(out.vocals, out.instrumental);
}
$('cancel-btn').addEventListener('click', () => { if (splitting) splitting.stop.abort(); });
$('retry-btn').addEventListener('click', () => { if (song) splitIt(); });
$('back-btn').addEventListener('click', startAgain);

function ready(voice, music) {
  song.voice = voice; song.music = music;
  song.waves = { voice: shape(channelsOf(voice), 400), music: shape(channelsOf(music), 400) };
  song.scale = scaleFor(Math.max(...PARTS.map((id) => loudest([{ channels: channelsOf(song[id]), gain: 1 }]))));
  for (const id of PARTS) { volume[id] = 100; muted[id] = false; }
  player.setParts([{ id: 'song', buffer: song.buffer, whole: true }, { id: 'music', buffer: music }, { id: 'voice', buffer: voice, voice: true }]);
  position = 0;
  show('song');
  showVolumes();
  showSaving();
  if (song.fellBack) saveNote(() => t('fellBack'));
  updatePosition();
  $('said').textContent = '';
  setTimeout(() => { $('said').textContent = t('ready'); }, 100);
  if (modals.current() === leaveModal) leaveWords();
  if (!modals.current()) playBtn.focus({ preventScroll: true });
  waitTitle.done(t);
}

// --- THE WAVE THAT SPLITS IN TWO, while it works ---
const stage = $('stage');
let stageTimer = 0, stageAt = 0, front = 0;

// A canvas the size it is shown at, cleared.
function paper(canvas) {
  const dpr = Math.min(2, window.devicePixelRatio || 1), W = canvas.clientWidth, H = canvas.clientHeight;
  if (!W || !H) return null;
  const w = Math.round(W * dpr), h = Math.round(H * dpr);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  return { g, W, H };
}
const color = (name) => getComputedStyle(document.body).getPropertyValue(name).trim();
const theme = () => document.body.dataset.theme;
const bar = (g, x, y, w, h) => themeBar(g, theme(), x, y, w, h);

function startStage() { front = 0; stageAt = performance.now(); cancelAnimationFrame(stageTimer); stageTimer = requestAnimationFrame(drawStage); }
function stopStage() { cancelAnimationFrame(stageTimer); stageTimer = 0; }
function drawStage(now) {
  if (!splitting || !song) return;
  stageTimer = requestAnimationFrame(drawStage);
  const page = paper(stage);
  if (!page) return;
  const { g, W, H } = page, still = reduced(), s = (now - stageAt) / 1000;
  const goal = splitting.loading ? 0 : splitting.p;
  front += (goal - front) * (still ? 1 : 0.06); // glides, as the song is split 8 seconds at a time
  const { n, step, w } = themeBars(theme(), W);
  const voice = color('--color-left'), music = color('--color-right'), [dim, faint] = themeRest(stage);
  for (let i = 0; i < n; i++) {
    const a = song.wave[Math.floor(i / n * song.wave.length)] || 0, x = i * step + (step - w) / 2;
    const behind = front * n - i, apart = Math.max(0, Math.min(1, behind / 10)), open = apart * apart * (3 - 2 * apart);
    const sway = still ? 0 : Math.sin(s * 2.4 - i * 0.28);
    if (behind <= 0) {
      g.globalAlpha = faint; g.fillStyle = dim;
      const h = Math.max(3, a * H * 0.5 * (goal === 0 ? 0.8 + 0.2 * sway : 1));
      bar(g, x, H / 2 - h / 2, w, h);
      continue;
    }
    g.globalAlpha = 1;
    const h = Math.max(3, a * H * (0.5 - 0.1 * open)), lift = open * (H * 0.25 + 3 * sway);
    g.fillStyle = voice; bar(g, x, H / 2 - lift - h / 2, w, h);
    if (open > 0.02) { g.fillStyle = music; bar(g, x, H / 2 + lift - h / 2, w, h); }
  }
  g.globalAlpha = 1;
  themeBlocks(g, theme(), W, H);
}

// --- LISTENING ---
const player = createSongPlayer();
const volume = { voice: 100, music: 100 }, muted = { voice: false, music: false };
const heard = (id) => (muted[id] ? 0 : volume[id]);
let playing = false, position = 0, ticking = 0;

function showVolumes() {
  for (const id of PARTS) {
    const slider = $(`${id}-volume`), n = volume[id];
    slider.value = n;
    slider.style.setProperty('--fill', `calc(12px + (100% - 24px) * ${n / 100})`);
    $(`${id}-now`).textContent = `${heard(id)}%`;
    slider.setAttribute('aria-valuetext', `${heard(id)}%`);
    $(`${id}-mute`).setAttribute('aria-pressed', String(muted[id]));
    slider.closest('.part').classList.toggle('silent', heard(id) === 0);
    player.setLevel(id, heard(id) / 100);
  }
  showMix();
}
for (const id of PARTS) {
  $(`${id}-volume`).addEventListener('input', (e) => { volume[id] = Number(e.target.value); muted[id] = false; showVolumes(); });
  // A finger that turns out to scroll the page (page.js puts the volume back) doesn't bring a muted part back.
  let wasMuted = false;
  $(`${id}-volume`).addEventListener('pointerdown', () => { wasMuted = muted[id]; });
  $(`${id}-volume`).addEventListener('pointercancel', () => { if (muted[id] !== wasMuted) { muted[id] = wasMuted; showVolumes(); } });
  $(`${id}-mute`).addEventListener('click', () => {
    // A part slid down to nothing comes back full.
    if (!muted[id] && volume[id] === 0) volume[id] = 100; else muted[id] = !muted[id];
    showVolumes();
  });
  $(`${id}-wave`).addEventListener('click', (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    goTo((e.clientX - box.left) / box.width * song.buffer.duration);
  });
}

async function play() {
  if (!song || !song.voice) return;
  if (position >= song.buffer.duration - 0.05) position = 0;
  playing = true;
  showPlaying();
  keepAwake();
  clearInterval(ticking);
  ticking = setInterval(tick, 50);
  try { await player.play(position); } catch (e) { console.error(e); stopPlaying(); }
}
function tick() {
  position = Math.min(song.buffer.duration, player.time());
  if (position >= song.buffer.duration) stopPlaying(); else updatePosition();
}
function stopPlaying() {
  if (!playing) return;
  position = Math.min(song.buffer.duration, player.time());
  player.stop();
  clearInterval(ticking);
  playing = false;
  showPlaying();
  updatePosition();
  keepAwake();
}
const toggle = () => (playing ? stopPlaying() : play());
playBtn.addEventListener('click', toggle);
function goTo(seconds) {
  position = Math.max(0, Math.min(song.buffer.duration, seconds));
  if (playing) play();
  updatePosition();
}
const posHeld = songSlider(posSlider, { playing: () => playing, show: updatePosition, jump: (seconds) => { if (song) goTo(seconds); } });

function showPlaying() {
  playBtn.classList.toggle('playing', playing);
  playBtn.setAttribute('aria-pressed', String(playing));
  $('play-label').textContent = t(playing ? 'pause' : 'play');
  $('play-label').dataset.other = t(playing ? 'play' : 'pause');
}
function updatePosition() {
  if (!song || !song.waves) return;
  const total = song.buffer.duration, at = posHeld() ? Number(posSlider.value) : position;   // a held handle shows its own place
  if (!posHeld()) {
    posSlider.max = total.toFixed(2);
    posSlider.value = position.toFixed(2);
  }
  posSlider.style.setProperty('--fill', `calc(12px + (100% - 24px) * ${at / total})`);
  timesEl.textContent = `${formatTime(at)} / ${formatTime(total)}`;
  posSlider.setAttribute('aria-valuetext', timesEl.textContent);
  drawParts();
}
function drawParts() {
  if (view !== 'song') return;
  for (const id of PARTS) {
    const page = paper($(`${id}-wave`));
    if (!page) continue;
    const { g, W, H } = page, wave = song.waves[id];
    const n = Math.max(40, Math.min(160, Math.floor(W / 4))), step = W / n, w = Math.max(1.5, step * 0.62), now = position / song.buffer.duration * n;
    g.fillStyle = color(id === 'voice' ? '--color-left' : '--color-right');
    for (let i = 0; i < n; i++) {
      let a = 0;
      for (let k = Math.floor(i / n * wave.length); k < Math.max(Math.floor(i / n * wave.length) + 1, (i + 1) / n * wave.length); k++) a = Math.max(a, wave[k] || 0);
      g.globalAlpha = i < now ? 1 : 0.42;
      const h = Math.max(2, a * H * 0.94);
      bar(g, i * step + (step - w) / 2, (H - h) / 2, w, h);
    }
    g.globalAlpha = 1;
    g.fillStyle = color('--color-text');
    g.fillRect(Math.min(W - 2, position / song.buffer.duration * W), 0, 2, H);
  }
}
window.addEventListener('resize', drawParts);

// Keep the phone's screen on while it splits or plays (where allowed).
let wakeLock = null;
async function keepAwake() {
  const want = () => !!splitting || playing;
  try {
    if (want() && !wakeLock && 'wakeLock' in navigator) {
      const lock = await navigator.wakeLock.request('screen');
      if (!want()) { lock.release(); return; }
      wakeLock = lock;
      lock.addEventListener('release', () => { if (wakeLock === lock) wakeLock = null; });
    } else if (!want() && wakeLock) { const lock = wakeLock; wakeLock = null; await lock.release(); }
  } catch { /* not allowed just now */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') keepAwake(); });

// --- DOWNLOADING ---
let making = null, file = null; // file: { key, url, name }, the last one made
let note = null; // a function, so a new language says it again; null: the line says what My mix is
function saveNote(say) {
  note = say;
  const text = say ? say() : t(isSong() ? 'mixHint' : 'mixReady');
  if ($('save-note').textContent !== text) $('save-note').textContent = text;
  $('save-note').classList.toggle('strong', !!say);
}
function forgetFile() { if (file) URL.revokeObjectURL(file.url); file = null; $('save-error').hidden = true; }

const isSong = () => PARTS.every((id) => heard(id) === 100), isNothing = () => PARTS.every((id) => heard(id) === 0);
function showMix() {
  $('save-mix').disabled = !!making || isSong() || isNothing();
  if (!making) saveNote(null);
}
function showSaving() {
  for (const id of ['save-voice', 'save-music']) $(id).disabled = !!making;
  for (const b of $('kind-seg').children) { b.setAttribute('aria-pressed', String(b.dataset.kind === settings.kind)); b.disabled = !!making; }
  showMix();
}
for (const b of $('kind-seg').children) b.addEventListener('click', () => { settings.kind = b.dataset.kind; save(); showSaving(); });

// On an iPhone or iPad nobody sees where a download goes.
const applePhone = () => (/iPhone|iPad/.test(navigator.platform + navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) && !window.matchMedia('(min-width: 1000px)').matches;
function hand({ url, name }) {
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  song.taken = true;
  saveNote(() => tf('made', { name }) + (applePhone() ? ' ' + t('inFiles') : ''));
}
async function saveFile(part, button) {
  if (!song || !song.voice || making) return;
  const kind = settings.kind, key = [part, kind, ...(part === 'mix' ? PARTS.map(heard) : [])].join(' ');
  $('save-error').hidden = true;
  if (file && file.key === key) { hand(file); return; }
  forgetFile();
  const mine = song, job = making = new AbortController(), name = partName(song.name, part, kind);
  const parts = (part === 'mix' ? PARTS : [part]).map((id) => ({ channels: channelsOf(mine[id]), gain: part === 'mix' ? gainOf(heard(id)) : 1 }));
  let p = 0;
  const say = () => tf('making', { p: Math.round(p * 100) });
  showSaving();
  $('save-note').setAttribute('aria-live', 'off'); // not every percent out loud
  saveNote(say);
  let blob = null;
  try {
    blob = await makeFile(parts, {
      kind, sampleRate: mine.buffer.sampleRate, signal: job.signal,
      scale: part === 'mix' ? scaleFor(loudest(parts)) : mine.scale,
      onProgress(x) { if (making === job) { p = x; saveNote(say); } },
    });
  } catch (e) { if (e.message !== 'cancelled') console.error(e); }
  if (making !== job) return;
  making = null;
  $('save-note').removeAttribute('aria-live');
  showSaving();
  if (!blob) { $('save-error').textContent = t('makeFailed'); $('save-error').hidden = false; return; }
  file = { key, name, url: URL.createObjectURL(blob) };
  hand(file);
  if (document.activeElement === document.body) button.focus({ preventScroll: true });
}
document.querySelectorAll('[data-save]').forEach((b) => b.addEventListener('click', () => saveFile(b.dataset.save, b)));

// --- ADDING A SONG: drop it or Upload ---
const fileInput = $('file-input');
$('upload-btn').addEventListener('click', () => { startError(null); fileInput.click(); });
fileInput.addEventListener('change', () => { const f = fileInput.files && fileInput.files[0]; fileInput.value = ''; openFile(f); });
$('again-btn').addEventListener('click', (e) => leaving(startAgain, e.currentTarget));
songDrop({ zone: $('drop-zone'), onStart: () => view !== 'song', can: () => !splitting && !making && !modals.current(), take: openFile });

// --- SETTINGS, ABOUT AND PATREON WINDOWS ---
const modals = createModalManager({
  modals: [settingsModal, aboutModal, supportModal, leaveModal],
  escapeAction: (m) => (m === supportModal && support.locked() ? 'ignore' : 'hide'),
});
closeOnBackdrop(modals);
document.querySelectorAll('.modal-header .close-btn').forEach((b) => b.addEventListener('click', () => modals.hideAll()));
const support = createSupportPrompt({ dialog: supportModal, modals, t, isBusy: () => playing, isWorking: () => !!splitting || !!making });
$('settings-btn').addEventListener('click', (e) => modals.open(settingsModal, e.currentTarget));
aboutAndHelp(modals);

themeSelect.innerHTML = THEMES.map(([value, key]) => `<option value="${value}" data-i18n="${key}"></option>`).join('');
langSelect.innerHTML = LANGUAGES.map((l) => `<option value="${l}">${LANGUAGE_NAMES[l]}</option>`).join('');
themeSelect.addEventListener('change', () => { settings.theme = themeSelect.value; applyTheme(settings.theme); save(); saveLook({ theme: settings.theme }); redraw(); });
langSelect.addEventListener('change', () => { settings.lang = langSelect.value; applyLanguage(); save(); saveLook({ lang: settings.lang }); });
watchLook((look) => {
  if (look.theme !== settings.theme) { settings.theme = themeSelect.value = look.theme; applyTheme(look.theme); setupCustomSelects(); redraw(); }
  if (look.lang !== settings.lang) { settings.lang = langSelect.value = look.lang; applyLanguage(); }
});
// The theme's colours change over about half a second: draw again after.
function redraw() { drawParts(); setTimeout(drawParts, 600); }

function applyLanguage() {
  i18n.apply();
  showQuality();
  showPlaying();
  showSplitting();
  showSaving();
  retellProblem($('start-error'));
  retellProblem($('song-error'));
  if (splitProblem) $('split-error').textContent = t(splitProblem);
  if ($('opening').textContent) showOpening(true);
  if (!$('save-error').hidden) $('save-error').textContent = t('makeFailed');
  saveNote(note);
  setupCustomSelects();
}

// --- KEYBOARD: Space play/pause, O open ---
let spaceHandled = false;
document.addEventListener('keydown', (e) => {
  if (modals.current() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  const el = document.activeElement;
  if (el && el.closest && el.closest('.custom-select')) return;
  if (e.key === ' ' && view === 'song') {
    if (spaceIsFor(playBtn)) return;
    e.preventDefault(); spaceHandled = true;
    if (!e.repeat) toggle();
  } else if ((e.key === 'o' || e.key === 'O') && !e.repeat && !splitting && !making) fileInput.click();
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
