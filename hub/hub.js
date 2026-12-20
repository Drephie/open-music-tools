/* hub/hub.js: the home page (spec: specs/hub.md): the tool cards, the About
 * and Settings windows, and the theme and language that every tool shares
 * (loadLook/saveLook in shared/ui/page.js). No Patreon window here: people
 * only pass through this page.
 */
import { LANGUAGES, mergeStrings, createI18n } from '../shared/ui/i18n.js';
import { HUB_STRINGS } from '../shared/ui/strings.js';
import { setupCustomSelects } from '../shared/ui/select.js';
import { createModalManager } from '../shared/ui/modal.js';
import { THEMES, LANGUAGE_NAMES, PATREON_URL, DESIGNER_URL, TIKTOK_URL, REPO_URL, applyTheme, closeOnBackdrop, loadLook, saveLook, watchLook } from '../shared/ui/page.js';
import { registerHubWorker } from '../shared/offline.js';
import { HUB_PAGE_STRINGS } from './strings.js';

const $ = (id) => document.getElementById(id);
const look = loadLook();

const i18n = createI18n({
  strings: mergeStrings(HUB_STRINGS, HUB_PAGE_STRINGS),
  getLang: () => look.lang,
  vars: { patreon: PATREON_URL, instagram: DESIGNER_URL, tiktok: TIKTOK_URL, repo: REPO_URL },
});
const { t } = i18n;

const main = document.querySelector('.hub-main');
const themeSelect = $('theme-select'), langSelect = $('lang-select');
const settingsModal = $('settings-modal'), aboutModal = $('about-modal');

// --- CARDS: every name fits its card, every card the same size ---
// Names share one size: the largest at which no word sticks out of its card.
// Then every card gets the height of the tallest, if any needs more than a square.
// The flagships (li.featured) are sized by the grid, so they aren't measured;
// on phones, where they are a narrow pair, their two names shrink together
// until both fit (--pair-name-size).
function fitCards() {
  const names = [...main.querySelectorAll('li:not(.featured) .tool-name')];
  const pair = [...main.querySelectorAll('li.featured .tool-name')];
  const cards = [...main.querySelectorAll('li:not(.featured) > .tool-card')];
  main.style.removeProperty('--name-size');
  main.style.setProperty('--card-h', '0px');
  let size = parseFloat(getComputedStyle(names[0]).fontSize);
  const fits = () => names.every((n) => n.scrollWidth <= n.clientWidth + 0.5);
  while (size > 10 && !fits()) {
    size -= 0.5;
    main.style.setProperty('--name-size', `${size}px`);
  }
  main.style.removeProperty('--pair-name-size');
  if (matchMedia('(max-width: 600px)').matches && pair.length) {
    let pairSize = parseFloat(getComputedStyle(pair[0]).fontSize);
    while (pairSize > 12 && !pair.every((n) => n.scrollWidth <= n.clientWidth + 0.5)) {
      pairSize -= 0.5;
      main.style.setProperty('--pair-name-size', `${pairSize}px`);
    }
  }
  const needed = (c) => c.scrollHeight + c.offsetHeight - c.clientHeight;   // plus the borders
  main.style.setProperty('--card-h', `${Math.ceil(Math.max(...cards.map(needed)))}px`);
}
let fitQueued = false;
function queueFit() {
  if (fitQueued) return;
  fitQueued = true;
  requestAnimationFrame(() => { fitQueued = false; fitCards(); });
}
new ResizeObserver(queueFit).observe(main);
// A theme's font loads the first time it is used: measure again once it has.
if (document.fonts) {
  document.fonts.ready.then(queueFit);
  document.fonts.addEventListener('loadingdone', queueFit);
}

// --- A TOOL IS FETCHED WHEN ITS CARD IS POINTED AT, TOUCHED OR REACHED WITH TAB ---
// Only on a first visit: later everything is on the device already (sw.js). It
// fetches the page, its styles and its scripts, never a sound, a model or a font.
const fetched = new Set();
async function fetchTool(url) {
  if (fetched.has(url) || navigator.serviceWorker?.controller || navigator.connection?.saveData) return;
  fetched.add(url);
  const page = new DOMParser().parseFromString(await (await fetch(url)).text(), 'text/html');
  for (const el of page.querySelectorAll('link[rel="stylesheet"], link[rel="modulepreload"], script[src]')) {
    fetch(new URL(el.getAttribute('href') || el.getAttribute('src'), url)).catch(() => {});
  }
}
const toolOf = (e) => e.target.closest('a.tool-card')?.href;
const fetchNow = (e) => { const url = toolOf(e); if (url) fetchTool(url).catch(() => { fetched.delete(url); }); };
let pointed = 0;
main.addEventListener('pointerover', (e) => {
  clearTimeout(pointed);
  // A mouse that only crosses a card on its way fetches nothing.
  if (e.pointerType === 'mouse') pointed = setTimeout(() => fetchNow(e), 80); else fetchNow(e);
});
main.addEventListener('pointerleave', () => clearTimeout(pointed));
main.addEventListener('focusin', fetchNow);

// --- SETTINGS AND ABOUT WINDOWS ---
const modals = createModalManager({ modals: [settingsModal, aboutModal] });
closeOnBackdrop(modals);
document.querySelectorAll('.modal-header .close-btn').forEach((b) => b.addEventListener('click', () => modals.hideAll()));
$('settings-btn').addEventListener('click', (e) => modals.open(settingsModal, e.currentTarget));
$('about-btn').addEventListener('click', (e) => modals.open(aboutModal, e.currentTarget));

themeSelect.innerHTML = THEMES.map(([value, key]) => `<option value="${value}" data-i18n="${key}"></option>`).join('');
langSelect.innerHTML = LANGUAGES.map((l) => `<option value="${l}">${LANGUAGE_NAMES[l]}</option>`).join('');
themeSelect.addEventListener('change', () => { setTheme(themeSelect.value); saveLook({ theme: look.theme }); });
langSelect.addEventListener('change', () => { setLanguage(langSelect.value); saveLook({ lang: look.lang }); });

function setTheme(theme) {
  look.theme = theme;
  themeSelect.value = theme;
  applyTheme(theme);
  queueFit();
}
// --- LANGUAGE FLAG (top right): the flag of the language in use, a tap opens the other two ---
// Flags keep their own colours (like Patreon's red): they are pictures, not theme parts.
const FLAGS = {
  en: '<rect width="60" height="40" fill="#012169"/><path d="M0 0l60 40M60 0L0 40" stroke="#fff" stroke-width="8"/><path d="M0 0l60 40M60 0L0 40" stroke="#c8102e" stroke-width="3"/><path d="M30 0v40M0 20h60" stroke="#fff" stroke-width="12"/><path d="M30 0v40M0 20h60" stroke="#c8102e" stroke-width="7"/>',
  it: '<rect width="20" height="40" fill="#009246"/><rect x="20" width="20" height="40" fill="#fff"/><rect x="40" width="20" height="40" fill="#ce2b37"/>',
  es: '<rect width="60" height="40" fill="#aa151b"/><rect y="10" width="60" height="20" fill="#f1bf00"/>',
};
const flag = (l) => `<svg class="flag" viewBox="0 0 60 40" aria-hidden="true">${FLAGS[l]}</svg>`;
const langBtn = $('lang-btn'), langMenu = $('lang-menu');
function showFlag() {
  langBtn.innerHTML = flag(look.lang);
  langBtn.setAttribute('aria-label', `${t('lang')}: ${LANGUAGE_NAMES[look.lang]}`);
  langMenu.innerHTML = LANGUAGES.map((l) => `<button role="menuitemradio" aria-checked="${l === look.lang}" data-lang="${l}">${flag(l)}<span>${LANGUAGE_NAMES[l]}</span></button>`).join('');
}
const openMenu = (open) => { langMenu.hidden = !open; langBtn.setAttribute('aria-expanded', String(open)); if (open) langMenu.querySelector('[aria-checked="true"]').focus(); };
langBtn.addEventListener('click', () => openMenu(langMenu.hidden));
langMenu.addEventListener('click', (e) => {
  const b = e.target.closest('[data-lang]');
  if (!b) return;
  openMenu(false); langBtn.focus();
  if (b.dataset.lang !== look.lang) { setLanguage(b.dataset.lang); saveLook({ lang: look.lang }); }
});
document.addEventListener('click', (e) => { if (!langMenu.hidden && !e.target.closest('.lang-pick')) openMenu(false); });
// A menu moves with the arrow keys (and Home / End), as screen-reader users expect.
langMenu.addEventListener('keydown', (e) => {
  const items = [...langMenu.querySelectorAll('[data-lang]')], i = items.indexOf(document.activeElement);
  const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 }[e.key];
  if (to === undefined) return;
  e.preventDefault();
  items[(to + items.length) % items.length].focus();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !langMenu.hidden) { openMenu(false); langBtn.focus(); } });

function setLanguage(lang) {
  look.lang = lang;
  langSelect.value = lang;
  showFlag();
  i18n.apply();
  setupCustomSelects();   // labels and option texts changed
  queueFit();
}

// Chosen in a tool open in another tab, or before coming Back to this page.
watchLook((next) => {
  if (next.theme !== look.theme) { setTheme(next.theme); setupCustomSelects(); }
  if (next.lang !== look.lang) setLanguage(next.lang);
});

// --- START ---
setTheme(look.theme);
setLanguage(look.lang);
registerHubWorker('./');
