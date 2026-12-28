/* legal/legal.js: the Privacy and cookies page, the Terms page and the Mission
 * page (plain documents; the Mission has no date). They share it: theme and language are the hub-wide choice
 * (page.js), the texts are in legal/strings.js, and the owner's details come
 * from legal/details.js (details not filled in yet show marked, in [brackets]).
 */
import { LANGUAGES, mergeStrings, createI18n } from '../shared/ui/i18n.js';
import { HUB_STRINGS } from '../shared/ui/strings.js';
import { setupCustomSelects } from '../shared/ui/select.js';
import { createModalManager } from '../shared/ui/modal.js';
import { THEMES, LANGUAGE_NAMES, PATREON_URL, DESIGNER_URL, TIKTOK_URL, REPO_URL, applyTheme, closeOnBackdrop, loadLook, saveLook, watchLook } from '../shared/ui/page.js';
import { registerHubWorker } from '../shared/offline.js';
import { startGlass } from '../shared/ui/glass.js';
import { LEGAL_STRINGS } from './strings.js';
import { LEGAL_DETAILS } from './details.js';

const $ = (id) => document.getElementById(id);
const look = loadLook();
const page = document.body.dataset.page;   // 'privacy', 'terms' or 'mission'

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const isTodo = (v) => typeof v === 'string' && /^\[.*\]$/.test(v);
const pick = (v) => (v && typeof v === 'object' ? v[look.lang] ?? v.en : v);
const show = (v) => (isTodo(v) ? `<span class="todo">${esc(v)}</span>` : esc(v).replace(/\S+@\S+/, (a) => `<span class="address">${a.replace('@', '@<wbr>')}</span>`));   // an address breaks after its @, never with a hyphen
// Getters, so a language change picks the right text of a detail given per language.
const details = {};
for (const k of Object.keys(LEGAL_DETAILS)) Object.defineProperty(details, k, { enumerable: true, get: () => show(pick(LEGAL_DETAILS[k])) });
const anyTodo = Object.values(LEGAL_DETAILS).some((v) => isTodo(pick(v)));

const i18n = createI18n({
  strings: mergeStrings(HUB_STRINGS, LEGAL_STRINGS),
  getLang: () => look.lang,
  vars: Object.defineProperties({ patreon: PATREON_URL, instagram: DESIGNER_URL, tiktok: TIKTOK_URL, repo: REPO_URL }, Object.getOwnPropertyDescriptors(details)),
});
const { t, interp } = i18n;

const settingsModal = $('settings-modal');
const modals = createModalManager({ modals: [settingsModal] });
closeOnBackdrop(modals);
document.querySelectorAll('.modal-header .close-btn').forEach((b) => b.addEventListener('click', () => modals.hideAll()));
$('settings-btn').addEventListener('click', (e) => modals.open(settingsModal, e.currentTarget));

const themeSelect = $('theme-select'), langSelect = $('lang-select');
themeSelect.innerHTML = THEMES.map(([value, key]) => `<option value="${value}" data-i18n="${key}"></option>`).join('');
langSelect.innerHTML = LANGUAGES.map((l) => `<option value="${l}">${LANGUAGE_NAMES[l]}</option>`).join('');
themeSelect.addEventListener('change', () => { setTheme(themeSelect.value); saveLook({ theme: look.theme }); });
langSelect.addEventListener('change', () => { setLanguage(langSelect.value); saveLook({ lang: look.lang }); });

function setTheme(theme) { look.theme = theme; themeSelect.value = theme; applyTheme(theme); }
function setLanguage(lang) {
  look.lang = lang;
  langSelect.value = lang;
  i18n.apply();
  if ($('updated')) {
    // The date in the reader's language ("24 novembre 2026"), not the ISO form.
    const day = new Date(`${LEGAL_DETAILS.updated}T12:00:00`);
    const shown = isNaN(day) ? LEGAL_DETAILS.updated : day.toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric' });
    $('updated').textContent = t('legalUpdated').replace('{updated}', shown);
    $('todo-note').hidden = !anyTodo;
  }
  setupCustomSelects();
}
watchLook((next) => {
  if (next.theme !== look.theme) { setTheme(next.theme); setupCustomSelects(); }
  if (next.lang !== look.lang) setLanguage(next.lang);
});

setTheme(look.theme);
setLanguage(look.lang);
startGlass();
registerHubWorker();
