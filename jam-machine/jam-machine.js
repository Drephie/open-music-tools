/* jam-machine/jam-machine.js: the Jam Machine's screen (spec: specs/jam-machine.md).
 * The rules are in ./jam.js, the styles in ./styles.js, the sound in ./band.js.
 * This file: the style menu, the key (− and + transpose the song), sections
 * (Verse, Chorus...), the chords (tap to change, right-click to lock, hold and
 * drag to move), New chords, Play, Advanced (the key and mode for New chords,
 * bars, speed), Sounds (chord sound, drum kit, parts), Copy, Save and Open
 * (.omt files), settings, windows and keyboard shortcuts.
 * The chords are never stored on the site: only settings are.
 */
import { startAudio, createRack, INSTRUMENTS } from '../shared/sound.js';
import { clampBpm, createTapTempo, tempoMarking } from '../shared/transport.js';
import { LANGUAGES, mergeStrings, createI18n } from '../shared/ui/i18n.js';
import { HUB_STRINGS } from '../shared/ui/strings.js';
import { setupCustomSelects } from '../shared/ui/select.js';
import { createModalManager } from '../shared/ui/modal.js';
import { accidentalHtml, prettyName } from '../shared/ui/accidentals.js';
import { THEMES, LANGUAGE_NAMES, PATREON_URL, DESIGNER_URL, REPO_URL, loadSettings, saveSettings, applyTheme, atLimit, aboutAndHelp, closeOnBackdrop, createSupportPrompt, loadLook, saveLook, watchLook, hubNames, watchNames, showProblem, hideProblem, soundLine, goHome } from '../shared/ui/page.js';
import { registerHubWorker } from '../shared/offline.js';
import { startGlass } from '../shared/ui/glass.js';
import { pageSound } from '../shared/audio-session.js';
import { STYLES, STYLE_IDS, METERS, METER_IDS, MAX_BEATS, chordBeats, styleMeter, MAX_BARS, MAX_SECTIONS, SECTION_TYPES, chordLabel, chordNotes, keyName, randomKey, newProgression, nextChord, suggestions, changeMode, moveChord, sameChord, toFile, fromFile, nextSectionType, sectionNumbers, duplicateSection, moveSection } from './jam.js';
import { createBand } from './band.js';
import { JAM_STRINGS } from './strings.js';

const $ = (id) => document.getElementById(id);
const SETTINGS_KEY = 'jam-machine.settings.v1';
const PARTS = ['chords', 'drums', 'bass'];
const PART_KEYS = { chords: 'partChords', drums: 'partDrums', bass: 'partBass' };
const INST_KEYS = { piano: 'instPiano', epiano: 'instEpiano', esynth: 'instEsynth', pad: 'instPad', organ: 'instOrgan', harp: 'instHarp', dreamy: 'instDreamy' };

pageSound({ isPlaying: () => wantPlay, stop: () => { if (wantPlay) stop(); if (rack) rack.silence(); } });

// --- SETTINGS (never the chords: those are people's work, kept only in a saved file) ---
function readSettings() {
  const s = loadSettings(SETTINGS_KEY);
  const parts = {};
  for (const p of PARTS) {
    const x = s.parts && s.parts[p];
    parts[p] = { on: x && typeof x.on === 'boolean' ? x.on : true, vol: x && Number.isInteger(x.vol) && x.vol >= 0 && x.vol <= 100 ? x.vol : 80 };
  }
  return {
    style: STYLE_IDS.includes(s.style) ? s.style : 'pop',
    instrument: INSTRUMENTS.includes(s.instrument) ? s.instrument : 'piano',
    kit: ['acoustic', 'synth'].includes(s.kit) ? s.kit : 'acoustic',
    parts,
    countIn: s.countIn === true,
    advOpen: s.advOpen === true,
    solfege: typeof s.solfege === 'boolean' ? s.solfege : null,   // null: follows the language
  };
}
const settings = readSettings();
Object.assign(settings, loadLook(loadSettings(SETTINGS_KEY)));   // theme and language: the hub's one choice
const save = () => saveSettings(SETTINGS_KEY, { style: settings.style, instrument: settings.instrument, kit: settings.kit, parts: settings.parts, countIn: settings.countIn, advOpen: settings.advOpen, solfege: settings.solfege });
if (hubNames()) settings.solfege = hubNames() === 'solfege';   // one choice for every tool
const solfege = () => (settings.solfege === null ? settings.lang !== 'en' : settings.solfege);

const i18n = createI18n({
  strings: mergeStrings(HUB_STRINGS, JAM_STRINGS),
  getLang: () => settings.lang,
  vars: { patreon: PATREON_URL, instagram: DESIGNER_URL, repo: REPO_URL },
});
const { t, tf } = i18n;

// --- THE JAM (in memory only): a song of sections, each with its chords ---
// newKey: the key and mode New chords uses (null = random).
const jam = { style: settings.style, key: null, newKey: { tonic: null, mode: null }, bpm: STYLES[settings.style].bpm, meter: styleMeter(settings.style), sections: [], cur: 0 };
jam.key = randomKey(jam.style);
jam.sections = [{ type: 'verse', chords: newProgression({ style: jam.style, key: jam.key, length: STYLES[jam.style].bars }) }];
const section = () => jam.sections[jam.cur];
const chords = () => section().chords;
const setChords = (list) => { section().chords = list; };
const songChords = () => jam.sections.flatMap((x) => x.chords);
const sectionName = (i) => { const n = sectionNumbers(jam.sections)[i]; return t('sec_' + jam.sections[i].type) + (n ? ' ' + n : ''); };

const label = (c) => chordLabel(c, jam.key, solfege());
const plainName = (c) => { const l = label(c); return prettyName(l.root) + (solfege() && l.suffix ? ' ' : '') + l.suffix; };
// The chord's note big, its kind smaller after it (Am7: A, then m7).
const nameHtml = (c) => { const l = label(c); return `<span class="root">${accidentalHtml(l.root)}</span>` + (l.suffix ? `<span class="sfx">${l.suffix.replace('♭', accidentalHtml('b'))}</span>` : ''); };
const numeral = (c) => label(c).numeral.replace(/^b/, '♭').replace(/^#/, '♯');
const beatsText = (n) => (n === 1 ? t('beat1') : tf('beatsN', { n }));
const keyTitle = () => tf('keyTitle', { key: prettyName(keyName(jam.key, solfege())), mode: t(jam.key.mode === 'maj' ? 'modeMaj' : 'modeMin') });

// --- SOUND ---
let rack = null, rackLoading = null, band = null;
const sound = soundLine($('loading'), t), playBtn = $('play-btn'), countEl = playBtn.querySelector('.count');
function loadRack() {
  if (!rackLoading) {
    rackLoading = createRack()
      .then((r) => { rack = r; band = createBand(rack); band.setVolumes(settings.parts); sound.done(); })
      .catch(() => { rackLoading = null; sound.failed(); });
  }
  return rackLoading;
}
const unlockAudio = () => { if (window.Tone && Tone.context.state !== 'running') startAudio(); };
['pointerup', 'touchend', 'click', 'keydown'].forEach((ev) => window.addEventListener(ev, unlockAudio, true));

let wantPlay = false, playingBar = -1;
const isPlaying = () => !!band && band.playing();
function setPlayBtn(on) {
  playBtn.classList.toggle('busy', on);
  playBtn.querySelector('use').setAttribute('href', on ? '#i-stop' : '#i-play');
  playBtn.querySelector('.play-label').textContent = t(on ? 'stop' : 'play');
  fitActions();
}
async function play() {
  wantPlay = true;
  keepStop(8000);
  litRow = -1;
  setPlayBtn(true);
  const ready = Tone.context.state === 'running' ? null : startAudio();
  if (ready) await ready;
  if (!rack) {
    sound.asked();
    await loadRack();
    if (!rack) { wantPlay = false; setPlayBtn(false); return; }
  }
  if (!wantPlay) return;
  band.start({
    chords: songChords, key: () => jam.key, style: () => jam.style, meter: () => jam.meter, bpm: () => jam.bpm,
    instrument: () => settings.instrument, kit: () => settings.kit, parts: () => settings.parts, countIn: () => settings.countIn,
    onCount: (n) => { countEl.textContent = n; },
    onChord: (i) => { countEl.textContent = ''; playingBar = i; lightBars(0); renderSections(); followBars(); },
    onBeat: (b, i) => { playingBar = i; lightBars(b); },
  });
  keepScreenAwake(true);
}
function stop() {
  wantPlay = false;
  if (band) band.stop();
  countEl.textContent = '';
  playingBar = -1;
  setPlayBtn(false);
  lightBars(-1);
  renderSections();
  keepScreenAwake(false);
}
const togglePlay = () => (wantPlay ? stop() : play());

let wakeLock = null;
async function keepScreenAwake(on) {
  try {
    if (on && !wakeLock && 'wakeLock' in navigator) {
      const lock = await navigator.wakeLock.request('screen');
      if (!wantPlay) { lock.release(); return; }
      wakeLock = lock;
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } else if (!on && wakeLock) {
      const lock = wakeLock;
      wakeLock = null;
      await lock.release();
    }
  } catch { wakeLock = null; }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && wantPlay) keepScreenAwake(true); });

// --- SCREEN ---
const styleSelect = $('style-select'), barsEl = $('bars'), advEl = $('advanced'), advBtn = $('adv-btn'), sectionsEl = $('sections');
function renderStyles() {
  styleSelect.innerHTML = STYLE_IDS.map((id) => `<option value="${id}">${t('style_' + id)}</option>`).join('');
  styleSelect.value = jam.style;
}
styleSelect.addEventListener('change', () => setStyle(styleSelect.value));

function renderHead() {
  checkUnsaved();
  $('key-title').innerHTML = tf('keyTitle', { key: accidentalHtml(keyName(jam.key, solfege())), mode: t(jam.key.mode === 'maj' ? 'modeMaj' : 'modeMin') });
  $('key-meta').textContent = tf('keyMeta', { bpm: jam.bpm });
  fitNames();
  advBtn.setAttribute('aria-label', `${tf('keyMeta', { bpm: jam.bpm })}. ${t('advanced')}`);
}

const keySelect = $('key-select'), modeSeg = $('mode-seg');
function renderAdvanced() {
  advEl.hidden = !settings.advOpen;
  document.querySelector('.jm').classList.toggle('adv-open', settings.advOpen);
  advBtn.setAttribute('aria-expanded', String(settings.advOpen));
  const opts = [`<option value="random">${t('random')}</option>`];
  for (let tonic = 0; tonic < 12; tonic++) opts.push(`<option value="${tonic}">${prettyName(keyName({ tonic, mode: jam.newKey.mode || jam.key.mode }, solfege()))}</option>`);
  keySelect.innerHTML = opts.join('');
  keySelect.value = jam.newKey.tonic === null ? 'random' : String(jam.newKey.tonic);
  const mode = jam.newKey.mode || 'random';
  [...modeSeg.children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
  $('bars-num').textContent = chords().length;
  $('divide-btn').hidden = jam.sections.length > 1;
  [...$('meter-seg').children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.meter === jam.meter)));
  renderSpeed();
}
function renderSpeed() {
  liveUpdate();
  $('bpm').textContent = jam.bpm;
  atLimit($('slower'), clampBpm(jam.bpm - 1) === jam.bpm);
  atLimit($('faster'), clampBpm(jam.bpm + 1) === jam.bpm);
  $('tempo-word').textContent = 'BPM · ' + tempoMarking(jam.bpm);
  renderHead();
}

function renderBars() {
  barsEl.innerHTML = '';
  barsEl.classList.toggle('many', chords().length > 4);
  barsEl.classList.toggle('few', chords().length <= 4);
  // One column per beat: four bars a row on computers, two on phones (so a short chord still looks short).
  const cols = METERS[jam.meter].beats * (matchMedia('(min-width: 900px)').matches ? 4 : 2);
  barsEl.style.setProperty('--cols', cols);
  chords().forEach((c, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'bar' + (c.lock ? ' locked' : '');
    b.dataset.i = i;
    const name = plainName(c);
    b.innerHTML = `<span class="bar-top"><span class="bar-num" aria-hidden="true">${i + 1}</span>${c.lock ? '<svg class="bar-lock" aria-hidden="true"><use href="#i-lock"/></svg>' : ''}</span><span class="bar-name">${nameHtml(c)}</span><span class="bar-deg">${numeral(c)}</span><span class="beats" aria-hidden="true">${'<i></i>'.repeat(chordBeats(c, jam.meter))}</span>`;
    const nb = chordBeats(c, jam.meter);
    b.style.setProperty('--span', Math.min(nb, cols));
    b.classList.toggle('narrow', nb < METERS[jam.meter].beats);   // shorter than a bar
    b.classList.toggle('short', nb < 3);
    b.setAttribute('aria-label', tf('barAria', { n: i + 1, name }) + ` (${numeral(c)}), ${beatsText(nb)}` + (c.lock ? ', ' + t('lockedAria') : ''));
    barsEl.appendChild(b);
  });
  $('add-bar').hidden = chords().length >= MAX_BARS;
  atLimit($('fewer-bars'), chords().length <= 1);
  atLimit($('more-bars'), chords().length >= MAX_BARS);
  // Whole bars? If the chords leave a bar short, the beat drifts each time it loops: say so and mark the gap.
  const per = METERS[jam.meter].beats, total = chords().reduce((n, c) => n + chordBeats(c, jam.meter), 0);
  const missing = (per - (total % per)) % per;
  $('bar-warn').hidden = !missing;
  document.querySelector('.jm').classList.toggle('warn', !!missing);
  $('bar-warn-text').textContent = missing === 1 ? t('shortBar1') : missing ? tf('shortBar', { beats: beatsText(missing) }) : '';
  const lastBar = barsEl.lastElementChild;
  if (missing && lastBar) { lastBar.classList.add('short-bar'); lastBar.style.setProperty('--missing', missing); }
  $('bars-num').textContent = chords().length;
  checkUnsaved();
  lightBars(isPlaying() ? lastBeat : -1);
  fitNames();
  liveUpdate();
}
// While it plays, every change is heard at once (band.update), not when the chord or bar ends.
function liveUpdate() { if (isPlaying()) band.update(); }

// --- SECTIONS: a row of names; tap one to see its chords, tap it again for its window ---
// The bar playing, as a section and a bar in it.
function playingAt() {
  if (playingBar < 0) return null;
  let i = playingBar;
  for (let k = 0; k < jam.sections.length; k++) {
    if (i < jam.sections[k].chords.length) return { section: k, bar: i };
    i -= jam.sections[k].chords.length;
  }
  return null;
}
function renderSections() {
  checkUnsaved();
  sectionsEl.hidden = jam.sections.length < 2;
  if (sectionsEl.hidden) return;
  const at = isPlaying() ? playingAt() : null;
  sectionsEl.innerHTML = '';
  jam.sections.forEach((x, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sec' + (at && at.section === i ? ' playing' : '');
    b.dataset.i = i;
    b.textContent = sectionName(i);
    b.setAttribute('aria-pressed', String(i === jam.cur));
    if (at && at.section === i) b.setAttribute('aria-description', t('secPlaying'));
    sectionsEl.appendChild(b);
  });
  if (jam.sections.length < MAX_SECTIONS) {
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'sec add-sec';
    add.setAttribute('aria-label', t('addSection'));
    add.innerHTML = '<svg aria-hidden="true"><use href="#i-plus"/></svg>';
    add.addEventListener('click', () => addSection());
    sectionsEl.appendChild(add);
  }
}
function addSection(type = nextSectionType(section().type)) {
  const length = STYLES[jam.style].bars === 12 ? 12 : 4;
  jam.sections.splice(jam.cur + 1, 0, { type, chords: newProgression({ style: jam.style, key: jam.key, length }) });
  jam.cur++;
  renderAll();
}
$('divide-btn').addEventListener('click', () => addSection());

const sectionModal = $('section-modal'), typeList = $('type-list');
function renderSectionModal() {
  $('section-title').textContent = sectionName(jam.cur);
  const keep = keepChoice(typeList);
  typeList.innerHTML = '';
  for (const type of SECTION_TYPES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'choice';
    b.innerHTML = `<b></b>`;
    b.querySelector('b').textContent = t('sec_' + type);
    b.setAttribute('aria-pressed', String(section().type === type));
    b.addEventListener('click', () => { section().type = type; renderSectionModal(); renderSections(); });
    typeList.appendChild(b);
  }
  keep();
  $('earlier-btn').disabled = jam.cur === 0;
  $('later-btn').disabled = jam.cur === jam.sections.length - 1;
  $('dup-btn').disabled = jam.sections.length >= MAX_SECTIONS;
}
function openSection(opener) { renderSectionModal(); modals.open(sectionModal, opener); }
$('dup-btn').addEventListener('click', () => { jam.sections = duplicateSection(jam.sections, jam.cur); jam.cur++; renderAll(); modals.hideAll(); });
$('del-btn').addEventListener('click', () => {
  jam.sections.splice(jam.cur, 1);
  jam.cur = Math.min(jam.cur, jam.sections.length - 1);
  renderAll();
  modals.hideAll();
  offerUndo(t('sectionDeleted'));
});
const moveSec = (by) => { const to = jam.cur + by; jam.sections = moveSection(jam.sections, jam.cur, by); jam.cur = Math.max(0, Math.min(jam.sections.length - 1, to)); renderSectionModal(); renderSections(); };
$('earlier-btn').addEventListener('click', () => moveSec(-1));
$('later-btn').addEventListener('click', () => moveSec(1));
// The action row stacks when a button's icon or words would reach its edges.
function fitActions() {
  const row = document.querySelector('.actions');
  row.classList.remove('stacked');
  const crowded = (b) => {
    const r = b.getBoundingClientRect(), cs = getComputedStyle(b);
    const left = r.left + parseFloat(cs.paddingLeft) - 1, right = r.right - parseFloat(cs.paddingRight) + 1;
    return [...b.querySelectorAll('svg, span')].some((e) => { const q = e.getBoundingClientRect(); return q.width && (q.left < left || q.right > right); });
  };
  if ([...row.querySelectorAll('.btn')].some((b) => b.offsetParent && crowded(b))) row.classList.add('stacked');
}
// A chord name that doesn't fit its box gets smaller (Dmaj7 in a wide theme font).
function fitNames() {
  fitActions();
  shapeBeats();
  // Measured from the parts themselves: a centred overflow spills both ways, which scrollWidth can't see.
  const tooBig = (el) => {
    const kids = [...el.children].filter((k) => k.getBoundingClientRect().width);
    if (!kids.length || el === $('key-title')) return el.scrollWidth > el.clientWidth + 1;
    const r = kids.map((k) => k.getBoundingClientRect()), stacked = getComputedStyle(el).flexDirection === 'column';
    const w = stacked ? Math.max(...r.map((q) => q.width)) : r.reduce((n, q) => n + q.width, 0);
    const h = stacked ? r.reduce((n, q) => n + q.height, 0) : Math.max(...r.map((q) => q.height));
    return w > el.clientWidth + 0.5 || h > el.clientHeight + 0.5;
  };
  [...barsEl.querySelectorAll('.bar-name'), $('key-title')].forEach((el) => {
    el.style.fontSize = '';
    for (let size = parseFloat(getComputedStyle(el).fontSize); tooBig(el) && size > 11; ) {
      size *= 0.92;
      el.style.fontSize = size + 'px';
    }
  });
}
window.addEventListener('resize', fitNames);
matchMedia('(min-width: 900px)').addEventListener('change', () => renderBars());

// In a theme with fully round boxes (Soft Pink: circles and pills) the four beat
// lines follow the curve of the box's bottom instead of a straight line that
// the round edge would cut off. Other themes keep the straight lines.
const SVG_NS = 'http://www.w3.org/2000/svg';
function shapeBeats() {
  barsEl.querySelectorAll('.bar').forEach((bar) => {
    const beats = bar.querySelector('.beats');
    if (!beats.dataset.n) beats.dataset.n = beats.children.length;
    const n = +beats.dataset.n;
    const w = bar.clientWidth, h = bar.clientHeight;
    const R = Math.min(parseFloat(getComputedStyle(bar).borderBottomLeftRadius) || 0, w / 2, h / 2);
    const round = R >= Math.min(w, h) / 2 - 1 && !bar.classList.contains('narrow');   // short chords keep straight lines under the name
    if (!round) {
      if (beats.classList.contains('arc')) { beats.classList.remove('arc'); beats.innerHTML = '<i></i>'.repeat(+beats.dataset.n); }
      return;
    }
    // The beat lines' own strip (they never cover anything else): the round box's bottom curve, drawn
    // inside that strip: an arc on the left, a straight part (pills), an arc on the right.
    const br = bar.getBoundingClientRect(), sr = beats.getBoundingClientRect();
    const sx = sr.left - br.left - bar.clientLeft, sy = sr.top - br.top - bar.clientTop, sh = sr.height;
    const cy = h - R, ri = Math.min(R - 6, sy + sh - 3 - cy);
    const a = Math.min((50 * Math.PI) / 180, Math.acos(Math.max(-1, Math.min(1, 1 - (sh - 5) / ri))));
    const pt = (cx, ang) => `${(cx + ri * Math.cos(ang)).toFixed(2)} ${(cy + ri * Math.sin(ang)).toFixed(2)}`;
    const d = `M${pt(R, Math.PI / 2 + a)} A${ri} ${ri} 0 0 0 ${pt(R, Math.PI / 2)} L${pt(w - R, Math.PI / 2)} A${ri} ${ri} 0 0 0 ${pt(w - R, Math.PI / 2 - a)}`;
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', `${sx} ${sy} ${sr.width} ${sh}`);
    beats.classList.add('arc');
    beats.replaceChildren(svg);
    const probe = document.createElementNS(SVG_NS, 'path');
    probe.setAttribute('d', d);
    svg.appendChild(probe);
    const len = probe.getTotalLength(), q = len / n, gap = Math.min(9, q * 0.3);   // round line ends add 2 px each side
    probe.remove();
    for (let k = 0; k < n; k++) {
      const p = document.createElementNS(SVG_NS, 'path');
      p.setAttribute('d', d);
      p.setAttribute('stroke-dasharray', `${q - gap} ${len}`);
      p.setAttribute('stroke-dashoffset', String(-(k * q + gap / 2)));
      svg.appendChild(p);
    }
  });
  lightBars(isPlaying() ? lastBeat : -1);
}
// Fit again once a theme's font has loaded (it can be wider than the stand-in) or the boxes change size.
if (document.fonts) { document.fonts.ready.then(fitNames); document.fonts.addEventListener('loadingdone', fitNames); }
let fitWidth = 0;
if (window.ResizeObserver) new ResizeObserver(() => { if (barsEl.clientWidth !== fitWidth) { fitWidth = barsEl.clientWidth; fitNames(); } }).observe(barsEl);
// The bar playing is filled; its beat lines light up one by one.
let lastBeat = -1;
function lightBars(beat) {
  lastBeat = beat;
  const at = beat >= 0 ? playingAt() : null;
  [...barsEl.children].forEach((b, i) => {
    const on = !!at && at.section === jam.cur && i === at.bar;
    b.classList.toggle('on', on);
    if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    b.querySelectorAll('.beats > i, .beats path').forEach((d, j) => d.classList.toggle('lit', on && j <= beat));
  });
}

// --- THE PAGE FOLLOWS THE CHORDS (phones) ---
// When another row of bars starts and it or the next one is off screen, the page scrolls to it.
// Stop never leaves the screen for 8 s after Play, nor after a person has scrolled to where it shows;
// the page keeps still under a finger, for 4 s after it, and while a window or a list is open.
const followHere = matchMedia('(pointer: coarse) and (max-width: 899px), (pointer: coarse) and (max-height: 500px)');
const lessMotion = matchMedia('(prefers-reduced-motion: reduce)');
let stopKeptUntil = 0, litRow = -1;
let fingers = 0, lastHand = -Infinity, byHand = false, restTimer = null;   // byHand: the person, not followBars, is scrolling
function screenEdges() {
  const cs = getComputedStyle(barsEl);
  return { top: parseFloat(cs.getPropertyValue('--safe-t')) || 0, bottom: innerHeight - (parseFloat(cs.getPropertyValue('--safe-b')) || 0) };
}
// ms: how long Stop stays, if all of it is on screen now.
function keepStop(ms) {
  clearTimeout(restTimer);
  restTimer = null;
  const r = playBtn.getBoundingClientRect(), edge = screenEdges();
  stopKeptUntil = r.top >= edge.top && r.bottom <= edge.bottom ? performance.now() + ms : 0;
}
function followBars() {
  if (!followHere.matches) return;
  const bars = [...barsEl.children], tops = [...new Set(bars.map((b) => b.offsetTop))];
  const lit = barsEl.querySelector('.bar.on'), row = lit ? tops.indexOf(lit.offsetTop) : -1;
  if (row === litRow) return;
  litRow = row;
  if (!lit || fingers || restTimer || performance.now() - lastHand < 4000) return;
  if (modals.current() || document.querySelector('.select-items:not(.select-hide)') || document.body.classList.contains('drag-on')) return;
  const edge = screenEdges(), first = bars.find((b) => b.offsetTop === tops[row]).getBoundingClientRect();
  const last = bars.find((b) => b.offsetTop === tops[Math.min(row + 1, tops.length - 1)]).getBoundingClientRect();
  if (first.top >= edge.top && last.bottom <= edge.bottom) return;
  let top = scrollY + first.top - 12 - edge.top;
  if (performance.now() < stopKeptUntil) {
    const stopAt = playBtn.getBoundingClientRect();
    top = Math.min(Math.max(top, scrollY + stopAt.bottom + 8 - edge.bottom), scrollY + stopAt.top - edge.top);
  }
  byHand = false;
  window.scrollTo({ top, behavior: lessMotion.matches ? 'auto' : 'smooth' });
}
// The person scrolls: where the page comes to rest says whether they want Stop kept.
function atRest() {
  restTimer = null;
  if (fingers) { restTimer = setTimeout(atRest, 150); return; }
  byHand = false;
  if (wantPlay) keepStop(Infinity);
}
const countFingers = (e) => { fingers = e.touches.length; };
const quiet = { passive: true };
window.addEventListener('touchstart', (e) => {
  lastHand = performance.now();
  countFingers(e);
  // On the thing touched: when it is drawn again meanwhile (the sections), the window never hears the lift.
  for (const ev of ['touchend', 'touchcancel']) e.target.addEventListener(ev, countFingers, quiet);
}, quiet);
window.addEventListener('touchmove', () => { byHand = true; }, quiet);
window.addEventListener('wheel', () => { lastHand = performance.now(); byHand = true; }, quiet);
window.addEventListener('scroll', () => {
  if (!byHand) return;
  clearTimeout(restTimer);
  restTimer = setTimeout(atRest, 150);
}, quiet);

function renderAll() {
  renderAdvanced();
  renderSections();
  renderBars();
}
function render() {
  renderStyles();
  renderAll();
  renderMixers();
}

// --- NEW CHORDS, STYLES ---
// New chords: only the section on screen. One section and nothing locked: a new key too
// (random, or the Key for New chords). Several sections: they keep one key, which only
// changes when a Key or Major/Minor for New chords is picked.
function setSongKey(key) {
  if (key.mode !== jam.key.mode) jam.sections.forEach((x) => { x.chords = changeMode(x.chords, key.mode); });
  jam.key = key;
}
function newChords(length = chords().length) {
  freshJam(() => newChordsNow(length));
}
function newChordsNow(length) {
  const anyLock = chords().some((c, i) => i < length && c.lock);
  const opts = { key: { tonic: jam.newKey.tonic ?? jam.key.tonic, mode: jam.newKey.mode ?? jam.key.mode }, keyFixed: jam.newKey.tonic !== null, modeFixed: jam.newKey.mode !== null };
  if (jam.sections.length === 1 && !anyLock) jam.key = randomKey(jam.style, Math.random, opts);
  else if (!anyLock) setSongKey(opts.key);
  setChords(newProgression({ style: jam.style, key: jam.key, length, prog: chords() }));
  renderAll();
}
function setStyle(id) {
  if (id === jam.style) return;
  freshJam(() => setStyleNow(id));
}
function setStyleNow(id) {
  const was = jam.style;
  jam.style = id;
  jam.bpm = STYLES[id].bpm;
  jam.meter = styleMeter(id);
  settings.style = id;
  save();
  let length = chords().length;
  if (STYLES[id].bars === 12) length = 12;
  else if (STYLES[was].bars === 12 && length === 12) length = Math.max(4, ...chords().map((c, i) => (c.lock ? i + 1 : 0)));
  renderSpeed();
  newChordsNow(length);
}
$('new-btn').addEventListener('click', () => newChords());
function addBar() {
  if (chords().length >= MAX_BARS) return;
  chords().push(nextChord(jam.style, jam.key, chords()[chords().length - 1]));
  renderBars();
}
function removeBar() {
  if (chords().length <= 1) return;
  chords().pop();
  renderBars();
}
$('add-bar').addEventListener('click', addBar);
// Fill the bar: the last chord gets the missing beats.
$('fill-bar').addEventListener('click', () => {
  const per = METERS[jam.meter].beats, list = chords(), last = list[list.length - 1];
  const total = list.reduce((n, c) => n + chordBeats(c, jam.meter), 0), missing = (per - (total % per)) % per;
  if (!missing) return;
  last.beats = Math.min(MAX_BEATS, chordBeats(last, jam.meter) + missing);
  renderBars();
});

// Holding − or + keeps going, faster and faster, up to the limit; a tap or a key press
// is one step. A finger's step comes when it lifts, or when it has held long enough, so
// scrolling from a button changes nothing. With `calm` the steps stay slow: easy to stop at the right bar or beat.
const CALM = { delay: 500, every: 250 };
const liftedOn = (btn, e) => { const r = btn.getBoundingClientRect(); return e.clientX > r.left - 12 && e.clientX < r.right + 12 && e.clientY > r.top - 12 && e.clientY < r.bottom + 12; };
function holdRepeat(btn, step, calm = null) {
  let timer = null, held = false, finger = null, fired = false;
  const stopIt = () => { clearTimeout(timer); timer = null; };
  btn.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    held = true;
    if (e.pointerType === 'mouse') step();
    else { stopIt(); finger = e.pointerId; fired = false; }
    let delay = calm ? calm.delay : 420;
    const go = () => { if (!btn.hasAttribute('aria-disabled')) timer = setTimeout(() => { fired = true; step(); delay = calm ? calm.every : Math.max(45, delay * 0.82); go(); }, delay); };
    go();
  });
  btn.addEventListener('pointerup', (e) => {
    if (e.pointerId !== finger) return;
    finger = null;
    if (!fired && liftedOn(btn, e)) step();
  });
  ['pointercancel', 'blur'].forEach((ev) => btn.addEventListener(ev, () => { finger = null; }));
  ['pointerup', 'pointerleave', 'pointercancel', 'blur'].forEach((ev) => btn.addEventListener(ev, stopIt));
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  btn.addEventListener('click', (e) => { if (held && e.detail) { held = false; return; } held = false; step(); });   // detail 0: Enter, after a press that slid off
}
holdRepeat($('more-bars'), addBar, CALM);
holdRepeat($('fewer-bars'), removeBar, CALM);

// --- THE KEY AT THE TOP: − and + move the whole song a half step ---
const transpose = (by) => { jam.key = { ...jam.key, tonic: (jam.key.tonic + by + 12) % 12 }; renderHead(); renderBars(); if (modals.current() === chordModal) renderChordModal(); };
$('key-down').addEventListener('click', () => transpose(-1));
$('key-up').addEventListener('click', () => transpose(1));

// --- ADVANCED: key, major or minor, speed ---
advBtn.addEventListener('click', () => { settings.advOpen = !settings.advOpen; save(); renderAdvanced(); });
// Key and Major/Minor for New chords: they wait for the next New chords.
keySelect.addEventListener('change', () => { jam.newKey.tonic = keySelect.value === 'random' ? null : +keySelect.value; });
[...modeSeg.children].forEach((b) => b.addEventListener('click', () => {
  jam.newKey.mode = b.dataset.mode === 'random' ? null : b.dataset.mode;
  renderAdvanced();
  setupCustomSelects();
}));
$('meter-seg').innerHTML = METER_IDS.map((m) => `<button type="button" data-meter="${m}">${m}</button>`).join('');
[...$('meter-seg').children].forEach((b) => b.addEventListener('click', () => { jam.meter = b.dataset.meter; renderAdvanced(); renderBars(); }));
const setBpm = (v) => { jam.bpm = clampBpm(v); renderSpeed(); };
holdRepeat($('slower'), () => setBpm(jam.bpm - 1));
holdRepeat($('faster'), () => setBpm(jam.bpm + 1));
const tapTempo = createTapTempo(), tapBtn = $('tap');
let tapFinger = null, bpmBefore = 0;
function tap() {
  bpmBefore = jam.bpm;
  tapBtn.classList.remove('tapped');
  void tapBtn.offsetWidth;   // so the flash starts again on every tap
  tapBtn.classList.add('tapped');
  const bpm = tapTempo.tap();
  if (bpm) setBpm(bpm);
}
tapBtn.addEventListener('pointerdown', (e) => { if (e.button === 0) { tapFinger = e.pointerId; tap(); } });
// The finger was scrolling the page: that tap never was.
tapBtn.addEventListener('pointercancel', (e) => {
  if (e.pointerId !== tapFinger) return;
  tapFinger = null;
  tapTempo.undo();
  setBpm(bpmBefore);
  tapBtn.classList.remove('tapped');
});
tapBtn.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.repeat) { e.preventDefault(); tap(); } });

// --- SOUNDS: chord sound, and each part on or off with its volume ---
function renderMixers() {
  document.querySelectorAll('.mixer').forEach((mixer, n) => {
    const id = 'inst-select-' + n;
    mixer.innerHTML = `<div class="control-group"><label for="${id}">${t('chordSound')}</label><div class="custom-select"><select id="${id}">${INSTRUMENTS.map((i) => `<option value="${i}">${t(INST_KEYS[i])}</option>`).join('')}</select></div></div>` +
      `<div class="control-group"><span class="group-label" id="kit-label-${n}">${t('kit')}</span><div class="seg kit-seg" role="group" aria-labelledby="kit-label-${n}"><button type="button" data-kit="acoustic">${t('kitAcoustic')}</button><button type="button" data-kit="synth">${t('kitSynth')}</button></div></div>` +
      PARTS.map((p) => {
        const x = settings.parts[p], name = t(PART_KEYS[p]);
        return `<div class="mix-row${x.on ? '' : ' off'}" data-part="${p}"><span class="mix-name" aria-hidden="true">${name}</span><button class="switch" role="switch" aria-checked="${x.on}" aria-label="${tf('onAria', { part: name })}"></button><input type="range" class="range" min="0" max="100" step="1" value="${x.vol}" style="--fill:${x.vol}%" aria-label="${tf('volAria', { part: name })}"><span class="pct" aria-hidden="true">${x.vol}%</span></div>`;
      }).join('');
    const sel = mixer.querySelector('select');
    sel.value = settings.instrument;
    sel.addEventListener('change', () => { settings.instrument = sel.value; save(); syncMixers(); liveUpdate(); });
    mixer.querySelectorAll('.kit-seg button').forEach((b) => b.addEventListener('click', () => { settings.kit = b.dataset.kit; save(); syncMixers(); liveUpdate(); }));
    mixer.querySelectorAll('.mix-row').forEach((row) => {
      const p = row.dataset.part, sw = row.querySelector('.switch'), range = row.querySelector('.range');
      sw.addEventListener('click', () => { settings.parts[p].on = !settings.parts[p].on; partsChanged(); });
      range.addEventListener('input', () => { settings.parts[p].vol = +range.value; if (!settings.parts[p].on && +range.value > 0) settings.parts[p].on = true; partsChanged(); });
      // A finger that turns out to scroll the page (page.js puts the volume back) doesn't turn the part on.
      let wasOn = true;
      range.addEventListener('pointerdown', () => { wasOn = settings.parts[p].on; });
      range.addEventListener('pointercancel', () => { if (settings.parts[p].on !== wasOn) { settings.parts[p].on = wasOn; partsChanged(); } });
    });
  });
  syncMixers();
  setupCustomSelects();
}
// Both mixers (window and computer panel) show the same; the band hears it at once.
function syncMixers() {
  document.querySelectorAll('.mixer').forEach((mixer) => {
    const sel = mixer.querySelector('select');
    if (sel.value !== settings.instrument) { sel.value = settings.instrument; setupCustomSelects(); }
    mixer.querySelectorAll('.kit-seg button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.kit === settings.kit)));
    mixer.querySelectorAll('.mix-row').forEach((row) => {
      const x = settings.parts[row.dataset.part], range = row.querySelector('.range');
      row.classList.toggle('off', !x.on);
      row.querySelector('.switch').setAttribute('aria-checked', String(x.on));
      if (+range.value !== x.vol) range.value = x.vol;
      range.style.setProperty('--fill', x.vol + '%');
      row.querySelector('.pct').textContent = x.vol + '%';
    });
  });
}
function partsChanged() {
  save();
  liveUpdate();
  syncMixers();
  if (band) band.setVolumes(settings.parts);
}

// --- CHANGE A CHORD ---
const chordModal = $('chord-modal'), fitList = $('fit-list'), moreList = $('more-list'), lockBtn = $('lock-btn');
let editing = -1;
// The lists are written again after each choice: a keyboard stays on the choice in use.
function keepChoice(...lists) {
  const all = () => lists.flatMap((l) => [...l.children]), at = all().indexOf(document.activeElement);
  return () => { if (at >= 0) (all().find((b) => b.getAttribute('aria-pressed') === 'true') || all()[at] || all()[0]).focus({ preventScroll: true }); };
}
function renderChordModal() {
  const c = chords()[editing];
  if (!c) return;
  $('chord-title').innerHTML = tf('changeTitle', { n: editing + 1, name: `<span class="chord-sym">${nameHtml(c)}</span>` });
  const { fit, more } = suggestions(jam.style, jam.key), keep = keepChoice(fitList, moreList);
  const fill = (el, list) => {
    el.innerHTML = '';
    for (const s of list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'choice';
      b.innerHTML = `<b>${nameHtml(s)}</b><small>${numeral(s)}</small>`;
      b.setAttribute('aria-label', `${plainName(s)} (${numeral(s)})`);
      b.setAttribute('aria-pressed', String(sameChord(s, c, jam.key.mode)));
      b.addEventListener('click', () => pickChord(s));
      el.appendChild(b);
    }
  };
  fill(fitList, fit);
  fill(moreList, more);
  keep();
  $('beats-num').textContent = beatsText(chordBeats(c, jam.meter));
  atLimit($('fewer-beats'), chordBeats(c, jam.meter) <= 1);
  atLimit($('more-beats'), chordBeats(c, jam.meter) >= MAX_BEATS);
  lockBtn.querySelector('use').setAttribute('href', c.lock ? '#i-unlock' : '#i-lock');
  lockBtn.querySelector('span').textContent = t(c.lock ? 'unlock' : 'lock');
  lockBtn.setAttribute('aria-pressed', String(!!c.lock));
  $('remove-btn').disabled = chords().length <= 1;
}
function openChord(i, opener) {
  editing = i;
  renderChordModal();
  modals.open(chordModal, opener);
}
function pickChord(s) {
  const old = chords()[editing];
  chords()[editing] = { ...s, lock: !!old.lock };
  renderChordModal();
  renderBars();
  if (!isPlaying() && rack) band.preview(chordNotes(chords()[editing], jam.key), settings.instrument);   // hear the choice
}
// How long the chord lasts, in beats (a whole bar unless changed).
function setBeats(by) {
  const c = chords()[editing];
  if (!c) return;
  const n = Math.max(1, Math.min(MAX_BEATS, chordBeats(c, jam.meter) + by));
  if (n === chordBeats(c, jam.meter)) return;
  c.beats = n;
  renderChordModal();
  renderBars();
}
holdRepeat($('fewer-beats'), () => setBeats(-1), CALM);
holdRepeat($('more-beats'), () => setBeats(1), CALM);
lockBtn.addEventListener('click', () => {
  const c = chords()[editing];
  if (!c) return;
  c.lock = !c.lock;
  renderChordModal();
  renderBars();
});
$('remove-btn').addEventListener('click', () => {
  if (chords().length <= 1) return;
  chords().splice(editing, 1);
  const told = reminded;
  reminded = true;   // the Undo line below comes instead
  renderBars();
  reminded = told;
  modals.hideAll();
  offerUndo(t('chordRemoved'));
});

// --- DRAG TO MOVE (chords and sections): a mouse drags at once; a finger holds
// 0.3 s first, so a swipe still scrolls the page. A tap does the item's own thing, and
// so does a finger's slow press that stays in place, also on something that can't move.
// Near the top or bottom of the screen a dragging finger scrolls the page.
const STAYED = 12, FAR = 24;   // px a finger may wander in a press; px it must go before the page scrolls
function draggable(container, selector, { canLift, onStuck, onDrop, onTap }) {
  let drag = null, noClickUntil = 0, eatClick = false;
  const items = () => [...container.querySelectorAll(selector)];
  const noClick = (e) => { if (eatClick) e.preventDefault(); };
  container.addEventListener('pointerdown', (e) => {
    const el = e.target.closest(selector);
    if (!el || e.button > 0) return;
    if (drag && !drag.mouse) {
      if (drag.active) return;   // a second finger never takes over a drag
      clearTimeout(drag.timer);
    }
    eatClick = false;
    drag = { from: +el.dataset.i, id: e.pointerId, x: e.clientX, y: e.clientY, el, active: false, over: -1, mouse: e.pointerType === 'mouse', far: 0 };
    if (drag.mouse) return;
    drag.timer = setTimeout(() => lift(e.clientX, e.clientY), 300);
    el.addEventListener('touchend', noClick, { passive: false });   // on the item itself: the row may be drawn again meanwhile
  });
  function lift(x, y) {
    if (!drag || drag.active) return;
    if (!canLift(drag.from) && !drag.mouse) { drag.stuck = true; return; }   // still a press, until it moves
    if (!canLift(drag.from)) { drag = null; noClickUntil = performance.now() + 500; if (onStuck) onStuck(); return; }   // locked chords stay put
    drag.active = true;
    const r = drag.el.getBoundingClientRect();
    const ghost = drag.el.cloneNode(true);
    ghost.classList.add('drag-ghost');
    ghost.classList.remove('dragging', 'on');
    ghost.style.width = r.width + 'px';
    ghost.style.height = r.height + 'px';
    document.body.appendChild(ghost);
    drag.ghost = ghost;
    drag.el.classList.add('dragging');
    document.body.classList.add('drag-on');
    move(x, y);
    if (!drag.mouse) { drag.lastX = x; drag.lastY = y; drag.scroller = setInterval(scrollAtEdge, 16); }
    try { navigator.vibrate && navigator.vibrate(10); } catch { /* not supported */ }
  }
  function move(x, y) {
    drag.ghost.style.left = x + 'px';
    drag.ghost.style.top = y + 'px';
    const hit = document.elementFromPoint(x, y);
    const over = hit && hit.closest ? hit.closest(selector) : null;
    if (over && container.contains(over)) drag.over = +over.dataset.i;
    items().forEach((b) => b.classList.toggle('drop', +b.dataset.i === drag.over && drag.over !== drag.from));
  }
  function scrollAtEdge() {
    if (drag.far <= FAR) return;   // picked up near an edge: the page waits for a real move
    const zone = window.innerHeight < 500 ? 48 : 64;
    const by = drag.lastY < zone ? -7 : drag.lastY > window.innerHeight - zone ? 7 : 0;
    if (!by) return;
    window.scrollBy({ top: by, behavior: 'instant' });
    move(drag.lastX, drag.lastY);
  }
  function unstick() {
    drag = null;
    noClickUntil = performance.now() + 500;
    if (onStuck) onStuck();
  }
  // The finger's own tap: the click the browser sends after it must not press what has just opened.
  function press(d) {
    eatClick = true;
    noClickUntil = performance.now() + 400;
    onTap(d.from, d.el);
  }
  window.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.mouse) {
      drag.far = Math.max(drag.far, Math.hypot(e.clientX - drag.x, e.clientY - drag.y));
      drag.lastX = e.clientX; drag.lastY = e.clientY;
      if (drag.stuck) { if (drag.far > STAYED) unstick(); return; }
    }
    if (drag.active) { move(e.clientX, e.clientY); return; }
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) {
      if (drag.mouse) lift(e.clientX, e.clientY);
      else { clearTimeout(drag.timer); drag = null; }   // a swipe: let the page scroll
    }
  });
  function end(commit) {
    if (!drag) return;
    clearTimeout(drag.timer);
    clearInterval(drag.scroller);
    const d = drag;
    if (d.stuck) { if (commit) { drag = null; press(d); } else unstick(); return; }
    drag = null;
    if (!d.active) return;
    d.ghost.remove();
    d.el.classList.remove('dragging');
    document.body.classList.remove('drag-on');
    noClickUntil = performance.now() + 400;
    if (commit && !d.mouse && d.far <= STAYED && (d.over < 0 || d.over === d.from)) { press(d); return; }
    onDrop(d.from, commit && d.over >= 0 ? d.over : d.from);
  }
  const mine = (e) => !drag || drag.mouse || e.pointerId === drag.id;
  window.addEventListener('pointerup', (e) => { if (mine(e)) end(true); });
  window.addEventListener('pointercancel', (e) => { if (mine(e)) end(false); });
  container.addEventListener('touchmove', (e) => { if (drag && drag.active) e.preventDefault(); }, { passive: false });
  container.addEventListener('click', (e) => {
    const el = e.target.closest(selector);
    if (!el || performance.now() < noClickUntil) return;
    onTap(+el.dataset.i, el);
  });
  return { cancel: () => end(false) };
}

const barDrag = draggable(barsEl, '.bar', {
  canLift: (i) => !chords()[i].lock,
  onStuck: () => { const word = t('lockedAria'); if (!toastUndo) toast(word[0].toUpperCase() + word.slice(1)); },
  onDrop: (from, to) => { if (to !== from) setChords(moveChord(chords(), from, to)); renderBars(); },
  onTap: (i, el) => openChord(i, el),
});
// Sections: drag a name to change the song's order; the section on screen goes with it.
draggable(sectionsEl, '.sec[data-i]', {
  canLift: () => jam.sections.length > 1,
  onDrop: (from, to) => {
    if (to !== from) {
      const cur = jam.sections[jam.cur], [moved] = jam.sections.splice(from, 1);
      jam.sections.splice(to, 0, moved);
      jam.cur = jam.sections.indexOf(cur);
    }
    renderAll();
  },
  onTap: (i, el) => { if (i === jam.cur) openSection(el); else { jam.cur = i; renderAll(); } },
});

// Right-click (a mouse) locks or unlocks a chord; a finger's long press is for dragging.
let lastPointer = 'mouse';
barsEl.addEventListener('pointerdown', (e) => { lastPointer = e.pointerType; }, true);
barsEl.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  const bar = e.target.closest('.bar');
  if (!bar || lastPointer !== 'mouse') return;
  barDrag.cancel();
  const c = chords()[+bar.dataset.i];
  c.lock = !c.lock;
  renderBars();
});
sectionsEl.addEventListener('contextmenu', (e) => e.preventDefault());
// Keyboard: Alt + arrow moves the focused chord.
barsEl.addEventListener('keydown', (e) => {
  const bar = e.target.closest('.bar');
  if (!bar || !e.altKey || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  e.preventDefault();
  const from = +bar.dataset.i, to = from + (e.key === 'ArrowLeft' ? -1 : 1);
  setChords(moveChord(chords(), from, to));
  renderBars();
  const now = [...barsEl.children][Math.max(0, Math.min(chords().length - 1, to))];
  if (now) now.focus();
});

// --- AN UNSAVED JAM (Drephie, 2026-12-05) ---
// The jam is never stored on the site (it's people's own work), so it's gone
// when the page closes. Once it differs from what was last saved, opened or
// freshly dealt by New chords, the File button gets a dot, a one-time line
// says to save it, the Home button asks first, and the browser asks before
// the page closes or reloads. New chords and a new style on a jam with no
// changes of its own are a fresh jam, not unsaved work.
const jamPrint = () => JSON.stringify([jam.style, jam.key, jam.bpm, jam.meter, jam.sections]);
let toastTimer = null, toastUndo = false;   // see COPY, SAVE, OPEN
let savedPrint = null, holdCheck = false, reminded = false, leaving = false;
const unsaved = () => savedPrint !== null && jamPrint() !== savedPrint;
function checkUnsaved() {
  if (holdCheck) return;
  if (savedPrint === null) savedPrint = jamPrint();
  remember();
  const on = unsaved(), fileBtn = $('file-btn');
  fileBtn.classList.toggle('unsaved', on);
  fileBtn.title = on ? t('fileTitleUnsaved') : t('fileTitle');
  fileBtn.setAttribute('aria-label', fileBtn.title);
  // The line about saving is for chords and sections; a new speed or key only gets the dot.
  if (on && !reminded && JSON.stringify(jam.sections) !== JSON.stringify(JSON.parse(savedPrint)[4])) { reminded = true; toast(t('saveReminder'), 6000); }
}
function markSaved() { savedPrint = jamPrint(); checkUnsaved(); }
function freshJam(change) {
  const clean = !unsaved(), before = jamPrint();
  holdCheck = true;
  try { change(); } finally { holdCheck = false; }
  if (clean) { markSaved(); return; }
  const told = reminded;
  reminded = true;   // the Undo line below comes instead
  checkUnsaved();
  reminded = told;
  if (jamPrint() !== before) offerUndo(t('replaced'));
}

// --- UNDO AND REDO: Cmd or Ctrl+Z, and Shift with it ---
// In memory only. checkUnsaved runs after every change, so it is the one place that
// notices them: `last` is the jam as it was, and moves to `past` when it changed.
// clean: whether that jam had nothing to save, so undoing brings its dot back right.
const past = [], future = [];
let last = null, bpmStepAt = 0;
function remember() {
  const print = jamPrint();
  if (last && print !== last.print) {
    const was = JSON.parse(last.print), now = JSON.parse(print), at = performance.now();
    was[2] = now[2];
    const onlySpeed = JSON.stringify(was) === JSON.stringify(now);
    if (!(onlySpeed && bpmStepAt && at - bpmStepAt < 2500 && past.length)) {   // taps and holds in a row are one step
      past.push(last);
      if (past.length > 50) past.shift();
    }
    bpmStepAt = onlySpeed ? at : 0;
    future.length = 0;
    if (toastUndo) toast('');
  }
  last = { print, cur: jam.cur, clean: print === savedPrint };
}
function timeTravel(from, to) {
  if (!from.length) return;
  const state = from.pop();
  to.push(last);
  const [style, key, bpm, meter, sections] = JSON.parse(state.print);
  holdCheck = true;
  try {
    Object.assign(jam, { style, key, bpm, meter, sections, cur: Math.min(state.cur, sections.length - 1) });
    settings.style = style;
    save();
    if (state.clean) savedPrint = state.print;
    render();
  } finally { holdCheck = false; }
  last = state;
  bpmStepAt = 0;
  if (toastUndo) toast('');
  checkUnsaved();
}
const undo = () => timeTravel(past, future), redo = () => timeTravel(future, past);
window.addEventListener('beforeunload', (e) => { if (unsaved() && !leaving) { e.preventDefault(); e.returnValue = ''; } });
const leaveModal = $('leave-modal');
document.querySelector('.home-btn').addEventListener('click', (e) => {
  if (!unsaved() || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  leaveStep(false);
  modals.open(leaveModal, e.currentTarget);
});
// Saving never leaves by itself: nobody can tell whether the file arrived. The window
// then asks to look for it, and leaving becomes its main button.
function leaveStep(saved) {
  const say = (el, key) => { el.dataset.i18n = key; el.innerHTML = t(key); };
  say($('leave-title'), saved ? 'savedTitle' : 'unsavedTitle');
  say($('leave-body'), saved ? 'savedBody' : 'unsavedBody');
  say($('leave-save').querySelector('span'), saved ? 'saveAgain' : 'save');
  say($('leave-anyway'), saved ? 'goHome' : 'leaveAnyway');
  $('leave-save').classList.toggle('btn-primary', !saved);
  $('leave-anyway').classList.toggle('btn-primary', saved);
}
$('leave-save').addEventListener('click', () => { saveJam(); leaveStep(true); });
$('leave-stay').addEventListener('click', () => modals.hideAll());
$('leave-anyway').addEventListener('click', () => { leaving = true; goHome(document.querySelector('.home-btn')); });

// --- COPY, SAVE, OPEN ---
const toastEl = $('toast');
function toast(text, ms = 2500) {
  toastUndo = false;
  toastEl.classList.remove('has-action');
  toastEl.textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.textContent = ''; }, ms);
}
// After a real loss the line has an Undo button. It goes at the next change, so it can
// never undo something else, and it waits while the mouse or the keyboard is on it.
function offerUndo(text) {
  toast(text);
  toastUndo = true;
  toastEl.classList.add('has-action');
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = t('undo');
  b.addEventListener('click', () => { undo(); $('new-btn').focus({ preventScroll: true }); });
  toastEl.appendChild(b);
  const close = () => { if (toastEl.matches(':hover, :focus-within')) toastTimer = setTimeout(close, 1000); else toast(''); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(close, 8000);
}
// The answer is on the button itself, where one is looking; 'copy' is its normal word.
let copyTimer = null;
function copyWord(key) {
  const word = $('copy-btn').querySelector('span');
  clearTimeout(copyTimer);
  word.dataset.i18n = key;
  word.textContent = t(key);
  $('copy-status').textContent = key === 'copy' ? '' : t(key);
  if (key !== 'copy') copyTimer = setTimeout(() => copyWord('copy'), 2000);
}
$('copy-btn').addEventListener('click', async () => {
  const bar = (list) => list.map((c) => plainName(c) + (c.beats && c.beats !== chordBeats({}, jam.meter) ? ` (${c.beats})` : '')).join(' ');
  const parts = jam.sections.length < 2 ? [bar(chords())] : jam.sections.map((x, i) => `${sectionName(i)}: ${bar(x.chords)}`);
  const line = [t('style_' + jam.style), keyTitle(), tf('keyMeta', { bpm: jam.bpm }), jam.meter, ...parts].join(' · ');
  let ok = false;
  try { await navigator.clipboard.writeText(line); ok = true; } catch { /* no clipboard API on plain http */ }
  if (!ok) {   // the older way, which also works on the http test link
    const ta = document.createElement('textarea');
    ta.value = line;
    ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { ok = document.execCommand('copy'); } catch { /* not allowed */ }
    ta.remove();
  }
  copyWord(ok ? 'copied' : 'copyFailed');
});
$('save-btn').addEventListener('click', () => saveJam());
function saveJam() {
  const text = toFile({ ...jam, sound: { instrument: settings.instrument, kit: settings.kit, ...settings.parts } });
  const keyPart = keyName(jam.key, false).replace('#', 'sharp') + '-' + (jam.key.mode === 'maj' ? 'major' : 'minor');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/octet-stream' }));
  a.download = `jam-${jam.style}-${keyPart}.omt`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  markSaved();
}
const fileInput = $('file-input');
$('open-btn').addEventListener('click', () => fileInput.click());
$('file-btn').addEventListener('click', (e) => modals.open(fileModal, e.currentTarget));
fileInput.addEventListener('change', async () => {
  const file = fileInput.files && fileInput.files[0];
  fileInput.value = '';
  if (!file) return;
  hideProblem($('file-error'));
  let s = null;
  try { s = file.size < 200000 ? fromFile(await file.text(), INSTRUMENTS) : null; } catch { s = null; }
  if (!s) { showProblem($('file-error'), () => t('badFile')); return; }
  const lost = unsaved();
  Object.assign(jam, { style: s.style, key: s.key, newKey: s.newKey, bpm: s.bpm, meter: s.meter, sections: s.sections, cur: 0 });
  settings.style = s.style;
  settings.instrument = s.sound.instrument;
  settings.kit = s.sound.kit;
  for (const p of PARTS) settings.parts[p] = { ...s.sound[p] };
  save();
  if (band) band.setVolumes(settings.parts);
  modals.hideAll();
  render();
  markSaved();
  if (lost) offerUndo(t('opened')); else toast(t('opened'));
});

// --- SETTINGS, ABOUT, SOUNDS AND PATREON WINDOWS ---
const settingsModal = $('settings-modal'), aboutModal = $('about-modal'), helpModal = $('help-modal'), soundsModal = $('sounds-modal'), supportModal = $('support-modal'), fileModal = $('file-modal');
const modals = createModalManager({
  modals: [settingsModal, aboutModal, helpModal, soundsModal, chordModal, sectionModal, fileModal, leaveModal, supportModal],
  escapeAction: (m) => (m === supportModal && support.locked() ? 'ignore' : 'hide'),
  // The chord or section that opened its window was drawn again meanwhile.
  onHidden: (was) => {
    if (was.includes(chordModal)) barsEl.children[Math.min(editing, chords().length - 1)]?.focus({ preventScroll: true });
    if (was.includes(sectionModal)) [sectionsEl.querySelector(`.sec[data-i="${jam.cur}"]`), barsEl.children[0]].find((el) => el?.getClientRects().length)?.focus({ preventScroll: true });
    if (was.includes(fileModal)) { copyWord('copy'); hideProblem($('file-error')); }
  },
});
closeOnBackdrop(modals);
document.querySelectorAll('.modal-header .close-btn').forEach((b) => b.addEventListener('click', () => modals.hideAll()));
const support = createSupportPrompt({ dialog: supportModal, modals, t, isBusy: isPlaying });
$('settings-btn').addEventListener('click', (e) => modals.open(settingsModal, e.currentTarget));
aboutAndHelp(modals);
$('sounds-btn').addEventListener('click', (e) => modals.open(soundsModal, e.currentTarget));

const themeSelect = $('theme-select'), langSelect = $('lang-select'), namesSeg = $('names-seg'), countInSwitch = $('countin-switch');
themeSelect.innerHTML = THEMES.map(([value, key]) => `<option value="${value}" data-i18n="${key}"></option>`).join('');
themeSelect.addEventListener('change', () => { settings.theme = themeSelect.value; applyTheme(settings.theme); saveLook({ theme: settings.theme }); fitNames(); });
langSelect.innerHTML = LANGUAGES.map((l) => `<option value="${l}">${LANGUAGE_NAMES[l]}</option>`).join('');
langSelect.addEventListener('change', () => { settings.lang = langSelect.value; saveLook({ lang: settings.lang }); applyLanguage(); });
watchLook((look) => {
  if (look.theme !== settings.theme) { settings.theme = themeSelect.value = look.theme; applyTheme(look.theme); setupCustomSelects(); fitNames(); }
  if (look.lang !== settings.lang) { settings.lang = langSelect.value = look.lang; applyLanguage(); }
});
function renderSettings() {
  [...namesSeg.children].forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.names === 'solfege') === solfege())));
  countInSwitch.setAttribute('aria-checked', String(settings.countIn));
}
function showNames(names) {
  settings.solfege = names === 'solfege';
  renderSettings();
  render();
}
[...namesSeg.children].forEach((b) => b.addEventListener('click', () => { showNames(b.dataset.names); save(); saveLook({ names: b.dataset.names }); }));
watchNames(showNames);
countInSwitch.addEventListener('click', () => { settings.countIn = !settings.countIn; save(); renderSettings(); });

function applyLanguage() {
  i18n.apply();
  document.title = t('title');
  copyWord('copy');
  tapBtn.title = t('tapAria');
  renderSettings();
  render();
  setPlayBtn(wantPlay);
  sound.retell();
  if (modals.current() === chordModal) renderChordModal();
  if (modals.current() === sectionModal) renderSectionModal();
  setupCustomSelects();
}

// --- KEYBOARD: Space plays or stops wherever the focus is (Enter presses the focused
// button), N gives new chords, T taps the speed, Cmd or Ctrl+Z undoes (Shift: again) ---
let spaceHandled = false;
document.addEventListener('keydown', (e) => {
  if (modals.current() || e.defaultPrevented) return;
  const el = document.activeElement;
  if (el && el.closest && (el.closest('.custom-select') || el.matches('textarea, input:not([type="range"])'))) return;
  if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'z') { e.preventDefault(); (e.shiftKey ? redo : undo)(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === ' ') {
    e.preventDefault();
    spaceHandled = true;
    if (!e.repeat) togglePlay();
    return;
  }
  if (e.repeat) return;
  if (e.key === 'n' || e.key === 'N') { e.preventDefault(); newChords(); }
  else if (e.key === 't' || e.key === 'T') { e.preventDefault(); tap(); }
});
// Some browsers press a focused button on Space's keyup: stop that too.
document.addEventListener('keyup', (e) => {
  if (e.key === ' ' && spaceHandled) { e.preventDefault(); spaceHandled = false; }
});
playBtn.addEventListener('click', togglePlay);

// --- START ---
applyTheme(settings.theme);
themeSelect.value = settings.theme;
langSelect.value = settings.lang;
startGlass();
applyLanguage();
if (window.Tone) loadRack(); else window.addEventListener('load', loadRack, { once: true });
registerHubWorker('../');
