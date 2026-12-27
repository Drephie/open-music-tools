/* falls-flat/falls-flat.js: Falls Flat, the daily game of the note out of tune
 * (spec: specs/falls-flat.md). The puzzles and rules are in ./game.js, the parts
 * shared with Intervle in shared/daily.js and shared/ui/daily.js; this file is
 * the screen: the day, the three modes, the notes and their marks, the sound,
 * streaks, past games, settings, windows and keyboard shortcuts.
 */
import { startAudio, createRack, pianoFreq } from '../shared/sound.js';
import { nameNotes } from '../shared/theory.js';
import { LANGUAGES, mergeStrings, createI18n } from '../shared/ui/i18n.js';
import { HUB_STRINGS } from '../shared/ui/strings.js';
import { setupCustomSelects } from '../shared/ui/select.js';
import { createModalManager } from '../shared/ui/modal.js';
import { THEMES, LANGUAGE_NAMES, PATREON_URL, DESIGNER_URL, REPO_URL, loadSettings, saveSettings, applyTheme, aboutAndHelp, closeOnBackdrop, createSupportPrompt, loadLook, saveLook, watchLook, hubNames, watchNames, soundLine, spaceIsFor } from '../shared/ui/page.js';
import { registerHubWorker } from '../shared/offline.js';
import { pageSound } from '../shared/audio-session.js';
import { prettyName as pretty } from '../shared/ui/accidentals.js';
import { daysInARow, bestDaysInARow, mergeResults } from '../shared/daily.js';
import { icon, showStreak, copyText, fillPastGames, fillPastGraph, pastBeside } from '../shared/ui/daily.js';
import { startGlass, lightEdges } from '../shared/ui/glass.js';
import { MODES, CHORDS, TRIES, dayNumber, dateOf, puzzle, status, answerOf, marksOf, validAnswer, rightMarks, nearest } from './game.js';
import { FALLS_FLAT_STRINGS } from './strings.js';

const $ = (id) => document.getElementById(id);
const SETTINGS_KEY = 'falls-flat.settings.v1';

pageSound({ isPlaying: () => isPlaying(), stop: () => { if (isPlaying()) stopSound(); } });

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
      const a = r.a.filter((x) => validAnswer(x, mode)).slice(0, TRIES);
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
  strings: mergeStrings(HUB_STRINGS, FALLS_FLAT_STRINGS),
  getLang: () => settings.lang,
  vars: { patreon: PATREON_URL, instagram: DESIGNER_URL, repo: REPO_URL },
});
const { t, tf } = i18n;

// --- THE DAY ---
let today = dayNumber(new Date());
let day = today;
const now = () => puzzle(settings.mode, day);
const tries = (n, mode) => settings.results[n]?.[mode]?.a || [];
const resultOf = (n, mode) => status(tries(n, mode), puzzle(mode, n).answer);
const done = () => resultOf(day, settings.mode) !== 'open';
const noteNames = (p) => nameNotes(p.notes, solfege()).notes.map((n) => pretty(n.name));
// Streak: only days solved on their own day count.
const liveResult = (mode) => (n) => { const r = resultOf(n, mode); return r === 'won' && settings.results[n][mode].l !== 1 ? 'late' : r; };

// --- SOUND: the grand piano, its own small errors of tuning taken out (pianoFreq) ---
const CHORD = 3.2, NOTE = 1.8, SLIDE = { hold: 1.3, slide: 0.9, dur: 4.6 };   // seconds
let rack = null, rackLoading = null, soundEnd = 0, chordOn = false, silentUntil = 0, playToken = 0, timers = [];
let tuned = false;   // after the answer: the notes as they should be, or as they were
const sound = soundLine($('loading'), t), playBtn = $('play-btn'), notesEl = $('notes');
function loadRack() {
  if (!rackLoading) {
    rackLoading = createRack({ wholePiano: true })   // pianoFreq corrects each recording's own tuning
      .then((r) => { rack = r; sound.done(); })
      .catch(() => { rackLoading = null; sound.failed(); });
  }
  return rackLoading;
}
const unlockAudio = () => { if (Tone.context.state !== 'running') startAudio(); };
['pointerup', 'touchend', 'click', 'keydown'].forEach((ev) => window.addEventListener(ev, unlockAudio, true));

const isPlaying = () => Tone.now() < soundEnd;
// While the chord plays (or gets ready), Play becomes Stop.
function setBusy(on) {
  playBtn.classList.toggle('busy', on);
  playBtn.querySelector('use').setAttribute('href', on ? '#i-stop' : '#i-play');
  const label = playBtn.querySelector('.play-label'), rest = t(done() ? 'playSlide' : 'playChord');
  label.textContent = on ? t('stop') : rest;
  label.dataset.rest = rest;   // the button keeps this width while it says Stop
}
function stopSound() {
  playToken++;   // a sound still waiting for the piano never starts
  timers.forEach(clearTimeout);
  timers = [];
  if (rack && isPlaying()) { rack.silence(); silentUntil = Tone.immediate() + 0.06; }
  soundEnd = 0;
  chordOn = false;
  notesEl.querySelectorAll('.sounding').forEach((b) => b.classList.remove('sounding'));
  setBusy(false);
}
// The sound is switched on first (Tone.start() runs at once, inside the tap) and the piano loaded.
async function soundReady() {
  const token = ++playToken;
  const starting = Tone.context.state === 'running' ? null : startAudio();
  if (starting) await starting;
  if (!rack) {
    sound.asked();
    await loadRack();
  }
  return !!rack && token === playToken;
}
const startTime = () => Math.max(Tone.immediate() + 0.01, silentUntil);
const freqs = (p, inTune) => p.notes.map((m, i) => pianoFreq(m, inTune ? 0 : p.cents[i]));

// how: 'off' (the puzzle), 'tune' (as it should be) or 'slide' (from one to the other).
async function playChord(how) {
  stopSound();
  setBusy(true);
  if (!await soundReady()) { if (!rack) setBusy(false); return; }
  const p = now(), at = startTime(), length = how === 'slide' ? SLIDE.dur : CHORD;
  if (how === 'slide') {
    rack.slidePiano(freqs(p, false), freqs(p, true), at, SLIDE);
    notesEl.classList.remove('sliding');
    setTuned(false);
    timers.push(setTimeout(() => { notesEl.classList.add('sliding'); setTuned(true); }, SLIDE.hold * 1000));
  } else {
    rack.instruments.piano.triggerAttackRelease(freqs(p, how === 'tune'), length, at);
    if (done()) setTuned(how === 'tune');
  }
  chordOn = true;
  soundEnd = at + length;
  timers.push(setTimeout(() => { chordOn = false; setBusy(false); }, length * 1000));
}
// One note, exactly as it is in the chord. Notes may ring over each other, so two can be compared.
async function playNote(i) {
  if (chordOn || playBtn.classList.contains('busy')) stopSound();
  if (!await soundReady()) return;
  const at = startTime();
  rack.instruments.piano.triggerAttackRelease(freqs(now(), done() && tuned)[i], NOTE, at);
  soundEnd = Math.max(soundEnd, at + NOTE);
  const el = cols[i].note;
  el.classList.add('sounding');
  clearTimeout(el.off);
  timers.push(el.off = setTimeout(() => el.classList.remove('sounding'), 500));
}
const playMain = () => (playBtn.classList.contains('busy') ? stopSound() : playChord(done() ? 'slide' : 'off'));

const compareEl = $('compare');
function setTuned(on) {
  tuned = on;
  notesEl.classList.toggle('tuned', on);
  [...compareEl.children].forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.tuned === 'on') === on)));
}
[...compareEl.children].forEach((b) => b.addEventListener('click', () => { notesEl.classList.add('sliding'); playChord(b.dataset.tuned === 'on' ? 'tune' : 'off'); }));

// --- SCREEN ---
const tabs = [...document.querySelectorAll('.tab')];
const triesEl = $('tries'), fbMain = $('fb-main'), fbDetail = $('fb-detail'), markedEl = $('fb-marked'), copyBtn = $('copy-btn'), copiedEl = $('copied');
const checkBtn = $('check-btn');
const dateText = (n, opts) => dateOf(n).toLocaleDateString(settings.lang, opts);

// Each note is a tile on the "in tune" line, with a place above it (too high) and one under it (too low).
// Dragging the tile, tapping a place and the up and down keys all do the same: move(i, 1 | 0 | -1).
let cols = [], colsFor = '';
let marks = {}, marked = [];   // marks: { note index: 1 | -1 }; marked: the same notes, oldest first
// The columns are built once for each puzzle and then only updated, so the keyboard keeps its place.
function buildNotes(p) {
  const key = [day, settings.mode, solfege(), settings.lang].join();
  if (key === colsFor) return;
  if (!colsFor.startsWith(`${day},${settings.mode},`)) { marks = {}; marked = []; setTuned(done()); }
  colsFor = key;
  drag = null;   // its tile is gone
  notesEl.classList.remove('sliding');
  notesEl.innerHTML = '';
  cols = noteNames(p).map((name, i) => {
    const col = document.createElement('div');
    col.className = 'note-col';
    const button = (cls, label, html, onClick) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = cls;
      b.innerHTML = html;
      b.setAttribute('aria-label', tf(label, { note: name }));
      b.addEventListener('click', onClick);
      col.appendChild(b);
      return b;
    };
    const up = button('place', 'tooHigh', '', (e) => { if (e.detail > 1) return; move(i, marks[i] === 1 ? 0 : 1); });
    const mid = button('place mid', 'noteInTune', '', () => { move(i, 0); note.focus(); });
    const note = button('note', 'playNote', '<span></span>', () => { if (!justDragged) playNote(i); });
    note.firstChild.textContent = name;
    const down = button('place', 'tooLow', '', (e) => { if (e.detail > 1) return; move(i, marks[i] === -1 ? 0 : -1); });
    makeDraggable(note, i);
    notesEl.appendChild(col);
    return { up, mid, note, down };
  });
}
const canMove = (i, to) => !done() && (to === 0 || !(to > 0 ? cols[i].up : cols[i].down).disabled);
// Puts a tile above the line (1), on it (0) or under it (-1). One note too many sends the oldest back to the line.
function move(i, to) {
  if ((marks[i] || 0) === to || !canMove(i, to)) return;
  delete marks[i];
  marked = marked.filter((k) => k !== i);
  if (to) {
    marks[i] = to;
    marked.push(i);
    if (marked.length > now().count) delete marks[marked.shift()];
  }
  render();
}
// A tile follows the finger or the mouse up and down, and settles in the nearest place; a tap still plays it.
// Only the tiles keep the page from scrolling under the finger (touch-action in falls-flat.css).
let drag = null, justDragged = false;
function makeDraggable(tile, i) {
  tile.addEventListener('pointerdown', (e) => {
    justDragged = false;
    if (drag || done() || e.button) return;
    const step = tile.offsetTop - cols[i].up.offsetTop;
    drag = { id: e.pointerId, i, tile, step, from: marks[i] || 0, y: e.clientY, moved: false, at: 0 };
    tile.setPointerCapture(e.pointerId);   // from the start: a mouse let go beside the tile still ends the drag
  });
  tile.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId || drag.tile !== tile) return;
    const dy = drag.y - e.clientY;   // up is positive, like the marks
    if (!drag.moved) {
      if (Math.abs(dy) < 6) return;
      drag.moved = true;
      tile.classList.add('dragging');
    }
    // In places, from 1 (above) to -1 (under). Towards a place already crossed out the tile gives a little, no more.
    const limit = (dir) => (canMove(i, dir) ? 1 : 0.2);
    drag.at = Math.max(-limit(-1), Math.min(limit(1), drag.from + dy / drag.step));
    tile.style.setProperty('--at', drag.at);
    const over = nearest(drag.at, drag.from);
    cols[i].up.classList.toggle('over', over === 1);
    cols[i].down.classList.toggle('over', over === -1);
  });
  const end = (e) => {
    if (!drag || drag.id !== e.pointerId || drag.tile !== tile) return;
    const { moved, at, from } = drag;
    drag = null;
    if (!moved) return;
    justDragged = true;   // the click that follows a drag isn't a tap
    setTimeout(() => { justDragged = false; }, 60);
    tile.classList.remove('dragging');
    cols[i].up.classList.remove('over');
    cols[i].down.classList.remove('over');
    if (e.type === 'pointerup') move(i, nearest(at, from));
    tile.style.setProperty('--at', marks[i] || 0);
  };
  tile.addEventListener('pointerup', end);
  tile.addEventListener('pointercancel', end);
}

// Narrow phones: a short date once Copy result or "Back to today" is there too, so the row never grows.
const narrow = matchMedia('(max-width: 400px)');
function showDate() {
  const len = narrow.matches && (!copyBtn.hidden || day !== today) ? 'short' : 'long';
  $('day-date').textContent = dateText(day, { weekday: len, day: 'numeric', month: len });
}
narrow.addEventListener('change', showDate);   // the phone was turned

function render() {
  const mode = settings.mode, p = now(), tr = tries(day, mode), st = status(tr, p.answer), open = st === 'open';
  $('day-num').textContent = '#' + day;
  $('today-btn').hidden = day === today;
  tabs.forEach((b) => {
    const on = b.dataset.mode === mode, r = resultOf(day, b.dataset.mode);
    b.setAttribute('aria-selected', String(on));
    b.tabIndex = on ? 0 : -1;
    b.querySelector('.tab-mark').innerHTML = r === 'won' ? icon('check') : r === 'lost' ? icon('cross') : '';
    b.dataset.result = r;
  });
  $('panel').setAttribute('aria-labelledby', 'tab-' + mode);
  buildNotes(p);
  const names = noteNames(p);
  $('chord-name').textContent = `${names[0]} ${t('cq_' + p.type)}`;
  $('prompt').textContent = t(p.count === 2 ? 'ask2' : 'ask1');
  $('prompt').hidden = !open;
  setBusy(playBtn.classList.contains('busy'));

  // Marks known to be wrong: every one-note try, and both of a pair when neither was right.
  const wrong = new Set(tr.filter((a) => rightMarks(a, p.answer) === 0).flatMap((a) => a.split(',')));
  const right = marksOf(p.answer);
  notesEl.classList.toggle('solved', !open);
  cols.forEach((c, i) => {
    for (const [b, dir] of [[c.up, 1], [c.down, -1]]) {
      const good = !open && right[i] === dir, bad = wrong.has(answerOf({ [i]: dir }));
      b.classList.toggle('good', good);
      b.classList.toggle('bad', bad);
      b.innerHTML = icon(bad ? 'cross' : dir > 0 ? 'up' : 'down');
      b.disabled = !open || bad;
      b.setAttribute('aria-pressed', String(open && marks[i] === dir));
    }
    c.mid.hidden = !open || !marks[i];
    c.note.classList.toggle('good', !open && !!right[i]);
    c.note.classList.toggle('moved', open && !!marks[i]);
    c.note.style.setProperty('--at', (open ? marks[i] : right[i]) || 0);
  });

  const ready = marked.length === p.count;
  checkBtn.hidden = !open;
  checkBtn.disabled = !ready || tr.includes(answerOf(marks));
  compareEl.hidden = open;

  triesEl.innerHTML = Array.from({ length: TRIES }, (_, i) => `<span class="try${i >= tr.length ? '' : tr[i] === p.answer ? ' good' : ' used'}"></span>`).join('');
  triesEl.setAttribute('aria-label', tf('triesAria', { n: open ? TRIES - tr.length : 0 }));
  $('feedback').classList.toggle('two', p.count === 2);
  fbMain.className = 'fb-main' + (st === 'won' ? ' good' : st === 'lost' || tr.length ? ' bad' : '');
  if (open) {
    const half = p.count === 2 && tr.length && rightMarks(tr[tr.length - 1], p.answer) === 1;
    const words = (m, high = 'tooHigh', low = 'tooLow') => Object.keys(m).sort().map((i) => tf(m[i] > 0 ? high : low, { note: names[i] })).join(' · ');
    const again = ready && tr.includes(answerOf(marks));   // this pair was tried already
    fbMain.textContent = tr.length ? t(half ? 'oneRight' : 'wrong') : '';
    markedEl.textContent = half && ready && !again ? words(marks) : '';
    if (half) {
      // The pairs go back to the line, so they stay written. While one more note is
      // to be marked, narrow windows write only that (not .brief). On phones the words
      // are short, so each pair keeps to one line.
      const pair = (a) => (matchMedia('(max-width: 999px)').matches ? words(marksOf(a), 'highShort', 'lowShort') : words(marksOf(a)));
      const halves = tr.filter((a) => rightMarks(a, p.answer) === 1), latest = again ? answerOf(marks) : halves[halves.length - 1];
      const line = (a) => `<span${marked.length === 1 ? ' class="brief"' : ''}>${again && a === latest ? tf('already', { name: pair(a) }) : tf('tried', { pair: pair(a) })}</span>`;
      fbDetail.innerHTML = marked.length === 1 ? `${line(latest)}<span>${t('markOne')}</span>` : halves.map(line).join('');
    } else fbDetail.textContent = again ? tf('already', { name: words(marks) }) : ready ? words(marks) : marked.length ? t('markOne') : tr.length ? tf('triesAria', { n: TRIES - tr.length }) : t('markHow');
  } else {
    markedEl.textContent = '';
    fbMain.textContent = st === 'lost' ? t('lost') : tr.length === 1 ? t('right1') : tf('rightN', { n: tr.length });
    fbDetail.innerHTML = Object.keys(right).map((i) => tf(p.cents[i] > 0 ? 'wasHigh' : 'wasLow',
      { note: names[i], deg: t('deg_' + CHORDS[p.type][i]), n: Math.abs(p.cents[i]) })).join('<br>');
  }
  copyBtn.hidden = MODES.every((m) => resultOf(day, m) === 'open');
  showDate();

  showStreak($('streak'), { name: t(mode), n: daysInARow(today, liveResult(mode)), best: bestDaysInARow(today, liveResult(mode)), t, tf });
  beside.refresh([day, today, mode, settings.lang, JSON.stringify(settings.results[day])].join());
}

function check() {
  if (checkBtn.disabled || done()) return;
  mergeSaved();
  if (done()) { render(); setTuned(true); return; }   // finished in another tab
  if (tries(day, settings.mode).includes(answerOf(marks))) { render(); return; }
  const mode = settings.mode, hadFocus = document.activeElement === checkBtn;
  const r = ((settings.results[day] ||= {})[mode] ||= { a: [], l: day === today ? 1 : 0 });
  r.a.push(answerOf(marks));
  save();
  marks = {};
  marked = [];
  render();
  if (hadFocus) (done() ? playBtn : cols[0].note).focus();
  if (done()) playChord('slide');
}
checkBtn.addEventListener('click', check);

function goTo(n) { stopSound(); day = n; render(); }
tabs.forEach((b) => b.addEventListener('click', () => { stopSound(); settings.mode = b.dataset.mode; save(); render(); }));
document.querySelector('.tabs').addEventListener('keydown', (e) => {
  const i = MODES.indexOf(settings.mode), d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
  if (!d) return;
  e.preventDefault();
  tabs[(i + d + MODES.length) % MODES.length].click();
  tabs[MODES.indexOf(settings.mode)].focus();
});
playBtn.addEventListener('click', playMain);
$('today-btn').addEventListener('click', () => goTo(today));

// --- COPY RESULT: one line on the clipboard; nothing is sent anywhere ---
copyBtn.addEventListener('click', async () => {
  const parts = MODES.filter((m) => resultOf(day, m) !== 'open').map((m) => `${t(m)} ${resultOf(day, m) === 'won' ? tries(day, m).length : 'X'}/${TRIES}`);
  const ok = await copyText(`Falls Flat #${day} · ${parts.join(' · ')}`);
  copiedEl.textContent = t(ok ? 'copied' : 'copyFailed');
  setTimeout(() => { copiedEl.textContent = ''; }, 2500);
});

// --- PAST GAMES ---
const pastModal = $('past-modal'), pastList = $('past-list'), pastGraph = $('past-graph');
const renderPast = () => {
  fillPastGraph(pastGraph, { today, modes: MODES, mode: settings.mode, resultOf, triesOf: (n, mode) => tries(n, mode).length, dateText, t });
  fillPastGames(pastList, {
    today, day, modes: MODES, resultOf, dateText, t,
    onPick: (n) => { modals.hideAll(false); goTo(n); },
  });
};
$('past-btn').addEventListener('click', (e) => {
  delete pastGraph.dataset.mode;   // opens on the level being played
  modals.open(pastModal, e.currentTarget);
  renderPast();   // once it shows, so the graph can scroll to today
});

// Played in another tab: it shows here too.
window.addEventListener('storage', (e) => {
  if (e.key !== SETTINGS_KEY || e.newValue === null) return;
  const was = done();
  mergeSaved();
  if (done() && !was) { stopSound(); setTuned(true); }
  render();
});

// A new day while the page is open (or coming back to it the next morning).
function checkDay() {
  const n = dayNumber(new Date());
  if (n === today) return;
  const follow = day === today;
  today = n;
  if (follow) goTo(n); else render();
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
  sound.retell();
  if (modals.current() === pastModal) renderPast();
  setupCustomSelects();
}

// --- KEYBOARD: Space = the chord, 1–5 = a note, arrows = choose a note and move it, Enter = Check ---
document.addEventListener('keydown', (e) => {
  if (modals.current() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  const el = document.activeElement;
  if (el && el.closest && el.closest('.custom-select, .past-side')) return;   // their own keys
  const at = cols.findIndex((c) => Object.values(c).includes(el));
  if (e.key === ' ') { if (!cols.some((c) => c.note === el) && spaceIsFor(playBtn)) return; e.preventDefault(); if (!e.repeat) playMain(); return; }
  if (/^[1-5]$/.test(e.key) && cols[e.key - 1]) {
    e.preventDefault();
    if (!e.repeat) { cols[e.key - 1].note.focus(); playNote(e.key - 1); }
  } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault();
    const d = e.key === 'ArrowRight' ? 1 : -1;
    cols[at < 0 ? (d > 0 ? 0 : cols.length - 1) : (at + d + cols.length) % cols.length].note.focus();
  } else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
    e.preventDefault();
    if (at < 0) { cols[0].note.focus(); return; }   // first choose a note, then move it
    if (!e.repeat) { cols[at].note.focus(); move(at, Math.max(-1, Math.min(1, (marks[at] || 0) + (e.key === 'ArrowUp' ? 1 : -1)))); }
  } else if (e.key === 'Enter' && !checkBtn.disabled && !done() && (!el || el === document.body || cols.some((c) => c.note === el))) {
    e.preventDefault();   // on any other button, Enter presses that button
    check();
  }
});

// --- START ---
applyTheme(settings.theme);
themeSelect.value = settings.theme;
langSelect.value = settings.lang;
applyLanguage();
startGlass();
lightEdges(notesEl, '.note-col, .note');
loadRack();
registerHubWorker('../');
