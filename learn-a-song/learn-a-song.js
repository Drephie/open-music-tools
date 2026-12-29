/* learn-a-song/learn-a-song.js: Learn a Song (spec: specs/learn-a-song.md).
 * A song's chords come from shared/song-reader.js (the Chord Finder's engine) or
 * from a Chord Finder project file. Which keys and fingers: ./shapes.js. What there
 * is to learn, in which order: ./lesson.js. The song, slowed and looped:
 * ./practice-player.js. Listening to a real piano: shared/chord-ear.js.
 * This file is the screen: opening a song, the four steps (chords, changes,
 * slowly, with the song), the keys, options and windows.
 * The song, its chords and what was learned are never stored: only the settings.
 */
import { decodeFile, listen, canListenToTab, canListenSilently } from '../shared/analysis.js';
import { createYouTube } from '../shared/youtube.js';
import { formatTime } from '../shared/analysis-rules.js';
import { readSongSound } from '../shared/song-reader.js';
import { isProject, readProject } from '../shared/project-file.js';
import { readSong } from '../shared/project.js';
import { chordName, chordAt, keyAt, moveKey } from '../shared/chords.js';
import { layOut } from '../shared/bars.js';
import { midiToFreq, pc } from '../shared/theory.js';
import { startAudio, createRack } from '../shared/sound.js';
import { startChordEar } from '../shared/chord-ear.js';
import { planShapes, noteName, shapesOf, LOW, HIGH, LEFT_LOW } from './shapes.js';
import { playedChords, chordCards, mainChords, changeCards, stepsBetween, songPieces, beatsLeft, allKeys } from './lesson.js';
import { createPracticePlayer } from './practice-player.js';
import { createKeyboard } from '../shared/ui/keyboard.js';
import { LANGUAGES, mergeStrings, createI18n } from '../shared/ui/i18n.js';
import { HUB_STRINGS } from '../shared/ui/strings.js';
import { setupCustomSelects } from '../shared/ui/select.js';
import { createModalManager } from '../shared/ui/modal.js';
import { prettyName, prettyChord, prettyChordHtml, accidentalHtml } from '../shared/ui/accidentals.js';
import { THEMES, LANGUAGE_NAMES, PATREON_URL, DESIGNER_URL, REPO_URL, loadSettings, saveSettings, applyTheme, aboutAndHelp, closeOnBackdrop, createSupportPrompt, loadLook, saveLook, watchLook, hubNames, watchNames, songSlider, songDrop, showProblem, hideProblem, retellProblem, spaceIsFor, waitTitle } from '../shared/ui/page.js';
import { registerHubWorker } from '../shared/offline.js';
import { createSongWait } from '../shared/ui/song-wait.js';
import { drawHands } from './hands.js';
import { startGlass } from '../shared/ui/glass.js';
import { createMicNotice, micErrorKey } from '../shared/ui/mic-notice.js';
import { pageSound } from '../shared/audio-session.js';
import { keepAwake } from '../shared/wake-lock.js';
import { LEARN_STRINGS } from './strings.js';

const $ = (id) => document.getElementById(id);
const SETTINGS_KEY = 'learn-a-song.settings.v1';
const LONGEST = 900; // seconds of song; more than that isn't one song
const LONGEST_VIDEO = 600, EARLY_STOP = 15; // s of a video, and before "Done, use this"

pageSound({ isPlaying: () => playing || !!ear || !!listener, stop: () => { if (playing) stopPlaying(); stopEar(); } });

// --- SETTINGS (never the song, its chords, your shapes or what you learned) ---
const speedOr = (x, other) => (Number.isInteger(x) && x >= 40 && x <= 100 ? x : other);
const yes = (x, other) => (typeof x === 'boolean' ? x : other);
function readSettings() {
  const s = loadSettings(SETTINGS_KEY);
  return {
    hands: s.hands === 'right' ? 'right' : 'both', simple: yes(s.simple, false), sounds: yes(s.sounds, true), ytSilent: yes(s.ytSilent, false), keyNames: yes(s.keyNames, true),
    bars: [2, 4, 8].includes(s.bars) ? s.bars : 4, slow: speedOr(s.slow, 60), fast: speedOr(s.fast, 100),
    volume: Number.isInteger(s.volume) && s.volume >= 0 && s.volume <= 100 ? s.volume : 100,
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
  strings: mergeStrings(HUB_STRINGS, LEARN_STRINGS),
  getLang: () => settings.lang,
  vars: { patreon: PATREON_URL, instagram: DESIGNER_URL, repo: REPO_URL },
});
const { t, tf } = i18n;

const views = { start: $('start-view'), busy: $('busy-view'), lesson: $('lesson-view') };
function show(view) {
  for (const [name, el] of Object.entries(views)) el.hidden = name !== view;
  $('yt-view').hidden = !yt.id || !(view === 'start' || (view === 'busy' && listener));
  $('yt-view').classList.toggle('listening', view === 'busy');
  $('mic-off').hidden = $('stop-early-btn').hidden = !listener;
  placeBars();
  keepAwake(wantsAwake());
  if (view !== 'busy') waitTitle(null);
}
const optionsModal = $('options-modal'), settingsModal = $('settings-modal'), aboutModal = $('about-modal'), helpModal = $('help-modal'), supportModal = $('support-modal');
const themeSelect = $('theme-select'), langSelect = $('lang-select'), namesSeg = $('names-seg'), shapeSelect = $('shape-select');

// --- THE SONG ---
// song: { title, buffer, seconds, chords, keys, beats, per, speed, anchors, shift, simple,
//   chart (shared/bars.js), picks: { chord: inversion } you chose, learned: Set of card keys,
//   played (the chords as you play them), plan (their shapes), chordCards, changeCards, pieces }
let song = null, job = 0, stopReading = null, listener = null, busy = false;
let step = 1, at = 0, side = 0; // the step, the card in it, and which chord of a change is shown
const player = createPracticePlayer();

function startError(key, vars = {}) {
  busy = false;
  if (song) { show('lesson'); say(tf(key, vars)); return; }
  showProblem($('start-error'), () => tf(key, vars));
  show('start');
}
const wait = createSongWait($('busy-wait'), { tool: () => t('title') });
drawHands($('hands-pic'));
function setBusy(key, p = null) {
  wait.sound(null); wait.say(() => t(key)); wait.progress(p);
}

function startWork() {
  stopPlaying(); stopEar();
  busy = true;
  hideProblem($('start-error'));
  $('hands-pic').classList.toggle('one', settings.hands === 'right');
  return ++job;
}
async function openFile(file) {
  if (!file) return;
  const my = startWork();
  show('busy');
  setBusy('reading');
  let buffer = null, fields = null;
  try {
    if (/\.omt$/i.test(file.name) || isProject(new Uint8Array(await file.slice(0, 12).arrayBuffer()))) {
      setBusy('openingProject');
      try {
        const project = readProject(await file.arrayBuffer());
        if (project && project.kind === 'chord-finder' && project.audio.byteLength) {
          buffer = await decodeFile(new Blob([project.audio], { type: String(project.data.audioType || '') }));
          fields = readSong(project.data, buffer.duration);
        }
      } catch (e) { console.warn('project:', e.message); }
      if (my !== job) return;
      if (!fields) { startError('badProject'); return; }
    } else {
      try { buffer = await decodeFile(file); } catch { if (my === job) startError('badFile'); return; }
      if (my !== job) return;
      if (buffer.duration > LONGEST) { startError('tooLong', { max: LONGEST / 60 }); return; }
      fields = await readChords(buffer, file.name.replace(/\.[a-z0-9]{2,4}$/i, ''), my);
      if (!fields) return;
    }
  } catch (e) { console.error(e); if (my === job) startError('failed'); return; }
  teach(fields, buffer);
}
// The chords of a sound, found here on the device. null: it was stopped, or there is nothing to
// learn in it and the page has said so.
async function readChords(buffer, title, my, { video = false } = {}) {
  setBusy('loadingEngine', 0);
  const mine = (f) => (...args) => { if (my === job) f(...args); };
  stopReading = new AbortController();
  const reading = wait.reading(buffer, { download: () => t('downloadFirst'), why: () => t('loadingWhy'), listening: () => t('listening'), then: () => t('thenLearn') });
  const fields = await readSongSound(buffer, { signal: stopReading.signal, onStage: mine(reading.onStage), onProgress: mine(reading.onProgress) });
  if (my !== job || !fields) return null;
  if (fields.reason === 'short') { startError('tooShort'); return null; }
  if (video && fields.reason === 'silent') { startError('silentVideo'); return null; }
  return { ...fields, title, shift: 0, per: null, speed: 1, anchors: [] };
}
function teach(fields, buffer) {
  if (!fields.chords.some((c) => c.root !== null)) { startError('noChords'); return; }
  busy = false;
  song = { ...fields, buffer, picks: {}, learned: new Set() };
  song.chart = layOut(song);
  player.setSong(buffer, song.shift);
  step = 1; at = 0; side = 0; piece = null; position = 0;
  plan();
  show('lesson');
  waitTitle.done(t);
  render();
  loadPiano().catch(() => {});
  $('hear-btn').focus({ preventScroll: true });
}
function cancelWork() {
  job++; busy = false;
  if (listener) { listener.cancel(); listener = null; }
  if (stopReading) { stopReading.abort(); stopReading = null; }
  show(song ? 'lesson' : 'start');
  if (!song) $('choose-btn').focus();
}
$('cancel-btn').addEventListener('click', cancelWork);

// Which shapes, and so which cards: again after every change of hands, chords or shape.
function plan() {
  song.played = playedChords(song.chords, { simple: settings.simple, shift: song.shift });
  song.keysNow = song.keys.map((k) => ({ ...k, key: moveKey(k.key, song.shift) }));
  song.plan = planShapes(song.played, { hands: settings.hands, simple: settings.simple, picks: song.picks });
  song.cards = { 1: chordCards(song.played, song.plan), 2: changeCards(song.played, song.plan) };
  song.pieces = songPieces(song.chart, settings.bars);
  // The keys on screen: as far as this song's shapes go.
  const top = Math.max(HIGH, ...song.plan.filter(Boolean).map((s) => s.right[s.right.length - 1]));
  song.top = [1, 3, 6, 8, 10].includes(top % 12) ? top + 1 : top;
  // On a phone only the keys this song needs, so they are wide: at least eight, middle C among them.
  const right = song.plan.filter(Boolean).flatMap((s) => s.right), isBlack = (m) => [1, 3, 6, 8, 10].includes(m % 12);
  let lo = Math.min(60, ...right), hi = Math.max(60, ...right);
  if (isBlack(lo)) lo--;
  if (isBlack(hi)) hi++;
  const whites = () => { let n = 0; for (let m = lo; m <= hi; m++) if (!isBlack(m)) n++; return n; };
  for (let up = true; whites() < 8; up = !up) { if (up) do hi++; while (isBlack(hi)); else do lo--; while (isBlack(lo)); }
  song.few = [lo, hi];
}
const replan = () => {
  if (!song) return;
  const card = cardsNow()[at], key = card && card.key;
  plan();
  const again = cardsNow().findIndex((c) => c.key === key);
  at = Math.max(0, again);
  if (step > 2) { at = 0; shown = -2; }
  render();
};

// --- NAMES ---
const keyOf = (chord) => (song ? keyAt(song.keysNow, chord.start ?? 0) : null);
const nameOf = (chord) => chordName(chord, keyOf(chord), solfege()).text;
const plainOf = (chord) => (chord.root === null ? t('noChord') : prettyChord(nameOf(chord)));
const htmlOf = (chord) => (chord.root === null ? '–' : prettyChordHtml(nameOf(chord)));
const noteOf = (note, chord) => prettyName(noteName(pc(note), chord, keyOf(chord), solfege()));
const white = (midi) => chordName({ root: pc(midi), type: 'maj', bass: null }, null, solfege()).root;
const middleName = () => white(60);
const long = (chord) => (plainOf(chord).length > 7 ? ' longest' : plainOf(chord).length > 5 ? ' long' : plainOf(chord).length > 3 ? ' mid' : '');
const escaped = (s) => { const e = document.createElement('span'); e.textContent = s; return e.innerHTML; };

// --- THE KEYS ---
const wide = window.matchMedia('(min-width: 720px)');
// A phone, upright or on its side: its own layout (learn-a-song.css, "The lesson on a phone").
const phone = window.matchMedia('(max-width: 600px) and (orientation: portrait), (pointer: coarse) and (orientation: landscape) and (max-height: 500px)');
const sideways = window.matchMedia('(orientation: landscape)');
const longKeyboard = () => wide.matches && !phone.matches;
// There the song's name and Options stand in the top bar, in place of the tool's name; on its side the steps too.
function placeBars() {
  const on = phone.matches && !!song && !views.lesson.hidden, header = document.querySelector('.tool-header'), last = header.lastElementChild;
  document.body.classList.toggle('on-phone', on);
  const bar = document.querySelector('.song-bar'), put = (el, home, before) => { if (el.parentElement !== home) home.insertBefore(el, before); };
  if (on) put(bar, header, last); else put(bar, views.lesson, views.lesson.firstElementChild);
  if (on && sideways.matches) put($('steps'), header, last); else put($('steps'), views.lesson, views.lesson.querySelector('.lesson'));
}
const keyboards = {
  main: createKeyboard($('kb-main'), { lo: LOW, hi: HIGH, onPress: tapKey, middle: () => tf('middleAria', { middle: middleName() }) }),
  left: createKeyboard($('kb-left'), { lo: LEFT_LOW, hi: LEFT_LOW + 11, onPress: tapKey }),
};
let drawn = '';
// One long keyboard where there is room; on a phone each hand has its own.
function setRanges() {
  const both = settings.hands === 'both', together = both && longKeyboard(), few = phone.matches && song;
  const want = `${together} ${both} ${few ? song.few : song ? song.top : HIGH}`;
  $('left-block').hidden = !both || together || phone.matches;
  $('main-label').hidden = false;
  if (want === drawn) return;
  drawn = want;
  if (few) keyboards.main.range(...song.few); else keyboards.main.range(together ? LEFT_LOW : LOW, song ? song.top : HIGH);
}
// chord, shape: null for a silence. other: the shape the hand comes from or goes to.
let lit = null; // { chord, shape, other, heard, missing }
function showKeys(chord, shape, { other = null, heard = null, missing = [] } = {}) {
  lit = { chord, shape, other, heard, missing };
  const keys = [], common = other ? stepsBetween(other, shape).stays : [];
  if (shape) {
    const mark = (midi, hand, finger) => ({ midi, hand, finger, stays: common.includes(midi), heard: !!(heard && heard[pc(midi)]), missing: missing.includes(pc(midi)) });
    shape.right.forEach((midi, i) => keys.push(mark(midi, 'right', shape.fingers[i])));
    if (shape.left !== null) keys.push(mark(shape.left, 'left', shape.leftFinger));
    if (other) for (const midi of allKeys(other)) if (!keys.some((k) => k.midi === midi)) keys.push({ midi, from: true });
  }
  const names = (midi) => {
    if (shape && allKeys(shape).includes(midi)) return noteName(pc(midi), chord, keyOf(chord), solfege());
    return [1, 3, 6, 8, 10].includes(midi % 12) ? '' : white(midi);
  };
  keyboards.main.show(keys, names);
  keyboards.left.show(keys, names);
  // On a phone the left hand's one note is a line of words: any octave will do.
  const low = shape && shape.left !== null ? shape.left : null, line = $('left-line');
  line.hidden = !phone.matches || settings.hands !== 'both';
  line.disabled = low === null;
  line.classList.toggle('heard', low !== null && !!(heard && heard[pc(low)])); line.classList.toggle('missing', low !== null && missing.includes(pc(low)));
  const text = `<span class="hand-mark left" aria-hidden="true"></span><span>${escaped(t('leftHandName'))}: <strong>${low === null ? '–' : accidentalHtml(noteName(pc(low), chord, keyOf(chord), solfege()))}</strong></span>${low === null ? '' : `<small>${escaped(t('leftLower'))}</small>`}`;
  if (line.drawn !== text) { line.drawn = text; line.innerHTML = text; }
}

// --- SOUND: the piano ---
let rack = null, rackLoading = null;
function loadPiano() {
  if (!rackLoading) rackLoading = createRack().then((r) => { rack = r; setVolume(); return r; }).catch((e) => { rackLoading = null; throw e; });
  return rackLoading;
}
function setVolume() { player.setVolume(settings.volume / 100); if (rack) rack.setVolume(Math.round(settings.volume * 0.8)); }
async function piano(midis, { seconds = 1.8, after = 0, loud = 0.6 } = {}) {
  if (ear) ear.pause(after + 1.2); // it would hear us
  try { await startAudio(); await loadPiano(); } catch (e) { console.error(e); return; }
  rack.instruments.piano.triggerAttackRelease(midis.map(midiToFreq), seconds, Tone.now() + 0.02 + after, loud);
}
// For a finger, browsers count the lift, not the touch, as the tap that allows sound.
['pointerup', 'touchend'].forEach((ev) => window.addEventListener(ev, () => { if (window.Tone && Tone.context.state !== 'running' && song) startAudio().catch(() => {}); }, true));
$('left-line').addEventListener('click', () => { if (lit && lit.shape && lit.shape.left !== null) tapKey(lit.shape.left); });
function tapKey(midi) { piano([midi], { seconds: 1.4 }); }

let hearTimer = 0;
function hear() {
  clearTimeout(hearTimer);
  const card = cardsNow()[at];
  if (!card || step > 2) return;
  if (step === 1) { const s = card.shapes[0].shape; piano(allKeys(lit && lit.shape ? lit.shape : s)); return; }
  if (rack) rack.instruments.piano.releaseAll();
  side = 0; renderCard();
  piano(allKeys(card.from.shape), { seconds: 1 });
  hearTimer = setTimeout(() => { if (song && step === 2 && cardsNow()[at] === card) { side = 1; renderCard(); piano(allKeys(card.to.shape), { seconds: 1.6 }); armEar(); } }, 1100);
}
$('hear-btn').addEventListener('click', hear);

// --- THE STEPS ---
const cardsNow = () => (song && step <= 2 ? song.cards[step] : []);
const cardId = (n, card) => `${n} ${card.key}`;
const isLearned = (card, n = step) => song.learned.has(cardId(n, card));
const allLearned = () => cardsNow().every((c) => isLearned(c));

function setStep(n, { focus = false } = {}) {
  if (!song || n === step) return;
  stopPlaying();
  clearTimeout(hearTimer); clearTimeout(nextTimer);
  if (n > 2) stopEar();
  step = n; at = 0; side = 0; round = 0; shown = -2;
  if (n === 3 && piece === null) piece = firstPiece();
  position = n === 3 ? song.pieces[piece].start : 0;
  say('');
  render();
  armEar();
  if (focus) $('steps').querySelector('[aria-current]').focus({ preventScroll: true });
}
$('steps').addEventListener('click', (e) => { const b = e.target.closest('.step'); if (b) setStep(Number(b.dataset.step)); });

function goTo(i) {
  const n = cardsNow().length;
  if (!n) return;
  clearTimeout(hearTimer); clearTimeout(nextTimer);
  at = (i + n) % n; side = 0; round = 0;
  say('');
  renderCard();
  armEar();
}
$('cards').addEventListener('click', (e) => {
  const b = e.target.closest('.card');
  if (!b) return;
  const i = Number(b.dataset.i);
  if (step <= 2) { goTo(i); return; }
  const c = song.played[i], from = step === 3 ? song.pieces[piece].start : 0;
  jumpTo(Math.max(from, c.start));
});
// A finger across the words: the next chord or change, or the next piece.
{
  let from = null, swiped = false;
  const area = document.querySelector('.lesson');
  area.addEventListener('pointerdown', (e) => { swiped = false; from = phone.matches && e.pointerType === 'touch' && !e.target.closest('.kb, .cards, .play-box, .learn-row, .custom-select') ? { x: e.clientX, y: e.clientY } : null; });
  area.addEventListener('pointerup', (e) => {
    if (!from) return;
    const x = e.clientX - from.x, y = e.clientY - from.y;
    from = null;
    if (Math.abs(x) < 45 || Math.abs(x) < 2 * Math.abs(y)) return;
    swiped = true;
    if (step <= 2) { const to = at - Math.sign(x); if (to >= 0 && to < cardsNow().length) goTo(to); } else if (step === 3) setPiece(piece - Math.sign(x));
  });
  area.addEventListener('click', (e) => { if (swiped) { e.stopPropagation(); e.preventDefault(); swiped = false; } }, true);
}
// The next one still to learn, after this one.
function gotIt() {
  const cards = cardsNow(), card = cards[at];
  if (step > 2) return;
  if (!card || allLearned()) { setStep(step + 1, { focus: true }); return; }
  song.learned.add(cardId(step, card));
  let to = at;
  for (let k = 1; k <= cards.length; k++) if (!isLearned(cards[(at + k) % cards.length])) { to = (at + k) % cards.length; break; }
  const done = allLearned();
  if (!done) goTo(to); else { renderCard(); armEar(); }
  if (done) say(t(step === 1 ? 'allChords' : 'allChanges'));
}
$('got-btn').addEventListener('click', gotIt);

// The line under the chord: what it is about, or what just happened.
let saying = '';
function say(text) { saying = text; showSay(); }
function showSay() {
  let text = saying;
  if (!text && song) {
    if (step === 1) {
      const cards = song.cards[1], { n, percent } = mainChords(cards);
      text = n === cards.length ? (n === 1 ? t('leadAllOne') : tf('leadAll', { n })) : tf(n === 1 ? 'leadOne' : 'leadMain', { n, p: percent });
    } else if (step === 2) text = t(song.cards[2].length ? 'leadChanges' : 'noChanges');
    else if (song.played[shown] && song.plan[shown] && song.plan[shown].skipped) text = lowNote(song.played[shown]);
  }
  $('say').classList.toggle('lead', !saying);
  if ($('say').textContent !== text) $('say').textContent = text;
}
const lowNote = (chord) => tf('lowLeftOut', { note: noteOf(chord.bass, chord) });

function render() {
  if (!song) return;
  placeBars();
  $('now-names').dataset.now = t('nowLabel');
  $('song-name').textContent = song.title || t('title');
  $('simple-note').hidden = !song.simple;
  document.querySelectorAll('.step').forEach((b) => { if (Number(b.dataset.step) === step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
  setRanges();
  $('kb-main').setAttribute('aria-label', t(settings.hands === 'both' && longKeyboard() ? 'bothHandsAria' : 'rightHand'));
  $('kb-left').setAttribute('aria-label', t('leftHand'));
  $('main-label-text').textContent = t('rightHand');
  $('main-label').classList.toggle('both', settings.hands === 'both' && longKeyboard());
  $('which-hand').hidden = !(settings.hands === 'both' && longKeyboard());
  $('middle-hint').textContent = tf('middleHint', { middle: middleName() });
  document.querySelector('.hands').classList.toggle('no-names', !settings.keyNames);
  const learning = step <= 2;
  $('learn-row').hidden = !learning;
  $('play-box').hidden = learning;
  $('shape-box').hidden = step !== 1;
  $('next-box').hidden = learning;
  $('next-box').parentElement.classList.toggle('playing', !learning);
  $('also').hidden = !learning;
  $('piece-row').hidden = step !== 3;
  $('pos-row').hidden = step !== 4;
  if (learning) renderCard(true);
  else { renderPiece(); showSpeed(); showPlaying(); shown = -2; showNow(); }
}

let cardsDrawn = '';
function drawCards(list, label) {
  const html = list.map((c) => `<button class="card${c.done ? ' done' : ''}" data-i="${c.i}" aria-label="${escaped(c.aria)}${c.done ? `, ${t('learned')}` : ''}"><span>${c.html}</span>${c.done ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5 10 17.5 19 7"/></svg>' : ''}</button>`).join('');
  $('cards').setAttribute('aria-label', t(label));
  if (html === cardsDrawn) return;
  const held = document.activeElement && document.activeElement.closest('#cards') ? document.activeElement.dataset.i : null;
  cardsDrawn = html;
  $('cards').innerHTML = html;
  if (held !== null) { const b = $('cards').querySelector(`[data-i="${held}"]`); if (b) b.focus({ preventScroll: true }); }
}
function lightCard(i, smooth = true) {
  const row = $('cards');
  let on = null;
  row.querySelectorAll('.card').forEach((b) => { const now = Number(b.dataset.i) === i; if (now) { b.setAttribute('aria-current', 'true'); on = b; } else b.removeAttribute('aria-current'); });
  if (on) row.scrollTo({ left: on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2, behavior: smooth && !calm.matches ? 'smooth' : 'auto' });
}
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

function renderCard(fresh = false) {
  const cards = cardsNow(), card = cards[at];
  if (step === 1) drawCards(cards.map((c, i) => ({ i, html: htmlOf(c.chord), aria: plainOf(c.chord), done: isLearned(c) })), 'cardsChords');
  else drawCards(cards.map((c, i) => ({ i, html: `${htmlOf(c.from.chord)}<i aria-hidden="true">→</i>${htmlOf(c.to.chord)}`, aria: tf('thenAria', { a: plainOf(c.from.chord), b: plainOf(c.to.chord) }), done: isLearned(c) })), 'cardsChanges');
  lightCard(at, !fresh);
  $('got-btn').textContent = t(!card || allLearned() ? (step === 1 ? 'toChanges' : 'toSlow') : 'gotIt');
  $('hear-btn').disabled = $('listen-btn').disabled = !card;
  if (!card) { $('now-names').innerHTML = ''; $('also').innerHTML = ''; showKeys(null, null); showSay(); return; }
  if (step === 1) {
    const { shape } = card.shapes[Math.min(side, card.shapes.length - 1)];
    $('now-names').innerHTML = `<p class="now-name${long(card.chord)}">${htmlOf(card.chord)}</p>`;
    renderShape(card);
    showKeys(card.chord, shape);
    renderAlso(card, shape);
  } else {
    const sides = [card.from, card.to], here = sides[side], there = sides[1 - side];
    $('now-names').innerHTML = sides.map((s, i) => `${i ? '<span class="arrow" aria-hidden="true">→</span>' : ''}<button class="now-name pickable${long(s.chord)}" data-side="${i}" aria-pressed="${i === side}">${htmlOf(s.chord)}</button>`).join('');
    showKeys(here.chord, here.shape, { other: there.shape });
    renderMoves(card.from, card.to); // the dashed keys: where the fingers go, then where they came from
  }
  showSay();
}
$('now-names').addEventListener('click', (e) => {
  const b = e.target.closest('[data-side]');
  if (!b) return;
  clearTimeout(hearTimer);
  side = Number(b.dataset.side);
  renderCard();
  $('now-names').querySelector(`[data-side="${side}"]`).focus({ preventScroll: true });
  piano(allKeys((side ? cardsNow()[at].to : cardsNow()[at].from).shape));
});

// --- SHAPES ---
const INVERSIONS = ['basic', 'inv1', 'inv2', 'inv3'];
let shapeDrawn = '';
function renderShape(card) {
  const n = shapesOf(card.chord, settings.hands), picked = song.picks[card.key];
  const list = [['', t('closest')], ...INVERSIONS.slice(0, n).map((k, i) => [String(i), t(k)])];
  const now = `${settings.lang} ${n} ${picked ?? ''}`;
  if (now === shapeDrawn) return;
  shapeDrawn = now;
  shapeSelect.innerHTML = list.map(([v, name]) => `<option value="${v}">${name}</option>`).join('');
  shapeSelect.value = picked === undefined ? '' : String(picked);
  setupCustomSelects();
}
shapeSelect.addEventListener('change', () => {
  const card = cardsNow()[at];
  if (!card || step !== 1) return;
  if (shapeSelect.value === '') delete song.picks[card.key]; else song.picks[card.key] = Number(shapeSelect.value);
  side = 0; shapeDrawn = '';
  replan();
  armEar();
  piano(allKeys(cardsNow()[at].shapes[0].shape));
});
// The shape you see, and the others the song needs.
function renderAlso(card, shape) {
  if (shape.skipped) { $('also').innerHTML = `<span>${escaped(lowNote(card.chord))}</span>`; return; }
  const name = (s) => t(INVERSIONS[s.inversion]);
  if (card.shapes.length < 2) { $('also').innerHTML = `<span><strong>${name(shape)}</strong>${shape.inversion ? `. ${t('sameNotes')}` : ''}</span>`; return; }
  $('also').innerHTML = card.shapes.slice(0, 4).map((s, i) => `<button class="mini" data-shape="${i}" aria-pressed="${s.shape === shape}">${name(s.shape)}</button>`).join('');
}
$('also').addEventListener('click', (e) => {
  const b = e.target.closest('[data-shape]');
  if (!b) return;
  side = Number(b.dataset.shape);
  renderCard();
  $('also').querySelector(`[data-shape="${side}"]`).focus({ preventScroll: true });
  piano(allKeys(cardsNow()[at].shapes[side].shape));
  armEar();
});
// "= Do, Mi: stay   Sol → La"
function renderMoves(a, b) {
  const { stays, moves } = stepsBetween(a.shape, b.shape), parts = [];
  const names = [...new Set(stays.map((n) => noteOf(n, b.chord)))];
  if (names.length) parts.push(`<span class="stay">${escaped(tf(names.length > 1 ? 'stay' : 'oneStays', { notes: names.join(', ') }))}</span>`);
  for (const [x, y] of moves) parts.push(`<span class="go">${(x ?? y) < LOW && settings.hands === 'both' ? `<span class="hand-mark left" role="img" aria-label="${t('leftHandShort')}"></span> ` : ''}${x === null ? escaped(tf('joins', { note: noteOf(y, b.chord) })) : y === null ? escaped(tf('lifts', { note: noteOf(x, a.chord) })) : `${noteOf(x, a.chord)} → ${noteOf(y, b.chord)}`}</span>`);
  $('also').innerHTML = parts.join('');
}

// --- LISTEN TO ME ---
let ear = null, earStarting = 0, nextTimer = 0, round = 0; // round: in a change, there (0), across (1) and back (2)
function listenUi(on) {
  $('listen-btn').setAttribute('aria-pressed', String(on));
  $('listen-btn').classList.toggle('on', on);
  $('listen-label').textContent = t(on ? 'listenOn' : 'listen');
}
const micNotice = createMicNotice({ t, retry: () => startEar() });
async function startEar() {
  const my = ++earStarting;
  micNotice.hide();
  listenUi(true);
  try {
    const got = await startChordEar({ onState: heard, onEnd: (reason) => { stopEar(); say(''); micNotice.show(reason); } });
    if (my !== earStarting) { got.stop(); return; }
    ear = got;
    keepAwake(true);
    armEar();
  } catch (e) {
    if (my !== earStarting) return;
    stopEar();
    say(micNotice.show(e.reason) ? '' : tf(micErrorKey(e), { button: t('listen') }));
  }
}
function stopEar() {
  earStarting++;
  clearTimeout(nextTimer);
  const was = ear;
  ear = null;
  if (was) { was.stop(); keepAwake(wantsAwake()); }
  listenUi(false);
  $('listen-btn').style.removeProperty('--level');
  if (lit && (lit.heard || lit.missing.length)) showKeys(lit.chord, lit.shape, { other: lit.other });
}
$('listen-btn').addEventListener('click', () => { if (ear || $('listen-btn').classList.contains('on')) { stopEar(); say(''); } else startEar(); });
// Waits for the chord on the screen.
function armEar() {
  if (!ear || !song || step > 2 || !lit || !lit.shape) return;
  ear.want([...new Set(allKeys(lit.shape).map(pc))]);
  const name = plainOf(lit.chord);
  if (!saying || step === 2) say(step === 1 || !round ? tf('playNow', { chord: name }) : tf(round === 1 ? 'playThen' : 'playBack', { chord: name }));
}
function heard(state) {
  if (!song || step > 2 || !lit || !lit.shape) return;
  $('listen-btn').style.setProperty('--level', Math.max(0, Math.min(1, 1 + Math.log10(Math.max(1e-4, state.level)) / 2.2)).toFixed(2));
  const now = JSON.stringify([state.playing && state.heard, state.missing]);
  if (now !== heard.last) { heard.last = now; showKeys(lit.chord, lit.shape, { other: lit.other, heard: state.playing ? state.heard : null, missing: state.missing }); }
  if (state.right) { wellPlayed(); return; }
  const { chord } = lit, missing = state.missing.map((n) => noteOf(n, chord)), extra = state.extra.map((n) => noteOf(n, { root: n, type: 'maj', bass: null, start: chord.start }));
  if (missing.length === 1 && !extra.length) say(tf('almostMissing', { note: missing[0] }));
  else if (extra.length === 1 && !missing.length) say(tf('almostExtra', { note: extra[0] }));
  else if (extra.length === 1 && missing.length === 1) say(tf('almostBoth', { a: extra[0], b: missing[0] }));
  else if (missing.length || extra.length) say(t('notYet'));
}
function wellPlayed() {
  say(tf('yes', { chord: plainOf(lit.chord) }));
  keyboards.main.flash(lit.shape.right[0]);
  clearTimeout(nextTimer);
  nextTimer = setTimeout(() => {
    if (!song || step > 2) return;
    if (step === 2 && round < 2) { round++; side = round % 2; renderCard(); saying = ''; armEar(); return; }
    round = 0; side = 0; saying = '';
    if (allLearned()) { renderCard(); armEar(); } else gotIt();
  }, 900);
}

// --- PLAYING: Slowly and With the song ---
let piece = null, position = 0, playing = false, ticker = 0, shown = -2, shownBeats = -1, struck = new Map();
const speedNow = () => (step === 3 ? settings.slow : settings.fast) / 100;
const firstPiece = () => Math.max(0, song.pieces.findIndex((p) => song.played.some((c, i) => song.plan[i] && c.start < p.end - 0.05 && c.end > p.start + 0.05)));
const inPiece = () => { const p = song.pieces[piece]; return song.played.map((c, i) => i).filter((i) => song.played[i].start < p.end - 0.05 && song.played[i].end > p.start + 0.05); };
const currentTime = () => (playing ? Math.min(song.seconds, Math.max(0, player.time())) : position);

function renderPiece() {
  if (step === 3) {
    const p = song.pieces[piece], first = song.pieces.slice(0, piece).reduce((n, q) => n + song.chart.bars.filter((b) => b.first >= q.first && b.first < q.first + q.count).length, 0);
    const n = song.chart.bars.filter((b) => b.first >= p.first && b.first < p.first + p.count).length;
    $('piece-bars').textContent = tf('pieceBars', { a: first + 1, b: first + n });
    $('piece-of').textContent = tf('pieceOf', { n: song.chart.bars.length });
    $('prev-piece').disabled = piece === 0;
    $('next-piece').disabled = piece === song.pieces.length - 1;
  }
  const list = step === 3 ? inPiece() : song.played.map((c, i) => i);
  drawCards(list.map((i) => ({ i, html: htmlOf(song.played[i]), aria: plainOf(song.played[i]), done: false })), step === 3 ? 'cardsPiece' : 'cardsSong');
}
function setPiece(n) {
  if (step !== 3 || n < 0 || n >= song.pieces.length) return;
  const was = playing;
  stopPlaying();
  piece = n; position = song.pieces[n].start;
  render();
  if (was) play();
}
$('prev-piece').addEventListener('click', () => setPiece(piece - 1));
$('next-piece').addEventListener('click', () => setPiece(piece + 1));

// A bar of clicks before a piece, as fast as its own beats.
function countIn(p) {
  const { beats, per } = song.chart, k = p.first, one = beats[Math.min(k + 1, beats.length - 1)] - beats[k];
  return one > 0.15 && one < 2.5 ? Array.from({ length: per }, (_, i) => (per - i) * one) : [];
}
let playRun = 0;
async function play({ clicks = step === 3 } = {}) {
  if (!song || step < 3) return;
  const my = ++playRun, p = step === 3 ? song.pieces[piece] : null;
  if (p && (position < p.start || position >= p.end - 0.05)) position = p.start;
  if (position >= song.seconds - 0.1) position = 0;
  playing = true; struck = new Map();
  showPlaying();
  say('');
  keepAwake(true);
  if (settings.sounds) startAudio().then(loadPiano).catch(() => {});
  const ready = player.play({ at: position, speed: speedNow(), loop: p ? [p.start, p.end] : null, clicks: clicks && p && position === p.start ? countIn(p) : [] });
  player.context.onstatechange = () => { if (playing && player.context.state === 'interrupted') stopPlaying(); };
  clearInterval(ticker);
  ticker = setInterval(tick, 30);
  try { await ready; } catch (e) { console.error(e); if (my === playRun) { stopPlaying(); say(t('playFailed')); } }
}
function stopPlaying() {
  playRun++;
  if (playing) { const now = player.time(); position = step === 3 && piece !== null ? song.pieces[piece].start : Math.max(0, Math.min(song.seconds, now)); }
  playing = false;
  clearInterval(ticker); ticker = 0;
  player.stop();
  if (rack) rack.instruments.piano.releaseAll();
  showPlaying();
  keepAwake(wantsAwake());
}
$('play-btn').addEventListener('click', () => (playing ? stopPlaying() : play()));
function showPlaying() {
  $('play-btn').classList.toggle('playing', playing);
  $('play-btn').setAttribute('aria-pressed', String(playing));
  $('play-label').textContent = t(playing ? (step === 3 ? 'stop' : 'pause') : 'play');
}
function jumpTo(time) {
  position = Math.max(0, Math.min(song.seconds, time));
  if (playing) play({ clicks: false }); else showNow();
}
function tick() {
  if (!playing) return;
  if (step === 4 && player.time() >= song.seconds - 0.02) { stopPlaying(); position = 0; showNow(); return; }
  strike();
  showNow();
}
// Each chord on the piano, planned a moment ahead so it falls with the song.
function strike() {
  if (!settings.sounds || !rack || Tone.context.state !== 'running') return;
  const p = step === 3 ? song.pieces[piece] : { start: 0, end: song.seconds }, real = performance.now(), raw = Tone.context.rawContext;
  const late = Math.min(0.3, Math.max(0, (raw && (raw.outputLatency || raw.baseLatency)) || 0));
  song.played.forEach((c, i) => {
    if (!song.plan[i] || c.start >= p.end - 0.05 || c.end <= p.start + 0.05) return;
    // The chord already sounding when you press Play, too.
    const begin = !struck.size && c.start < position && c.end > position + 0.1 ? position : Math.max(c.start, p.start), gap = player.soon(begin);
    if (gap > 0.16 || gap < -0.12 || real < (struck.get(i) || 0)) return;
    const long = (Math.min(c.end, p.end) - begin) / speedNow();
    struck.set(i, real + Math.min(1500, long * 600));
    const when = Tone.now() - 0.02 + Math.max(0, gap - late), inst = rack.instruments.piano;
    inst.releaseAll(when);
    inst.triggerAttackRelease(allKeys(song.plan[i]).map(midiToFreq), Math.min(4, Math.max(0.3, long)), when + 0.001, 0.42);
  });
}

function showNow() {
  const now = currentTime(), waiting = playing && player.time() < position - 0.02 && position === (step === 3 ? song.pieces[piece].start : 0);
  let i = chordAt(song.played, step === 3 ? Math.min(now + 0.02, song.pieces[piece].end - 0.06) : now + 0.02);
  if (step === 3 && i >= 0 && !inPieceHas(i)) i = -1;
  if (i !== shown) {
    const first = shown === -2;
    shown = i; shownBeats = -1;
    const chord = song.played[i];
    $('now-names').innerHTML = `<p class="now-name${chord ? long(chord) : ''}">${chord ? htmlOf(chord) : '–'}</p>`;
    showKeys(chord || null, chord ? song.plan[i] : null);
    lightCard(i, !first);
    if (!saying) showSay();
  }
  const next = nextChord(i, now), left = next ? beatsLeft(song.chart, now, next.time) : 0;
  const key = waiting ? -2 : next ? left * 1000 + next.i : -3;
  if (key !== shownBeats) {
    shownBeats = key;
const beats = next && tf(left === 1 ? 'beatsOne' : 'beatsMany', { n: left });
    $('next-box').innerHTML = waiting ? `<strong>${t('countIn')}</strong>` : next ? `<span class="next-name${long(song.played[next.i])}">${tf('next', { chord: `<strong>${htmlOf(song.played[next.i])}</strong>` })}</span><span class="beats"><span class="beat-dots" aria-hidden="true">${[0, 1, 2, 3].map((k) => `<i${k < left ? ' class="on"' : ''}></i>`).join('')}</span><span class="beats-text">${beats}</span></span>` : step === 3 ? '' : t('lastChord');
  }
  if (step === 4) {
    const s = $('pos-slider');
    s.max = song.seconds.toFixed(1);
    if (!posHeld()) s.value = now.toFixed(1);
    const at = posHeld() ? Number(s.value) : now;   // a held handle shows its own place
    s.style.setProperty('--fill', `calc(13px + (100% - 26px) * ${song.seconds ? at / song.seconds : 0})`);
    const text = formatTime(at);
    if ($('pos-out').textContent !== text) { $('pos-out').textContent = text; s.setAttribute('aria-valuetext', `${text} / ${formatTime(song.seconds)}`); }
  }
}
const inPieceHas = (i) => { const p = song.pieces[piece], c = song.played[i]; return c.start < p.end - 0.05 && c.end > p.start + 0.05; };
// What comes after chord i: in a piece, after its last chord comes its first.
function nextChord(i, now) {
  const p = step === 3 ? song.pieces[piece] : null, list = p ? inPiece() : null;
  if (p) {
    const k = list.indexOf(i), to = list[k + 1];
    if (to !== undefined) return { i: to, time: song.played[to].start };
    return list.length > 1 ? { i: list[0], time: p.end } : null;
  }
  const to = song.played.findIndex((c) => c.start > now + 0.02);
  return to < 0 ? null : { i: to, time: song.played[to].start };
}
const posHeld = songSlider($('pos-slider'), { playing: () => playing, show: () => { if (song) showNow(); }, jump: (seconds) => { if (song) jumpTo(seconds); } });

function showSpeed() {
  const s = $('speed-slider'), n = step === 3 ? settings.slow : settings.fast;
  s.value = n;
  s.style.setProperty('--fill', `calc(13px + (100% - 26px) * ${(n - 40) / 60})`);
  $('speed-out').textContent = tf('percent', { n });
  $('slower').disabled = n <= 40; $('faster').disabled = n >= 100;
  s.setAttribute('aria-valuetext', tf('percent', { n }));
}
function setSpeed(n) {
  const v = Math.min(100, Math.max(40, n));
  if (step === 3) settings.slow = v; else settings.fast = v;
  save(); showSpeed();
  if (playing) player.setSpeed(v / 100).catch((e) => { console.error(e); stopPlaying(); say(t('playFailed')); });
}
for (const [id, by] of [['slower', -5], ['faster', 5]]) $(id).addEventListener('click', () => setSpeed(Number($('speed-slider').value) + by));
$('speed-slider').addEventListener('input', () => setSpeed(Number($('speed-slider').value)));

// Keep the screen on while playing, listening or reading a song (where allowed).
const wantsAwake = () => playing || !!ear || !views.busy.hidden;
let hiddenTimer = 0;
document.addEventListener('visibilitychange', () => {
  clearTimeout(hiddenTimer);
  if (document.visibilityState === 'hidden') hiddenTimer = setTimeout(() => { if (ear) { stopEar(); say(''); } }, 1000);
});

// --- GIVING IT A SONG ---
const fileInput = $('file-input'), projectInput = $('project-input');
$('choose-btn').addEventListener('click', () => { hideProblem($('start-error')); fileInput.click(); });
$('open-project').addEventListener('click', () => projectInput.click());
for (const input of [fileInput, projectInput]) input.addEventListener('change', () => { const f = input.files && input.files[0]; input.value = ''; openFile(f); });
$('again-phone').addEventListener('click', () => { modals.hideAll(); $('again-btn').click(); });
$('again-btn').addEventListener('click', () => {
  stopPlaying(); stopEar();
  clearTimeout(hearTimer);
  player.setSong(null);
  song = null; lit = null;
  show('start');
  $('choose-btn').focus();
});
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
function closeVideo() { yt.close(); $('yt-view').hidden = true; $('yt-input').value = ''; }
$('yt-close').addEventListener('click', () => { closeVideo(); $('yt-input').focus(); });
$('yt-find').addEventListener('click', () => listenToVideo(Math.min(LONGEST_VIDEO, yt.duration > 0 ? Math.ceil(yt.duration) + 2 : LONGEST_VIDEO)));
$('stop-early-btn').addEventListener('click', () => { if (listener) listener.stop(); });
// Heard by the tool, not by you: the browser keeps this tab out of the speakers.
$('yt-silent-row').hidden = !canListenSilently();
const showYtSilent = () => $('yt-silent').setAttribute('aria-checked', String(settings.ytSilent));
$('yt-silent').addEventListener('click', () => { settings.ytSilent = !settings.ytSilent; showYtSilent(); save(); });
showYtSilent();
function showYtHow() {
  $('yt-whole-hint').textContent = yt.duration > 0 && yt.duration <= LONGEST_VIDEO ? tf('ytHowLong', { time: formatTime(yt.duration) }) : t('ytHow');
}
async function listenToVideo(total) {
  const my = startWork();
  let tip = () => t('ytBusyTip');
  const count = (s) => wait.progress(s / total, `${formatTime(s)} / ${formatTime(total)}`);
  const tells = (state) => wait.say(() => t({ away: 'ytWaiting', muted: 'ytMuted' }[state] || 'hearing'), state ? () => t({ away: 'ytAdTip', muted: 'ytMutedTip', quiet: 'ytQuietTip' }[state]) : tip);
  wait.live(true); tells(null); count(0);
  yt.unfollow();
  $('stop-early-btn').disabled = true;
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
  let buffer;
  try { buffer = await mine.done; } catch (e) {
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
  const title = yt.title || t('sourceYoutube');
  show('busy');
  let fields = null;
  try { fields = await readChords(buffer, title, my, { video: true }); } catch (e) { console.error(e); if (my === job) startError('failed'); return; }
  if (!fields) return;
  teach(fields, buffer);
  if (song) closeVideo();
}

songDrop({ zone: $('drop-zone'), onStart: () => !views.start.hidden, can: () => !busy && !modals.current(), take: openFile });

// --- OPTIONS, SETTINGS, ABOUT AND PATREON WINDOWS ---
const modals = createModalManager({
  modals: [optionsModal, settingsModal, aboutModal, helpModal, supportModal],
  escapeAction: (m) => (m === supportModal && support.locked() ? 'ignore' : 'hide'),
});
closeOnBackdrop(modals);
document.querySelectorAll('.modal-header .close-btn').forEach((b) => b.addEventListener('click', () => modals.hideAll()));
// Playing, listening or reading a song counts as use, so the Patreon window never interrupts it.
const support = createSupportPrompt({ dialog: supportModal, modals, t, isBusy: () => playing || !!ear, isWorking: () => busy });
$('settings-btn').addEventListener('click', (e) => modals.open(settingsModal, e.currentTarget));
aboutAndHelp(modals);
$('options-btn').addEventListener('click', (e) => modals.open(optionsModal, e.currentTarget));

function showOptions() {
  const press = (id, value) => [...$(id).children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === String(value))));
  press('hands-seg', settings.hands); press('piece-seg', settings.bars);
  [...$('piece-seg').children].forEach((b) => { b.textContent = tf('barsN', { n: b.dataset.v }); });
  $('simple-switch').setAttribute('aria-checked', String(settings.simple));
  $('sounds-switch').setAttribute('aria-checked', String(settings.sounds));
  $('keynames-switch').setAttribute('aria-checked', String(settings.keyNames));
  $('volume-slider').value = settings.volume;
  $('volume-slider').style.setProperty('--fill', `calc(13px + (100% - 26px) * ${settings.volume / 100})`);
  $('volume-out').textContent = tf('percent', { n: settings.volume });
}
// Other hands or simpler chords are other shapes: what plays stops, and the lesson goes on from the same place.
function reshape(change) {
  stopPlaying();
  clearTimeout(nextTimer);
  change(); save(); showOptions();
  side = 0; round = 0; saying = '';
  if (song) song.picks = {};
  replan();
  armEar();
}
const choice = (id, pick) => $(id).addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && b.getAttribute('aria-pressed') !== 'true') pick(b.dataset.v); });
choice('hands-seg', (v) => reshape(() => { settings.hands = v; }));
$('simple-switch').addEventListener('click', () => reshape(() => { settings.simple = !settings.simple; }));
choice('piece-seg', (v) => {
  stopPlaying();
  const from = song && piece !== null ? song.pieces[piece].start : 0;
  settings.bars = Number(v); save(); showOptions();
  if (!song) return;
  song.pieces = songPieces(song.chart, settings.bars);
  if (piece !== null) piece = Math.max(0, song.pieces.findIndex((p) => p.end > from + 0.01));
  if (step === 3) position = song.pieces[piece].start;
  render();
});
$('sounds-switch').addEventListener('click', () => { settings.sounds = !settings.sounds; save(); showOptions(); if (!settings.sounds && rack) rack.instruments.piano.releaseAll(); else if (playing) startAudio().then(loadPiano).catch(() => {}); });
$('keynames-switch').addEventListener('click', () => { settings.keyNames = !settings.keyNames; save(); showOptions(); if (song) render(); });
$('volume-slider').addEventListener('input', () => { settings.volume = Number($('volume-slider').value); save(); showOptions(); setVolume(); });

themeSelect.innerHTML = THEMES.map(([value, key]) => `<option value="${value}" data-i18n="${key}"></option>`).join('');
langSelect.innerHTML = LANGUAGES.map((l) => `<option value="${l}">${LANGUAGE_NAMES[l]}</option>`).join('');
themeSelect.addEventListener('change', () => { settings.theme = themeSelect.value; applyTheme(settings.theme); wait.redraw(); save(); saveLook({ theme: settings.theme }); });
langSelect.addEventListener('change', () => { settings.lang = langSelect.value; applyLanguage(); save(); saveLook({ lang: settings.lang }); });
const showNames = () => { showHelp(); if (song) { saying = ''; render(); armEar(); } };
const pressNames = () => [...namesSeg.children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.names === noteNames())));
[...namesSeg.children].forEach((b) => b.addEventListener('click', () => { settings.names = b.dataset.names; save(); saveLook({ names: settings.names }); pressNames(); showNames(); }));
watchNames((names) => { settings.names = names; pressNames(); showNames(); });
watchLook((look) => {
  if (look.theme !== settings.theme) { settings.theme = themeSelect.value = look.theme; applyTheme(look.theme); wait.redraw(); setupCustomSelects(); }
  if (look.lang !== settings.lang) { settings.lang = langSelect.value = look.lang; applyLanguage(); }
});
for (const q of [wide, phone, sideways]) q.addEventListener('change', () => { if (song) render(); });

const showHelp = () => {
  $('help-body').innerHTML = i18n.interp(tf('helpBody', { middle: middleName() }));
  const pic = Object.assign(document.createElement('div'), { className: 'hands-pic', ariaHidden: 'true' });
  drawHands(pic);
  $('help-body').querySelector('p').after(pic);   // under "The keys", which says the same in words
};
function applyLanguage() {
  pressNames();
  retellProblem($('start-error'));
  i18n.apply();
  wait.redraw(); showHelp(); showOptions(); showPlaying(); showYtHow();
  listenUi(!!ear);
  shapeDrawn = ''; saying = '';
  if (song) render();
  setupCustomSelects();
}

// --- KEYBOARD: Space hear or play, Enter Got it, ← → previous and next, 1 to 4 the steps, M listen, O open ---
let spaceHandled = false;
document.addEventListener('keydown', (e) => {
  if (modals.current() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  const el = document.activeElement, onButton = el && el !== document.body && el.matches(':focus-visible') && el.closest('button, a');
  if (el && el.closest && el.closest('.custom-select')) return;
  if ((e.key === 'o' || e.key === 'O') && !busy && !e.repeat) { stopPlaying(); fileInput.click(); return; }
  if (views.lesson.hidden || !song) return;
  if (e.key === ' ') {
    if (spaceIsFor($(step <= 2 ? 'hear-btn' : 'play-btn'))) return;
    e.preventDefault(); spaceHandled = true;
    if (e.repeat) return;
    if (step <= 2) hear(); else if (playing) stopPlaying(); else play();
  } else if (e.key === 'Enter' && !onButton && step <= 2) { e.preventDefault(); if (!e.repeat) gotIt(); }
  else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !(el && el.type === 'range')) {
    e.preventDefault();
    const dir = e.key === 'ArrowLeft' ? -1 : 1;
    if (step <= 2) goTo(at + dir); else if (step === 3) setPiece(piece + dir);
    else { const i = Math.max(0, chordAt(song.played, currentTime() + 0.02)), to = song.played[Math.max(0, Math.min(song.played.length - 1, i + dir))]; if (to) jumpTo(to.start + 0.001); }
  } else if (/^[1-4]$/.test(e.key)) setStep(Number(e.key));
  else if ((e.key === 'm' || e.key === 'M') && step <= 2 && !e.repeat) $('listen-btn').click();
});
document.addEventListener('keyup', (e) => { if (e.key === ' ' && spaceHandled) { e.preventDefault(); spaceHandled = false; } });

// --- START ---
applyTheme(settings.theme);
themeSelect.value = settings.theme;
langSelect.value = settings.lang;
setVolume();
startGlass();
applyLanguage();
show('start');
registerHubWorker();
