/* stringalong/stringalong.js: Stringalong, the daily game of the line that sings (spec:
 * specs/stringalong.md). The songs are in ./songs.js, the boards and rules in ./game.js, the
 * parts shared with the other daily games in shared/daily.js and shared/ui/daily.js; this
 * file is the screen: the board and the string under the finger, the sound, the three
 * parts, the songbook, settings, windows and keyboard.
 *
 * The one rule of a take: when the line can go no further it sings by itself, whether every
 * pad is on it or it is stuck. Until then nothing says what is right: the ear does.
 */
import { startAudio, createRack } from '../shared/sound.js';
import { LANGUAGES, mergeStrings, createI18n } from '../shared/ui/i18n.js';
import { HUB_STRINGS } from '../shared/ui/strings.js';
import { setupCustomSelects } from '../shared/ui/select.js';
import { createModalManager } from '../shared/ui/modal.js';
import { THEMES, LANGUAGE_NAMES, PATREON_URL, DESIGNER_URL, REPO_URL, loadSettings, saveSettings, applyTheme, aboutAndHelp, closeOnBackdrop, createSupportPrompt, loadLook, saveLook, watchLook, soundLine, spaceIsFor } from '../shared/ui/page.js';
import { registerHubWorker } from '../shared/offline.js';
import { pageSound } from '../shared/audio-session.js';
import { daysInARow, bestDaysInARow } from '../shared/daily.js';
import { icon, showStreak, copyText, fillPastGames, pastBeside } from '../shared/ui/daily.js';
import { startGlass } from '../shared/ui/glass.js';
import { PARTS, dayNumber, dateOf, songOf, boardOf, goodUntil, stuck, solves, nextPad, joins, validPart, mergeDays } from './game.js';
import { STRINGALONG_STRINGS } from './strings.js';

const $ = (id) => document.getElementById(id);
const SETTINGS_KEY = 'stringalong.settings.v1';

pageSound({ isPlaying: () => isPlaying(), stop: () => stopAll() });

// --- SETTINGS: each day's three parts (game results, not people's work) ---
function readResults() {
  const saved = loadSettings(SETTINGS_KEY).results, results = {};
  for (const [n, d] of Object.entries(saved && typeof saved === 'object' ? saved : {})) {
    if (!/^\d+$/.test(n) || !d || !Array.isArray(d.parts)) continue;
    const parts = d.parts.slice(0, PARTS).map(validPart);
    if (parts.length && parts.every(Boolean)) results[n] = { parts, l: d.l ? 1 : 0 };
  }
  return results;
}
const settings = { results: readResults() };
Object.assign(settings, loadLook(loadSettings(SETTINGS_KEY)));   // theme and language: the hub's one choice
const save = () => { settings.results = mergeDays(settings.results, readResults()); saveSettings(SETTINGS_KEY, { results: settings.results }); };

const i18n = createI18n({
  strings: mergeStrings(HUB_STRINGS, STRINGALONG_STRINGS),
  getLang: () => settings.lang,
  vars: { patreon: PATREON_URL, instagram: DESIGNER_URL, repo: REPO_URL },
});
const { t, tf } = i18n;

// --- THE DAY ---
let today = dayNumber(new Date()), day = today, part = 0, board = null;
const partsOf = (n) => settings.results[n]?.parts || [];
const partDone = (n, p) => !!partsOf(n)[p]?.d;
const finished = (n) => partDone(n, PARTS - 1);
const mine = () => partsOf(day)[part] || { t: 0, h: 0, e: 0, d: 0, s: [], v: [] };
// Changes what is saved of this part.
function note(change) {
  const d = (settings.results[day] ||= { parts: [], l: 0 });
  d.parts[part] = { ...mine(), ...change };
  if (change.d && part === PARTS - 1 && day === today) d.l = 1;   // finished on its own day: it counts for the streak
  save();
}
const liveResult = (n) => (finished(n) ? (settings.results[n].l ? 'won' : 'late') : 'open');
const titleOf = (n) => { const { title } = songOf(n).song; return typeof title === 'string' ? title : title[settings.lang] || title.en; };

// --- SOUND ---
let rack = null, rackLoading = null, plop = null, held = null, heldEnd = 0, timers = [], token = 0, playing = '';   // playing: '' | 'listen' | 'take' | 'song'
const sound = soundLine($('loading'), t);
function loadRack() {
  rackLoading ||= createRack().then((r) => {
    rack = r;
    plop = new Tone.MembraneSynth({ octaves: 1.4, pitchDecay: 0.09, envelope: { attack: 0.002, decay: 0.16, sustain: 0, release: 0.05 }, volume: -13 }).connect(r.master);
    sound.done();
  }).catch(() => { rackLoading = null; sound.failed(); });
  return rackLoading;
}
const unlock = () => { if (Tone.context.state !== 'running') startAudio(); };
['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'].forEach((ev) => window.addEventListener(ev, unlock, true));
let busyUntil = 0;
const isPlaying = () => !!playing || Tone.now() < busyUntil;
const freq = (m) => 440 * 2 ** ((m - 69) / 12);
// A pad under the finger: at once, and the note before it fades as this one begins, so the line is tied together.
function pluck(midi, strength = 0.75, length = 0.9) {
  if (!rack) { sound.asked(); loadRack(); return; }
  const piano = rack.instruments.piano, at = Tone.immediate();
  damp(at + 0.12);
  const f = held = freq(midi);
  piano.triggerAttack(f, at, strength);
  heldEnd = setTimeout(() => { if (held === f) damp(); }, length * 1000);
  busyUntil = at + length;
}
function damp(at) {   // lets go of the pad's note that still sounds
  clearTimeout(heldEnd);
  if (held && rack) rack.instruments.piano.triggerRelease(held, at);
  held = null;
}
const later = (seconds, fn) => timers.push(setTimeout(fn, Math.max(0, seconds * 1000)));
function quiet() {
  token++;
  timers.forEach(clearTimeout);
  timers = [];
  clearTimeout(breath);
  breath = 0;
  damp();
  if (playing && rack) rack.silence();
  playing = '';
  busyUntil = 0;
  boardEl.classList.remove('singing');
  boardEl.querySelectorAll('.lit').forEach((p) => p.classList.remove('lit'));
  rhythmEl.querySelectorAll('.now').forEach((x) => x.classList.remove('now'));
}
// A tune that reached its end: its last note may ring on.
const ended = () => { playing = ''; quiet(); };
async function soundReady() {
  const mineToken = token;
  if (Tone.context.state !== 'running') await startAudio();
  if (!rack) { sound.asked(); await loadRack(); }
  return !!rack && mineToken === token;
}
// Plays notes of a phrase in time. Each is sent off just before it sounds, so Stop can cut the rest.
function sing(music, { from = 0, upTo = music.notes.length, chords = false, midi = null, onNote = () => {}, onEnd = () => {}, wait = 0.06 }) {
  const beat = 60 / songOf(day).song.bpm, piano = rack.instruments.piano, zero = Tone.now() + wait, now = () => Tone.now();
  const send = (at, beats, what, strength) => later(at - now() - 0.09, () => piano.triggerAttackRelease(what, Math.max(0.12, beats * beat * 0.98), Math.max(at, Tone.now()), strength));
  const t0 = music.notes[from].at;
  for (let i = from; i < upTo; i++) {
    const n = music.notes[i], at = zero + (n.at - t0) * beat;
    send(at, n.beats, freq(midi ? midi[i] : n.midi), chords ? 0.85 : 0.75);
    later(at - now(), () => onNote(i));
  }
  if (chords) music.chords.forEach((c) => send(zero + (c.at - t0) * beat, c.beats, c.midis.map(freq), 0.32));
  const last = music.notes[upTo - 1], end = (last ? last.at + last.beats - t0 : 0) * beat;
  later(zero + end - now(), onEnd);
  return end;
}

// --- THE BOARD ---
const boardEl = $('board'), svg = $('string'), rhythmEl = $('rhythm'), panel = $('panel');
const playBtn = $('play-btn'), secondBtn = $('second-btn'), sayEl = document.querySelector('.say'), sayMain = $('say-main'), sayMore = $('say-more');
const tabs = [...document.querySelectorAll('.tab')];
let pads = [], line = [], cell = 84, at = [], loose = null, breath = 0, focusPad = 0, hinted = -1;
const still = matchMedia('(prefers-reduced-motion: reduce)');

// The room for the board: four pads high, or what the window has left.
function measure() {
  const side = matchMedia('(pointer: coarse) and (orientation: landscape) and (max-height: 500px) and (min-width: 560px)').matches;
  const wide = matchMedia('(min-width: 1000px) and (min-height: 600px)').matches;
  const most = wide ? 440 : 372;
  if (!side) boardEl.style.setProperty('--board-h', most + 'px');   // as high as we'd like, then less by what doesn't fit
  const room = side ? Math.min(innerHeight - boardEl.getBoundingClientRect().top - 12, 340) : Math.max(232, most - Math.max(0, document.documentElement.scrollHeight - innerHeight));
  if (side) boardEl.style.setProperty('--board-w', room + 'px');
  boardEl.style.setProperty('--board-h', room + 'px');
  const width = side ? room : boardEl.clientWidth;
  cell = Math.min(wide ? 118 : 100, room / board.rows, width / board.cols);
  const x0 = (width - cell * board.cols) / 2 + cell / 2, y0 = (room - cell * board.rows) / 2 + cell / 2;
  at = board.cells.map(([r, c]) => ({ x: x0 + c * cell, y: y0 + r * cell }));
  boardEl.style.setProperty('--pad', `${Math.round(cell * 0.81)}px`);
  pads.forEach((p, i) => { p.style.setProperty('--x', at[i].x); p.style.setProperty('--y', at[i].y); });
  drawString();
}
function build() {
  board = boardOf(day, part);
  pads.forEach((p) => p.remove());
  const heights = [...new Set(board.midi)].sort((a, b) => a - b);
  pads = board.midi.map((m, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pad';
    const h = heights.indexOf(m);
    b.style.setProperty('--h', heights.length > 1 ? h / (heights.length - 1) : 0.5);
    b.dataset.h = h + 1;
    b.dataset.max = heights.length;
    b.addEventListener('click', (e) => { if (e.detail === 0) press(i); });   // the keyboard and screen readers; fingers and mice come by pointer events
    b.addEventListener('focus', () => { focusPad = i; pads.forEach((p, k) => { p.tabIndex = k === i ? 0 : -1; }); });
    boardEl.insertBefore(b, svg);
    return b;
  });
  const m = mine(), tidy = [];
  for (const p of m.s) { if (p >= pads.length || !joins(board, tidy, p)) break; tidy.push(p); }
  // Left in the middle of a take: one pad back, so there is something to do.
  if (!m.d && tidy.length > 1 && (tidy.length === pads.length || stuck(board, tidy))) tidy.pop();
  line = m.d && tidy.length < pads.length ? [...board.path] : tidy.length ? tidy : [board.start];
  focusPad = board.start;
  loose = null;
  hinted = -1;
  rhythmEl.innerHTML = board.music.notes.map((n) => `<i style="--beats:${n.beats}"></i>`).join('');
  measure();
}
const known = (i) => part === 0 || partDone(day, part) || mine().v.includes(i);
const mid = (a, b, bow = 0) => { const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1; return `M${a.x} ${a.y}Q${(a.x + b.x) / 2 - (dy / d) * bow} ${(a.y + b.y) / 2 + (dx / d) * bow} ${b.x} ${b.y}`; };
let bows = {}, bowing = 0;   // bows: { piece of the string: when it was plucked }
function drawString() {
  const gold = partDone(day, part), now = performance.now();
  const piece = (i) => {
    const since = now - (bows[i] ?? -1e9);
    return mid(at[line[i]], at[line[i + 1]], since < 300 ? 2 * 6 * Math.sin((since / 300) * Math.PI * 5) * (1 - since / 300) : 0);
  };
  const all = line.slice(1).map((_, i) => piece(i)).join('');
  const end = at[line[line.length - 1]];
  svg.classList.toggle('gold-light', gold);
  svg.innerHTML = (all ? `<path class="glow" d="${all}"/><path class="under" d="${all}"/><path class="thread${gold ? ' gold' : ''}" d="${all}"/>` : '')
    + (loose && !gold ? `<path class="loose" d="${mid(end, loose)}"/>` : '') + (gold ? '' : `<circle cx="${end.x}" cy="${end.y}" r="8"/>`);
}
function wobble(i) {
  if (still.matches || i < 0) return;
  bows[i] = performance.now();
  if (bowing) return;
  const step = () => { drawString(); bowing = Object.values(bows).some((s) => performance.now() - s < 300) ? requestAnimationFrame(step) : 0; };
  bowing = requestAnimationFrame(step);
}
function hit(i) {
  const p = pads[i];
  p.classList.add('hit');
  clearTimeout(p.off);
  p.off = setTimeout(() => p.classList.remove('hit'), 80);
}
function touched(i) {   // a pad keeps its note once it was touched
  if (part && !mine().v.includes(i) && !partDone(day, part)) note({ v: [...mine().v, i] });
}

// Everything that depends on the line: pads, string, rhythm, words.
function show() {
  const won = partDone(day, part), end = line[line.length - 1];
  boardEl.classList.toggle('won', won);
  rhythmEl.classList.toggle('won', won);
  pads.forEach((p, i) => {
    const on = line.includes(i);
    p.classList.toggle('known', known(i) || on);
    p.classList.toggle('on', on);
    p.classList.toggle('next', !won && (i === hinted || (hinted < 0 && line.length === 1 && i === board.start)));
    p.tabIndex = i === focusPad ? 0 : -1;
    const words = [known(i) || on ? tf('padKnown', { n: i + 1, h: p.dataset.h, max: p.dataset.max }) : tf('padBlank', { n: i + 1 })];
    if (i === board.start) words.push(t('padStart'));
    if (on) words.push(t('padOn'));
    p.setAttribute('aria-label', words.join(', '));
    if (i === end) p.setAttribute('aria-current', 'true'); else p.removeAttribute('aria-current');
  });
  [...rhythmEl.children].forEach((x, i) => x.classList.toggle('done', i < line.length && (won || line.length > 1)));
  drawString();
}
let words = null;   // what the words over the board say, kept so a new language says it again
function say(main, more = '', { good = false, title = false } = {}) {
  words = [main, more, { good, title }];
  sayMain.textContent = typeof main === 'function' ? main() : main ? t(main) : '';
  sayMore.textContent = typeof more === 'function' ? more() : more ? t(more) : '';
  sayMain.classList.toggle('good', good);
  sayEl.classList.toggle('title', title);
}
const sayLeft = () => say('', () => tf('left', { n: pads.length - line.length }));
function sayRest() {   // the words of a part nobody is singing right now
  const m = mine();
  if (finished(day)) sayTitle();
  else if (m.d) sayWon();
  else if (line.length > 1) sayLeft();
  else say('', ['start', 'start2', 'start3'][part]);
}
const hintsText = (n) => (n ? (n === 1 ? t('hints1') : tf('hintsN', { n })) : t('hints0'));
const sayWon = () => { const m = mine(); say(() => (m.t === 1 ? t('won1') : tf('wonN', { n: m.t })), m.h ? () => hintsText(m.h) : m.e ? '' : 'heart', { good: true }); };
function sayTitle() {
  const { by, year } = songOf(day).song;
  say(() => titleOf(day), () => tf(by ? 'doneBy' : year ? 'trad' : 'tradNoYear', { by, year }), { good: true, title: true });
}

// --- THE LINE ---
let drag = null;
const cutTo = (n) => { line = line.slice(0, n); note({ s: line }); };
let sung = false;   // this line has had its take
// The line sings after a short breath, once, when it can go no further.
function arm(ms) {
  clearTimeout(breath);
  breath = 0;
  if (!sung && !playing && !partDone(day, part) && line.length > 1 && (line.length === pads.length || stuck(board, line))) breath = setTimeout(take, ms);
}
function changed() {
  hinted = -1;
  sung = false;
  clearTimeout(breath);
  breath = 0;
  show();
  if (line.length === pads.length) { sayLeft(); arm(420); return; }
  if (stuck(board, line) && line.length > 1) {
    say('stuck', 'stuckMore');
    if (!still.matches) pads.forEach((p, i) => { if (!line.includes(i)) { p.classList.remove('shiver'); void p.offsetWidth; p.classList.add('shiver'); } });
    if (!drag) arm(1600);   // time to slide back, for free
    return;
  }
  sayLeft();
}
function addPad(i) {
  line = [...line, i];
  touched(i);
  note({ s: line });
  pluck(board.midi[i]);
  hit(i);
  wobble(line.length - 2);
  changed();
}
function backTo(n) {   // the line keeps its first n pads
  const end = line[n - 1];
  cutTo(n);
  pluck(board.midi[end], 0.3, 0.25);
  changed();
}
function sample(i) {   // a pad that can't join the line only sounds, and shows its note
  touched(i);
  pluck(board.midi[i]);
  hit(i);
  show();
}
// A tap or Enter on a pad.
function press(i) {
  if (playing) interrupt();
  if (partDone(day, part)) { sample(i); return; }
  const k = line.indexOf(i);
  if (k >= 0) { if (k < line.length - 1) backTo(k + 1); else sample(i); } else if (joins(board, line, i)) addPad(i); else sample(i);
}
const place = (e) => { const r = boardEl.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
const padAt = (p, reach) => at.findIndex((a) => Math.hypot(a.x - p.x, a.y - p.y) <= reach * cell);
boardEl.addEventListener('pointerdown', (e) => {
  if (e.button || drag) return;
  const p = place(e), i = padAt(p, 0.5);
  if (i < 0) return;
  e.preventDefault();
  pads[i].focus({ preventScroll: true });
  boardEl.setPointerCapture(e.pointerId);
  clearTimeout(breath);   // never under the finger; letGo starts it again
  breath = 0;
  drag = { id: e.pointerId, last: p, over: i, harp: false };
  press(i);
  drag.harp = line[line.length - 1] !== i || partDone(day, part);   // from a pad that isn't on the line: only a harp
});
// Every point the finger went through, also between two frames, so a fast stroke skips no pad.
function through(p) {
  const { last } = drag, n = Math.max(1, Math.ceil(Math.hypot(p.x - last.x, p.y - last.y) / (cell * 0.12)));
  for (let k = 1; k <= n; k++) {
    const i = padAt({ x: last.x + ((p.x - last.x) * k) / n, y: last.y + ((p.y - last.y) * k) / n }, 0.36);
    if (i < 0 || i === drag.over) continue;
    drag.over = i;
    if (drag.harp) sample(i);
    else if (i === line[line.length - 2]) backTo(line.length - 1);
    else if (joins(board, line, i)) addPad(i);
  }
  drag.last = p;
}
boardEl.addEventListener('pointermove', (e) => {
  if (!drag || drag.id !== e.pointerId || playing) return;
  const all = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
  (all.length ? all : [e]).forEach((x) => through(place(x)));
  if (!drag.harp) { loose = line.length < pads.length ? drag.last : null; drawString(); }
});
function letGo(e) {
  if (!drag || drag.id !== e.pointerId) return;
  drag = null;
  loose = null;
  drawString();
  if (!breath) arm(700);
}
boardEl.addEventListener('pointerup', letGo);
boardEl.addEventListener('pointercancel', letGo);

// --- A TAKE: the line sings ---
let falling = null;   // what a take still has to do when it is cut short
function interrupt() {
  const f = falling;
  falling = null;
  quiet();
  buttons();
  if (f) f();
}
async function take() {
  if (partDone(day, part) || playing) return;
  const good = goodUntil(board, line), won = solves(board, line), path = [...line], left = pads.length - line.length;
  quiet();
  if (!await soundReady() || line.join() !== path.join()) return;   // the line may change while the piano loads
  playing = 'take';
  sung = true;
  drag = null;
  loose = null;
  note({ t: mine().t + 1 });
  if (won) { win(path); return; }
  buttons();
  boardEl.classList.add('singing');
  falling = () => {
    if (good < path.length) {
      cutTo(Math.max(1, good));
      // Right notes can still lead nowhere: never send anyone on from a dead end.
      if (good < 2) say('wrongStart', 'wrongStartMore'); else if (nextPad(board, line).keep < line.length) say('trap', 'trapMore'); else say('wrongTake', 'wrongMore');
    } else say('trap', left ? 'trapMore' : '');
    show();
  };
  const upTo = Math.min(path.length, good + 1), beat = 60 / songOf(day).song.bpm;
  say('', '');
  sing(board.music, {
    upTo, midi: path.map((p) => board.midi[p]),
    onNote: (i) => {
      light(path, i);
      if (i !== good) return;   // the wrong note: it plops, and the rest of the line falls
      plop.triggerAttackRelease(190, 0.12, Tone.now());
      later(Math.min(0.3, beat * 0.6), () => {
        const rest = path.slice(Math.max(0, good - 1)).map((p) => at[p]);
        rack.silence();
        cancelAnimationFrame(bowing);   // or the wobble would paint over the falling piece
        bowing = 0;
        bows = {};
        line = path.slice(0, Math.max(1, good));
        show();
        svg.insertAdjacentHTML('beforeend', `<path class="thread fall" d="${rest.slice(1).map((b, k) => mid(rest[k], b)).join('')}"/>`);
        later(0.36, interrupt);
      });
    },
    onEnd: () => { if (good >= path.length) interrupt(); },
  });
}
function light(path, i) {
  boardEl.querySelectorAll('.lit').forEach((p) => p.classList.remove('lit'));
  pads[path[i]]?.classList.add('lit');
  wobble(i - 1);
  [...rhythmEl.children].forEach((x, k) => x.classList.toggle('now', k === i));
}
function win(path) {
  line = path;
  note({ d: 1, s: path });
  playing = 'take';
  boardEl.classList.add('singing');
  show();
  sayWon();
  render();
  const end = part === PARTS - 1;
  sing(board.music, { chords: true, onNote: (i) => light(path, i), onEnd: () => { if (end) { playing = 'song'; later(0.5, playSong); } else { ended(); buttons(); } } });
}

// The whole song: its three parts one after the other, each on its own board.
async function playSong() {
  quiet();
  if (!finished(day) || !await soundReady()) return;
  playing = 'song';
  const back = part, mineToken = token;
  const go = (p) => {
    if (mineToken !== token) return;
    part = p;
    build();
    render();
    boardEl.classList.add('singing');
    say(() => tf('part', { n: p + 1 }), '');
    const end = sing(board.music, { chords: true, wait: p ? 0.02 : 0.25, onNote: (i) => light(line, i), onEnd: () => (p < PARTS - 1 ? go(p + 1) : (ended(), part = back, build(), render())) });
    if (p === PARTS - 1) later(Math.max(0.5, end - 0.8), sayTitle);   // the name arrives with the last chord
  };
  falling = null;
  go(0);
}
async function listen() {
  if (breath && line.length === pads.length) { take(); return; }   // a full line sings first
  quiet();
  const m = mine();
  playing = 'listen';
  buttons();
  if (!await soundReady()) { if (playing === 'listen' && !rack) { playing = ''; buttons(); } return; }
  if (!m.d && !m.e) note({ e: 1 });
  if (m.d) boardEl.classList.add('singing');
  sing(board.music, {
    chords: !!m.d,
    onNote: (i) => (m.d ? light(line, i) : [...rhythmEl.children].forEach((x, k) => x.classList.toggle('now', k === i))),
    onEnd: () => { ended(); buttons(); if (part === 0 && !m.d && line.length === 1) say('', 'tip'); },
  });
}
function hint() {
  if (partDone(day, part)) return;
  if (playing) interrupt();
  clearTimeout(breath);
  breath = 0;
  const h = nextPad(board, line);
  if (h.pad === null) { take(); return; }
  const back = h.keep < line.length;
  if (back) cutTo(Math.max(1, h.keep));
  note({ h: mine().h + 1 });
  touched(h.pad);
  hinted = h.pad;
  show();
  pluck(board.midi[h.pad]);
  say('hinted', back ? 'hintBack' : '');
}

// --- SCREEN ---
const dateText = (n, opts) => dateOf(n).toLocaleDateString(settings.lang, opts);
const narrow = matchMedia('(max-width: 400px)');
function buttons() {
  const on = !!playing, won = partDone(day, part), all = finished(day);
  playBtn.classList.toggle('busy', on);
  const forward = won && !all && part < PARTS - 1 && !on;
  playBtn.querySelector('use').setAttribute('href', on ? '#i-stop' : '#i-play');
  playBtn.querySelector('svg').style.display = forward ? 'none' : '';
  playBtn.querySelector('.play-label').textContent = on ? t('stop') : forward ? tf('next', { n: part + 2 }) : t(all ? 'whole' : 'listen');
  secondBtn.textContent = t(won ? 'again' : 'hint');
  playBtn.dataset.does = on ? 'stop' : forward ? 'next' : all ? 'song' : 'listen';
}
function render() {
  $('day-num').textContent = '#' + day;
  $('today-btn').hidden = day === today;
  tabs.forEach((b, p) => {
    const r = partsOf(day)[p], open = p === 0 || partDone(day, p - 1);
    b.disabled = !open;
    b.setAttribute('aria-selected', String(p === part));
    b.tabIndex = p === part ? 0 : -1;
    b.querySelector('.tab-name').textContent = tf('part', { n: p + 1 });
    if (open) b.removeAttribute('title'); else b.title = tf('partLocked', { n: p + 1 });
    b.dataset.result = r?.d ? 'won' : 'open';
    b.querySelector('.tab-mark').innerHTML = r?.d ? (r.e || r.h ? icon('check') : icon('heart')) : '';
  });
  panel.setAttribute('aria-labelledby', 'tab-' + part);
  copyBtn.hidden = !finished(day);
  const len = narrow.matches && (!copyBtn.hidden || day !== today) ? 'short' : 'long';
  $('day-date').textContent = dateText(day, { weekday: len, day: 'numeric', month: len });
  showStreak($('streak'), { name: '', n: daysInARow(today, liveResult), best: bestDaysInARow(today, liveResult), t, tf });
  $('streak').title = `${t('dayStreak')}: ${daysInARow(today, liveResult)}, ${tf('bestStreak', { n: bestDaysInARow(today, liveResult) })}`;
  $('streak').setAttribute('aria-label', $('streak').title);
  buttons();
  show();
  beside.refresh([day, today, settings.lang, partsOf(day).map((p) => p.d).join('')].join());
}
function goTo(n, p = null) {
  if (falling) interrupt(); else quiet();   // a take that was singing is still a take
  drag = null;
  day = n;
  part = p ?? (finished(n) ? PARTS - 1 : partsOf(n).filter((x) => x.d).length);
  build();
  render();
  sayRest();
}
tabs.forEach((b, p) => b.addEventListener('click', () => goTo(day, p)));
document.querySelector('.tabs').addEventListener('keydown', (e) => {
  const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0, to = part + d;
  if (!d) return;
  e.preventDefault();
  if (tabs[to] && !tabs[to].disabled) { goTo(day, to); tabs[to].focus(); }
});
// Stop, whatever is playing, and the words go back to what they were.
function stopAll() {
  if (!playing) { if (!breath) quiet(); return; }
  const song = playing === 'song' || finished(day);
  interrupt();
  if (song) goTo(day, PARTS - 1); else if (partDone(day, part)) sayRest();
}
function main() {
  const does = playBtn.dataset.does;
  if (does === 'stop') stopAll(); else if (does === 'next') goTo(day, part + 1);
  else if (does === 'song') playSong(); else listen();
}
playBtn.addEventListener('click', main);
secondBtn.addEventListener('click', () => { if (partDone(day, part)) { if (playing) interrupt(); listen(); } else hint(); });
$('today-btn').addEventListener('click', () => goTo(today));
addEventListener('resize', () => { if (board) measure(); });
narrow.addEventListener('change', render);

// --- COPY RESULT: a few lines on the clipboard, never the song's name; nothing is sent anywhere ---
const copyBtn = $('copy-btn'), copiedEl = $('copied');
copyBtn.addEventListener('click', async () => {
  const ps = partsOf(day), hints = ps.reduce((s, p) => s + p.h, 0);
  const row = ps.map((p) => (p.t === 1 ? t('takes1') : tf('takesN', { n: p.t })) + (p.e || p.h ? '' : ' ♥')).join(' · ');
  const ok = await copyText(`Stringalong #${day}\n${row}\n${hintsText(hints)}\nopenmusictools.org/stringalong`);
  copiedEl.textContent = t(ok ? 'copied' : 'copyFailed');
  setTimeout(() => { copiedEl.textContent = ''; }, 2500);
});

// --- THE SONGBOOK: every day since #1; a finished one shows its song ---
const pastModal = $('past-modal'), pastList = $('past-list');
const renderPast = () => fillPastGames(pastList, {
  today, day, modes: [0, 1, 2], t: (k) => (typeof k === 'number' ? tf('part', { n: k + 1 }) : t(k)),
  resultOf: (n, p) => (partDone(n, p) ? 'won' : 'open'),
  dateText: (n, opts) => (finished(n) ? `${titleOf(n)} · ${dateText(n, { day: 'numeric', month: 'short' })}` : dateText(n, opts)),
  onPick: (n) => { modals.hideAll(false); goTo(n); },
});
$('past-btn').addEventListener('click', (e) => { modals.open(pastModal, e.currentTarget); renderPast(); });

// Played in another tab: it shows here too.
window.addEventListener('storage', (e) => {
  if (e.key !== SETTINGS_KEY || e.newValue === null || playing || drag) return;
  const was = JSON.stringify(partsOf(day));
  settings.results = mergeDays(settings.results, readResults());
  if (JSON.stringify(partsOf(day)) !== was) goTo(day, Math.min(part, partsOf(day).filter((x) => x.d).length)); else render();
});
// A new day while the page is open (or coming back to it the next morning).
function checkDay() {
  const n = dayNumber(new Date());
  if (n === today || playing || drag) return;
  const follow = day === today && (finished(day) || !partsOf(day).length);   // a song half done stays on the screen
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
const beside = pastBeside({ modal: pastModal, aside: document.querySelector('.past-side'), show: renderPast, close: () => { if (modals.current() === pastModal) modals.hideAll(); } });
document.querySelectorAll('.modal-header .close-btn').forEach((b) => b.addEventListener('click', () => modals.hideAll()));
const support = createSupportPrompt({ dialog: supportModal, modals, t, isBusy: () => isPlaying() || !!drag });
$('settings-btn').addEventListener('click', (e) => modals.open(settingsModal, e.currentTarget));
aboutAndHelp(modals);

const themeSelect = $('theme-select'), langSelect = $('lang-select');
themeSelect.innerHTML = THEMES.map(([value, key]) => `<option value="${value}" data-i18n="${key}"></option>`).join('');
themeSelect.addEventListener('change', () => { settings.theme = themeSelect.value; applyTheme(settings.theme); saveLook({ theme: settings.theme }); measure(); });
langSelect.innerHTML = LANGUAGES.map((l) => `<option value="${l}">${LANGUAGE_NAMES[l]}</option>`).join('');
langSelect.addEventListener('change', () => { settings.lang = langSelect.value; saveLook({ lang: settings.lang }); applyLanguage(); });
watchLook((look) => {
  if (look.theme !== settings.theme) { settings.theme = themeSelect.value = look.theme; applyTheme(look.theme); setupCustomSelects(); measure(); }
  if (look.lang !== settings.lang) { settings.lang = langSelect.value = look.lang; applyLanguage(); }
});
function applyLanguage() {
  i18n.apply();
  render();
  if (words) say(...words);
  measure();
  sound.retell();
  if (modals.current() === pastModal) renderPast();
  setupCustomSelects();
}

// --- KEYBOARD: Space = listen, arrows = from pad to pad, Enter = join, Backspace = take one off, H = hint ---
document.addEventListener('keydown', (e) => {
  if (modals.current() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  const el = document.activeElement;
  if (el && el.closest && el.closest('.custom-select, .past-side')) return;   // their own keys
  if (e.key === ' ') { if (!pads.includes(el) && spaceIsFor(playBtn)) return; e.preventDefault(); if (!e.repeat) main(); return; }
  const move = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
  if (move) {
    e.preventDefault();
    const [r, c] = board.cells[focusPad];
    if (!pads.includes(el)) { pads[focusPad].focus(); return; }
    // The nearest pad that way: missing pads are jumped over.
    let best = -1, far = Infinity;
    board.cells.forEach(([y, x], i) => {
      const along = (y - r) * move[0] + (x - c) * move[1], off = Math.abs((y - r) * move[1]) + Math.abs((x - c) * move[0]);
      if (along > 0 && along + 3 * off < far) { far = along + 3 * off; best = i; }
    });
    if (best >= 0) pads[best].focus();
  } else if (e.key === 'Backspace') {
    e.preventDefault();
    if (playing) interrupt();
    if (!partDone(day, part) && line.length > 1) { backTo(line.length - 1); pads[line[line.length - 1]].focus(); }
  } else if (e.key.toLowerCase() === 'h') { e.preventDefault(); if (!e.repeat) hint(); }
});

// --- START ---
applyTheme(settings.theme);
themeSelect.value = settings.theme;
langSelect.value = settings.lang;
goTo(today);
applyLanguage();
startGlass();
loadRack();
document.fonts?.ready.then(measure);   // the real letters may be taller
registerHubWorker();
