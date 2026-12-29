/* shared/ui/i18n.js: translations for en, es and it.
 *
 *   LANGUAGES  ['en', 'es', 'it']
 *   urlLang()  'es' or 'it' on that language's pages (/es/metronome/, written by
 *              tests/tools/site-lists.py; search engines list them), 'en' with
 *              ?lang=en, else null. Not saved. The old ?lang=es and ?lang=it
 *              addresses go to those pages (look-early.js).
 *   mergeStrings(...dicts)  { en, es, it } dictionaries merged per language;
 *     later ones win. Usually mergeStrings(HUB_STRINGS, TOOL_STRINGS).
 *   const { t, interp, apply } = createI18n({ strings, getLang, vars })
 *     t(key)         the string in getLang()'s language, else English, else the key
 *     interp(str)    replaces {name} with vars.name (e.g. {repo}, {patreon})
 *     tf(key, values)  t(key) with each {name} replaced by values.name, e.g.
 *                    tf('lessonN', { n: 3 }); a {name} not in values stays as it is
 *     apply()        sets <html lang>, fills every [data-i18n] element's
 *                    innerHTML with interp(t(key)) and every [data-i18n-aria]
 *                    element's aria-label (and an icon button's title) with t(key), then the page's search
 *                    texts and canonical link (applySeo in seo.js), then the flat paragraphs (flat-text.js)
 *
 * Strings may contain HTML (links, <strong>); they are trusted, never user input.
 */

import { applySeo } from './seo.js';
import { flatText } from './flat-text.js';

export const LANGUAGES = ['en', 'es', 'it'];

export function urlLang() {
  try {
    const folder = location.pathname.split('/')[1];
    if (folder === 'es' || folder === 'it') return folder;
    const lang = new URLSearchParams(location.search).get('lang');
    return LANGUAGES.includes(lang) ? lang : null;
  } catch { return null; }
}

export function mergeStrings(...dicts) {
  const out = {};
  for (const dict of dicts) {
    for (const [lang, strings] of Object.entries(dict)) out[lang] = { ...out[lang], ...strings };
  }
  return out;
}

export function createI18n({ strings, getLang, vars = {} }) {
  const t = (key) => {
    const lang = getLang();
    return (strings[lang] && strings[lang][key]) ?? strings.en[key] ?? key;
  };
  const interp = (str) => {
    let out = String(str);
    for (const [name, value] of Object.entries(vars)) out = out.replaceAll(`{${name}}`, value);
    return out;
  };
  const apply = () => {
    document.documentElement.lang = getLang();
    document.querySelectorAll('[data-i18n]').forEach(el => {
      el.innerHTML = interp(t(el.getAttribute('data-i18n')));
    });
    document.querySelectorAll('[data-i18n-aria]').forEach(el => {
      const name = t(el.getAttribute('data-i18n-aria'));
      el.setAttribute('aria-label', name);
      // A button that is only a picture says its name when the mouse rests on it.
      if (el.matches('.icon-btn, .bug-start button') && !el.textContent.trim()) el.title = name;
    });
    applySeo(getLang(), urlLang());
    flatText();
  };
  const tf = (key, values) => t(key).replace(/\{(\w+)\}/g, (m, k) => (k in values ? values[k] : m));
  return { t, tf, interp, apply };
}
