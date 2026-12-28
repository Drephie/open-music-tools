/* chord-finder/chord-finder.js: the Chord Finder (spec: specs/chord-finder.md).
 * The chords, the key and the beats are found by shared/song-reader.js (five
 * small models in workers, Essentia.js in another); the chord rules are
 * shared/chords.js. If the models can't be loaded
 * (offline the first time, an old browser), the chords come from Essentia's
 * notes over time instead (chords: true), and the page says so. The bars and
 * beats the chords are drawn in are worked out by shared/bars.js. The song plays
 * through ./player.js, in its own key or another, whole or as vocals and
 * instrumental (shared/stems.js takes them apart). The words are typed, pasted
 * or heard (shared/lyrics.js), and laid under the chords by ./words.js; ./pdf.js
 * makes the PDFs.
 * This file is the screen: giving it a song (a file, or a YouTube video heard
 * from this tab), the chord now and next, the chord sheet, fixing a chord,
 * playing the song (with the chords on a piano if wanted), settings and windows.
 * The song, its chords, its words and your fixes are never stored here: only the
 * settings are. A project file (shared/project.js, shared/project-file.js) has them all.
 */
import { projectBlob, isProject, readProject } from '../shared/project-file.js';
import { decodeFile, listen, canListenToTab, canListenSilently } from '../shared/analysis.js';
import { keyLabel, formatTime } from '../shared/analysis-rules.js';
import { readSongSound } from '../shared/song-reader.js';
import { canSplit, splitSong, splitIsHere, splitFiles, joinVoice } from '../shared/stems.js';
import { packVoice, unpackVoice, readVoiceInfo } from '../shared/voice-file.js';
import { fetchAhead } from '../shared/model-files.js';
import { canHearWords, hearWords, placeWords, wordFiles } from '../shared/lyrics.js';
import { CHORD_TYPES, chordName, setChord, setEverywhere, splitAt, joinNext, moveStart, roomFor, chordAt, chordNotes, moveChord, moveKey, keyAt } from '../shared/chords.js';
import { createSongPlayer } from './player.js';
import { layOut, beatAt, chordBeats, chartText } from '../shared/bars.js';
import { songData, readSong } from '../shared/project.js';
import { linesText, matchText, fitWords, keepPace, knownShare, allTimes, setWord, syllableTimes, layWords, songText, wordAt } from './words.js';
import { barsPdf, wordsPdf } from './pdf.js';
import { syllables, guessLang } from './syllables.js';
import { createSnake } from './snake.js';
import { recordSong } from '../shared/video-song.js';
import { midiToFreq } from '../shared/theory.js';
import { startAudio, createRack } from '../shared/sound.js';
import { LANGUAGES, mergeStrings, createI18n } from '../shared/ui/i18n.js';
import { HUB_STRINGS } from '../shared/ui/strings.js';
import { setupCustomSelects } from '../shared/ui/select.js';
import { createModalManager } from '../shared/ui/modal.js';
import { keepAwake } from '../shared/wake-lock.js';
import { accidentalHtml, prettyName, prettyChord, prettyChordHtml } from '../shared/ui/accidentals.js';
import { THEMES, LANGUAGE_NAMES, PATREON_URL, DESIGNER_URL, REPO_URL, loadSettings, saveSettings, applyTheme, aboutAndHelp, closeOnBackdrop, createSupportPrompt, loadLook, saveLook, watchLook, hubNames, watchNames, songSlider, songDrop, showProblem, hideProblem, retellProblem, spaceIsFor, tabbedTo, goHome, waitTitle } from '../shared/ui/page.js';
import { createSongWait } from '../shared/ui/song-wait.js';
import { startGlass } from '../shared/ui/glass.js';
import { registerHubWorker } from '../shared/offline.js';
import { pageSound, keepContext } from '../shared/audio-session.js';
import { CHORD_STRINGS } from './strings.js';

const $ = (id) => document.getElementById(id);
const SETTINGS_KEY = 'chord-finder.settings.v1';
const LISTEN_SECONDS = 30, WHOLE_SONG_MAX = 600, EARLY_STOP = 15;
const TYPE_KEYS = { maj: 'tMaj', min: 'tMin' }; // the other types read the same in every language: their suffix

pageSound({ isPlaying: () => playing || !!comparing || !!listener, stop: () => { if (playing) stopPlaying(); stopCompare(); } });

// --- SETTINGS (never the song, its chords or your fixes) ---
function readSettings() {
  const s = loadSettings(SETTINGS_KEY);
  return {
    sounds: typeof s.sounds === 'boolean' ? s.sounds : false,
    ytSilent: typeof s.ytSilent === 'boolean' ? s.ytSilent : false,
    chordSnakeBest: Number.isInteger(s.chordSnakeBest) && s.chordSnakeBest > 0 ? s.chordSnakeBest : 0,
    gameSound: typeof s.gameSound === 'boolean' ? s.gameSound : true,
    mixOpen: typeof s.mixOpen === 'boolean' ? s.mixOpen : true, // the key and the volumes are shown in the player
    levelsOpen: typeof s.levelsOpen === 'boolean' ? s.levelsOpen : false, // on a phone, the two volumes are shown under the key
    check: typeof s.check === 'boolean' ? s.check : false, // show which chords are less sure
    autoWords: s.autoWords !== false, // find the words of every new song, on the loading screen
    bigWords: typeof s.bigWords === 'boolean' ? s.bigWords : false, // hear the words with the bigger model
    names: s.names === 'solfege' ? 'solfege' : s.names === 'letters' ? 'letters' : null,
  };
}
const settings = readSettings();
Object.assign(settings, loadLook(loadSettings(SETTINGS_KEY)));
// Note names: the hub's choice, else this tool's own, else the language's (null: follows the language).
const langNames = () => (settings.lang === 'en' ? 'letters' : 'solfege');
if (settings.names === langNames()) settings.names = null;   // older versions saved the language's own names as if chosen
if (hubNames()) settings.names = hubNames();
const noteNames = () => settings.names || langNames();
const save = () => saveSettings(SETTINGS_KEY, settings);
const solfege = () => noteNames() === 'solfege';

const i18n = createI18n({
  strings: mergeStrings(HUB_STRINGS, CHORD_STRINGS),
  getLang: () => settings.lang,
  vars: { patreon: PATREON_URL, instagram: DESIGNER_URL, repo: REPO_URL },
});
const { t, tf } = i18n;

const views = { start: $('start-view'), busy: $('busy-view'), result: $('result-view') };
const playBtn = $('play-btn'), playLabel = $('play-label'), posSlider = $('pos-slider'), timesEl = $('times');
const soundsSwitch = $('sounds-switch'), sheetEl = $('sheet');
const themeSelect = $('theme-select'), langSelect = $('lang-select'), namesSeg = $('names-seg');
const settingsModal = $('settings-modal'), aboutModal = $('about-modal'), helpModal = $('help-modal'), supportModal = $('support-modal'), editModal = $('edit-modal'), leaveModal = $('leave-modal');

function show(view) {
  if (view !== 'busy') endReadingAsk();
  for (const [name, el] of Object.entries(views)) el.hidden = name !== view;
  $('yt-view').hidden = !ytId || view === 'result';
  $('yt-view').classList.toggle('listening', view === 'busy');
  if (view === 'result') ytCommand('pauseVideo');
  if (view !== 'result') stopPlaying();
  if (view === 'result') stillHere();
  keepAwake(wantsAwake());
  if (view !== 'busy') waitTitle(null);
  if (view === 'busy') snake.demo(); // once it can be measured
}

// --- THE SONG ---
// song: { title, buffer, seconds, key, chords, simple (read without the models),
//   keys: [{ time: 0, key }, ...key changes], shift (half steps the key is moved),
//   split: the vocals are out (two parts), vocals: their sound,
//   voice: { blob, gain, rate } their file for the project, once made (making: on its way), stop: ends what is still being done for this song,
//   view: 'bars' or 'words', words: the lines (words.js), rows: them laid under the chords, writing: their text is open, beats, per / speed / anchors (how you set the bars: bars.js), chart (the bars),
//   source: the sound file itself, for the project file; changed: something isn't in a project file yet,
//   heardWords, heardModel: what the tool found and with which model, sound: what it made of the voice (lyrics.js), to place other words,
//   chording: the chords are being changed (a tap opens one, over the words they can be dragged),
//   unread: its words were found by themselves and nobody has looked them over,
//   noWords: why none were found (a string's name), null when they were,
//   adding: the next tap says where a new chord starts,
//   editing: the words are being changed where they stand, history: [{ words, chords, fixed, anchors, keys }], fixed: Set of start times }
let song = null, job = 0, stopHearing = null, listener = null, busy = false;

const wait = createSongWait($('busy-wait'), { tool: () => t('title') });
const nameWait = (name) => { $('busy-song').textContent = $('busy-song').title = name; };
function setBusy(titleKey, { progress = null, tip = '', live = false } = {}) {
  if (live) wait.live(true); else wait.sound(null);
  wait.say(() => t(titleKey), tip);
  wait.progress(progress);
  $('mic-off').hidden = !live;
  $('cancel-btn').hidden = false;
  stage = ''; showStage();
  hush = live;
  $('game-sound').hidden = hush;
  $('stop-early-btn').hidden = !live;
  $('stop-early-btn').disabled = true;
}

function startError(key) {
  closeGame();
  // The song that was open is still there.
  if (song) { show('result'); showResult(); tell(t(key)); return; }
  showProblem($('start-error'), () => t(key));
  show('start');
}

// A line under the buttons, gone after a while.
let tellTimer = null;
function tell(text) {
  clearTimeout(tellTimer);
  $('copy-msg').textContent = text;
  if (text) tellTimer = setTimeout(() => { $('copy-msg').textContent = ''; }, 8000);
}

async function useBuffer(buffer, name, my, source) {
  nameWait(name);
  setBusy('loadingEngine', { progress: 0 });
  const reading = wait.reading(buffer, { download: () => t('downloadFirst'), why: () => t('loadingWhy'), listening: () => t('listening') });
  const mine = (f) => (...args) => { if (my === job) f(...args); };
  const stop = stopHearing = new AbortController();
  const fields = await readSongSound(buffer, {
    signal: stop.signal,
    onStage: mine(reading.onStage), onProgress: mine(reading.onProgress),
    onArrived: mine(loadAhead),
  });
  if (my !== job || !fields) return;
  stopHearing = null;
  dropSong();
  openSong({ ...fields, title: name, shift: 0, view: 'bars', words: [], per: null, speed: 1, anchors: [], fixed: new Set() }, buffer, source);
  position = 0; shownIndex = -2;
  busy = false;
  if (fields.reason) openResult(); else { if (settings.autoWords) wordsAhead(); songReady(); }
}
// What the vocals and the words need is fetched on this screen too, the first
// time, so nothing is left to wait for later. Without it the chords work just the same.
let ahead = null; // { p: 0..1, stop }, while it is on its way
async function loadAhead({ split = true, words = true } = {}) {
  if (ahead || (!split && !words) || !canSplit() || (navigator.connection && navigator.connection.saveData)) return;
  const mine = ahead = { p: 0, stop: new AbortController() };
  try { await fetchAhead([...(split ? await splitFiles() : []), ...(words ? wordFiles(wordsModel()) : [])], { signal: mine.stop.signal, onDownload: (p) => { mine.p = p; showStage(); } }); } catch (e) { console.warn('tools for later:', e.message); }
  if (ahead !== mine) return;
  ahead = null;
  if (stage === 'tools') songReady();
}
// The words are found here too, so they are there with the chords. A page that
// runs out of memory is closed by the browser without a word (phones): the mark
// is then still there the next time, and it isn't tried by itself again.
const WORDS_MARK = 'chord-finder.finding-words';
const markWords = (on) => { try { if (on) localStorage.setItem(WORDS_MARK, '1'); else localStorage.removeItem(WORDS_MARK); } catch { /* private window */ } };
let wordsAt = 0; // 0..1, while they are being found
async function wordsAhead() {
  if (!canHearWords() || (navigator.connection && navigator.connection.saveData)) return;
  wordsAt = 0;
  findingAhead = true;
  markWords(!document.hidden);
  await findWords({ ahead: true });
  if (!hearingWords) { findingAhead = false; markWords(false); }
  if (stage === 'tools') songReady();
}
// Closed while it was out of sight: that can be anything, so it doesn't count.
let findingAhead = false;
document.addEventListener('visibilitychange', () => { if (findingAhead) markWords(!document.hidden); });
window.addEventListener('pagehide', () => markWords(false));
// stage: '' while the chords are being found, 'tools' when they are and the rest
// is still being fetched, 'all' when there is nothing left to wait for.
let stage = '';
function showStage() {
  $('ready-btn').hidden = !stage || (stage === 'all' && snake.paused);
  if (!stage) return;
  $('cancel-btn').hidden = $('mic-off').hidden = true;
  $('ready-btn').textContent = t(stage === 'all' ? 'seeChords' : 'seeNow');
  $('ready-btn').classList.toggle('btn-primary', stage === 'all');
  // The song is read, so its wave stays lit; the number is how far the rest is.
  const p = ahead ? ahead.p : hearingWords ? wordsAt : 1;
  wait.progress(1, stage === 'all' ? '' : `${Math.floor(p * 100)}%`);
  wait.say(() => t(stage === 'all' ? 'chordsReady' : ahead || !hearingWords ? 'loadingMore' : 'findingWords'));
  if (stage === 'all') waitTitle.done(t);
}
function songReady() {
  if (!ahead && !hearingWords) { allReady(); return; }
  stage = 'tools'; showStage();
}
// The page goes on by itself, but never in the middle of a game: that stops
// where it is, so nothing is lost by looking up.
function allReady() {
  if (!snake.running) { openResult(); return; }
  stage = 'all';
  endReadingAsk();
  snake.pause(); showStage();
  keepAwake(wantsAwake());
  $('game-see').focus({ preventScroll: true });
}
// fields: a song just heard, or from a project file.
function openSong(fields, buffer, source) {
  song = { ...fields, buffer, source, split: false, vocals: null, band: null, voice: null, making: null, stop: new AbortController(), rows: [], writing: false, chart: null, history: [], changed: false };
  player.setParts([{ id: 'song', buffer }]);
  player.setSemitones(song.shift).catch((e) => console.error(e));
  wordsInput.value = ''; wordsNote('');
  levelsAsked = false;
  showOptions(false); showSave(false);
}
function openResult() {
  closeGame();
  songMix = window.innerWidth <= 600 && window.innerHeight <= 600 ? false : null;
  show('result'); // first, so the chart knows how wide it can be
  waitTitle.done(t);
  showResult();
  (playBtn.offsetParent ? playBtn : $('again-btn')).focus({ preventScroll: true });
}

// --- CHORD SNAKE WHILE YOU WAIT ---
// The chords to collect go round like a song's: four at a time, then another key.
const GAME_KEYS = [0, 7, 5, 2], GAME_ROUNDS = [[[0, 'maj'], [9, 'min'], [5, 'maj'], [7, 'maj']], [[0, 'maj'], [7, 'maj'], [9, 'min'], [5, 'maj']], [[9, 'min'], [5, 'maj'], [0, 'maj'], [7, 'maj']]];
let tour = 0, hush = false; // hush: a video's sound is being recorded, so the game is silent
const gameChords = new Map();
function gameChord(k) {
  const id = `${k} ${noteNames()}`;
  if (!gameChords.has(id)) {
    const round = (k >> 2) + tour, key = { tonic: GAME_KEYS[round % GAME_KEYS.length], mode: 'maj' }, [up, type] = GAME_ROUNDS[round % GAME_ROUNDS.length][k % 4], root = (key.tonic + up) % 12;
    const tones = chordNotes({ root, type, bass: null }).slice(1).map((m) => m + 12);
    gameChords.set(id, { name: prettyChord(chordName({ root, type, bass: null }, key, solfege()).text), midi: tones, notes: tones.map((m) => prettyName(chordName({ root: m % 12, type: 'maj', bass: null }, key, solfege()).text)) });
  }
  return gameChords.get(id);
}
let gameAudio = null;
function pluck(midi, after = 0, loud = 0.16, long = 0.9) {
  if (hush || !settings.gameSound || !gameAudio) return;
  const now = gameAudio.currentTime + 0.005 + after, f = midiToFreq(midi);
  for (const [times, level, ring] of [[1, 1, long], [2, 0.28, long * 0.5], [3.98, 0.1, 0.09]]) { // a small kalimba
    const osc = gameAudio.createOscillator(), gain = gameAudio.createGain();
    osc.frequency.value = f * times;
    gain.gain.setValueAtTime(0, now); gain.gain.linearRampToValueAtTime(loud * level, now + 0.004); gain.gain.exponentialRampToValueAtTime(0.0004, now + ring);
    osc.connect(gain).connect(gameAudio.destination);
    osc.start(now); osc.stop(now + ring + 0.02);
  }
}
const snake = createSnake($('game-canvas'), {
  best: settings.chordSnakeBest, area: $('game'), chordAt: gameChord,
  onEat: ({ note, chord, goal }) => {
    const { midi } = gameChord(goal);
    pluck(midi[note]);
    if (chord) [midi[0] - 12, ...midi].forEach((m, i) => pluck(m, 0.13 + i * 0.045, 0.11, 1.5));
  },
  onChange: ({ goal, got, score, chords, best, record, over, running, paused }) => {
    $('game').classList.toggle('on', running && !paused);
    $('game-play').hidden = running || over;
    $('game-end').hidden = !over || running;
    $('game-pause').hidden = !paused;
    $('game-why').hidden = stage === 'all'; // the title above says it
    $('game-see').hidden = stage !== 'all';
    $('goal-name').textContent = goal.name;
    $('goal-notes').innerHTML = goal.notes.map((n, i) => `<span class="goal-note${got[i] ? ' got' : ''}">${n}</span>`).join('');
    $('game-score').textContent = score; $('game-best').textContent = best;
    if (over) { $('game-result').textContent = tf('gameResult', { n: score, c: chords }); $('game-record').hidden = !record; pluck(43, 0, 0.14, 0.5); pluck(38, 0.12, 0.14, 0.7); }
    showStage();
    if (best !== settings.chordSnakeBest) { settings.chordSnakeBest = best; save(); }
  },
});
function playGame() {
  if (!hush && settings.gameSound) {
    try { gameAudio = gameAudio || keepContext(new AudioContext()); gameAudio.resume(); } catch { gameAudio = null; }
  }
  tour = Math.floor(Math.random() * 12); gameChords.clear();
  snake.start();
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); // the arrow keys are the snake's
  $('game').scrollIntoView({ block: 'nearest' });
}
function closeGame() {
  stage = ''; hush = false;
  snake.stop();
  if (gameAudio) { const old = gameAudio; gameAudio = null; setTimeout(() => old.close(), 1500); } // the last note rings out
}
function showGameSound() { $('game-sound').setAttribute('aria-pressed', String(settings.gameSound)); }
$('game-sound').addEventListener('click', () => {
  settings.gameSound = !settings.gameSound; save(); showGameSound();
  if (settings.gameSound && snake.running) { try { gameAudio = gameAudio || keepContext(new AudioContext()); gameAudio.resume(); } catch { gameAudio = null; } }
  $('game-sound').blur();
});
$('game-play').addEventListener('click', playGame);
$('game-again').addEventListener('click', playGame);
$('ready-btn').addEventListener('click', openResult);
$('game-see').addEventListener('click', openResult);
$('game-on').addEventListener('click', () => { snake.resume(); $('game-on').blur(); });

let readStarted = 0; // when the song now being read was given
let heard = false;   // the song came from a video that was heard, not from a file
async function openFile(file) {
  if (!file) return;
  const my = ++job;
  busy = true;
  hideProblem($('start-error'));
  show('busy');
  readStarted = performance.now();
  nameWait(file.name.replace(/\.[a-z0-9]{2,4}$/i, ''));
  setBusy('reading');
  let buffer, source;
  if (/\.omt$/i.test(file.name) || isProject(new Uint8Array(await file.slice(0, 12).arrayBuffer()))) { openProject(file, my); return; }
  // Its own copy of the sound, for the project file: the one on the disk may be
  // moved or deleted before the project is saved.
  try { source = new Blob([await file.arrayBuffer()], { type: file.type }); buffer = await decodeFile(source); } catch { if (my === job) { busy = false; startError('badFile'); } return; }
  heard = false;
  try { await useBuffer(buffer, file.name.replace(/\.[a-z0-9]{2,4}$/i, ''), my, source); } catch (e) { console.error(e); if (my === job) { busy = false; startError('failed'); } }
}

// A project file: everything is in it, so nothing is heard again.
async function openProject(file, my) {
  setBusy('openingProject');
  let fields = null, buffer = null, source = null, voice = null, vocals = null;
  try {
    const project = readProject(await file.arrayBuffer());
    if (project && project.kind === 'chord-finder' && project.audio.byteLength) {
      source = new Blob([project.audio], { type: String(project.data.audioType || '') });
      const info = project.voice && readVoiceInfo(project.data.voice);
      // The voice fits the song only at the sample rate it was taken out at.
      buffer = await decodeFile(source, info ? info.rate : 0);
      fields = readSong(project.data, buffer.duration);
      if (fields && info) {
        voice = { blob: new Blob([project.voice], { type: 'audio/mpeg' }), ...info };
        vocals = await unpackVoice(voice, buffer).catch(() => null);
      }
    }
  } catch (e) { console.warn('project:', e.message); }
  if (my !== job) return;
  busy = false;
  if (!fields) { startError('badProject'); return; }
  dropSong();
  position = 0; shownIndex = -2;
  openSong(fields, buffer, source);
  if (vocals) {
    const parts = joinVoice(buffer, vocals, { signal: song.stop.signal });
    parts.done.catch((e) => { if (e.message !== 'cancelled') console.warn('music under the voice:', e.message); });
    song.voice = voice;
    useParts(parts);
  }
  // Only what this project doesn't have already.
  loadAhead({ split: !vocals, words: !fields.words.length });
  // Nearly always the tools are here already, which takes a moment to see.
  for (let k = 0; ahead && k < 8; k++) await new Promise((done) => { setTimeout(done, 50); });
  if (my === job) songReady();
}
function download(blob, name) {
  const a = document.createElement('a'), url = URL.createObjectURL(blob);
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
const fileTitle = () => (song.title.trim() || t('title')).replace(/[\\/:*?"<>|]+/g, ' ').trim();
// The separated voice as a file, made once: when the Save window opens, so it is
// often there by the time the project is saved.
function makeVoice() {
  const mine = song;
  if (!mine.vocals || mine.voice) return Promise.resolve(mine.voice);
  mine.making = mine.making || packVoice(mine.vocals, { signal: mine.stop.signal, onProgress: (p) => { if (mine.saving) tell(tf('projectSaving', { p: Math.floor(p * 10) * 10 })); } })
    .then((voice) => { mine.voice = voice; return voice; }, (e) => { mine.making = null; if (e.message !== 'cancelled') console.warn('the voice for the project:', e.message); return null; });
  return mine.making;
}
// true once the file has been handed to the browser.
async function saveProject() {
  const mine = song;
  if (mine.saving) return;
  if (openWord) closeField();
  placeText();
  mine.saving = true;
  let voice = null;
  try { if (mine.vocals) voice = mine.voice || await makeVoice(); } finally { mine.saving = false; }
  if (song !== mine) return;
  if (openWord) closeField();
  const data = { ...songData(song), audioType: song.source.type, ...(voice ? { voice: { gain: voice.gain, rate: voice.rate } } : {}) };
  download(projectBlob({ kind: 'chord-finder', data }, song.source, voice && voice.blob), `${fileTitle()}.omt`);
  song.changed = song.loose = false;
  song.history.forEach((h) => { h.changed = true; });   // undone from here, it is no longer what the file holds
  tell(t(splitting || hearingWords ? 'projectSavedEarly' : 'projectSaved'));
  return true;
}

// A YouTube video is heard from this same tab (the video plays in the page).
// The video starts when the tab is really being heard, and only the song is
// recorded: ads, loading and pauses are left out (shared/video-song.js). from: s.
async function listenToVideo(total, from) {
  const my = ++job;
  busy = true;
  hideProblem($('start-error'));
  show('busy');
  readStarted = performance.now();
  setBusy('hearing', { progress: 0, tip: t('ytBusyTip'), live: true });
  nameWait(ytTitle || t('sourceYoutube'));
  let tip = '';
  const count = (s) => wait.progress(s / total, `${formatTime(s)} / ${formatTime(total)}`);
  count(0);
  tellSong = null;
  const tells = (state) => wait.say(() => t({ away: 'ytWaiting', muted: 'ytMuted' }[state] || 'hearing'), state ? t({ away: 'ytAdTip', muted: 'ytMutedTip', quiet: 'ytQuietTip' }[state]) : tip);
  listener = listen('tab', {
    seconds: total,
    currentTab: true,
    silent: settings.ytSilent && canListenSilently(),
    hold: true,
    onStart: ({ silent }) => { if (my !== job) return; tip = t(silent ? 'ytSilentTip' : 'ytBusyTip'); tells(null); followSong(from, silent, tells); },
    onStop: () => ytCommand('pauseVideo'),
    onLevel: wait.level,
    onTime: (s) => {
      if (my !== job) return;
      count(s);
      $('stop-early-btn').disabled = s < EARLY_STOP;
    },
  });
  let buffer, recording;
  try {
    buffer = await listener.done;
    recording = listener.recording;
  } catch (e) {
    listener = null;
    if (my !== job) return;
    busy = false;
    ytCommand('pauseVideo');
    const reason = e && e.message;
    if (reason === 'cancelled') { closeGame(); show('start'); return; }
    startError({ denied: 'tabDenied', 'no-audio': 'tabNoAudio', unsupported: 'unsupported', 'too-short': 'heardTooLittle' }[reason] || 'failed');
    return;
  }
  listener = null;
  ytCommand('pauseVideo');
  if (my !== job) return;
  try { heard = true; await useBuffer(buffer, ytTitle || t('sourceYoutube'), my, recording); } catch (e) { console.error(e); if (my === job) { busy = false; startError('failed'); } }
}

function cancelBusy() {
  job++;
  busy = false;
  if (listener) { listener.cancel(); listener = null; }
  if (ahead) { ahead.stop.abort(); ahead = null; }
  if (stopHearing) { stopHearing.abort(); stopHearing = null; }
  closeGame();
  show(song ? 'result' : 'start'); // the song that was open is still there
  if (song) showResult(); else $('choose-btn').focus({ preventScroll: true });
}

// --- THE CHORDS ---
// song.chords are always the song's own; what you see and hear is moved with the key.
const nameOf = (c) => chordName(moveChord(c, song.shift), moveKey(keyAt(song.keys, c.start ?? 0), song.shift), solfege()).text;
const htmlOf = (c) => (c.root === null ? 'N.C.' : prettyChordHtml(nameOf(c)));
const plainOf = (c) => (c.root === null ? t('noChord') : prettyChord(nameOf(c)));

function keyPlain(key) { const { root } = keyLabel(key, solfege()); return `${prettyName(root)} ${t(key.mode === 'maj' ? 'major' : 'minor')}`; }
function keyHtml(key) { const { root } = keyLabel(key, solfege()); return `${accidentalHtml(root)} ${t(key.mode === 'maj' ? 'major' : 'minor')}`; }

function showResult() {
  $('file-name').value = song.title;
  const found = song.chords.some((c) => c.root !== null);
  const notice = $('result-notice');
  notice.hidden = found;
  notice.textContent = song.reason === 'short' ? t('tooShort') : song.reason === 'silent' ? t(heard ? 'silentVideo' : 'silentFile') : t('noChords');
  $('simple-note').hidden = !song.simple || !found;
  $('key-line').hidden = !song.key;
  showKey();
  showSplit();
  showMix();
  $('now-box').hidden = !found;
  $('sheet-panel').hidden = !found;
  $('save-btn').hidden = !found;
  $('options-btn').hidden = !found;
  if (!found) { showOptions(false); showSave(false); }
  $('player-box').hidden = song.reason === 'short' || song.reason === 'silent';
  tell('');
  renderSheet();
}

// --- ANOTHER KEY ---
const SHIFT_MAX = 12;
const shownKey = (k) => moveKey(k, song.shift);
function showKey() {
  const [first] = song.keys;
  if (first.key) {
    $('key-name').innerHTML = keyHtml(shownKey(first.key));
    $('key-then').innerHTML = keysAfter(keyHtml);
  }
  $('move-now').textContent = song.shift ? `${song.shift > 0 ? '+' : '−'}${Math.abs(song.shift)}` : t('keyOriginal');
  $('key-down').disabled = song.shift <= -SHIFT_MAX; $('key-up').disabled = song.shift >= SHIFT_MAX;
}
const keysAfter = (name) => song.keys.slice(1).map((k) => tf('keyThen', { key: name(shownKey(k.key)), time: formatTime(k.time) })).join('');
function shiftKey(n) {
  if (!song || Math.abs(song.shift + n) > SHIFT_MAX) return;
  song.shift += n;
  if (rack) rack.instruments.piano.releaseAll();
  player.setSemitones(song.shift).catch((e) => console.error(e));
  showKey(); renderSheet();
}
$('key-down').addEventListener('click', () => shiftKey(-1));
$('key-up').addEventListener('click', () => shiftKey(1));

// The key, the vocals and the volumes stand in the player, always at hand; its
// button puts them away.
// On a wide screen there is room for them beside the chords, so there they always show.
const widePlayer = window.matchMedia('(min-width: 1200px)');
function placeMix() {
  if (widePlayer.matches) $('prev-btn').before($('mix')); else $('player-box').querySelector('.pos-row').before($('mix'));
  showMix(); fitNow();
}
widePlayer.addEventListener('change', placeMix);
// Now and next stand on one line in a box that never changes size: smaller words, then one above the other.
// On a phone each one gets smaller letters until its whole name is seen.
const phoneNow = window.matchMedia('(max-width: 600px), (orientation: landscape) and (max-height: 500px) and (max-width: 999px)');
function fitNow() {
  const box = $('now-box'), now = $('now-chord'), next = $('next-chord');
  const cut = (el) => el.scrollWidth > el.clientWidth;
  delete box.dataset.next;
  if (phoneNow.matches && !widePlayer.matches) {
    for (const fit of ['', '28', '22']) { box.dataset.fit = fit; if (!cut(now) && !cut(next) && !cut(box)) return; }
    box.dataset.next = 'small';
    for (const fit of ['', '28', '22']) { box.dataset.fit = fit; if (!cut(now) && !cut(next) && !cut(box)) return; }
    return;
  }
  for (const fit of widePlayer.matches ? ['1', '2', '3', 'two'] : ['']) {
    box.dataset.fit = fit;
    if (box.scrollWidth <= box.clientWidth) break;
  }
}
let nowWidth = 0;
new ResizeObserver(() => { const w = $('now-box').clientWidth; if (w !== nowWidth) { nowWidth = w; if (phoneNow.matches) fitNow(); } }).observe($('now-box'));
phoneNow.addEventListener('change', fitNow);
// On a phone held sideways, or a computer page zoomed in, there is only room for the chords: they start put away, and that isn't saved.
const zoomed = window.matchMedia('(max-width: 999px) and (max-height: 560px) and (hover: hover) and (pointer: fine), (pointer: coarse) and (orientation: landscape) and (max-height: 500px)');
let zoomedOpen = false;
// On a very small phone a new song also starts with it put away (looked at once, when the song appears; not saved).
let songMix = null; // null: as in the settings
function showMix() {
  const open = zoomed.matches ? zoomedOpen : songMix ?? settings.mixOpen;
  $('mix').hidden = !open && !widePlayer.matches;
  $('mix-btn').setAttribute('aria-expanded', String(open));
}
$('mix-btn').addEventListener('click', () => {
  if (zoomed.matches) zoomedOpen = !zoomedOpen;
  else if (songMix !== null) songMix = !songMix;
  else { settings.mixOpen = !settings.mixOpen; save(); }
  showMix();
});
zoomed.addEventListener('change', showMix);
// What stands above the player, and where the page scrolls to, go by its height.
new ResizeObserver(() => document.documentElement.style.setProperty('--player', `${$('player-box').offsetHeight}px`)).observe($('player-box'));

// --- VOCALS AND INSTRUMENTAL ---
let splitting = null;
function showSplit() {
  $('split-btn').hidden = !!splitting || song.split || !canSplit() || !!song.reason;
  $('split-busy').hidden = !splitting;
  showLevels();
  if (!splitting) splitNote('');
}
// On a phone the two volumes wait behind a button; for whoever has just asked for them they open by themselves.
const phone = window.matchMedia('(max-width: 600px)');
let levelsAsked = false;
function showLevels() {
  const open = settings.levelsOpen || levelsAsked;
  $('levels-btn').hidden = !song.split || !phone.matches;
  $('levels-btn').setAttribute('aria-expanded', String(open));
  $('stem-row').hidden = !song.split || (phone.matches && !open);
}
$('levels-btn').addEventListener('click', () => {
  settings.levelsOpen = !(settings.levelsOpen || levelsAsked); levelsAsked = false;
  save(); showLevels();
});
phone.addEventListener('change', () => { if (song) showLevels(); });
// quiet: a number counting up, not read out at every step.
// On a wide screen it lies over the chart, so each new sentence is seen for 8 s only (.read: then
// for screen readers); an error stays until the next press after that.
let noteKind = '', noteTimer = 0;
function splitNote(text, quiet = false, error = false) {
  const el = $('split-note'), kind = text.replace(/\d+/g, '');
  el.setAttribute('aria-live', quiet ? 'off' : 'polite');
  el.textContent = text;
  if (kind === noteKind) return;
  noteKind = kind;
  clearTimeout(noteTimer);
  el.classList.remove('read');
  if (!text) return;
  const read = () => { if (noteKind === kind) el.classList.add('read'); };
  noteTimer = setTimeout(() => {
    if (!error) { read(); return; }
    const pressed = () => { ['pointerdown', 'keydown'].forEach((ev) => window.removeEventListener(ev, pressed, true)); read(); };
    ['pointerdown', 'keydown'].forEach((ev) => window.addEventListener(ev, pressed, true));
  }, 8000);
}
// onStep(0..1, downloading): for whoever else is waiting for the vocals.
async function separate(onStep = () => {}) {
  if (!song || splitting || song.split) return;
  const mine = song, stop = splitting = new AbortController(), began = performance.now();
  let slow = false, downloading = false;
  showSplit();
  $('split-bar').style.width = $('split-now').textContent = '0%';
  const bar = (p) => { $('split-bar').style.width = $('split-now').textContent = `${Math.round(p * 100)}%`; onStep(p, downloading); };
  const progress = (p) => { bar(p); splitNote(tf(slow ? 'splitSlow' : 'splitting', { p: Math.round(p * 100) }), p > 0); };
  splitNote(tf('splitting', { p: 0 }));
  let first = null, error = null; // first: the first piece done, so starting up doesn't count
  try {
    const out = await splitSong(song.buffer, {
      signal: stop.signal,
      onDownload: (p) => { if (p < 1 && performance.now() - began > 400) { if (!downloading) { downloading = true; splitNote(t('splitDownload')); } bar(p); } else if (p >= 1) { downloading = false; progress(0); } },
      onProgress: (p) => {
        if (!first) first = { p, at: performance.now() };
        else slow = performance.now() - first.at > mine.seconds * (p - first.p) * 700;
        progress(p);
      },
    });
    if (song === mine) {
      useParts(out);
    }
  } catch (e) { if (e.message !== 'cancelled') { console.error(e); error = e.message === 'download' ? 'splitOffline' : 'splitFailed'; } }
  if (splitting !== stop) return;
  splitting = null;
  if (song !== mine) return;
  const inside = $('split-busy').contains(document.activeElement);
  showSplit();
  if (error) splitNote(t(error), false, true); else if (song.split) { splitNote(t('splitReady')); setTimeout(() => { if (song === mine && !splitting) splitNote(''); }, 8000); }
  if (inside) (!song.split ? $('split-btn') : $('stem-row').hidden ? $('levels-btn') : $('vocals-level')).focus();
}
// The song's two parts are here: just separated, or from a project file.
function useParts({ vocals, instrumental }) {
  song.split = true;
  song.vocals = vocals; song.band = instrumental;
  player.setParts([{ id: 'song', buffer: song.buffer, whole: true }, { id: 'band', buffer: instrumental }, { id: 'vocals', buffer: vocals, voice: true }]);
  setPart('vocals', 100); setPart('band', 100);
}
$('split-btn').addEventListener('click', () => { levelsAsked = true; separate(); if (splitting) $('split-cancel').focus(); });
$('split-cancel').addEventListener('click', () => { if (splitting) splitting.abort(); });
// How loud each part is, 0 to 100.
function setPart(id, n) {
  const el = $(`${id}-level`);
  el.value = n;
  el.style.setProperty('--fill', `calc(12px + (100% - 24px) * ${n / 100})`);
  el.setAttribute('aria-valuetext', `${n}%`);
  $(`${id}-now`).textContent = `${n}%`;
  player.setLevel(id, n / 100);
}
for (const id of ['vocals', 'band']) $(`${id}-level`).addEventListener('input', (e) => setPart(id, Number(e.target.value)));
// The song is let go of: its sound, and a splitting still going on.
function dropSong() {
  if (song) song.stop.abort();
  if (splitting) { splitting.abort(); splitting = null; }
  if (hearingWords) { hearingWords.abort(); hearingWords = null; }
  player.clear();
}

// Everyone sees the most likely chord; the ? and the other possibilities are for those who ask.
const asks = (c) => !!c.unsure && settings.check;
$('check-switch').addEventListener('click', () => {
  settings.check = !settings.check;
  $('check-switch').setAttribute('aria-checked', String(settings.check));
  save();
  if (song) renderSheet();
});

function renderSheet() {
  $('undo-btn').hidden = !song.history.length;
  const unsure = song.chords.filter((c) => c.unsure).length;
  $('check-row').hidden = $('review-btn').hidden = !unsure;
  $('unsure-note').hidden = !unsure || !settings.check;
  $('unsure-note').textContent = unsure === 1 ? t('unsureOne') : tf('unsureMany', { n: unsure });
  const any = song.chords.length > 0;
  const chart = song.chart = any ? layOut({ chords: song.chords, beats: song.beats, seconds: song.seconds, per: song.per, speed: song.speed, anchors: song.anchors }) : null;
  const steady = any && chart.steady;
  $('bpm-line').hidden = !steady;
  $('no-beat-note').hidden = !any || steady;
  $('bar-options').hidden = !any;
  $('speed-label').parentElement.hidden = !steady;
  if (steady) {
    $('bpm-now').textContent = chart.bpm;
    $('half-btn').disabled = song.speed <= 0.5; $('double-btn').disabled = song.speed >= 2;
    $('half-btn').setAttribute('aria-label', tf('halfAria', { n: Math.round(chart.bpm / 2) }));
    $('double-btn').setAttribute('aria-label', tf('doubleAria', { n: chart.bpm * 2 }));
  }
  document.querySelectorAll('[data-per]').forEach((b) => b.setAttribute('aria-checked', String(any && Number(b.dataset.per) === chart.per)));
  oneStop(document.querySelector('[aria-labelledby=per-label]'));
  showView();
}

// The chart: as many bars a row as fit their chord names (4, or 2 or 1 when
// many chords are short on a narrow screen), every beat the same width.
const NAME_MIN = 0.55; // names shrink to this before a row takes fewer bars
function drawChart() {
  if (song.view === 'words') { drawWords(); return; }
  const chart = song.chart;
  if (!chart || !chart.bars.length) { sheetEl.innerHTML = ''; return; }
  sheetEl.style.minHeight = `${sheetEl.offsetHeight}px`; // so the page doesn't jump while it's redrawn
  const widths = new Map();
  const ruler = document.createElement('li');
  ruler.style.cssText = 'position:absolute;visibility:hidden;display:block';
  const names = [...new Set(song.chords.map((c) => (c.root === null ? null : htmlOf(c))))];
  ruler.innerHTML = names.map((n) => `<span class="seg${n === null ? ' nc' : ''}" style="display:inline-block"><span class="c-name" style="position:static">${n === null ? 'N.C.' : n}</span></span>`).join('');
  sheetEl.replaceChildren(ruler);
  names.forEach((n, k) => widths.set(n, ruler.children[k].firstChild.getBoundingClientRect().width + 10));
  const need = (g) => widths.get(song.chords[g.i].root === null ? null : htmlOf(song.chords[g.i])) + (asks(song.chords[g.i]) ? 18 : 0);
  const wide = sheetEl.clientWidth - (window.innerWidth >= 820 ? 44 : 0);
  const starts = chart.bars.flatMap((bar) => bar.segs.filter((g) => g.first));
  let perRow = 4;
  for (; perRow > 1; perRow /= 2) {
    const beat = wide / (perRow * chart.per);
    const tight = starts.filter((g) => need(g) * NAME_MIN > g.len * beat).length;
    if (tight <= starts.length * 0.12 && starts.filter((g) => need(g) * 0.8 > g.len * beat).length <= starts.length * 0.3) break;
  }
  // A short bar before the first full one shares the first row.
  const rows = [], pickup = chart.bars.length > 1 && chart.bars[0].count < chart.per ? 1 : 0;
  for (let b = 0; b < chart.bars.length;) { const n = perRow + (b === 0 ? pickup : 0); rows.push(chart.bars.slice(b, b + n)); b += n; }
  sheetEl.innerHTML = rows.map((bars) => {
    const beats = Math.max(perRow * chart.per, bars.reduce((n, b) => n + b.count, 0));
    const beat = wide / beats, left = beats - bars.reduce((n, b) => n + b.count, 0);
    const html = bars.map((bar) => `<div class="bar" style="width:${bar.count / beats * 100}%">${bar.segs.map((g, k) => segHtml(g, bar, k === 0 && bar === bars[0], beat, need(g))).join('')}</div>`).join('');
    const change = song.keys.find((k) => k.time > 0 && bars.some((bar) => bar.segs.some((g) => g.first && Math.abs(song.chords[g.i].start - k.time) < 0.01)));
    return `<li>${change ? `<span class="row-key">${tf('keyFrom', { key: keyHtml(shownKey(change.key)) })}</span>` : ''}<span class="row-time" aria-hidden="true">${formatTime(chart.beats[bars[0].first])}</span><div class="row">${html}${left ? `<div class="pad" style="width:${left / beats * 100}%"></div>` : ''}</div></li>`;
  }).join('');
  sheetEl.style.minHeight = '';
  shownIndex = -2; shownBeat = -1;
  updatePosition();
}
function segHtml(g, bar, rowStart, beat, need) {
  const c = song.chords[g.i], fixed = song.fixed.has(c.start);
  const slashes = [];
  for (let b = Math.floor(g.at); b < g.at + g.len; b++) {
    const x = Math.max(0, b - g.at);
    slashes.push(`<i class="beat${x === 0 && g.first ? ' strum' : ''}" data-b="${bar.first + b}" style="left:${x / g.len * 100}%"></i>`);
  }
  // The name where the chord begins, and lighter where a held one opens a row.
  const size = Math.min(1, g.len * beat / need);
  const name = g.first || (rowStart && size > 0.7) ? `<span class="c-name${size < 0.5 ? ' up' : ''}"${size < 1 ? ` style="transform:scale(${Math.max(0.5, size).toFixed(2)})"` : ''}>${htmlOf(c)}${asks(c) && g.first ? '<span class="c-ask">?</span>' : ''}</span>` : '';
  const label = g.first ? ` aria-label="${tf('cardAria', { chord: plainOf(c), time: formatTime(c.start), n: +chordBeats(song.chart, g.i).toFixed(1) }) + (fixed ? `, ${t('cardFixed')}` : '') + (asks(c) ? `, ${t('cardUnsure')}` : '')}"` : ' tabindex="-1" aria-hidden="true"';
  return `<button type="button" class="seg${g.first ? '' : ' held'}${c.root === null ? ' nc' : ''}${fixed ? ' fixed' : ''}" data-i="${g.i}" data-t="${g.start.toFixed(3)}" style="width:${g.len / bar.count * 100}%"${label}>${name}${slashes.join('')}</button>`;
}
// Another theme's letters, turning the phone or resizing the window: the rows
// are fitted again.
const redraw = () => { if (song && song.chart && !views.result.hidden) drawChart(); };
let chartWidth = 0, wordsWidth = 0;
new ResizeObserver(() => {
  const w = sheetEl.clientWidth;
  if (w && w !== chartWidth) { chartWidth = w; redraw(); }
}).observe(sheetEl);
document.fonts.addEventListener('loadingdone', redraw);

// --- THE WORDS ---
// Typed, pasted, or heard from the vocals; each chord stands over its word.
const wordsEl = $('song-words'), wordsInput = $('words-input');
new ResizeObserver(() => {
  const w = wordsEl.clientWidth;
  if (w && w !== wordsWidth) { wordsWidth = w; redraw(); }
}).observe(wordsEl);
let hearingWords = null;
function showView() {
  if (views.result.hidden) return; // drawn when it opens
  const words = song.view === 'words', writing = words && (song.writing || !song.words.length);
  document.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.view === song.view)));
  oneStop(document.querySelector('.view-row'));
  if (!words || writing) song.editing = false;
  if (writing || !song.chords.length) song.chording = false;
  if (!song.chording) song.adding = false;
  sheetEl.hidden = words; $('words-box').hidden = !writing; $('words-wrap').hidden = !words || writing;
  showRough(words && !writing && !song.editing);
  $('sheet-hint').textContent = writing ? '' : t(song.adding ? (words ? 'addWordsHint' : 'addBarsHint') : song.chording ? (words ? 'chordsEditHint' : 'barsEditHint') : !words ? 'sheetHint' : song.editing ? 'wordsEditHint' : 'wordsHint');
  $('words-edit').hidden = !words || writing || song.chording;
  $('chords-edit').hidden = writing || song.editing || song.adding || !song.chords.length;
  $('add-btn').hidden = !song.chording;
  $('add-btn').textContent = t(song.adding ? 'cancel' : 'addChord');
  $('add-btn').setAttribute('aria-pressed', String(!!song.adding));
  [...$('chords-edit').children].forEach((w, i) => w.classList.toggle('off', !!i !== !!song.chording));
  $('chords-edit').setAttribute('aria-pressed', String(!!song.chording));
  $('words-edit').textContent = t(song.editing ? 'doneEditing' : 'editWords');
  $('words-edit').setAttribute('aria-pressed', String(!!song.editing));
  $('words-text').hidden = !song.editing;
  $('words-swap').hidden = !song.editing || !song.heardWords;
  $('undo-btn').hidden = !song.history.length || !!song.adding;
  const row = $('sheet-hint').parentElement;
  row.hidden = writing;
  row.classList.toggle('editing', !!(song.editing || song.chording));
  row.classList.toggle('chording', !!song.chording);
  showStuck();
  wordsEl.classList.toggle('chording', !!song.chording); sheetEl.classList.toggle('chording', !!song.chording);
  wordsEl.classList.toggle('adding', !!song.adding); sheetEl.classList.toggle('adding', !!song.adding);
  wordsEl.classList.toggle('editing', !!song.editing);
  $('words-busy').hidden = !hearingWords;
  wordsInput.readOnly = !!hearingWords;
  showWordsBox();
  $('copy-btn').textContent = t(words && !writing ? 'copyWords' : 'copyChords');
  if (!words) $('no-beat-note').hidden = !song.chart || song.chart.steady; else $('no-beat-note').hidden = true;
  song.rows = song.words.length ? layWords({ lines: song.words, chords: song.chords, seconds: song.seconds, lang: wordsLang(), beat: song.chart && song.chart.steady ? 60 / song.chart.bpm : undefined }) : [];
  drawChart();
}
// The box's buttons say what can be done with what is in it.
function showWordsBox() {
  const text = wordsInput.value.trim(), heard = song.heardWords, found = !!heard && text === linesText(heard).trim();
  $('words-hear').hidden = !!hearingWords || !canHearWords() || (!!heard && song.heardModel === wordsModel());
  $('hear-more').hidden = !!hearingWords || !canHearWords() || song.swapping || (!!heard && !canBigWords);
  $('words-hear').textContent = t(text && !found && !heard ? 'matchWords' : 'hearWords');
  $('words-hear').classList.toggle('btn-primary', !heard);
  $('words-help').textContent = heard && !text ? t('pasteHow') : text && !heard && canHearWords() ? t('matchHow') : t('wordsHelp');
  $('words-help').hidden = !!heard && !!text;
  $('words-done').hidden = !!hearingWords || (!text && (!song.words.length || song.swapping));
  $('words-done').classList.toggle('btn-primary', !!heard || !canHearWords());
  $('words-paste').hidden = !!hearingWords || !heard || !text;
  $('words-back').hidden = !!hearingWords || !heard || !!text;
  $('words-actions').hidden = [...$('words-actions').children].every((b) => b.hidden);
  wordsInput.classList.toggle('short', !text);
}
function wordsNote(text, quiet = false) { const el = $('words-note'); el.setAttribute('aria-live', quiet ? 'off' : 'polite'); el.textContent = text; }
// Chords stand over words whose times are only guessed: say so, with the way to mend it.
const ROUGH = 0.3;
function showRough(here) {
  const rough = here && song.words.length > 0 && knownShare(song.words) < ROUGH;
  const unread = here && !rough && song.unread; // found by itself, and not looked over yet
  $('rough-note').hidden = !unread && (!rough || (!song.heardWords && !canHearWords()));
  $('rough-text').textContent = unread ? tf('wordsCheck', { share: t(wrongShare(song.heardModel, song.wordsLang)) }) : t(song.heardWords ? 'wordsPoor' : 'wordsRough');
  $('rough-match').hidden = !!song.heardWords;
  $('rough-close').hidden = !unread;
}
// The words' own language, for where their syllables begin.
const wordsLang = () => guessLang(linesText(song.words)) || song.wordsLang || settings.lang;
const safeText = (s) => { const e = document.createElement('span'); e.textContent = s; return e.innerHTML; };
// A word with its chords standing on their letters.
function wordHtml(text, chords, chord) {
  let out = '', done = 0;
  for (const x of chords) { const at = Math.min(x.at, text.length); out += `${safeText(text.slice(done, at))}<span class="w-at" data-at="${at}">${chord(x)}</span>`; done = at; }
  return out + safeText(text.slice(done));
}
// Where two chord names would touch, the words make room: with a hyphen inside a word.
function spread(lines) {
  lines.forEach((p) => p.querySelectorAll('.w-dash').forEach((d) => d.remove()));
  let left = lines;
  for (let pass = 0; pass < 8 && left.length; pass++) {
    const room = [];
    left = left.filter((p) => {
      let top = null, right = 0, moved = 0, found = false;
      for (const b of p.querySelectorAll('.w-chord')) {
        const q = b.getBoundingClientRect();
        if (top === null || Math.abs(q.top - top) > 6) { if (found) break; top = q.top; right = -1e9; moved = 0; }
        const need = right + 7 - (q.left + moved);
        if (need > 0.5) { room.push([b.parentElement, need]); moved += need; found = true; }
        right = q.right + moved;
      }
      return found;
    });
    for (const [at, need] of room) {
      const inside = Number(at.dataset.at) > 0, had = at.previousElementSibling;
      if (inside && had && had.classList.contains('w-dash')) { had.style.width = `${parseFloat(had.style.width) + need}px`; continue; }
      const d = document.createElement('span');
      d.className = 'w-dash'; d.style.width = `${Math.max(inside ? 9 : 0, need)}px`; d.textContent = inside ? '-' : '';
      d.setAttribute('aria-hidden', 'true');
      if (inside) at.before(d); else (at.closest('.w-text') || at.parentElement).before(d);
    }
  }
}
const wordChord = (x) => {
  const c = song.chords[x.i], fixed = song.fixed.has(c.start);
  return `<button type="button" class="w-chord${fixed ? ' fixed' : ''}" data-i="${x.i}" data-t="${c.start.toFixed(3)}" aria-label="${plainOf(c)}${fixed ? `, ${t('cardFixed')}` : ''}">${htmlOf(c)}${asks(c) && !x.held ? '<span class="c-ask">?</span>' : ''}</button>`;
};
function drawWords() {
  // Which line of song.words a row is.
  const sung = song.words.map((l, i) => (l.words.length ? i : -1)).filter((i) => i >= 0);
  let nth = 0;
  wordsEl.style.minHeight = `${wordsEl.offsetHeight}px`; // so the page doesn't jump while it's redrawn
  wordsEl.innerHTML = song.rows.map((row) => {
    if (row.heading) return `<h3 class="w-heading">${safeText(row.heading)}</h3>`;
    if (!row.words) return `<p class="w-line w-quiet"><span class="row-time" aria-hidden="true">${formatTime(row.start)}</span>${row.chords.map((i) => wordChord({ i })).join('')}</p>`;
    let n = 0;
    return `<p class="w-line" data-l="${sung[nth++]}">${row.words.map((w, k) => (w.text ? `<span class="w-text${w.unsung ? ' unsung' : ''}" data-w="${k}" data-n="${n++}" data-t="${w.start.toFixed(3)}">${wordHtml(w.text, w.chords, wordChord)}</span>`
      : `<span class="w-alone">${w.chords.map((x) => `<span class="w-at" data-at="0">${wordChord(x)}</span><span class="w-ghost" aria-hidden="true">${htmlOf(song.chords[x.i])}</span>`).join('')}</span>`)).join(' ')}</p>`;
  }).join('');
  if (wordsEl.clientWidth) {
    spread([...wordsEl.querySelectorAll('.w-line:not(.w-quiet)')]);
    // A name over a line's last letters would stick out of the panel: it moves in.
    const edge = wordsEl.getBoundingClientRect().right;
    const out = [...wordsEl.querySelectorAll('.w-at .w-chord')].map((b) => [b, b.getBoundingClientRect().right - edge]).filter(([, by]) => by > 0);
    out.forEach(([b, by]) => { b.style.left = `${-Math.ceil(by)}px`; });
  }
  wordsEl.style.minHeight = '';
  shownIndex = -2; shownBeat = -1; shownWord = '';
  placeField();
  updatePosition();
}
let shownWord = '';
function showWord(time) {
  const [r, w] = wordAt(song.rows, time), key = `${r}.${w}`;
  if (key === shownWord) return;
  shownWord = key;
  wordsEl.querySelectorAll('.w-text.on').forEach((e) => e.classList.remove('on'));
  wordsEl.querySelectorAll('.w-line.now').forEach((e) => e.classList.remove('now'));
  const line = wordsEl.children[r];
  if (!line) return;
  line.classList.add('now');
  if (playing && !openWord) keepInView(line);
  const on = w >= 0 && line.querySelector(`.w-text[data-w="${w}"]`);
  if (on) on.classList.add('on');
}
wordsEl.addEventListener('click', (e) => {
  const b = e.target.closest('[data-t]');
  if (song.editing && !(b && b.classList.contains('w-chord'))) {
    const line = e.target.closest('[data-l]');
    if (!line) return;
    // A tap beside the words takes the nearest one.
    const far = (el) => { const q = el.getBoundingClientRect(); return Math.max(0, q.left - e.clientX, e.clientX - q.right) + 3 * Math.max(0, q.top - e.clientY, e.clientY - q.bottom); };
    const el = b || [...line.querySelectorAll('.w-text')].sort((p, q) => far(p) - far(q))[0];
    openField(song.words[line.dataset.l].words[el.dataset.n]);
    return;
  }
  if (song.adding) {
    const line = e.target.closest('[data-l]');
    if (!line) return;
    const far = (p) => 3 * Math.abs(p.top + p.height / 2 - e.clientY - scrollY) + Math.max(0, p.left - e.clientX - scrollX, e.clientX + scrollX - p.left - p.width);
    const place = syllablePlaces(0, song.seconds, line).reduce((best, p) => (!best || far(p) < far(best) ? p : best), null);
    if (place) addAt(place.time);
    return;
  }
  if (!b) return;
  if (openWord) closeField();
  if (song.chording) { if (b.classList.contains('w-chord')) openEdit(Number(b.dataset.i), b); return; }
  if (b.classList.contains('now')) { openEdit(Number(b.dataset.i), b); return; }
  jumpTo(Number(b.dataset.t) + 0.001);
});
document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => {
  if (song.view === b.dataset.view) return;
  song.view = b.dataset.view;
  if (song.view === 'words' && !song.words.length && !wordsInput.value) wordsNote(song.noWords && !hearingWords ? t(song.noWords) : '');
  showView();
}));
// Changing the words: each one where it stands, so the chords and the place on
// the page stay. One field moves from word to word (so a phone's keyboard stays
// open); the word under it grows and shrinks with what is typed.
const field = $('word-field');
let openWord = null, moving = false; // openWord: the word (an object of song.words) the field is on
const whereIs = (word) => { for (let l = 0; l < song.words.length; l++) { const w = song.words[l].words.indexOf(word); if (w >= 0) return [l, w]; } return null; };
const fieldWord = () => { const at = openWord && whereIs(openWord); return at && wordsEl.querySelector(`[data-l="${at[0]}"] [data-n="${at[1]}"]`); };
function placeField() {
  const el = song.editing ? fieldWord() : null;
  if (!el) { openWord = null; field.hidden = true; return; }
  el.classList.add('open');
  const line = el.closest('.w-line'), cell = song.rows[[...wordsEl.children].indexOf(line)].words[el.dataset.w];
  // The same syllables of what is typed keep their chords.
  const cuts = syllables(field.value, wordsLang()), was = syllables(cell.text, wordsLang());
  el.innerHTML = wordHtml(field.value || ' ', cell.chords.map((x) => ({ ...x, at: cuts[Math.min(cuts.length - 1, Math.max(0, was.indexOf(x.at)))] })), wordChord);
  spread([line]);
  const box = $('words-wrap').getBoundingClientRect(), q = el.getBoundingClientRect();
  field.hidden = false;
  field.style.width = `${Math.min(box.width, Math.max(16, q.width + 4))}px`;
  field.style.left = `${Math.max(0, Math.min(box.width - field.offsetWidth, q.left - box.left - 1))}px`;
  field.style.top = `${q.top - box.top - 1}px`; field.style.height = `${q.height + 2}px`;
}
// What is in the field becomes the word. Gives back the word to go on from.
function keepField() {
  if (!openWord) return null;
  const at = whereIs(openWord), word = openWord;
  openWord = null;
  if (!at) return null;
  const set = setWord(song.words, at[0], at[1], field.value);
  if (set.lines !== song.words) { remember(); song.words = set.lines; }
  return set.word || word;
}
function openField(word, end = false) {
  const was = openWord && openWord !== word;
  if (was) { moving = true; keepField(); }
  openWord = word;
  field.value = word.text;
  showView();
  if (!openWord) { moving = false; return; }
  field.focus({ preventScroll: true });
  moving = false;
  if (end) field.setSelectionRange(field.value.length, field.value.length); else field.select();
  // Play starts from the word you are on.
  if (!playing) jumpTo(word.start + 0.001);
  const q = field.getBoundingClientRect(), room = window.visualViewport ? window.visualViewport.height : window.innerHeight;
  const low = Math.min(room, $('player-box').getBoundingClientRect().top) - 12;
  if (q.top < 110 || q.bottom > low) window.scrollBy({ top: q.top - Math.max(120, Math.min(room, low) * 0.4), behavior: 'auto' });
}
function closeField() { keepField(); field.hidden = true; showView(); }
// The word before or after this one, or the first of the next line; the field goes there.
function goWord(dir, byLine = false) {
  const from = whereIs(openWord);
  if (!from) return;
  const list = song.words.flatMap((l, i) => l.words.map((word, w) => ({ word, l: i, w })));
  const here = list.findIndex((x) => x.word === openWord);
  let to = list[here + dir];
  if (byLine) {
    const line = dir > 0 ? list.find((x) => x.l > from[0]) : [...list].reverse().find((x) => x.l < from[0]);
    to = line && list.find((x) => x.l === line.l);
  }
  if (to) openField(to.word, dir < 0 && !byLine); else if (byLine) { closeField(); $('words-edit').focus({ preventScroll: true }); }
}
const lastInLine = () => { const at = whereIs(openWord); return !!at && at[1] === song.words[at[0]].words.length - 1; };
field.addEventListener('input', (e) => {
  if (e.isComposing) { placeField(); return; }
  // Space goes to the next word; after a line's last word it adds another.
  if (/\s$/.test(field.value) && (!lastInLine() || !field.value.trim())) { goWord(1); return; }
  placeField();
});
field.addEventListener('compositionend', placeField);
field.addEventListener('keydown', (e) => {
  if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
  const a = field.selectionStart, z = field.selectionEnd, n = field.value.length;
  const go = { Enter: [1, true], ArrowDown: [1, true], ArrowUp: [-1, true] }[e.key]
    || (e.key === 'ArrowLeft' && !e.shiftKey && a === 0 && z === 0 ? [-1] : e.key === 'ArrowRight' && !e.shiftKey && a === n && z === n ? [1] : e.key === 'Backspace' && !n ? [-1] : null);
  if (go) { e.preventDefault(); goWord(...go); }
  if (e.key === 'Escape') { e.preventDefault(); const at = fieldWord(); field.value = openWord.text; if (at) closeField(); $('words-edit').focus({ preventScroll: true }); }
});
field.addEventListener('blur', () => { if (!moving && openWord && document.hasFocus()) closeField(); });
// A tap on another word must not close the field first: the keyboard would go down and up.
wordsEl.addEventListener('mousedown', (e) => { if (openWord) e.preventDefault(); });
$('words-edit').addEventListener('click', (e) => {
  if (openWord) closeField();
  // The bar above grows and shrinks; the line you look at stays where it is.
  const line = topLine(), place = () => { const el = wordsEl.querySelector(`[data-l="${line}"]`); return el ? el.getBoundingClientRect().top : 0; };
  const was = place();
  song.editing = !song.editing;
  song.unread = false;
  showView();
  window.scrollBy({ top: place() - was, behavior: 'auto' });
  // With a keyboard, start on the word being sung.
  if (song.editing && e.detail === 0) {
    const line = wordsEl.querySelector('.w-line.now[data-l]') || wordsEl.querySelector('.w-line[data-l]');
    if (line) openField(song.words[line.dataset.l].words[0]);
  }
});
// Changing the chords, in both views: a tap opens one; over the words it can be
// dragged to another syllable (or moved there with the arrow keys).
$('chords-edit').addEventListener('click', () => {
  const line = topLine(), place = () => { const el = song.view === 'words' && wordsEl.querySelector(`[data-l="${line}"]`); return el ? el.getBoundingClientRect().top : 0; };
  const was = place();
  song.chording = !song.chording;
  showView();
  window.scrollBy({ top: place() - was, behavior: 'auto' });
});
$('add-btn').addEventListener('click', () => { song.adding = !song.adding; showView(); });
// Which beat a tap in the chart is on (by keyboard: the middle of the chord).
function beatUnder(e) {
  const seg = e.target.closest('.seg'), beats = seg ? [...seg.querySelectorAll('.beat')] : [];
  if (!beats.length) return null;
  const q = seg.getBoundingClientRect(), x = e.detail === 0 && e.type === 'click' ? q.left + q.width / 2 + 1 : e.clientX;
  return beats.filter((b) => b.offsetLeft + q.left - 9 <= x).pop() || beats[0];
}
sheetEl.addEventListener('pointermove', (e) => {
  if (!song || !song.adding) return;
  const on = beatUnder(e);
  sheetEl.querySelectorAll('.beat.at').forEach((b) => { if (b !== on) b.classList.remove('at'); });
  if (on) on.classList.add('at');
});
// The syllables chord i can stand on, between its neighbours.
const dropPlaces = (i) => syllablePlaces(...roomFor(song.chords, i));
// The syllables sung between two times, and where they are on the page.
function syllablePlaces(from, to, inside = wordsEl) {
  const lang = wordsLang(), places = [];
  for (const el of inside.querySelectorAll('.w-text')) {
    const word = song.words[el.closest('[data-l]').dataset.l].words[el.dataset.n];
    if (word.end < from || word.start > to) continue;
    const times = syllableTimes(word, lang);
    // The word's letters, without the chords' names and the hyphens between them.
    const texts = [], walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, (x) => (x.parentElement.closest('.w-at, .w-dash') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT));
    while (walk.nextNode()) texts.push(walk.currentNode);
    times.forEach(({ at, time }, k) => {
      if (time < from || time > to) return;
      const end = times[k + 1] ? times[k + 1].at : word.text.length;
      let left = at, length = end - at;
      for (const x of texts) {
        if (left >= x.length) { left -= x.length; continue; }
        const r = document.createRange();
        r.setStart(x, left); r.setEnd(x, Math.min(x.length, left + length));
        const q = r.getBoundingClientRect();
        places.push({ time, word: word.text, left: q.left + scrollX, top: q.top + scrollY, width: q.width, height: q.height });
        break;
      }
    });
  }
  return places;
}
function putChord(i, place) {
  const c = song.chords[i], now = moveStart(song.chords, i, place.time);
  if (now === song.chords) return;
  remember();
  const next = i ? i : 1; // the first chord leaves a silence before it
  song.fixed = new Set([...song.fixed].filter((x) => x !== c.start)); song.fixed.add(place.time);
  song.keys = song.keys.map((k) => (k.time && k.time === c.start ? { ...k, time: place.time } : k));
  song.chords = now;
  renderSheet();
  const el = wordsEl.querySelector(`[data-i="${next}"]`);
  if (el) el.focus({ preventScroll: true });
  tell(tf('chordMoved', { chord: plainOf(now[next]), word: place.word }));
}
const mark = $('drop-mark');
let drag = null; // { b, i, id, x, y (on the page), lift, places, to, moved }
wordsEl.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('.w-chord');
  if (!song.chording || song.adding || !b || e.button || drag) return;
  drag = { b, i: Number(b.dataset.i), id: e.pointerId, x: e.clientX + scrollX, y: e.clientY + scrollY, at: [e.clientX, e.clientY], lift: e.pointerType === 'touch' ? 16 : 0, to: null, moved: false };
});
function dragTo() {
  const { b, at, x, y, lift } = drag, dx = at[0] + scrollX - x, dy = at[1] + scrollY - y - lift;
  b.style.transform = `translate(${dx}px, ${dy}px)`;
  // Where the chord's own foot is, not the finger: you see where it lands.
  const px = drag.home.left + dx + 4, py = drag.home.bottom + dy + 12;
  const far = (p) => 3 * Math.abs(p.top + p.height / 2 - py) + Math.max(0, p.left - px, px - p.left - p.width);
  const to = drag.places.reduce((best, p) => (!best || far(p) < far(best) ? p : best), null);
  drag.to = to;
  mark.hidden = !to;
  if (!to) return;
  const box = $('words-wrap').getBoundingClientRect();
  mark.style.left = `${to.left - scrollX - box.left - 2}px`; mark.style.top = `${to.top - scrollY - box.top - 1}px`;
  mark.style.width = `${to.width + 4}px`; mark.style.height = `${to.height + 2}px`;
}
function dragScroll() {
  if (!drag || !drag.moved) return;
  const y = drag.at[1], foot = $('player-box').getBoundingClientRect().top - 40, by = y < 90 ? -7 : y > foot ? 7 : 0;
  if (by) { window.scrollBy({ top: by, behavior: 'instant' }); dragTo(); }
  drag.timer = setTimeout(dragScroll, 16);
}
document.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  drag.at = [e.clientX, e.clientY];
  if (!drag.moved) {
    if (Math.hypot(e.clientX + scrollX - drag.x, e.clientY + scrollY - drag.y) < 6) return;
    if (playing) stopPlaying(); // the page would follow the song, away from the chord
    const q = drag.b.getBoundingClientRect();
    drag.moved = true; drag.home = { left: q.left + scrollX, bottom: q.bottom + scrollY }; drag.places = dropPlaces(drag.i);
    drag.b.classList.add('lifted');
    dragScroll();
  }
  dragTo();
});
function endDrag(drop) {
  if (!drag) return;
  const { b, i, to, moved, timer } = drag;
  clearTimeout(timer);
  drag = null;
  if (!moved) return;
  mark.hidden = true;
  b.style.transform = ''; b.classList.remove('lifted');
  // The click that follows the drop isn't a tap on a chord.
  const swallow = (e) => { e.preventDefault(); e.stopPropagation(); };
  window.addEventListener('click', swallow, { capture: true, once: true });
  setTimeout(() => window.removeEventListener('click', swallow, true), 50);
  if (drop && to) putChord(i, to);
}
document.addEventListener('pointerup', (e) => { if (drag && e.pointerId === drag.id) endDrag(true); });
document.addEventListener('pointercancel', (e) => { if (drag && e.pointerId === drag.id) endDrag(false); });
wordsEl.addEventListener('keydown', (e) => {
  const b = e.target.closest('.w-chord');
  if (!song.chording || !b) return;
  if (e.key === 'Escape' && drag) { endDrag(false); return; }
  if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
  e.preventDefault(); e.stopPropagation();
  const i = Number(b.dataset.i), now = song.chords[i].start, places = dropPlaces(i);
  // The syllable it stands on now, then the one before or after it.
  const here = places.reduce((best, p, k) => (best < 0 || Math.abs(p.time - now) < Math.abs(places[best].time - now) ? k : best), -1);
  const on = here >= 0 && Math.abs(places[here].time - now) < 0.3;
  const right = e.key === 'ArrowRight', to = on ? places[here + (right ? 1 : -1)] : right ? places.find((p) => p.time > now) : [...places].reverse().find((p) => p.time < now);
  if (to) putChord(i, to);
});
// All of it as plain text: to paste other words, or to move lines. It opens at
// the line you were on, and closing it brings you back to the same line.
const topLine = () => { const el = [...wordsEl.children].find((p) => p.dataset.l !== undefined && p.getBoundingClientRect().bottom > 120); return el ? Number(el.dataset.l) : 0; };
$('words-text').addEventListener('click', () => {
  if (openWord) closeField();
  const line = topLine(), lines = linesText(song.words).split('\n');
  song.writing = true;
  wordsInput.value = lines.join('\n');
  wordsNote('');
  showView();
  const at = lines.slice(0, line).reduce((n, l) => n + l.length + 1, 0);
  wordsInput.focus({ preventScroll: true });
  wordsInput.setSelectionRange(at, at);
  wordsInput.scrollTop = Math.max(0, (wordsInput.scrollHeight / lines.length) * line - 40);
  $('words-box').scrollIntoView({ block: 'nearest' });
});
wordsInput.addEventListener('input', showWordsBox);
// Their own words in place of the found ones: an empty box to paste into.
function swapWords() {
  song.writing = true; song.swapping = true; song.unread = false;
  wordsInput.value = '';
  wordsNote('');
  showView();
  $('words-box').scrollIntoView({ block: 'nearest' });
  wordsInput.focus({ preventScroll: true });
}
$('words-paste').addEventListener('click', swapWords);
$('words-swap').addEventListener('click', () => { if (openWord) closeField(); swapWords(); });
$('words-back').addEventListener('click', () => {
  song.swapping = false;
  if (song.words.length) { song.writing = false; showView(); $('words-edit').focus({ preventScroll: true }); return; }
  wordsInput.value = linesText(song.heardWords);
  showView();
  wordsInput.focus({ preventScroll: true });
});
// The text in the box becomes the song's words: each one heard in the song
// stands where it is sung, the others between them, on the voice's attacks.
const onVoice = (lines, lang) => (song.sound ? fitWords(lines, song.sound.attacks, lang) : lines);
function placeText() {
  const text = wordsInput.value.trim();
  if (!text || hearingWords || !(song.writing || !song.words.length)) return;
  if (song.words.length) remember();
  const first = song.chords.find((c) => c.root !== null), lang = guessLang(text) || song.wordsLang || settings.lang;
  song.words = onVoice(matchText(wordsInput.value, allTimes(song.words, song.heardWords), { seconds: song.seconds, from: first ? first.start : 0, lang, voice: song.sound && song.sound.on }), lang);
  song.writing = false; song.swapping = false; song.loose = true;
  if (!song.words.some((l) => l.words.length)) song.words = [];
  showView();
}
// Then the model reads the person's words along with the voice, so the ones it
// had misheard stand where they are sung too. With another song's words (the two
// share under an eighth, the right ones over a fifth) there is nothing to read.
const OTHER_SONG = 0.17, ALL_HEARD = 0.98;
async function placeExactly() {
  const mine = song, share = knownShare(mine.words);
  if (!mine.sound || hearingWords || share < OTHER_SONG || share > ALL_HEARD) return;
  const stop = hearingWords = new AbortController(), words = mine.words, track = $('words-bar').parentElement, lang = wordsLang();
  track.classList.add('waiting'); $('words-bar').style.width = '';
  song.writing = true;
  wordsNote(tf('wordsPlacing', { p: 0 }));
  showView();
  $('words-cancel').focus({ preventScroll: true });
  let placed = null;
  try {
    placed = await placeWords(words, mine.sound, { signal: stop.signal, onProgress: (p) => { track.classList.remove('waiting'); $('words-bar').style.width = `${Math.round(p * 100)}%`; wordsNote(tf('wordsPlacing', { p: Math.round(p * 100) }), true); } });
  } catch (e) { if (e.message !== 'cancelled') console.warn('placing the words:', e.message); } // they stay about where they are sung
  if (hearingWords !== stop || song !== mine) return;
  hearingWords = null;
  if (placed) song.words = onVoice(keepPace(placed, words, lang, mine.sound.on), lang);
  song.writing = false;
  wordsNote('');
  showView();
}
// After pasting: how well it went, when their words aren't just what was found.
function tellMatch(share) {
  if (song.heardWords && song.words.length && share >= ROUGH && linesText(song.words) !== linesText(song.heardWords)) tell(tf('wordsMatched', { p: Math.round(share * 100) }));
}
$('words-done').addEventListener('click', async () => {
  const line = wordsInput.value.slice(0, wordsInput.selectionStart).split('\n').filter((l) => l.trim()).length - 1, again = song.words.length > 0;
  if (wordsInput.value.trim()) placeText(); else { remember(); song.words = []; song.writing = false; showView(); }
  if (!song.words.length) return;
  const mine = song, share = knownShare(song.words);
  await placeExactly();
  if (song !== mine || song.writing) return;
  tellMatch(share);
  $('words-edit').focus({ preventScroll: true });
  const el = again && wordsEl.querySelector(`[data-l="${line}"]`);
  if (el) window.scrollBy({ top: el.getBoundingClientRect().top - window.innerHeight * 0.3, behavior: 'auto' });
});
// The bigger model wants more memory than phones and tablets give a page.
const canBigWords = !window.matchMedia('(pointer: coarse)').matches && !(navigator.deviceMemory < 4);
const wordsModel = () => (canBigWords && settings.bigWords ? 'big' : 'usual');
// How many words are wrong, measured on songs with known words (shared/vendor/whisper/README.md).
const wrongShare = (model, lang) => ({ en: ['shareThird', 'shareQuarter'], es: ['shareThird', 'shareQuarter'], it: ['shareHalf', 'shareThird'] }[lang] || ['shareMany', 'shareMany'])[model === 'big' ? 1 : 0];
function showWordsModel() {
  $('big-row').hidden = $('big-hint').hidden = !canBigWords;
  $('big-switch').setAttribute('aria-checked', String(settings.bigWords));
  $('auto-row').hidden = !canHearWords();
  $('auto-switch').setAttribute('aria-checked', String(settings.autoWords));
}
$('auto-switch').addEventListener('click', () => { settings.autoWords = !settings.autoWords; save(); showWordsModel(); });
$('big-switch').addEventListener('click', () => { settings.bigWords = !settings.bigWords; save(); showWordsModel(); showWordsBox(); if (settings.bigWords) loadAhead(); });
// Found: the vocals are taken out of the song first (clearer words), then listened
// to. Words the person gave stay as they are, and only take their times from it.
// ahead: true on the loading screen: they go under the chords right away.
async function findWords({ ahead: early = false } = {}) {
  if (!song || hearingWords) return;
  const mine = song, model = wordsModel(), stop = hearingWords = new AbortController(), track = $('words-bar').parentElement;
  const given = wordsInput.value.trim() && wordsInput.value.trim() !== linesText(mine.heardWords || []).trim();
  let part = 0; // separating the vocals, then finding the words
  const bar = (p) => { $('words-bar').style.width = `${Math.round(p * 100)}%`; if (early) { wordsAt = (part + p) / 2; if (stage === 'tools') showStage(); } };
  bar(0);
  track.classList.add('waiting'); $('words-bar').style.width = '';
  wordsNote(t('wordsStart'));
  showView();
  if (!early) $('words-cancel').focus();
  let error = null;
  try {
    if (!song.split && canSplit()) {
      wordsNote(tf('wordsFirst', { p: 0 }));
      if (splitting) { while (splitting && !stop.signal.aborted) await new Promise((done) => setTimeout(done, 200)); }
      else {
        const halt = () => { if (splitting) splitting.abort(); };
        stop.signal.addEventListener('abort', halt);
        await separate((p, downloading) => { track.classList.remove('waiting'); if (!early || !downloading) bar(p); wordsNote(downloading ? t('splitDownload') : tf('wordsFirst', { p: Math.round(p * 100) }), p > 0); });
        stop.signal.removeEventListener('abort', halt);
      }
    }
    if (stop.signal.aborted || song !== mine) throw new Error('cancelled');
    part = 1;
    track.classList.add('waiting'); $('words-bar').style.width = '';
    wordsNote(t('wordsStart'));
    const began = performance.now();
    let downloading = false;
    const { lines, lang, sound } = await hearWords(mine.vocals || mine.buffer, {
      model,
      signal: stop.signal,
      onDownload: (p) => { if (p < 1 && performance.now() - began > 400) { downloading = true; track.classList.remove('waiting'); wordsNote(t('wordsDownload'), p > 0.02); if (!early) bar(p); } else if (p >= 1) downloading = false; },
      onProgress: (p) => { if (downloading) return; track.classList.remove('waiting'); bar(p); wordsNote(tf('wordsHearing', { p: Math.round(p * 100) }), p > 0.02); },
    });
    if (song === mine && !stop.signal.aborted) {
      if (lines.length) {
        lines.forEach((l) => l.words.forEach((w) => { w.known = true; }));
        // With the instruments in it, the attacks are the drums' as well.
        mine.sound = sound && { ...sound, attacks: mine.vocals ? sound.attacks : [] };
        mine.heardWords = onVoice(lines, lang); mine.heardModel = model; mine.wordsLang = lang; if (!early) mine.loose = true;
        if (!given) { if (mine.words.length) { remember(); mine.words = []; } wordsInput.value = linesText(lines); wordsNote(tf('wordsCheck', { share: t(wrongShare(model, lang)) })); }
      } else error = 'wordsNone';
    }
  } catch (e) { if (e.message !== 'cancelled') { console.error(e); error = e.message === 'download' ? 'splitOffline' : 'wordsFailed'; } }
  if (hearingWords !== stop) return;
  hearingWords = null;
  if (song !== mine) return;
  song.writing = true; song.noWords = error;
  if (stop.signal.aborted) wordsNote('');
  if (error) wordsNote(t(error));
  const inside = $('words-busy').contains(document.activeElement);
  if (early && !error && !stop.signal.aborted) {
    const { changed, loose } = song;
    wordsNote('');
    placeText();
    song.changed = changed; song.loose = loose; // nothing of the person's own to lose
    song.unread = song.words.length > 0;
    showView();
    if (!views.result.hidden && song.view !== 'words') tell(t('wordsReady'));
    return;
  }
  if (given && !error && !stop.signal.aborted) {
    wordsNote('');
    placeText();
    const share = knownShare(song.words);
    await placeExactly();
    if (song !== mine || song.writing) return;
    tellMatch(share);
    if (inside) $('words-edit').focus({ preventScroll: true });
    return;
  }
  showView();
  if (inside) (wordsInput.value && song.heardWords ? $('words-done') : $('words-hear')).focus({ preventScroll: true });
}
$('words-hear').addEventListener('click', () => findWords());
$('rough-close').addEventListener('click', () => { song.unread = false; showView(); $('words-edit').focus({ preventScroll: true }); });
$('rough-match').addEventListener('click', () => {
  song.writing = true;
  wordsInput.value = linesText(song.words);
  findWords();
});
$('words-cancel').addEventListener('click', () => { if (hearingWords) hearingWords.abort(); });

// The options open above the chart, so a change is seen at once.
function showOptions(on) {
  $('options-panel').hidden = !on;
  $('options-btn').setAttribute('aria-expanded', String(on));
}
$('options-btn').addEventListener('click', () => {
  showSave(false); showOptions($('options-panel').hidden);
  if (phone.matches && !$('options-panel').hidden) $('options-panel').scrollIntoView({ block: 'nearest' });   // above the player
});
// What to keep, and how.
function showSave(on) {
  $('save-panel').hidden = !on;
  $('save-btn').setAttribute('aria-expanded', String(on));
}
$('save-btn').addEventListener('click', () => { showOptions(false); showSave($('save-panel').hidden); if (!$('save-panel').hidden) makeVoice(); });
$('project-btn').addEventListener('click', saveProject);

// How the bars are counted.
document.querySelectorAll('[data-per]').forEach((b) => b.addEventListener('click', () => { song.per = Number(b.dataset.per); song.loose = true; renderSheet(); }));
$('half-btn').addEventListener('click', () => { song.speed /= 2; song.loose = true; renderSheet(); });
$('double-btn').addEventListener('click', () => { song.speed *= 2; song.loose = true; renderSheet(); });

// The chord now, the next one and the beat now: lit on the chart, which
// follows the song while it plays.
let shownIndex = -2, shownBeat = -1;
function showNow(time) {
  if (song.view === 'words') showWord(time);
  const beat = song.chart && song.view === 'bars' ? beatAt(song.chart, time) : -1;
  if (beat !== shownBeat) {
    shownBeat = beat;
    sheetEl.querySelectorAll('.beat.on').forEach((b) => b.classList.remove('on'));
    const on = sheetEl.querySelector(`.beat[data-b="${beat}"]`);
    if (on) { on.classList.add('on'); if (playing) keepInView(on.closest('li')); }
  }
  const i = chordAt(song.chords, time);
  if (i === shownIndex) return;
  const prev = shownIndex;
  shownIndex = i;
  const now = song.chords[i], next = song.chords[i + 1];
  $('now-chord').innerHTML = now ? htmlOf(now) : '';
  $('next-chord').innerHTML = next ? htmlOf(next) : '';
  if (widePlayer.matches || phoneNow.matches) fitNow();
  // While a chord is being fixed only that one is marked.
  const fixing = editModal.style.display !== 'none' && editing >= 0, lit = fixing ? -1 : i;
  document.querySelectorAll('.fixing').forEach((b) => b.classList.remove('fixing'));
  if (fixing) document.querySelectorAll(`.seg[data-i="${editing}"], .w-chord[data-i="${editing}"]`).forEach((b) => b.classList.add('fixing'));
  sheetEl.querySelectorAll('.seg.now').forEach((b) => { b.classList.remove('now'); b.removeAttribute('aria-current'); });
  sheetEl.querySelectorAll(`.seg[data-i="${lit}"]`).forEach((b) => { b.classList.add('now'); b.setAttribute('aria-current', 'true'); });
  wordsEl.querySelectorAll('.w-chord.now').forEach((b) => b.classList.remove('now'));
  wordsEl.querySelectorAll(`.w-chord[data-i="${lit}"]`).forEach((b) => b.classList.add('now'));
  if (playing && settings.sounds && prev !== -2 && now) playChord(now);
}
function relight() { if (song) { shownIndex = -2; showNow(currentTime()); } }
// The row playing stays in the upper part of the screen, with the next ones under it.
// Whoever scrolls it out of sight is looking ahead: the page stays there, until the song reaches the
// rows in sight, Play, a seek, or "Follow the song".
let rowShown = null, glidedAt = -Infinity;
const gliding = () => performance.now() - glidedAt < 1000;
function outOfSight(row) {
  const r = row.getBoundingClientRect();
  return r.bottom < 0 || r.top > $('player-box').getBoundingClientRect().top;
}
function glideTo(row) {
  glidedAt = performance.now();
  window.scrollBy({ top: row.getBoundingClientRect().top - window.innerHeight * 0.2, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
function keepInView(row) {
  if (row === rowShown) return;
  const before = rowShown;
  rowShown = row;
  if (before && before.isConnected && !gliding() && outOfSight(before)) { showFollow(); return; }
  const r = row.getBoundingClientRect(), bottom = $('player-box').getBoundingClientRect().top;
  const bar = $('sheet-bar'), top = getComputedStyle(bar).position === 'sticky' ? bar.offsetHeight + 8 : 8;
  if (r.top < top || r.bottom + r.height > bottom) glideTo(row);
  showFollow();
}
function showFollow() {
  const btn = $('follow-btn'), had = document.activeElement === btn;
  btn.hidden = !(playing && rowShown && rowShown.isConnected && !gliding() && outOfSight(rowShown));
  if (had && btn.hidden) playBtn.focus({ preventScroll: true });
}
// The bar over the chart gets a background only while it lies over the rows.
function showStuck() {
  const bar = $('sheet-bar');
  bar.classList.toggle('stuck', bar.getBoundingClientRect().top <= 0 && getComputedStyle(bar).position === 'sticky');
}
window.addEventListener('scroll', () => { if (playing) showFollow(); showStuck(); }, { passive: true });
$('follow-btn').addEventListener('click', () => { if (rowShown && rowShown.isConnected) glideTo(rowShown); showFollow(); });

function jumpTo(time) {
  const was = playing;
  if (was) stopPlaying();
  position = Math.max(0, Math.min(song.seconds, time));
  shownIndex = -2; rowShown = null;
  updatePosition();
  if (was) play();
}
function step(dir) {
  if (!song || !song.chords.length) return;
  const i = chordAt(song.chords, currentTime());
  const to = Math.max(0, Math.min(song.chords.length - 1, (i < 0 ? 0 : i) + dir));
  jumpTo(song.chords[to].start + 0.001);
}
$('prev-btn').addEventListener('click', () => step(-1));
$('next-btn').addEventListener('click', () => step(1));

// A chord that isn't playing: go there (or to that bar of a held chord). The one playing: fix it.
sheetEl.addEventListener('click', (e) => {
  const b = e.target.closest('.seg');
  if (!b) return;
  const i = Number(b.dataset.i);
  if (song.adding) { const beat = beatUnder(e); if (beat) addAt(song.chart.beats[Number(beat.dataset.b)]); return; }
  if (b.classList.contains('now') || song.chording) { openEdit(i, sheetEl.querySelector(`.seg[data-i="${i}"]`)); return; }
  jumpTo(Number(b.dataset.t) + 0.001);
});

// --- PLAYING ---
const player = createSongPlayer();
let playing = false, position = 0, ticker = null;
const currentTime = () => (playing ? Math.min(song.seconds, player.time()) : position);
async function play() {
  if (!song || song.reason === 'short') return;
  playing = true;
  showPlaying();
  if (position >= song.seconds - 0.05) position = 0;
  const ready = player.play(position);
  if (settings.sounds) startAudio().then(loadPiano).catch(() => {});
  shownIndex = shownBeat = -2; shownWord = ''; rowShown = null;   // follows from here at once
  clearInterval(ticker);
  ticker = setInterval(() => {
    if (player.time() >= song.seconds) { stopPlaying(); position = song.seconds; }
    updatePosition();
  }, 40);
  keepAwake(true);
  try { if (!await ready) return; } catch (e) { console.error(e); stopPlaying(); return; }
  // The chord already sounding when you press Play.
  setTimeout(() => { if (playing && settings.sounds) { const c = song.chords[chordAt(song.chords, currentTime())]; if (c) playChord(c); } }, 90);
}
function stopPlaying() {
  if (playing) position = currentTime();
  playing = false;
  clearInterval(ticker); ticker = null;
  player.stop();
  if (rack) rack.instruments.piano.releaseAll();
  showPlaying();
  stillHere();
  keepAwake(wantsAwake());
}
const toggle = () => (playing ? stopPlaying() : play());
playBtn.addEventListener('click', toggle);
function showPlaying() {
  playBtn.classList.toggle('playing', playing);
  playBtn.setAttribute('aria-pressed', String(playing));
  playLabel.textContent = t(playing ? 'pause' : 'play');
  playLabel.dataset.other = t(playing ? 'play' : 'pause');
  $('sheet-bar').classList.toggle('free', playing); showStuck();
  if (!playing) showFollow();
}

function updatePosition() {
  if (!song) return;
  const heard = currentTime(), now = posHeld() ? Number(posSlider.value) : heard;   // a held handle shows its own place
  if (song.chords.length) showNow(heard);
  if (!posHeld()) {
    posSlider.max = song.seconds.toFixed(1);
    posSlider.value = now.toFixed(1);
  }
  posSlider.style.setProperty('--fill', `calc(12px + (100% - 24px) * ${song.seconds ? now / song.seconds : 0})`);
  timesEl.textContent = `${formatTime(now)} / ${formatTime(song.seconds)}`;
  posSlider.setAttribute('aria-valuetext', `${formatTime(now)} / ${formatTime(song.seconds)}`);
}
const posHeld = songSlider(posSlider, { playing: () => playing, show: updatePosition, jump: (seconds) => { if (song) jumpTo(seconds); } });

// The chords on a soft piano (Chord sounds, and Hear it while fixing).
let rack = null, rackLoading = null;
function loadPiano() {
  if (!rackLoading) rackLoading = createRack().then((r) => { rack = r; rack.setVolume(70); return r; }).catch((e) => { rackLoading = null; throw e; });
  return rackLoading;
}
function playChord(chord, length = null, loud = 0.45) {
  if (!rack) { loadPiano().catch(() => {}); return; }
  const notes = chordNotes(moveChord(chord, song.shift));
  if (!notes.length) return;
  const piano = rack.instruments.piano, at = Tone.now() + 0.02;
  piano.releaseAll(at);
  const dur = length || Math.min(2.5, Math.max(0.4, chord.end - chord.start));
  piano.triggerAttackRelease(notes.map(midiToFreq), dur, at, loud);
}
function setSounds(on) {
  settings.sounds = on;
  soundsSwitch.setAttribute('aria-checked', String(on));
  save();
  if (on && song) startAudio().then(loadPiano).catch(() => {});
  if (!on && rack) rack.instruments.piano.releaseAll();
}
soundsSwitch.addEventListener('click', () => setSounds(!settings.sounds));

// Keep the screen on while a song plays or is read (where the browser allows it), and on a phone also
// while its chords are read with both hands on the guitar: until five minutes after the last touch.
const STAY_ON = 5 * 60000, touchScreen = window.matchMedia('(pointer: coarse)');
let touchedAt = 0, sleepTimer = 0;
const inUse = () => touchScreen.matches && !views.result.hidden && performance.now() - touchedAt < STAY_ON;
const reading = () => !views.busy.hidden && stage !== 'all', wantsAwake = () => playing || reading() || inUse();
function stillHere() {
  touchedAt = performance.now();
  if (!touchScreen.matches || views.result.hidden) return;
  if (!sleepTimer) { keepAwake(true); napAfter(STAY_ON); }
}
function napAfter(ms) {
  sleepTimer = setTimeout(() => {
    const left = STAY_ON - (performance.now() - touchedAt);
    sleepTimer = 0;
    if (left > 0 && !views.result.hidden) napAfter(left); else keepAwake(wantsAwake());
  }, ms);
}
for (const type of ['pointerdown', 'keydown', 'scroll']) window.addEventListener(type, stillHere, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') keepAwake(wantsAwake()); });

// --- FIXING A CHORD ---
// Every change in the window starts again from the chords as they were when it
// opened (from), so trying a few never joins or loses its neighbours, and one
// Undo takes the whole window back.
let editing = -1, draft = null, allTypes = false, from = null, choices = [], allOpen = true;
// allOpen: the notes and types are shown; a chord less sure first asks only "is it right?"
// Work a saved file doesn't hold yet: song.changed for what Undo can take back (each step keeps
// what it was before), song.loose for the rest (the name, the beats, words written or heard).
const remember = () => { song.history.push({ words: song.words, chords: song.chords, fixed: new Set(song.fixed), anchors: song.anchors, keys: song.keys, changed: song.changed }); song.changed = true; };
const unsavedWork = () => song.changed || song.loose;
const rootNames = () => {
  // The 12 notes spelled as chords in this key would be.
  const out = [];
  const key = shownKey(keyAt(song.keys, song.chords[editing] ? song.chords[editing].start : 0));
  for (let r = 0; r < 12; r++) out.push(chordName(moveChord({ root: r, type: 'maj' }, song.shift), key, solfege()).root);
  return out;
};
function openEdit(i, opener) {
  if (!song || !song.chords[i]) return;
  startFix(song.chords, i);
  modals.open(editModal, opener);
  relight();
}
// A chord the tool missed. It is only there once you say which one it is.
function addAt(time, opener) {
  song.adding = false;
  showView();
  const got = splitAt(song.chords, time);
  if (!got) { // a chord already begins there
    const i = song.chords.reduce((best, c, k) => (Math.abs(c.start - time) < Math.abs(song.chords[best].start - time) ? k : best), 0);
    openEdit(i, opener);
    return;
  }
  startFix(got.chords, got.i, song.chords);
  modals.open(editModal, opener);
  relight();
}
// base: the chords without the new one, when it is being added.
function startFix(chords, i, base = null) {
  const c = chords[i];
  editing = base ? chordAt(base, c.start) : i;
  draft = { root: c.root, type: c.type || 'maj', bass: c.bass };
  from = { chords, base, fixed: new Set(song.fixed), i, changed: false };
  choices = !base && asks(c) ? [{ root: c.root, type: c.type, bass: c.bass }, ...(c.others || [])].map((o) => ({ ...o, start: c.start })) : [];
  allTypes = CHORD_TYPES.some((ty) => ty.more && ty.id === c.type);
  allOpen = !choices.length;
  $('join-btn').disabled = i >= chords.length - 1;
  stopPlaying(); // to hear the chord by itself; the place in the song stays
  renderEdit();
  readyCompare();
  relight();
}
// The other chords just like this one was, but those you fixed or said were right.
const settled = (c) => song.fixed.has(c.start) || !!c.sure;
function alike() {
  const was = from.chords[from.i];
  if (from.base || was.root === null || sameChord(was, draft)) return 0;
  return from.chords.filter((c, k) => k !== from.i && sameChord(c, was) && !from.fixed.has(c.start) && !c.sure).length;
}
// A new chord one beat earlier or later, while it stays inside the one it cuts.
function nudged(dir) {
  if (!from.base) return null;
  const at = from.chords[from.i].start, beats = song.chart.beats.filter((b) => (dir < 0 ? b < at - 0.05 : b > at + 0.05));
  const got = beats.length ? splitAt(from.base, dir < 0 ? beats[beats.length - 1] : beats[0]) : null;
  return got && got.i === from.i ? got : null;
}
function showActions() {
  const others = alike();
  // On computers the row keeps its place, so the choices don't move under the mouse.
  const hold = others > 0 && allOpen && !from.base && matchMedia('(min-width: 900px)').matches;
  $('join-btn').hidden = $('bar-btn').hidden = !!from.base || (others > 0 && !hold);
  $('join-btn').parentElement.hidden = others > 0 && !hold;
  $('join-btn').parentElement.style.visibility = hold ? 'hidden' : '';
  $('early-btn').hidden = $('late-btn').hidden = !from.base;
  $('early-btn').disabled = !nudged(-1); $('late-btn').disabled = !nudged(1);
  $('every-btn').hidden = !others;
  if (others) $('every-btn').textContent = tf('everywhere', { n: others + 1, chord: plainOf(from.chords[from.i]) });
  $('skip-btn').hidden = !reviewing;
  if (reviewing) { const left = toReview().filter((k) => song.chords[k].start !== from.chords[from.i].start).length; $('skip-btn').textContent = left ? tf('skipLeft', { n: left }) : t('skip'); }
}
function renderEdit() {
  $('edit-title').textContent = tf(from.base ? 'newTitle' : choices.length ? 'askTitle' : 'editTitle', { time: formatTime(from.chords[from.i].start) });
  const names = rootNames();
  $('unsure-row').hidden = !choices.length;
  $('edit-all').hidden = !allOpen; $('edit-more').hidden = allOpen;
  $('edit-done').textContent = t(choices.length ? 'rightChord' : 'done');
  showCompare(); showActions();
  $('other-grid').innerHTML = choices.map((c, k) => `<button type="button" class="choice" role="radio" aria-checked="${sameChord(c, draft)}" data-k="${k}" aria-label="${plainOf(c)}">${htmlOf(c)}</button>`).join('');
  $('root-grid').innerHTML = names.map((n, r) => `<button type="button" class="choice" role="radio" aria-checked="${draft.root === r}" data-root="${r}" aria-label="${prettyName(n)}">${accidentalHtml(n)}</button>`).join('');
  const types = CHORD_TYPES.filter((ty) => allTypes || !ty.more);
  $('type-grid').innerHTML = [...types.map((ty) => ty.id), 'none'].map((id) => {
    const on = id === 'none' ? draft.root === null : draft.root !== null && draft.type === id;
    const label = id === 'none' ? t('tNone') : TYPE_KEYS[id] ? t(TYPE_KEYS[id]) : prettyChordHtml(CHORD_TYPES.find((ty) => ty.id === id).suffix);
    return `<button type="button" class="choice${id === 'none' || TYPE_KEYS[id] ? ' wide' : ''}" role="radio" aria-checked="${on}" data-type="${id}">${label}</button>`;
  }).join('') + (allTypes ? '' : `<button type="button" class="choice" data-more>${t('moreTypes')}</button>`);
  const bass = $('bass-select');
  bass.innerHTML = `<option value="">${t('bassSame')}</option>` + names.map((n, r) => `<option value="${r}">${prettyName(n)}</option>`).join('');
  bass.value = draft.bass === null || draft.bass === undefined ? '' : String(draft.bass);
  bass.disabled = draft.root === null;
  ['other-grid', 'root-grid', 'type-grid'].forEach((id) => oneStop($(id)));
  setupCustomSelects();
}
const sameChord = (a, b) => a.root === b.root && (a.root === null || (a.type === b.type && (a.bass ?? null) === (b.bass ?? null)));
function applyDraft() {
  const c = from.chords[from.i];
  if (from.changed) { song.changed = song.history.pop().changed; from.changed = false; }
  song.chords = from.base || from.chords;
  song.fixed = new Set(from.fixed);
  if (!sameChord(c, draft)) {
    remember();
    from.changed = true;
    song.fixed.add(c.start);
    song.chords = setChord(from.chords, from.i, draft);
  }
  editing = Math.max(0, chordAt(song.chords, c.start));
  renderSheet();
}
$('other-grid').addEventListener('click', (e) => {
  const b = e.target.closest('[data-k]');
  if (!b) return;
  draft = { ...choices[Number(b.dataset.k)] };
  if (CHORD_TYPES.some((ty) => ty.more && ty.id === draft.type)) allTypes = true;
  applyDraft(); renderEdit(); hearDraft();
  $('other-grid').querySelector(`[data-k="${b.dataset.k}"]`).focus();
});
// A new chord doesn't take the bass note of the one it cuts.
const freshBass = () => { if (from.base && sameChord(draft, from.chords[from.i])) draft.bass = null; };
$('root-grid').addEventListener('click', (e) => {
  const b = e.target.closest('[data-root]');
  if (!b) return;
  freshBass();
  draft.root = Number(b.dataset.root);
  if (!draft.type) draft.type = 'maj';
  applyDraft(); renderEdit(); hearDraft();
  $('root-grid').querySelector(`[data-root="${draft.root}"]`).focus();
});
$('type-grid').addEventListener('click', (e) => {
  if (e.target.closest('[data-more]')) { allTypes = true; renderEdit(); $('type-grid').querySelector('[data-type="sus2"]').focus(); return; }
  const b = e.target.closest('[data-type]');
  if (!b) return;
  freshBass();
  if (b.dataset.type === 'none') { draft.root = null; draft.bass = null; }
  else { if (draft.root === null) draft.root = song.chords[editing].root ?? (song.key ? song.key.tonic : 0); draft.type = b.dataset.type; }
  applyDraft(); renderEdit(); hearDraft();
  $('type-grid').querySelector(`[data-type="${b.dataset.type}"]`).focus();
});
$('bass-select').addEventListener('change', () => {
  const v = $('bass-select').value;
  draft.bass = v === '' ? null : Number(v);
  applyDraft(); showCompare(); showActions(); hearDraft();
});
// A chord just chosen is heard; while the song and the chord take turns, they go on with it.
const hearDraft = () => { if (draft.root === null) stopCompare(); else compare('chord', comparing && comparing.both); };
for (const [id, dir] of [['early-btn', -1], ['late-btn', 1]]) $(id).addEventListener('click', () => {
  const got = nudged(dir);
  if (!got) return;
  Object.assign(from, got);
  applyDraft(); renderEdit(); readyCompare();
});
// The same mistake all over the song: changed in one go, and undone in one go.
$('every-btn').addEventListener('click', () => {
  if (from.changed) { song.changed = song.history.pop().changed; from.changed = false; }
  song.chords = from.chords; song.fixed = new Set(from.fixed);
  remember();
  const at = from.chords[from.i].start, { chords, starts } = setEverywhere(from.chords, from.i, draft, settled);
  song.chords = chords;
  starts.forEach((s) => song.fixed.add(s));
  editing = Math.max(0, chordAt(chords, at));
  renderSheet();
  tell(tf('changedAll', { n: starts.length }));
  endFix(at);
});

// The less sure chords one after the other, from where the song is.
let reviewing = null; // { skipped: Set of start times }
const toReview = () => song.chords.map((c, i) => i).filter((i) => song.chords[i].unsure && !reviewing.skipped.has(song.chords[i].start));
$('review-btn').addEventListener('click', (e) => {
  if (!settings.check) $('check-switch').click();
  reviewing = { skipped: new Set() };
  const list = toReview(), now = currentTime();
  if (!list.length) { reviewing = null; return; }
  const i = list.find((k) => song.chords[k].end > now + 0.01) ?? list[0];
  jumpTo(song.chords[i].start + 0.001);
  openEdit(i, e.currentTarget);
});
$('skip-btn').addEventListener('click', () => { const at = from.chords[from.i].start; reviewing.skipped.add(at); endFix(at); });
// This chord is done: the window closes, or goes on to the next less sure one.
function endFix(at) {
  const list = reviewing ? toReview() : [];
  if (!list.length) { if (reviewing && !reviewing.skipped.size) tell(t('allChecked')); modals.hideAll(); return; }
  startFix(song.chords, list.find((i) => song.chords[i].start > at) ?? list[0]);
  jumpTo(from.chords[from.i].start + 0.001);
  $('edit-done').focus();
}
$('edit-more').addEventListener('click', () => { allOpen = true; renderEdit(); $('root-grid').querySelector('[tabindex="0"]').focus(); });

// --- IS IT THIS CHORD? The song's own moment without the voice, then the chord on the piano ---
const LONGEST = 4, AROUND = 7.9; // seconds heard, and given to the splitter (one piece of its)
const clip = createSongPlayer();
let comparing = null; // { both, part: 'song', 'chord' or null between them }
let clips = new Map(), clipSong = null, clipWork = null; // clipId(chord) -> { buffer, voice }
const clipId = (c) => `${c.start} ${c.end}`;
const askedChord = () => from.chords[from.i];
const clipLength = (c) => Math.max(0.4, Math.min(LONGEST, c.end - c.start, song.seconds - c.start));
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
function cut(buffer, at, seconds) {
  const rate = buffer.sampleRate, a = Math.max(0, Math.round(at * rate)), n = Math.max(1, Math.min(buffer.length - a, Math.round(seconds * rate)));
  const out = new AudioBuffer({ numberOfChannels: buffer.numberOfChannels, length: n, sampleRate: rate });
  for (let ch = 0; ch < out.numberOfChannels; ch++) out.getChannelData(ch).set(buffer.getChannelData(ch).subarray(a, a + n));
  return out;
}
// About as loud as the piano's chord: a finished song is much louder.
function level(buffer, to = 0.085) {
  let sum = 0, n = 0;
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) for (const x of buffer.getChannelData(ch)) { sum += x * x; n++; }
  const by = Math.min(2, to / (Math.sqrt(sum / n) || 1));
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) { const d = buffer.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] *= by; }
  return buffer;
}
// Only these few seconds are split, so it's quick. Where it can't be, the song as it is.
function songClip(c) {
  if (clipSong !== song) { clips = new Map(); clipSong = song; }
  const id = clipId(c);
  if (clips.has(id)) return Promise.resolve(clips.get(id));
  if (clipWork && clipWork.id === id) return clipWork.done;
  dropClip();
  const mine = song, length = clipLength(c), keep = (buffer, voice) => { const got = { buffer: level(buffer), voice }; if (clips.size > 11) clips.delete(clips.keys().next().value); clips.set(id, got); return got; };
  if (song.band) return Promise.resolve(keep(cut(song.band, c.start, length), false));
  if (!canSplit()) return Promise.resolve(keep(cut(song.buffer, c.start, length), true));
  const stop = new AbortController(), began = performance.now();
  const start = Math.max(0, Math.min(c.start + length / 2 - AROUND / 2, song.seconds - AROUND));
  const work = clipWork = { id, stop };
  compareNote('compareCleaning');
  work.done = splitSong(cut(song.buffer, start, AROUND), { signal: stop.signal, onDownload: (p) => { if (clipWork === work && p < 1 && performance.now() - began > 400) compareNote('downloadFirst', p); else if (clipWork === work && p >= 1) compareNote('compareCleaning'); } })
    .then((out) => cut(out.instrumental, c.start - start, length), (e) => { if (e.message === 'cancelled') throw e; console.warn('compare:', e.message); return null; })
    .then((buffer) => {
      if (clipWork === work) { clipWork = null; compareNote(buffer ? '' : 'compareVoice'); }
      const got = song === mine && clipSong === mine && buffer ? keep(buffer, false) : { buffer: level(buffer || cut(mine.buffer, c.start, length)), voice: !buffer };
      if (editing >= 0 && song === mine) showCompare(got);
      return got;
    });
  work.done.catch(() => {});
  return work.done;
}
function dropClip() { if (clipWork) { clipWork.stop.abort(); clipWork = null; compareNote(''); } }
function compareNote(key, p = null) { const el = $('compare-note'), text = key ? t(key) + (p ? ` ${Math.round(p * 100)}%` : '') : ''; el.setAttribute('aria-live', p ? 'off' : 'polite'); el.textContent = text; }
// When the window opens: made ready at once, unless it would start a download nobody asked for.
async function readyCompare() {
  const c = askedChord();
  stopCompare(); dropClip(); compareNote('');
  loadPiano().catch(() => {});
  if (song.band) { songClip(c).then(showCompare); return; }
  const kept = await splitIsHere();
  if (kept && editing >= 0 && modals.current() === editModal && askedChord() === c) songClip(c).catch(() => {});
}
function showCompare(got = song && clipSong === song ? clips.get(clipId(askedChord())) : null) {
  const part = comparing && comparing.part;
  $('compare-btn').classList.toggle('playing', !!comparing);
  $('compare-btn').setAttribute('aria-pressed', String(!!comparing));
  $('compare-song').classList.toggle('on', part === 'song'); $('compare-chord').classList.toggle('on', part === 'chord');
  $('compare-voice').textContent = t((got && got.voice) || !canSplit() ? 'compareWith' : 'compareWithout');
  $('compare-name').innerHTML = draft.root === null ? t('tNone') : htmlOf({ ...draft, start: askedChord().start });
  $('compare-chord').disabled = draft.root === null;
}
function stopCompare() {
  if (!comparing) return;
  comparing = null;
  clip.stop();
  if (rack) rack.instruments.piano.releaseAll();
  showCompare();
}
// first: 'song' or 'chord'; both: they take turns until stopped.
async function compare(first, both) {
  if (comparing) stopCompare();
  const mine = comparing = { both, part: null }, c = askedChord(), on = () => comparing === mine;
  clip.wake();
  const tone = startAudio();
  showCompare();
  try {
    for (let part = first; on(); part = part === 'song' ? 'chord' : 'song') {
      if (part === 'song') {
        const got = await songClip(c);
        if (!on()) return;
        if (clip.buffer !== got.buffer) { clip.buffer = got.buffer; clip.setParts([{ id: 'clip', buffer: got.buffer, limit: !got.voice }]); }
        clip.setSemitones(song.shift);
        mine.part = part; showCompare(got);
        await clip.play(0);
        while (on() && clip.time() < got.buffer.duration) await pause(25);
        if (on()) clip.stop();
      } else if (draft.root !== null) {
        await tone; await loadPiano();
        if (!on()) return;
        mine.part = part; showCompare();
        const length = Math.max(1.2, Math.min(2.5, clipLength(c)));
        playChord({ ...draft, start: 0, end: length }, length, 0.75);
        await pause(length * 1000);
      }
      if (!on()) return;
      mine.part = null; showCompare();
      if (!both || draft.root === null) break;
      await pause(300);
    }
  } catch (e) { if (e.message !== 'cancelled') console.error(e); }
  if (on()) stopCompare();
}
$('compare-btn').addEventListener('click', () => { if (comparing) stopCompare(); else compare('song', true); });
$('compare-song').addEventListener('click', () => compare('song', false));
$('compare-chord').addEventListener('click', () => compare('chord', false));
$('join-btn').addEventListener('click', () => {
  if (editing < 0 || editing >= song.chords.length - 1) return;
  remember();
  song.fixed.add(song.chords[editing].start);
  song.chords = joinNext(song.chords, editing);
  renderSheet();
  modals.hideAll();
});
// The bars are counted again from this chord.
$('bar-btn').addEventListener('click', () => {
  if (editing < 0) return;
  const at = song.chords[editing].start;
  remember();
  // The newest one wins over those less than a bar away.
  const bar = song.chart.per * 60 / song.chart.bpm;
  song.anchors = [...song.anchors.filter((a) => Math.abs(a - at) > bar * 0.9), at];
  renderSheet();
  modals.hideAll();
});
// Done on a chord shown as less sure: you heard it, so it loses its question mark.
$('edit-done').addEventListener('click', () => {
  const at = from.chords[from.i].start;
  if (!from.base && editing >= 0 && asks(song.chords[editing])) {
    remember();
    song.chords = song.chords.map((c, i) => { if (i !== editing) return c; const { unsure, others, ...kept } = c; return { ...kept, sure: true }; });
    renderSheet();
  }
  endFix(at);
});
$('undo-btn').addEventListener('click', () => {
  const had = document.activeElement === $('undo-btn');
  if (!song || !song.history.length) return;
  ({ words: song.words, chords: song.chords, fixed: song.fixed, anchors: song.anchors, keys: song.keys, changed: song.changed } = song.history.pop());
  renderSheet();
  if (had && $('undo-btn').hidden) ['chords-edit', 'words-edit', 'play-btn'].map($).find((b) => b.getClientRects().length)?.focus({ preventScroll: true });
});

// What you see, as text or as a PDF: the bars, or the words with their chords.
const showsWords = () => song.view === 'words' && !song.writing && song.rows.length > 0;
const shortOf = (i) => (song.chords[i].root === null ? 'N.C.' : plainOf(song.chords[i]));
const keyFact = () => (song.key ? `${t('keyLabel')}: ${keyPlain(shownKey(song.key))}${keysAfter(keyPlain)}${song.shift ? ` (${tf('keyRecording', { key: keyPlain(song.key) })})` : ''}` : '');
$('pdf-btn').addEventListener('click', () => {
  const title = song.title.trim() || t('title');
  const facts = [keyFact(), song.chart.steady ? `${song.chart.bpm} ${t('bpmUnit')}` : ''];
  const keys = new Map(song.keys.filter((k) => k.time > 0).map((k) => [song.chords.findIndex((c) => Math.abs(c.start - k.time) < 0.01), tf('keyFrom', { key: keyPlain(shownKey(k.key)) })]));
  if (openWord) closeField();
  placeText();
  // With words, the PDF always has them: alone, or after the bars when those are on the screen.
  const rows = song.words.length ? layWords({ lines: song.words, chords: song.chords, seconds: song.seconds, lang: wordsLang(), beat: song.chart && song.chart.steady ? 60 / song.chart.bpm : undefined }) : null;
  const bytes = rows && song.view === 'words' ? wordsPdf({ title, facts, rows, name: shortOf }) : barsPdf({ title, facts, chart: song.chart, name: shortOf, keys, rows });
  download(new Blob([bytes], { type: 'application/pdf' }), `${fileTitle()}.pdf`);
  tell(t('pdfSaved'));
});
$('file-name').addEventListener('input', () => { if (song) { song.title = $('file-name').value; song.loose = true; } });
$('file-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('file-name').blur(); });
const copyText = () => (keyFact() ? `${keyFact()}\n` : '') + (showsWords() ? `\n${songText({ rows: song.rows, name: shortOf })}` : chartText(song.chart, shortOf));
$('copy-btn').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(copyText()); tell(t(showsWords() ? 'copiedWords' : 'copied')); } catch { tell(t('copyFailed')); }
});
// Select all and copy: the page's own text would be a heap of loose names, so it gives what Copy gives.
// A part that was selected by hand stays the browser's.
document.addEventListener('copy', (e) => {
  if (!song || views.result.hidden || modals.current() || document.activeElement?.closest('input, textarea, [contenteditable]')) return;
  const sel = getSelection(), shown = [sheetEl, wordsEl].find((el) => el.getClientRects().length);
  if (!shown || sel.isCollapsed || !sel.containsNode(shown, false)) return;
  e.preventDefault();
  e.clipboardData.setData('text/plain', copyText());
  tell(t(showsWords() ? 'copiedWords' : 'copied'));
});

// --- GIVING IT A SONG ---
const fileInput = $('file-input');
$('choose-btn').addEventListener('click', () => { hideProblem($('start-error')); fileInput.click(); });
const projectInput = $('project-input');
$('open-project').addEventListener('click', () => projectInput.click());
projectInput.addEventListener('change', () => { const f = projectInput.files && projectInput.files[0]; projectInput.value = ''; openFile(f); });
fileInput.addEventListener('change', () => { const f = fileInput.files && fileInput.files[0]; fileInput.value = ''; openFile(f); });
$('cancel-btn').addEventListener('click', cancelBusy);

// A YouTube link (computers, where a tab can be listened to): the video plays
// in the page from youtube-nocookie.com (nothing loads before a link is
// pasted) and this tab is listened to. Commands go to the player by postMessage.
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
$('youtube-tip').hidden = canListenToTab();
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
// The whole song: from the start, until the video ends (or 10 minutes).
$('yt-find').addEventListener('click', () => {
  listenToVideo(Math.min(WHOLE_SONG_MAX, ytDuration > 0 ? Math.ceil(ytDuration) + 2 : WHOLE_SONG_MAX), 0);
});
// Or 30 seconds from where the video is.
$('yt-short').addEventListener('click', () => listenToVideo(LISTEN_SECONDS, ytDuration && ytAt > ytDuration - 3 ? 0 : ytAt));
let tellSong = null; // what the player says goes here while a video is being heard
function followSong(from, silent, onState) {
  const mine = listener;
  tellSong = recordSong({ listener: mine, command: ytCommand, id: ytId, duration: ytDuration, from, silent, sound: ytSound, onState, alive: () => listener === mine });
}
// Heard by the tool, not by you: the browser keeps this tab out of the speakers.
$('yt-silent-row').hidden = !canListenSilently();
const showYtSilent = () => $('yt-silent').setAttribute('aria-checked', String(settings.ytSilent));
$('yt-silent').addEventListener('click', () => { settings.ytSilent = !settings.ytSilent; showYtSilent(); save(); });
showYtSilent();
// How long it will take, as soon as the player says how long the video is.
function showYtHow() {
  $('yt-whole-hint').textContent = ytDuration > 0 && ytDuration <= WHOLE_SONG_MAX ? tf('ytHowLong', { time: formatTime(ytDuration) }) : t('ytHow');
}
let ytDuration = 0, ytAt = 0, ytTitle = '', ytSound = {}, asking = 0; // ytSound: { muted, volume }
// A new video: the player is asked to tell about itself until it answers. Not only
// once its page has loaded, which on a slow computer comes after it already plays.
function askPlayer() {
  ytDuration = ytAt = 0; ytTitle = ''; ytSound = {}; showYtHow();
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
  // An ad may tell its own name and length while it plays.
  const mine = !info.videoData || !info.videoData.video_id || info.videoData.video_id === ytId;
  if (listener && tellSong) { tellSong(info); return; }
  if (mine && typeof info.duration === 'number' && info.duration > 0 && (!ytDuration || Math.abs(info.duration - ytDuration) < 2) && info.duration !== ytDuration) { ytDuration = info.duration; showYtHow(); }
  if (mine && typeof info.currentTime === 'number') ytAt = info.currentTime;
  if (mine && info.videoData && typeof info.videoData.title === 'string') ytTitle = info.videoData.title.slice(0, 120);
});
$('yt-close').addEventListener('click', () => {
  ytId = ''; $('yt-frame').src = 'about:blank'; $('yt-view').hidden = true; $('yt-input').value = '';
  if (listener) cancelBusy();
});
$('stop-early-btn').addEventListener('click', () => { if (listener) listener.stop(); });
// Leaving a song with changes that are nowhere else: ask first.
let leaveFor = null;
// goal: what the button that leaves is called after saving.
let leaveGoal = 'anotherSong', leaveTurn = 0;
let going = false; // said yes to leaving the page: the browser doesn't ask again
const longRead = () => reading() && performance.now() - readStarted >= 60000;
// The song being read would be lost. The window closes by itself when the reading ends.
let askingRead = false;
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
  if (song && wordsInput.value.trim() && !song.words.length) song.loose = true;
  if (!song || !unsavedWork()) { go(); return; }
  stopPlaying();
  leaveFor = go;
  leaveGoal = goal;
  leaveTurn++;
  leaveStep('ask');
  modals.open(leaveModal, opener);
}
// Saving never leaves by itself: nobody can tell whether the file arrived. The window
// then asks to look for it, and leaving becomes its main button. step: ask, saving, saved;
// or reading: there is nothing to save yet.
function leaveStep(step) {
  const saved = step === 'saved', read = step === 'reading', save = $('leave-save'), go = $('leave-now');
  const say = (el, key) => { el.dataset.i18n = key; el.innerHTML = t(key); };
  say($('leave-title'), saved ? 'savedTitle' : 'leaveTitle');
  say($('leave-body'), saved ? 'savedBody' : read ? 'leaveReading' : 'leaveBody');
  say(save, saved ? 'saveAgain' : step === 'saving' ? 'saving' : 'saveProject');
  say(go, saved ? leaveGoal : read ? 'leaveAnyway' : 'leaveNow');
  askingRead = false;
  save.hidden = read;
  $('leave-stay').classList.toggle('btn-primary', read);
  save.toggleAttribute('aria-disabled', false);
  if (step === 'saving') save.setAttribute('aria-disabled', 'true');
  save.classList.toggle('btn-primary', !saved);
  go.classList.toggle('btn-primary', saved);
}
$('leave-save').addEventListener('click', async () => {
  if ($('leave-save').getAttribute('aria-disabled')) return;
  const turn = leaveTurn;
  leaveStep('saving');
  let done = false;
  try { done = await saveProject(); } catch { /* the page says what went wrong */ }
  if (turn === leaveTurn && modals.current() === leaveModal) leaveStep(done ? 'saved' : 'ask');
});
document.querySelector('.home-btn').addEventListener('click', (e) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;   // a new tab: this page stays
  const opener = e.currentTarget;
  e.preventDefault();
  const go = () => { going = true; goHome(opener); };
  if (longRead()) askReading(go, opener); else leaving(go, opener, 'goHome');
});
$('leave-stay').addEventListener('click', () => modals.hideAll());
$('leave-now').addEventListener('click', () => { if (song) song.changed = song.loose = false; modals.hideAll(false); leaveFor(); });
// Work not saved, or a minute of reading, would be lost.
window.addEventListener('beforeunload', (e) => { if (!going && ((song && unsavedWork()) || longRead())) { e.preventDefault(); e.returnValue = ''; } });
window.addEventListener('pageshow', () => { going = false; });
$('again-btn').addEventListener('click', (e) => leaving(() => {
  stopPlaying();
  dropSong();
  song = null; position = 0; wordsInput.value = '';
  show('start');
  $('choose-btn').focus();
}, e.currentTarget));
// Drop a file anywhere on the start screen (computers).
songDrop({
  zone: $('drop-zone'), onStart: () => !views.start.hidden, can: () => !busy && !modals.current(),
  take: (file) => { if (!views.start.hidden) openFile(file); else if (song) leaving(() => { stopPlaying(); openFile(file); }); },
});

// --- SETTINGS, ABOUT AND PATREON WINDOWS ---
const modals = createModalManager({
  modals: [settingsModal, aboutModal, helpModal, supportModal, editModal, leaveModal],
  // A changed chord was drawn again: the focus goes to the new one.
  onHidden: (was) => { if (was.includes(editModal)) { stopCompare(); dropClip(); reviewing = null; relight(); } setTimeout(() => { if ((document.activeElement === document.body || !document.activeElement.getClientRects().length) && song && !modals.current() && editing >= 0) { const el = (song.view === 'words' ? wordsEl : sheetEl).querySelector(`[data-i="${editing}"]:not(.held)`); if (el) el.focus({ preventScroll: true }); } }); },
  escapeAction: (m) => (m === supportModal && support.locked() ? 'ignore' : 'hide'),
});
closeOnBackdrop(modals);
document.querySelectorAll('.modal-header .close-btn').forEach((b) => b.addEventListener('click', () => modals.hideAll()));
// Listening or playing counts as use, so the Patreon window never interrupts it.
const support = createSupportPrompt({ dialog: supportModal, modals, t, isBusy: () => playing, isWorking: () => busy || !views.busy.hidden || !!splitting || !!hearingWords });
$('settings-btn').addEventListener('click', (e) => modals.open(settingsModal, e.currentTarget));
aboutAndHelp(modals);

themeSelect.innerHTML = THEMES.map(([value, key]) => `<option value="${value}" data-i18n="${key}"></option>`).join('');
langSelect.innerHTML = LANGUAGES.map((l) => `<option value="${l}">${LANGUAGE_NAMES[l]}</option>`).join('');
themeSelect.addEventListener('change', () => { settings.theme = themeSelect.value; applyTheme(settings.theme); redraw(); wait.redraw(); snake.redraw(); save(); saveLook({ theme: settings.theme }); });
langSelect.addEventListener('change', () => { settings.lang = langSelect.value; applyLanguage(); save(); saveLook({ lang: settings.lang }); });
const showNames = () => { if (song) showResult(); };
const pressNames = () => [...namesSeg.children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.names === noteNames())));
[...namesSeg.children].forEach((b) => b.addEventListener('click', () => { settings.names = b.dataset.names; save(); saveLook({ names: settings.names }); pressNames(); showNames(); }));
watchNames((names) => { settings.names = names; pressNames(); showNames(); });
watchLook((look) => {
  if (look.theme !== settings.theme) { settings.theme = themeSelect.value = look.theme; applyTheme(look.theme); redraw(); wait.redraw(); snake.redraw(); setupCustomSelects(); }
  if (look.lang !== settings.lang) { settings.lang = langSelect.value = look.lang; applyLanguage(); }
});

function applyLanguage() {
  pressNames();
  retellProblem($('start-error'));
  i18n.apply();
  showWordsModel();
  if (song) showWordsBox();
  wordsInput.placeholder = t('wordsPlaceholder');
  showPlaying();
  showGameSound();
  wait.redraw(); showStage(); snake.redraw();
  showYtHow();
  if (song) showResult();
  setupCustomSelects();
}

// A choice is one stop for Tab: on what is chosen.
function oneStop(group) {
  const all = [...group.querySelectorAll('[role=radio]')], on = all.find((b) => b.getAttribute('aria-checked') === 'true');
  all.forEach((b) => { b.tabIndex = !on || b === on ? 0 : -1; });
}

// --- KEYBOARD: Space play/pause, ← → chords, E fix, O choose a file ---
let spaceHandled = false;
document.addEventListener('keydown', (e) => {
  // Cmd or Ctrl+Z is the Undo button, except where it undoes typing.
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z' && !e.defaultPrevented && !modals.current() && !views.result.hidden && !$('undo-btn').hidden
    && !document.activeElement?.closest('input:not([type="range"]), textarea, [contenteditable], .custom-select')) { e.preventDefault(); $('undo-btn').click(); return; }
  if (modals.current() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  const el = document.activeElement;
  const inSelect = !!(el && el.closest && el.closest('.custom-select'));
  if (inSelect || (el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && el.type !== 'range')))) return;
  // Chord Snake: arrows or WASD turn, Space starts and pauses.
  if (!views.busy.hidden) {
    const dir = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' }[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (dir && snake.running) { e.preventDefault(); snake.turn(dir); return; }
    if (e.key === ' ' && !(el && el.tagName === 'BUTTON')) { e.preventDefault(); if (!snake.running) playGame(); else if (snake.paused) snake.resume(); else snake.pause(); return; }
  }
  const onResult = !views.result.hidden && song;
  // Space plays, unless Tab brought the person to a button.
  if (e.key === ' ' && onResult) {
    if (spaceIsFor(playBtn)) return;
    e.preventDefault(); spaceHandled = true;
    if (!e.repeat) toggle();
    return;
  }
  if (onResult && !(el && el.type === 'range') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); step(e.key === 'ArrowLeft' ? -1 : 1); return; }
  if ((e.key === 'e' || e.key === 'E') && onResult && !e.repeat) {
    const i = chordAt(song.chords, currentTime());
    if (i >= 0) { e.preventDefault(); openEdit(i, (song.view === 'words' ? wordsEl : sheetEl).querySelector(`[data-i="${i}"]`)); }
  }
  if ((e.key === 'a' || e.key === 'A') && onResult && song.chords.length && !e.repeat) {
    e.preventDefault();
    addAt(song.chart.beats.reduce((best, b) => (Math.abs(b - currentTime()) < Math.abs(best - currentTime()) ? b : best)));
    return;
  }
  if ((e.key === 'o' || e.key === 'O') && views.busy.hidden && !e.repeat) { leaving(() => { stopPlaying(); fileInput.click(); }, el); }
});
// Choices where one is on: one stop for Tab, the arrows go from one to the next.
document.addEventListener('keydown', (e) => {
  const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], el = document.activeElement;
  if (!dir || !el || el.getAttribute('role') !== 'radio' || !tabbedTo(el)) return;
  const all = [...el.closest('[role=radiogroup]').querySelectorAll('[role=radio]')].filter((b) => !b.disabled);
  const next = all[(all.indexOf(el) + dir + all.length) % all.length];
  e.preventDefault(); e.stopPropagation();
  next.focus(); next.click();
}, true);
document.addEventListener('keyup', (e) => { if (e.key === ' ' && spaceHandled) { e.preventDefault(); spaceHandled = false; } });

// --- START ---
applyTheme(settings.theme);
themeSelect.value = settings.theme;
langSelect.value = settings.lang;
soundsSwitch.setAttribute('aria-checked', String(settings.sounds));
$('check-switch').setAttribute('aria-checked', String(settings.check));
try {
  if (localStorage.getItem(WORDS_MARK)) { settings.autoWords = false; save(); markWords(false); showProblem($('start-error'), () => t('wordsCrashed')); }
} catch { /* private window */ }
placeMix();
applyLanguage();
startGlass();
show('start');
registerHubWorker();
