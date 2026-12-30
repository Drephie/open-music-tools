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
import { startLiquid } from './liquid.js';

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
let pointed = null;
main.addEventListener('pointerover', (e) => {
  pointed = e;
  if (e.pointerType !== 'mouse') { fetchNow(e); return; }
  // A mouse that only crosses a card on its way fetches nothing. The frame after the wait
  // hears of a mouse that has left, also when the page was busy (it is while it opens).
  setTimeout(() => requestAnimationFrame(() => { if (pointed === e) fetchNow(e); }), 80);
});
main.addEventListener('pointerleave', () => { pointed = null; });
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
  langBtn.title = `${t('lang')}: ${LANGUAGE_NAMES[look.lang]}`;
  langBtn.setAttribute('aria-label', langBtn.title);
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
document.addEventListener('click', (e) => {
  if (langMenu.hidden || e.target.closest('.lang-pick')) return;
  openMenu(false); e.preventDefault(); e.stopPropagation();
}, true);

// A menu moves with the arrow keys (and Home / End), as screen-reader users expect.
langMenu.addEventListener('keydown', (e) => {
  if (e.key === 'Tab') { langBtn.focus(); openMenu(false); return; }   // Tab goes on from the flag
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
}

// Chosen in a tool open in another tab, or before coming Back to this page.
watchLook((next) => {
  if (next.theme !== look.theme) { setTheme(next.theme); setupCustomSelects(); }
  if (next.lang !== look.lang) setLanguage(next.lang);
});

// --- THE MISSION OPENS IN ITS BOX ---
const mission = document.querySelector('.hub-mission'), missionToggle = mission.querySelector('.mission-toggle');
// The page is laid out once, at its full height. Then each frame only moves things that are
// already drawn: the box is uncovered from its top, and everything under it travels along.
// `at` goes from 0 (closed) to 1 (open) like a spring that doesn't bounce, so a second press
// halfway turns it around smoothly.
const missionWords = mission.querySelector('.mission-full-inner');
let missionRun = null, missionAt = 0;
const under = [];   // everything that comes after the mission on the page
for (let el = mission; el !== document.body; el = el.parentElement) {
  for (let next = el.nextElementSibling; next; next = next.nextElementSibling) if (!next.matches('script, [role="dialog"], .modal-backdrop')) under.push(next);
}
function drawMission(rise, radius) {   // rise: how many pixels are still covered
  mission.style.clipPath = `inset(0 0 ${rise}px 0 round ${radius})`;
  mission.style.setProperty('--rise', `${-rise}px`);
  for (const el of under) el.style.transform = `translateY(${-rise}px)`;
  missionWords.style.opacity = Math.max(0, Math.min(1, (missionAt - 0.2) / 0.6));
}
function endMission(open) {
  missionRun = null;
  missionAt = open ? 1 : 0;
  mission.classList.toggle('open', open);
  mission.classList.remove('moving');
  mission.style.clipPath = missionWords.style.opacity = '';
  mission.style.removeProperty('--rise');
  for (const el of under) el.style.transform = el.style.willChange = '';
}
missionToggle.addEventListener('click', () => {
  const open = missionToggle.getAttribute('aria-expanded') !== 'true';
  missionToggle.setAttribute('aria-expanded', String(open));
  const top = scrollY, moving = missionRun;
  let tall = moving?.tall;
  if (!moving) {
    const before = mission.offsetHeight;
    mission.classList.toggle('open');
    tall = Math.abs(mission.offsetHeight - before);
    mission.classList.add('open');
  }
  // Closing: the page ends up where the top of the box can be seen.
  const start = mission.getBoundingClientRect().top + top, room = document.documentElement.scrollHeight - innerHeight - tall;
  const goal = open ? top : Math.max(0, Math.min(top, start - 24, room));
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { endMission(open); scrollTo(0, goal); return; }
  const radius = getComputedStyle(mission).borderTopLeftRadius, to = open ? 1 : 0;
  const from = missionAt - to, speed = moving?.speed || 0, SPRING = 11;
  const run = missionRun = { tall, speed };
  mission.classList.add('moving');
  for (const el of under) el.style.willChange = 'transform';
  drawMission((1 - missionAt) * tall, radius);
  scrollTo(0, top);
  let began = 0;
  requestAnimationFrame(function step(now) {
    if (missionRun !== run) return;
    began ||= now;
    const s = (now - began) / 1000, pull = speed + SPRING * from, left = (from + pull * s) * Math.exp(-SPRING * s);
    missionAt = to + left;
    run.speed = (pull - SPRING * (from + pull * s)) * Math.exp(-SPRING * s);
    if (goal !== top) scrollTo(0, goal + (top - goal) * Math.max(0, Math.min(1, left / from)));
    if (Math.abs(left) * tall < 0.5 && s > 0.1) { endMission(open); if (goal !== top) scrollTo(0, goal); return; }
    drawMission((1 - missionAt) * tall, radius);
    requestAnimationFrame(step);
  });
});

// --- CONTACT: one message to Drephie, sent through the inbox of "Report a bug" ---
const contact = document.querySelector('.contact-box'), contactText = $('contact-text'), contactSend = contact.querySelector('[type="submit"]');
const say = (what) => contact.querySelectorAll('[data-say]').forEach((el) => { el.hidden = el.dataset.say !== what; });
contactText.addEventListener('input', () => say(''));
contact.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!contactText.value.trim()) { contactText.focus(); return; }
  say('sending');
  contactSend.disabled = true;
  window.sendToInbox(contactText.value, `Contact form on the home page\nLanguage: ${look.lang}`)
    .then(() => { contactText.value = ''; say('sent'); }, () => say('fail'))
    .finally(() => { contactSend.disabled = false; });
});

// --- START ---
setTheme(look.theme);
setLanguage(look.lang);
startLiquid(main);
registerHubWorker();
