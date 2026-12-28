/* shared/ui/page.js: helpers for the page of a hub tool (see page.css).
 *
 *   THEMES          [[value, HUB_STRINGS key], …] for the seven themes in themes.css,
 *                   in menu order: Liquid Glass (the default), Rouge, then A to Z;
 *                   in its season a seasonal theme (Christmas) joins the list
 *                   second, on every page, and the page's Settings get a note
 *                   under the theme picker (#season-note, string seasonNote)
 *   LANGUAGE_NAMES  { en: 'English', es: 'Español', it: 'Italiano' } (always
 *                   shown in their own language)
 *   PATREON_URL, DESIGNER_URL   for {patreon} in strings and the footer links
 *   TIKTOK_URL                  Drephie's TikTok, for {tiktok} in About texts
 *   REPO_URL                    the public code, for {repo} in strings
 *   loadSettings(key)           the object saved under key in localStorage, or {}
 *   saveSettings(key, data)     saves it; silently does nothing when storage is
 *                               unavailable (private mode, blocked storage)
 *   applyTheme(theme)           sets <body data-theme>, the browser bar's colour
 *                               (meta theme-color) to the theme's page colour, and
 *                               the tab's icon to the theme's colours (themeFavicon)
 *   themeFavicon()              recolours the page's favicon.svg (its dark ground,
 *                               white and light blue) with the theme's page colour,
 *                               --color-left and --color-right. A tool with a picture
 *                               for Liquid Glass names it in the link's data-liquid
 *                               (a PNG); every other theme keeps the recoloured SVG
 *
 * The theme and language are one choice for the whole hub (the home page and
 * every tool), saved in localStorage under LOOK_KEY:
 *   SEASONAL_THEMES, seasonalThemes(date)   themes offered only in their
 *                     season (Christmas, 1–27 Dec): [[value, key], …] in
 *                     season on that date
 *   loadLook(saved)   { theme, lang } for this page. A seasonal theme is
 *                     accepted in its season (it is in THEMES then); once the
 *                     season is over it is put back to Liquid Glass for every
 *                     page. ({ seasonal: true } is still accepted and changes
 *                     nothing now.) A value the hub has not
 *                     saved yet comes from `saved` (the tool's own settings
 *                     from before the hub shared them: { theme, lang }), and
 *                     is then passed on to the hub; else 'liquid' (Liquid
 *                     Glass, the default since 2026-12-05; Rouge before) and
 *                     the browser's own language when it is one of ours,
 *                     else English (browserLang; Drephie, 2026-11-19).
 *                     The address of a language's page (/es/…, /it/…; urlLang
 *                     in i18n.js) wins for that page, without being saved.
 *   browserLang()     'en', 'es' or 'it' from the browser's language list
 *                     (navigator.languages), read on the device: nothing is
 *                     sent anywhere and nothing is saved.
 *   saveLook(changes) saves { theme }, { lang } and/or { names } for every tool
 *   hubNames()        the note names chosen for the whole hub, 'solfege' (Do Re
 *                     Mi) or 'letters' (C D E); null when nobody has chosen.
 *                     A tool reads this first, then its own saved choice, then
 *                     the language (letters in English, Do Re Mi in Spanish and
 *                     Italian). Saved only when a person picks one:
 *                     saveLook({ names }), never from an old saved value.
 *   watchNames(fn)    fn('solfege' | 'letters') when they were chosen in
 *                     another tab, or before coming Back to this page. Redraw
 *                     only: don't save, don't stop sound or a round.
 *   watchLook(apply, options)  (options as loadLook's) calls apply({ theme, lang }) when another tab changes
 *                     them, and when the browser's Back or Forward button
 *                     brings this page back from its memory (it may show an
 *                     older choice). apply must do nothing if nothing changed.
 *   atLimit(button, on)         a − or + that can go no further: faded, but the
 *                               keyboard keeps its place on it (never `disabled`);
 *                               the caller makes sure a press then does nothing
 *   spaceIsFor(playBtn)        in a tool's Space key: true when the Tab key itself
 *                               brought the person to a button or link, so the browser
 *                               presses it; false: Space is the tool's own (play, stop),
 *                               and the button clicked last lets go of the focus
 *   tabbedTo(el)                el was reached with Tab (or an arrow inside its group)
 *   showProblem(el, say) / hideProblem(el) / retellProblem(el)   what went wrong, in a
 *                               .mic-msg line; say() gives the words
 *   waitTitle(text, tool)       how far a wait is ('45%'), in the browser tab's title, only
 *                               while the tab is hidden; '' or null: over, its own title
 *                               is back. waitTitle.done(t): it ended well, and a hidden
 *                               tab says so until it is seen
 *   soundLine(el, t)            the line about the piano's sound: asked(), done(),
 *                               failed(), retell(). Silent until a sound is asked for
 *   songSlider(input, { playing, show, jump })   where a song is, as a slider. While
 *                               a hand holds the handle it belongs to the hand: held()
 *                               (what this returns) is true, and the tool must not write
 *                               the slider's value; show() draws the handle's place. The
 *                               song plays on, and jump(seconds) is called once the
 *                               handle has rested for 150 ms or is let go. Arrow keys,
 *                               and a song that isn't playing, jump at once. A finger that
 *                               turns out to scroll the page puts everything back
 *   aboutAndHelp(modals)        the two windows every tool explains itself with (rules:
 *                               specs/design-rules.md). The tool's name (#title-btn, a
 *                               button in the h1) opens #about-modal; the "?" beside
 *                               Settings (#help-btn or .help-btn, only in a tool that
 *                               needs one) opens #help-modal. Both windows are in `modals`
 *   closeOnBackdrop(modals)     a tap outside the open window closes it, and only
 *                               that: the page under the finger doesn't get the tap
 *                               (modals: a shared/ui/modal.js manager)
 *   createSupportPrompt({ dialog, modals, t, isBusy, isWorking, storageKey, useMs, quietMs, everyMs })
 *     The Patreon window, shown only at a natural pause: the tool has been in
 *     use (isBusy() true, e.g. a metronome playing, a lesson running) for useMs
 *     in all (default 45 s), something just ended (isBusy() turned false), and
 *     nothing was touched for quietMs since (default 8 s). isWorking() true means the
 *     tool works by itself (reads a song, makes a file): that isn't use, and its result
 *     is never covered. It never takes a tap
 *     or a key, its × and Escape work at once, and its Continue button
 *     (.support-continue) gets the focus, which goes back to the button a keyboard was
 *     on. It opens at most once every everyMs
 *     (default 40 min, remembered in localStorage under storageKey, shared by
 *     the hub's tools by default) and never over another open window or on a
 *     hidden page. Markup: a .modal-overlay dialog managed by `modals` around a
 *     .centered-modal card. Strings: supportContinue. Returns { locked() }
 *     (always false now; kept so callers can still pass
 *     escapeAction: (m) => (m === dialog && prompt.locked() ? 'ignore' : 'hide').
 *
 * Only settings go in localStorage, never people's work (see CLAUDE.md).
 */

import { urlLang } from './i18n.js';

export const THEMES = [
  ['liquid', 'themeLiquid'], ['rouge', 'themeRouge'], ['bw', 'themeBw'], ['retro', 'themeRetro'], ['snap', 'themeSnap'],
  ['pink', 'themePink'], ['y2k', 'themeY2k'],
];
// Seasonal themes: [value, HUB_STRINGS key, [from month, day], [to month, day]],
// offered only in their season (the device's date, both days included) and
// in every page's theme list. Christmas: 1–27 Dec (Drephie, 2026-12-07:
// Choordination first; 2026-12-11: sitewide; 2026-12-28: gone after the 27th). Keep both lists in step with
// look-early.js, which sets the theme before the first paint.
export const SEASONAL_THEMES = [['christmas', 'themeChristmas', [12, 1], [12, 27]]];
export function seasonalThemes(date = new Date()) {
  const day = (date.getMonth() + 1) * 100 + date.getDate();
  return SEASONAL_THEMES.filter(([, , [fm, fd], [tm, td]]) => {
    const from = fm * 100 + fd, to = tm * 100 + td;
    return from <= to ? day >= from && day <= to : day >= from || day <= to;
  }).map(([value, key]) => [value, key]);
}
// In season, the seasonal themes join every theme list, second (after the default).
THEMES.splice(1, 0, ...seasonalThemes());
// …and Settings say so, under the theme picker (Drephie: "a little notice").
// The tool's own i18n translates it (seasonNote in strings.js).
if (typeof document !== 'undefined' && THEMES.some(([v]) => SEASONAL_THEMES.some(([s]) => s === v))) {
  const pick = document.getElementById('theme-select')?.closest('.custom-select');
  // Under the Theme | Language pair when there is one, so it runs the full width.
  if (pick && !document.getElementById('season-note')) (pick.closest('.pair') || pick).insertAdjacentHTML('afterend', '<p id="season-note" class="season-note" data-i18n="seasonNote">New for the holidays: a Christmas theme, here until 27 December.</p>');
  // Christmas hangs its string of lights along the top of every page (Drephie,
  // 2026-12-15). A page with its own #xmas-lights (Choordination) hangs it itself.
  if (document.querySelector('.tool-header, .hub-top') && !document.getElementById('xmas-lights')) {
    const lights = import('./xmas-lights.js').then((m) => m.mountPageLights()).catch(() => { /* only decoration */ });
    window.pageWaitsFor?.push(lights);   // the page opens with them (look-early.js)
  }
}
export const LANGUAGE_NAMES = { en: 'English', es: 'Español', it: 'Italiano' };
export const PATREON_URL = 'https://patreon.com/drephie';
export const DESIGNER_URL = 'https://instagram.com/drephie';
export const TIKTOK_URL = 'https://www.tiktok.com/@itsnotdre';
export const REPO_URL = 'https://github.com/Drephie/open-music-tools';


export function loadSettings(key) {
  try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
}
export function saveSettings(key, data) {
  try { localStorage.setItem(key, JSON.stringify(data)); } catch { /* storage unavailable */ }
}

export function applyTheme(theme) {
  document.body.setAttribute('data-theme', theme);
  const bar = document.querySelector('meta[name="theme-color"]');
  const page = getComputedStyle(document.body).getPropertyValue('--bg-page').trim();
  if (bar && page) bar.setAttribute('content', page);
  themeFavicon();
  // The page's own scroll bar belongs to <html>, which doesn't know the theme.
  document.documentElement.style.scrollbarColor = getComputedStyle(document.body).scrollbarColor;
}
// What each colour of a favicon.svg becomes in a theme: ground, lit white, lit blue, clear, white and black keys, a lit key.
const faviconRole = { '0f1419': '--bg-page', ffffff: '--color-left', '8ad4ff': '--color-right', f1f5f9: '--color-text', f3f5f8: '--key-white', '151b22': '--key-black', '8ad4fe': '--key-hand-right' };
const FAVICON_COLOURS = new RegExp(`#(${Object.keys(faviconRole).join('|')})\\b`, 'gi');
let faviconSvg;
export async function themeFavicon() {
  const link = document.querySelector('link[rel="icon"]');
  if (!link) return;
  link.dataset.svg ??= link.getAttribute('href');
  const picture = () => link.dataset.liquid && document.body.dataset.theme === 'liquid';
  if (picture()) { link.type = 'image/png'; link.href = link.dataset.liquid; return; }
  if (faviconSvg === undefined) faviconSvg = fetch(link.dataset.svg).then((r) => r.text()).catch(() => '');
  const svg = await faviconSvg;
  if (!svg || picture()) return;   // the theme may have changed while it loaded
  link.type = 'image/svg+xml';
  const cs = getComputedStyle(document.body);
  link.href = 'data:image/svg+xml,' + encodeURIComponent(svg.replace(FAVICON_COLOURS, (_, hex) => cs.getPropertyValue(faviconRole[hex.toLowerCase()]).trim() || `#${hex}`));
}

export const LOOK_KEY = 'open-music-tools.look.v1';
const validTheme = (v) => THEMES.some(([value]) => value === v);
const validLang = (v) => Object.keys(LANGUAGE_NAMES).includes(v);

export function loadLook(saved = {}, { seasonal = false } = {}) {
  const hub = loadSettings(LOOK_KEY);
  const passOn = {};
  // A seasonal theme whose season is over goes back to the default, everywhere.
  const now = seasonalThemes();
  if (SEASONAL_THEMES.some(([v]) => v === hub.theme) && !now.some(([v]) => v === hub.theme)) passOn.theme = 'liquid';
  // A seasonal theme in its season stays saved even on pages that don't offer it
  // (they show the default), so a visit there doesn't undo the choice.
  else if (!validTheme(hub.theme) && !now.some(([v]) => v === hub.theme) && validTheme(saved.theme)) passOn.theme = saved.theme;
  if (!validLang(hub.lang) && validLang(saved.lang)) passOn.lang = saved.lang;
  // Not saveLook: nobody picked it now, so the address keeps its language.
  if (Object.keys(passOn).length) saveSettings(LOOK_KEY, { ...hub, ...passOn });
  const offered = (v) => validTheme(v) || (seasonal && now.some(([value]) => value === v));
  return {
    theme: passOn.theme || (offered(hub.theme) ? hub.theme : 'liquid'),
    lang: urlLang() || (validLang(hub.lang) ? hub.lang : passOn.lang || browserLang()),
  };
}
export function browserLang() {
  let list = [];
  try { list = navigator.languages?.length ? navigator.languages : [navigator.language]; } catch { /* no navigator */ }
  for (const tag of list) {
    const lang = String(tag || '').slice(0, 2).toLowerCase();
    if (validLang(lang)) return lang;
  }
  return 'en';
}
const readNames = () => { const n = loadSettings(LOOK_KEY).names; return n === 'solfege' || n === 'letters' ? n : null; };
let namesSeen = null;   // the names this page shows, to notice a choice made elsewhere
export function hubNames() { return namesSeen = readNames(); }
export function watchNames(fn) {
  namesSeen = readNames();
  const look = () => {
    const n = readNames();
    if (n && n !== namesSeen) fn(n);
    namesSeen = n;
  };
  window.addEventListener('storage', (e) => { if (e.key === LOOK_KEY || e.key === null) look(); });
  window.addEventListener('pageshow', (e) => { if (e.persisted) look(); });
}
export function saveLook(changes) {
  if (changes.names) namesSeen = changes.names;
  saveSettings(LOOK_KEY, { ...loadSettings(LOOK_KEY), ...changes });
  // A language picked by hand replaces the one in the address: /es/piano/ becomes /it/piano/ or /piano/.
  if (changes.lang && urlLang()) {
    try {
      const url = new URL(location.href);
      url.searchParams.delete('lang');
      url.pathname = url.pathname.replace(/^\/(es|it)(?=\/)/, changes.lang === 'en' ? '' : `/${changes.lang}`);
      history.replaceState(history.state, '', url);
      const canonical = document.querySelector('link[rel="canonical"]');
      if (canonical) canonical.href = new URL(url.pathname, canonical.href).href;
    } catch { /* no history: the address keeps it */ }
  }
}
export function watchLook(apply, options) {
  window.addEventListener('storage', (e) => { if (e.key === LOOK_KEY || e.key === null) apply(loadLook({}, options)); });
  window.addEventListener('pageshow', (e) => { if (e.persisted) apply(loadLook({}, options)); });
}

export function createSupportPrompt({
  dialog, modals, t, isBusy = () => false, isWorking = () => false, storageKey = 'open-music-tools.supportPrompt',
  useMs = 45 * 1000, quietMs = 8000, everyMs = 40 * 60 * 1000,
}) {
  const continueBtn = dialog.querySelector('.support-continue');
  const closeBtn = dialog.querySelector('.support-close');

  const lastShown = () => { try { return Number(localStorage.getItem(storageKey)) || 0; } catch { return 0; } };
  const markShown = (now) => { try { localStorage.setItem(storageKey, String(now)); } catch { /* storage unavailable */ } };

  let back = null;
  function show(now) {
    markShown(now);
    // Someone on the keyboard gets their button back, whichever way the window closes.
    const a = document.activeElement;
    back = a && a !== document.body && a.matches(':focus-visible') ? a : null;
    modals.open(dialog, back);
    continueBtn.disabled = false;
    continueBtn.textContent = t('supportContinue');
    closeBtn.hidden = false;
    continueBtn.focus({ preventScroll: true });
  }
  const close = () => {
    modals.hideAll();
    if (!back && dialog.contains(document.activeElement)) document.activeElement.blur();   // it opened from no button
    back = null;
  };
  continueBtn.addEventListener('click', close);
  closeBtn.addEventListener('click', close);

  // A natural pause: the tool was really used (busy for useMs in all), something
  // just ended (busy, then not), and nothing has been touched for quietMs since.
  let used = 0, wasBusy = false, endedAt = 0, lastInput = Date.now(), lastTick = Date.now();
  const touched = () => { lastInput = Date.now(); };
  ['pointerdown', 'keydown', 'wheel'].forEach((ev) => window.addEventListener(ev, touched, { capture: true, passive: true }));
  setInterval(() => {
    const now = Date.now(), busy = isBusy();
    if (busy) { used += now - lastTick; endedAt = 0; } else if (wasBusy) endedAt = now;
    if (isWorking()) endedAt = 0;
    wasBusy = busy;
    lastTick = now;
    if (!endedAt || used < useMs || now - Math.max(endedAt, lastInput) < quietMs) return;
    if (document.hidden || modals.current()) return;
    if (lastShown() && now - lastShown() < everyMs) return;
    endedAt = 0;
    used = 0;
    show(now);
  }, 1000);
  return { locked: () => false };
}

// --- Space: the music's, or the button's the Tab key is on ---
// tabbed: the element the Tab key itself brought the focus to, outside windows. It is
// forgotten when the mouse is used or the tool is played with letters, digits or arrows;
// arrows inside one group of choices move it along. Focus moved by code never counts.
let tabbed = null, tabDown = false, groupStep = false, pointerLast = false;
const clicked = new WeakSet();
const GROUP = '[role=radiogroup], [role=tablist], .seg', PRESSED = 'button, a[href]';
export const tabbedTo = (el) => !!el && el === tabbed;
export function spaceIsFor(playBtn) {
  const el = document.activeElement;
  if (!el || el === playBtn) return false;
  if (el === tabbed && el.matches(PRESSED)) return true;
  if (clicked.has(el) && !el.matches('.note-col .note, .note-col.note')) el.blur();
  return false;
}
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('pointerdown', (e) => {
    tabbed = null; tabDown = groupStep = false; pointerLast = true;
    const b = e.target.closest?.(PRESSED);
    if (b) clicked.add(b);
  }, true);
  window.addEventListener('keydown', (e) => {
    pointerLast = groupStep = false;
    tabDown = e.key === 'Tab';
    if (tabDown || e.ctrlKey || e.metaKey || e.altKey) return;
    const arrow = /^(Arrow|Home$|End$)/.test(e.key);
    if (arrow && tabbed && document.activeElement === tabbed && tabbed.closest(GROUP)) { groupStep = true; return; }
    if (!/^([\p{L}\p{N}]|Arrow.+)$/u.test(e.key) || e.target.closest?.('[role=dialog], .custom-select, .past-side, input:not([type=range]), textarea')) return;
    tabbed = null;
  }, true);
  window.addEventListener('keyup', (e) => { if (e.key === 'Tab') tabDown = false; groupStep = false; }, true);
  window.addEventListener('focusin', (e) => {
    const el = e.target;
    if (pointerLast) clicked.add(el);
    if (tabDown) clicked.delete(el);
    if (el.closest('[role=dialog]')) return;
    if (tabDown || (groupStep && tabbed?.closest(GROUP)?.contains(el))) tabbed = el;
  }, true);
}

// What went wrong, in a .mic-msg line. say() gives the words, again after a change of
// language. The same problem twice: the line goes and comes back, so it is seen and read again.
const problems = new WeakMap();
export function showProblem(el, say) {
  hideProblem(el);
  problems.set(el, { say, frame: requestAnimationFrame(() => {
    el.textContent = say(); el.hidden = false;
    // On a phone the line can be below the screen, and it would look as if nothing happened.
    if (matchMedia('(max-width: 999px), (max-height: 500px)').matches && getComputedStyle(el).position !== 'fixed') el.scrollIntoView({ block: 'nearest' });
  }) });
}
export function hideProblem(el) {
  const p = problems.get(el);
  if (p) { cancelAnimationFrame(p.frame); problems.delete(el); }
  el.hidden = true;
  el.textContent = '';
}
export function retellProblem(el) { const p = problems.get(el); if (p && !el.hidden) el.textContent = p.say(); }

// The same, over the bottom of the page (class over-page): the page stays as it was.
// Gone at the next press, key or drop.
export function passingProblem(el, say) {
  showProblem(el, say);
  for (const ev of ['pointerdown', 'keydown', 'drop']) window.addEventListener(ev, () => hideProblem(el), { capture: true, once: true });
}
// How far a wait is, in the title of the browser's tab while the page can't be seen.
let ownTitle = '', putTitle = null, waitText = null, waitOver = false;
function showWaitTitle() {
  if (waitOver && !document.hidden) { waitText = null; waitOver = false; }
  if (document.title !== putTitle) ownTitle = document.title;   // also in a language chosen meanwhile
  const say = document.hidden && waitText, next = say || ownTitle;
  if (document.title !== next) document.title = next;
  putTitle = say ? document.title : null;
}
export function waitTitle(text, tool) {
  waitText = text ? `${text} · ${tool}` : null; waitOver = false;
  showWaitTitle();
}
waitTitle.done = (t) => { waitText = `${t('waitReady')} · ${t('title')}`; waitOver = true; showWaitTitle(); };
document.addEventListener('visibilitychange', showWaitTitle);
// A song file dropped anywhere on the page. can(): would it be taken now? take(file).
// While it is held over the page the start card (zone) is marked, or the open song
// it would replace (body.dropping, in page.css). The browser never leaves to show the file.
export function songDrop({ zone, onStart, can, take }) {
  const off = () => { zone.classList.remove('dropping'); document.body.classList.remove('dropping'); };
  const files = (e) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  for (const ev of ['dragenter', 'dragover']) document.addEventListener(ev, (e) => {
    if (!files(e)) return;
    e.preventDefault();
    const yes = can(), start = onStart();
    zone.classList.toggle('dropping', yes && start);
    document.body.classList.toggle('dropping', yes && !start);
  });
  document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) off(); });
  document.addEventListener('drop', (e) => {
    off();
    if (!files(e)) return;
    e.preventDefault();
    if (e.dataTransfer.files.length && can()) take(e.dataTransfer.files[0]);
  });
}

// "The sound didn't load" floats over a phone's page: a tap puts it away, so no finger presses a
// button it can't read. The next failure shows it again.
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('click', (e) => {
    const line = e.target.closest?.('.loading.mic-msg');
    if (line && !matchMedia('(min-width: 1000px)').matches) line.hidden = true;
  });
}

// The line about the piano's sound (#loading). A load nobody asked for fails in silence:
// the next press tries again. asked() when a sound is wanted and isn't there yet.
export function soundLine(el, t) {
  let wanted = false;
  const plain = () => { hideProblem(el); el.classList.remove('mic-msg'); el.setAttribute('role', 'status'); };
  return {
    asked() { wanted = true; plain(); el.textContent = t('loading'); el.hidden = false; },
    done() { plain(); },
    failed() { if (!wanted) return; plain(); el.classList.add('mic-msg'); el.setAttribute('role', 'alert'); showProblem(el, () => t('loadFailed')); },
    retell() { if (el.hidden) return; if (problems.has(el)) retellProblem(el); else el.textContent = t('loading'); },
  };
}

export function atLimit(button, on) {
  if (on) button.setAttribute('aria-disabled', 'true'); else button.removeAttribute('aria-disabled');
}

// A finger that starts on a slider and turns out to scroll the page (the browser then
// cancels the touch) leaves the slider where it was. Song sliders do it themselves.
const songSliders = new WeakSet();
if (typeof window !== 'undefined' && window.addEventListener) {
  const fingers = new Map();   // pointerId -> the slider under it and its value before
  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' && e.target.matches?.('input[type=range]') && !songSliders.has(e.target)) fingers.set(e.pointerId, { input: e.target, value: e.target.value });
  }, true);
  window.addEventListener('pointerup', (e) => fingers.delete(e.pointerId), true);
  window.addEventListener('pointercancel', (e) => {
    const was = fingers.get(e.pointerId);
    fingers.delete(e.pointerId);
    if (!was || was.input.value === was.value) return;
    was.input.value = was.value;
    for (const type of ['input', 'change']) was.input.dispatchEvent(new Event(type, { bubbles: true }));
  }, true);
}

export function songSlider(input, { playing, show, jump }) {
  songSliders.add(input);
  let held = false, moved = false, waiting = false, timer = 0, finger = null, from = 0, jumped = false;
  const go = () => { clearTimeout(timer); waiting = false; if (held) jumped = true; jump(Number(input.value)); };
  const letGo = () => {
    if (!held) return;
    held = false;
    clearTimeout(timer);
    // Moved and not heard yet, or the song ended under the hand: the handle's place counts.
    if (moved && (waiting || !playing())) go(); else show();
  };
  // The finger was scrolling the page: the song goes on where it was.
  const cancel = (e) => {
    if (!held || e.pointerId !== finger) return;
    clearTimeout(timer);
    held = moved = waiting = false;
    input.value = from;
    if (jumped) jump(from); else show();
  };
  input.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || input.disabled) return;
    held = true; moved = waiting = jumped = false;
    finger = e.pointerId; from = Number(input.value);
  });
  for (const ev of ['pointerup', 'blur']) window.addEventListener(ev, letGo);
  window.addEventListener('pointercancel', cancel);
  input.addEventListener('input', () => {
    if (!held || !playing()) { moved = true; go(); return; }
    moved = waiting = true;
    show();
    clearTimeout(timer);
    timer = setTimeout(() => { if (held && playing()) go(); }, 150);
  });
  return () => held;
}

export function closeOnBackdrop(modals) {
  // Caught first (window, capture phase), so a piano key, a beat dot or Start
  // under the finger isn't pressed too; the click that follows is dropped.
  let dropClick = false;
  window.addEventListener('pointerdown', (e) => {
    dropClick = false;
    const open = modals.current();
    const around = e.target === open && open.matches('.modal-overlay');   // the dark area is part of an overlay
    if (!open || open.style.display !== 'flex' || (open.contains(e.target) && !around)) return;
    if (open.querySelector('.select-arrow-active')) return;   // the click closes only the open list (select.js)
    if (e.target.closest?.('#mic-notice')) return;   // the microphone's card lies over the window (mic-notice.js)
    if (!modals.dismiss()) return;   // a window that has to be answered stays
    e.preventDefault();
    e.stopImmediatePropagation();
    dropClick = true;
  }, true);
  window.addEventListener('click', (e) => {
    if (!dropClick) return;
    dropClick = false;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
}

// --- ABOUT (the tool's name) AND HELP (the "?") ---
export function aboutAndHelp(modals) {
  const opens = (buttons, id) => document.querySelectorAll(buttons).forEach((b) => b.addEventListener('click', () => {
    const win = document.getElementById(id);
    modals.open(win, b);
    win.scrollTop = 0;   // on a short screen the focused button would scroll the first line away
  }));
  opens('#title-btn', 'about-modal');
  opens('#help-btn, .help-btn', 'help-modal');
}

// --- THE HOUSE BUTTON ---
// When the page before this one is the home page, the house goes back to it: where you
// were on it, on the card you opened. Otherwise it is a plain link.
function homeEntry(link) {
  const nav = window.navigation, now = nav?.currentEntry, entry = now && now.index > 0 ? nav.entries()[now.index - 1] : null;
  return entry?.url && new URL(entry.url).pathname === new URL(link.href).pathname ? entry : null;
}
export function goHome(link) {
  const entry = homeEntry(link);
  if (!entry) { location.href = link.href; return; }
  const jump = window.navigation.traverseTo(entry.key);   // cancelled by the person, or clicked twice: no error
  jump.committed.catch(() => {}); jump.finished.catch(() => {});
}
document.addEventListener('click', (e) => {
  const link = e.target.closest?.('a[href="../"]');
  if (!link || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !homeEntry(link)) return;
  e.preventDefault();
  goHome(link);
});

// No ghost picture when a card, a button that is a link, or a picture is dragged (page.css does
// it for Chrome and Safari). Links in sentences can still be dragged.
document.addEventListener('dragstart', (e) => { if (e.target.closest?.('a.tool-card, a.icon-btn, a.btn, img')) e.preventDefault(); });
