/* The texts of every page in English, Spanish and Italian, as JSON, for
 * site-lists.py, which writes the Spanish and Italian pages with them.
 *   jsc -m tests/tools/page-strings.js -- metronome piano …   ('home' is the home page)
 * Prints { seo, pages: { folder: { en, es, it } } }.
 */
import { mergeStrings } from '../../shared/ui/i18n.js';
import { HUB_STRINGS } from '../../shared/ui/strings.js';
import { SEO } from '../../shared/ui/seo.js';

const pages = {};
for (const name of arguments) {
  let own;
  if (name === 'choordination') {   // its strings are inside its page
    const page = readFile('choordination/index.html');
    const from = page.indexOf('const STRINGS = {') + 'const STRINGS = '.length;
    own = [(0, eval)('(' + page.slice(from, page.indexOf('\n  };', from) + 4) + ')')];
  } else {
    const folder = { home: 'hub', mission: 'legal', privacy: 'legal', terms: 'legal' }[name] || name;
    own = Object.values(await import(`../../${folder}/strings.js`)).filter((v) => v && v.en && v.es && v.it);
  }
  pages[name] = mergeStrings(HUB_STRINGS, ...own);
}
print(JSON.stringify({ seo: SEO, pages }));
