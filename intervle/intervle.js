/* intervle/intervle.js: Intervle, the daily ear puzzle (spec: specs/intervle.md).
 * The rules and the year of puzzles are in ./game.js; this file is the screen:
 * the day, the three modes, answers (buttons and typing), streaks, past games,
 * settings, windows and keyboard shortcuts.
 */
import { startAudio, createRack } from '../shared/sound.js';
import { midiToFreq, commonNoteName } from '../shared/theory.js';
import { LANGUAGES, mergeStrings, createI18n } from '../shared/ui/i18n.js';
import { HUB_STRINGS } from '../shared/ui/strings.js';
import { setupCustomSelects } from '../shared/ui/select.js';
import { createModalManager } from '../shared/ui/modal.js';
import { THEMES, LANGUAGE_NAMES, PATREON_URL, DESIGNER_URL, REPO_URL, loadSettings, saveSettings, applyTheme, aboutAndHelp, closeOnBackdrop, createSupportPrompt, loadLook, saveLook, watchLook, hubNames, watchNames, soundLine, spaceIsFor } from '../shared/ui/page.js';
import { registerHubWorker } from '../shared/offline.js';
import { pageSound } from '../shared/audio-session.js';
import { MODES, ANSWERS, TYPES, TRIES, dayNumber, dateOf, puzzle, heard, parseAnswer, status } from './game.js';
import { prettyName as pretty } from '../shared/ui/accidentals.js';
import { daysInARow, bestDaysInARow, mergeResults } from '../shared/daily.js';
import { icon, showStreak, copyText, fillPastGames, fillPastGraph, pastBeside } from '../shared/ui/daily.js';
import { startGlass, lightEdges } from '../shared/ui/glass.js';
import { INTERVLE_STRINGS } from './strings.js';

const $ = (id) => document.getElementById(id);
const SETTINGS_KEY = 'intervle.settings.v1';
const ANSWER_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];

pageSound({ isPlaying: () => isPlaying(), stop: () => { if (isPlaying()) stopPlay(); } });

// --- SETTINGS: note names, last mode and each day's tries (game results, not people's work) ---
function readSettings() {
  const s = loadSettings(SETTINGS_KEY);
  const results = {};
  const saved = s.results && typeof s.results === 'object' ? s.results : {};
  for (const [n, day] of Object.entries(saved)) {
    if (!/^\d+$/.test(n) || !day || typeof day !== 'object') continue;
    for (const mode of MODES) {
      const r = day[mode];
      if (!r || !Array.isArray(r.a)) continue;
      const a = r.a.filter((x) => ANSWERS[mode].includes(x)).slice(0, TRIES);
      if (a.length) (results[n] ||= {})[mode] = { a, l: r.l === 1 ? 1 : 0 };
    }
  }
  return {
    mode: MODES.includes(s.mode) ? s.mode : 'easy',
    solfege: typeof s.solfege === 'boolean' ? s.solfege : null,   // null: follows the language
    results,
  };
}
const settings = readSettings();
Object.assign(settings, loadLook(loadSettings(SETTINGS_KEY)));   // theme and language: the hub's one choice
// The game may be open in another tab: what is saved there counts too, always.
const mergeSaved = () => { settings.results = mergeResults(settings.results, readSettings().results, (n, mode, a) => status(a, puzzle(mode, n).answer) === 'won'); };
const save = () => { mergeSaved(); saveSettings(SETTINGS_KEY, { mode: settings.mode, solfege: settings.solfege, results: settings.results }); };
if (hubNames()) settings.solfege = hubNames() === 'solfege';   // one choice for every tool
const solfege = () => (settings.solfege === null ? settings.lang !== 'en' : settings.solfege);

const i18n = createI18n({
  strings: mergeStrings(HUB_STRINGS, INTERVLE_STRINGS),
  getLang: () => settings.lang,
  vars: { patreon: PATREON_URL, instagram: DESIGNER_URL, repo: REPO_URL },
});
const { t, tf } = i18n;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const noteName = (midi) => pretty(commonNoteName(midi, solfege()).name);

// --- THE DAY ---
let today = dayNumber(new Date());
let day = today;
const tries = (n, mode) => settings.results[n]?.[mode]?.a || [];
const resultOf = (n, mode) => status(tries(n, mode), puzzle(mode, n).answer);

function answerName(mode, a) {
  if (mode === 'easy') return cap(t('iv' + a));
  if (mode === 'medium') return noteName(60 + a);
  const [pc, type] = a.split(':');   // 'F♯m7', 'Fa♯m7'; 'La sus4' with a space after a Do Re Mi name
  return noteName(60 + +pc) + (solfege() && /^(s|ma)/.test(type) ? ' ' : '') + t('ch_' + type);
}
function answerSub(mode, a) {
  if (mode === 'easy') return a === 1 ? t('halfStep1') : tf('halfSteps', { n: a });
  if (mode === 'hard') return t('chw_' + a.split(':')[1]);
  return '';
}

// Streak: only days solved on their own day count.
const liveResult = (mode) => (n) => { const r = resultOf(n, mode); return r === 'won' && settings.results[n][mode].l !== 1 ? 'late' : r; };
const streak = (mode) => daysInARow(today, liveResult(mode));
const bestStreak = (mode) => bestDaysInARow(today, liveResult(mode));

// --- SOUND: the grand piano; notes go on the Transport so Play can restart them ---
let rack = null, rackLoading = null, soundEnd = 0, endTimer = null;
const sound = soundLine($('loading'), t), playBtn = $('play-btn');
function loadRack() {
  if (!rackLoading) {
    rackLoading = createRack()
      .then((r) => { rack = r; sound.done(); })
      .catch(() => { rackLoading = null; sound.failed(); });
  }
  return rackLoading;
}
const unlockAudio = () => { if (Tone.context.state !== 'running') startAudio(); };
['pointerup', 'touchend', 'click', 'keydown'].forEach((ev) => window.addEventListener(ev, unlockAudio, true));

let playToken = 0, dotTimers = [];
const dotsEl = $('note-dots');
function showDots(count, lit) {
  dotsEl.innerHTML = Array.from({ length: count }, (_, i) => `<span class="dot${i === lit ? ' on' : ''}${i < lit ? ' was' : ''}"></span>`).join('');
}
function stopSound() {
  Tone.Transport.cancel(0);
  if (rack) rack.silence();   // cut at once: nothing rings into the next sound
  clearTimeout(endTimer);
  dotTimers.forEach(clearTimeout);
  dotTimers = [];
  soundEnd = 0;
  setBusy(false);
}
// While it plays (or gets ready), Play becomes Stop.
function setBusy(on) {
  playBtn.classList.toggle('busy', on);
  playBtn.querySelector('use').setAttribute('href', on ? '#i-stop' : '#i-play');
  playBtn.querySelector('.play-label').textContent = t(on ? 'stop' : 'play');
}
// Stop and changing mode: the piano and its echo fade out in 0.15 s instead of ringing on.
let hushTimer = null, hushFrom = 0;
function stopPlay() {
  playToken++;   // a Play still waiting for the piano never starts
  if (rack && isPlaying()) {
    const v = rack.master.volume;
    if (!hushTimer) hushFrom = v.value;
    v.cancelScheduledValues(Tone.now());
    v.rampTo(-60, 0.15);
    clearTimeout(hushTimer);
    hushTimer = setTimeout(unhush, 400);
  }
  stopSound();
  showDots(puzzle(settings.mode, day).events.length, -1);
}
function unhush() {
  if (!hushTimer) return;
  clearTimeout(hushTimer);
  hushTimer = null;
  rack.master.volume.cancelScheduledValues(Tone.now());
  rack.master.volume.value = hushFrom;
}
// The sound is switched on first (Tone.start() runs at once, inside the tap) and the
// piano loaded; only then are the notes scheduled, so the first Play is never lost.
async function playEvents(events) {
  const token = ++playToken;
  stopSound();
  const ready = Tone.context.state === 'running' ? null : startAudio();
  setBusy(true);
  if (ready) await ready;
  if (token !== playToken) return;
  if (rack) unhush();
  if (!rack) {
    sound.asked();
    await loadRack();
    if (!rack) { if (token === playToken) setBusy(false); return; }
    if (token !== playToken) return;
  }
  const piano = rack.instruments.piano;
  if (Tone.Transport.state !== 'started') Tone.Transport.start();
  const start = Tone.Transport.seconds + 0.1;
  for (const e of events) {
    const freqs = e.notes.map(midiToFreq);
    Tone.Transport.schedule((time) => piano.triggerAttackRelease(freqs, e.dur, time), start + e.at);
  }
  // One dot per sound, lit while it plays (timers, not Tone.Draw, which drops late frames).
  events.forEach((e, i) => dotTimers.push(setTimeout(() => showDots(events.length, i), (0.1 + e.at) * 1000)));
  const length = 0.1 + Math.max(...events.map((e) => e.at + e.dur));
  soundEnd = Tone.now() + length;
  endTimer = setTimeout(() => { setBusy(false); showDots(events.length, -1); }, length * 1000);
}
const isPlaying = () => Tone.now() < soundEnd;
const playPuzzle = () => (playBtn.classList.contains('busy') ? stopPlay() : playEvents(puzzle(settings.mode, day).events));
// Hard's hint: the chord again, one note at a time.
const hintBtn = $('hint-btn');
hintBtn.addEventListener('click', () => playEvents(puzzle('hard', day).hint));

// --- SCREEN ---
const tabs = [...document.querySelectorAll('.tab')];
const answersEl = $('answers'), typeBox = $('type-box'), hearLine = $('hear-line'), triesEl = $('tries');
const fbMain = $('fb-main'), fbDetail = $('fb-detail'), copyBtn = $('copy-btn'), copiedEl = $('copied');
const dateText = (n, opts) => dateOf(n).toLocaleDateString(settings.lang, opts);

// Narrow phones: a short date once Copy result or "Back to today" is there too, so the row never grows.
const narrow = matchMedia('(max-width: 400px)');
function showDate() {
  const len = narrow.matches && (!copyBtn.hidden || day !== today) ? 'short' : 'long';
  $('day-date').textContent = dateText(day, { weekday: len, day: 'numeric', month: len });
}
narrow.addEventListener('change', showDate);   // the phone was turned

function render() {
  const mode = settings.mode, p = puzzle(mode, day), tr = tries(day, mode), st = status(tr, p.answer);
  $('day-num').textContent = '#' + day;
  if (!isPlaying()) showDots(p.events.length, -1);
  hintBtn.hidden = mode !== 'hard';
  $('today-btn').hidden = day === today;
  tabs.forEach((b) => {
    const on = b.dataset.mode === mode, r = resultOf(day, b.dataset.mode);
    b.setAttribute('aria-selected', String(on));
    b.tabIndex = on ? 0 : -1;
    b.querySelector('.tab-mark').innerHTML = r === 'won' ? icon('check') : r === 'lost' ? icon('cross') : '';
    b.dataset.result = r;
  });
  $('panel').setAttribute('aria-labelledby', 'tab-' + mode);
  $('prompt').textContent = mode === 'easy' ? t('askEasy') : tf(mode === 'medium' ? 'askMedium' : 'askHard', { note: noteName(p.ref) });

  const left = TRIES - tr.length;
  triesEl.innerHTML = Array.from({ length: TRIES }, (_, i) => `<span class="try${i >= tr.length ? '' : tr[i] === p.answer ? ' good' : ' used'}"></span>`).join('');
  triesEl.setAttribute('aria-label', tf('triesAria', { n: st === 'open' ? left : 0 }));

  // The tiles are drawn again: the keyboard keeps its place on the same one.
  const was = answersEl.contains(document.activeElement) ? document.activeElement : null;
  answersEl.dataset.mode = mode;
  answersEl.innerHTML = '';
  if (pickFor !== day + mode) { pick.root = pick.type = said = null; pickFor = day + mode; }
  if (mode === 'hard') renderChordTiles(p, st);
  else ANSWERS[mode].forEach((a, i) => {
    const tried = tr.includes(a), good = st !== 'open' && a === p.answer;
    const b = tile(answerName(mode, a), answerSub(mode, a), ANSWER_KEYS[i]);
    b.answer = a;
    if (a === justAnswered) b.classList.add('flip');
    if (good) b.classList.add('good');
    else if (tried) b.classList.add('bad');
    else if (st !== 'open') b.classList.add('rest');
    if (st === 'open' && tried) { b.classList.add('tried'); b.setAttribute('aria-disabled', 'true'); }
    b.addEventListener('click', () => choose(a));
    answersEl.appendChild(b);
  });
  if (was) [...answersEl.querySelectorAll('.answer')].find((b) => b.answer === was.answer && b.dataset.root === was.dataset.root && b.dataset.type === was.dataset.type)?.focus({ preventScroll: true });
  // A finished level has nothing to type: its answers can be heard instead.
  const typing = document.activeElement === typeBox;
  typeBox.hidden = st !== 'open';
  if (typing && typeBox.hidden) playBtn.focus({ preventScroll: true });
  hearLine.hidden = st === 'open';
  hearLine.textContent = t(mode === 'hard' ? 'hearHard' : 'hear');
  typeBox.placeholder = t('typeHint');

  fbMain.className = 'fb-main' + (st === 'won' ? ' good' : st === 'lost' || tr.length ? ' bad' : '');
  if (st === 'won') {
    fbMain.textContent = tr.length === 1 ? t('right1') : tf('rightN', { n: tr.length });
    fbDetail.textContent = answerName(mode, p.answer) + (answerSub(mode, p.answer) ? ': ' + answerSub(mode, p.answer) : '');
  } else if (st === 'lost') {
    fbMain.textContent = t('lost');
    fbDetail.textContent = tf('answerWas', { name: answerName(mode, p.answer) });
  } else {
    // Hard's tiles are halves of an answer, so nothing on them says what was tried: it is written.
    fbMain.textContent = tr.length ? t('wrong') + ': ' + (mode === 'hard' ? tr : tr.slice(-1)).map((a) => answerName(mode, a)).join(', ') : '';
    fbDetail.textContent = said ? saidText() : tf('triesAria', { n: left });
  }
  copyBtn.hidden = MODES.every((m) => resultOf(day, m) === 'open');
  showDate();

  showStreak($('streak'), { name: t(mode), n: streak(mode), best: bestStreak(mode), t, tf });
  beside.refresh([day, today, mode, settings.lang, JSON.stringify(settings.results[day])].join());
  showMatch();
}

// Small phones: the verdict comes into view when it is off the screen (without a slide); otherwise nothing moves.
const showVerdict = () => { if (matchMedia('(max-width: 999px)').matches) $('feedback').scrollIntoView({ block: 'nearest' }); };

// An answer that can't count says why, where the tries left are written; no try is used.
let said = null;   // { a }: the answer already tried, or none for text it doesn't know; until the next answer or letter
const EXAMPLE = { easy: () => answerName('easy', 3), medium: () => noteName(64), hard: () => answerName('hard', '6:m7') };
const saidText = () => (said.a === undefined ? tf('notAnAnswer', { ex: EXAMPLE[settings.mode]() }) : tf('already', { name: answerName(settings.mode, said.a) }));
function say(a) {
  said = { a };
  fbDetail.textContent = '\u00a0';   // emptied first: said twice, it is read twice
  requestAnimationFrame(() => { if (said) { fbDetail.textContent = saidText(); showVerdict(); } });
  if (document.activeElement === typeBox) typeBox.select();
}

// A tile or its number key: an answer while the level is open, a sound when it is over.
function choose(a) {
  if (resultOf(day, settings.mode) === 'open') answer(a);
  else playEvents(heard(puzzle(settings.mode, day), settings.mode, a));
}
function answer(a) {
  const mode = settings.mode, p = puzzle(mode, day);
  mergeSaved();
  const tr = tries(day, mode);
  if (status(tr, p.answer) !== 'open') { render(); return; }   // finished in another tab
  if (tr.includes(a)) { render(); say(a); return; }
  pick.root = pick.type = said = null;
  const r = ((settings.results[day] ||= {})[mode] ||= { a: [], l: day === today ? 1 : 0 });
  r.a.push(a);
  save();
  typeBox.value = '';
  justAnswered = a;
  render();
  justAnswered = null;
  showVerdict();
}

let justAnswered = null;   // the tile just tapped turns over once

function tile(name, sub, key) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'answer';
  b.innerHTML = `${key ? `<span class="answer-key computer-only" aria-hidden="true">${key}</span>` : ''}<span class="answer-name"></span>${sub ? '<span class="answer-sub"></span>' : ''}`;
  b.querySelector('.answer-name').textContent = name;
  if (sub) b.querySelector('.answer-sub').textContent = sub;
  return b;
}

// Hard: pick the chord's note and its type (either first); the answer is sent once both are picked.
const pick = { root: null, type: null };
let pickFor = '';
function renderChordTiles(p, st) {
  const good = p.answer.split(':');
  const group = (field, label, values, name) => {
    const g = document.createElement('div');
    g.className = 'tile-group ' + field;
    g.setAttribute('role', 'group');
    g.setAttribute('aria-label', t(label));
    values.forEach((v) => {
      const b = tile(name(v), '');
      b.dataset[field] = v;
      const right = String(v) === good[field === 'root' ? 0 : 1];
      if (st !== 'open') b.classList.add(...(right ? ['good', ...(justAnswered ? ['flip'] : [])] : ['rest']));
      if (field === 'type') b.title = t('chw_' + v);
      if (st === 'open') b.setAttribute('aria-pressed', String(pick[field] === v));
      b.addEventListener('click', () => pickPart(field, v));
      g.appendChild(b);
    });
    answersEl.appendChild(g);
  };
  group('root', 'rootAria', ANSWERS.medium, (pc) => noteName(60 + pc));
  group('type', 'typeGroupAria', TYPES, (type) => t('ch_' + type));
}
function pickPart(field, v) {
  if (resultOf(day, 'hard') !== 'open') {   // over: this note or type with the right other half
    const [root, type] = puzzle('hard', day).answer.split(':');
    choose(field === 'root' ? `${v}:${type}` : `${root}:${v}`);
    return;
  }
  pick[field] = pick[field] === v ? null : v;
  if (pick.root !== null && pick.type !== null) {
    const a = `${pick.root}:${pick.type}`;
    pick.type = null;   // an answer already tried keeps its note chosen
    answer(a);
    return;
  }
  said = null;
  render();
}

// --- TYPING (computers): the button that matches lights up; Enter answers ---
function typedNames() {
  const mode = settings.mode, names = {};
  if (mode === 'easy') for (const a of ANSWERS.easy) names[a] = [t('iv' + a)];
  return names;
}
const typed = () => parseAnswer(settings.mode, typeBox.value, typedNames());
function showMatch() {
  const a = typed(), hard = settings.mode === 'hard';
  const [root, type] = hard && a !== null ? a.split(':') : [];
  answersEl.querySelectorAll('.answer').forEach((b) => b.classList.toggle('match', a !== null && !b.hasAttribute('aria-disabled') &&
    (hard ? b.dataset.root === root || b.dataset.type === type : b.answer === a)));
}
typeBox.addEventListener('input', () => {
  if (said) { said = null; fbDetail.textContent = tf('triesAria', { n: TRIES - tries(day, settings.mode).length }); }
  showMatch();
});
typeBox.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  const a = typed();
  if (a !== null) answer(a);
  else if (typeBox.value.trim()) say();
});

tabs.forEach((b) => b.addEventListener('click', () => { stopPlay(); settings.mode = b.dataset.mode; save(); render(); }));
document.querySelector('.tabs').addEventListener('keydown', (e) => {
  const i = MODES.indexOf(settings.mode), d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
  if (!d) return;
  e.preventDefault();
  tabs[(i + d + MODES.length) % MODES.length].click();
  tabs[MODES.indexOf(settings.mode)].focus();
});
playBtn.addEventListener('click', playPuzzle);
$('today-btn').addEventListener('click', () => { stopPlay(); day = today; render(); });

// --- COPY RESULT: one line on the clipboard; nothing is sent anywhere ---
copyBtn.addEventListener('click', async () => {
  const parts = MODES.filter((m) => resultOf(day, m) !== 'open').map((m) => {
    const r = resultOf(day, m);
    return `${t(m)} ${r === 'won' ? tries(day, m).length : 'X'}/${TRIES}`;
  });
  const line = `Intervle #${day} · ${parts.join(' · ')}`;
  const ok = await copyText(line);
  copiedEl.textContent = t(ok ? 'copied' : 'copyFailed');
  setTimeout(() => { copiedEl.textContent = ''; }, 2500);
});

// --- PAST GAMES ---
const pastModal = $('past-modal'), pastList = $('past-list'), pastGraph = $('past-graph');
const renderPast = () => {
  fillPastGraph(pastGraph, { today, modes: MODES, mode: settings.mode, resultOf, triesOf: (n, mode) => tries(n, mode).length, dateText, t });
  fillPastGames(pastList, {
    today, day, modes: MODES, resultOf, dateText, t,
    onPick: (n) => { stopPlay(); day = n; modals.hideAll(false); render(); },
  });
};
$('past-btn').addEventListener('click', (e) => {
  delete pastGraph.dataset.mode;   // opens on the level being played
  modals.open(pastModal, e.currentTarget);
  renderPast();   // once it shows, so the graph can scroll to today
});

// Played in another tab: it shows here too.
window.addEventListener('storage', (e) => { if (e.key === SETTINGS_KEY && e.newValue !== null) { mergeSaved(); render(); } });

// A new day while the page is open (or coming back to it the next morning).
function checkDay() {
  const now = dayNumber(new Date());
  if (now === today) return;
  if (day === today) day = now;
  today = now;
  render();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDay(); });
window.addEventListener('focus', checkDay);
setInterval(checkDay, 60000);

// --- SETTINGS, ABOUT AND PATREON WINDOWS ---
const settingsModal = $('settings-modal'), aboutModal = $('about-modal'), helpModal = $('help-modal'), supportModal = $('support-modal');
const modals = createModalManager({
  modals: [settingsModal, aboutModal, helpModal, pastModal, supportModal],
  escapeAction: (m) => (m === supportModal && support.locked() ? 'ignore' : 'hide'),
});
closeOnBackdrop(modals);
// In a wide window the past games sit beside the game, and follow every answer.
const beside = pastBeside({ modal: pastModal, aside: document.querySelector('.past-side'), show: () => { delete pastGraph.dataset.mode; renderPast(); }, close: () => { if (modals.current() === pastModal) modals.hideAll(); } });
document.querySelectorAll('.modal-header .close-btn').forEach((b) => b.addEventListener('click', () => modals.hideAll()));
const support = createSupportPrompt({ dialog: supportModal, modals, t, isBusy: isPlaying });
$('settings-btn').addEventListener('click', (e) => modals.open(settingsModal, e.currentTarget));
aboutAndHelp(modals);

const themeSelect = $('theme-select'), langSelect = $('lang-select'), namesSeg = $('names-seg');
themeSelect.innerHTML = THEMES.map(([value, key]) => `<option value="${value}" data-i18n="${key}"></option>`).join('');
themeSelect.addEventListener('change', () => { settings.theme = themeSelect.value; applyTheme(settings.theme); saveLook({ theme: settings.theme }); });
langSelect.innerHTML = LANGUAGES.map((l) => `<option value="${l}">${LANGUAGE_NAMES[l]}</option>`).join('');
langSelect.addEventListener('change', () => { settings.lang = langSelect.value; saveLook({ lang: settings.lang }); applyLanguage(); });
// Chosen on the home page or in another tool, in another tab or before coming Back here.
watchLook((look) => {
  if (look.theme !== settings.theme) { settings.theme = themeSelect.value = look.theme; applyTheme(look.theme); setupCustomSelects(); }
  if (look.lang !== settings.lang) { settings.lang = langSelect.value = look.lang; applyLanguage(); }
});

function renderNames() {
  [...namesSeg.children].forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.names === 'solfege') === solfege())));
}
function showNames(names) {
  settings.solfege = names === 'solfege';
  renderNames();
  render();
}
[...namesSeg.children].forEach((b) => b.addEventListener('click', () => { showNames(b.dataset.names); save(); saveLook({ names: b.dataset.names }); }));
watchNames(showNames);

function applyLanguage() {
  i18n.apply();
  renderNames();
  render();
  setBusy(playBtn.classList.contains('busy'));
  sound.retell();
  if (modals.current() === pastModal) renderPast();
  setupCustomSelects();
}

// --- KEYBOARD: Space plays, 1–9 0 - = answer (typing goes to the answer box) ---
document.addEventListener('keydown', (e) => {
  if (modals.current() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  const el = document.activeElement;
  if (el === typeBox || (el && el.closest && el.closest('.custom-select, .past-side'))) return;   // their own keys
  if (e.key === ' ') { if (spaceIsFor(playBtn)) return; e.preventDefault(); if (!e.repeat) playPuzzle(); return; }
  const i = settings.mode === 'hard' ? -1 : ANSWER_KEYS.indexOf(e.key);   // Hard has two rows: type instead
  const btn = i >= 0 ? answersEl.children[i] : null;
  if (btn && !e.repeat) { e.preventDefault(); choose(btn.answer); }
});

// --- START ---
applyTheme(settings.theme);
themeSelect.value = settings.theme;
langSelect.value = settings.lang;
applyLanguage();
startGlass();
lightEdges(answersEl, '.answer');
loadRack();
registerHubWorker('../');
