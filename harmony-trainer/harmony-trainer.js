/* harmony-trainer/harmony-trainer.js: the Harmony Trainer (spec:
 * specs/harmony-trainer.md). The music is ./parts.js (made by rule), the
 * course ./course.js, the scoring ./score.js; the microphone and Listen back's
 * memory are shared/pitch.js, the voice's line shared/pitch-line.js, the graph
 * shared/ui/pitch-graph.js, the held sounds shared/sound.js, the clicks
 * shared/transport.js, the streak and path shared/streak.js and
 * shared/ui/course-path.js. This file is the screen: the course path, the
 * first-lesson questions (voice type, headphones), Learn cards, ear
 * questions, the rounds you sing, the end of a lesson, the settings and windows.
 * Sounds are handed to the audio clock a moment ahead; everything else runs on
 * the page's clock (performance.now, in seconds).
 */
import { startPitch, freqToMidi as toMidi } from '../shared/pitch.js';
import { midiToFreq, keyRootName } from '../shared/theory.js';
import { startAudio, createRack, INSTRUMENTS } from '../shared/sound.js';
import { createClicks } from '../shared/transport.js';
import { LANGUAGES, mergeStrings, createI18n } from '../shared/ui/i18n.js';
import { HUB_STRINGS } from '../shared/ui/strings.js';
import { setupCustomSelects } from '../shared/ui/select.js';
import { createModalManager } from '../shared/ui/modal.js';
import { createLessonCard } from '../shared/ui/lesson-card.js';
import { accidentalHtml, prettyName } from '../shared/ui/accidentals.js';
import { THEMES, LANGUAGE_NAMES, PATREON_URL, DESIGNER_URL, REPO_URL, loadSettings, saveSettings, applyTheme, closeOnBackdrop, createSupportPrompt, loadLook, saveLook, watchLook, hubNames, watchNames, spaceIsFor } from '../shared/ui/page.js';
import { registerHubWorker } from '../shared/offline.js';
import { startGlass, isGlass } from '../shared/ui/glass.js';
import { createMicNotice, micErrorKey } from '../shared/ui/mic-notice.js';
import { pageSound } from '../shared/audio-session.js';
import { createTrace, fitView, SENSITIVITY, createLoudnessGate, levelDb, laneNames } from '../shared/pitch-line.js';
import { createGraphView } from '../shared/ui/pitch-graph.js';
import { dayKey, recordDay, streakNow, addToGoal, goalToday, readDays, GOALS } from '../shared/streak.js';
import { guardStartOver,
  pathHtml, goalTicks, showDays, allDone, showFinished, firstOpenBefore, lockTip, plainNumbers, answerIndex, finishButtons, pressFinish, pathKeys, keepPlace,
} from '../shared/ui/course-path.js';
import { buildExercise, roundPlan, backingPlan, keyIntro, VOICES, VOICE_ORDER, shiftRange, voiceFromSpeech, SPEEDS, atSpeed, hardBars, onlyBars,
} from './parts.js';
import * as C from './course.js';
import { TOLERANCE, LATE, judgeRound, judgePart, smooth, fillOf } from './score.js';
import { HARMONY_STRINGS } from './strings.js';

const $ = (id) => document.getElementById(id);
const SETTINGS_KEY = 'harmony-trainer.settings.v1';
const MIN_FREQ = 50, MAX_FREQ = 2000;
const AHEAD = 0.12, LEAD = 0.5, KEEP = 45;
const nowS = () => performance.now() / 1000;
const pcOf = (m) => ((Math.round(m) % 12) + 12) % 12;
const BLOOM_HOLD = 1.8;
// Every lesson open, for testing: with ?all in the address. Nothing is saved by it.
const TRY_ALL = new URLSearchParams(location.search).has('all');

// --- SETTINGS (this browser only; nothing sung is kept) ---
function readSettings() {
  const s = loadSettings(SETTINGS_KEY);
  const obj = (v) => (v && typeof v === 'object' ? v : {});
  const st = obj(s.stars), sh = obj(s.shift);
  return {
    voice: Object.hasOwn(VOICES, s.voice) ? s.voice : null,   // null: asked at the first lesson
    shift: Object.fromEntries(VOICE_ORDER.map((v) => [v, Number.isInteger(sh[v]) && Math.abs(sh[v]) <= 12 ? sh[v] : 0])),
    hearing: s.hearing === 'along' || s.hearing === 'turns' ? s.hearing : null,
    melodySound: INSTRUMENTS.includes(s.melodySound) ? s.melodySound : 'piano',   // Choordination's sounds
    chords: s.chords !== false,
    speed: Object.hasOwn(SPEEDS, s.speed) ? s.speed : 'normal',
    precise: s.precise === true,
    chime: s.chime !== false,
    solfege: typeof s.solfege === 'boolean' ? s.solfege : null,
    sens: Object.hasOwn(SENSITIVITY, s.sens) ? s.sens : 'normal',
    stars: C.LESSONS.map((l) => (Number.isInteger(st[l.id]) && st[l.id] >= 0 && st[l.id] <= 3 ? st[l.id] : 0)),
    ...readDays(s),
  };
}
const settings = readSettings();
Object.assign(settings, loadLook(loadSettings(SETTINGS_KEY)));
const save = () => saveSettings(SETTINGS_KEY, { ...settings, stars: Object.fromEntries(C.LESSONS.map((l, i) => [l.id, settings.stars[i]]).filter(([, v]) => v)) });
if (hubNames()) settings.solfege = hubNames() === 'solfege';   // one choice for every tool
const solfege = () => (settings.solfege === null ? settings.lang !== 'en' : settings.solfege);
const tol = () => (settings.precise ? TOLERANCE.precise : TOLERANCE.normal);
const today = () => dayKey(new Date());
const voice = () => settings.voice || 'soprano';

const i18n = createI18n({ strings: mergeStrings(HUB_STRINGS, HARMONY_STRINGS), getLang: () => settings.lang, vars: { patreon: PATREON_URL, instagram: DESIGNER_URL, repo: REPO_URL } });
const { t, tf } = i18n;
const icon = (id, cls = '') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const starsHtml = (n) => [0, 1, 2].map((i) => icon('star', i < n ? 'star on' : 'star')).join('');

// --- SOUND: the held sounds, the clicks, the chime ---
let rack = null, rackLoading = null, clicks = null, voiceBus = null;
function loadRack() {
  if (!rackLoading) {
    rackLoading = createRack().then((r) => {
      rack = r;
      clicks = createClicks();
      clicks.setVolume(0.8);
      render();
      return r;
    }).catch((err) => { rackLoading = null; throw err; });
  }
  return rackLoading;
}
const unlockAudio = () => { if (Tone.context.state !== 'running') startAudio(); };
['pointerup', 'touchend', 'click', 'keydown'].forEach((ev) => window.addEventListener(ev, unlockAudio, true));
pageSound({ isPlaying: () => !!queueTimer || !!listener, stop: () => { stopRound(); silence(); stopMic(); } });
function outLatency() {
  const c = Tone.context.rawContext;
  return Math.min(0.3, Math.max(0, (c && (c.outputLatency || c.baseLatency)) || 0));
}
// The sound picked in Settings plays everything: the melody, your part, a third
// voice and the chords (Drephie: two sounds at once made the notes hard to tell).
const melodyInst = () => rack.instruments[settings.melodySound];
const otherInst = melodyInst;

// A queue of sounds at page times; tick() hands the next ones to the audio clock.
let queue = [], queueNext = 0, queueTimer = 0;
function playSound(s, lat) {
  const at = Tone.immediate() + Math.max(0, s.at - lat - nowS());
  const dur = Math.max(0.2, s.dur * 0.97);
  const freqs = (s.notes || [s.midi]).map(midiToFreq);
  if (s.kind === 'click') clicks.play('click', at, s.level);
  else if (s.kind === 'key') melodyInst().triggerAttackRelease(freqs, dur, at, 0.55);
  else if (s.kind === 'melody') melodyInst().triggerAttackRelease(freqs, dur, at, 0.8);
  else if (s.kind === 'other') (s.voice ? otherInst() : melodyInst()).triggerAttackRelease(freqs, dur, at, 0.7);
  else if (s.kind === 'part') otherInst().triggerAttackRelease(freqs, dur, at, s.loud ? 0.75 : 0.42);
  else if (s.kind === 'cue') otherInst().triggerAttackRelease(freqs, dur, at, 0.6);
  else if (s.kind === 'chord') { if (settings.chords || s.always) melodyInst().triggerAttackRelease(freqs, dur, at, s.vel || 0.28); }
  else if (s.kind === 'bass') { if (settings.chords) melodyInst().triggerAttackRelease(freqs, dur, at, 0.3); }
  else if (s.kind === 'voice') {
    const src = Tone.context.rawContext.createBufferSource();
    src.buffer = s.buffer;
    Tone.connect(src, rack.master);
    src.start(at);
    voiceBus = src;
  }
}
function pump() {
  const now = nowS(), lat = outLatency();
  while (queueNext < queue.length && queue[queueNext].at - lat < now + AHEAD) playSound(queue[queueNext++], lat);
  if (run) runTick(now);
  if (queueNext >= queue.length && !run && !(queue.length && now < queueEnd)) { clearInterval(queueTimer); queueTimer = 0; }
}
let queueEnd = 0;
function startQueue(list, t0) {
  queue = list.map((s) => ({ ...s, at: t0 + (s.time ?? s.at) })).sort((a, b) => a.at - b.at);
  queueNext = 0;
  queueEnd = queue.reduce((m, s) => Math.max(m, s.at + (s.dur || 0)), t0);
  if (!queueTimer) queueTimer = setInterval(pump, 25);
  pump();
}
function silence() {
  queue = []; queueNext = 0; queueEnd = 0;
  if (!rack) return;
  rack.silence();   // cut at once, reverb tail included
  if (voiceBus) { try { voiceBus.stop(); } catch { /* ended */ } voiceBus = null; }
}
async function withSound(fn) {
  unlockAudio();
  if (!rack) { showLoading(true); try { await loadRack(); } catch { showLoading(false, true); return; } showLoading(false); }
  fn();
}
function chime(ok) {
  if (!settings.chime || !rack) return;
  const now = Tone.now() + 0.05;
  if (ok) { rack.instruments.harp.triggerAttackRelease(midiToFreq(88), 0.25, now, 0.25); rack.instruments.harp.triggerAttackRelease(midiToFreq(95), 0.4, now + 0.09, 0.22); }
  else rack.instruments.epiano.triggerAttackRelease(midiToFreq(45), 0.25, now, 0.22);
}
// Question and Learn card events -> queue sounds (seconds from 0).
const eventSounds = (events) => events.map((e) => ({ time: e.at, kind: e.kind === 'part' ? 'part' : e.kind, midi: e.midi, notes: e.notes, dur: e.dur, loud: true, always: true, vel: 0.4, opt: e.opt }));
// The key before the notes: its scale and chord when it's new in this lesson, else its chord.
function keyFirst(T, mode = 'major') {
  const k = `${((T % 12) + 12) % 12} ${mode}`, isNew = session.heardKey !== k;
  session.heardKey = k;
  return isNew ? 'scale' : 'chord';
}

// --- THE MICROPHONE AND THE LINE ---
const trace = createTrace({ seconds: 120 });
const loudness = createLoudnessGate();
let listener = null, offset = Infinity, rms = 0, micErr = null, micStarting = null;
function onFrame(frame) {
  offset = Math.min(offset, nowS() - frame.time);
  const time = frame.time + offset - (listener ? listener.windowSeconds / 2 : 0.025);
  rms = frame.rms;
  const freq = loudness.next(frame.freq, frame.rms, SENSITIVITY[settings.sens]);
  const r = run && run.round;
  const singing = r && time >= r.t0 + r.plan.sing - 0.3 && time <= r.t0 + r.plan.result + LATE + 0.1;
  if (finding) { finding.frames++; if (freq > 0) finding.heard.push(toMidi(freq)); }
  trace.push(time, singing && freq > 0 ? toMidi(freq) : NaN);
}
// Asked inside the tap that starts the first round; kept for the lesson.
const micNotice = createMicNotice({ t, retry: () => (document.body.dataset.screen === 'setup' ? $('find-go').click() : startRound()) });
function ensureMic() {
  if (listener) return Promise.resolve(listener);
  if (micStarting) return micStarting;
  micNotice.hide();
  micStarting = startPitch({ onFrame, minFreq: MIN_FREQ, maxFreq: MAX_FREQ, keep: KEEP, onEnd: (reason) => { stopMic(); stopRound(); stopFinding(); render(); micNotice.show(reason); } })
    .then((l) => { listener = l; offset = Infinity; loudness.reset(); micErr = null; micStarting = null; keepScreenAwake(true); return l; })
    .catch((err) => {
      micStarting = null;
      // No answer: no round without the microphone either, the card says what to do.
      if (micNotice.show(err.reason)) { micErr = null; stopRound(); render(); } else micErr = micErrorKey(err);
      return null;
    });
  return micStarting;
}
function stopMic() {
  if (listener) { listener.stop(); listener = null; }
  keepScreenAwake(false);
}
let hiddenTimer = 0;
document.addEventListener('visibilitychange', () => {
  clearTimeout(hiddenTimer);
  if (document.visibilityState === 'hidden') hiddenTimer = setTimeout(() => { stopRound(); silence(); stopMic(); render(); }, 1000);
});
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

// --- SCREENS ---
const screens = ['course', 'setup', 'learn', 'quiz', 'sing', 'done'];
let keptY = 0;   // where the course was scrolled to when a lesson opened
function showScreen(name) {
  if (document.body.dataset.screen === 'course' && name !== 'course') keptY = window.scrollY;
  document.body.dataset.screen = name;
  for (const s of screens) $(s).hidden = s !== name;
  window.scrollTo(0, 0);
  if (name === 'sing') { measure(); requestDraw(); }
}

// --- THE COURSE PATH ---
let scrollToNext = true;
function renderCourse() {
  const d = today();
  showDays({ streak: $('streak'), num: $('streak-num'), goal: $('goal'), ticks: $('goal-ticks'), text: $('goal-text') },
    { count: streakNow(settings.streak, d), cold: settings.streak.last !== d, done: goalToday(settings.goal, d), size: settings.goalSize }, { t, tf });
  const stars = settings.stars, next = C.nextLesson(stars);
  $('course-path').innerHTML = pathHtml({
    lessons: C.LESSONS, sectionCount: C.SECTIONS.length, stars, next, starsHtml,
    names: { t, tf, section: (si) => t('s_' + C.SECTIONS[si].id), unit: (si, ui) => t('u_' + C.SECTIONS[si].units[ui].id), lyric: (l) => t('type_' + l.type), label: lessonLabel },
  });
  const nb = $('course-next'), l = C.LESSONS[next];
  nb.innerHTML = `<span class="next-go">${icon('play')}${t(stars.some((s) => s) ? 'continue' : 'start')}</span><span class="next-what">${lessonLabel(l, ' · ')}</span>`;
  showFinished(nb, allDone(stars), t('courseFinished'));
  if (scrollToNext && document.body.dataset.screen === 'course') {
    scrollToNext = false;
    const el = $('course-path').querySelector('.note.next');
    if (el && next > 0) requestAnimationFrame(() => requestAnimationFrame(() => el.scrollIntoView({ block: 'center' })));
  }
}
function lessonLabel(l, sep = ': ') {
  return l.type === 'check' ? `${t('checkpoint')}${sep}${t('s_' + C.SECTIONS[l.section].id)}` : `${t('u_' + C.SECTIONS[l.section].units[l.unit].id)}${sep}${t('type_' + l.type)}`;
}
$('course-path').addEventListener('click', (e) => {
  const b = e.target.closest('.note');
  if (!b) return;
  const i = Number(b.dataset.i);
  if (!TRY_ALL && !C.lessonOpen(settings.stars, i)) { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); lockTip(b, tf('lockTip', { name: lessonLabel(firstOpenBefore(C.LESSONS, settings.stars, i)) })); return; }
  openLesson(i);
});
pathKeys($('course-path'));
keepPlace(() => ({
  course: () => $('course-next').hidden ? $('course-path').querySelector('.note[tabindex="0"]') : $('course-next'),
  setup: () => $('setup-voices').querySelector('[aria-pressed="true"]') || $('setup-voices').firstElementChild,
  learn: () => $('learn-go'), quiz: () => $('hear-btn'), sing: () => $('go-btn'),
}[document.body.dataset.screen]?.()));
$('course-next').addEventListener('click', () => openLesson(C.nextLesson(settings.stars)));
function goHome() {
  stopRound(); silence(); stopMic();
  const s = session;
  // A lesson left halfway goes on where it was when it is opened again (this visit only; a checkpoint starts over).
  if (s && !s.card && !s.result && C.LESSONS[s.lesson].type !== 'check' && s.steps.some(stepDone)) parked = s;
  session = null;
  scrollToNext = !!(s && (s.result || s.card));   // a finished lesson: to the next one; else back where the path was
  const back = !scrollToNext;
  showScreen('course');
  renderCourse();
  if (back) window.scrollTo(0, keptY);
}

// --- A LESSON ---
// session: { lesson, plan, steps, at, qRight, qFirst, earGood, earTotal, exs: [built exercise per exercise] }
// steps: { kind: 'learn' | 'q' | 'sing', … }, answered (a question), sung (a round finished), scored (its first try counted).
// card: only the Learn card of the parked lesson is open; gate: a checkpoint that would skip its section shows its card first.
let session = null, parked = null;
const stepDone = (x) => !!(x.answered || x.sung);
const sectionDone = (l) => C.LESSONS.every((x) => x.section !== l.section || x === l || settings.stars[x.index] > 0);
function openLesson(i, again = false) {
  if (settings.voice === null || settings.hearing === null) { pendingLesson = i; showSetup(); return; }
  if (parked && parked.lesson === i) {
    if (!parked.plan.learn) { goOn(); return; }
    session = { ...parked, at: 0, card: true };
    showStep();
    return;
  }
  parked = null;
  const plan = C.lessonPlan(i), steps = [], l = C.LESSONS[i];
  if (plan.learn) steps.push({ kind: 'learn', unit: plan.learn });
  for (const qs of plan.questions) steps.push({ kind: 'q', qs });
  plan.exercises.forEach((e, k) => e.rounds.forEach((help, j) => steps.push({ kind: 'sing', ex: k, help, round: j, rounds: e.rounds.length, unit: e.unit })));
  session = { lesson: i, plan, steps, at: 0, qRight: 0, qTotal: 0, earGood: 0, earTotal: 0, exs: [] };
  buildExercises();
  if (l.type === 'check' && !again && !sectionDone(l)) { session.gate = true; showScreen('learn'); renderLearn(); return; }
  showStep();
}
// Back in the lesson that was left, at the same question or round.
function goOn() {
  session = parked;
  parked = null;
  buildExercises();
  if (step().answered) nextStep(); else showStep();
}
function buildExercises() {
  session.exs = session.plan.exercises.map((e) => atSpeed(buildExercise(e.spec, { voice: voice(), shift: settings.shift[voice()] }), SPEEDS[settings.speed]));
}
const step = () => session.steps[session.at];
function nextStep() {
  if (!session) return;
  stopRound(); silence();
  session.at++;
  if (session.at >= session.steps.length) finishLesson();
  else showStep();
}
function showStep() {
  const s = step();
  if (s.kind === 'learn') { showScreen('learn'); renderLearn(); }
  else if (s.kind === 'q') { s.q = s.q || C.fairQuestion(s.qs, session.steps.slice(0, session.at).filter((x) => x.q && x.q.kind === s.qs.kind).map((x) => x.q.answer), { voice: voice() }); showScreen('quiz'); renderQuiz(); playQuestion(); }
  else { lastRound = null; showScreen('sing'); renderSing(); }
  renderProgress();
}
function renderProgress() {
  // The number is the question or round you are on, the bar what is done; the Learn card isn't counted.
  const steps = session.steps.filter((x) => x.kind !== 'learn'), n = steps.length, k = steps.indexOf(step()) + 1;
  if (!k) return;
  for (const id of ['quiz', 'sing']) {
    $(`${id}-fill`).style.width = `${Math.round((steps.filter(stepDone).length / n) * 100)}%`;
    $(`${id}-count`).textContent = `${k} / ${n}`;
    $(`${id}-progress`).setAttribute('aria-label', tf('progressAria', { n: k, total: n }));
  }
}
document.querySelectorAll('.back-btn').forEach((b) => b.addEventListener('click', goHome));

// The first lesson asks for the voice type and whether headphones are on.
let pendingLesson = null;
function showSetup() {
  showScreen('setup');
  renderSetup();
}
function renderSetup() {
  $('setup-voices').innerHTML = VOICE_ORDER.map((v) => `<button type="button" class="chip" data-voice="${v}" aria-pressed="${settings.voice === v}">${t('voice_' + v)}</button>`).join('');
  [...$('setup-hear').children].forEach((b) => b.setAttribute('aria-pressed', String(settings.hearing === b.dataset.hear)));
  $('setup-go').disabled = !settings.voice || !settings.hearing;
  showFound();
}
$('setup-voices').addEventListener('click', (e) => { const b = e.target.closest('[data-voice]'); if (!b) return; settings.voice = b.dataset.voice; save(); renderSetup(); $('setup-voices').querySelector(`[data-voice="${settings.voice}"]`).focus({ preventScroll: true }); });
[...$('setup-hear').children].forEach((b) => b.addEventListener('click', () => { settings.hearing = b.dataset.hear; save(); renderSetup(); showChoices(); }));
// "Don't know your voice type?": 5 seconds of everyday talking -> its middle
// pitch -> the voice type (parts.js voiceFromSpeech). Only the pitch numbers are
// looked at, in memory; nothing is recorded.
const FIND_SECONDS = 5, FIND_ENOUGH = 0.8;   // seconds of voice needed
let finding = null, found = null;   // found: the last answer, redrawn in a new language
function showFound() {
  if (finding) return;
  const res = $('find-result');
  res.textContent = !found ? '' : found.voice ? tf('findResult', { voice: t('voice_' + found.voice) }) : tf(found.key, { button: t('findAgain') });
  res.classList.toggle('mic-msg', !!found && !found.voice && found.key.startsWith('err'));   // a microphone problem: the shared warning box
  $('find-go').textContent = t(found ? 'findAgain' : 'findGo');
}
$('find-btn').addEventListener('click', () => {
  const box = $('find-box'), open = box.hidden;
  box.hidden = !open;
  $('find-btn').setAttribute('aria-expanded', String(open));
  if (open) $('find-go').focus();
});
// The microphone stopped: Find my voice is ready for another try at once.
function stopFinding() {
  if (!finding) return;
  finding = found = null;
  $('find-go').disabled = false;
  showFound();
}
$('find-go').addEventListener('click', async () => {
  if (finding) return;
  const go = $('find-go'), out = $('find-result');
  go.disabled = true; out.textContent = '';
  const l = await ensureMic();
  if (!l) { go.disabled = false; found = micErr ? { key: micErr } : null; showFound(); return; }
  const mine = finding = { heard: [], frames: 0 };
  const start = nowS();
  const tick = () => {
    if (finding !== mine) return;
    const left = Math.ceil(FIND_SECONDS - (nowS() - start));
    if (left > 0) { go.textContent = tf('findListening', { n: left }); setTimeout(tick, 200); return; }
    const { heard, frames } = finding; finding = null;
    go.disabled = false;
    const secs = frames ? FIND_SECONDS * heard.length / frames : 0;
    heard.sort((a, b) => a - b);
    if (heard.length < 20 || secs < FIND_ENOUGH) { found = { key: 'findNothing' }; showFound(); return; }
    const v = voiceFromSpeech(heard[heard.length >> 1]);
    settings.voice = v; save(); found = { voice: v }; renderSetup();
  };
  tick();
});
$('setup-go').addEventListener('click', () => { if (settings.voice && settings.hearing) { const i = pendingLesson ?? 0; pendingLesson = null; openLesson(i); } });
$('setup-back').addEventListener('click', goHome);

// Learn card.
function renderLearn() {
  const l = C.LESSONS[session.lesson], gate = !!session.gate;
  const u = gate ? null : step().unit;
  $('learn-kicker').innerHTML = `<span class="sec-mark">${String.fromCharCode(65 + l.section)}</span>${t('s_' + C.SECTIONS[l.section].id)}`;
  $('learn-go').textContent = t(gate ? 'start' : 'gotIt');
  $('learn-title').textContent = t(gate ? 'checkpoint' : 'u_' + u.id);
  $('learn-text').innerHTML = t(!gate ? 'u_' + u.id + '_t' : session.plan.ear ? 'checkSkipQ' : 'checkSkipSing');
  if (gate) { $('learn-demos').innerHTML = ''; return; }
  const demos = C.learnDemos(u, voice());
  $('learn-demos').innerHTML = demos.map((d, k) => `<button type="button" class="btn demo-btn" data-k="${k}">${icon('play')}<span>${t('demo_' + d.label)}</span></button>`).join('');
  $('learn-demos').onclick = (e) => {
    const b = e.target.closest('.demo-btn');
    if (!b) return;
    withSound(() => { silence(); startQueue(eventSounds(demos[Number(b.dataset.k)].events), nowS() + 0.1); });
  };
}
$('learn-go').addEventListener('click', () => {
  silence();
  if (session.card) goOn();
  else if (session.gate) { session.gate = false; showStep(); }
  else nextStep();
});

// Ear questions.
const choiceName = (q, c) => (q.kind === 'updown' || q.kind === 'majmin' ? t('ans_' + c) : q.kind === 'interval' ? t('ivn_' + c) : tf('ans_n', { n: c }));
const choiceNames = (q) => q.choices.map((c) => choiceName(q, c));
const canReplay = (q) => q.kind === 'clash' || q.kind === 'pick' || q.kind === 'interval';   // after the answer, each one can be heard again
const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
function renderQuiz() {
  const s = step(), q = s.q, numbers = plainNumbers(choiceNames(q));   // the number key is the answer itself: no second number on it
  $('prompt').textContent = q.kind === 'pick' ? tf('q_pick', { what: t(q.what) }) : t(q.prompt);
  $('answers').classList.toggle('replay', canReplay(q));
  $('answers').style.setProperty('--cols', q.choices.length > 3 ? 3 : q.choices.length);
  $('answers').innerHTML = q.choices.map((c, k) => {
    const look = !s.answered ? '' : c === q.answer ? 'good' : c === s.picked ? 'bad' : '';
    return `<button type="button" class="answer${s.answered ? ' after' : ''}${look ? ' ' + look : ''}" data-c="${c}">`
      + `<span class="answer-key computer-only" aria-hidden="true">${numbers ? '' : k + 1}</span>`
      + `${look ? `<span class="answer-mark" aria-hidden="true">${icon(look === 'good' ? 'check' : 'cross')}</span>` : ''}<span class="answer-name">${choiceName(q, c)}</span></button>`;
  }).join('');
  const fb = $('fb-main');
  fb.className = 'fb-main' + (s.answered ? (s.ok ? ' good' : ' bad') : '');
  fb.innerHTML = !s.answered ? '' : `${icon(s.ok ? 'check' : 'cross', 'fb-icon')}<span>${t(s.ok ? 'right' : 'wrong')}</span>`;
  $('fb-detail').textContent = !s.answered ? '' : [s.ok ? '' : tf('itWas', { a: choiceName(q, q.answer) }) + (canReplay(q) ? '.' : ''), canReplay(q) ? t(q.kind === 'interval' ? 'tapEach' : 'tapToHear') : ''].join(' ').trim();
  $('quiz-next').hidden = !s.answered;
  lessonCard.refresh();
}
function playQuestion(opt = null) {
  const q = step().q;
  withSound(() => {
    silence();
    let ev = q.events;
    if (opt === null && !q.noKey) {
      const intro = keyIntro(q.key, { scale: keyFirst(q.key, q.mode) === 'scale', mode: q.mode || 'major' });
      ev = [...intro.sounds.map((x) => ({ ...x, at: x.time })), ...ev.map((e) => ({ ...e, at: e.at + intro.length }))];
    } else if (q.kind === 'interval') ev = C.intervalAs(q, opt);   // the answer tapped, on the same low note
    else if (opt !== null) { const mine = ev.filter((e) => e.opt === opt), at0 = Math.min(...mine.map((e) => e.at)); ev = mine.map((e) => ({ ...e, at: e.at - at0 })); }
    startQueue(eventSounds(ev), nowS() + 0.1);
  });
}
$('hear-btn').addEventListener('click', () => playQuestion());
$('answers').addEventListener('click', (e) => {
  const b = e.target.closest('.answer');
  if (!b) return;
  const s = step(), q = s.q, c = q.choices.find((x) => String(x) === b.dataset.c);
  if (s.answered) { if (canReplay(q)) playQuestion(c); return; }
  s.answered = true; s.picked = c; s.ok = c === q.answer;
  session.qTotal++;
  if (s.ok) session.qRight++;
  chime(s.ok);
  renderQuiz();
  renderProgress();
  $('quiz-next').focus();
});
$('quiz-next').addEventListener('click', nextStep);

// --- SINGING A ROUND ---
// run: { round: { plan, t0, ex, help, live, fill, result }, started }
let run = null, lastRound = null;
const exOfStep = () => session.exs[step().ex];
// bars: only these bars, slower (the button after a round where some went wrong).
function makeRound(t0, bars) {
  const s = step(), ex = bars ? onlyBars(exOfStep(), bars) : exOfStep();
  const plan = roundPlan(ex, { help: s.help, hearing: settings.hearing, intro: keyFirst(ex.transpose, ex.mode) });
  return { plan, t0, ex, bars, help: s.help, live: [], fill: null, result: null, liveAt: 0, bloom: 0, swelled: -1 };
}
async function startRound(bars = null) {
  if (run || !session || step().kind !== 'sing') return;
  unlockAudio();
  const mic = ensureMic();   // inside the tap
  run = { round: null, starting: true };
  render();
  await mic;
  if (!run) return;
  if (!rack) { try { await loadRack(); } catch { run = null; render(); return; } }
  if (!run) return;
  if (listener) listener.forget();
  lastRound = null;
  trace.break(nowS());
  const r = makeRound(nowS() + LEAD, bars);
  run = { round: r };
  startQueue(r.plan.sounds, r.t0);
  render();
  requestDraw();
}
function runTick(now) {
  const r = run.round;
  if (!r) return;
  if (now > r.t0 + r.plan.result + LATE + 0.08) finishRound();
}
function pointsOf(r) {
  const s = r.t0 + r.plan.sing, last = r.t0 + r.plan.result + LATE + 0.15, pts = [];
  trace.forEach(s - 0.5, last, (time, m) => { if (time >= s - 0.5 && time <= last) pts.push([time - s, m]); });
  return pts;
}
function finishRound() {
  const r = run.round;
  run = null;
  r.result = listener ? judgeRound(r.plan.parts, pointsOf(r), { tol: tol(), key: r.ex.key }) : { unscored: true, results: [], good: 0, total: 0, share: 0 };
  // Listen back: this round's singing, kept in memory until the next round.
  if (listener && Number.isFinite(offset)) {
    const take = listener.recall(r.t0 + r.plan.sing - 0.3 - offset, r.t0 + r.plan.result + LATE - offset);
    r.take = take ? { ...take, startPage: take.start + offset } : null;
  }
  const s = step();
  // After a round with wrong notes: the two bars to try again, slowly (not in a checkpoint, a test).
  r.hard = r.bars || (r.result.unscored || C.LESSONS[session.lesson].type === 'check' ? null : hardBars(r.ex, r.result.results));
  // Stars count the first try of each by-ear round (Again is for practice).
  if (s.help === 'ear' && !r.bars && !r.result.unscored && !s.scored) { session.earGood += r.result.good; session.earTotal += r.result.total; s.scored = true; }
  s.sung = true;
  renderProgress();
  lastRound = r;
  silence();
  announce(r.result.unscored ? t('noMicRound') : `${tf('inTune', { n: r.result.good, total: r.result.total })}. ${tipText(r)}`);
  render();
  requestDraw();
}
function stopRound() {
  if (run) { run = null; silence(); }
}
function listenBack() {
  const r = lastRound;
  if (!r || !r.take) return;
  withSound(() => {
    silence();
    const raw = Tone.context.rawContext, take = r.take;
    const buf = raw.createBuffer(1, take.samples.length, take.sampleRate);
    buf.copyToChannel(take.samples, 0);
    const t0 = nowS() + 0.25;
    const lead = r.t0 + r.plan.sing - take.startPage;   // the voice starts this long before the first note
    startQueue([...backingPlan(r.ex).map((x) => ({ ...x, time: x.time + lead })), { time: 0, kind: 'voice', buffer: buf, dur: buf.duration }], t0);
    listening = { t0: t0 + lead, end: t0 + lead + r.ex.beats * r.plan.beat };
    requestDraw();
  });
}
let listening = null;

// A minor exercise names its notes in its own key (La minor's Sol♯, never La♭).
const theoryKey = (ex) => (ex.mode && ex.mode !== 'major' ? `${ex.home}_min` : `${ex.key}_maj`);
function noteName(r, m) { return prettyName(laneNames(theoryKey(r.ex), solfege())[pcOf(m)] || ''); }
const ord = (n) => t('ord_' + n);
// A few notes low or high: named when they are one or two ("Mi and Sol were a little low").
function fewText(tip, names) {
  const end = (tip.dir === 'low' ? 'Low' : 'High') + (tip.far ? 'Far' : '');
  const each = [...new Set(names)];
  if (each.length > 2 || each.includes('')) return t('tipFew' + end);
  return tf((each.length === 1 ? 'tipOne' : 'tipTwo') + end, { note: each[0], other: each[1] });
}

function tipText(r) {
  const tip = r.result.tip;
  if (!tip) return '';
  const p = tip.part !== undefined ? r.plan.parts[tip.part] : null;
  const note = p ? noteName(r, p.midi) : '';
  switch (tip.kind) {
    case 'all': return t('tipAll');
    case 'nothing': return t('tipNothing');
    case 'quiet': return t('tipQuiet');
    case 'mixed': return t('tipMixed');
    case 'few': return fewText(tip, tip.parts.map((i) => noteName(r, r.plan.parts[i].midi)));
    case 'most': return t((tip.dir === 'low' ? 'tipMostLow' : 'tipMostHigh') + (tip.far ? 'Far' : ''));
    case 'slid': return tf('tipSlid', { note });
    case 'octave': return tf(tip.dir === 'lower' ? 'tipOctLower' : 'tipOctHigher', { note });
    case 'far': return tf('tipFar', { note, by: ord(tip.by), want: ord(tip.want) });
    case 'close': return tf('tipClose', { note, by: ord(tip.by), want: ord(tip.want) });
    case 'one': return tf(tip.dir === 'low' ? (tip.far ? 'tipOneLowFar' : 'tipOneLow') : (tip.far ? 'tipOneHighFar' : 'tipOneHigh'), { note });
    default: return '';
  }
}
const goBtn = $('go-btn');
goBtn.addEventListener('click', () => (run ? (stopRound(), render()) : startRound()));
$('back-listen').addEventListener('click', listenBack);
$('sing-next').addEventListener('click', nextStep);
$('sing-again').addEventListener('click', () => { lastRound = null; startRound(); });
$('sing-bars').addEventListener('click', () => startRound(lastRound && lastRound.hard));

// The phase now: 'listen' (turns: the melody), 'part' (turns: your part alone), 'count', 'sing', or null.
function phaseAt(now) {
  if (!run || !run.round) return null;
  const r = run.round, p = r.plan, k = now - r.t0;
  if (k < 0) return { r, k, phase: 'wait' };
  if (k < p.intro) return { r, k, phase: 'key' };
  if (p.demo !== null && k < (p.partDemo ?? p.countIn)) return { r, k, phase: 'listen' };
  if (p.partDemo !== null && k < p.countIn) return { r, k, phase: 'part' };
  if (k < p.sing) return { r, k, phase: 'count' };
  return { r, k, phase: 'sing' };
}

// --- THE SING SCREEN ---
let cardFor = null;
function renderSing() {
  cardFor = null;
  const s = step(), ex = exOfStep();
  $('sing-title').textContent = `${t('u_' + s.unit)} · ${s.rounds > 1 ? `${tf('roundN', { n: s.round + 1 })}: ` : ''}${t('help_' + s.help)}`;
  $('sing-part').textContent = tf('youSing', { what: t(C.partName(ex.spec)) });
  voiceSelect.value = voice();
  setupCustomSelects();
  showKey(ex);
  render();
}
function keyLabel(ex) {
  if (!ex.mode || ex.mode === 'major') return keyRootName(ex.key, 'maj', solfege());
  return tf('keyMinor', { key: keyRootName(ex.home, 'min', solfege()) });
}
function showKey(ex) {
  // Minor: "minor" in small letters under the key's name, so the row keeps its width.
  const minor = ex.mode && ex.mode !== 'major';
  $('key-name').innerHTML = minor ? `<span>${accidentalHtml(keyRootName(ex.home, 'min', solfege()))}</span><small>${t('minorShort')}</small>` : accidentalHtml(keyLabel(ex));
  const range = shiftRange(ex.spec, voice());
  $('key-down').disabled = !!run || ex.shift <= range.min;
  $('key-up').disabled = !!run || ex.shift >= range.max;
  $('key-group').setAttribute('aria-label', tf('keyAria', { key: prettyName(keyLabel(ex)) }));
}
function moveKey(by) {
  if (run || !session) return;
  const ex = exOfStep(), range = shiftRange(ex.spec, voice());
  const next = Math.max(range.min, Math.min(range.max, ex.shift + by));
  if (next === ex.shift) return;
  settings.shift[voice()] = next;
  save();
  buildExercises();
  lastRound = null;
  renderSing();
  requestDraw();
}
$('key-down').addEventListener('click', () => moveKey(-1));
$('key-up').addEventListener('click', () => moveKey(1));
const voiceSelect = $('voice-select');
voiceSelect.addEventListener('change', () => {
  settings.voice = voiceSelect.value;
  save();
  stopRound();
  if (session) { buildExercises(); lastRound = null; if (step().kind === 'sing') renderSing(); }
  requestDraw();
});

let lastSpoken = '';
function announce(text) { if (text && text !== lastSpoken) { $('sr-status').textContent = text; lastSpoken = text; } }
const last = {};
function setText(id, html) { if (last[id] !== html) { $(id).innerHTML = html; last[id] = html; } }
function render() {
  if (!session || document.body.dataset.screen !== 'sing') return;
  const now = nowS(), ph = phaseAt(now), r = lastRound;
  let main = '', sub = '', msg = false;
  if (run && run.starting) main = t('waiting');
  else if (ph) {
    const beat = ph.r.plan.beat;
    if (ph.phase === 'key' || (ph.phase === 'wait' && ph.r.plan.intro > 0)) { main = t('keyMain'); sub = t('keySub'); }
    else if (ph.phase === 'wait' || ph.phase === 'listen') { main = t('listen'); sub = t(ph.r.plan.partDemo !== null ? 'listenFirst' : 'listenSub'); }
    else if (ph.phase === 'part') { main = t('yourPart'); sub = t('yourPartSub'); }
    else if (ph.phase === 'count') {
      const n = Math.max(0, Math.min(3, Math.floor((ph.k - ph.r.plan.countIn) / beat)));
      main = t('yourTurn');
      sub = `<span class="count">${[1, 2, 3, 4].map((i) => `<i class="${i === n + 1 ? 'on' : ''}">${i}</i>`).join('')}</span>`;
    } else { main = t('sing'); sub = t('help_sub_' + ph.r.help); }
  } else if (r) {
    if (r.result.unscored) { main = t('noMicRound'); sub = micErr ? tf(micErr, { button: t('again') }) : ''; msg = !!micErr; }
    else { main = tf('inTune', { n: r.result.good, total: r.result.total }); sub = tipText(r); }
  } else if (micErr) { main = tf(micErr, { button: t('again') }); msg = true; }
  else { main = t('ready'); sub = t(settings.hearing === 'turns' ? 'readyTurns' : 'readyAlong'); }
  setText('status-main', main);
  setText('status-sub', sub);
  $('sing-status').classList.toggle('msg', msg);
  // Green from 85% in tune, the line a checkpoint uses too.
  $('sing-status').classList.toggle('done', !!(r && !run) && r.result.total > 0 && r.result.good / r.result.total >= C.CHECK_PASS - 1e-9);
  // The buttons: Start / Stop; after a round, Listen back, Again and Next.
  const after = !!(r && !run);
  goBtn.hidden = after;
  goBtn.classList.toggle('on', !!run);
  goBtn.setAttribute('aria-pressed', String(!!run));
  $('go-label').textContent = t(run ? 'stop' : 'start');
  $('after-row').hidden = !after;
  $('back-listen').disabled = !(r && r.take);
  $('sing-bars').hidden = !(after && r.hard);
  if (after && r.hard) setText('sing-bars-text', tf('onlyBars', { a: r.hard.from + 1, b: r.hard.to }));
  $('key-down').disabled = $('key-up').disabled = !!run;
  if (!run && session) showKey(exOfStep());
  voiceSelect.disabled = !!run;
  if (cardFor !== !run) { cardFor = !run; lessonCard.refresh(); }   // the book is there before and after a round
  if (after) announce(main);
}

// --- THE GRAPH ---
const canvas = $('graph-canvas');
const view = createGraphView(canvas);
let low = 55, high = 70, glow = 0;
function readLook() {
  const cs = getComputedStyle(document.body);
  view.setLook({
    glass: isGlass(), wait: parseFloat(cs.getPropertyValue('--note-wait')) || 0,
    text: cs.getPropertyValue('--color-text'), accent: cs.getPropertyValue('--color-tune'), line: cs.getPropertyValue('--color-tune-line'),
    page: cs.getPropertyValue('--bg-page'), font: cs.getPropertyValue('--font-main'),
    keys: { white: cs.getPropertyValue('--key-white'), whiteText: cs.getPropertyValue('--key-white-text'), black: cs.getPropertyValue('--key-black'), blackText: cs.getPropertyValue('--key-black-text') },
  });
}
// While singing (rounds 1 and 2): the stretches in tune so far, and each note once it is over.
function updateLive(r, now) {
  if (now - r.liveAt < 0.1) return;
  r.liveAt = now;
  const pts = smooth(pointsOf(r)), k = now - r.t0 - r.plan.sing;
  r.fill = r.plan.parts.map((p) => (p.t0 <= k ? fillOf(p, pts, tol()) : null));
  r.plan.parts.forEach((p, i) => { if (!r.live[i] && k > p.t1 + LATE + 0.05) r.live[i] = judgePart(p, pts, tol()); });
  // The bloom: a note held in tune for about 2 s.
  const p = r.plan.parts.find((q) => k >= q.t0 && k < q.t1 + 0.2);
  const span = p && r.fill[p.i] && r.fill[p.i][r.fill[p.i].length - 1];
  const held = span && k - span[1] < 0.15 ? span[1] - span[0] : 0;
  r.bloom = held >= BLOOM_HOLD ? 1 : 0;
  if (r.bloom && r.swelled !== p.i && settings.hearing === 'along' && rack) {
    // The chord swells under you (headphones only: on a speaker the microphone would hear it).
    r.swelled = p.i;
    const c = r.ex.chords.find((x) => x.b0 * r.plan.beat <= k && x.b1 * r.plan.beat > k);
    if (c) { const left = c.b1 * r.plan.beat - k; if (left > 0.4) melodyInst().triggerAttackRelease(c.notes.map(midiToFreq), left, Tone.immediate(), 0.22); }
  }
}
const lateFeedback = (r) => C.FEEDBACK_LATE(C.LESSONS[session.lesson].type, r.help);
function targetsOf(r, ph) {
  const showBars = r.result || r.help !== 'ear';
  if (!showBars) return [];
  const late = lateFeedback(r) && !r.result;
  return r.plan.parts.map((p, i) => {
    let state = 'turn';
    const res = r.result ? r.result.results[i] : late ? null : r.live[i];
    if (res) state = res.state === 'in' ? 'in' : res.state === 'close' ? 'close' : 'turn';
    if (ph && ph.phase === 'part') { const k = ph.k - r.plan.partDemo; if (k >= p.t0 && k < p.t1) state = 'sound'; }
    return { m0: p.midi, m1: p.midi, t0: p.t0, t1: p.t1, state, fill: !late && r.fill && r.fill[i] ? r.fill[i] : null };
  });
}
let frameId = 0, lastTime = 0;
function requestDraw() { if (!frameId) { lastTime = performance.now(); frameId = requestAnimationFrame(frame); } }
function frame(nowMs) {
  frameId = 0;
  if (!session || document.body.dataset.screen !== 'sing') return;
  const dt = Math.min(0.1, (nowMs - lastTime) / 1000);
  lastTime = nowMs;
  const now = nowS(), ph = phaseAt(now);
  render();
  const r = ph ? ph.r : lastRound || { plan: roundPlan(exOfStep(), { help: step().help, hearing: settings.hearing }), ex: exOfStep(), help: step().help, t0: 0, result: null, live: [], fill: null };
  if (ph && ph.phase === 'sing') updateLive(ph.r, now);
  const beat = r.plan.beat, D = r.ex.beats * beat, pad = 0.35 * beat;
  let cursor = null;
  if (ph && ph.phase === 'listen') cursor = ph.k - r.plan.demo;
  else if (ph && ph.phase === 'part') cursor = ph.k - r.plan.partDemo;
  else if (ph && ph.phase === 'sing' && ph.k < r.plan.result) cursor = ph.k - r.plan.sing;
  else if (listening && now < listening.end + 0.3) cursor = now - listening.t0;
  else listening = null;
  const refs = [...r.ex.melody, ...r.ex.others.flat()].map((n) => ({ midi: n.midi, t0: n.b0 * beat, t1: n.b1 * beat }));
  const targets = targetsOf(r, ph);
  const all = [...refs.map((x) => x.midi), ...r.ex.part.map((n) => n.midi)];
  const fit = fitView(Math.min(...all), Math.max(...all), { lowest: 33, highest: 95 });
  low += (fit.low - low) * Math.min(1, dt * 6);
  high += (fit.high - high) * Math.min(1, dt * 6);
  const moving = Math.abs(fit.low - low) > 0.01 || Math.abs(fit.high - high) > 0.01;
  glow += ((ph && ph.r.bloom ? 1 : 0) - glow) * Math.min(1, dt * 4);
  const lineOn = !!(ph && ph.phase === 'sing') || !!r.result;
  view.draw({
    trace: lineOn ? trace : { forEach() {} }, start: -pad, end: D + pad, low, high,
    names: laneNames(theoryKey(r.ex), solfege()), cName: solfege() ? 'Do' : 'C', keyPcs: null,
    refs, targets, cursor, traceShift: r.t0 + r.plan.sing, dot: !!(ph && ph.phase === 'sing'),
    chords: r.ex.chords.map((c) => ({ t0: c.b0 * beat, t1: c.b1 * beat, name: c.roman })), glow,
  });
  const metering = showLevel(dt);
  if (run || moving || listening || glow > 0.01 || metering) frameId = requestAnimationFrame(frame);
}
window.addEventListener('resize', () => { measure(); requestDraw(); });
// The graph gives its room to the text and buttons under it: drawn again at its new size.
if (window.ResizeObserver) new ResizeObserver(() => { view.resize(); requestDraw(); }).observe($('graph'));
document.fonts?.ready.then(() => { measure(); requestDraw(); });
function measure() { view.resize(); fitTitle(); }
const titleEl = document.querySelector('.tool-title');
function fitTitle() {
  titleEl.classList.remove('two-lines');
  titleEl.style.removeProperty('font-size');
  let size = parseFloat(getComputedStyle(titleEl).fontSize);
  while (size > 18 && titleEl.scrollWidth > titleEl.clientWidth) titleEl.style.fontSize = `${(size -= 0.5)}px`;
  if (titleEl.scrollWidth <= titleEl.clientWidth) return;
  titleEl.classList.add('two-lines');
  titleEl.style.removeProperty('font-size');
}

// --- THE END OF A LESSON ---
function finishLesson() {
  const s = session, l = C.LESSONS[s.lesson], d = today();
  const share = s.plan.ear ? (s.qTotal ? s.qRight / s.qTotal : 0) : (s.earTotal ? s.earGood / s.earTotal : 0);
  const got = C.starsFor(share);
  let saved = true, skipped = false;
  if (l.type === 'check' && !sectionDone(l)) {
    if (share >= C.CHECK_PASS - 1e-9) { settings.stars = C.checkpointSkip(settings.stars, s.lesson, got); skipped = true; }
    else saved = false;
  } else settings.stars[s.lesson] = Math.max(settings.stars[s.lesson], got);
  if (saved) { settings.streak = recordDay(settings.streak, d); settings.goal = addToGoal(settings.goal, d); }
  save();
  stopMic();
  // scored: something was heard (a sung lesson without a microphone counts, but earns no stars to show)
  s.result = { got, share, saved, skipped, scored: !!(s.plan.ear || s.earTotal), next: C.nextLesson(settings.stars) };
  showScreen('done');
  renderDone();
  if (saved && s.result.scored && got >= 2) burst();
}
function renderDone() {
  const s = session, r = s.result, l = C.LESSONS[s.lesson], d = today();
  $('done-stars').hidden = !r.saved || !r.scored;
  $('done-stars').innerHTML = starsHtml(r.got);
  $('done-stars').setAttribute('aria-label', tf('starsAria', { s: r.got }));
  $('done-title').textContent = !r.saved ? t('checkNotYet') : r.skipped ? t('skipDone') : l.type === 'check' ? t('sectionDone') : l.type === 'mix' ? t('unitDone') : t('lessonDone');
  const pct = Math.round(r.share * 100);
  $('done-text').textContent = !r.saved ? (s.plan.ear ? tf('checkNeedQ', { r: s.qRight, n: s.qTotal }) : tf('checkNeed', { p: pct })) : s.plan.ear ? tf('firstTry', { r: s.qRight, n: s.qTotal }) : s.earTotal ? tf('byEar', { p: pct }) : t('noMicDone');
  $('done-streak').innerHTML = `${icon('flame', 'flame')}<span>${tf('dayN', { n: streakNow(settings.streak, d) })}</span>`;
  const g = goalToday(settings.goal, d);
  $('done-goal').innerHTML = `<span class="goal-ticks" aria-hidden="true">${goalTicks(g, settings.goalSize)}</span><span>${g >= settings.goalSize ? t('goalReached') : tf('goalOf', { n: g, g: settings.goalSize })}</span>`;
  $('done-stats').hidden = !r.saved;
  $('done-main').hidden = r.saved && (r.next === s.lesson || allDone(settings.stars));
  $('done-main').textContent = t('continue');
  finishButtons($('done-main'), $('done-again'), r.saved && r.scored && r.got === 1);   // one star: Again is the bright button
  document.querySelector('.done-actions > .btn:not([hidden])').focus();
}
$('done-main').addEventListener('click', () => openLesson(session.result.next));
$('done-again').addEventListener('click', () => openLesson(session.lesson, true));
$('done-back').addEventListener('click', goHome);
function burst(count = 22) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = $('burst');
  box.innerHTML = '';
  const colors = ['var(--color-star)', 'var(--color-left)', 'var(--color-right)'];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.3, dd = 70 + Math.random() * 90;
    const sp = document.createElement('span');
    sp.style.setProperty('--dx', `${Math.cos(a) * dd}px`);
    sp.style.setProperty('--dy', `${Math.sin(a) * dd}px`);
    sp.style.setProperty('--c', colors[i % 3]);
    box.appendChild(sp);
  }
  setTimeout(() => { box.innerHTML = ''; }, 1500);
}
function showLoading(on, failed = false) {
  for (const id of ['quiz-loading', 'learn-loading']) { $(id).hidden = !on && !failed; $(id).textContent = t(failed ? 'loadFailed' : 'loading'); }
}

// --- SETTINGS, ABOUT AND PATREON WINDOWS ---
const settingsModal = $('settings-modal'), aboutModal = $('about-modal'), supportModal = $('support-modal');
// The card of the unit a question or a round is about, one tap away; not in a checkpoint (a test) nor while a round runs.
const lessonCard = createLessonCard({
  tops: ['quiz', 'sing'].map((id) => document.querySelector(`#${id} .quiz-top`)), t, icon, stop: silence,
  place: () => (document.body.dataset.screen === 'quiz' ? (step().answered ? $('quiz-next') : $('hear-btn')) : lastRound ? $('sing-next') : goBtn),
  content: () => {
    const l = session && !run ? C.LESSONS[session.lesson] : null, s = l && l.type !== 'check' ? step() : null;
    if (!s || s.kind === 'learn') return null;
    const units = C.SECTIONS[l.section].units, u = units.find((x) => x.id === (s.unit || s.qs?.unit)) || units[l.unit];
    return u && {
      title: t('u_' + u.id), text: t('u_' + u.id + '_t'),
      demos: C.learnDemos(u, voice()).map((d) => ({ label: t('demo_' + d.label), play: () => withSound(() => { silence(); startQueue(eventSounds(d.events), nowS() + 0.1); }) })),
    };
  },
});
const modals = createModalManager({
  modals: [settingsModal, aboutModal, supportModal, lessonCard.modal],
  escapeAction: (m) => (m === supportModal && support.locked() ? 'ignore' : 'hide'),
  onHidden: (wasOpen) => { lessonCard.closed(wasOpen); $('reset-ask').hidden = $('reset-done').hidden = true; $('reset-btn').hidden = false; },
});
lessonCard.connect(modals);
closeOnBackdrop(modals);
document.querySelectorAll('.modal-header .close-btn').forEach((b) => b.addEventListener('click', () => modals.hideAll()));
const support = createSupportPrompt({ dialog: supportModal, modals, t, isBusy: () => !!run || !!session });
$('settings-btn').addEventListener('click', (e) => { modals.open(settingsModal, e.currentTarget); requestLevel(); });
$('about-btn').addEventListener('click', (e) => modals.open(aboutModal, e.currentTarget));

const themeSelect = $('theme-select'), langSelect = $('lang-select');
themeSelect.innerHTML = THEMES.map(([value, key]) => `<option value="${value}" data-i18n="${key}"></option>`).join('');
langSelect.innerHTML = LANGUAGES.map((l) => `<option value="${l}">${LANGUAGE_NAMES[l]}</option>`).join('');
function setTheme(theme) { settings.theme = theme; applyTheme(theme); readLook(); measure(); requestDraw(); }
themeSelect.addEventListener('change', () => { setTheme(themeSelect.value); save(); saveLook({ theme: settings.theme }); });
langSelect.addEventListener('change', () => { settings.lang = langSelect.value; applyLanguage(); save(); saveLook({ lang: settings.lang }); });
watchLook((look) => {
  if (look.theme !== settings.theme) { themeSelect.value = look.theme; setTheme(look.theme); setupCustomSelects(); }
  if (look.lang !== settings.lang) { settings.lang = langSelect.value = look.lang; applyLanguage(); }
});
const segChoice = (id, key, apply) => [...$(id).children].forEach((b) => b.addEventListener('click', () => { apply(b.dataset[key]); save(); showChoices(); render(); requestDraw(); }));
$('sound-select').addEventListener('change', (e) => { settings.melodySound = e.target.value; save(); });
const showNames = (v) => { settings.solfege = v === 'solfege'; if (session && step().kind === 'sing') showKey(exOfStep()); };
segChoice('names-seg', 'names', (v) => { showNames(v); saveLook({ names: v }); });
watchNames((v) => { showNames(v); showChoices(); render(); requestDraw(); });
segChoice('hear-seg', 'hear', (v) => { settings.hearing = v; stopRound(); lastRound = null; });
const onOff = (id, flip) => $(id).addEventListener('click', () => { flip(); save(); showChoices(); render(); requestDraw(); });
onOff('chords-switch', () => { settings.chords = !settings.chords; });
segChoice('speed-seg', 'speed', (v) => { settings.speed = v; if (session) { stopRound(); buildExercises(); lastRound = null; render(); requestDraw(); } });
segChoice('tol-seg', 'tol', (v) => { settings.precise = v === 'precise'; });
onOff('chime-switch', () => { settings.chime = !settings.chime; if (settings.chime) chime(true); });
segChoice('sens-seg', 'sens', (v) => { settings.sens = v; });
$('goal-seg').innerHTML = GOALS.map((g) => `<button type="button" data-goal="${g}">${g}</button>`).join('');
segChoice('goal-seg', 'goal', (v) => { settings.goalSize = Number(v); renderCourse(); });
function showChoices() {
  const press = (id, key, value) => [...$(id).children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[key] === value)));
  $('sound-select').value = settings.melodySound;
  press('names-seg', 'names', solfege() ? 'solfege' : 'letters');
  press('hear-seg', 'hear', settings.hearing || '');
  $('hear-note').hidden = !!settings.hearing;
  if (settings.hearing) $('hear-seg').removeAttribute('aria-describedby'); else $('hear-seg').setAttribute('aria-describedby', 'hear-note');
  $('chords-switch').setAttribute('aria-checked', String(!!settings.chords));
  press('speed-seg', 'speed', settings.speed);
  press('tol-seg', 'tol', settings.precise ? 'precise' : 'normal');
  $('chime-switch').setAttribute('aria-checked', String(!!settings.chime));
  press('sens-seg', 'sens', settings.sens);
  press('goal-seg', 'goal', String(settings.goalSize));
  $('level').style.setProperty('--mark', `${levelPercent(SENSITIVITY[settings.sens])}%`);
}
guardStartOver();
$('reset-btn').addEventListener('click', () => { $('reset-ask').hidden = false; $('reset-btn').hidden = true; $('reset-done').hidden = true; $('reset-no').focus(); });
$('reset-no').addEventListener('click', () => { $('reset-ask').hidden = true; $('reset-btn').hidden = false; $('reset-btn').focus(); });
$('reset-yes').addEventListener('click', () => {
  settings.stars = C.LESSONS.map(() => 0);
  settings.streak = { last: null, count: 0, rest: null };
  settings.goal = { day: null, done: 0 };
  parked = null;
  save();
  $('reset-ask').hidden = true;
  $('reset-btn').hidden = false;
  $('reset-done').hidden = false;
  $('reset-btn').focus();
  if (!session) renderCourse();
});
const levelPercent = (db) => Math.max(0, Math.min(100, (db + 70) / 60 * 100));
let shownLevel = 0, levelFrame = 0;
function showLevel(dt) {
  if (modals.current() !== settingsModal) return false;
  const target = listener ? levelPercent(levelDb(rms)) : 0;
  shownLevel += (target - shownLevel) * Math.min(1, dt * (target > shownLevel ? 20 : 6));
  $('level').style.setProperty('--level', `${shownLevel.toFixed(1)}%`);
  return !!listener || shownLevel > 0.5;
}
function requestLevel() {
  if (levelFrame) return;
  let lt = performance.now();
  const loop = (ms) => { levelFrame = 0; const go = showLevel(Math.min(0.1, (ms - lt) / 1000)); lt = ms; if (go || modals.current() === settingsModal) levelFrame = requestAnimationFrame(loop); };
  levelFrame = requestAnimationFrame(loop);
}

function fillLists() {
  voiceSelect.innerHTML = VOICE_ORDER.map((v) => `<option value="${v}">${t('voice_' + v)}</option>`).join('');
  voiceSelect.value = voice();
}
function applyLanguage() {
  i18n.apply();
  fillLists();
  showChoices();
  fitTitle();
  if (!session) renderCourse();
  else if (document.body.dataset.screen === 'learn') renderLearn();
  else if (document.body.dataset.screen === 'quiz') renderQuiz();
  else if (document.body.dataset.screen === 'sing') renderSing();
  else if (document.body.dataset.screen === 'done') renderDone();
  if (document.body.dataset.screen === 'setup') renderSetup();
  for (const k in last) delete last[k];
  setupCustomSelects();
  requestDraw();
}

// --- KEYBOARD: Space starts and stops a round (or starts it again), numbers answer, Enter continues, Escape stops a round, then goes back ---
let spaceHandled = false;
document.addEventListener('keydown', (e) => {
  if (modals.current() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Enter' && e.repeat) { e.preventDefault(); return; }   // a held Enter never skips a page
  const el = document.activeElement;
  if (el && el.closest && el.closest('.custom-select, .seg')) return;
  const screen = document.body.dataset.screen;
  if (e.key === '?' && (screen === 'quiz' || screen === 'sing')) { if (lessonCard.open()) e.preventDefault(); return; }
  if (e.key === 'Escape' && screen !== 'course') { e.preventDefault(); if (run) { stopRound(); render(); } else goHome(); return; }
  if (e.key === ' ' && (screen === 'sing' || screen === 'quiz') && spaceIsFor($(screen === 'sing' ? 'go-btn' : 'hear-btn'))) return;
  if (e.key === ' ' && screen === 'sing') {
    e.preventDefault();
    spaceHandled = true;
    if (!e.repeat) { if (run) { stopRound(); render(); } else { lastRound = null; startRound(); } }
  } else if (e.key === ' ' && screen === 'quiz') { e.preventDefault(); spaceHandled = true; if (!e.repeat) playQuestion(); }
  else if (e.key === 'Enter' && screen === 'done' && !(el && el.matches && el.matches('button, a'))) { e.preventDefault(); pressFinish(document.querySelector('.done-actions')); }
  else if (e.key === 'Enter' && !(el && el.matches && el.matches('button, a'))) {
    const next = { learn: 'learn-go', quiz: step && session && step().answered ? 'quiz-next' : null, sing: lastRound && !run ? 'sing-next' : null, course: 'course-next' }[screen];
    if (next && !$(next).hidden) { e.preventDefault(); $(next).click(); }
  } else if (screen === 'quiz' && /^[1-9]$/.test(e.key) && session && (!step().answered || canReplay(step().q))) {
    const b = $('answers').children[answerIndex(choiceNames(step().q), e.key, DIGITS)];
    if (b) b.click();
  }
});
document.addEventListener('keyup', (e) => { if (e.key === ' ' && spaceHandled) { e.preventDefault(); spaceHandled = false; } });

// --- START ---
applyTheme(settings.theme);
themeSelect.value = settings.theme;
langSelect.value = settings.lang;
readLook();
showScreen('course');
startGlass();
applyLanguage();
measure();
loadRack().catch(() => {});
registerHubWorker('../');
