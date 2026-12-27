/* chord-finder/syllables.js: where the syllables of a sung word begin, so a chord
 * can stand over the one it is played on. Pure. Tested by tests/chord-finder.html (and jsc).
 *
 *   syllables(word, lang) -> [0, 3, ...]   the place of each syllable's first letter
 *     lang: 'it', 'es' or 'en'; any other language is cut by the Italian rules.
 *     Punctuation stays with the syllable it touches. Italian and Spanish follow
 *     their spelling rules; English has none that always work, so it is a good guess.
 *   guessLang(text) -> 'it' | 'es' | 'en' | null   by its small words
 */
const bare = (ch) => ch.normalize('NFD')[0].toLowerCase();
const SMALL = {
  it: 'che di il la e non un una per sono mi ti si con del della nel come più ma è io tu lo le gli questo amore perché anche cosa solo'.split(' '),
  es: 'que de el la y no un una por soy me te se con del los las en como más pero es yo tú lo este amor porque también cosa solo mi para estoy'.split(' '),
  en: 'the and you i to a my me in it of is that your on for be we all love so this with don\'t just are i\'m when know but'.split(' '),
};
export function guessLang(text) {
  const words = text.toLowerCase().match(/[\p{L}'’]+/gu) || [], score = { it: 0, es: 0, en: 0 };
  for (const w of words) for (const l of Object.keys(score)) if (SMALL[l].includes(w.replace('’', '\''))) score[l]++;
  const best = Object.keys(score).sort((a, b) => score[b] - score[a])[0];
  return score[best] ? best : null;
}

// Consonants that begin a syllable together.
const PAIRS = {
  es: /^([pbcgf][rl]|[td]r|ch|ll|rr)$/,
  it: /^([pbcgf][rl]|[td]r|vr|ch|gh|gn|gl|s[bcdfgklmnpqrtv]|s[ctp][rhl]|sch|[cg]h[rl]|qu)$/,
  en: /^([pbcgfk][rl]|[tdw]r|ch|sh|th|wh|ph|qu|gh|s[cklmnptwq]|tw|dw|sch|s[ctp]r|spl|squ|thr|shr|chr|phr)$/,
};

function romance(w, lang) {
  // The vowels a syllable is built on: i and u lean on a stronger neighbour unless they carry the accent.
  const n = w.length, core = [];
  const raw = [...w], low = raw.map(bare);
  const vowel = (i) => i >= 0 && i < n && ('aeiou'.includes(low[i]) || (low[i] === 'y' && lang === 'es' && !'aeiou'.includes(low[i + 1] || '')));
  const weak = (i) => 'iuy'.includes(low[i]) && !/[íúìùÍÚÌÙ]/.test(raw[i]);
  for (let i = 0; i < n; i++) {
    if (!vowel(i)) continue;
    // qu, gu: the u is part of the consonant.
    if (low[i] === 'u' && (low[i - 1] === 'q' || (low[i - 1] === 'g' && (lang === 'it' ? vowel(i + 1) : 'ei'.includes(low[i + 1] || '-'))))) continue;
    const last = core[core.length - 1];
    if (last && last.to === i - 1 && i - last.from < 3 && (weak(i) || weak(i - 1))) { last.to = i; continue; }
    core.push({ from: i, to: i });
  }
  return core;
}
// Endings sung as one more syllable after a silent e: some-thing, love-ly.
const AFTER_E = /^(thing|things|times?|where|how|one|body|ly|ness|less|ful|ment|land|side|way|boy|girl|self)$/;
function english(w) {
  const low = [...w].map(bare), n = low.length, core = [];
  const letter = (i) => /[a-z]/.test(low[i] || '');
  const vowel = (i) => 'aeiou'.includes(low[i] || '-') || (low[i] === 'y' && i > 0 && letter(i - 1) && (!'aeiou'.includes(low[i + 1] || '-') || /^ying/.test(low.slice(i).join(''))));
  let end = n; while (end && !letter(end - 1)) end--;
  for (let i = 0; i < n; i++) {
    if (!vowel(i) || (low[i] === 'u' && low[i - 1] === 'q')) continue;
    const last = core[core.length - 1], pair = low[i - 1] + low[i], rest = low.slice(i, end).join('');
    if (last && last.to === i - 1) {
      const soft = 'cstg'.includes(low[i - 2] || '-');
      const split = rest === 'ing' || (/^(io|ia|iu)$/.test(pair) && !soft) || pair === 'eo' && low[i + 1] !== 'p' || (pair === 'ua' && low[i - 2] !== 'g') || (pair === 'ea' && /^ate/.test(rest)) || (pair === 'ie' && /^et/.test(rest)) || pair === 'uo' || (pair === 'oe' && rest !== 'e' && rest !== 'es');
      if (!split) { last.to = i; continue; }
    }
    // A silent e: at the end (but not ta-ble), in -es and -ed, and before some endings.
    if (low[i] === 'e' && core.length && last.to < i - 1) {
      if (i === end - 1 && !(low[i - 1] === 'l' && !vowel(i - 2) && low[i - 2] !== 'l')) continue;
      if (i === end - 2 && low[i + 1] === 's' && !/[szxgc]|[cs]h/.test(low[i - 1] + '') && low[i - 1] !== 'h') continue;
      if (i === end - 2 && low[i + 1] === 'd' && !'td'.includes(low[i - 1])) continue;
      if (AFTER_E.test(low.slice(i + 1, end).join(''))) continue;
    }
    core.push({ from: i, to: i });
  }
  return core;
}

export function syllables(word, lang = 'it') {
  const rules = PAIRS[lang] || PAIRS.it, core = lang === 'en' ? english(word) : romance(word, lang);
  const low = [...word].map(bare).join(''), out = [0];
  for (let k = 1; k < core.length; k++) {
    const from = core[k - 1].to + 1, to = core[k].from;
    const gap = low.slice(from, to);
    let take = gap.length ? 1 : 0; // one consonant begins the next syllable
    const at = gap.search(/[^a-z]/); // an apostrophe or a hyphen: cut after it
    if (at >= 0) take = gap.length - at - 1;
    else {
      for (let m = Math.min(3, gap.length); m >= 2; m--) if (rules.test(gap.slice(-m))) { take = m; break; }
      if (lang === 'en') {
        if (gap === 'ng' || gap === 'ck' || gap === 'x' || (gap === 'w' && from > 1) || (gap === 'th' && k === 1 && /^\W*with/.test(low))) take = 0; // with-in, with-out
        // An e left silent: the cut comes after it.
        const e = gap.lastIndexOf('e');
        if (e >= 0) take = gap.length - e - 1;
      }
    }
    out.push(to - take);
  }
  return out.filter((x, i) => !i || x > out[i - 1]);
}
