/* karaoke-maker/karaoke-maker.js: the Karaoke Maker (spec: specs/karaoke-maker.md).
 * A song (a file, or a YouTube video heard from this tab) loses its voice, its words are
 * found, and they light up as they are sung.
 *   - The voice: shared/stems.js. The words: shared/lyrics.js, on the voice alone; pasted
 *     ones are laid on what was heard by shared/song-words.js. The same engines, in the same
 *     order, as in the Chord Finder.
 *   - Which line is on, how much of a word is lit, fixing a line, the saved file: ./rules.js.
 *   - The sound: shared/song-player.js, the music and the voice each with its own volume.
 * This file is the screen: giving it a song, the wait, the words, the player, fixing the
 * words, saving and leaving.
 * The song and its words are never stored here: only the settings are. A saved song
 * (shared/project-file.js) has them all.
 */
import { decodeFile, listen, canListenToTab, canListenSilently } from '../shared/analysis.js';
import { formatTime, soundLevel, isSilent, MIN_SECONDS } from '../shared/analysis-rules.js';
import { canSplit, splitSong, joinVoice } from '../shared/stems.js';
import { packVoice, unpackVoice, readVoiceInfo } from '../shared/voice-file.js';
import { projectBlob, isProject, readProject } from '../shared/project-file.js';
import { canHearWords, hearWords, placeWords } from '../shared/lyrics.js';
import { linesText, matchText, fitWords, keepPace, knownShare, allTimes, hasTimes, OTHER_SONG } from '../shared/song-words.js';
import { guessLang } from '../shared/syllables.js';
import { createSongPlayer } from '../shared/song-player.js';
import { createYouTube } from '../shared/youtube.js';
import { MAX_SECONDS } from '../key-speed-changer/rules.js';
import { LANGUAGES, mergeStrings, createI18n } from '../shared/ui/i18n.js';
import { HUB_STRINGS } from '../shared/ui/strings.js';
import { setupCustomSelects } from '../shared/ui/select.js';
import { createModalManager } from '../shared/ui/modal.js';
import { keepAwake } from '../shared/wake-lock.js';
import { THEMES, LANGUAGE_NAMES, PATREON_URL, DESIGNER_URL, REPO_URL, loadSettings, saveSettings, applyTheme, aboutAndHelp, closeOnBackdrop, createSupportPrompt, loadLook, saveLook, watchLook, songSlider, songDrop, showProblem, passingProblem, hideProblem, retellProblem, spaceIsFor, goHome, waitTitle } from '../shared/ui/page.js';
import { createSongWait } from '../shared/ui/song-wait.js';
import { startGlass } from '../shared/ui/glass.js';
import { registerHubWorker } from '../shared/offline.js';
import { pageSound } from '../shared/audio-session.js';
import { createFindWords } from '../shared/ui/find-words.js';
import { KIND, SHIFT_MAX, sungRows, stageAt, lineFrom, litPart, playSpan, setLine, splitLine, joinLine, withoutHeadings, songFile, readSongFile } from './rules.js';
import { KARAOKE_STRINGS } from './strings.js';

const $ = (id) => document.getElementById(id);
const SETTINGS_KEY = 'karaoke-maker.settings.v1';
const EARLY_STOP = 15; // s of a video before "Done, use this"
// Another song's words share under an eighth with what was heard, the right ones over a fifth.
const ALL_HEARD = 0.98, ROUGH = 0.3;

pageSound({ isPlaying: () => playing || !!listener, stop: () => stopPlaying() });

// --- SETTINGS (never the song, its words or the voice's volume) ---
const kept = loadSettings(SETTINGS_KEY);
const settings = { ytSilent: kept.ytSilent === true, bigWords: kept.bigWords === true, ...loadLook(kept) };
const save = () => saveSettings(SETTINGS_KEY, settings);

const i18n = createI18n({
  strings: mergeStrings(HUB_STRINGS, KARAOKE_STRINGS),
  getLang: () => settings.lang,
  vars: { patreon: PATREON_URL, instagram: DESIGNER_URL, repo: REPO_URL },
});
const { t, tf } = i18n;

const views = { start: $('start-view'), busy: $('busy-view'), stage: $('stage-view'), fix: $('fix-view') };
const playBtn = $('play-btn'), posSlider = $('pos-slider'), linesEl = $('lines'), fixList = $('fix-list');
const themeSelect = $('theme-select'), langSelect = $('lang-select');
const settingsModal = $('settings-modal'), aboutModal = $('about-modal'), helpModal = $('help-modal'), supportModal = $('support-modal'), leaveModal = $('leave-modal'), pasteModal = $('paste-modal');
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

let view = 'start';
function show(name) {
  view = name;
  for (const [key, el] of Object.entries(views)) el.hidden = key !== name;
  document.body.classList.toggle('on-stage', name === 'stage');
  $('yt-view').hidden = !yt.id || !(name === 'start' || (name === 'busy' && listener));
  $('yt-view').classList.toggle('listening', name === 'busy');
  if (name !== 'start' && !listener) yt.command('pauseVideo');
  if (name !== 'stage') fullScreen(false);
  if (name !== 'busy') { endReadingAsk(); waitTitle(null); }
  stayAwake();
}
const stayAwake = () => keepAwake(playing || view === 'busy');

// --- THE SONG ---
// song: { title, buffer, source (the sound file itself), seconds, vocals, words: the lines
//   (song-words.js), heardWords, heardModel, wordsLang: what was heard, with which model and in
//   which language, sound: what the model made of the voice, to place other words (lyrics.js),
//   voice: { blob, gain, rate } the voice's file for a saved song, once made (making: on its way),
//   stop: ends what is still being done for this song, history: [words], changed: not in a file yet,
//   note: () => what to say over the words, noWords: why there are none (a string's name) }
let song = null, job = 0, stopWork = null, listener = null;
const newSong = (fields, buffer, source) => ({ shift: 0, heardWords: null, heardModel: null, wordsLang: null, sound: null, vocals: null, voice: null, making: null, history: [], changed: false, note: null, noWords: null, ...fields, buffer, source, seconds: buffer.duration, stop: new AbortController() });
function dropSong() {
  stopPlaying();
  if (song) song.stop.abort();
  song = null; position = 0;
  $('paste-words').value = ''; $('wait-words').value = '';
  linesEl.textContent = ''; redraw(() => fixList.replaceChildren());
  player.clear();
}

const wait = createSongWait($('busy-wait'), { tool: () => t('title') });
const nameWait = (name) => { $('busy-song').textContent = $('busy-song').title = name; };
// With words pasted it waits until each has its place, never a guess (Drephie, 2026-12-29).
let canSkip = false;
const showSkip = () => { $('skip-btn').disabled = !canSkip || !!$('wait-words').value.trim(); };
$('wait-words').addEventListener('input', showSkip);
// live: a video is being listened to; paste: the words can be given meanwhile; skip: the song can start now.
function setBusy(say, { progress = null, tip = '', live = false, paste = false, skip = false } = {}) {
  if (live) wait.live(true);
  wait.say(say, tip);
  wait.progress(progress);
  $('mic-off').hidden = $('stop-early-btn').hidden = !live;
  $('stop-early-btn').disabled = true;
  $('wait-paste').hidden = !paste;
  // Its place is kept, so nothing moves when it can be pressed.
  $('skip-btn').hidden = !paste; canSkip = skip; showSkip();
  $('go-btn').hidden = true;
}

let readStarted = 0; // when the song now being read was given
function startWork(name) {
  const my = ++job;
  hideProblem($('start-error'));
  tell('');
  readStarted = performance.now();
  nameWait(name);
  stopWork = new AbortController();
  return my;
}
function startError(key, vars = {}) {
  dropSong();
  stopWork = null;
  show('start');
  showProblem($('start-error'), () => tf(key, vars));
}
function cancelWork() {
  job++;
  if (listener) { listener.cancel(); listener = null; }
  if (stopWork) { stopWork.abort(); stopWork = null; }
  // The words were being found again, or placed: the song is still there.
  if (song && song.staged) { show('stage'); showSong(); playBtn.focus({ preventScroll: true }); return; }
  dropSong();
  show('start');
  $('choose-btn').focus({ preventScroll: true });
}
$('cancel-btn').addEventListener('click', cancelWork);

const nameOf = (file) => file.name.replace(/\.[a-z0-9]{2,4}$/i, '');
async function openFile(file) {
  if (!file) return;
  dropSong();
  const my = startWork(nameOf(file));
  show('busy');
  wait.sound(null);
  setBusy(() => t('reading'));
  let buffer, source, saved = false;
  try {
    saved = /\.omt$/i.test(file.name) || isProject(new Uint8Array(await file.slice(0, 12).arrayBuffer()));
    if (saved) { await openSaved(file, my); return; }
    // Its own copy of the sound, to save with the song: the one on the disk may be moved or deleted.
    source = new Blob([await file.arrayBuffer()], { type: file.type });
    buffer = await decodeFile(source);
  } catch (e) { console.warn('opening:', e.message); if (my === job) startError(saved ? 'badSaved' : 'badFile'); return; }
  if (my === job) make(newSong({ title: nameOf(file), words: [] }, buffer, source), my);
}
// A saved song has everything in it. A Chord Finder project may have its words but not its voice.
async function openSaved(file, my) {
  setBusy(() => t('opening'));
  const project = readProject(await file.arrayBuffer());
  if (my !== job) return;
  if (!project || !project.audio.byteLength) { startError('badSaved'); return; }
  const source = new Blob([project.audio], { type: String(project.data.audioType || '') });
  const info = project.voice && readVoiceInfo(project.data.voice);
  // The voice fits the song only at the sample rate it was taken out at.
  const buffer = await decodeFile(source, info ? info.rate : 0), fields = readSongFile(project, buffer.duration);
  if (my !== job) return;
  if (!fields) { startError('badSaved'); return; }
  nameWait(fields.title || nameOf(file));
  const mine = newSong({ ...fields, title: fields.title || nameOf(file) }, buffer, source);
  if (info) {
    const voice = { blob: new Blob([project.voice], { type: 'audio/mpeg' }), ...info };
    mine.vocals = await unpackVoice(voice, buffer).catch(() => null);
    if (my !== job) return;
    if (mine.vocals) {
      const parts = joinVoice(buffer, mine.vocals, { signal: mine.stop.signal });
      parts.done.catch((e) => { if (e.message !== 'cancelled') console.warn('music under the voice:', e.message); });
      mine.voice = voice; mine.band = parts.instrumental;
    }
  }
  make(mine, my);
}

// From the sound to the karaoke: the voice out, then the words, each only if it isn't there yet.
const WORDS_MARK = 'karaoke-maker.finding-words';
const markWords = (on) => { try { if (on) localStorage.setItem(WORDS_MARK, '1'); else localStorage.removeItem(WORDS_MARK); } catch { /* private window */ } };
let skipOnce = false;    // the page was closed while it found the words last time: not by itself now
let finding = false;     // a page closed while it was out of sight doesn't count
document.addEventListener('visibilitychange', () => { if (finding) markWords(!document.hidden); });
window.addEventListener('pagehide', () => markWords(false));

async function make(mine, my) {
  if (mine.seconds < MIN_SECONDS) { startError('tooShort'); return; }
  if (mine.seconds > MAX_SECONDS + 5) { startError('tooLong', { max: MAX_SECONDS / 60 }); return; }
  if (isSilent(soundLevel(mine.buffer.getChannelData(0)))) { startError(mine.video ? 'silentVideo' : 'silentFile'); return; }
  if (!mine.vocals && !canSplit()) { startError('tooOld'); return; }
  song = mine;
  const both = !mine.vocals && !mine.words.length && canHearWords() && !skipOnce, signal = stopWork.signal;
  if (!mine.vocals) {
    const say = () => t(both ? 'stepVoice' : 'onlyVoice'), began = performance.now();
    let from = began;
    wait.sound(mine.buffer);
    setBusy(() => t('starting'), { paste: both });
    try {
      const { vocals, instrumental } = await splitSong(mine.buffer, {
        signal,
        onDownload(p) { if (my === job && p < 1 && performance.now() - began > 300) { wait.say(() => t('downloadFirst'), () => t('loadingWhy')); wait.progress(p); } if (p >= 1) from = performance.now(); },
        onStart() { if (my === job) { wait.say(say, () => t('keepOpen')); wait.progress(0); } },
        onProgress(p) {
          if (my !== job) return;
          const took = (performance.now() - from) / 1000;
          wait.say(say, () => t(took > 15 && took > p * mine.seconds ? 'slowHere' : 'keepOpen'));
          wait.progress(p);
        },
      });
      mine.vocals = vocals; mine.band = instrumental;
    } catch (e) {
      if (my !== job) return;
      console.error(e);
      startError(e.message === 'download' ? 'splitOffline' : 'noVoiceOut');
      return;
    }
    if (my !== job) return;
  }
  player.setParts([{ id: 'song', buffer: mine.buffer, whole: true }, { id: 'band', buffer: mine.band, limit: true }, { id: 'voice', buffer: mine.vocals, voice: true }]);
  setVoice(0); setKey(mine.shift);
  if (!mine.words.length && !skipOnce) await findWords(my); else openStage(my);
  skipOnce = false;
}

// The bigger model wants more memory than phones and tablets give a page.
const canBig = canHearWords() && !matchMedia('(pointer: coarse)').matches && !(navigator.deviceMemory < 4);
const model = () => (canBig && settings.bigWords ? 'big' : 'usual');
// How many words are wrong, measured on songs with known words (shared/vendor/whisper/README.md).
const wrongShare = (big, lang) => ({ en: ['shareThird', 'shareQuarter'], es: ['shareThird', 'shareQuarter'], it: ['shareHalf', 'shareThird'] }[lang] || ['shareMany', 'shareMany'])[big ? 1 : 0];
const onVoice = (lines, lang) => (song.sound ? fitWords(lines, song.sound.attacks, lang) : lines);

// again: the song is on the stage already, and its words are asked for from there.
async function findWords(my, { again = false } = {}) {
  const mine = song, { signal } = stopWork, big = model();
  const say = () => t(again || !readFirst ? 'onlyWords' : 'stepWords'), readFirst = !mine.voice;
  if (!canHearWords()) { mine.noWords = 'noWordsFailed'; await finish(my); return; }
  wait.sound(mine.vocals);
  setBusy(() => t('starting'), { paste: true, skip: true });
  if (document.activeElement === document.body) $('cancel-btn').focus({ preventScroll: true });
  finding = true;
  markWords(!document.hidden);
  try {
    const began = performance.now();
    let downloading = false;
    const { lines, lang, sound } = await hearWords(mine.vocals, {
      model: big, signal,
      onDownload(p) { if (my !== job) return; downloading = p < 1 && performance.now() - began > 400; if (downloading) { wait.say(() => t('downloadFirst'), () => t('loadingWhy')); wait.progress(p); } },
      onProgress(p) { if (my !== job || downloading) return; wait.say(say, () => t('keepOpen')); wait.progress(p); },
    });
    if (my !== job) return;
    mine.sound = sound;
    if (lines.length) {
      lines.forEach((l) => l.words.forEach((w) => { w.known = true; }));
      const found = withoutHeadings(onVoice(lines, lang));
      if (again) remember();
      mine.words = mine.heardWords = found; mine.heardModel = big; mine.wordsLang = lang; mine.noWords = null;
      mine.note = () => tf('heardNote', { share: t(wrongShare(big === 'big', lang)) });
      if (again) mine.changed = true;
    } else if (!mine.words.length) mine.noWords = 'noWordsFound';
  } catch (e) {
    if (my !== job) return;
    console.error(e);
    if (!mine.words.length) mine.noWords = e.message === 'download' ? 'splitOffline' : 'noWordsFailed';
  } finally { if (my === job) { finding = false; markWords(false); } }
  await finish(my);
}
// Words given while waiting go in now. Someone still typing them isn't taken away from them.
async function finish(my) {
  if (document.activeElement === $('wait-words')) {
    wait.say(() => t('readyTitle')); wait.progress(1, '');
    waitTitle.done(t);
    $('skip-btn').hidden = true; $('go-btn').hidden = false;
    await new Promise((go) => { $('go-btn').onclick = go; });
    if (my !== job) return;
  }
  const text = $('wait-words').value;
  if (text.trim()) await putWords(text, my);
  openStage(my);
}
$('skip-btn').addEventListener('click', () => {
  const my = ++job;
  stopWork.abort(); stopWork = new AbortController();
  finding = false; markWords(false);
  song.noWords = song.words.length ? null : 'noWords';
  openStage(my);
});

// The person's words, laid on what was heard; then the model reads them along with the
// voice, so the ones it had misheard stand where they are sung too.
async function putWords(text, my) {
  const mine = song, lang = guessLang(text) || mine.wordsLang || settings.lang;
  // Nobody knows when they are sung: they don't go in, and stay in the box to try again.
  const refuse = () => { $('paste-words').value = text; };
  if (!hasTimes(mine.words, mine.heardWords)) { mine.noWords = 'noPlace'; refuse(); return; }
  const lines = withoutHeadings(onVoice(matchText(text, allTimes(mine.words, mine.heardWords), { seconds: mine.seconds, from: 0, lang, voice: mine.sound && mine.sound.on }), lang));
  if (!lines.length) return;
  const share = knownShare(lines);
  if (share < OTHER_SONG) { mine.note = () => t('otherNote'); mine.noWords = 'noPlace'; refuse(); return; }
  let placed = null;
  if (mine.sound && share <= ALL_HEARD) {
    setBusy(() => t('placing'), { progress: 0 });
    try { placed = await placeWords(lines, mine.sound, { signal: stopWork.signal, onProgress: (p) => { if (my === job) wait.progress(p); } }); } catch (e) { if (e.message !== 'cancelled') console.warn('placing the words:', e.message); }   // they stay about where they are sung
    if (my !== job) return;
  }
  remember();
  mine.words = placed ? withoutHeadings(onVoice(keepPace(placed, lines, lang, mine.sound.on), lang)) : lines;
  mine.wordsLang = lang; mine.noWords = null; mine.changed = true;
  mine.note = share < ROUGH ? () => t('poorNote') : null;
  if (share >= ROUGH && mine.heardWords) toldNext = () => tf('matched', { p: Math.round(share * 100) });
}
let toldNext = null;

function openStage(my) {
  if (my !== job || !song) return;
  stopWork = null;
  if (!song.staged) song.history = [];
  song.staged = true;
  const ask = modals.current() === leaveModal;
  show('stage');
  showSong();
  waitTitle.done(t);
  tell(toldNext ? toldNext() : t('ready'), !toldNext);
  toldNext = null;
  if (!modals.current() && !ask) (rows.length || !$('empty').contains(document.activeElement) ? playBtn : $('empty-paste')).focus({ preventScroll: true });
}

// --- A YOUTUBE VIDEO (computers) ---
// It plays in the page and is heard from this same tab. It starts when the tab is really being
// heard, and only the song is recorded: ads, loading and pauses are left out (shared/video-song.js).
const yt = createYouTube($('yt-frame'), { onLength: () => showYtHow() });
$('yt-form').hidden = !canListenToTab();
$('youtube-tip').hidden = canListenToTab();
$('yt-input').addEventListener('input', () => {
  if (!$('yt-input').hasAttribute('aria-invalid')) return;
  $('yt-input').removeAttribute('aria-invalid');
  hideProblem($('start-error'));
});
$('yt-form').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!yt.load($('yt-input').value)) {
    showProblem($('start-error'), () => t('ytBad'));
    $('yt-input').setAttribute('aria-invalid', 'true');
    $('yt-input').setAttribute('aria-describedby', 'start-error');
    $('yt-input').focus(); $('yt-input').select();
    return;
  }
  hideProblem($('start-error'));
  $('yt-view').hidden = false;
  $('yt-find').focus();
});
$('yt-find').addEventListener('click', () => listenToVideo(Math.min(MAX_SECONDS, yt.duration > 0 ? Math.ceil(yt.duration) + 2 : MAX_SECONDS)));
$('yt-close').addEventListener('click', () => { yt.close(); $('yt-view').hidden = true; $('yt-input').value = ''; if (listener) cancelWork(); });
$('stop-early-btn').addEventListener('click', () => { if (listener) listener.stop(); });
// Heard by the tool, not by you: the browser keeps this tab out of the speakers.
$('yt-silent-row').hidden = !canListenSilently();
const showYtSilent = () => $('yt-silent').setAttribute('aria-checked', String(settings.ytSilent));
$('yt-silent').addEventListener('click', () => { settings.ytSilent = !settings.ytSilent; showYtSilent(); save(); });
function showYtHow() {
  $('yt-whole-hint').textContent = yt.duration > 0 && yt.duration <= MAX_SECONDS ? tf('ytHowLong', { time: formatTime(yt.duration) }) : t('ytHow');
}
async function listenToVideo(total) {
  dropSong();
  const my = startWork(yt.title || t('sourceYoutube'));
  let tip = () => t('ytBusyTip');
  setBusy(() => t('hearing'), { progress: 0, tip, live: true });
  const count = (s) => wait.progress(s / total, `${formatTime(s)} / ${formatTime(total)}`);
  count(0);
  yt.unfollow();
  const tells = (state) => wait.say(() => t({ away: 'ytWaiting', muted: 'ytMuted' }[state] || 'hearing'), state ? () => t({ away: 'ytAdTip', muted: 'ytMutedTip', quiet: 'ytQuietTip' }[state]) : tip);
  const mine = listener = listen('tab', {
    seconds: total, currentTab: true, silent: settings.ytSilent && canListenSilently(), hold: true,
    onStart({ silent }) {
      if (my !== job) return;
      tip = () => t(silent ? 'ytSilentTip' : 'ytBusyTip');
      tells(null);
      yt.follow({ listener: mine, from: 0, silent, onState: tells, alive: () => listener === mine });
    },
    onStop: () => yt.command('pauseVideo'),
    onLevel: wait.level,
    onTime(s) { if (my !== job) return; count(s); $('stop-early-btn').disabled = s < EARLY_STOP; },
  });
  show('busy');
  let buffer, recording;
  try { buffer = await mine.done; recording = mine.recording; } catch (e) {
    if (my !== job) return;
    listener = null;
    yt.command('pauseVideo');
    const reason = e && e.message;
    if (reason === 'cancelled') { cancelWork(); return; }
    startError({ denied: 'tabDenied', 'no-audio': 'tabNoAudio', unsupported: 'unsupported', 'too-short': 'heardTooLittle' }[reason] || 'failed');
    return;
  }
  if (my !== job) return;
  listener = null;
  yt.command('pauseVideo');
  show('busy');
  const title = yt.title || t('sourceYoutube');
  nameWait(title);
  make(newSong({ title, words: [], video: true }, buffer, recording), my);
}

// --- THE WORDS ON THE STAGE ---
let rows = [], rowEls = [], wordEls = [], shown = -2, following = true;
const esc = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function showSong() {
  rows = sungRows(song.words);
  $('song-name').textContent = $('song-name').title = song.title;
  const none = !rows.length;
  linesEl.hidden = none; $('empty').hidden = !none; $('fix-btn').hidden = none;
  $('empty-why').textContent = t(song.noWords || 'noWords');
  $('empty-find').hidden = !canHearWords();
  playBtn.classList.toggle('btn-primary', !none);   // one bright button: without words, the one that brings them
  const button = (what, say) => `<button type="button" class="btn small-btn" data-${what}>${esc(t(say))}</button>`;
  linesEl.innerHTML = (song.note ? `<div class="notice"><p>${esc(song.note())}</p><div class="notice-actions">${canBetter() ? button('better', 'findAgain') : ''}${button('paste', 'pasteAll')}</div></div>` : '') + rows.map((r, i) => {
    const waits = r.start - (i ? rows[i - 1].end : 0) >= 4 ? '<span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>' : '';
    return `<button type="button" class="sing-line" data-r="${i}">${waits}${r.words.map((w) => `<span class="w" data-text="${esc(w.text)}">${esc(w.text)}</span>`).join(' ')}</button>`;
  }).join('');
  rowEls = [...linesEl.querySelectorAll('.sing-line')];
  wordEls = rowEls.map((el) => [...el.querySelectorAll('.w')]);
  shown = -2; following = true;
  placeFind();
  updatePosition();
}
// The line being sung stays about a third down, the next ones under it. Whoever scrolls it out of
// sight is looking ahead: the words stay there until Play, a jump, or "Follow the song".
function glide(smooth) {
  const el = rowEls[shown];
  if (el) linesEl.scrollTo({ top: el.offsetTop - linesEl.clientHeight * 0.3 + (el.querySelector('.dots') ? 24 : 0), behavior: smooth && !reduced() ? 'smooth' : 'auto' });
}
function inSight(el) {
  const a = el.getBoundingClientRect(), b = linesEl.getBoundingClientRect();
  return a.top >= b.top && a.bottom <= b.bottom;
}
function paint(time) {
  if (view !== 'stage' || !rows.length) return;
  const { row, dots } = stageAt(rows, time);
  if (row !== shown) {
    const from = shown, before = rowEls[shown];
    if (before) before.removeAttribute('aria-current');
    if (before && !following && inSight(before)) following = true;   // scrolled only a little
    shown = row;
    rowEls.forEach((el, i) => { el.classList.toggle('now', i === row); el.classList.toggle('past', i < row); });
    rowEls[row].setAttribute('aria-current', 'true');
    // At the start, what is said over the words stays in sight.
    if (following && !(from === -2 && row === 0 && !playing)) glide(from !== -2);
    showFollow();
  }
  if (rowEls[row].dataset.dots !== String(dots)) rowEls[row].dataset.dots = dots;
  rows[row].words.forEach((w, k) => {
    const lit = `${Math.round(litPart(w, time, song.wordsLang) * 1000) / 10}%`, el = wordEls[row][k];
    if (el.lit !== lit) { el.lit = lit; el.style.setProperty('--lit', lit); }
  });
}
function showFollow() {
  const btn = $('follow-btn'), had = document.activeElement === btn;
  btn.hidden = !(playing && !following && rows.length);
  if (had && btn.hidden) playBtn.focus({ preventScroll: true });
}
function look() { if (playing && following) { following = false; showFollow(); } }
for (const ev of ['wheel', 'touchmove']) linesEl.addEventListener(ev, look, { passive: true });
linesEl.addEventListener('keydown', (e) => { if (['PageUp', 'PageDown', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) look(); });
$('follow-btn').addEventListener('click', () => { following = true; glide(true); showFollow(); });
linesEl.addEventListener('click', (e) => { if (e.target.closest('[data-better]')) { findBetter(); return; } const paste = e.target.closest('[data-paste]'); if (paste) { askPaste(paste); return; } const el = e.target.closest('.sing-line'); if (el) goTo(lineFrom(rows, Number(el.dataset.r))); });
new ResizeObserver(() => { if (following && shown > 0) glide(false); }).observe(linesEl);
function step(dir) {
  if (rows.length) goTo(lineFrom(rows, Math.max(0, Math.min(rows.length - 1, stageAt(rows, now()).row + dir))));
}

// --- PLAYING ---
const player = createSongPlayer();
let playing = false, position = 0, frame = 0, ticker = 0, hearing = null; // hearing: { row, to }, one line alone while fixing
const now = () => (playing && song ? Math.min(song.seconds, player.time()) : position);
async function play() {
  if (!song) return;
  if (position >= song.seconds - 0.05) position = 0;
  playing = true;
  if (!hearing) { following = true; if (shown >= 0 && (position > 0 || !inSight(rowEls[shown]))) glide(true); }
  showPlaying();
  const ready = player.play(position);
  cancelAnimationFrame(frame);
  const draw = () => { if (!playing) return; if (!hearing) paint(now()); frame = requestAnimationFrame(draw); };
  frame = requestAnimationFrame(draw);
  clearInterval(ticker);
  ticker = setInterval(() => {
    if (hearing && player.time() >= hearing.to) { stopPlaying(); return; }
    if (player.time() >= song.seconds) { stopPlaying(); position = song.seconds; }
    updatePosition();
  }, 50);
  try { await ready; } catch (e) { console.error(e); stopPlaying(); }
}
function stopPlaying() {
  if (!playing) return;
  position = now();
  playing = false;
  clearInterval(ticker); cancelAnimationFrame(frame);
  player.stop();
  if (hearing) { position = hearing.back; showHearing(hearing.row, false); hearing = null; setVoice(voice); }
  showPlaying();
  updatePosition();
}
const toggle = () => (playing ? stopPlaying() : play());
playBtn.addEventListener('click', toggle);
function goTo(seconds) {
  const was = playing;
  stopPlaying();
  position = Math.max(0, Math.min(song.seconds, seconds));
  following = true;
  updatePosition();
  if (was) play(); else showFollow();
}
const posHeld = songSlider(posSlider, { playing: () => playing, show: updatePosition, jump: (seconds) => { if (song) goTo(seconds); } });
function showPlaying() {
  playBtn.classList.toggle('playing', playing);
  playBtn.setAttribute('aria-pressed', String(playing));
  $('play-label').textContent = t(playing ? 'pause' : 'play');
  $('play-label').dataset.other = t(playing ? 'play' : 'pause');
  showFollow();
  stayAwake();
}
function updatePosition() {
  if (!song || view !== 'stage') return;
  const at = posHeld() ? Number(posSlider.value) : now();   // a held handle shows its own place
  paint(now());
  if (!posHeld()) { posSlider.max = song.seconds.toFixed(1); posSlider.value = at.toFixed(1); }
  posSlider.style.setProperty('--fill', `calc(12px + (100% - 24px) * ${at / song.seconds})`);
  $('times').textContent = `${formatTime(at)} / ${formatTime(song.seconds)}`;
  posSlider.setAttribute('aria-valuetext', $('times').textContent);
}
let voice = 0;
function setVoice(n) {
  voice = n;
  const el = $('voice-level');
  el.value = n;
  el.style.setProperty('--fill', `calc(12px + (100% - 24px) * ${n / 100})`);
  el.setAttribute('aria-valuetext', `${n}%`);
  $('voice-now').textContent = `${n}%`;
  if (!hearing) player.setLevel('voice', n / 100);
}
$('voice-level').addEventListener('input', (e) => setVoice(Number(e.target.value)));

// The key, in half steps from the song's own, to fit the singer's voice.
function showKey() {
  const n = song ? song.shift : 0;
  $('key-now').textContent = n ? `${n > 0 ? '+' : '−'}${Math.abs(n)}` : '0';
  $('key-down').disabled = n <= -SHIFT_MAX; $('key-up').disabled = n >= SHIFT_MAX;
}
function setKey(n) {
  song.shift = n;
  showKey();
  player.setSemitones(n).catch((e) => console.error(e));
}
const moveKey = (by) => { if (song && Math.abs(song.shift + by) <= SHIFT_MAX) setKey(song.shift + by); };
$('key-down').addEventListener('click', () => moveKey(-1));
$('key-up').addEventListener('click', () => moveKey(1));

// --- FULL SCREEN: only the words and the player ---
const root = document.documentElement;
$('full-btn').hidden = !(document.fullscreenEnabled && root.requestFullscreen);
function fullScreen(on) {
  if (on === !!document.fullscreenElement || $('full-btn').hidden) return;
  (on ? root.requestFullscreen({ navigationUI: 'hide' }) : document.exitFullscreen()).catch(() => {});
}
function showFull() {
  const on = !!document.fullscreenElement;
  document.body.classList.toggle('full', on);
  $('full-btn').setAttribute('aria-pressed', String(on));
  $('full-btn').setAttribute('aria-label', t(on ? 'fullOff' : 'fullOn'));
  $('full-btn').title = t(on ? 'fullOff' : 'fullOn');
}
document.addEventListener('fullscreenchange', showFull);
$('full-btn').addEventListener('click', () => fullScreen(!document.fullscreenElement));

// --- FIXING THE WORDS ---
// Each line is a text. What is typed goes into the song when the line is left, so one Undo
// takes back one line. A line's place in the list is its place in song.words.
const HEAR = '<svg class="play-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" fill="currentColor"/></svg><svg class="pause-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/></svg>';
const lineText = (line) => line.words.map((w) => w.text).join(' ');
const place = (el) => [...fixList.children].indexOf(el.closest('li'));
const fieldAt = (l) => fixList.children[l] && fixList.children[l].querySelector('textarea');
function remember() { if (song.words.length) song.history = [...song.history, { words: song.words, note: song.note, lang: song.wordsLang }].slice(-100); }
function newRow(line) {
  const li = document.createElement('li');
  li.innerHTML = `<button type="button" class="btn icon-btn hear" aria-pressed="false">${HEAR}</button><textarea rows="1" spellcheck="false" autocomplete="off" enterkeyhint="enter"></textarea>`;
  li.lastElementChild.value = lineText(line);
  return li;
}
function tidyRows() {
  [...fixList.children].forEach((li, i) => {
    li.classList.toggle('unsung', song.words[i].words.every((w) => w.unsung));
    li.firstElementChild.setAttribute('aria-label', t(li.classList.contains('on') ? 'stopLine' : 'hearLine'));
    li.lastElementChild.setAttribute('aria-label', tf('lineAria', { n: i + 1 }));
  });
  $('undo-btn').disabled = !song.history.length;
  $('better-btn').hidden = !canBetter();
  placeFind();
}
// A field taken out of the page while it has the focus says that it was left: what is in it was already dealt with.
let redrawing = false;
function redraw(change) { redrawing = true; try { change(); } finally { redrawing = false; } }
function grow(el) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`; }
function drawFix() {
  redraw(() => fixList.replaceChildren(...song.words.map(newRow)));
  tidyRows();
  fixList.querySelectorAll('textarea').forEach(grow);
}
new ResizeObserver(() => { if (view === 'fix') fixList.querySelectorAll('textarea').forEach(grow); }).observe(fixList);
function change(words) {
  if (words === song.words) return false;
  remember();
  song.words = words; song.changed = true;
  return true;
}
// What is in the box becomes the line, or its lines. True when the list changed shape.
function commit(el) {
  const l = place(el);
  if (l < 0) return false;
  const parts = el.value.split('\n').map((x) => x.trim()).filter(Boolean), lang = guessLang(linesText(song.words)) || song.wordsLang || settings.lang;
  let words = setLine(song.words, l, parts.join(' '), lang), at = 0;
  if (!parts.length) {
    change(words);
    redraw(() => el.closest('li').remove());
    if (!song.words.length) { song.noWords = 'noWords'; closeFix(); return true; }
    tidyRows();
    return true;
  }
  const cuts = parts.map((x) => (at += x.split(/\s+/).length)).slice(0, -1);
  for (const k of cuts.reverse()) words = splitLine(words, l, k);
  change(words);
  el.value = lineText(song.words[l]);
  const more = song.words.slice(l + 1, l + parts.length).map(newRow);
  el.closest('li').after(...more);
  [el, ...more.map((li) => li.lastElementChild)].forEach(grow);
  tidyRows();
  return more.length > 0;
}
fixList.addEventListener('input', (e) => {
  const el = e.target;
  // Enter on a phone's keyboard, or several lines pasted.
  if (el.value.includes('\n')) { const l = place(el), n = song.words.length; commit(el); caret(fieldAt(l + song.words.length - n), 0); } else grow(el);
});
function caret(el, at) { if (el) { el.focus(); el.setSelectionRange(at, at); } }
fixList.addEventListener('keydown', (e) => {
  const el = e.target;
  if (el.tagName !== 'TEXTAREA' || e.isComposing) return;
  const at = el.selectionStart, alone = at === el.selectionEnd, l = place(el);
  if (e.key === 'Enter') {
    e.preventDefault();
    const before = el.value.slice(0, at).trim(), after = el.value.slice(el.selectionEnd).trim();
    if (before && after) { el.value = `${before}\n${after}`; commit(el); caret(fieldAt(l + 1), 0); } else if (before) caret(fieldAt(l + 1), 0);
  } else if (e.key === 'Backspace' && alone && at === 0 && l > 0 && el.value.trim()) {
    e.preventDefault();
    commit(el);
    const end = lineText(song.words[l - 1]).length + 1;
    change(joinLine(song.words, l));
    redraw(() => el.closest('li').remove());
    const to = fieldAt(l - 1);
    to.value = lineText(song.words[l - 1]);
    grow(to); tidyRows(); caret(to, end);
  } else if ((e.key === 'ArrowDown' && at === el.value.length) || (e.key === 'ArrowUp' && at === 0)) {
    const to = fieldAt(l + (e.key === 'ArrowDown' ? 1 : -1));
    if (to && alone) { e.preventDefault(); caret(to, e.key === 'ArrowDown' ? 0 : to.value.length); }
  }
});
// An emptied line goes away a moment after it is left, so nothing moves under the finger that left it.
fixList.addEventListener('focusout', (e) => {
  const el = e.target;
  if (el.tagName !== 'TEXTAREA' || redrawing) return;
  if (el.value.trim()) commit(el); else setTimeout(() => { if (view === 'fix' && el.isConnected && document.activeElement !== el && !el.value.trim()) commit(el); }, 350);
});
const commitAll = () => { for (const el of fixList.querySelectorAll('textarea')) if (view === 'fix' && el.isConnected && el.value !== lineText(song.words[place(el)])) commit(el); };
function openFix() {
  stopPlaying();
  const l = rows.length ? rows[Math.max(0, stageAt(rows, position).row)].line : 0;
  show('fix');
  drawFix();
  const li = fixList.children[l];
  window.scrollTo(0, 0);
  if (li && l > 2) window.scrollBy(0, li.getBoundingClientRect().top - innerHeight * 0.35);
  $('fix-done').focus({ preventScroll: true });
}
function closeFix() {
  stopPlaying();
  if (view === 'fix') { commitAll(); if (view !== 'fix') return; }
  show('stage');
  window.scrollTo(0, 0);
  if (song.changed) song.note = null;
  showSong();
  (rows.length ? $('fix-btn') : $('empty-paste')).focus({ preventScroll: true });
}
function undo() {
  commitAll();
  const last = song.history[song.history.length - 1];
  if (!last || view !== 'fix') return;
  stopPlaying();
  song.history = song.history.slice(0, -1);
  Object.assign(song, { words: last.words, note: last.note, wordsLang: last.lang, changed: true });
  const l = place(document.activeElement), y = scrollY;
  drawFix();
  window.scrollTo(0, y);
  if (l >= 0) { const el = fieldAt(Math.min(l, song.words.length - 1)); caret(el, el.value.length); } else if ($('undo-btn').disabled) $('fix-done').focus({ preventScroll: true });
}
$('fix-btn').addEventListener('click', openFix);
$('fix-done').addEventListener('click', closeFix);
$('undo-btn').addEventListener('click', undo);
// One line alone, with the voice whatever its volume is.
function showHearing(li, on) {
  li.classList.toggle('on', on);
  li.firstElementChild.setAttribute('aria-pressed', String(on));
  li.firstElementChild.setAttribute('aria-label', t(on ? 'stopLine' : 'hearLine'));
}
fixList.addEventListener('click', (e) => {
  const btn = e.target.closest('.hear');
  if (!btn) return;
  const li = btn.closest('li'), same = hearing && hearing.row === li;
  stopPlaying();
  if (same) return;
  commitAll();
  const l = place(btn);
  if (l < 0) return;
  const [from, to] = playSpan(song.words[l], song.seconds);
  hearing = { row: li, to, back: position };
  player.setLevel('voice', 1);
  position = from;
  showHearing(li, true);
  play();
});

// The way to the right words (AZLyrics' own search) is one row, and it goes where it is wanted: in
// the paste window, over the lines being fixed, under what is said about the words heard, or
// where there are none. Its window takes the place of the paste window, which then comes back.
let pasteAfter = null;
const findRow = $('find-words');
const find = createFindWords(findRow, {
  t, tf, close: () => modals.hideAll(),
  open(box, opener) {
    stopPlaying();
    const back = modals.current() === pasteModal ? pasteOpener : null;
    modals.open(box, opener);
    pasteAfter = back;
  },
});
function placeFind() {
  const row = findRow, notice = linesEl.querySelector('.notice');
  const put = (next, inside) => { if (inside ? row.parentElement !== inside : row.nextElementSibling !== next) { if (inside) inside.append(row); else next.before(row); } };
  if (song && pasteModal.style.display === 'flex') put($('paste-words'));
  else if (song && view === 'fix' && song.heardWords) put(fixList);
  else if (song && view === 'stage' && !rows.length) put(null, $('empty'));
  else if (song && view === 'stage' && notice) put(null, notice);
  else { find.hide(); return; }
  find.show(song, song.title === t('sourceYoutube') ? '' : song.title);
}

// All the words at once, from the stage or from the fixing.
let pasteOpener = null;
function askPaste(opener) {
  stopPlaying();
  if (view === 'fix') commitAll();
  $('paste-go').disabled = !$('paste-words').value.trim();
  pasteOpener = opener;
  modals.open(pasteModal, opener);
  placeFind();
  $('paste-words').focus({ preventScroll: true });
}
for (const id of ['paste-btn', 'empty-paste']) $(id).addEventListener('click', (e) => askPaste(e.currentTarget));
$('paste-words').addEventListener('input', () => { $('paste-go').disabled = !$('paste-words').value.trim(); });
$('paste-go').addEventListener('click', async () => {
  const text = $('paste-words').value;
  modals.hideAll(false);
  const my = startWork(song.title);
  wait.sound(song.vocals);
  // The voice hasn't been heard yet: first that, then they go in.
  if (!hasTimes(song.words, song.heardWords) && canHearWords()) { $('paste-words').value = ''; $('wait-words').value = text; position = 0; show('busy'); findWords(my, { again: true }); return; }
  setBusy(() => t('placing'));
  show('busy');
  $('paste-words').value = '';
  await putWords(text, my);
  if (my === job) { position = 0; openStage(my); }
});
function findAgain() {
  stopPlaying();
  if (view === 'fix') commitAll();
  const my = startWork(song.title);
  show('busy');
  findWords(my, { again: true });
}
$('empty-find').addEventListener('click', findAgain);
const canBetter = () => canBig && song.heardModel === 'usual';
function findBetter() { settings.bigWords = true; save(); showBig(); findAgain(); }
$('better-btn').addEventListener('click', findBetter);
function showBig() { $('big-row').hidden = !canBig; $('big-switch').setAttribute('aria-checked', String(settings.bigWords)); }
$('big-switch').addEventListener('click', () => { settings.bigWords = !settings.bigWords; save(); showBig(); });

// --- SAVING ---
let tellTimer = 0;
// quiet: only for screen readers, when the screen says it already.
function tell(text, quiet = false) {
  clearTimeout(tellTimer);
  $('told').classList.toggle('quiet', quiet);
  $('told').textContent = text;
  if (text) tellTimer = setTimeout(() => { $('told').textContent = ''; }, 6000);
}
function download(blob, name) {
  const a = document.createElement('a'), url = URL.createObjectURL(blob);
  a.href = url; a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
// True once the file has been handed to the browser.
async function saveSong() {
  const mine = song;
  if (mine.saving) return false;
  mine.saving = true;
  tell(tf('savingSong', { p: 0 }));
  try {
    if (!mine.voice) mine.voice = await packVoice(mine.vocals, { signal: mine.stop.signal, onProgress: (p) => { if (song === mine) tell(tf('savingSong', { p: Math.floor(p * 10) * 10 })); } });
    if (song !== mine) return false;
    const data = { ...songFile(mine), audioType: mine.source.type, voice: { gain: mine.voice.gain, rate: mine.voice.rate } };
    download(projectBlob({ kind: KIND, data }, mine.source, mine.voice.blob), `${(mine.title.trim() || t('title')).replace(/[\\/:*?"<>|]+/g, ' ').trim()}.omt`);
    mine.changed = false;
    tell(t('savedSong'));
    return true;
  } catch (e) {
    if (e.message !== 'cancelled') { console.error(e); tell(''); passingProblem($('song-error'), () => t('saveFailed')); }
    return false;
  } finally { mine.saving = false; }
}
$('save-btn').addEventListener('click', saveSong);

// --- LEAVING: fixes that are nowhere else, or a minute of reading, ask first ---
let leaveFor = null, leaveGoal = 'anotherSong', leaveTurn = 0, askingRead = false, going = false;
const longRead = () => view === 'busy' && performance.now() - readStarted >= 60000;
const unsaved = () => !!song && song.changed;
function askReading(go, opener) {
  leaveFor = go;
  leaveTurn++;
  leaveStep('reading');
  askingRead = true;
  modals.open(leaveModal, opener);
  $('leave-stay').focus();   // Enter twice on the house must not lose the reading
}
function endReadingAsk() {
  if (!askingRead) return;
  askingRead = false;
  if (modals.current() === leaveModal) modals.hideAll();
}
function leaving(go, opener, goal = 'anotherSong') {
  if (view === 'fix') commitAll();
  if (!unsaved()) { go(); return; }
  stopPlaying();
  leaveFor = go; leaveGoal = goal;
  leaveTurn++;
  leaveStep('ask');
  modals.open(leaveModal, opener);
}
// Saving never leaves by itself: nobody can tell whether the file arrived. The window then
// asks to look for it, and leaving becomes its main button. step: ask, saving, saved, reading.
function leaveStep(step) {
  const saved = step === 'saved', read = step === 'reading', saveBtn = $('leave-save'), go = $('leave-now');
  const say = (el, key) => { el.dataset.i18n = key; el.innerHTML = t(key); };
  say($('leave-title'), saved ? 'savedTitle' : 'leaveTitle');
  say($('leave-body'), saved ? 'savedBody' : read ? 'leaveReading' : 'leaveBody');
  say(saveBtn, saved ? 'saveAgain' : step === 'saving' ? 'saving' : 'saveSong');
  say(go, saved ? leaveGoal : read ? 'leaveAnyway' : 'leaveNow');
  askingRead = false;
  saveBtn.hidden = read;
  $('leave-stay').classList.toggle('btn-primary', read);
  saveBtn.toggleAttribute('aria-disabled', false);
  if (step === 'saving') saveBtn.setAttribute('aria-disabled', 'true');
  saveBtn.classList.toggle('btn-primary', !saved);
  go.classList.toggle('btn-primary', saved);
}
$('leave-save').addEventListener('click', async () => {
  if ($('leave-save').getAttribute('aria-disabled')) return;
  const turn = leaveTurn;
  leaveStep('saving');
  const done = await saveSong();
  if (turn === leaveTurn && modals.current() === leaveModal) leaveStep(done ? 'saved' : 'ask');
});
$('leave-stay').addEventListener('click', () => modals.hideAll());
$('leave-now').addEventListener('click', () => { if (song) song.changed = false; modals.hideAll(false); leaveFor(); });
document.querySelector('.home-btn').addEventListener('click', (e) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;   // a new tab: this page stays
  const opener = e.currentTarget, go = () => { going = true; goHome(opener); };
  e.preventDefault();
  if (longRead()) askReading(go, opener); else leaving(go, opener, 'goHome');
});
window.addEventListener('beforeunload', (e) => { if (!going && (unsaved() || longRead())) { e.preventDefault(); e.returnValue = ''; } });
window.addEventListener('pageshow', () => { going = false; });
$('again-btn').addEventListener('click', (e) => leaving(() => { dropSong(); show('start'); $('choose-btn').focus(); }, e.currentTarget));

// --- GIVING IT A SONG ---
const fileInput = $('file-input'), savedInput = $('saved-input');
$('choose-btn').addEventListener('click', () => { hideProblem($('start-error')); fileInput.click(); });
$('open-saved').addEventListener('click', () => { hideProblem($('start-error')); savedInput.click(); });
for (const input of [fileInput, savedInput]) input.addEventListener('change', () => { const f = input.files && input.files[0]; input.value = ''; openFile(f); });
songDrop({
  zone: $('drop-zone'), onStart: () => view === 'start', can: () => view !== 'busy' && !modals.current(),
  take: (file) => { if (view === 'start') openFile(file); else leaving(() => openFile(file)); },
});

// --- SETTINGS, ABOUT, HELP AND PATREON WINDOWS ---
const modals = createModalManager({
  modals: [settingsModal, aboutModal, helpModal, supportModal, leaveModal, pasteModal, find.window],
  onHidden(was) {
    placeFind();
    if (!was.includes(find.window) || !pasteAfter) return;
    const opener = pasteAfter;
    pasteAfter = null;
    queueMicrotask(() => { if (song && !modals.current()) askPaste(opener); });
  },
  escapeAction: (m) => (m === supportModal && support.locked() ? 'ignore' : 'hide'),
});
closeOnBackdrop(modals);
document.querySelectorAll('.modal-header .close-btn').forEach((b) => b.addEventListener('click', () => modals.hideAll()));
const support = createSupportPrompt({ dialog: supportModal, modals, t, isBusy: () => playing, isWorking: () => view === 'busy' });
$('settings-btn').addEventListener('click', (e) => modals.open(settingsModal, e.currentTarget));
aboutAndHelp(modals);

themeSelect.innerHTML = THEMES.map(([value, key]) => `<option value="${value}" data-i18n="${key}"></option>`).join('');
langSelect.innerHTML = LANGUAGES.map((l) => `<option value="${l}">${LANGUAGE_NAMES[l]}</option>`).join('');
themeSelect.addEventListener('change', () => { settings.theme = themeSelect.value; applyTheme(settings.theme); wait.redraw(); save(); saveLook({ theme: settings.theme }); });
langSelect.addEventListener('change', () => { settings.lang = langSelect.value; applyLanguage(); save(); saveLook({ lang: settings.lang }); });
watchLook((look) => {
  if (look.theme !== settings.theme) { settings.theme = themeSelect.value = look.theme; applyTheme(look.theme); wait.redraw(); setupCustomSelects(); }
  if (look.lang !== settings.lang) { settings.lang = langSelect.value = look.lang; applyLanguage(); }
});
function applyLanguage() {
  i18n.apply();
  retellProblem($('start-error')); retellProblem($('song-error'));
  $('wait-words').placeholder = $('paste-words').placeholder = t('pastePlaceholder');
  wait.redraw();
  showYtHow(); showFull(); showPlaying();
  if (song && view === 'stage') { showSong(); glide(false); }
  if (song && view === 'fix') tidyRows();
  setupCustomSelects();
}

// --- KEYBOARD: Space play/pause, ← → lines, − + the key, F full screen, O choose a file, Cmd/Ctrl+Z undo ---
let spaceHandled = false;
document.addEventListener('keydown', (e) => {
  const el = document.activeElement, typing = el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && el.type !== 'range'));
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z' && !e.defaultPrevented && !modals.current() && view === 'fix') {
    if (typing && el.value !== lineText(song.words[place(el)])) return;   // it takes back the typing first
    e.preventDefault(); undo(); return;
  }
  if (modals.current() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || typing || (el && el.closest('.custom-select'))) return;
  if (view === 'stage') {
    if (e.key === ' ') {
      if (spaceIsFor(playBtn)) return;
      e.preventDefault(); spaceHandled = true;
      if (!e.repeat) toggle();
      return;
    }
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !(el && el.type === 'range')) { e.preventDefault(); step(e.key === 'ArrowLeft' ? -1 : 1); return; }
    if (['-', '+', '='].includes(e.key)) { moveKey(e.key === '-' ? -1 : 1); return; }
    if ((e.key === 'f' || e.key === 'F') && !e.repeat) { fullScreen(!document.fullscreenElement); return; }
  }
  if ((e.key === 'o' || e.key === 'O') && view !== 'busy' && !e.repeat) leaving(() => { stopPlaying(); fileInput.click(); }, el);
});
document.addEventListener('keyup', (e) => { if (e.key === ' ' && spaceHandled) { e.preventDefault(); spaceHandled = false; } });

// --- START ---
applyTheme(settings.theme);
themeSelect.value = settings.theme;
langSelect.value = settings.lang;
showBig(); showYtSilent(); setVoice(0);
try { if (localStorage.getItem(WORDS_MARK)) { skipOnce = true; markWords(false); showProblem($('start-error'), () => t('crashed')); } } catch { /* private window */ }
applyLanguage();
startGlass();
show('start');
registerHubWorker();
