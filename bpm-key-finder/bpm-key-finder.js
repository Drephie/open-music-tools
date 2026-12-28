/* bpm-key-finder/bpm-key-finder.js: the BPM & Key Finder (spec:
 * specs/bpm-key-finder.md). The listening is shared/analysis.js (Essentia.js
 * in a worker); its rules are shared/analysis-rules.js. This file is the
 * screen: giving it a song (file, microphone, another tab), the answers,
 * ½ / ×2, playing the song with clicks, Tap, settings and windows.
 * The song and its results are never stored: only the settings are.
 */
import { decodeFile, toMono, analyse, listen, canListenToTab, canListenSilently } from '../shared/analysis.js';
import { keyLabel, evenBeats, scaleBeats, formatTime } from '../shared/analysis-rules.js';
import { recordSong } from '../shared/video-song.js';
import { CLICK_SOUNDS, createClicks, tempoMarking, clampBpm } from '../shared/transport.js';
import { LANGUAGES, mergeStrings, createI18n } from '../shared/ui/i18n.js';
import { HUB_STRINGS } from '../shared/ui/strings.js';
import { setupCustomSelects } from '../shared/ui/select.js';
import { createModalManager } from '../shared/ui/modal.js';
import { accidentalHtml, prettyName } from '../shared/ui/accidentals.js';
import { THEMES, LANGUAGE_NAMES, PATREON_URL, DESIGNER_URL, REPO_URL, loadSettings, saveSettings, applyTheme, aboutAndHelp, closeOnBackdrop, createSupportPrompt, loadLook, saveLook, watchLook, hubNames, watchNames, songSlider, songDrop, showProblem, passingProblem, hideProblem, retellProblem, spaceIsFor, waitTitle } from '../shared/ui/page.js';
import { registerHubWorker } from '../shared/offline.js';
import { createSongWait } from '../shared/ui/song-wait.js';
import { startGlass } from '../shared/ui/glass.js';
import { createMicNotice, micErrorKey } from '../shared/ui/mic-notice.js';
import { pageSound } from '../shared/audio-session.js';
import { FINDER_STRINGS } from './strings.js';

const $ = (id) => document.getElementById(id);
const SETTINGS_KEY = 'bpm-key-finder.settings.v1';
const LISTEN_SECONDS = 30, WHOLE_SONG_MAX = 600, EARLY_STOP = 15, TAPS_NEEDED = 4;

pageSound({ isPlaying: () => playing || !!listener, stop: () => { if (playing) stopPlaying(); } });

// --- SETTINGS (never the song or its results) ---
function readSettings() {
  const s = loadSettings(SETTINGS_KEY);
  const vol = Math.round(Number(s.volume));
  return {
    clicks: typeof s.clicks === 'boolean' ? s.clicks : true,
    sound: CLICK_SOUNDS.includes(s.sound) ? s.sound : 'wood',
    volume: Number.isFinite(vol) && vol >= 0 && vol <= 200 ? vol : 100,
    ytSilent: s.ytSilent === true,
    names: s.names === 'solfege' ? 'solfege' : s.names === 'letters' ? 'letters' : null,
  };
}
const settings = readSettings();
Object.assign(settings, loadLook(loadSettings(SETTINGS_KEY)));
// Note names follow the language at first (Do Re Mi in Spanish and Italian).
// Note names: the hub's choice, else this tool's own, else the language's (null: follows the language).
const langNames = () => (settings.lang === 'en' ? 'letters' : 'solfege');
if (settings.names === langNames()) settings.names = null;   // older versions saved the language's own names as if chosen
if (hubNames()) settings.names = hubNames();
const noteNames = () => settings.names || langNames();
const save = () => saveSettings(SETTINGS_KEY, settings);

const i18n = createI18n({
  strings: mergeStrings(HUB_STRINGS, FINDER_STRINGS),
  getLang: () => settings.lang,
  vars: { patreon: PATREON_URL, instagram: DESIGNER_URL, repo: REPO_URL },
});
const { t, tf } = i18n;

const views = { start: $('start-view'), busy: $('busy-view'), result: $('result-view') };
const playBtn = $('play-btn'), playLabel = $('play-label'), tapBtn = $('tap-btn');
const posSlider = $('pos-slider'), timesEl = $('times'), beatDot = $('beat-dot');
const halfBtn = $('half-btn'), doubleBtn = $('double-btn');
const clicksSwitch = $('clicks-switch'), soundSelect = $('sound-select');
const volSlider = $('volume-slider'), volOut = $('volume-out'), volNote = $('volume-note'), volBox = document.querySelector('.volume');
const themeSelect = $('theme-select'), langSelect = $('lang-select'), namesSeg = $('names-seg');
const settingsModal = $('settings-modal'), aboutModal = $('about-modal'), helpModal = $('help-modal'), supportModal = $('support-modal');

function show(view) {
  for (const [name, el] of Object.entries(views)) el.hidden = name !== view;
  $('yt-view').hidden = !ytId || view === 'result';
  $('yt-view').classList.toggle('listening', view === 'busy');
  if (view === 'result') ytCommand('pauseVideo');
  if (view !== 'result') stopPlaying();
  keepScreenAwake(wantsAwake());
  if (view !== 'busy') waitTitle(null);
}

// --- THE SONG ---
// song: { title, buffer, seconds, result }; beat: what the clicks follow.
let song = null, job = 0, listener = null, busy = false;
let factor = 1, tapped = null;

function baseBpm() { return tapped ? 60 / tapped.period : song.result.beat.bpm; }
function shownBpm() { return baseBpm() * factor; }
function currentBeats() {
  if (!song || !song.result.beat) return [];
  if (tapped) return evenBeats(tapped.start, tapped.period / factor, song.seconds);
  return scaleBeats(song.result.beat.beats, factor);
}

const wait = createSongWait($('busy-wait'), { tool: () => t('title') });
const nameWait = (name) => { $('busy-song').textContent = $('busy-song').title = name; };
function setBusy(titleKey, { progress = null, tip = '', live = false } = {}) {
  if (live) wait.live(true); else wait.sound(null);
  wait.say(() => t(titleKey), tip);
  wait.progress(progress);
  $('stop-early-btn').hidden = !live;
  $('stop-early-btn').disabled = true;
}

function startError(key, vars = {}) {
  if (song) { show('result'); passingProblem($('song-error'), () => tf(key, vars)); return; }   // the song before is still there
  showProblem($('start-error'), () => tf(key, vars));
  show('start');
}

async function useBuffer(buffer, title, my) {
  $('result-said').textContent = '';
  nameWait(title);
  setBusy('loadingEngine', { progress: 0 });
  const samples = await toMono(buffer);
  if (my !== job) return;
  let first = true;
  const result = await analyse(samples, {
    onProgress: (p) => { if (my !== job) return; if (first) { first = false; wait.say(() => t('listening')); wait.sound(buffer); } wait.progress(p); },
  });
  if (my !== job) return;
  if (player) { player.dispose(); player = null; }
  song = { title, buffer, seconds: buffer.duration, result };
  factor = 1; tapped = null; taps = []; position = 0;
  busy = false;
  showResult();
  show('result');
  waitTitle.done(t);
  // The answer is said once, and the keyboard lands on Play.
  const r = song.result;
  $('result-said').textContent = $('result-notice').hidden ? [r.beat ? `${$('bpm-num').textContent} BPM` : '', r.key ? keyPlain(r.key.key) : ''].filter(Boolean).join(', ') : $('result-notice').textContent;
  const el = document.activeElement;
  if (!el || el === document.body || !(el.checkVisibility?.() ?? true)) ($('player-box').hidden ? $('again-btn') : $('play-btn')).focus({ preventScroll: true });
}

async function openFile(file) {
  if (!file || busy) return;
  const my = ++job;
  busy = true;
  hideProblem($('start-error'));
  show('busy');
  nameWait(file.name);
  setBusy('reading');
  let buffer;
  try { buffer = await decodeFile(file); } catch { if (my === job) { busy = false; startError('badFile'); } return; }
  try { await useBuffer(buffer, file.name, my); } catch (e) { console.error(e); if (my === job) { busy = false; startError('failed'); } }
}

// from: where in the YouTube video to start (s); null: no video. The video starts
// when the tab is really being heard, and only the song is recorded: ads, loading
// and pauses are left out (shared/video-song.js).
const micNotice = createMicNotice({ t, retry: () => startListening('mic') });
async function startListening(source, from = null, total = LISTEN_SECONDS) {
  const fromVideo = from !== null;
  const my = ++job;
  micNotice.hide();
  busy = true;
  hideProblem($('start-error'));
  show('busy');
  setBusy('hearing', { progress: 0, tip: t(source === 'mic' ? 'micTip' : 'tabTip'), live: true });
  nameWait(t(fromVideo ? 'sourceYoutube' : source === 'mic' ? 'sourceMic' : 'sourceTab').replace(/^./, (c) => c.toUpperCase()));
  const heard = (s) => wait.progress(s / total, `${formatTime(s)} / ${formatTime(total)}`);
  heard(0);
  let tip = t('ytBusyTip');
  tellSong = null;
  const tells = (state) => wait.say(() => t({ away: 'ytWaiting', muted: 'ytMuted' }[state] || 'hearing'), state ? t({ away: 'ytAdTip', muted: 'ytMutedTip', quiet: 'ytQuietTip' }[state]) : tip);
  if (fromVideo) tells(null);
  listener = listen(source, {
    seconds: total,
    currentTab: fromVideo,
    hold: fromVideo,
    silent: fromVideo && settings.ytSilent && canListenSilently(),
    onStart: ({ silent }) => {
      if (my !== job || !fromVideo) return;
      if (silent) { tip = t('ytSilentTip'); tells(null); }
      const mine = listener;
      tellSong = recordSong({
        listener: mine, command: ytCommand, id: ytId, duration: ytDuration, from, silent, sound: ytSound, alive: () => listener === mine,
        onState: tells,
      });
    },
    onStop: () => { if (fromVideo) ytCommand('pauseVideo'); },
    onLevel: wait.level,
    onTime: (s) => {
      if (my !== job) return;
      heard(s);
      $('stop-early-btn').disabled = s < EARLY_STOP;
    },
  });
  let buffer;
  try {
    buffer = await listener.done;
  } catch (e) {
    listener = null;
    if (my !== job) return;
    busy = false;
    const reason = e && e.message;
    if (fromVideo) ytCommand('pauseVideo');
    if (reason === 'cancelled') { show('start'); return; }
    if (micNotice.show(reason)) { show('start'); return; }
    if (source === 'mic' && reason === 'denied') { startError(micErrorKey({ reason, system: e.system }), { get button() { return t('listenMic'); } }); return; }
    startError({ denied: 'tabDenied', 'no-mic': 'micNone', busy: 'micBusy', 'no-audio': 'tabNoAudio', unsupported: 'unsupported', 'too-short': 'heardTooLittle' }[reason] || 'failed');
    return;
  }
  listener = null;
  if (fromVideo) ytCommand('pauseVideo');
  if (my !== job) return;
  try { await useBuffer(buffer, (fromVideo ? t('sourceYoutube') : tf('whatWasHeard', { source: t(source === 'mic' ? 'sourceMic' : 'sourceTab') })), my); } catch (e) { console.error(e); if (my === job) { busy = false; startError('failed'); } }
}

function cancelBusy() {
  job++;
  busy = false;
  if (listener) { listener.cancel(); listener = null; }
  show(song ? 'result' : 'start');   // the song before is still there
  (song ? playBtn : $('choose-btn')).focus({ preventScroll: true });
}

// --- THE ANSWERS ---
function keyText(key) {
  const { root } = keyLabel(key, noteNames() === 'solfege');
  return { root, mode: t(key.mode === 'maj' ? 'major' : 'minor') };
}
function keyHtml(key) { const k = keyText(key); return `${accidentalHtml(k.root)} ${k.mode}`; }
function keyPlain(key) { const k = keyText(key); return `${prettyName(k.root)} ${k.mode}`; }

function showResult() {
  const r = song.result;
  $('file-name').textContent = song.title;
  $('file-name').title = song.title;
  const notice = $('result-notice');
  const nothing = r.reason || (!r.beat && !r.key);
  notice.hidden = !nothing;
  notice.textContent = r.reason === 'short' ? t('tooShort') : nothing ? t('nothingFound') : '';
  document.querySelector('#result-view .answers').hidden = !!nothing;
  $('result-view').classList.toggle('empty', !!nothing);
  $('again-btn').classList.toggle('btn-primary', !!nothing);
  $('player-box').hidden = !!r.reason;
  showBpm();
  // The key
  $('key-found').hidden = !r.key;
  if (!r.key) $('key-map').hidden = true;
  $('key-none').hidden = !!r.key || !!r.reason;
  if (r.key) {
    const k = keyText(r.key.key);
    $('key-root').innerHTML = accidentalHtml(k.root);
    $('key-mode').textContent = k.mode;
    $('key-found').setAttribute('aria-label', keyPlain(r.key.key));
    // A major key and its relative minor use the same notes: the most common
    // mix-up. Say so always; when the song is really split, show it as "or".
    const rel = r.key.relative;
    const alts = [r.key.alt, r.key.relativeClose ? rel : null].filter((a, i, all) => a && all.findIndex((b) => b && b.tonic === a.tonic && b.mode === a.mode) === i);
    $('key-alt').hidden = !alts.length;
    $('key-alt').innerHTML = alts.length ? tf('orKey', { key: alts.map(keyHtml).join(` ${t('orWord')} `) }) : '';
    $('key-relative').innerHTML = tf('relativeNote', { key: keyHtml(rel), root: accidentalHtml(keyText(rel).root) });
    $('key-changes').hidden = !r.key.changes.length;
    showKeyMap();
    $('key-changes').innerHTML = r.key.changes.slice(0, 3).map((c) => tf('keyChange', { key: keyHtml(c.key), time: formatTime(c.time) })).join('<br>');
  }
  updatePosition();
}

// Up to a tablet, "Set by your taps" and the way back stand under Tap tempo: above it they
// would push the button away from the finger. The room the note had by the number stays.
const narrow = window.matchMedia('(max-width: 999.98px)');
function placeFoot() {
  const foot = $('tempo-foot'), found = $('bpm-found'), row = document.querySelector('.big-row');
  const under = narrow.matches && !!tapped;
  if (under === (foot.parentElement !== found)) return;
  const had = document.activeElement === $('tap-back');
  found.style.minHeight = under && found.offsetHeight ? `${found.offsetHeight}px` : '';
  if (under) row.after(foot); else found.append(foot);
  if (had) $('tap-back').focus({ preventScroll: true });
}
narrow.addEventListener('change', placeFoot);

function showBpm() {
  const r = song.result;
  placeFoot();
  $('bpm-found').hidden = !r.beat;
  $('bpm-none').hidden = !!r.beat || !!r.reason;
  tapBtn.disabled = !!r.reason;
  if (!r.beat && !tapped) {
    $('metronome-link').hidden = true;
    return;
  }
  $('bpm-found').hidden = false; $('bpm-none').hidden = true;
  const bpm = shownBpm(), base = baseBpm();
  const whole = Math.round(bpm);
  $('bpm-num').textContent = whole;
  const word = tempoMarking(clampBpm(whole));
  document.querySelector('.tempo-word').textContent = word;
  document.querySelector('.tempo-meaning').textContent = t('t' + word);
  const halfOf = Math.round(base * 0.5), doubleOf = Math.round(base * 2);   // the number the big figure will show
  // ½ and ×2 of the found speed; the one in use reads as pressed, and pressing it again goes back.
  halfBtn.innerHTML = `½ <span class="alt-num">${halfOf}</span>`;
  doubleBtn.innerHTML = `×2 <span class="alt-num">${doubleOf}</span>`;
  halfBtn.setAttribute('aria-pressed', String(factor === 0.5));
  doubleBtn.setAttribute('aria-pressed', String(factor === 2));
  halfBtn.setAttribute('aria-label', factor === 0.5 ? tf('backAria', { n: Math.round(base) }) : tf('halfAria', { n: halfOf }));
  doubleBtn.setAttribute('aria-label', factor === 2 ? tf('backAria', { n: Math.round(base) }) : tf('doubleAria', { n: doubleOf }));
  const range = r.beat && r.beat.range;
  const note = $('tempo-note');
  if (tapped) { note.hidden = false; note.textContent = t('tapped'); }
  else if (range && range.changes) { note.hidden = false; note.textContent = tf('tempoChanges', { low: Math.round(range.low * factor), high: Math.round(range.high * factor) }); }
  else note.hidden = true;
  $('tap-back').hidden = !(tapped && r.beat);
  if (r.beat) $('tap-back').textContent = tf('backTo', { n: Math.round(r.beat.bpm) });
  const link = $('metronome-link');
  link.hidden = false;
  link.href = `../metronome/?bpm=${clampBpm(whole)}`;
  // Only for a speed the Metronome has; its room stays, so nothing moves.
  const has = clampBpm(whole) === whole;
  if (!has && document.activeElement === link) playBtn.focus();
  link.style.visibility = has ? '' : 'hidden';
}

function setFactor(f) {
  factor = factor === f ? 1 : f;
  showBpm();
  if (playing) rescheduleFrom(currentTime());
}
halfBtn.addEventListener('click', () => setFactor(0.5));
doubleBtn.addEventListener('click', () => setFactor(2));
// From your taps back to what was found.
$('tap-back').addEventListener('click', () => {
  tapped = null; taps = []; factor = 1;
  showBpm();
  if (playing) rescheduleFrom(currentTime());
  playBtn.focus();
});

// --- PLAYING WITH CLICKS ---
let player = null, clicks = null, playing = false, position = 0;
let startedAt = 0, startedFrom = 0, scheduler = null, nextBeat = 0, endTimer = null;
let queued = -Infinity; // the last click given to the sound clock

async function ensureAudio() {
  await Tone.start();
  if (!clicks) { clicks = createClicks(); clicks.setVolume(settings.volume / 100); }
}
function currentTime() {
  if (!playing) return position;
  return Math.min(song.seconds, startedFrom + (Tone.now() - startedAt));
}

function rescheduleFrom(time) {
  const beats = currentBeats();
  nextBeat = beats.findIndex((b) => b >= time - 0.001);
  if (nextBeat < 0) nextBeat = beats.length;
}

function schedule() {
  const beats = currentBeats();
  const now = currentTime(), ahead = now + 0.35;
  while (nextBeat < beats.length && beats[nextBeat] <= ahead) {
    const at = startedAt + (beats[nextBeat] - startedFrom);
    // After ½, ×2 or a tap the beats are laid out again: none twice, none on top of the last.
    const when = Math.max(at, Tone.now()), gap = Math.min(0.12, 30 / shownBpm());
    if (at >= Tone.now() - 0.01 && when > queued + gap) {
      queued = when;
      if (settings.clicks) clicks.play(settings.sound, when, 'normal');
      Tone.Draw.schedule(flashBeat, when);
    }
    nextBeat++;
  }
  updatePosition();
}

function flashBeat() {
  beatDot.classList.remove('lit');
  void beatDot.offsetWidth;
  beatDot.classList.add('lit');
}

async function play() {
  if (!song || song.result.reason) return;
  playing = true;
  showPlaying();
  await ensureAudio();
  if (!playing) return;
  if (!player) {
    player = new Tone.Player(new Tone.ToneAudioBuffer(song.buffer)).toDestination();
  }
  if (position >= song.seconds - 0.05) position = 0;
  startedAt = Tone.now() + 0.08;
  startedFrom = position;
  player.start(startedAt, startedFrom);
  rescheduleFrom(startedFrom);
  clearInterval(scheduler);
  scheduler = setInterval(schedule, 40);
  clearTimeout(endTimer);
  endTimer = setTimeout(() => { position = song.seconds; stopPlaying(); updatePosition(); }, (song.seconds - startedFrom + 0.1) * 1000);
  keepScreenAwake(true);
}

function stopPlaying() {
  if (playing) position = currentTime();
  playing = false;
  clearInterval(scheduler); scheduler = null;
  clearTimeout(endTimer);
  if (player) { try { player.stop(); } catch { /* not started */ } }
  if (window.Tone) Tone.Draw.cancel(0);
  beatDot.classList.remove('lit');
  showPlaying();
  keepScreenAwake(wantsAwake());
}
const toggle = () => (playing ? stopPlaying() : play());
playBtn.addEventListener('click', toggle);

function showPlaying() {
  playBtn.classList.toggle('playing', playing);
  playBtn.setAttribute('aria-pressed', String(playing));
  playLabel.textContent = t(playing ? 'pause' : 'play');
}

// The key map: one stretch per key under the position bar, when the key
// changes; tap a stretch to jump there. The one playing now is marked.
function showKeyMap() {
  const map = $('key-map'), k = song.result.key;
  map.hidden = !k.changes.length;
  if (map.hidden) { map.innerHTML = ''; return; }
  const parts = [{ time: 0, key: k.key }, ...k.changes];
  map.innerHTML = parts.map((p, i) => {
    const end = i + 1 < parts.length ? parts[i + 1].time : song.seconds;
    return `<button type="button" class="key-part k${i % 3}" style="flex-grow:${Math.max(0.01, end - p.time)}" data-time="${p.time}" data-end="${end}" aria-label="${keyPlain(p.key)}, ${formatTime(p.time)}"><span>${keyHtml(p.key)}</span></button>`;
  }).join('');
  markKeyPart();
}
function markKeyPart() {
  const now = currentTime();
  $('key-map').querySelectorAll('.key-part').forEach((b) => b.classList.toggle('now', now >= Number(b.dataset.time) && now < Number(b.dataset.end)));
}
$('key-map').addEventListener('click', (e) => {
  const b = e.target.closest('.key-part');
  if (!b) return;
  jumpTo(Number(b.dataset.time));
});
function jumpTo(seconds) {
  if (!song) return;
  const was = playing;
  if (was) stopPlaying();
  position = seconds;
  updatePosition();
  if (was) play();
}

function updatePosition() {
  if (!song) return;
  const now = posHeld() ? Number(posSlider.value) : currentTime();   // a held handle shows its own place
  if (!$('key-map').hidden) markKeyPart();
  if (!posHeld()) {
    posSlider.max = song.seconds.toFixed(1);
    posSlider.value = now.toFixed(1);
  }
  posSlider.style.setProperty('--fill', `calc(12px + (100% - 24px) * ${song.seconds ? now / song.seconds : 0})`);
  timesEl.textContent = `${formatTime(now)} / ${formatTime(song.seconds)}`;
  posSlider.setAttribute('aria-valuetext', `${formatTime(now)} / ${formatTime(song.seconds)}`);
}
const posHeld = songSlider(posSlider, { playing: () => playing, show: updatePosition, jump: jumpTo });

// Keep the screen on while a song plays, is heard or is read (where the browser allows it).
const wantsAwake = () => playing || !views.busy.hidden;
let wakeLock = null, wakeWanted = false;
async function keepScreenAwake(on) {
  wakeWanted = on;
  try {
    if (on && !wakeLock && 'wakeLock' in navigator) {
      const lock = await navigator.wakeLock.request('screen');
      if (!wakeWanted || wakeLock) { lock.release(); return; }   // asked for twice at once: one is enough
      wakeLock = lock;
      lock.addEventListener('release', () => { if (wakeLock === lock) wakeLock = null; });
    } else if (!on && wakeLock) { const lock = wakeLock; wakeLock = null; await lock.release(); }
  } catch { /* not allowed now */ }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && wantsAwake()) keepScreenAwake(true);
  // Leaving the page stops listening, so the phone's microphone sign goes off.
  if (document.visibilityState === 'hidden' && listener) setTimeout(() => { if (document.visibilityState === 'hidden' && listener) listener.stop(); }, 1000);
});

// --- TAP: after 4 taps the speed and the clicks follow your taps ---
let taps = [], tapFinger = null, beforeTap = null;
function tap() {
  beforeTap = null;
  if (!song || song.result.reason) return;
  beforeTap = { taps: [...taps], factor, tapped };
  tapBtn.classList.remove('tapped'); void tapBtn.offsetWidth; tapBtn.classList.add('tapped');
  const at = playing ? currentTime() : performance.now() / 1000;
  if (taps.length && (at - taps[taps.length - 1] > 2.5 || at < taps[taps.length - 1])) taps = [];
  taps.push(at);
  if (taps.length > 9) taps.shift();
  if (taps.length < TAPS_NEEDED) return;
  const period = (taps[taps.length - 1] - taps[0]) / (taps.length - 1);
  if (!(period > 60 / 300 && period < 60 / 30)) return;
  factor = 1;
  tapped = { period, start: playing ? taps[taps.length - 1] : (song.result.beat ? song.result.beat.beats[0] || 0 : 0) };
  showBpm();
  if (playing) rescheduleFrom(currentTime());
}
tapBtn.addEventListener('pointerdown', (e) => { if (e.button === 0) { e.preventDefault(); tapFinger = e.pointerId; tap(); } });
// The finger was scrolling the page: that tap never was.
tapBtn.addEventListener('pointercancel', (e) => {
  if (e.pointerId !== tapFinger) return;
  tapFinger = null;
  tapBtn.classList.remove('tapped');
  if (!beforeTap || !song) return;
  ({ taps, factor, tapped } = beforeTap);
  showBpm();
  if (playing) rescheduleFrom(currentTime());
});
tapBtn.addEventListener('click', (e) => { if (e.detail === 0) tap(); });

// --- CLICK SETTINGS ---
function setClicks(on) { settings.clicks = on; clicksSwitch.setAttribute('aria-checked', String(on)); save(); }
clicksSwitch.addEventListener('click', () => setClicks(!settings.clicks));
soundSelect.addEventListener('change', async () => {
  settings.sound = soundSelect.value; save();
  if (!playing) { await ensureAudio(); clicks.play(settings.sound, Tone.now() + 0.02, 'normal'); }
});
function setVolume(v) {
  settings.volume = v;
  if (clicks) clicks.setVolume(v / 100);
  const over = Math.max(0, v - 100);
  const at = `calc(12px + (100% - 24px) * ${v / 200})`;
  const warn = `color-mix(in srgb, var(--color-warn-end) ${over}%, var(--color-warn-start))`;
  // Up to 100% it looks like every other slider.
  if (over) {
    volSlider.style.setProperty('--range-bg', `linear-gradient(90deg, var(--range-normal, var(--color-left)) 0 50%, var(--color-warn-start) 50%, ${warn} ${at}, var(--range-empty, color-mix(in srgb, var(--border-panel) 70%, transparent)) ${at})`);
    volSlider.style.setProperty('--thumb', warn);
  } else {
    volSlider.style.setProperty('--fill', at);
    volSlider.style.removeProperty('--range-bg');
    volSlider.style.removeProperty('--thumb');
  }
  volBox.style.setProperty('--vol-color', over ? warn : 'var(--color-text)');
  volOut.textContent = `${v}%`;
  volNote.hidden = !over;
  volSlider.setAttribute('aria-valuetext', over ? `${v}%, ${t('volLoud')}` : `${v}%`);
  save();
}
volSlider.addEventListener('input', () => setVolume(Number(volSlider.value)));

// --- GIVING IT A SONG ---
const fileInput = $('file-input');
$('choose-btn').addEventListener('click', () => { hideProblem($('start-error')); fileInput.click(); });
fileInput.addEventListener('change', () => { const f = fileInput.files && fileInput.files[0]; fileInput.value = ''; openFile(f); });
$('mic-btn').addEventListener('click', () => startListening('mic'));
$('tab-btn').hidden = !canListenToTab();
$('tab-btn').addEventListener('click', () => startListening('tab'));
$('cancel-btn').addEventListener('click', cancelBusy);

// A YouTube link (computers, where a tab can be listened to): the video plays
// in the page from youtube-nocookie.com (nothing loads before a link is
// pasted) and this tab is listened to, since a page can't read an embedded
// video's sound directly. Commands go to the player by postMessage.
let ytId = '';
function youtubeId(text) {
  let url;
  try { url = new URL(text.trim().replace(/^(?!https?:\/\/)/i, 'https://')); } catch { return ''; }
  const host = url.hostname.replace(/^(www\.|m\.|music\.)/, '');
  let id = '';
  if (host === 'youtu.be') id = url.pathname.split('/')[1] || '';
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = url.searchParams.get('v') || (url.pathname.match(/^\/(?:embed|shorts|live|v)\/([^/?#]+)/) || [])[1] || '';
  }
  return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : '';
}
function ytCommand(func, args = []) {
  const f = $('yt-frame');
  if (ytId && f.contentWindow) f.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args }), 'https://www.youtube-nocookie.com');
}
$('yt-form').hidden = !canListenToTab();
$('youtube-tip').hidden = canListenToTab();   // the way for phones
$('yt-input').addEventListener('input', () => {
  if (!$('yt-input').hasAttribute('aria-invalid')) return;
  $('yt-input').removeAttribute('aria-invalid');
  hideProblem($('start-error'));
});
$('yt-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const id = youtubeId($('yt-input').value);
  if (!id) {
    startError('ytBad');
    $('yt-input').setAttribute('aria-invalid', 'true');
    $('yt-input').setAttribute('aria-describedby', 'start-error');
    $('yt-input').focus(); $('yt-input').select();
    return;
  }
  hideProblem($('start-error'));
  ytId = id;
  $('yt-frame').src = `https://www.youtube-nocookie.com/embed/${id}?enablejsapi=1&playsinline=1&rel=0&origin=${encodeURIComponent(location.origin)}`;
  askPlayer();
  $('yt-view').hidden = false;
  $('yt-find').focus();
});
// 30 seconds from where the video is.
$('yt-find').addEventListener('click', () => startListening('tab', ytDuration && ytAt > ytDuration - 3 ? 0 : ytAt));
// The whole song: from the start, until the video ends (or 10 minutes).
$('yt-whole').addEventListener('click', () => {
  startListening('tab', 0, Math.min(WHOLE_SONG_MAX, ytDuration > 0 ? Math.ceil(ytDuration) + 2 : WHOLE_SONG_MAX));
});
// The player says how long the video is and when it ends (YouTube's iframe
// messages; asked for with a 'listening' event once it has loaded).
let ytDuration = 0, ytAt = 0, ytSound = {}, asking = 0; // ytSound: { muted, volume }
let tellSong = null; // what the player says goes here while a video is being heard
// A new video: the player is asked to tell about itself until it answers. Not only
// once its page has loaded, which on a slow computer comes after it already plays.
function askPlayer() {
  ytDuration = ytAt = 0; ytSound = {};
  const f = $('yt-frame'), id = ytId;
  clearInterval(asking);
  asking = setInterval(() => {
    if (id === ytId && f.contentWindow) f.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1 }), 'https://www.youtube-nocookie.com'); else clearInterval(asking);
  }, 500);
}
window.addEventListener('message', (e) => {
  if (e.origin !== 'https://www.youtube-nocookie.com' || e.source !== $('yt-frame').contentWindow) return;
  let data; try { data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; }
  const info = data && data.info;
  if (!info || typeof info !== 'object') return;
  clearInterval(asking);
  if (info.muted !== undefined || info.volume !== undefined) ytSound = { muted: info.muted ?? ytSound.muted, volume: info.volume ?? ytSound.volume };
  if (listener && tellSong) { tellSong(info); return; }
  // An ad may tell its own name and length while it plays.
  if (info.videoData && info.videoData.video_id && info.videoData.video_id !== ytId) return;
  if (typeof info.duration === 'number' && info.duration > 0 && (!ytDuration || Math.abs(info.duration - ytDuration) < 2)) ytDuration = info.duration;
  if (typeof info.currentTime === 'number') ytAt = info.currentTime;
});
// Heard by the tool, not by you: the browser keeps this tab out of the speakers.
$('yt-silent-row').hidden = !canListenSilently();
const showYtSilent = () => $('yt-silent').setAttribute('aria-checked', String(settings.ytSilent));
$('yt-silent').addEventListener('click', () => { settings.ytSilent = !settings.ytSilent; showYtSilent(); save(); });
showYtSilent();
$('yt-close').addEventListener('click', () => {
  ytId = ''; $('yt-frame').src = 'about:blank'; $('yt-view').hidden = true; $('yt-input').value = '';
  if (listener) cancelBusy();
});
$('stop-early-btn').addEventListener('click', () => { if (listener) listener.stop(); });
$('again-btn').addEventListener('click', () => {
  stopPlaying();
  if (player) { player.dispose(); player = null; }
  song = null; position = 0; taps = [];
  show('start');
  $('choose-btn').focus();
});
// Drop a file anywhere on the page (computers): on a result it is the next song.
songDrop({ zone: $('drop-zone'), onStart: () => !views.start.hidden, can: () => !busy && !modals.current(), take: openFile });

// --- SETTINGS, ABOUT AND PATREON WINDOWS ---
const modals = createModalManager({
  modals: [settingsModal, aboutModal, helpModal, supportModal],
  escapeAction: (m) => (m === supportModal && support.locked() ? 'ignore' : 'hide'),
});
closeOnBackdrop(modals);
document.querySelectorAll('.modal-header .close-btn').forEach((b) => b.addEventListener('click', () => modals.hideAll()));
// Listening or playing counts as use, so the Patreon window never interrupts it.
const support = createSupportPrompt({ dialog: supportModal, modals, t, isBusy: () => playing, isWorking: () => busy });
$('settings-btn').addEventListener('click', (e) => modals.open(settingsModal, e.currentTarget));
aboutAndHelp(modals);

themeSelect.innerHTML = THEMES.map(([value, key]) => `<option value="${value}" data-i18n="${key}"></option>`).join('');
langSelect.innerHTML = LANGUAGES.map((l) => `<option value="${l}">${LANGUAGE_NAMES[l]}</option>`).join('');
themeSelect.addEventListener('change', () => { settings.theme = themeSelect.value; applyTheme(settings.theme); wait.redraw(); save(); saveLook({ theme: settings.theme }); });
langSelect.addEventListener('change', () => { settings.lang = langSelect.value; applyLanguage(); save(); saveLook({ lang: settings.lang }); });
const showNames = () => { if (song) showResult(); };
const pressNames = () => [...namesSeg.children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.names === noteNames())));
[...namesSeg.children].forEach((b) => b.addEventListener('click', () => { settings.names = b.dataset.names; save(); saveLook({ names: settings.names }); pressNames(); showNames(); }));
watchNames((names) => { settings.names = names; pressNames(); showNames(); });
watchLook((look) => {
  if (look.theme !== settings.theme) { settings.theme = themeSelect.value = look.theme; applyTheme(look.theme); wait.redraw(); setupCustomSelects(); }
  if (look.lang !== settings.lang) { settings.lang = langSelect.value = look.lang; applyLanguage(); }
});

function applyLanguage() {
  pressNames();
  retellProblem($('start-error'));
  retellProblem($('song-error'));
  i18n.apply();
  wait.redraw();
  showPlaying();
  setVolume(settings.volume);
  if (song) showResult();
  setupCustomSelects();
}

// --- KEYBOARD: Space play/pause, T tap, O choose a file ---
let spaceHandled = false;
document.addEventListener('keydown', (e) => {
  if (modals.current() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  const el = document.activeElement;
  const inSelect = !!(el && el.closest && el.closest('.custom-select'));
  if (inSelect || (el && el.tagName === 'INPUT' && el.type !== 'range')) return;
  if (e.key === ' ' && !views.result.hidden) {
    if (spaceIsFor($('play-btn'))) return;
    e.preventDefault(); spaceHandled = true;
    if (!e.repeat) toggle();
    return;
  }
  if ((e.key === 't' || e.key === 'T') && !views.result.hidden && !e.repeat) tap();
  if ((e.key === 'o' || e.key === 'O') && views.busy.hidden && !e.repeat) { stopPlaying(); fileInput.click(); }
});
document.addEventListener('keyup', (e) => { if (e.key === ' ' && spaceHandled) { e.preventDefault(); spaceHandled = false; } });

// --- START ---
applyTheme(settings.theme);
themeSelect.value = settings.theme;
langSelect.value = settings.lang;
soundSelect.value = settings.sound;
volSlider.value = settings.volume;
setClicks(settings.clicks);
startGlass();
applyLanguage();
show('start');
registerHubWorker();
