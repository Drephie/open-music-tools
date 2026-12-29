/* shared/song-guide.js: Learn a song in Chordigits and Choordination (spec:
 * specs/song-guide.md). You give it a song; a layer over the stage then shows the chord to
 * play now (left), the next one (in the center, over the words), the one after it (right), what the hands do for each, the beats left and the words. The
 * layer is its own element, never named in shared/record-picture.js's list, so a video never
 * has it; the sound comes from ./guide-player.js, which the recorder doesn't take.
 * Loaded when the button is pressed first (import()); it brings ./song-guide.css itself.
 *
 *   createSongGuide(tool) -> guide      tool, what the page gives:
 *     name            'chordigits' | 'choordination' (./song-guide-rules.js)
 *     stage           the element the layer goes into (as big as the picture)
 *     dialog, options two empty windows (role="dialog") the page's modal manager knows
 *     openWindow(el, opener), closeWindows()
 *     lang(), solfege()
 *     hands(step, t, tf) -> HTML   what to do for a chord
 *     aim(step) -> HTML of an <svg> as big as the stage that marks the next choice, or ''
 *     room() -> { side, top, low }   where the band stands, in px from the stage's edges, as far
 *                     from the left as from the right; low: how far down it has to reach
 *     covered()       the tool's own buttons under the band: a video still shows them, but nobody
 *                     can press them, so the band has these two:
 *     record(opener), seconds()   start or stop a recording; how long it has run, or null
 *     ownRecord       true where the tool's own record button is not under the band
 *     settings(opener)   the tool's Settings
 *     played() -> the MIDI notes sounding, the lowest first, or null
 *     begin(plan), end()    the song's key and kinds of chord, and yours back
 *     setKey(key, held)     the song changes key. held: what is held now goes on as it is
 *     rest(on)        true while a song is read: no hand tracking, no sound
 *     fits            phones: false where nothing heavy may run while the camera reads hands
 *   await guide.styled      its stylesheet is there
 *   guide.open(opener)      the window to give it a song, or its options when there is one
 *   guide.on                a song is on the stage
 *   guide.busy              reading a song, or playing one: no Patreon window now
 *   guide.playing           for pageSound
 *   guide.bottom            how far down the band reaches, in px; 0 when there is none
 *   guide.escape(modal)     for the modal manager's escapeAction: true when it dealt with it
 *   await guide.countIn()   before a recording: silent from now on, goes to where the practice
 *                           last began and counts in; it comes back one beat before the song
 *   guide.recorded()        the recording is over: the song and the click are back
 *   guide.askClick(button)  the Record window opens: puts "Hear the click" before its first button
 *   guide.redraw()          after a change of language, theme, note names or hands
 *   guide.stop()            pause (the page is left)
 *   guide.key(e)            a keydown the tool doesn't use: true when it was for the guide
 *
 * The song and its words are never stored: only the settings are.
 */
import { decodeFile, listen, canListenToTab, canListenSilently } from './analysis.js';
import { formatTime } from './analysis-rules.js';
import { createYouTube } from './youtube.js';
import { readSongSound } from './song-reader.js';
import { isProject, readProject } from './project-file.js';
import { readSong } from './project.js';
import { readVoiceInfo, unpackVoice } from './voice-file.js';
import { canSplit, splitSong, joinVoice } from './stems.js';
import { canHearWords, hearWords, placeWords } from './lyrics.js';
import { matchText, fitWords, keepPace, knownShare, hasTimes, OTHER_SONG, layWords, wordAt } from './song-words.js';
import { guessLang } from './syllables.js';
import { moveChord, moveKey } from './chords.js';
import { layOut } from './bars.js';
import { createGuidePlayer, beatAfter } from './guide-player.js';
import { planGuide, stepInfo, isPlayed, stepAt, beatsLeft, guidePieces, pieceAt } from './song-guide-rules.js';
import { mergeStrings, createI18n } from './ui/i18n.js';
import { HUB_STRINGS } from './ui/strings.js';
import { prettyChordHtml, prettyChord } from './ui/accidentals.js';
import { loadSettings, saveSettings, showProblem, hideProblem } from './ui/page.js';
import { createSongWait } from './ui/song-wait.js';
import { GUIDE_STRINGS } from './song-guide-strings.js';

const sheet = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: new URL('./song-guide.css', import.meta.url).href });
const styled = new Promise((done) => { sheet.onload = sheet.onerror = done; });
document.head.append(sheet, Object.assign(document.createElement('link'), { rel: 'stylesheet', href: new URL('./ui/song-wait.css', import.meta.url).href }));

const LONGEST = 900, LONGEST_VIDEO = 600, EARLY_STOP = 15;   // s of a song, of a video, and before "Done, use this"
const ALL_HEARD = 0.98;      // shares of pasted words that were heard (as in the Karaoke Maker)
const SETTINGS_KEY = 'song-guide.settings.v1';
const ICON = {
  play: '<path d="M7 4.5v15l13-7.5z" fill="currentColor"/>', pause: '<rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor"/>',
  start: '<path d="M6 5v14"/><path d="M19 5.5 9.5 12l9.5 6.5z" fill="currentColor"/>', record: '<circle cx="12" cy="12" r="7" fill="currentColor" stroke="none"/>', stop: '<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  prev: '<path d="M14.5 5.5 8 12l6.5 6.5"/>', next: '<path d="M9.5 5.5 16 12l-6.5 6.5"/>', repeat: '<path d="M17 3l3 3-3 3"/><path d="M20 6H8a4 4 0 0 0-4 4v1"/><path d="M7 21l-3-3 3-3"/><path d="M4 18h12a4 4 0 0 0 4-4v-1"/>',
  click: '<path d="M8.5 3h7L19 21H5z"/><path d="M12 15l5-9"/>', options: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>', close: '<path d="M6 6l12 12M18 6 6 18"/>',
};
const svg = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[name]}</svg>`;
const escaped = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const yes = (x, other) => (typeof x === 'boolean' ? x : other), share = (x, other, lo = 0) => (Number.isInteger(x) && x >= lo && x <= 100 ? x : other);

export function createSongGuide(tool) {
  const s = loadSettings(SETTINGS_KEY);
  const settings = { click: yes(s.click, true), recClick: yes(s.recClick, false), song: yes(s.song, true), volume: share(s.volume, 50), voice: share(s.voice, 50), band: share(s.band, 50), speed: share(s.speed, 100, 50), waitMe: yes(s.waitMe, false), words: yes(s.words, true), ytSilent: yes(s.ytSilent, false) };
  const save = () => saveSettings(SETTINGS_KEY, settings);
  const { t, tf } = createI18n({ strings: mergeStrings(HUB_STRINGS, GUIDE_STRINGS), getLang: tool.lang });

  // --- WHAT IT DRAWS ---
  const { dialog, options } = tool;
  dialog.innerHTML = `<div class="modal-header"><h2 id="sg-title" data-sg="learnTitle"></h2><button class="close-btn" data-sg-aria="close">×</button></div>
    <div class="sg-view" data-view="start">
      <p class="sg-text" data-sg="lead"></p>
      <button class="sg-btn sg-main sg-choose" data-sg="chooseSong"></button>
      <form class="sg-yt" novalidate><label for="sg-link" data-sg="ytLabel"></label><div class="sg-row"><input id="sg-link" type="url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="youtube.com/watch?v=…"><button class="sg-btn" type="submit" data-sg="ytLoad"></button></div></form>
      <p class="sg-small sg-phone-tip" data-sg="youtubeTip"></p>
      <button class="sg-btn sg-project" data-sg="openProject"></button>
      <p class="sg-problem" role="alert" hidden></p>
      <p class="sg-small" data-sg="privacyLine"></p>
      <input class="sg-file" type="file" accept="audio/*,video/*,.mp3,.m4a,.aac,.wav,.flac,.ogg,.opus,.webm,.mp4,.mov,.omt" hidden><input class="sg-file-project" type="file" hidden>
    </div>
    <div class="sg-view" data-view="video">
      <div class="sg-frame"><iframe class="sg-video" title="YouTube" allow="autoplay; encrypted-media" referrerpolicy="strict-origin-when-cross-origin"></iframe></div>
      <div class="sg-before"><p class="sg-small sg-how"></p>
        <div class="sg-switch-row sg-silent-row"><span><label id="sg-silent-label" data-sg="ytSilent"></label><small data-sg="ytSilentHint"></small></span><button type="button" class="sg-switch sg-silent" role="switch" aria-labelledby="sg-silent-label"></button></div>
        <div class="sg-row"><button class="sg-btn sg-main sg-find" data-sg="ytFind"></button><button class="sg-btn sg-novideo" data-sg="ytClose"></button></div></div>
    </div>
    <div class="sg-view" data-view="busy">
      <div class="sg-wait"></div>
      <p class="sg-small sg-mic-off" data-sg="micOff"></p>
      <div class="sg-row"><button class="sg-btn sg-early" data-sg="stopEarly"></button><button class="sg-btn sg-cancel" data-sg="cancel"></button></div>
    </div>
    <div class="sg-view" data-view="ready">
      <p class="sg-name"></p>
      <h3 data-sg="ready"></h3>
      <p class="sg-text sg-exact"></p>
      <div class="sg-paste-box"><label for="sg-paste" data-sg="pasteLabel"></label><textarea id="sg-paste" class="sg-paste" rows="4" spellcheck="false"></textarea><p class="sg-small" data-sg="pasteHint"></p></div>
      <p class="sg-small sg-rest" role="status"></p>
      <button class="sg-btn sg-main sg-go"></button>
    </div>`;
  const slider = (id, key, min, step) => `<div class="sg-slide" data-row="${id}"><label for="sg-${id}" data-sg="${key}"></label><input id="sg-${id}" type="range" min="${min}" max="100" step="${step}"><output for="sg-${id}"></output></div>`;
  const switchRow = (id, key, hint) => `<div class="sg-switch-row"><span><label id="sg-${id}-label" data-sg="${key}"></label>${hint ? `<small data-sg="${hint}"></small>` : ''}</span><button type="button" class="sg-switch" data-switch="${id}" role="switch" aria-labelledby="sg-${id}-label"></button></div>`;
  options.innerHTML = `<div class="modal-header"><h2 id="sg-options-title" data-sg="options"></h2><button class="close-btn" data-sg-aria="close">×</button></div>
    <p class="sg-name"></p>
    ${switchRow('song', 'song')}${slider('volume', 'volSong', 0, 5)}${slider('voice', 'volVoice', 0, 5)}${slider('band', 'volBand', 0, 5)}<p class="sg-small sg-parts-later" data-sg="partsLater"></p>
    ${switchRow('click', 'click')}${slider('speed', 'speed', 50, 5)}${switchRow('repeat', 'repeat')}${switchRow('waitMe', 'waitMe', 'waitHint')}${switchRow('words', 'words')}
    <div class="sg-paste-box"><label for="sg-paste2" data-sg="pasteLabel"></label><textarea id="sg-paste2" class="sg-paste" rows="3" spellcheck="false"></textarea><button class="sg-btn sg-use" data-sg="useWords"></button></div>
    <p class="sg-small sg-said" role="status"></p>
    <p class="sg-small" data-sg="recNote"></p><p class="sg-small sg-keys" data-sg="keysNote"></p>
    <button class="sg-btn sg-another" data-sg="anotherSong"></button>`;
  const layer = document.createElement('div');
  layer.className = 'song-guide';
  layer.hidden = true;
  const card = (which) => `<div class="sg-card sg-${which}"><div class="sg-what"><p class="sg-label"><span data-sg="${which}"></span><svg class="sg-tick" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.6l4 4 8-9"/></svg></p><p class="sg-chord"></p>${which === 'next' ? '<div class="sg-dots" role="img"><i></i><i></i><i></i><i></i></div>' : ''}</div><div class="sg-hands"></div></div>`;
  const button = (name, key, icon = name) => `<button type="button" class="sg-ctl sg-${name}" data-sg-aria="${key}">${svg(icon)}</button>`;
  layer.innerHTML = `<div class="sg-aim" aria-hidden="true"></div><section class="sg-band" data-sg-aria="guideAria"><div class="sg-grid">${card('now')}${card('next')}${card('then')}<div class="sg-mid"><p class="sg-line"></p><p class="sg-after"></p></div>
    <div class="sg-bar"><div class="sg-side">${button('repeat', 'repeat')}${button('click', 'click')}${button('options', 'options')}${button('restart', 'toStart', 'start')}</div><div class="sg-main-ctl">${button('back', 'prevLine', 'prev')}${button('toggle', 'play', 'play')}${button('forth', 'nextLine', 'next')}</div><div class="sg-side">${button('record', 'record')}${button('gear', 'settings')}${button('leave', 'leave', 'close')}</div></div><div class="sg-pulse" aria-hidden="true"></div></div><p class="sg-tell" role="status"></p></section>`;
  tool.stage.append(layer);
  const d = (c) => dialog.querySelector(`.sg-${c}`), o = (c) => options.querySelector(`.sg-${c}`), l = (c) => layer.querySelector(`.sg-${c}`);
  const nowCard = l('now'), nextCard = l('next'), thenCard = l('then'), dots = [...l('dots').children];

  function relabel() {
    for (const root of [dialog, options, layer]) {
      root.querySelectorAll('[data-sg]').forEach((el) => { el.textContent = t(el.dataset.sg); });
      root.querySelectorAll('[data-sg-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.sgAria)); if (el.classList.contains('sg-ctl')) el.title = t(el.dataset.sgAria); });
      root.querySelectorAll('.sg-paste').forEach((el) => { el.placeholder = t('pasteHolder'); });
    }
    showHow(); showReady(); showControls(); showRest();
  }
  function show(view) {
    dialog.querySelectorAll('.sg-view').forEach((v) => { v.hidden = v.dataset.view !== view && !(v.dataset.view === 'video' && view === 'busy' && listener); });
    dialog.classList.toggle('sg-listening', view === 'busy' && !!listener);
    d('mic-off').hidden = d('early').hidden = !listener;
    const main = { start: d('choose'), video: d('find'), busy: d('cancel'), ready: d('go') }[view];
    if (dialog.contains(document.activeElement) || document.activeElement === document.body) main.focus({ preventScroll: true });
  }

  // --- GIVING IT A SONG ---
  // song: { title, buffer, seconds, chords, keys, beats, chart, shift, plan, words, lang, sound, parts, rows, pieces }
  let song = null, job = 0, busy = false, stopReading = null, listener = null, rest = null; // rest: { stop, say: a text's key, p }
  const player = createGuidePlayer({ onEnd: () => { showControls(); tell(t('theEnd')); } });
  const wait = createSongWait(d('wait'), { tool: () => t('learnTitle') });
  const mine = (my) => my === job;

  function problem(key, vars = {}) { busy = false; tool.rest(false); wait.live(false); showProblem(d('problem'), () => tf(key, vars)); show(yt.id && !song ? 'video' : 'start'); if (yt.id) dialog.querySelector('[data-view="start"]').hidden = false; }
  function startWork() {
    dropSong();
    hideProblem(d('problem'));
    busy = true; tool.rest(true);
    wait.sound(null);
    return ++job;
  }
  function cancelWork() {
    job++; busy = false;
    if (listener) { listener.cancel(); listener = null; yt.command('pauseVideo'); }
    if (stopReading) { stopReading.abort(); stopReading = null; }
    tool.rest(false);
    show(yt.id ? 'video' : 'start');
  }
  d('cancel').addEventListener('click', cancelWork);
  async function openFile(file) {
    if (!file) return;
    const my = startWork();
    wait.say(() => t('reading')); wait.progress(null);
    show('busy');
    try {
      let buffer, fields;
      if (/\.omt$/i.test(file.name) || isProject(new Uint8Array(await file.slice(0, 12).arrayBuffer()))) {
        wait.say(() => t('openingProject'));
        const project = readProject(await file.arrayBuffer());
        if (project && project.kind === 'chord-finder' && project.audio.byteLength) {
          const info = project.voice && readVoiceInfo(project.data.voice);
          buffer = await decodeFile(new Blob([project.audio], { type: String(project.data.audioType || '') }), info ? info.rate : 0);
          fields = readSong(project.data, buffer.duration);
          // Its voice comes with it: both volumes at once, with nothing to work out.
          const vocals = fields && info ? await unpackVoice({ blob: new Blob([project.voice], { type: 'audio/mpeg' }), ...info }, buffer).catch(() => null) : null;
          if (vocals) { const parts = joinVoice(buffer, vocals); parts.done.catch((e) => console.warn('music under the voice:', e.message)); fields.parts = { vocals, band: parts.instrumental }; }
        }
        if (!mine(my)) return;
        if (!fields) { problem('badProject'); return; }
        fields.lang = fields.wordsLang;
      } else {
        try { buffer = await decodeFile(file); } catch { if (mine(my)) problem('badFile'); return; }
        if (!mine(my)) return;
        if (buffer.duration > LONGEST) { problem('tooLong', { max: LONGEST / 60 }); return; }
        fields = await readChords(buffer, file.name.replace(/\.[a-z0-9]{2,4}$/i, ''), my);
        if (!fields) return;
      }
      ready(fields, buffer);
    } catch (e) { console.error(e); if (mine(my)) problem('failed'); }
  }
  async function readChords(buffer, title, my, video = false) {
    const on = (f) => (...args) => { if (mine(my)) f(...args); };
    stopReading = new AbortController();
    wait.say(() => t('loadingEngine')); wait.progress(0);
    const reading = wait.reading(buffer, { download: () => t('downloadFirst'), why: () => t('loadingWhy'), listening: () => t('listening'), then: () => t('thenPlay') });
    const fields = await readSongSound(buffer, { signal: stopReading.signal, onStage: on(reading.onStage), onProgress: on(reading.onProgress) });
    stopReading = null;
    if (!mine(my) || !fields) return null;
    if (fields.reason === 'short') { problem('tooShort'); return null; }
    if (video && fields.reason === 'silent') { problem('silentVideo'); return null; }
    return { ...fields, title, shift: 0, per: null, speed: 1, anchors: [], words: [] };
  }
  function ready(fields, buffer) {
    if (!fields.chords.some((c) => c.root !== null)) { problem('noChords'); return; }
    busy = false;
    const shift = fields.shift || 0;
    const chart = layOut(fields), chords = fields.chords.map((c) => moveChord(c, shift)), keys = fields.keys.map((k) => ({ ...k, key: k.key && moveKey(k.key, shift) }));
    song = { title: fields.title, buffer, seconds: buffer.duration, chart, shift, plan: planGuide({ tool: tool.name, chords, keys, chart }), words: (fields.words || []).filter((x) => x.words.length), lang: fields.lang || null, sound: null, parts: null };
    const strong = new Array(chart.beats.length).fill(false);
    chart.bars.forEach((b) => { if (b.count === chart.per || b !== chart.bars[0]) strong[b.first] = true; });
    song.strong = strong;
    player.setSong({ seconds: song.seconds, parts: [{ id: 'song', buffer }], beats: chart.beats.filter((b) => b < song.seconds), strong, semitones: shift });
    song.heard = song.words.length ? song.words : null; song.heardLang = song.lang;
    if (fields.parts) { giveParts(fields.parts); song.vocals = fields.parts.vocals; }
    lay();
    for (const el of [d('paste'), o('paste')]) el.value = '';
    yt.close(); d('yt').reset();
    tool.rest(!tool.fits);
    showReady(); showLevels();
    show('ready');
    song.working = theRest();
  }
  function lay() {
    const { steps } = song.plan, { beats } = song.chart, beat = beats.length > 1 ? (beats[beats.length - 1] - beats[0]) / (beats.length - 1) : 0.5;
    song.beat = beat;
    song.rows = song.words.length ? layWords({ lines: song.words, chords: steps, seconds: song.seconds, lang: song.lang || tool.lang(), beat }) : [];
    song.pieces = guidePieces(song.rows, song.chart, song.seconds);
    shown = { height: shown.height };
  }
  function giveParts({ vocals, band }) {
    song.parts = true;
    player.setParts([{ id: 'band', buffer: band }, { id: 'voice', buffer: vocals }]);
    showLevels();
  }

  // The voice out and the words, while the person reads or already plays. On phones only before the start.
  async function theRest() {
    const its = song, stop = new AbortController(), off = () => song !== its || stop.signal.aborted;
    const needWords = !its.words.length;
    if (its.parts && !needWords) return;
    rest = { stop, say: 'voiceOut', p: 0 };
    const at = (say) => (p) => { if (!off()) { rest.say = say; rest.p = p; showRest(); } };
    at('voiceOut')(0);
    try {
      if (!its.parts) {
        if (!canSplit()) throw new Error('old');
        const { vocals, instrumental } = await splitSong(its.buffer, { signal: stop.signal, onProgress: at('voiceOut') });
        if (off()) return;
        its.vocals = vocals;
        giveParts({ vocals, band: instrumental });
        tell(t('partsReady'));
      }
    } catch (e) { if (off()) return; console.warn('voice:', e.message); rest = null; if (d('paste').value.trim()) its.trouble = 'noTime'; showRest(); showReady(); tell(t('noVoice')); return; }
    if (needWords && its.vocals && canHearWords()) {
      try {
        at('findWords')(0);
        const { lines, lang, sound } = await hearWords(its.vocals, { model: 'usual', signal: stop.signal, onProgress: at('findWords') });
        if (off()) return;
        its.sound = sound;
        lines.forEach((x) => x.words.forEach((w) => { w.known = true; }));
        its.heard = sound ? fitWords(lines, sound.attacks, lang) : lines;
        its.heardLang = lang;
        if (lines.length) { its.words = its.heard; its.lang = lang; lay(); }
        tell(t(lines.length ? 'wordsReady' : 'noWords'));
      } catch (e) { if (off()) return; console.warn('words:', e.message); tell(t('noWords')); }
    }
    if (song !== its) return;
    rest = null;
    // Pasted while it listened: placed now, unless they are still being typed.
    const text = d('paste').value.trim();
    if (text && layer.hidden && document.activeElement !== d('paste')) await putWords(text);
    if (song === its) { showRest(); showReady(); }
  }
  // The person's words: laid on what was heard, then read along with the voice -> true when each
  // has its place. Otherwise they are never shown and nothing goes on with them: spread by guess
  // they stood over the wrong chords (Drephie, 2026-12-29).
  async function putWords(text) {
    const its = song, fail = (why) => { its.trouble = why; showRest(); tell(t(why)); return false; };
    its.trouble = null;
    const heard = its.heard || [], lang = guessLang(text) || its.heardLang || tool.lang();
    if (!hasTimes(heard, heard)) return fail('noTime');
    let lines = matchText(text, heard, { seconds: its.seconds, from: 0, lang, voice: its.sound && its.sound.on }).filter((x) => x.words.length);
    if (its.sound) lines = fitWords(lines, its.sound.attacks, lang);
    const part = knownShare(lines);
    if (part < OTHER_SONG) return fail('fewMatch');
    if (its.sound && part <= ALL_HEARD) {
      const stop = new AbortController();
      rest = { stop, say: 'placing', p: 0 }; showRest();
      try {
        const placed = await placeWords(lines, its.sound, { signal: stop.signal, onProgress: (p) => { if (rest) { rest.p = p; showRest(); } } });
        if (placed) lines = fitWords(keepPace(placed, lines, lang, its.sound.on).filter((x) => x.words.length), its.sound.attacks, lang);
      } catch (e) { if (e.message !== 'cancelled') console.warn('placing the words:', e.message); }
      if (song !== its) return false;
      rest = null;
    }
    its.words = lines; its.lang = lang; its.placed = text;
    lay(); showRest(); showReady();
    return true;
  }

  function showReady() {
    if (!song) return;
    const { changed, different } = song.plan;
    for (const el of [d('name'), o('name')]) el.textContent = song.title || '';
    d('exact').textContent = changed ? tf('someChanged', { n: changed, m: different }) : t('allExact');
    showGo();
    dialog.querySelector('.sg-paste-box').hidden = !!song.words.length && !song.heard;
  }
  // With words pasted, it only starts when each of them has its place.
  const pasted = () => d('paste').value.trim();
  function showGo() {
    if (!song) return;
    d('go').disabled = !!rest && !!pasted();
    d('go').textContent = t(!rest || pasted() ? 'start' : tool.fits || song.words.length ? 'startNow' : 'startNoWords');
  }
  function showRest() {
    showGo();
    const text = rest ? `${t(rest.say)} · ${Math.round(rest.p * 100)}%` : '';
    d('rest').textContent = rest ? `${text}. ${t(pasted() ? 'waitPlaced' : tool.fits ? 'whilePlay' : 'stopsRest')}` : song && song.trouble && pasted() ? t(song.trouble) : '';
    o('said').textContent = text || (song && song.trouble && o('paste').value.trim() ? t(song.trouble) : '');
    if (rest) tell(text, true); else if (told.working) tell('');
  }
  d('paste').addEventListener('input', () => { if (song) { song.trouble = null; showRest(); } });
  d('go').addEventListener('click', async () => {
    if (!song) return;
    const its = song, text = pasted();
    if (text && text !== its.placed) {
      if (rest || !await putWords(text) || song !== its || d('go').offsetParent === null) return;
    }
    if (!tool.fits && rest) { rest.stop.abort(); rest = null; }
    tool.rest(false);
    tool.closeWindows();
    begin();
  });
  function dropSong() {
    if (rest) { rest.stop.abort(); rest = null; }
    if (!song) return;
    const was = !layer.hidden;
    player.close();
    song = null; done.clear(); held = false; quiet = false;
    layer.hidden = true;
    cancelAnimationFrame(frame);
    tell('');
    if (was) { document.body.classList.remove('song-guided'); for (const el of tool.covered()) el.inert = false; tool.end(); }
  }

  d('choose').addEventListener('click', () => d('file').click());
  d('project').addEventListener('click', () => d('file-project').click());
  for (const el of [d('file'), d('file-project')]) el.addEventListener('change', () => { const [f] = el.files; el.value = ''; openFile(f); });
  dialog.addEventListener('dragover', (e) => { if ([...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
  dialog.addEventListener('drop', (e) => { if (!e.dataTransfer.files.length) return; e.preventDefault(); if (!busy) openFile(e.dataTransfer.files[0]); });

  // --- A YOUTUBE VIDEO (computers) ---
  const yt = createYouTube(d('video'), { onLength: () => showHow() });
  d('yt').hidden = !canListenToTab(); d('phone-tip').hidden = canListenToTab(); d('silent-row').hidden = !canListenSilently();
  function showHow() { d('how').textContent = yt.duration > 0 && yt.duration <= LONGEST_VIDEO ? tf('ytHowLong', { time: formatTime(yt.duration) }) : t('ytHow'); d('silent').setAttribute('aria-checked', String(settings.ytSilent)); }
  d('silent').addEventListener('click', () => { settings.ytSilent = !settings.ytSilent; save(); showHow(); });
  const link = dialog.querySelector('#sg-link');
  d('yt').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!yt.load(link.value)) { showProblem(d('problem'), () => t('ytBad')); link.focus(); link.select(); return; }
    hideProblem(d('problem'));
    show('video');
  });
  d('novideo').addEventListener('click', () => { yt.close(); show('start'); });
  d('find').addEventListener('click', () => listenToVideo(Math.min(LONGEST_VIDEO, yt.duration > 0 ? Math.ceil(yt.duration) + 2 : LONGEST_VIDEO)));
  d('early').addEventListener('click', () => { if (listener) listener.stop(); });
  async function listenToVideo(total) {
    const my = startWork();
    let tip = () => t('ytBusyTip'), buffer;
    const count = (x) => wait.progress(x / total, `${formatTime(x)} / ${formatTime(total)}`);
    const tells = (state) => wait.say(() => t({ away: 'ytWaiting', muted: 'ytMuted' }[state] || 'hearing'), state ? () => t({ away: 'ytAdTip', muted: 'ytMutedTip', quiet: 'ytQuietTip' }[state]) : tip);
    wait.live(true); tells(null); count(0);
    yt.unfollow();
    d('early').disabled = true;
    const ear = listener = listen('tab', {
      seconds: total, currentTab: true, silent: settings.ytSilent && canListenSilently(), hold: true,
      onStart({ silent }) {
        if (!mine(my)) return;
        tip = () => t(silent ? 'ytSilentTip' : 'ytBusyTip'); tells(null);
        yt.follow({ listener: ear, from: 0, silent, onState: tells, alive: () => listener === ear });
      },
      onStop: () => yt.command('pauseVideo'),
      onLevel: wait.level,
      onTime(x) { if (!mine(my)) return; count(x); d('early').disabled = x < EARLY_STOP; },
    });
    show('busy');
    try { buffer = await ear.done; } catch (e) {
      if (!mine(my)) return;
      listener = null; yt.command('pauseVideo');
      if (e && e.message === 'cancelled') cancelWork(); else problem({ denied: 'tabDenied', 'no-audio': 'tabNoAudio', unsupported: 'unsupported', 'too-short': 'heardTooLittle' }[e && e.message] || 'failed');
      return;
    }
    if (!mine(my)) return;
    listener = null; yt.command('pauseVideo');
    const title = yt.title || t('sourceYoutube');
    show('busy');
    try { const fields = await readChords(buffer, title, my, true); if (fields) ready(fields, buffer); } catch (e) { console.error(e); if (mine(my)) problem('failed'); }
  }

  // --- ON THE STAGE ---
  let goal = null;   // where it is going while it counts in
  let frame = 0, frames = 0, shown = {}, from = 0, repeat = false, held = false, quiet = false, counting = null, starting = false;
  // done: the steps already played. held: the song waits for a chord. from: where the practice last began.
  const done = new Set();
  let told = { text: '', until: 0, working: false };
  function tell(text, working = false) {
    if (working && told.until > performance.now()) return;
    told = { text, working, until: working || !text ? 0 : performance.now() + 6000 };
    l('tell').textContent = text;
  }
  // In the middle, over the tool's own buttons (Drephie, 2026-12-29): it is never in the video. Its height never
  // changes while a song plays, whatever the words, because the tool stands its wheels under it.
  function place() {
    const { side, top, low = 0 } = tool.room(), key = [side, top, low].map(Math.round).join();
    if (shown.place !== key) { shown.place = key; Object.entries({ side, top, low }).forEach(([k, v]) => layer.style.setProperty(`--sg-${k}`, `${Math.round(v)}px`)); }
    const h = l('band').offsetTop + l('band').offsetHeight;
    if (shown.height !== h) { shown.height = h; tool.stage.style.setProperty('--sg-bottom', `${h}px`); }
    const room = `${l('mid').clientWidth} ${l('mid').clientHeight}`;
    if (shown.room !== room) { shown.room = room; fitWordsIn(); }
  }
  function begin() {
    tool.begin(song.plan);
    layer.hidden = false;
    document.body.classList.add('song-guided');
    from = 0; goal = null; repeat = false; keyNow = null;
    l('record').hidden = !!tool.ownRecord;
    for (const el of tool.covered()) el.inert = true;
    relabel();
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(tick);
    l('toggle').focus({ preventScroll: true });
  }
  const nameOf = (step) => stepInfo(step, { solfege: tool.solfege() }).name;
  const keyId = (key) => (key.chromatic ? 'all' : `${key.rootIdx}_${key.scaleType}`);
  let keyNow = null;

  async function start(at, { count = true } = {}) {
    if (!song || starting) return;
    if (at >= song.seconds - 0.3) at = 0;
    goal = at;
    held = false; starting = true;
    for (const i of [...done]) if (song.plan.steps[i].end > at + 0.05) done.delete(i);
    try { await player.play(at, { clicks: count ? song.chart.per : 0 }); } catch (e) { console.error(e); tell(t('failed')); } finally { starting = false; }
    showControls();
  }
  // While it counts in, the song is already where it is going: its words are there to be read at once.
  const where = () => { const time = player.time(); if (goal !== null && !starting && time >= goal - 0.02) goal = null; return Math.max(0, goal === null ? time : goal); };
  function pause() { const at = where(), early = goal !== null; player.pause(); if (early) player.seek(at); goal = null; held = false; showControls(); }
  function toggle() { if (quiet) return; if (player.playing || held) pause(); else { from = where() >= song.seconds - 0.3 ? 0 : where(); start(from); } }
  function goTo(to) {
    const on = player.playing || held;
    held = false; from = to;
    if (on) start(to); else { goal = null; player.seek(to); for (const k of [...done]) if (song.plan.steps[k].end > to) done.delete(k); }
  }
  function jump(way) {
    if (quiet) return;
    const now = where(), i = pieceAt(song.pieces, now + 0.01), inside = now - song.pieces[i].start > 1.5;
    const to = song.pieces[Math.max(0, Math.min(song.pieces.length - 1, way < 0 && inside ? i : i + way))].start;
    goTo(to);
  }

  function chordHtml(step) { return step.rest ? escaped(t('letGo')) : prettyChordHtml(nameOf(step)); }
  function put(card, step, key) {
    if (card.dataset.step === key) return;
    card.dataset.step = key;
    const name = card.querySelector('.sg-chord');
    name.innerHTML = step ? chordHtml(step) : '';
    name.classList.toggle('sg-words-name', !step || !!step.rest);
    name.classList.toggle('sg-long', !!step && !step.rest && nameOf(step).length > 5);
    card.querySelector('.sg-hands').innerHTML = step && !step.rest ? tool.hands(step, t, tf) : '';
    card.classList.toggle('sg-none', !step);
  }
  // A line of words, each chord over the letter it falls on.
  function lineHtml(row) {
    if (!row) return '';
    const { steps } = song.plan, name = (i) => (steps[i].rest ? '' : `<b>${prettyChordHtml(nameOf(steps[i]))}</b>`);
    if (!row.words) return `<span class="sg-music">♪</span> ${row.chords.map((i) => (steps[i].rest ? '' : `<span class="sg-w sg-alone"><span class="sg-on">${name(i)}</span>&nbsp;</span>`)).join(' ')}`;
    return row.words.map((w) => {
      let html = '', at = 0;
      for (const c of w.chords) { html += escaped(w.text.slice(at, c.at)) + `<span class="sg-on">${name(c.i)}</span>`; at = Math.max(at, c.at); }
      return `<span class="sg-w${w.text ? '' : ' sg-alone'}">${html}${escaped(w.text.slice(at)) || (w.text ? '' : '&nbsp;')}</span>`;
    }).join(' ');
  }
  // The words' room never changes: a long line is written smaller, then on two rows in place of the line after it.
  function fitWordsIn() {
    const mid = l('mid'), line = l('line'), after = l('after');
    for (const [size, both] of [[1, 1], [0.9, 1], [0.8, 1], [1, 0], [0.9, 0], [0.8, 0], [0.7, 0], [0.6, 0], [0.5, 0]]) {
      mid.style.setProperty('--sg-fit', size); mid.classList.toggle('sg-only', !both);
      if (line.offsetHeight + after.offsetHeight + 4 <= mid.clientHeight && line.scrollWidth <= mid.clientWidth + 1) return;
    }
  }
  function drawWords(time) {
    const rows = settings.words ? song.rows : [];
    if (!rows.length) { if (shown.row !== 'none') { l('line').innerHTML = l('after').innerHTML = ''; shown.row = 'none'; } return; }
    const sung = rows.map((r, i) => i).filter((i) => !rows[i].heading);
    let k = 0;
    while (k + 1 < sung.length && time >= rows[sung[k + 1]].start - 0.25) k++;
    const id = `${sung[k]}`;
    if (shown.row !== id) { shown.row = id; shown.word = null; l('line').innerHTML = lineHtml(rows[sung[k]]); l('after').innerHTML = lineHtml(rows[sung[k + 1]]); fitWordsIn(); }
    const [r, w] = wordAt(rows, time), word = r === sung[k] ? w : r > sung[k] ? 999 : -1;
    if (shown.word !== word) { shown.word = word; [...l('line').querySelectorAll('.sg-w')].forEach((el, i) => el.classList.toggle('sg-sung', i <= word)); }
  }

  function tick() {
    frame = requestAnimationFrame(tick);
    if (!song) return;
    const { steps } = song.plan, { chart } = song, time = player.time(), playing = player.playing;
    if (told.until && performance.now() > told.until) { tell(''); showRest(); }
    if (!steps.length) return;
    const before = time < steps[0].start, i = before ? -1 : stepAt(steps, time + 0.01), now = steps[i] || null, next = steps[i + 1] || null;
    const left = next ? beatsLeft(chart, Math.max(0, time), next.start) : 0, toGo = next ? next.start - time : Infinity;

    // The song's key changes: from two beats before, what is held stays as it was; then the new one.
    const want = next && !next.rest && toGo < 2 * song.beat ? next : now && !now.rest ? now : next && !next.rest ? next : null;
    if (want && keyNow !== keyId(want.key)) { const first = keyNow === null; keyNow = keyId(want.key); tool.setKey(want.key, !first && want === next); }
    if (shown.step !== i) { if (now && !now.rest && shown.step !== undefined) tool.setKey(now.key, false); shown.step = i; }

    // Played right? The next chord may come up to a beat early.
    const notes = tool.played();
    if (now && !now.rest && isPlayed(now, notes)) done.add(i);
    if (next && !next.rest && toGo < song.beat && isPlayed(next, notes)) done.add(i + 1);
    if (now && now.rest) done.add(i);

    if (settings.waitMe && !quiet && !starting) {
      if (playing && now && !done.has(i) && time > now.start + Math.min(0.4, song.beat / 2)) { player.pause(); held = true; showControls(); tell(tf('waiting', { chord: prettyChord(nameOf(now)) })); } else if (held && (!now || done.has(i))) { held = false; tell(''); start(player.time(), { count: false }); }
    } else if (held) { held = false; showControls(); }
    if (repeat && playing && !quiet) {
      const piece = song.pieces[pieceAt(song.pieces, from)];
      if (time >= piece.end - 0.02) start(piece.start);
    }

    put(nowCard, now, `${i}`); put(nextCard, next, `${i + 1}`); put(thenCard, steps[i + 2] || null, `${i + 2}`);
    nowCard.classList.toggle('sg-done', !!now && !now.rest && done.has(i));
    nextCard.classList.toggle('sg-soon', playing && left > 0 && left <= 1);
    const lit = next ? Math.min(4, left) : 0;
    if (shown.lit !== lit) { shown.lit = lit; dots.forEach((el, k) => el.classList.toggle('sg-lit', k < lit)); l('dots').setAttribute('aria-label', tf('beatsAria', { n: left })); }
    drawWords(where());
    // Counting in: 4 3 2 1 in place of the chord of now, never over the words.
    const n = playing && time < player.begins - 0.02 ? Math.min(song.chart.per, Math.ceil((player.begins - time) / song.beat - 0.05)) : 0;
    if (shown.count !== n) { shown.count = n; l('mid').dataset.count = l('now').dataset.count = n || ''; }
    showRecord();
    if (counting && time >= player.begins - song.beat) { counting(); counting = null; }
    if (quiet) drawPulse(time, playing);
    const target = next && !next.rest && (toGo < 4 * song.beat || !playing) ? next : now && !now.rest && !done.has(i) ? now : null;
    if (shown.target !== target || ++frames % 20 === 0) {   // 20: a window or a wheel that changed its size
      shown.target = target;
      place();   // first: the wheels stand under the band, and the mark stands on the wheels
      const aim = target && tool.aim ? tool.aim(target) : '';
      if (shown.aim !== aim) { shown.aim = aim; l('aim').innerHTML = aim; }
    }
  }

  // A recording is silent, so its beat is seen: where the buttons were, one wide bar for each
  // beat of the measure, the first in another colour.
  function drawPulse(time, playing) {
    const { per, beats } = song.chart, el = l('pulse');
    if (el.children.length !== per) el.innerHTML = '<i></i>'.repeat(per);
    let on = -1;
    if (playing && time < player.begins - 0.02) on = per - Math.min(per, Math.ceil((player.begins - time) / song.beat - 0.05));
    else if (playing) {
      const b = beatAfter(beats, time + 0.02) - 1;
      let first = b;
      while (first >= 0 && !song.strong[first]) first--;
      if (b >= 0) on = first >= 0 ? (b - first) % per : (per - (song.strong.indexOf(true) - b) % per) % per;
    }
    if (shown.pulse !== on) { shown.pulse = on; [...el.children].forEach((x, k) => x.classList.toggle('sg-lit', k === on)); }
  }

  // --- THE CONTROLS ---
  function showRecord() {
    const s = tool.seconds(), text = s === null ? '' : formatTime(s);
    if (shown.record === text) return;
    const b = l('record');
    shown.record = text;
    b.innerHTML = `${svg(text ? 'stop' : 'record')}${text}`;
    b.classList.toggle('sg-running', !!text);
    b.dataset.sgAria = text ? 'stopRecord' : 'record'; b.title = t(b.dataset.sgAria); b.setAttribute('aria-label', b.title);
  }
  function showLevels() {
    player.setLevel('click', settings.click ? 0.7 : 0);
    player.setLevel('song', settings.song ? settings.volume / 100 : 0);
    player.setLevel('voice', settings.song ? settings.voice / 100 : 0);
    player.setLevel('band', settings.song ? settings.band / 100 : 0);
    player.setSpeed(settings.speed / 100);
  }
  function showControls() {
    const on = player.playing || held, b = l('toggle');
    if (b.dataset.on !== String(on)) { b.dataset.on = String(on); b.innerHTML = svg(on ? 'pause' : 'play'); }
    b.dataset.sgAria = on ? 'pause' : 'play'; b.title = t(b.dataset.sgAria); b.setAttribute('aria-label', b.title);
    l('repeat').setAttribute('aria-pressed', String(repeat)); l('click').setAttribute('aria-pressed', String(settings.click));
    layer.classList.toggle('sg-quiet', quiet);
    options.querySelectorAll('[data-switch]').forEach((x) => x.setAttribute('aria-checked', String(x.dataset.switch === 'repeat' ? repeat : settings[x.dataset.switch])));
    for (const id of ['volume', 'voice', 'band', 'speed']) {
      const row = options.querySelector(`[data-row="${id}"]`), input = row.querySelector('input'), v = settings[id], lo = Number(input.min);
      input.value = v; row.querySelector('output').textContent = `${v}%`; input.setAttribute('aria-valuetext', `${v}%`);
      input.style.setProperty('--fill', `calc(12px + (100% - 24px) * ${(v - lo) / (100 - lo)})`);
      if (id !== 'speed') row.hidden = !settings.song || (id === 'volume') === !!(song && song.parts);
    }
    o('parts-later').hidden = !settings.song || !!(song && song.parts);
    dialog.querySelectorAll('.sg-switch').forEach((x) => { if (x === d('silent')) x.setAttribute('aria-checked', String(settings.ytSilent)); });
  }
  options.addEventListener('click', (e) => {
    const b = e.target.closest('[data-switch]');
    if (!b) return;
    if (b.dataset.switch === 'repeat') { setRepeat(); return; }
    settings[b.dataset.switch] = !settings[b.dataset.switch];
    shown.row = null; save(); showLevels(); showControls();
  });
  options.addEventListener('input', (e) => { const id = e.target.id && e.target.id.slice(3); if (!['volume', 'voice', 'band', 'speed'].includes(id)) return; settings[id] = Number(e.target.value); if (id !== 'speed') showLevels(); showControls(); });
  options.addEventListener('change', (e) => { if (e.target.type === 'range') { save(); showLevels(); } });
  o('use').addEventListener('click', async () => {
    const its = song, text = o('paste').value.trim();
    if (!its || rest && rest.say === 'placing') return;
    if (!text) { o('paste').focus(); return; }
    its.trouble = null;
    if (rest) { o('use').disabled = true; try { await its.working; } finally { o('use').disabled = false; } if (song !== its) return; }
    if (await putWords(text) && song === its && o('use').offsetParent !== null) tool.closeWindows();
  });
  o('another').addEventListener('click', () => { dropSong(); show('start'); tool.openWindow(dialog, null); });
  l('toggle').addEventListener('click', toggle);
  l('back').addEventListener('click', () => jump(-1));
  l('forth').addEventListener('click', () => jump(1));
  l('restart').addEventListener('click', () => { if (!quiet) goTo(0); });
  l('record').addEventListener('click', (e) => tool.record(e.currentTarget));
  l('gear').addEventListener('click', (e) => { if (quiet) return; pause(); tool.settings(e.currentTarget); });
  function setRepeat() { if (!song) return; repeat = !repeat; if (repeat) from = song.pieces[pieceAt(song.pieces, where() + 0.01)].start; showControls(); }
  l('repeat').addEventListener('click', setRepeat);
  l('click').addEventListener('click', () => { settings.click = !settings.click; save(); showLevels(); showControls(); });
  l('options').addEventListener('click', (e) => { pause(); showControls(); tool.openWindow(options, e.currentTarget); });
  l('leave').addEventListener('click', () => { if (!quiet) dropSong(); });
  for (const w of [dialog, options]) w.querySelector('.close-btn').addEventListener('click', () => { if (w === dialog && busy) cancelWork(); tool.closeWindows(); });

  show('start');
  relabel();
  return {
    styled,
    open(opener) { if (song && !layer.hidden) { pause(); tool.openWindow(options, opener); return; } if (!song && !busy) show(yt.id ? 'video' : 'start'); tool.openWindow(dialog, opener); },
    get on() { return !!song && !layer.hidden; },
    get busy() { return busy || (!layer.hidden && !!song); },
    get playing() { return player.playing || !!listener; },
    get bottom() { return song && !layer.hidden ? shown.height || 0 : 0; },
    escape(modal) { if (modal !== dialog || !busy) return false; cancelWork(); return true; },
    countIn() {
      if (!song || layer.hidden) return Promise.resolve();
      pause();
      quiet = true;
      player.setQuiet(true, { click: settings.recClick });
      tell('');
      return new Promise((go) => { counting = go; start(from).then(() => { if (!player.playing && counting) { counting(); counting = null; } }); });
    },
    askClick(button) {
      const box = button.parentElement;
      box.querySelectorAll('.sg-rec-click').forEach((el) => el.remove());
      if (!song || layer.hidden) return;
      button.insertAdjacentHTML('beforebegin', `<label class="rec-voice sg-rec-click"><input type="checkbox"${settings.recClick ? ' checked' : ''}> <span>${escaped(t('recClick'))}</span></label><p class="${button.previousElementSibling.className} sg-rec-click">${escaped(t('recClickTip'))}</p>`);
      box.querySelector('.sg-rec-click input').addEventListener('change', (e) => { settings.recClick = e.target.checked; save(); });
    },
    recorded() { if (!quiet) return; quiet = false; pause(); player.setQuiet(false); if (counting) { counting(); counting = null; } },
    redraw() { shown = { height: shown.height }; delete nowCard.dataset.step; delete nextCard.dataset.step; delete thenCard.dataset.step; relabel(); wait.redraw(); },
    stop() { if (busy) cancelWork(); if (song) pause(); },
    key(e) {
      if (!song || layer.hidden || e.repeat) return false;
      if (e.code === 'KeyP') toggle(); else if (e.code === 'ArrowLeft') jump(-1); else if (e.code === 'ArrowRight') jump(1); else if (e.code === 'Home') { if (!quiet) goTo(0); } else return false;
      return true;
    },
  };
}
