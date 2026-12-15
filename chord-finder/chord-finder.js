/* chord-finder/chord-finder.js: the Chord Finder (spec: specs/chord-finder.md).
 * The chords are heard by shared/chord-model.js (five small models in
 * workers), the key and the beats by shared/analysis.js (Essentia.js in a
 * worker); the chord rules are ./chords.js. If the models can't be loaded
 * (offline the first time, an old browser), the chords come from Essentia's
 * notes over time instead (chords: true), and the page says so. The bars and
 * beats the chords are drawn in are worked out by ./bars.js.
 * This file is the screen: giving it a song (a file, or a YouTube video heard
 * from this tab), the chord now and next, the chord sheet, fixing a chord,
 * playing the song (with the chords on a piano if wanted), settings and windows.
 * The song, its chords and your fixes are never stored: only the settings are.
 */
import { decodeFile, toMono, analyse, listen, canListenToTab } from '../shared/analysis.js';
import { keyLabel, formatTime } from '../shared/analysis-rules.js';
import { hearChords, canUseModel } from '../shared/chord-model.js';
import { CHORD_TYPES, readHeard, readChords, chordName, setChord, joinNext, chordAt, chordNotes } from './chords.js';
import { layOut, beatAt, chordBeats, chartText } from './bars.js';
import { createSnake } from './snake.js';
import { midiToFreq } from '../shared/theory.js';
import { startAudio, createRack } from '../shared/sound.js';
import { LANGUAGES, mergeStrings, createI18n } from '../shared/ui/i18n.js';
import { HUB_STRINGS } from '../shared/ui/strings.js';
import { setupCustomSelects } from '../shared/ui/select.js';
import { createModalManager } from '../shared/ui/modal.js';
import { accidentalHtml, prettyName, prettyChord, prettyChordHtml } from '../shared/ui/accidentals.js';
import { THEMES, LANGUAGE_NAMES, PATREON_URL, DESIGNER_URL, REPO_URL, loadSettings, saveSettings, applyTheme, closeOnBackdrop, createSupportPrompt, loadLook, saveLook, watchLook } from '../shared/ui/page.js';
import { registerHubWorker } from '../shared/offline.js';
import { CHORD_STRINGS } from './strings.js';

const $ = (id) => document.getElementById(id);
const SETTINGS_KEY = 'chord-finder.settings.v1';
const LISTEN_SECONDS = 30, WHOLE_SONG_MAX = 600, EARLY_STOP = 15;
const TYPE_KEYS = { maj: 'tMaj', min: 'tMin' }; // the other types read the same in every language: their suffix

try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* not supported */ }

// --- SETTINGS (never the song, its chords or your fixes) ---
function readSettings() {
  const s = loadSettings(SETTINGS_KEY);
  return {
    sounds: typeof s.sounds === 'boolean' ? s.sounds : false,
    snakeBest: Number.isInteger(s.snakeBest) && s.snakeBest > 0 ? s.snakeBest : 0,
    check: typeof s.check === 'boolean' ? s.check : false, // show which chords are less sure
    names: s.names === 'solfege' ? 'solfege' : s.names === 'letters' ? 'letters' : null,
  };
}
const settings = readSettings();
Object.assign(settings, loadLook(loadSettings(SETTINGS_KEY)));
if (!settings.names) settings.names = settings.lang === 'en' ? 'letters' : 'solfege';
const save = () => saveSettings(SETTINGS_KEY, settings);
const solfege = () => settings.names === 'solfege';

const i18n = createI18n({
  strings: mergeStrings(HUB_STRINGS, CHORD_STRINGS),
  getLang: () => settings.lang,
  vars: { patreon: PATREON_URL, instagram: DESIGNER_URL, repo: REPO_URL },
});
const { t, tf } = i18n;

const views = { start: $('start-view'), busy: $('busy-view'), result: $('result-view') };
const playBtn = $('play-btn'), playLabel = $('play-label'), posSlider = $('pos-slider'), timesEl = $('times');
const soundsSwitch = $('sounds-switch'), sheetEl = $('sheet');
const themeSelect = $('theme-select'), langSelect = $('lang-select'), namesSelect = $('names-select');
const settingsModal = $('settings-modal'), aboutModal = $('about-modal'), supportModal = $('support-modal'), editModal = $('edit-modal');

function show(view) {
  for (const [name, el] of Object.entries(views)) el.hidden = name !== view;
  $('yt-view').hidden = !ytId || view === 'result';
  $('yt-view').classList.toggle('listening', view === 'busy');
  if (view === 'result') ytCommand('pauseVideo');
  if (view !== 'result') stopPlaying();
}

// --- THE SONG ---
// song: { title, buffer, seconds, key, chords, simple (read without the models),
//   beats, per / speed / anchors (how you set the bars: bars.js), chart (the bars),
//   history: [{ chords, fixed, anchors }], fixed: Set of start times }
let song = null, job = 0, stopHearing = null, listener = null, busy = false;

function setBusy(titleKey, { progress = null, tip = '', live = false } = {}) {
  $('busy-title').textContent = t(titleKey);
  $('busy-bar').style.width = progress === null ? '' : `${Math.round(progress * 100)}%`;
  $('busy-bar').parentElement.classList.toggle('waiting', progress === null);
  $('busy-tip').textContent = tip;
  $('level-row').hidden = !live;
  $('mic-off').hidden = !live;
  $('busy-bar').parentElement.hidden = false;
  $('cancel-btn').hidden = false; $('ready-btn').hidden = true;
  $('stop-early-btn').hidden = !live;
  $('stop-early-btn').disabled = true;
}

function startError(key) {
  closeGame();
  const el = $('start-error');
  el.textContent = t(key);
  el.hidden = false;
  show('start');
}

async function useBuffer(buffer, name, my) {
  setBusy('loadingEngine', { progress: 0 });
  const samples = await toMono(buffer);
  if (my !== job) return;
  const bar = (p) => { if (my === job) $('busy-bar').style.width = `${Math.round(p * 100)}%`; };
  const title = (key) => { if (my === job) $('busy-title').textContent = t(key); };
  // The models hear the chords while Essentia finds the key and the beats.
  let heard = null, result;
  if (canUseModel()) {
    const stop = stopHearing = new AbortController(), began = performance.now();
    let arrived = false, shown = false;
    const hearing = hearChords(samples, {
      signal: stop.signal,
      // Only worth a word when it really downloads (the browser keeps the files).
      onDownload: (p) => { if (!arrived && performance.now() - began > 400) { if (!shown && p < 1) { shown = true; title('downloadFirst'); } if (shown) bar(p); } if (p >= 1) { arrived = true; title('listening'); } },
      onProgress: (p) => { arrived = true; bar(p * 0.97); },
    }).catch((e) => { if (my === job) console.warn('chord models:', e.message); return null; });
    title('listening');
    result = await analyse(samples);
    if (result.reason) stop.abort();
    heard = await hearing;
    stopHearing = null;
    if (my !== job) return;
  }
  const simple = !heard && !(result && result.reason);
  if (simple) { title('listening'); result = await analyse(samples, { chords: true, onProgress: bar }); }
  if (my !== job) return;
  if (player) { player.dispose(); player = null; }
  const key = result.key ? result.key.key : null, beats = result.beat ? result.beat.beats : [];
  const chords = result.reason ? [] : heard ? readHeard({ heard, beats, seconds: result.seconds })
    : result.chroma ? readChords({ chroma: result.chroma, beats, seconds: result.seconds, key }) : [];
  song = { title: name, buffer, seconds: buffer.duration, key, reason: result.reason, chords, simple: simple && !result.reason, beats, per: null, speed: 1, anchors: [], chart: null, history: [], fixed: new Set() };
  position = 0; shownIndex = -2;
  busy = false;
  // In the middle of a game: the chords wait until you've finished.
  if (snake.running) { songReady(); return; }
  openResult();
}
function openResult() {
  closeGame();
  show('result'); // first, so the chart knows how wide it can be
  showResult();
}

// --- SNAKE WHILE YOU WAIT ---
const snake = createSnake($('game-canvas'), {
  best: settings.snakeBest,
  onChange: ({ score, best, over, running }) => {
    $('game-score').textContent = score; $('game-best').textContent = best;
    $('game-again').hidden = running || !over;
    if (best !== settings.snakeBest) { settings.snakeBest = best; save(); }
  },
});
function openGame() {
  $('game').hidden = false; $('game-btn').hidden = true;
  snake.start();
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); // the arrow keys are the snake's
  $('game').scrollIntoView({ block: 'nearest' });
}
function closeGame() { snake.stop(); $('game').hidden = true; $('game-btn').hidden = false; }
function songReady() {
  $('busy-title').textContent = t('chordsReady');
  $('busy-tip').textContent = ''; $('mic-off').hidden = true;
  $('busy-bar').parentElement.hidden = true;
  $('cancel-btn').hidden = true; $('ready-btn').hidden = false;
}
$('game-btn').addEventListener('click', openGame);
$('game-again').addEventListener('click', () => { snake.start(); $('game-again').blur(); });
$('ready-btn').addEventListener('click', openResult);

async function openFile(file) {
  if (!file) return;
  const my = ++job;
  busy = true;
  $('start-error').hidden = true;
  show('busy');
  setBusy('reading');
  let buffer;
  try { buffer = await decodeFile(file); } catch { if (my === job) { busy = false; startError('badFile'); } return; }
  try { await useBuffer(buffer, file.name, my); } catch (e) { console.error(e); if (my === job) { busy = false; startError('failed'); } }
}

// A YouTube video is heard from this same tab (the video plays in the page).
async function listenToVideo(total) {
  const my = ++job;
  busy = true;
  $('start-error').hidden = true;
  show('busy');
  setBusy('listening', { progress: 0, tip: t('ytBusyTip'), live: true });
  const heardText = (s) => (total > 60 ? tf('listeningLong', { now: formatTime(s), total: formatTime(total) }) : tf('listeningFor', { s: Math.floor(s), total }));
  $('busy-title').textContent = heardText(0);
  listener = listen('tab', {
    seconds: total,
    currentTab: true,
    onLevel: (v) => { $('level-bar').style.width = `${Math.round(v * 100)}%`; },
    onTime: (s) => {
      if (my !== job) return;
      $('busy-title').textContent = heardText(s);
      $('busy-bar').style.width = `${Math.round(s / total * 100)}%`;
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
    ytCommand('pauseVideo');
    const reason = e && e.message;
    if (reason === 'cancelled') { closeGame(); show('start'); return; }
    startError({ denied: 'tabDenied', 'no-audio': 'tabNoAudio', unsupported: 'unsupported', 'too-short': 'heardTooLittle' }[reason] || 'failed');
    return;
  }
  listener = null;
  ytCommand('pauseVideo');
  if (my !== job) return;
  $('level-row').hidden = true; $('stop-early-btn').hidden = true; $('mic-off').hidden = true; $('busy-tip').textContent = '';
  try { await useBuffer(buffer, t('sourceYoutube'), my); } catch (e) { console.error(e); if (my === job) { busy = false; startError('failed'); } }
}

function cancelBusy() {
  job++;
  busy = false;
  if (listener) { listener.cancel(); listener = null; }
  if (stopHearing) { stopHearing.abort(); stopHearing = null; }
  closeGame();
  show('start');
}

// --- THE CHORDS ---
const nameOf = (c) => (c.root === null ? t('noChord') : chordName(c, song.key, solfege()).text);
const htmlOf = (c) => (c.root === null ? 'N.C.' : prettyChordHtml(chordName(c, song.key, solfege()).text));
const plainOf = (c) => (c.root === null ? t('noChord') : prettyChord(chordName(c, song.key, solfege()).text));

function keyPlain(key) { const { root } = keyLabel(key, solfege()); return `${prettyName(root)} ${t(key.mode === 'maj' ? 'major' : 'minor')}`; }
function keyHtml(key) { const { root } = keyLabel(key, solfege()); return `${accidentalHtml(root)} ${t(key.mode === 'maj' ? 'major' : 'minor')}`; }

function showResult() {
  $('file-name').textContent = song.title;
  $('file-name').title = song.title;
  const found = song.chords.some((c) => c.root !== null);
  const notice = $('result-notice');
  notice.hidden = found;
  notice.textContent = song.reason === 'short' ? t('tooShort') : song.reason === 'silent' ? t('nothingFound') : t('noChords');
  $('simple-note').hidden = !song.simple || !found;
  $('key-line').hidden = !song.key;
  if (song.key) { $('key-name').innerHTML = keyHtml(song.key); $('key-name').setAttribute('aria-label', keyPlain(song.key)); }
  $('now-box').hidden = !found;
  $('sheet-panel').hidden = !found;
  $('copy-btn').hidden = !found;
  $('options-btn').hidden = !found;
  if (!found) showOptions(false);
  $('player-box').hidden = song.reason === 'short';
  $('copy-msg').textContent = '';
  renderSheet();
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
  $('check-row').hidden = !unsure;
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
  drawChart();
}

// The chart: as many bars a row as fit their chord names (4, or 2 or 1 when
// many chords are short on a narrow screen), every beat the same width.
const NAME_MIN = 0.55; // names shrink to this before a row takes fewer bars
function drawChart() {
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
    return `<li><span class="row-time" aria-hidden="true">${formatTime(chart.beats[bars[0].first])}</span><div class="row">${html}${left ? `<div class="pad" style="width:${left / beats * 100}%"></div>` : ''}</div></li>`;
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
  const name = g.first || (rowStart && size > 0.7) ? `<span class="c-name"${size < 1 ? ` style="transform:scale(${Math.max(0.5, size).toFixed(2)})"` : ''}>${htmlOf(c)}${asks(c) && g.first ? '<span class="c-ask">?</span>' : ''}</span>` : '';
  const label = g.first ? ` aria-label="${tf('cardAria', { chord: plainOf(c), time: formatTime(c.start), n: +chordBeats(song.chart, g.i).toFixed(1) }) + (fixed ? `, ${t('cardFixed')}` : '') + (asks(c) ? `, ${t('cardUnsure')}` : '')}"` : ' tabindex="-1" aria-hidden="true"';
  return `<button type="button" class="seg${g.first ? '' : ' held'}${c.root === null ? ' nc' : ''}${fixed ? ' fixed' : ''}" data-i="${g.i}" data-t="${g.start.toFixed(3)}" style="width:${g.len / bar.count * 100}%"${label}>${name}${slashes.join('')}</button>`;
}
// Another theme's letters, turning the phone or resizing the window: the rows
// are fitted again.
const redraw = () => { if (song && song.chart && !views.result.hidden) drawChart(); };
let chartWidth = 0;
new ResizeObserver(() => {
  const w = sheetEl.clientWidth;
  if (w && w !== chartWidth) { chartWidth = w; redraw(); }
}).observe(sheetEl);
document.fonts.addEventListener('loadingdone', redraw);

// The options open above the chart, so a change is seen at once.
function showOptions(on) {
  $('options-panel').hidden = !on;
  $('options-btn').setAttribute('aria-expanded', String(on));
}
$('options-btn').addEventListener('click', () => showOptions($('options-panel').hidden));

// How the bars are counted.
document.querySelectorAll('[data-per]').forEach((b) => b.addEventListener('click', () => { song.per = Number(b.dataset.per); renderSheet(); }));
$('half-btn').addEventListener('click', () => { song.speed /= 2; renderSheet(); });
$('double-btn').addEventListener('click', () => { song.speed *= 2; renderSheet(); });

// The chord now, the next one and the beat now: lit on the chart, which
// follows the song while it plays.
let shownIndex = -2, shownBeat = -1;
function showNow(time) {
  const beat = song.chart ? beatAt(song.chart, time) : -1;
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
  sheetEl.querySelectorAll('.seg.now').forEach((b) => { b.classList.remove('now'); b.removeAttribute('aria-current'); });
  sheetEl.querySelectorAll(`.seg[data-i="${i}"]`).forEach((b) => { b.classList.add('now'); b.setAttribute('aria-current', 'true'); });
  if (playing && settings.sounds && prev !== -2 && now) playChord(now);
}
// The row playing stays in the upper part of the screen, with the next ones under it.
let rowShown = null;
function keepInView(row) {
  if (row === rowShown) return;
  rowShown = row;
  const r = row.getBoundingClientRect(), bottom = $('player-box').getBoundingClientRect().top;
  if (r.top < 8 || r.bottom + r.height > bottom) window.scrollBy({ top: r.top - window.innerHeight * 0.2, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

function jumpTo(time) {
  const was = playing;
  if (was) stopPlaying();
  position = Math.max(0, Math.min(song.seconds, time));
  shownIndex = -2;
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
  if (b.classList.contains('now')) { openEdit(i, sheetEl.querySelector(`.seg[data-i="${i}"]`)); return; }
  jumpTo(Number(b.dataset.t) + 0.001);
});

// --- PLAYING ---
let player = null, playing = false, position = 0, startedAt = 0, startedFrom = 0, ticker = null, endTimer = null;
function currentTime() {
  if (!playing) return position;
  return Math.min(song.seconds, startedFrom + (Tone.now() - startedAt));
}
async function play() {
  if (!song || song.reason === 'short') return;
  playing = true;
  showPlaying();
  await startAudio();
  if (!playing) return;
  if (settings.sounds) loadPiano();
  if (!player) player = new Tone.Player(new Tone.ToneAudioBuffer(song.buffer)).toDestination();
  if (position >= song.seconds - 0.05) position = 0;
  startedAt = Tone.now() + 0.08;
  startedFrom = position;
  player.start(startedAt, startedFrom);
  shownIndex = -2;
  clearInterval(ticker);
  ticker = setInterval(updatePosition, 40);
  clearTimeout(endTimer);
  endTimer = setTimeout(() => { position = song.seconds; stopPlaying(); updatePosition(); }, (song.seconds - startedFrom + 0.1) * 1000);
  keepScreenAwake(true);
  // The chord already sounding when you press Play.
  setTimeout(() => { if (playing && settings.sounds) { const c = song.chords[chordAt(song.chords, currentTime())]; if (c) playChord(c); } }, 90);
}
function stopPlaying() {
  if (playing) position = currentTime();
  playing = false;
  clearInterval(ticker); ticker = null;
  clearTimeout(endTimer);
  if (player) { try { player.stop(); } catch { /* not started */ } }
  if (rack) rack.instruments.piano.releaseAll();
  showPlaying();
  keepScreenAwake(false);
}
const toggle = () => (playing ? stopPlaying() : play());
playBtn.addEventListener('click', toggle);
function showPlaying() {
  playBtn.classList.toggle('playing', playing);
  playBtn.setAttribute('aria-pressed', String(playing));
  playLabel.textContent = t(playing ? 'pause' : 'play');
}

function updatePosition() {
  if (!song) return;
  const now = currentTime();
  if (song.chords.length) showNow(now);
  if (document.activeElement !== posSlider || playing) {
    posSlider.max = song.seconds.toFixed(1);
    posSlider.value = now.toFixed(1);
  }
  posSlider.style.setProperty('--fill', `calc(12px + (100% - 24px) * ${song.seconds ? now / song.seconds : 0})`);
  timesEl.textContent = `${formatTime(now)} / ${formatTime(song.seconds)}`;
  posSlider.setAttribute('aria-valuetext', `${formatTime(now)} / ${formatTime(song.seconds)}`);
}
posSlider.addEventListener('input', () => jumpTo(Number(posSlider.value)));

// The chords on a soft piano (Chord sounds, and Hear it while fixing).
let rack = null, rackLoading = null;
function loadPiano() {
  if (!rackLoading) rackLoading = createRack().then((r) => { rack = r; rack.setVolume(70); return r; }).catch((e) => { rackLoading = null; throw e; });
  return rackLoading;
}
function playChord(chord, length = null) {
  if (!rack) { loadPiano().catch(() => {}); return; }
  const notes = chordNotes(chord);
  if (!notes.length) return;
  const piano = rack.instruments.piano, at = Tone.now() + 0.02;
  piano.releaseAll(at);
  const dur = length || Math.min(2.5, Math.max(0.4, chord.end - chord.start));
  piano.triggerAttackRelease(notes.map(midiToFreq), dur, at, 0.45);
}
function setSounds(on) {
  settings.sounds = on;
  soundsSwitch.setAttribute('aria-checked', String(on));
  save();
  if (on && song) startAudio().then(loadPiano).catch(() => {});
  if (!on && rack) rack.instruments.piano.releaseAll();
}
soundsSwitch.addEventListener('click', () => setSounds(!settings.sounds));

// Keep the phone screen on while playing (where the browser allows it).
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
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && playing) keepScreenAwake(true);
});

// --- FIXING A CHORD ---
// Every change in the window starts again from the chords as they were when it
// opened (from), so trying a few never joins or loses its neighbours, and one
// Undo takes the whole window back.
let editing = -1, draft = null, allTypes = false, from = null, choices = [];
const remember = () => song.history.push({ chords: song.chords, fixed: new Set(song.fixed), anchors: song.anchors });
const rootNames = () => {
  // The 12 notes spelled as chords in this key would be.
  const out = [];
  for (let r = 0; r < 12; r++) out.push(chordName({ root: r, type: 'maj' }, song.key, solfege()).root);
  return out;
};
function openEdit(i, opener) {
  if (!song || !song.chords[i]) return;
  editing = i;
  const c = song.chords[i];
  draft = { root: c.root, type: c.type || 'maj', bass: c.bass };
  from = { chords: song.chords, fixed: new Set(song.fixed), i, changed: false };
  choices = asks(c) ? [{ root: c.root, type: c.type, bass: c.bass }, ...(c.others || [])] : [];
  allTypes = CHORD_TYPES.some((ty) => ty.more && ty.id === c.type);
  $('edit-title').textContent = tf('editTitle', { time: formatTime(c.start) });
  $('join-btn').disabled = i >= song.chords.length - 1;
  renderEdit();
  modals.open(editModal, opener);
}
function renderEdit() {
  const names = rootNames();
  $('unsure-row').hidden = !choices.length;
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
  setupCustomSelects();
}
const sameChord = (a, b) => a.root === b.root && (a.root === null || (a.type === b.type && (a.bass ?? null) === (b.bass ?? null)));
function applyDraft() {
  const c = from.chords[from.i];
  if (from.changed) { song.history.pop(); from.changed = false; }
  song.chords = from.chords;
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
$('root-grid').addEventListener('click', (e) => {
  const b = e.target.closest('[data-root]');
  if (!b) return;
  draft.root = Number(b.dataset.root);
  if (!draft.type) draft.type = 'maj';
  applyDraft(); renderEdit(); hearDraft();
  $('root-grid').querySelector(`[data-root="${draft.root}"]`).focus();
});
$('type-grid').addEventListener('click', (e) => {
  if (e.target.closest('[data-more]')) { allTypes = true; renderEdit(); $('type-grid').querySelector('[data-type="sus2"]').focus(); return; }
  const b = e.target.closest('[data-type]');
  if (!b) return;
  if (b.dataset.type === 'none') { draft.root = null; draft.bass = null; }
  else { if (draft.root === null) draft.root = song.chords[editing].root ?? (song.key ? song.key.tonic : 0); draft.type = b.dataset.type; }
  applyDraft(); renderEdit(); hearDraft();
  $('type-grid').querySelector(`[data-type="${b.dataset.type}"]`).focus();
});
$('bass-select').addEventListener('change', () => {
  const v = $('bass-select').value;
  draft.bass = v === '' ? null : Number(v);
  applyDraft(); hearDraft();
});
async function hearDraft() {
  if (draft.root === null) return;
  await startAudio();
  try { await loadPiano(); } catch { return; }
  playChord({ ...draft, start: 0, end: 1.5 }, 1.5);
}
$('hear-btn').addEventListener('click', hearDraft);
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
  if (editing >= 0 && asks(song.chords[editing])) {
    remember();
    song.chords = song.chords.map((c, i) => { if (i !== editing) return c; const { unsure, others, ...kept } = c; return kept; });
    renderSheet();
  }
  modals.hideAll();
});
$('undo-btn').addEventListener('click', () => {
  if (!song || !song.history.length) return;
  ({ chords: song.chords, fixed: song.fixed, anchors: song.anchors } = song.history.pop());
  renderSheet();
});

$('copy-btn').addEventListener('click', async () => {
  const head = song.key ? `${t('keyLabel')}: ${keyPlain(song.key)}\n` : '';
  const text = head + chartText(song.chart, (i) => (song.chords[i].root === null ? 'N.C.' : plainOf(song.chords[i])));
  try { await navigator.clipboard.writeText(text); $('copy-msg').textContent = t('copied'); } catch { $('copy-msg').textContent = t('copyFailed'); }
});

// --- GIVING IT A SONG ---
const fileInput = $('file-input');
$('choose-btn').addEventListener('click', () => fileInput.click());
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
$('yt-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const id = youtubeId($('yt-input').value);
  if (!id) { startError('ytBad'); return; }
  $('start-error').hidden = true;
  ytId = id;
  $('yt-frame').src = `https://www.youtube-nocookie.com/embed/${id}?enablejsapi=1&playsinline=1&rel=0&origin=${encodeURIComponent(location.origin)}`;
  $('yt-view').hidden = false;
  $('yt-find').focus();
});
// The whole song: from the start, until the video ends (or 10 minutes).
$('yt-find').addEventListener('click', () => {
  ytEnded = false;
  ytCommand('seekTo', [0, true]); ytCommand('playVideo');
  listenToVideo(Math.min(WHOLE_SONG_MAX, ytDuration > 0 ? Math.ceil(ytDuration) + 2 : WHOLE_SONG_MAX));
});
// Or 30 seconds from where the video is.
$('yt-short').addEventListener('click', () => { ytCommand('playVideo'); listenToVideo(LISTEN_SECONDS); });
// How long it will take, as soon as the player says how long the video is.
function showYtHow() {
  $('yt-whole-hint').textContent = ytDuration > 0 && ytDuration <= WHOLE_SONG_MAX ? tf('ytHowLong', { time: formatTime(ytDuration) }) : t('ytHow');
}
let ytDuration = 0, ytEnded = false;
$('yt-frame').addEventListener('load', () => {
  ytDuration = 0; showYtHow();
  const f = $('yt-frame');
  if (ytId && f.contentWindow) f.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1 }), 'https://www.youtube-nocookie.com');
});
window.addEventListener('message', (e) => {
  if (e.origin !== 'https://www.youtube-nocookie.com' || e.source !== $('yt-frame').contentWindow) return;
  let data; try { data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; }
  const info = data && data.info;
  if (!info || typeof info !== 'object') return;
  if (typeof info.duration === 'number' && info.duration > 0 && info.duration !== ytDuration) { ytDuration = info.duration; showYtHow(); }
  if (info.playerState === 0 && !ytEnded) { ytEnded = true; if (listener) listener.stop(); }
  if (info.playerState === 1) ytEnded = false;
});
$('yt-close').addEventListener('click', () => {
  ytId = ''; $('yt-frame').src = 'about:blank'; $('yt-view').hidden = true; $('yt-input').value = '';
  if (listener) cancelBusy();
});
$('stop-early-btn').addEventListener('click', () => { if (listener) listener.stop(); });
$('again-btn').addEventListener('click', () => {
  stopPlaying();
  if (player) { player.dispose(); player = null; }
  song = null; position = 0;
  show('start');
  $('choose-btn').focus();
});
// Drop a file anywhere on the start screen (computers).
const dropZone = $('drop-zone');
['dragenter', 'dragover'].forEach((ev) => document.addEventListener(ev, (e) => {
  if (views.start.hidden || !e.dataTransfer || ![...e.dataTransfer.types].includes('Files')) return;
  e.preventDefault(); dropZone.classList.add('dropping');
}));
['dragleave', 'drop'].forEach((ev) => document.addEventListener(ev, () => dropZone.classList.remove('dropping')));
document.addEventListener('drop', (e) => {
  if (views.start.hidden || !e.dataTransfer || !e.dataTransfer.files.length) return;
  e.preventDefault();
  openFile(e.dataTransfer.files[0]);
});

// --- SETTINGS, ABOUT AND PATREON WINDOWS ---
const modals = createModalManager({
  modals: [settingsModal, aboutModal, supportModal, editModal],
  escapeAction: (m) => (m === supportModal && support.locked() ? 'ignore' : 'hide'),
});
closeOnBackdrop(modals);
document.querySelectorAll('.modal-header .close-btn').forEach((b) => b.addEventListener('click', () => modals.hideAll()));
// Listening or playing counts as use, so the Patreon window never interrupts it.
const support = createSupportPrompt({ dialog: supportModal, modals, t, isBusy: () => playing || busy });
$('settings-btn').addEventListener('click', (e) => modals.open(settingsModal, e.currentTarget));
$('about-btn').addEventListener('click', (e) => modals.open(aboutModal, e.currentTarget));

themeSelect.innerHTML = THEMES.map(([value, key]) => `<option value="${value}" data-i18n="${key}"></option>`).join('');
langSelect.innerHTML = LANGUAGES.map((l) => `<option value="${l}">${LANGUAGE_NAMES[l]}</option>`).join('');
themeSelect.addEventListener('change', () => { settings.theme = themeSelect.value; applyTheme(settings.theme); redraw(); snake.redraw(); save(); saveLook({ theme: settings.theme }); });
langSelect.addEventListener('change', () => { settings.lang = langSelect.value; applyLanguage(); save(); saveLook({ lang: settings.lang }); });
namesSelect.addEventListener('change', () => { settings.names = namesSelect.value; save(); if (song) showResult(); });
watchLook((look) => {
  if (look.theme !== settings.theme) { settings.theme = themeSelect.value = look.theme; applyTheme(look.theme); redraw(); setupCustomSelects(); }
  if (look.lang !== settings.lang) { settings.lang = langSelect.value = look.lang; applyLanguage(); }
});

function applyLanguage() {
  i18n.apply();
  showPlaying();
  showYtHow();
  if (song) showResult();
  setupCustomSelects();
}

// --- KEYBOARD: Space play/pause, ← → chords, E fix, O choose a file ---
let spaceHandled = false;
document.addEventListener('keydown', (e) => {
  if (modals.current() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  const el = document.activeElement;
  const inSelect = !!(el && el.closest && el.closest('.custom-select'));
  if (inSelect || (el && el.tagName === 'INPUT' && el.type !== 'range')) return;
  // Snake: arrows or WASD turn, Space starts again.
  if (!views.busy.hidden && !$('game').hidden) {
    const dir = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' }[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (dir) { e.preventDefault(); snake.turn(dir); return; }
    if (e.key === ' ' && !snake.running && !(el && el.tagName === 'BUTTON')) { e.preventDefault(); snake.start(); return; }
  }
  const onResult = !views.result.hidden && song;
  if (e.key === ' ' && onResult) {
    e.preventDefault(); spaceHandled = true;
    if (!e.repeat) toggle();
    return;
  }
  if (onResult && el !== posSlider && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); step(e.key === 'ArrowLeft' ? -1 : 1); return; }
  if ((e.key === 'e' || e.key === 'E') && onResult && !e.repeat) {
    const i = chordAt(song.chords, currentTime());
    if (i >= 0) { e.preventDefault(); openEdit(i, sheetEl.querySelector(`.seg[data-i="${i}"]`)); }
  }
  if ((e.key === 'o' || e.key === 'O') && views.busy.hidden && !e.repeat) { stopPlaying(); fileInput.click(); }
});
document.addEventListener('keyup', (e) => { if (e.key === ' ' && spaceHandled) { e.preventDefault(); spaceHandled = false; } });

// --- START ---
applyTheme(settings.theme);
themeSelect.value = settings.theme;
langSelect.value = settings.lang;
namesSelect.value = settings.names;
soundsSwitch.setAttribute('aria-checked', String(settings.sounds));
$('check-switch').setAttribute('aria-checked', String(settings.check));
applyLanguage();
show('start');
registerHubWorker('../');
