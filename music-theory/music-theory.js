/* music-theory/music-theory.js: the Music Theory course (spec: specs/music-theory.md).
 * The lessons and questions come from ./course.js, the staff from
 * shared/ui/staff.js and the piano from shared/sound.js; this file is the
 * screen: the course path, the band's stage, Learn cards, questions (buttons,
 * an on-screen keyboard, tapping a rhythm), the end of a lesson, the cards and
 * the certificate, settings, windows and keyboard shortcuts.
 * Checking aid: the address #try=<kind>&clef=<clef> opens a run of one kind of
 * question (course.js KINDS) that saves nothing.
 */
import { startAudio, createRack } from '../shared/sound.js';
import { midiToFreq, spellOnLetter, BLACK_KEY_LEAN } from '../shared/theory.js';
import { LANGUAGES, mergeStrings, createI18n } from '../shared/ui/i18n.js';
import { HUB_STRINGS } from '../shared/ui/strings.js';
import { setupCustomSelects } from '../shared/ui/select.js';
import { createModalManager } from '../shared/ui/modal.js';
import { THEMES, LANGUAGE_NAMES, PATREON_URL, DESIGNER_URL, REPO_URL, loadSettings, saveSettings, applyTheme, closeOnBackdrop, createSupportPrompt, loadLook, saveLook, watchLook, hubNames, watchNames, soundLine, spaceIsFor } from '../shared/ui/page.js';
import { guardStartOver,
  pathHtml, goalTicks, showDays, showFinished, reviewUnderStart, firstOpenBefore, lockTip, plainNumbers, answerIndex, finishButtons, pressFinish, pathKeys, keepPlace,
} from '../shared/ui/course-path.js';
import { createLessonCard } from '../shared/ui/lesson-card.js';
import { staffSvg, staffText } from '../shared/ui/staff.js';
import { accidentalHtml, prettyName } from '../shared/ui/accidentals.js';
import { registerHubWorker } from '../shared/offline.js';
import { startGlass } from '../shared/ui/glass.js';
import { pageSound } from '../shared/audio-session.js';
import { THEORY_STRINGS } from './strings.js';
import * as C from './course.js';
import { whyOf } from './why.js';

const $ = (id) => document.getElementById(id);
const SETTINGS_KEY = 'music-theory.settings.v1';
const SECTION_LETTER = (si) => String.fromCharCode(65 + si);

// On iPhone, play even when the silent switch is on (Safari 16.4+; ignored elsewhere).
pageSound({ isPlaying: () => isPlaying(), stop: () => { if (isPlaying()) stopSound(); } });

// --- SETTINGS (in this browser only: progress and choices; never people's work) ---
function readSettings() {
  const s = loadSettings(SETTINGS_KEY);
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const int = (v, lo, hi, def) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= lo && n <= hi ? n : def; };
  const day = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const st = C.carryStars(obj(s.stars)), streak = obj(s.streak), goal = obj(s.goal), days = obj(s.days);
  const cardIds = C.CARDS.map((c) => c.id);
  return {
    stars: C.LESSONS.map((l) => int(st[l.id], 0, 3, 0)),
    streak: { last: day(streak.last), count: int(streak.count, 0, 99999, 0), rest: day(streak.rest) },
    goal: { day: day(goal.day), done: int(goal.done, 0, 999, 0) },
    goalSize: C.GOALS.includes(s.goalSize) ? s.goalSize : 1,
    days: { count: int(days.count, 0, 99999, 0), last: day(days.last) },
    restUsed: s.restUsed === true,
    perfect: s.perfect === true,
    reviews: int(s.reviews, 0, 999999, 0),
    flawlessRun: int(s.flawlessRun, 0, 999999, 0),
    lessons: int(s.lessons, 0, 999999, 0),
    cards: (Array.isArray(s.cards) ? s.cards : []).filter((c) => cardIds.includes(c)),
    mistakes: (Array.isArray(s.mistakes) ? s.mistakes : []).filter(C.validQuestion).slice(0, 30).map(C.repairQuestion),
    sound: s.sound !== false,
    solfege: typeof s.solfege === 'boolean' ? s.solfege : null,   // null: follows the language
  };
}
const settings = readSettings();
// Theme and language are one choice for the whole hub.
Object.assign(settings, loadLook(loadSettings(SETTINGS_KEY)));
// With ?new in the address (lessons Drephie hasn't tried yet) every lesson is open and nothing is saved.
const save = () => !C.NEW && saveSettings(SETTINGS_KEY, {
  ...settings, theme: undefined, lang: undefined,
  stars: Object.fromEntries(C.LESSONS.map((l, i) => [l.id, settings.stars[i]]).filter(([, v]) => v)),
});
if (hubNames()) settings.solfege = hubNames() === 'solfege';   // one choice for every tool
const solfege = () => (settings.solfege === null ? settings.lang !== 'en' : settings.solfege);
const today = () => C.dayKey(new Date());

const i18n = createI18n({
  strings: mergeStrings(HUB_STRINGS, THEORY_STRINGS),
  getLang: () => settings.lang,
  vars: { patreon: PATREON_URL, instagram: DESIGNER_URL, repo: REPO_URL },
});
const { t, tf } = i18n;
const icon = (id, cls = '') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const starsHtml = (n) => [0, 1, 2].map((i) => icon('star', i < n ? 'star on' : 'star')).join('');

// Note names in the chosen names (letters or Do Re Mi), spelled on their letter.
const nameOf = (n) => spellOnLetter(n.l, ((C.midiOf(n) % 12) + 12) % 12, solfege());
const noteHtml = (n) => `<span class="nn">${accidentalHtml(nameOf(n))}</span>`;
const noteText = (n) => prettyName(nameOf(n));
const varsHtml = (vars = {}) => Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, v && typeof v === 'object' && 'l' in v ? noteHtml(v) : v && v.t ? t(v.t) : v && v.label ? labelHtml(v.label) : v]));

// --- SOUND ---
let rack = null, rackLoading = null, extras = null, soundEnd = 0, endTimer = null, pending = null;
const sound = soundLine($('loading'), t);
function loadRack() {
  if (!rackLoading) {
    rackLoading = createRack()
      .then((r) => { rack = r; sound.done(); })
      .catch(() => { rackLoading = null; sound.failed(); });
  }
  return rackLoading;
}
// Browsers allow sound only after a tap (for a finger: its lift), a click or a key.
const unlockAudio = () => { if (window.Tone && Tone.context.state !== 'running') startAudio(); };
['pointerup', 'touchend', 'click', 'keydown'].forEach((ev) => window.addEventListener(ev, unlockAudio, true));

// Sounds the rack hasn't got: the count-in click, and the band's drums and bass (Tone synths, no files).
function getExtras() {
  if (extras) return extras;
  const out = new Tone.Volume(-8).toDestination();
  const click = new Tone.MembraneSynth({ pitchDecay: 0.008, octaves: 2, envelope: { attack: 0.001, decay: 0.06, sustain: 0 } }).connect(out);
  click.volume.value = -10;
  const kick = new Tone.MembraneSynth({ pitchDecay: 0.05, octaves: 6, envelope: { attack: 0.001, decay: 0.35, sustain: 0 } }).connect(out);
  const snareNoise = new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.001, decay: 0.16, sustain: 0 } });
  const snareFilter = new Tone.Filter(1800, 'highpass').connect(out);
  snareNoise.connect(snareFilter);
  snareNoise.volume.value = -10;
  const hatFilter = new Tone.Filter(7000, 'highpass').connect(out);
  const hat = new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.001, decay: 0.035, sustain: 0 } }).connect(hatFilter);
  hat.volume.value = -16;
  const bass = new Tone.MonoSynth({
    oscillator: { type: 'sawtooth' }, filter: { type: 'lowpass', rolloff: -24, Q: 1 },
    envelope: { attack: 0.005, decay: 0.25, sustain: 0.55, release: 0.08 },
    filterEnvelope: { attack: 0.004, decay: 0.18, sustain: 0.35, release: 0.1, baseFrequency: 110, octaves: 2.6 },
  }).connect(out);
  bass.volume.value = -6;
  const safe = (fn) => (time, vel) => { try { fn(time, vel); } catch { /* two hits at once */ } };
  extras = {
    click: safe((time) => click.triggerAttackRelease('C5', 0.05, time, 0.8)),
    kick: safe((time, v) => kick.triggerAttackRelease('C1', 0.3, time, v)),
    snare: safe((time, v) => snareNoise.triggerAttackRelease(0.15, time, v)),
    hat: safe((time, v) => hat.triggerAttackRelease(0.03, time, v)),
    bass: (freqs, dur, time, v) => { try { bass.triggerAttackRelease(freqs[0], dur, time, v); } catch { /* overlap */ } },
  };
  return extras;
}

function stopSound() {
  pending = null;
  Tone.Transport.cancel(0);
  Tone.Draw.cancel(0);
  if (rack) rack.silence();   // cut at once: nothing rings into the next question
  clearTimeout(endTimer);
  soundEnd = 0;
  hearBtn.classList.remove('playing');
  bandPlaying = false;
  renderBandButton();
  document.querySelectorAll('.musician.hit').forEach((m) => m.classList.remove('hit'));
}
// events: [{ notes: [midi], at, dur, click?, part?, vel? }]; onEvent(e) is drawn in time with the sound.
function playEvents(events, { onEvent = null, onEnd = null } = {}) {
  unlockAudio();
  if (!window.Tone) return;
  if (!rack) {
    pending = events;
    sound.asked();
    loadRack().then(() => { if (rack && pending === events) playEvents(events, { onEvent, onEnd }); });
    return;
  }
  stopSound();
  const x = getExtras(), ins = rack.instruments;
  const PARTS = { piano: ins.piano, voice: ins.dreamy, guitar: ins.harp, strings: ins.pad, organ: ins.organ, epiano: ins.epiano, synth: ins.esynth };
  if (Tone.Transport.state !== 'started') Tone.Transport.start();
  const start = Tone.Transport.seconds + 0.1;
  let length = 0;
  for (const e of events) {
    length = Math.max(length, e.at + e.dur);
    Tone.Transport.schedule((time) => {
      if (e.click) x.click(time);
      else if (e.part === 'drums') x[e.notes[0]](time, e.vel);
      else if (e.part === 'bass') x.bass(e.notes.map(midiToFreq), e.dur, time, e.vel);
      else (PARTS[e.part] || ins.piano).triggerAttackRelease(e.notes.map(midiToFreq), e.dur, time, e.vel ?? 0.8);
      if (onEvent) Tone.Draw.schedule(() => onEvent(e), time);
    }, start + e.at);
  }
  soundEnd = Tone.now() + 0.1 + length;
  endTimer = setTimeout(() => { hearBtn.classList.remove('playing'); if (onEnd) onEnd(); }, (0.1 + length) * 1000);
}
const isPlaying = () => window.Tone && Tone.now() < soundEnd;
// One note at once (keyboard taps): not through the Transport, so it never cuts a question short.
function playNow(midi) {
  unlockAudio();
  if (!rack) { sound.asked(); loadRack(); return; }
  rack.instruments.piano.triggerAttackRelease(midiToFreq(midi), 0.8, Tone.immediate(), 0.8);
}

// Answers make no sound of their own (Drephie, 2026-12-07: it clashed with the notes): only the
// question's own notes play, and a right answer lights up instead (settle, sparks).

// --- DRAWING: staves, the keyboard, a sign ---
const realKeys = matchMedia('(min-width: 1000px) and (pointer: fine)');   // black keys where a real piano has them
function keyboardEl(view, { onPress = null, labels = false } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'keys';
  const whites = [], blacks = [];
  for (let m = view.lo; m <= view.hi; m++) ([1, 3, 6, 8, 10].includes(m % 12) ? blacks : whites).push(m);
  wrap.style.setProperty('--whites', whites.length);
  const W = whites.length, wide = view.hi - view.lo >= 12;   // more than an octave: two keys can have the same name
  const btn = (m, black) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = black ? 'key black' : 'key white';
    b.dataset.midi = m;
    const pc = m % 12, letter = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6][pc];
    const name = spellOnLetter(letter, pc, solfege());
    b.setAttribute('aria-label', prettyName(name) + (wide ? ` ${Math.floor(m / 12) - 1}` : ''));
    if (view.middle && m === 60) b.classList.add('middle');
    if (labels && !black) b.innerHTML = `<span class="key-name">${accidentalHtml(name)}</span>`;
    if ((view.marks || []).includes(m)) b.classList.add('mark');
    b.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); if (onPress) onPress(m, b); else playNow(m); });
    b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); if (onPress) onPress(m, b); else playNow(m); } });
    return b;
  };
  whites.forEach((m) => wrap.appendChild(btn(m, false)));
  blacks.forEach((m) => {
    const b = btn(m, true);
    const left = whites.filter((w) => w < m).length + (realKeys.matches ? BLACK_KEY_LEAN[m % 12] : 0);
    b.style.left = `${(left / W) * 100 - (0.3 / W) * 100}%`;
    b.style.width = `${(0.6 / W) * 100}%`;
    wrap.appendChild(b);
  });
  return wrap;
}
function staffBox(staff, label = null) {
  const d = document.createElement('div');
  d.className = `staff-box clef-${staff.clef}`;
  const notes = staff.notes.map((n) => (n.named ? { ...n, name: noteText({ l: n.letter, o: n.octave, a: n.acc || '' }) } : n));
  const words = label ?? staffText({ ...staff, notes }, t, tf);   // for screen readers: where and what shape, never the asked name
  d.setAttribute('role', 'img');
  d.setAttribute('aria-label', words);
  d.innerHTML = staffSvg({ ...staff, notes });
  return d;
}
// A view: what a question or a Learn card shows above its answers.
// The circle of fifths: the twelve keys like the hours of a clock, C at the top. gap: this one shows "?";
// counts: how many sharps or flats each one has, inside.
function circleSvg({ gap = null, counts = false }) {
  const place = (k, r) => { const a = k * Math.PI / 6; return `x="${(120 + r * Math.sin(a)).toFixed(1)}" y="${(120 - r * Math.cos(a)).toFixed(1)}"`; };
  // The bottom key has two names: the one of the side the gap is on.
  const name = (sig) => noteText(C.KEY_NOTES_BY_SIG[sig === 6 && gap < 0 ? -6 : sig]);
  const list = C.CIRCLE.map((sig) => (sig === gap ? t('circleGapWord') : name(sig))).join(', ');
  return `<svg class="circle5" viewBox="0 0 240 240" role="img" aria-label="${tf('circleAria', { list })}"><circle class="c5-ring" cx="120" cy="120" r="74"/>`
    + C.CIRCLE.map((sig, k) => `<text class="c5-key${sig === gap ? ' is-gap' : ''}${sig ? '' : ' is-top'}" ${place(k, 100)}>${sig === gap ? '?' : name(sig)}</text>`
      + (counts && sig ? `<text class="c5-n" ${place(k, 54)}>${Math.abs(sig)}${sig > 0 ? '♯' : '♭'}</text>` : '')
      + `<circle class="c5-dot" ${place(k, 74).replace('x=', 'cx=').replace('y=', 'cy=')} r="3"/>`).join('') + '</svg>';
}
function renderView(el, view, opts = {}) {
  el.innerHTML = '';
  el.hidden = !view;
  el.className = `view${view ? ' view-' + view.type : ''}`;
  if (!view) return null;
  let keys = null;
  if (view.type === 'staff') el.appendChild(staffBox(view.staff));
  if (view.type === 'sign') el.appendChild(staffBox({ clef: 'treble', notes: [{ letter: 6, octave: 4, acc: view.acc, dur: 'w', cls: 'hl' }] }, t({ '#': 'sfSignSharp', b: 'sfSignFlat', n: 'sfSignNatural' }[view.acc])));
  if (view.type === 'circle') el.insertAdjacentHTML('beforeend', circleSvg(view));
  if (view.type === 'both') el.appendChild(staffBox(view.staff));
  if (view.type === 'keys' || view.type === 'both') {
    keys = keyboardEl(view.type === 'both' ? view.keys : view, opts);
    el.appendChild(keys);
    if (view.type === 'both' && view.keys.middle) el.insertAdjacentHTML('beforeend', `<p class="middle-hint"><i aria-hidden="true"></i><span>${tf('middleC', { note: noteHtml({ l: 0, o: 4 }) })}</span></p>`);
  }
  return keys;
}
const CHORD_SUFFIX = { maj: '', min: 'm', dim: 'dim', aug: 'aug' };
function labelHtml(label) {
  if (label.t) return `<span class="ans-word">${t(label.t)}</span>`;
  if (label.note) return `<span class="ans-note">${noteHtml(label.note)}</span>`;
  if (label.num) return `<span class="ans-num">${label.num}</span>`;
  if (label.key) return `<span class="ans-word">${tf('keyMajor', { key: noteHtml(label.key) })}</span>`;
  if (label.chord) return `<span class="ans-note">${noteHtml(label.chord)}<span class="ch-kind">${solfege() && label.chord.q !== 'maj' ? ' ' : ''}${CHORD_SUFFIX[label.chord.q]}</span></span>`;
  if (label.text) return `<span class="ans-word">${label.text}</span>`;
  if (label.chords) return `<span class="ans-row">${label.chords.map((c) => labelHtml({ chord: c })).join(label.sep || ' – ')}</span>`;
  if (label.staff) return `<span class="ans-staff">${staffSvg({ ...label.staff, label: staffText(label.staff, t, tf) })}</span>`;
  return '';
}

// --- SCREENS ---
const screens = { course: $('course'), learn: $('learn'), quiz: $('quiz'), done: $('done'), cards: $('cards') };
let keptY = 0;   // where the course was scrolled to when a lesson opened
function showScreen(name) {
  if (document.body.dataset.screen === 'course' && name !== 'course') keptY = window.scrollY;
  Object.entries(screens).forEach(([k, el]) => { el.hidden = k !== name; });
  document.body.dataset.screen = name;
  window.scrollTo(0, 0);
}
let session = null, parked = null;
function goHome() {
  stopSound();
  const s = session;
  // A lesson left halfway goes on where it was when it is opened again (this visit only; a checkpoint starts over).
  if (s && s.kind === 'lesson' && !s.result && (s.run.asked > 1 || s.answered) && C.LESSONS[s.lesson].type !== 'check') { parked = s; s.leftAt = Date.now(); }
  session = null;
  const finished = !!(s && s.result);   // a finished lesson: to the next one; else back where the path was
  showScreen('course');
  renderCourse();
  if (!finished) window.scrollTo(0, keptY);
}

// --- THE COURSE: the bar, the stage and the path ---
const pathEl = $('course-path'), hearBtn = $('hear-btn');
let scrollToNext = true, viewLevel = null;   // the level shown: the next lesson's, until another is chosen
function renderCourse() {
  const d = today(), streak = C.streakNow(settings.streak, d), done = C.goalToday(settings.goal, d);
  showDays({ streak: $('streak'), num: $('streak-num'), goal: $('goal'), ticks: $('goal-ticks'), text: $('goal-text') },
    { count: streak, cold: settings.streak.last !== d, done, size: settings.goalSize }, { t, tf });
  // A streak that broke: a welcome, never a zero.
  if (!streak && settings.streak.last) $('streak-num').textContent = t('welcomeBack');
  $('review-btn').hidden = settings.mistakes.length < C.REVIEW_MIN;
  $('review-text').textContent = tf('reviewN', { n: settings.mistakes.length });
  const stars = settings.stars, next = C.nextLessonIn(stars);
  if (viewLevel === null) viewLevel = C.levelOfSection(C.LESSONS[next].section);
  $('levels').innerHTML = C.LEVELS.map((lv, k) => `<button data-level="${k}" aria-pressed="${k === viewLevel}"><span class="lv-n">${tf('levelN', { n: k + 1 })}</span><span class="lv-name">${t('lvl_' + lv.id)}</span></button>`).join('');
  renderStage();

  pathEl.innerHTML = pathHtml({
    lessons: C.LESSONS, sectionCount: C.SECTIONS.length, sections: C.LEVELS[viewLevel].sections, stars, next, starsHtml,
    names: {
      t, tf,
      section: (si) => t('s_' + C.SECTIONS[si].id),
      unit: (si, ui) => t('u_' + C.SECTIONS[si].units[ui].id),
      lyric: (l) => t('type_' + l.type),
      label: (l) => lessonName(l),
    },
  });
  const nextBtn = $('course-next');
  showFinished(nextBtn, C.courseDone(stars) && next === C.LESSONS.length - 1 && stars[next] > 0, t('courseFinished'));
  if (!nextBtn.hidden) {
    nextBtn.innerHTML = `<span class="next-go">${icon('play')}${t(stars.some((s) => s) ? 'continue' : 'start')}</span><span class="next-what">${lessonName(C.LESSONS[next], ' · ')}</span>`;
  }
  if (scrollToNext && !screens.course.hidden && stars.some((s) => s)) {
    scrollToNext = false;
    const el = pathEl.querySelector('.note.next');
    requestAnimationFrame(() => requestAnimationFrame(() => el?.scrollIntoView({ block: 'center' })));
  }
}
function lessonName(l, sep = ': ') {
  const sec = C.SECTIONS[l.section];
  return l.type === 'check' ? `${t('checkpoint')}${sep}${t('s_' + sec.id)}` : `${t('u_' + sec.units[l.unit].id)}${sep}${t('type_' + l.type)}`;
}
pathEl.addEventListener('click', (e) => {
  const b = e.target.closest('.note');
  if (!b) return;
  const i = Number(b.dataset.i);
  if (!C.NEW && !C.lessonOpenIn(settings.stars, i)) { pop(b, 'shake'); lockTip(b, tf('lockTip', { name: lessonName(firstOpenBefore(C.LESSONS, settings.stars, i)) })); return; }
  openLesson(i);
});
pathKeys(pathEl);
// Where the focus goes on a new question: hearing it, else the first answer or key.
const quizPlace = () => (!hearBtn.hidden ? hearBtn : answersEl.querySelector('button') || viewEl.querySelector('.key'));
keepPlace(() => ({
  course: () => $('course-next').hidden ? $('course-path').querySelector('.note[tabindex="0"]') : $('course-next'),
  learn: () => $('learn-go'), quiz: quizPlace, cards: () => $('cards-back'),
  done: () => [...document.querySelector('.done-actions').children].find((b) => !b.hidden && b.classList.contains('btn-primary')),
}[document.body.dataset.screen]?.()));
$('levels').addEventListener('click', (e) => {
  const b = e.target.closest('[data-level]');
  if (!b) return;
  viewLevel = Number(b.dataset.level);
  renderCourse();
  $('levels').querySelector(`[data-level="${viewLevel}"]`).focus({ preventScroll: true });
});
$('course-next').addEventListener('click', () => openLesson(C.nextLessonIn(settings.stars)));
$('review-btn').addEventListener('click', startReview);
reviewUnderStart($('review-btn'));
$('cards-btn').addEventListener('click', showCards);

// The band: one musician for each finished section.
const ART = {
  piano: '<rect x="5" y="13" width="38" height="22" rx="3"/><path d="M10.4 13v22M15.9 13v22M21.3 13v22M26.7 13v22M32.1 13v22M37.6 13v22" class="thin"/><rect x="8.5" y="13" width="3.8" height="13" rx="1" class="solid"/><rect x="14.0" y="13" width="3.8" height="13" rx="1" class="solid"/><rect x="24.8" y="13" width="3.8" height="13" rx="1" class="solid"/><rect x="30.2" y="13" width="3.8" height="13" rx="1" class="solid"/><rect x="35.7" y="13" width="3.8" height="13" rx="1" class="solid"/>',
  voice: '<rect x="18" y="5" width="12" height="20" rx="6"/><path d="M13 20a11 11 0 0 0 22 0M24 31v11M17 42h14"/><path d="M18 12h12M18 17h12" class="thin"/>',
  drums: '<ellipse cx="24" cy="24" rx="15" ry="5"/><path d="M9 24v12c0 2.8 6.7 5 15 5s15-2.2 15-5V24"/><path d="M9 30l30 8M39 30L9 38" class="thin"/><path d="M14 6l9 15M36 8l-9 13"/>',
  bass: '<g transform="translate(24 24) scale(1.1) rotate(32) translate(-24 -24)"><path d="M24 29c-2-2-3.6-6.6-6.2-6.2-2 .4-1.6 4-.8 6.2-2.6 2-3 5.6-2 8.8 1.4 4.4 5 6.2 9 6.2s7.6-1.8 9-6.2c1-3.2.4-6.6-2.2-8.4.4-2.6 1.8-7.8-.8-8.2-2.4-.4-3.6 5.6-6 7.8z"/><rect x="22.6" y="5.5" width="2.8" height="23" rx="1" class="thin"/><rect x="21" y="1" width="6" height="5.5" rx="1.5"/><rect x="20.2" y="33.5" width="7.6" height="2.6" rx="1" class="solid"/><path d="M24 6.5V39" class="thin"/></g>',
  guitar: '<g transform="translate(24 24) scale(1.08) rotate(32) translate(-24 -22)"><path d="M24 17c4.4 0 6.8 2.8 6.4 6.6-.2 2.2-1.4 3.2-.8 4.6 4 1.6 4.6 5.2 3.8 8.4C32.2 41 28.4 43.5 24 43.5s-8.2-2.5-9.4-6.9c-.8-3.2-.2-6.8 3.8-8.4.6-1.4-.6-2.4-.8-4.6-.4-3.8 2-6.6 6.4-6.6z"/><circle cx="24" cy="30.5" r="3" class="thin"/><rect x="22.5" y="6" width="3" height="11" rx="1" class="thin"/><rect x="21.2" y="1.5" width="5.6" height="5" rx="1.5"/><path d="M21 38.5h6M24 6v32.5" class="thin"/></g>',
  strings: '<path d="M18 18c4.2 0 6.8 2.5 6.6 5.6-.1 1.9-2.6 2.5-2.6 4.3s3 2.3 4 5.2c1.7 4.9-1.7 9.9-8 9.9s-9.7-5-8-9.9c1-2.9 4-3.4 4-5.2s-2.5-2.4-2.6-4.3c-.2-3.1 2.4-5.6 6.6-5.6z"/><path d="M18 18V5"/><path d="M14.5 7.5h7M14.5 11.5h7M18 18v15M14.8 35.5h6.4" class="thin"/><path d="M34 5c4 11 5 26 3 38"/><path d="M34 5l3 38" class="thin"/>',
  organ: '<rect x="6" y="28" width="36" height="13" rx="2.5"/><path d="M6 34.5h36M13 34.5V41M20 34.5V41M28 34.5V41M35 34.5V41" class="thin"/><path d="M10 28V15l2.5-3 2.5 3v13M17.5 28V10l2.5-3 2.5 3v18M25.5 28V10l2.5-3 2.5 3v18M33 28V15l2.5-3 2.5 3v13"/>',
  epiano: '<path d="M5 17h38v12H5z"/><path d="M5 22.5h38M11.3 22.5V29M17.7 22.5V29M24 22.5V29M30.3 22.5V29M36.7 22.5V29" class="thin"/><path d="M11 29L8 42M37 29l3 13M24 29v8M20 41h8"/><circle cx="11" cy="19.8" r="1" class="solid"/><circle cx="15" cy="19.8" r="1" class="solid"/>',
  synth: '<rect x="5" y="12" width="38" height="25" rx="3"/><path d="M5 25h38M12.6 25v12M20.2 25v12M27.8 25v12M35.4 25v12" class="thin"/><circle cx="12" cy="18.5" r="2.4"/><circle cx="20" cy="18.5" r="2.4"/><path d="M28 16v5M33 16v5M38 16v5"/>',
};
const artSvg = (id) => `<svg viewBox="0 0 48 48" class="art art-${id}" aria-hidden="true">${ART[id] || ''}</svg>`;
let bandPlaying = false;
function renderStage() {
  const band = C.bandOf(settings.stars);
  // Level 2's musicians get their row once Level 2 is looked at, or any of them has joined.
  const first = C.LEVELS[0].sections.length, shown = viewLevel > 0 || band.some((m) => C.MUSICIANS.indexOf(m) >= first) ? C.MUSICIANS : C.MUSICIANS.slice(0, first);
  $('stage').setAttribute('aria-label', tf('bandAria', { n: band.length, g: shown.length }));
  $('band').innerHTML = shown.map((m) => `<div class="musician${band.includes(m) ? ' joined' : ''}" data-m="${m}">${artSvg(m)}<span class="m-name">${band.includes(m) ? t('m_' + m) : ''}</span></div>`).join('');
  const missing = C.SECTIONS.findIndex((_, si) => C.MUSICIANS[si] && !C.sectionDone(settings.stars, si));
  $('band-note').textContent = !band.length ? t('bandEmpty') : missing < 0 ? t('bandFull') : tf('bandNext', { s: SECTION_LETTER(missing) });
  $('band-play').hidden = !band.length;
  renderBandButton();
}
function renderBandButton() {
  const b = $('band-play');
  b.querySelector('use').setAttribute('href', bandPlaying ? '#i-stop' : '#i-play');
  $('band-play-text').textContent = t(bandPlaying ? 'stopBand' : 'playBand');
}
$('band-play').addEventListener('click', () => {
  if (bandPlaying) { stopSound(); return; }
  const band = C.bandOf(settings.stars);
  if (!band.length) return;
  const hit = (e) => {
    const m = document.querySelector(`.musician[data-m="${e.part}"]`);
    if (!m) return;
    m.classList.remove('hit');
    void m.offsetWidth;
    m.classList.add('hit');
  };
  playEvents(C.bandEvents(band), { onEvent: hit, onEnd: () => { bandPlaying = false; renderBandButton(); } });
  bandPlaying = !!rack;
  renderBandButton();
});

// --- LEARN CARDS ---
function openLesson(i) {
  if (i === null || i === undefined || i >= C.LESSONS.length) return goHome();
  const l = C.LESSONS[i];
  // A unit's first lesson, and a checkpoint that would skip its section, start with a card.
  if (l.type === 'meet' || (l.type === 'check' && !C.lessonsDone(settings.stars, l.section))) {
    stopSound();
    session = { kind: 'learn', lesson: i };
    showScreen('learn');
    renderLearn();
    return;
  }
  startLesson(i);
}
function renderLearn() {
  const l = C.LESSONS[session.lesson], sec = C.SECTIONS[l.section], unit = sec.units[l.unit];
  $('learn-kicker').innerHTML = `<span class="sec-mark" aria-hidden="true">${SECTION_LETTER(l.section)}</span>${t('s_' + sec.id)}`;
  $('learn-title').textContent = t(unit ? 'u_' + unit.id : 'checkpoint');
  $('learn-text').textContent = t(unit ? 'u_' + unit.id + '_t' : 'checkSkipText');
  $('learn-go').textContent = t(unit ? 'gotIt' : 'start');
  $('learn-demos').innerHTML = '';
  renderView($('learn-view'), unit ? unit.learn.view : null, { labels: !!unit?.learn.view?.labels });
  const drawn = $('learn-view').querySelector('.staff-box');
  if (drawn) drawn.id = 'l-staff';
  $('learn-go').setAttribute('aria-describedby', `learn-title learn-text${drawn ? ' l-staff' : ''}`);
  if (!unit) return;
  unit.learn.demos.forEach((d) => {
    const b = document.createElement('button');
    b.className = 'btn demo-btn';
    b.innerHTML = `${icon('play')}<span>${labelHtml(d.label)}</span>`;
    b.addEventListener('click', () => playEvents(d.sound));
    $('learn-demos').appendChild(b);
  });
}
$('learn-go').addEventListener('click', () => startLesson(session.lesson));
$('learn-back').addEventListener('click', goHome);

// --- A LESSON ---
function startLesson(i) {
  stopSound();
  if (parked && parked.lesson === i) {
    const s = session = parked;
    parked = null;
    s.started += Date.now() - s.leftAt;
    showScreen('quiz');
    reserveRoom(() => C.createRun(C.LESSONS[i].pools));
    if (s.answered) { nextQuestion(); return; }
    s.taps = [];
    askQuestion();
    return;
  }
  parked = null;
  const l = C.LESSONS[i];
  session = { kind: 'lesson', lesson: i, run: C.createRun(l.pools, { first: l.type === 'mix' ? C.mixFirst(settings.mistakes, l.pools) : [] }), combo: 0, bestRow: 0, right: 0, started: Date.now(), before: snapshot() };
  showScreen('quiz');
  reserveRoom(() => C.createRun(l.pools));
  nextQuestion();
}
function startReview() {
  const run = C.reviewRun(settings.mistakes);
  if (!run) return;
  stopSound();
  session = { kind: 'review', run, combo: 0, bestRow: 0, right: 0, started: Date.now(), before: snapshot() };
  showScreen('quiz');
  reserveRoom(() => C.reviewRun(settings.mistakes));
  nextQuestion();
}
// What the band and the cards were before the lesson, to show what is new after it.
const snapshot = () => ({ band: C.bandOf(settings.stars), cards: settings.cards.slice() });

function nextQuestion() {
  stopSound();   // Next cuts the last answer's notes at once
  const q = session.run.next();
  if (!q) { finishLesson(); return; }
  Object.assign(session, { q, answered: false, taps: [], keys: null });
  askQuestion();
}
function askQuestion() {
  const q = session.q;
  renderQuiz();
  if (q.auto && q.sound) setTimeout(() => { if (session && session.q === q) playQuestion(); }, 350);
}
function playQuestion() {
  const q = session.q;
  if (!q.sound) return;
  hearBtn.classList.add('playing');
  // Reference notes light their key while they sound; the mystery note lights the "?" (Which marked key did you hear?).
  const mark = viewEl.querySelector('.mystery');
  mark?.classList.remove('on');
  playEvents(q.sound, { onEvent: (e) => {
    if (e.show !== undefined) { const k = viewEl.querySelector(`.key[data-midi="${e.show}"]`); if (k) pop(k, 'sounding'); }
    if (e.choice !== undefined) { const b = answersEl.querySelector(`.answer[data-id="${e.choice}"]`); if (b && !session.answered) pop(b, 'sounding'); }
    if (e.mystery && mark) pop(mark, 'on');
  } });
}
const answersEl = $('answers'), viewEl = $('view'), fbMain = $('fb-main'), fbDetail = $('fb-detail'), nextBtn = $('next-btn');
// The number is the question you are on, then how many are left to put right; the bar is what is right so far.
function renderCount() {
  const s = session, run = s.run, n = Math.min(run.asked, run.total);
  const left = s.q.first === false ? run.redoCount + (s.answered ? 0 : 1) : 0;
  $('bar-fill').style.width = `${(s.right / run.total) * 100}%`;
  $('bar-text').textContent = left ? tf('toFix', { n: left }) : `${n} / ${run.total}`;
  $('progress').setAttribute('aria-label', left ? tf('toFix', { n: left }) : tf('progressAria', { n, g: run.total }));
}
const choiceNames = (q) => q.choices.map((c) => String(c.label.num ?? ''));
function renderQuiz() {
  const s = session, q = s.q;
  renderCount();
  s.keys = drawQuestion(q);
  lessonCard.refresh();
  fbMain.textContent = '';
  fbMain.className = 'fb-main';
  fbDetail.textContent = '';
  nextBtn.hidden = true;
  growRoom();
  // Landing there reads the question, and the drawing in words.
  $('quiz').querySelectorAll('[aria-describedby]').forEach((b) => b.removeAttribute('aria-describedby'));
  const drawn = viewEl.querySelector('.staff-box');
  if (drawn) drawn.id = 'q-staff';
  quizPlace()?.setAttribute('aria-describedby', drawn ? 'prompt q-staff' : 'prompt');
}
// The question, its drawing and its answers; gives back the piano keys.
function drawQuestion(q) {
  $('prompt').innerHTML = `<span>${tf(q.prompt.key, varsHtml(q.prompt.vars))}</span>`;
  hearBtn.hidden = !q.sound;
  const keysInput = q.input === 'keys';
  const keys = renderView(viewEl, q.view, keysInput ? { onPress: pressKey } : {});
  if (q.sound && q.sound.some((e) => e.mystery)) {
    viewEl.hidden = false;
    viewEl.insertAdjacentHTML('afterbegin', '<div class="mystery" aria-hidden="true">?</div>');
  }
  answersEl.innerHTML = '';
  answersEl.className = `answers input-${q.input}`;
  if (q.input === 'choice') {
    const staffAnswers = q.choices.some((c) => c.label.staff);
    answersEl.style.setProperty('--cols', staffAnswers ? Math.min(q.choices.length, 4) : q.choices.length === 3 ? 3 : 2);
    const numbers = plainNumbers(choiceNames(q));   // the number key is the answer itself: no second number on it
    q.choices.forEach((c, k) => {
      const b = document.createElement('button');
      b.className = 'answer' + (c.label.staff ? ' with-staff' : '');
      b.dataset.id = c.id;
      b.innerHTML = `<span class="answer-key computer-only" aria-hidden="true">${numbers ? '' : k + 1}</span>${labelHtml(c.label)}`;
      if (c.label.staff) b.setAttribute('aria-label', `${k + 1}: ${staffText(c.label.staff, t, tf)}`);
      b.addEventListener('click', () => answer(c.id));
      answersEl.appendChild(b);
    });
  } else if (q.input === 'tap') {
    answersEl.innerHTML = `<button class="tap-pad" id="tap-pad"><span class="tap-word">${t('tapPad')}</span><span class="tap-dots" id="tap-dots">${q.answer.map(() => '<i></i>').join('')}</span></button>`
      + `<p class="tap-hint"><span id="tap-count">${t('tapHint')}</span> <button class="link-btn" id="tap-restart">${t('tapRestart')}</button></p>`;
    $('tap-pad').addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); tap(); });
    $('tap-pad').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); tap(); } });
    $('tap-restart').addEventListener('click', () => { session.taps = []; renderTaps(); });
  }
  return keys;
}
// Computers: Hear, the answers and Next stay in one place through a lesson. A few runs that
// are thrown away show how tall its questions get (each look is drawn once), before the first one is seen; the panel and the
// answers keep that room (--quiz-h, --answers-h, music-theory.css) and only ever grow.
const wide = matchMedia('(min-width: 1000px)'), quizPanel = document.querySelector('.quiz-panel');
let roomFor = null;   // what makes a run of this lesson, to measure again
const freeRoom = () => ['--quiz-h', '--answers-h'].forEach((v) => quizPanel.style.removeProperty(v));
function reserveRoom(makeRun) {
  roomFor = makeRun;
  freeRoom();
  if (!wide.matches) return;
  try {
    const looks = new Map(), t0 = performance.now();
    for (let n = 0; n < 8 && (n < 2 || performance.now() - t0 < 12); n++) {
      const run = makeRun();
      for (let q = run.next(); q; q = run.next()) {
        run.answer(q, true);
        looks.set([q.kind, q.view?.type, q.view?.staff?.clef, (q.view?.keys || q.view)?.from, (q.view?.keys || q.view)?.to, !!q.sound, q.input, q.choices?.length, !!q.choices?.some((c) => c.label.staff), q.prompt.key].join(), q);
      }
    }
    const tallest = (el) => Math.max(...[...looks.values()].map((q) => {
      drawQuestion(q);
      fbMain.textContent = t('wrong');
      fbDetail.innerHTML = wrongDetail(q, 0);
      return el(q);
    }));
    const answers = tallest(() => (answersEl.childElementCount ? answersEl.offsetHeight : 0));
    if (answers) quizPanel.style.setProperty('--answers-h', `${answers}px`);
    let h = tallest(() => quizPanel.offsetHeight);
    if (h > innerHeight - 146) { quizPanel.style.removeProperty('--answers-h'); h = tallest(() => quizPanel.offsetHeight); }
    quizPanel.style.setProperty('--quiz-h', `${h}px`);
  } catch (e) { console.warn('The lesson starts without its room', e); freeRoom(); }
}
function growRoom() {
  const grow = (name, h) => { const old = parseFloat(quizPanel.style.getPropertyValue(name)); if (old && h > old) quizPanel.style.setProperty(name, `${h}px`); };
  if (answersEl.childElementCount) grow('--answers-h', answersEl.offsetHeight);
  grow('--quiz-h', quizPanel.offsetHeight);
}
// The window or the letters changed: measured again, or, once a question is answered, from here on.
function roomAgain() {
  const s = session;
  if (document.body.dataset.screen !== 'quiz' || !s?.run || !roomFor) return;
  if (s.right || s.answered || s.run.redoCount || s.run.asked > 1) { freeRoom(); if (wide.matches) quizPanel.style.setProperty('--quiz-h', `${quizPanel.offsetHeight}px`); return; }
  reserveRoom(roomFor);
  renderQuiz();
}
let roomTimer = 0, roomWidth = innerWidth;
addEventListener('resize', () => { if (innerWidth === roomWidth && !wide.matches) return; roomWidth = innerWidth; clearTimeout(roomTimer); roomTimer = setTimeout(roomAgain, 150); });
// A tick or a cross on a piano key.
const markKey = (k, id) => k.insertAdjacentHTML('beforeend', `<span class="key-mark" aria-hidden="true">${icon(id)}</span>`);
function pressKey(m, el) {
  const s = session;
  playNow(m);
  if (!s || s.answered) return;
  // The right letter in another octave: not a mistake yet, a hint and another go.
  if (C.sameLetter(s.q, m)) {
    const { note, midi } = s.q.answer;
    pop(el, 'shake');
    fbDetail.innerHTML = tf(m < midi ? 'octaveUp' : 'octaveDown', { note: noteHtml(note) });
    return;
  }
  fbDetail.textContent = '';
  const ok = C.isRight(s.q, m);
  el.classList.add(ok ? 'good' : 'bad');
  markKey(el, ok ? 'check' : 'cross');
  s.played = m;
  if (!ok) {
    const right = s.q.answer.midi !== undefined ? s.q.answer.midi : null;
    s.keys.querySelectorAll('.key').forEach((k) => {
      const km = Number(k.dataset.midi);
      if (right !== null ? km === right : km % 12 === s.q.answer.pc) { k.classList.add('right'); markKey(k, 'check'); }
    });
  }
  if (!ok) pop(el, 'shake');
  settle(ok);
}
function tap() {
  const s = session;
  if (!s || s.answered || s.q.input !== 'tap') return;
  s.taps.push(performance.now() / 1000);
  const pad = $('tap-pad');
  pad.classList.remove('pulse');
  void pad.offsetWidth;
  pad.classList.add('pulse');
  if (window.Tone && Tone.context.state === 'running') getExtras().click(Tone.immediate());
  renderTaps();
  if (s.taps.length >= s.q.answer.length) settle(C.isRight(s.q, s.taps));
}
function renderTaps() {
  const s = session;
  [...$('tap-dots').children].forEach((d, i) => d.classList.toggle('on', i < s.taps.length));
  $('tap-count').textContent = s.taps.length ? tf('tapsN', { n: s.taps.length, g: s.q.answer.length }) : t('tapHint');
}
function answer(id) {
  const s = session;
  if (!s || s.answered) return;
  const ok = C.isRight(s.q, id);
  [...answersEl.children].forEach((b) => {
    b.classList.add('after');
    const good = String(b.dataset.id) === String(s.q.answer), bad = !good && String(b.dataset.id) === String(id);
    if (!good && !bad) return;
    b.classList.add(good ? 'good' : 'bad');
    b.querySelector('.answer-key').insertAdjacentHTML('afterend', `<span class="answer-mark" aria-hidden="true">${icon(good ? 'check' : 'cross')}</span>`);
  });
  settle(ok);
}
// After any answer: the run, the mistakes, the music, the words.
// Sparks behind "Right!" at these runs of right answers, more each time.
const STREAK_SPARKS = { 3: 10, 5: 14, 8: 20, 10: 26, 15: 36 };
function settle(ok) {
  const s = session, q = s.q;
  s.answered = true;
  s.run.answer(q, ok);
  if (ok) { s.right++; s.combo++; s.bestRow = Math.max(s.bestRow || 0, s.combo); } else s.combo = 0;
  if (s.kind === 'try') { /* saves nothing */ } else if (!ok && q.first && s.kind === 'lesson') settings.mistakes = C.noteMistake(settings.mistakes, q);
  if (ok && q.first && (s.kind === 'review' || s.kind === 'lesson')) settings.mistakes = C.forgetMistake(settings.mistakes, q);
  save();
  // The answer's notes follow quickly. A right key already sounded the note; after a wrong key
  // the right one plays once the wrong one has been heard.
  const keyed = q.input === 'keys';
  if (q.after && !(keyed && ok)) setTimeout(() => { if (session === s && s.q === q) playEvents(q.after); }, keyed ? 350 : ok ? 60 : 200);
  renderCount();
  fbMain.className = 'fb-main ' + (ok ? 'good' : 'bad');
  const combo = ok && [3, 5, 8, 10, 15].includes(s.combo) ? ` <span class="combo">${tf('combo', { n: s.combo })}</span>` : '';
  fbMain.innerHTML = `${icon(ok ? 'check' : 'cross', 'fb-icon')}<span>${t(ok ? 'right' : 'wrong')}</span>${combo}`;
  fbDetail.innerHTML = ok ? '' : wrongDetail(q);
  growRoom();
  if (ok) pop(fbMain, 'pop');
  if (ok && STREAK_SPARKS[s.combo]) sparks(fbMain, STREAK_SPARKS[s.combo]);
  viewEl.querySelectorAll('.st-note').forEach((n) => n.classList.add(ok ? 'is-good' : 'is-bad'));
  nextBtn.hidden = false;
  nextBtn.focus({ preventScroll: true });
}
// The reason (why.js) in the chosen language and note names; it says the right answer too.
function whyHtml(q) {
  const why = whyOf(q);
  if (!why) return '';
  const vars = Object.entries(why.vars || {}).map(([k, v]) => [k, v?.list ? `<span class="why-row">${v.list.map((n, i) => (i === v.on ? `<strong>${noteHtml(n)}</strong>` : noteHtml(n))).join(' ')}</span>`
    : v?.label ? `<strong>${labelHtml(v.label)}</strong>` : v]);
  return tf(why.key, varsHtml(Object.fromEntries(vars)));
}
function wrongDetail(q, played = session.played) {
  if (q.input === 'tap') return t('tapWrong');
  const why = whyHtml(q);
  if (why && q.input !== 'keys') return why;
  if (q.input === 'keys') {
    const n = q.answer.note || q.prompt.vars?.note || (q.view?.staff?.notes?.[0] && { l: q.view.staff.notes[0].letter, o: q.view.staff.notes[0].octave, a: q.view.staff.notes[0].acc });
    if (!n) return '';
    // The key that was played, a black one as a flat when the answer has a flat, else as a sharp.
    const pc = played % 12, flat = /b$|♭/.test(nameOf(n));
    const y = spellOnLetter((flat ? [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6] : [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6])[pc], pc, solfege());
    const yHtml = `<span class="nn">${accidentalHtml(y)}</span>`;
    return why ? `${tf('whyPlayed', { y: yHtml })} ${why}` : tf('youPlayed', { y: yHtml, x: noteHtml(n) });
  }
  const c = q.choices.find((x) => String(x.id) === String(q.answer));
  if (!c || c.label.staff) return '';
  return tf('theAnswer', { x: `<strong>${labelHtml(c.label)}</strong>` });
}
nextBtn.addEventListener('click', () => nextQuestion());
hearBtn.addEventListener('click', playQuestion);
$('back-btn').addEventListener('click', goHome);

// --- THE END OF A LESSON ---
function countDay() {
  const d = today(), old = settings.streak;
  settings.streak = C.recordDay(old, d);
  if (settings.streak.rest === d && old.rest !== d) settings.restUsed = true;
  if (settings.days.last !== d) settings.days = { count: settings.days.count + 1, last: d };
  settings.goal = C.addToGoal(settings.goal, d);
  settings.lessons++;
}
function finishLesson() {
  const s = session, d = today();
  if (s.kind === 'try') { goHome(); return; }
  const firstRight = s.run.firstRight, total = s.run.total, got = C.starsForRun(firstRight, total);
  let saved = true, skipped = false, type = 'review';
  if (s.kind === 'lesson') {
    const i = s.lesson, l = C.LESSONS[i];
    type = l.type;
    if (l.type === 'check' && !C.lessonsDone(settings.stars, l.section)) {
      if (firstRight >= C.CHECK_PASS) { settings.stars = C.checkpointSkip(settings.stars, i, got); skipped = true; } else saved = false;
    } else settings.stars[i] = Math.max(settings.stars[i], got);
  }
  if (s.kind === 'review') settings.reviews++;
  if (saved) countDay();
  // This lesson's awards (earned again each time), then every card won so far.
  const flawless = total === C.LESSON_LENGTH && firstRight === total;
  settings.flawlessRun = flawless ? settings.flawlessRun + 1 : 0;
  const awards = C.lessonAwards({ firstRight, total, bestRow: s.bestRow, seconds: (Date.now() - s.started) / 1000, flawlessRun: settings.flawlessRun });
  const state = { stars: settings.stars, streak: C.streakNow(settings.streak, d), restUsed: settings.restUsed, perfect: settings.perfect, lessons: settings.lessons, reviews: settings.reviews };
  const won = C.cardsWon({ ...state, awards: [...settings.cards, ...awards] });
  const newCards = won.filter((c) => !s.before.cards.includes(c));
  const again = awards.filter((c) => s.before.cards.includes(c));
  settings.cards = [...new Set([...settings.cards, ...won])];
  const next = C.nextCard({ ...state, firstRight, total, bestRow: s.bestRow, flawlessRun: settings.flawlessRun }, settings.cards);
  const newBand = C.bandOf(settings.stars).filter((m) => !s.before.band.includes(m));
  save();
  scrollToNext = true;
  viewLevel = null;
  const level = s.kind === 'lesson' ? C.LEVELS.findIndex((_, k) => newCards.includes(`level${k + 1}`)) + 1 : 0;   // the level just finished (1, 2), or 0
  s.result = { stars: got, firstRight, total, saved, skipped, type, newCards, again, nextCard: next, newBand, level,
    next: s.kind === 'lesson' ? C.nextLessonIn(settings.stars) : null, streak: C.streakNow(settings.streak, d), goal: C.goalToday(settings.goal, d) };
  stopSound();
  showScreen('done');
  renderDone();
  const big = level || newBand.length || awards.length || type === 'mix' || type === 'check';
  if (saved && got >= 2) burst(big ? 44 : 24);
  if (oneStar()) $('done-again').focus({ preventScroll: true });
  if (settings.sound && saved && rack) {
    const now = Tone.now() + 0.1;
    [72, 76, 79, 84].forEach((m, k) => rack.instruments.harp.triggerAttackRelease(midiToFreq(m), 0.9, now + k * 0.09, 0.25));
  }
}
// A lesson with one star: Again is the bright button.
const oneStar = () => session.kind === 'lesson' && session.result.saved && session.result.stars === 1;
function renderDone() {
  const s = session, r = s.result;
  const starsEl = $('done-stars');
  starsEl.hidden = !r.saved;
  starsEl.innerHTML = starsHtml(r.stars);
  starsEl.setAttribute('aria-label', tf('nodeStars', { name: t('lessonDone'), s: r.stars }));
  $('done-title').textContent = r.level ? tf('levelDone', { n: r.level }) : s.kind === 'review' ? t('reviewDone') : !r.saved ? t('checkNotYet') : r.skipped ? t('skipDone')
    : r.type === 'check' ? t('sectionDone') : r.type === 'mix' ? t('unitDone') : t('lessonDone');
  $('done-text').textContent = !r.saved ? tf('checkNeed', { r: r.firstRight, n: r.total }) : tf('firstTry', { r: r.firstRight, n: r.total });
  $('done-streak').innerHTML = `${icon('flame', 'flame')}<span>${tf('dayN', { n: r.streak })}</span>`;
  $('done-goal').innerHTML = `<span class="goal-ticks" aria-hidden="true">${goalTicks(r.goal, settings.goalSize)}</span><span>${r.goal >= settings.goalSize ? t('goalReached') : tf('goalOf', { n: r.goal, g: settings.goalSize })}</span>`;
  $('done-stats').hidden = !r.saved;
  // What was won: a musician, new cards, this lesson's awards again ("Already yours"), and
  // the closest card not won yet. A section's card is its musician, so it isn't shown twice.
  const words = [];
  if (r.newBand.length) words.push(`<strong>${t('newMusician')}</strong>`);
  if (r.newCards.length) words.push(`<strong>${r.newCards.length > 1 ? tf('newCardsN', { n: r.newCards.length }) : t('newCard')}</strong>`);
  else if (r.again.length) words.push(`<strong>${t('wonAgain')}</strong>`);
  const byId = (id) => C.CARDS.find((c) => c.id === id);
  const gift = (id, tag, cls, won = true) => `<button class="gift gift-card ${cls}" data-card="${id}" aria-label="${tf('cardAria', { name: won ? cardName(byId(id)) : t('cardLocked'), text: cardText(byId(id)) })}, ${t(tag)}">`
    + `${cardHtml(byId(id), won, true)}<span class="gift-tag">${t(tag)}</span></button>`;
  const gifts = [...r.newCards.map((id) => gift(id, 'tagNew', 'is-new')), ...r.again.map((id) => gift(id, 'tagAgain', 'is-again'))];
  const hint = r.level ? `<button class="btn" id="done-cert">${t('getCert')}</button>` : r.nextCard ? `<div class="gift-next">${gift(r.nextCard, 'tagNext', 'is-next', false)}<p class="gift-next-text"><strong>${t('couldBeNext')}</strong> ${cardText(byId(r.nextCard))}</p></div>` : '';
  $('done-gifts').innerHTML = (words.length ? `<p class="gift-words">${words.join(' · ')}</p>` : '')
    + (gifts.length ? `<div class="gift-row">${gifts.join('')}</div><p class="gift-hint">${t('tapCard')}</p>` : '') + hint;
  $('done-gifts').querySelectorAll('[data-card]').forEach((b) => b.addEventListener('click', () => {
    if (settings.cards.includes(b.dataset.card)) openCard(b.dataset.card, b); else pop(b, 'shake');
  }));
  $('done-cert')?.addEventListener('click', showCards);
  const main = $('done-main');
  finishButtons(main, $('done-again'), oneStar());
  const more = s.kind === 'review' ? settings.mistakes.length >= C.REVIEW_MIN : r.next !== null && !(C.courseDone(settings.stars) && settings.stars[r.next]);
  main.hidden = !more;
  main.textContent = t(s.kind === 'review' ? 'reviewMore' : 'continue');
  $('done-again').hidden = s.kind === 'review';
}
$('done-main').addEventListener('click', () => {
  if (session.kind === 'review') startReview(); else openLesson(session.result.next);
});
$('done-again').addEventListener('click', () => startLesson(session.lesson));
$('done-back').addEventListener('click', goHome);

// Sparkles in the theme's colours.
// Sparks behind an element (a run of right answers); with reduced motion a calm glow instead.
function sparks(el, count) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { pop(el, 'glow'); return; }
  el.querySelector(':scope > .burst')?.remove();
  const box = document.createElement('div');
  box.className = 'burst';
  box.setAttribute('aria-hidden', 'true');
  el.prepend(box);
  burst(count, box);
}
function burst(count = 22, box = $('burst')) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  box.innerHTML = '';
  const colors = ['var(--color-star)', 'var(--color-left)', 'var(--color-right)'];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.3, d = 70 + Math.random() * (count > 30 ? 170 : 100);
    const sp = document.createElement('span');
    sp.style.setProperty('--dx', `${Math.cos(a) * d}px`);
    sp.style.setProperty('--dy', `${Math.sin(a) * d}px`);
    sp.style.setProperty('--c', colors[i % 3]);
    sp.style.setProperty('--r', `${Math.round(Math.random() * 360)}deg`);
    sp.className = i % 2 ? 'bit' : '';
    sp.style.animationDelay = `${Math.random() * 0.15}s`;
    box.appendChild(sp);
  }
  setTimeout(() => { box.innerHTML = ''; }, 1600);
}
function pop(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

// --- THE CARDS ---
const CARD_ART = {
  note: '<ellipse cx="18" cy="35" rx="6.8" ry="5" transform="rotate(-22 18 35)" class="solid"/><path d="M24.2 33V7c1 5 4.2 7.4 7.6 9.8 3.6 2.6 4.6 6.4 2.6 10.6" fill="none"/>',
  flame: '<path d="M24 6c1.4 7.2 11.2 12 11.2 22.8a11.2 11.2 0 0 1-22.4 0c0-5.2 2.6-9.2 5.6-11.8 0 3.8 1.8 6.4 4.6 7.6-1.2-6.6-.8-12.6 1-18.6z"/>',
  flame2: '<path d="M18 10c1 5.4 8.4 9 8.4 17.1a8.4 8.4 0 0 1-16.8 0c0-3.9 2-6.9 4.2-8.9 0 2.9 1.4 4.8 3.5 5.7-.9-4.9-.6-9.4.7-13.9z"/><path d="M32 14c1 5.4 8.4 9 8.4 17.1a8.4 8.4 0 0 1-16.8 0c0-3.9 2-6.9 4.2-8.9 0 2.9 1.4 4.8 3.5 5.7-.9-4.9-.6-9.4.7-13.9z"/>',
  star: '<path d="M24 5.2l5.8 12 13.2 1.8-9.6 9.2 2.4 13L24 35l-11.8 6.2 2.4-13L5 19l13.2-1.8z"/>',
  moon: '<path d="M30 7a17 17 0 1 0 11 29.5A14 14 0 0 1 30 7z"/><path d="M33 15h6l-6 7h6" class="thin"/>',
  bolt: '<path d="M28 4L11 27h11l-3 17 18-25H26z"/>',
  clock: '<circle cx="24" cy="27" r="15"/><path d="M24 18v9l6 4" class="thin"/><path d="M19 5h10M24 5v7M36 13l3-3"/>',
  stars3: '<g transform="translate(-1.2 13) scale(.55)"><path d="M24 5.2l5.8 12 13.2 1.8-9.6 9.2 2.4 13L24 35l-11.8 6.2 2.4-13L5 19l13.2-1.8z"/></g><g transform="translate(10.8 2) scale(.55)"><path d="M24 5.2l5.8 12 13.2 1.8-9.6 9.2 2.4 13L24 35l-11.8 6.2 2.4-13L5 19l13.2-1.8z"/></g><g transform="translate(22.8 13) scale(.55)"><path d="M24 5.2l5.8 12 13.2 1.8-9.6 9.2 2.4 13L24 35l-11.8 6.2 2.4-13L5 19l13.2-1.8z"/></g>',
  flame3: '<g transform="translate(-4 10) scale(.66)"><path d="M24 6c1.4 7.2 11.2 12 11.2 22.8a11.2 11.2 0 0 1-22.4 0c0-5.2 2.6-9.2 5.6-11.8 0 3.8 1.8 6.4 4.6 7.6-1.2-6.6-.8-12.6 1-18.6z"/></g><g transform="translate(20 10) scale(.66)"><path d="M24 6c1.4 7.2 11.2 12 11.2 22.8a11.2 11.2 0 0 1-22.4 0c0-5.2 2.6-9.2 5.6-11.8 0 3.8 1.8 6.4 4.6 7.6-1.2-6.6-.8-12.6 1-18.6z"/></g><g transform="translate(6 0) scale(.75)"><path d="M24 6c1.4 7.2 11.2 12 11.2 22.8a11.2 11.2 0 0 1-22.4 0c0-5.2 2.6-9.2 5.6-11.8 0 3.8 1.8 6.4 4.6 7.6-1.2-6.6-.8-12.6 1-18.6z"/></g>',
  book: '<path d="M24 13c-5-3.4-12-3.4-17-1.2v25c5-2.2 12-2.2 17 1.2 5-3.4 12-3.4 17-1.2v-25c-5-2.2-12-2.2-17 1.2z"/><path d="M24 13v25M11 17c3-.8 6-.6 9 .6M11 23c3-.8 6-.6 9 .6M28 17.6c3-1.2 6-1.4 9-.6M28 23.6c3-1.2 6-1.4 9-.6" class="thin"/>',
  books: '<rect x="7" y="33" width="34" height="8" rx="2"/><rect x="11" y="24" width="29" height="8" rx="2"/><rect x="8" y="15" width="30" height="8" rx="2"/><rect x="13" y="6" width="24" height="8" rx="2"/><path d="M13 33v8M35 24v8M13 15v8M31 6v8" class="thin"/>',
  loop: '<path d="M38.5 21A15 15 0 0 0 11 15M9.5 27A15 15 0 0 0 37 33"/><path d="M10 7v8.5h8.5M38 41v-8.5h-8.5"/>',
  medal: '<path d="M15 4l9 15 9-15" class="thin"/><circle cx="24" cy="31" r="12"/><g transform="translate(15.6 22.6) scale(.35)"><path d="M24 5.2l5.8 12 13.2 1.8-9.6 9.2 2.4 13L24 35l-11.8 6.2 2.4-13L5 19l13.2-1.8z" class="solid"/></g>',
  blocks: '<rect x="16" y="6" width="16" height="15" rx="2"/><rect x="7" y="25" width="16" height="15" rx="2"/><rect x="25" y="25" width="16" height="15" rx="2"/>',
  trophy: '<path d="M14 7h20v11a10 10 0 0 1-20 0zM14 11H8v3.6a7.2 7.2 0 0 0 6.8 7.2M34 11h6v3.6a7.2 7.2 0 0 1-6.8 7.2M24 28v7M17 41h14M19 35h10"/>',
  ...ART,
};
function cardName(card) {
  if (card.section !== undefined) return t('m_' + C.MUSICIANS[card.section]);
  return t('card_' + card.id);
}
function cardText(card) {
  if (card.section !== undefined) return tf('card_sec', { s: SECTION_LETTER(card.section) });
  return t('card_' + card.id + '_t');
}
function cardHtml(card, won, small = false) {
  return `<div class="holo${won ? '' : ' locked'}${small ? ' small' : ''}" data-art="${card.art}">`
    + `<div class="holo-in"><svg viewBox="0 0 48 48" class="card-art" aria-hidden="true">${CARD_ART[card.art] || ''}</svg>`
    + `<span class="card-label"><span class="card-name">${won ? cardName(card) : '?'}</span><span class="card-text">${cardText(card)}</span></span></div></div>`;
}
function showCards() {
  stopSound();
  session = { kind: 'cards' };
  showScreen('cards');
  renderCards();
}
function renderCards() {
  const won = settings.cards;
  $('cards-count').innerHTML = `${tf('cardsCount', { n: won.length, g: C.CARDS.length })} · ${settings.days.count === 1 ? t('daysTotal1') : tf('daysTotal', { n: settings.days.count })}`;
  $('card-grid').innerHTML = C.CARDS.map((c) => {
    const w = won.includes(c.id);
    return `<button class="card-btn" data-card="${c.id}" aria-label="${w ? tf('cardAria', { name: cardName(c), text: cardText(c) }) : tf('cardAria', { name: t('cardLocked'), text: cardText(c) })}"${w ? '' : ' aria-disabled="true"'}>${cardHtml(c, w)}</button>`;
  }).join('');
  $('cert').hidden = !certLevel();
  $('cert-head').textContent = tf('certHead', { n: certLevel() });
}
$('card-grid').addEventListener('click', (e) => {
  const b = e.target.closest('[data-card]');
  if (!b) return;
  if (!settings.cards.includes(b.dataset.card)) { pop(b, 'shake'); return; }
  openCard(b.dataset.card, b);
});
$('cards-back').addEventListener('click', goHome);
// One card, big. Drag (or move the mouse over it) to tilt it: the shine follows.
const cardModal = $('card-modal');
function openCard(id, opener) {
  const card = C.CARDS.find((c) => c.id === id);
  // Look the big card up each time: the one from last time was replaced.
  $('card-big').outerHTML = cardHtml(card, true).replace('class="holo', 'id="card-big" class="holo big');
  const el = $('card-big');
  el.querySelector('.card-name').id = 'card-big-name';
  tiltable(el);
  modals.open(cardModal, opener);
}
function tiltable(el) {
  const move = (e) => {
    const r = el.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    el.style.setProperty('--mx', `${x * 100}%`);
    el.style.setProperty('--my', `${y * 100}%`);
    el.style.setProperty('--rx', `${(0.5 - y) * 22}deg`);
    el.style.setProperty('--ry', `${(x - 0.5) * 26}deg`);
  };
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); move(e); });
  el.addEventListener('pointerleave', () => { ['--rx', '--ry'].forEach((p) => el.style.setProperty(p, '0deg')); });
}
cardModal.querySelector('.card-close').addEventListener('click', () => modals.hideAll());

// The certificate: a picture made on the device, with a name that is never saved.
// It is for the highest level finished.
const certLevel = () => C.LEVELS.reduce((n, _, k) => (C.levelDone(settings.stars, k) ? k + 1 : n), 0);
async function makeCertificate() {
  const level = certLevel();
  if (!level) return;
  const cs = getComputedStyle(document.body);
  const v = (name, def) => cs.getPropertyValue(name).trim() || def;
  const bg = v('--bg-page', '#111'), text = v('--color-text', '#fff'), title = v('--color-title', text), left = v('--color-left', '#fff'), right = v('--color-right', '#8ad4ff'), star = v('--color-star', '#ffd60a');
  const font = cs.fontFamily, display = v('--font-display', font);
  const W = 1600, H = 1130;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const grad = g.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, left); grad.addColorStop(1, right);
  g.strokeStyle = grad; g.lineWidth = 14;
  g.beginPath(); g.roundRect(40, 40, W - 80, H - 80, 36); g.stroke();
  g.lineWidth = 3; g.beginPath(); g.roundRect(68, 68, W - 136, H - 136, 24); g.stroke();
  g.textAlign = 'center';
  g.fillStyle = title;
  g.font = `800 64px ${display}`;
  g.fillText(tf('certHead', { n: level }), W / 2, 210);
  // A staff with the notes of the scale, coloured for the picture.
  const svg = staffSvg({ clef: 'treble', notes: [0, 1, 2, 3, 4, 5, 6].map((l) => ({ letter: l, octave: 4 })).concat([{ letter: 0, octave: 5, dur: 'w' }]), bar: true, gap: 10 })
    .replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" color="${text}" `).replace(/currentColor/g, text);
  const img = new Image();
  await new Promise((res) => { img.onload = res; img.onerror = res; img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
  if (img.width) { const w = 760, h = w * img.height / img.width; g.drawImage(img, (W - w) / 2, 250, w, h); }
  const name = $('cert-name').value.trim().slice(0, 40);
  g.fillStyle = text;
  g.font = `700 96px ${display}`;
  g.fillText(name || '♪', W / 2, 610);
  g.fillStyle = grad; g.fillRect(W / 2 - 300, 640, 600, 4);
  g.fillStyle = text;
  g.font = `500 44px ${font}`;
  g.fillText(tf('certFinished', { n: level, level: t('lvl_' + C.LEVELS[level - 1].id) }), W / 2, 730);
  g.font = `500 32px ${font}`;
  g.fillText(new Date().toLocaleDateString(settings.lang, { year: 'numeric', month: 'long', day: 'numeric' }), W / 2, 790);
  g.fillStyle = star;
  g.font = `700 34px ${font}`;
  g.fillText(t('certCourse'), W / 2, 950);
  const blob = await new Promise((res) => cv.toBlob(res, 'image/png'));
  if (!blob) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `music-theory-level-${level}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
$('cert-btn').addEventListener('click', makeCertificate);

// --- SETTINGS, ABOUT AND PATREON WINDOWS ---
const settingsModal = $('settings-modal'), aboutModal = $('about-modal'), supportModal = $('support-modal');
// The card of the unit the question comes from, one tap away; not in a checkpoint (a test) nor a shared try.
const lessonCard = createLessonCard({
  tops: [document.querySelector('#quiz .quiz-top')], t, icon, stop: stopSound,
  place: () => (session?.answered ? nextBtn : quizPlace()),
  content: () => {
    const s = session, u = s && s.q && (s.kind === 'review' || (s.kind === 'lesson' && C.LESSONS[s.lesson].type !== 'check')) ? C.unitById(s.q.unit) : null;
    return u && {
      title: t('u_' + u.id), text: t('u_' + u.id + '_t'),
      draw: u.learn.view ? (el) => renderView(el, u.learn.view, { labels: !!u.learn.view.labels }) : null,
      demos: u.learn.demos.map((d) => ({ label: labelHtml(d.label), play: () => playEvents(d.sound) })),
    };
  },
});
const modals = createModalManager({
  modals: [settingsModal, aboutModal, supportModal, cardModal, lessonCard.modal],
  escapeAction: (m) => (m === supportModal && support.locked() ? 'ignore' : 'hide'),
  onHidden: (wasOpen) => { lessonCard.closed(wasOpen); $('reset-ask').hidden = $('reset-done').hidden = true; $('reset-btn').hidden = false; },
});
lessonCard.connect(modals);
closeOnBackdrop(modals);
document.querySelectorAll('.modal-header .close-btn').forEach((b) => b.addEventListener('click', () => modals.hideAll()));
const support = createSupportPrompt({ dialog: supportModal, modals, t, isBusy: () => isPlaying() || ['quiz', 'learn'].includes(document.body.dataset.screen) });
$('settings-btn').addEventListener('click', (e) => modals.open(settingsModal, e.currentTarget));
$('about-btn').addEventListener('click', (e) => modals.open(aboutModal, e.currentTarget));

const themeSelect = $('theme-select'), langSelect = $('lang-select');
themeSelect.innerHTML = THEMES.map(([value, key]) => `<option value="${value}" data-i18n="${key}"></option>`).join('');
langSelect.innerHTML = LANGUAGES.map((l) => `<option value="${l}">${LANGUAGE_NAMES[l]}</option>`).join('');
themeSelect.addEventListener('change', () => { settings.theme = themeSelect.value; applyTheme(settings.theme); save(); saveLook({ theme: settings.theme }); roomAgain(); });
langSelect.addEventListener('change', () => { settings.lang = langSelect.value; save(); saveLook({ lang: settings.lang }); applyLanguage(); });
watchLook((look) => {
  if (look.theme !== settings.theme) { settings.theme = themeSelect.value = look.theme; applyTheme(look.theme); setupCustomSelects(); roomAgain(); }
  if (look.lang !== settings.lang) { settings.lang = langSelect.value = look.lang; applyLanguage(); }
});

function renderSettings() {
  [...$('names-seg').children].forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.names === 'solfege') === solfege())));
  const goalSeg = $('goal-seg');
  if (!goalSeg.children.length) {
    C.GOALS.forEach((g) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = g;
      b.dataset.goal = g;
      b.addEventListener('click', () => { settings.goalSize = g; save(); renderSettings(); renderCourse(); });
      goalSeg.appendChild(b);
    });
  }
  [...goalSeg.children].forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.goal) === settings.goalSize)));
  $('sound-switch').setAttribute('aria-checked', String(settings.sound));
}
function showNames(names) {
  settings.solfege = names === 'solfege';
  renderSettings();
  refreshScreen();
}
[...$('names-seg').children].forEach((b) => b.addEventListener('click', () => { showNames(b.dataset.names); save(); saveLook({ names: b.dataset.names }); }));
watchNames(showNames);
$('sound-switch').addEventListener('click', () => {
  settings.sound = !settings.sound;
  save();
  renderSettings();
  if (settings.sound) { unlockAudio(); if (!rack) sound.asked(); loadRack().then(() => { if (rack) playNow(72); }); }
});
guardStartOver();
$('reset-btn').addEventListener('click', () => { $('reset-ask').hidden = false; $('reset-btn').hidden = true; $('reset-done').hidden = true; $('reset-no').focus(); });
$('reset-no').addEventListener('click', () => { $('reset-ask').hidden = true; $('reset-btn').hidden = false; $('reset-btn').focus(); });
$('reset-yes').addEventListener('click', () => {
  Object.assign(settings, {
    stars: C.LESSONS.map(() => 0), streak: { last: null, count: 0, rest: null }, goal: { day: null, done: 0 }, days: { count: 0, last: null },
    restUsed: false, perfect: false, lessons: 0, reviews: 0, flawlessRun: 0, cards: [], mistakes: [],
  });
  parked = null;
  save();
  $('reset-ask').hidden = true;
  $('reset-btn').hidden = false;
  $('reset-done').hidden = false;
  $('reset-btn').focus();
  if (document.body.dataset.screen === 'course' || document.body.dataset.screen === 'cards') goHome();
});

// What is on screen, drawn again in the new language or note names.
function refreshScreen() {
  const screen = document.body.dataset.screen;
  if (screen === 'course') renderCourse();
  if (screen === 'learn' && session) renderLearn();
  if (screen === 'quiz' && session && !session.answered) renderQuiz();
  if (screen === 'quiz') roomAgain();
  if (screen === 'done' && session) renderDone();
  if (screen === 'cards') renderCards();
}
function applyLanguage() {
  i18n.apply();
  renderSettings();
  renderBandButton();
  refreshScreen();
  sound.retell();
  setupCustomSelects();
}

// --- KEYBOARD: 1–4 answer, Enter next, Space hear (or tap), letters play the keyboard, Escape back ---
// The computer's keys as a piano: A S D F… are the white keys from the left, the row above them the black ones.
// By place, not by letter (e.code), so it is the same row on every keyboard: Spanish and Italian ones have ñ or ò after the L.
const WHITE_ROW = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote', 'Backslash'];
const BLACK_ROW = ['KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft', 'BracketRight'];
function midiOfKey(code, lo) {
  const whites = [];
  for (let m = lo; whites.length < WHITE_ROW.length; m++) if (![1, 3, 6, 8, 10].includes(m % 12)) whites.push(m);
  const w = WHITE_ROW.indexOf(code), b = BLACK_ROW.indexOf(code);
  if (w >= 0) return whites[w];
  return b >= 0 && whites[b + 1] - whites[b] === 2 ? whites[b] + 1 : undefined;
}
let spaceHandled = false;
document.addEventListener('keydown', (e) => {
  if (modals.current() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Enter' && e.repeat) { e.preventDefault(); return; }   // a held Enter never skips a page
  const el = document.activeElement;
  if (el && el.closest && (el.closest('.custom-select') || el.tagName === 'INPUT')) return;
  const screen = document.body.dataset.screen;
  if (e.key === 'Escape' && screen !== 'course') { e.preventDefault(); goHome(); return; }
  if (screen === 'learn' && e.key === 'Enter' && !(el && el.tagName === 'BUTTON')) { e.preventDefault(); $('learn-go').click(); return; }
  if (screen === 'done' && e.key === 'Enter' && !(el && el.tagName === 'BUTTON')) { e.preventDefault(); pressFinish(document.querySelector('.done-actions')); return; }
  if (screen !== 'quiz' || !session || !session.q) return;
  const q = session.q;
  if (e.key === '?') { if (lessonCard.open()) e.preventDefault(); return; }
  if (e.key === ' ') {
    if (el?.id !== 'tap-pad' && spaceIsFor(hearBtn)) return;
    e.preventDefault();
    spaceHandled = true;
    if (e.repeat) return;
    if (q.input === 'tap' && !session.answered) tap(); else playQuestion();
    return;
  }
  if (e.key === 'Enter') {
    const onButton = el && el.tagName === 'BUTTON' && !(el.classList.contains('answer') && session.answered) && el.id !== 'tap-pad';
    if (!onButton && session.answered) { e.preventDefault(); nextQuestion(); }
    return;
  }
  if (e.repeat) return;
  const n = q.input === 'choice' ? answerIndex(choiceNames(q), e.key, ['1', '2', '3', '4']) : -1;
  if (n >= 0 && q.choices[n]) { e.preventDefault(); answer(q.choices[n].id); return; }
  const midi = session.keys ? midiOfKey(e.code, (q.view.keys || q.view).lo) : undefined;
  if (midi !== undefined) {
    const k = session.keys.querySelector(`.key[data-midi="${midi}"]`);
    if (k) { e.preventDefault(); pop(k, 'pressed'); if (q.input === 'keys') pressKey(midi, k); else playNow(midi); }
  }
});
document.addEventListener('keyup', (e) => {
  if (e.key === ' ' && spaceHandled) { e.preventDefault(); spaceHandled = false; }
});

// --- START ---
applyTheme(settings.theme);
themeSelect.value = settings.theme;
langSelect.value = settings.lang;
startGlass();
applyLanguage();
showScreen('course');
renderCourse();
const tryIt = new URLSearchParams(location.hash.slice(1));
if (C.KINDS.includes(tryIt.get('try'))) {
  session = { kind: 'try', run: C.createRun([{ w: 1, kind: tryIt.get('try'), opts: { ...(C.SECTIONS.flatMap((x) => x.units).filter((u) => !tryIt.has('unit') || u.id === tryIt.get('unit')).flatMap((u) => u.kinds).find(([k]) => k === tryIt.get('try')) || [])[1], ...(tryIt.has('clef') ? { clef: tryIt.get('clef') } : {}), easy: tryIt.has('easy') } }]), combo: 0, right: 0 };
  showScreen('quiz');
  nextQuestion();
}
// The piano starts loading once Tone.js is there, so the first sound is ready.
window.addEventListener('load', () => { if (window.Tone) loadRack(); });
registerHubWorker('../');
