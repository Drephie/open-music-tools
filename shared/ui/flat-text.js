/* shared/ui/flat-text.js: paragraphs flat on both sides (text-align: justify in page.css)
 * without wide holes between the words. The browser breaks long words at a syllable; that is
 * enough for most paragraphs. Where a line still stretches too much, or the last line is one
 * lonely word, this tries the paragraph with its letters a hair closer or wider (3 % of their
 * size at most, nobody sees it) and the spaces a little tighter, and keeps the best. When
 * nothing helps (a long address, a browser that can't break this language's words), that
 * paragraph is centered instead.
 *
 *   flatText()   i18n.js calls it when it writes the texts. From then on it looks by itself:
 *                a window or a hidden part opens, a lesson's text changes, another theme,
 *                another width. Always before the page is drawn, so nothing is seen moving.
 *   gaps(el)     { count, worst, wide, alone }: the lines, the widest space of the stretched lines, how many
 *                lines are over LIMIT (both in the font's own spaces), and whether the last
 *                line is one short word
 *
 * Test: tests/tools/text-test.py
 */
const LIMIT = 2.2, HOLE = 2.8, LONG_HOLE = 3.6;   // a line or a quarter of them may go over LIMIT, up to HOLE (LONG_HOLE from 6 lines: a long centered text reads worse)
const LETTERS = [0, 0.01, -0.01, -0.015, 0.02, -0.02, 0.03], WORDS = ['', '-0.04em'];
let done = new WeakMap();
let pen = null, started = false;

// On a turned page a long word is taller than wide. (The box can't say it: a nearly square one looks the same.)
function upright(el) {
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), range = document.createRange();
  for (let node; (node = walk.nextNode());) {
    const word = /\S{5,}/.exec(node.data);
    if (!word) continue;
    range.setStart(node, word.index);
    range.setEnd(node, word.index + 5);
    const [box] = range.getClientRects();
    if (box) return box.height > box.width;
  }
  return false;
}

export function gaps(el) {
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), range = document.createRange(), lines = [];
  // The Piano and Choordination turn their page on an upright phone, and a window may still be growing as it opens.
  const frame = el.getBoundingClientRect(), own = el.offsetWidth, turned = document.body.classList.contains('turned') && upright(el);
  const scale = (turned ? frame.height : frame.width) / own || 1;
  const flipped = document.body.classList.contains('flipped');
  for (let node; (node = walk.nextNode());) {
    if (node.parentElement.closest('.cdg-signs')) continue;   // Chordigits' pictures of the hands, inside its sentences
    for (const word of node.data.matchAll(/\S+/g)) {
      range.setStart(node, word.index);
      range.setEnd(node, word.index + word[0].length);
      for (const seen of range.getClientRects()) {
        const box = !turned ? seen : { width: seen.height, height: seen.width,
          ...(flipped ? { left: -seen.bottom, right: -seen.top, top: seen.left, bottom: seen.right } : { left: seen.top, right: seen.bottom, top: -seen.right, bottom: -seen.left }) };
        if (box.width < 0.5) continue;
        const line = lines[lines.length - 1], middle = box.top + box.height / 2;
        if (line && middle > line.top && middle < line.bottom && box.left >= line.right - 2) {
          if (box.left - line.right > 0.5) { line.spaces++; line.gap = Math.max(line.gap, box.left - line.right); }
          line.right = box.right;
        } else lines.push({ left: box.left, right: box.right, top: box.top, bottom: box.bottom, gap: 0, spaces: 0 });
      }
    }
  }
  if (lines.length < 2) return { worst: 1, wide: 0, alone: false, count: lines.length };
  const css = getComputedStyle(el);
  pen ??= document.createElement('canvas').getContext('2d');
  pen.font = `${css.fontStyle} ${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
  const space = pen.measureText(' ').width, edge = Math.max(...lines.map((l) => l.right)), last = lines.pop();
  const wide = lines.filter((l) => l.spaces && l.right > edge - 2).map((l) => l.gap / scale / space);   // a line that ends sooner has a break after it
  return {
    count: lines.length + 1,
    worst: Math.max(1, ...wide), wide: wide.filter((g) => g > LIMIT).length,
    alone: lines.length > 1 && !last.spaces && last.right - last.left < Math.min(60, el.clientWidth * 0.2),
  };
}

const holes = (g) => g.worst > (g.count > 5 ? LONG_HOLE : HOLE) || g.wide > Math.max(1, g.count / 4);
const badness = (g) => g.worst + g.wide * 0.5 + (g.alone ? 1.2 : 0);

function fit(el) {
  if (!el.offsetWidth) return;
  const css = getComputedStyle(el), key = [el.clientWidth, document.body.className, css.fontSize, css.fontFamily, document.documentElement.lang, el.textContent].join('|');
  if (done.get(el) === key) return;
  for (const p of ['letterSpacing', 'wordSpacing', 'textAlign', 'textWrap', 'webkitHyphens', 'hyphens']) el.style[p] = '';
  el.querySelectorAll('a, strong').forEach((n) => { n.style.webkitHyphens = n.style.hyphens = ''; });
  if (css.textAlign !== 'justify') return;
  done.set(el, key);
  let best = { g: gaps(el), letters: '', words: '', wrap: '' };
  best.cost = badness(best.g);
  if (!holes(best.g) && !best.g.alone) return;
  const own = parseFloat(css.letterSpacing) || 0, size = parseFloat(css.fontSize);
  const wear = ({ letters, words, wrap }) => { el.style.letterSpacing = letters; el.style.wordSpacing = words; el.style.textWrap = wrap; };
  const names = (hyphens) => el.querySelectorAll('a, strong').forEach((n) => { n.style.webkitHyphens = n.style.hyphens = hyphens; });
  const search = () => {
    for (const step of LETTERS) for (const words of WORDS) for (const wrap of ['', 'pretty']) {   // pretty: the browser keeps two words for the last line
      const way = { letters: step ? `${(own + step * size).toFixed(3)}px` : '', words, wrap };
      wear(way);
      const g = gaps(el), cost = badness(g) + Math.abs(step) * 20;   // the smallest change that does it
      if (cost < best.cost) best = { g, cost, ...way };
      if (!holes(g) && !g.alone) return;   // good enough: a window must open at once
    }
  };
  search();
  if (holes(best.g)) {   // then names and links may break too (the credits in the About windows)
    names('auto');
    wear(best);
    best.g = gaps(el);
    best.cost = badness(best.g);
    search();
  }
  wear(best);
  if (!holes(best.g)) return;
  wear({ letters: '', words: '', wrap: '' });
  names('');
  el.style.webkitHyphens = el.style.hyphens = 'manual';
  el.style.textAlign = 'center';
  el.style.textWrap = 'balance';
  if (gaps(el).alone) el.style.textWrap = 'pretty';   // browsers balance short texts only
}

const TEXTS = 'p, li, dd';
const look = (root = document) => root.querySelectorAll(TEXTS).forEach(fit);

export function flatText() {
  look();
  if (started) return;
  started = true;
  const again = () => { done = new WeakMap(); look(); };   // a font that arrives changes every line
  document.fonts.ready.then(again);
  document.fonts.addEventListener('loadingdone', again);
  let width = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; look(); } });
  // Another theme, or the page turned on its side (body's classes, in the camera tools and the Piano).
  const state = () => document.body.dataset.theme + document.body.className;
  let before = state();
  new MutationObserver(() => { if (state() !== before) { before = state(); look(); } }).observe(document.body, { attributes: true, attributeFilter: ['data-theme', 'class'] });
  // A part that opens. A window opens by its style; the page's other styles change all the time and are left alone.
  const opened = new MutationObserver((changes) => { for (const el of new Set(changes.map((c) => c.target))) if (el.offsetWidth) look(el); });
  opened.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hidden', 'open'] });
  document.querySelectorAll('[role="dialog"]').forEach((d) => opened.observe(d, { attributes: true, attributeFilter: ['style', 'hidden'] }));
  const rewritten = new MutationObserver((changes) => { for (const el of new Set(changes.map((c) => c.target))) if (el.matches(TEXTS)) fit(el); });
  document.querySelectorAll('.learn-text').forEach((el) => rewritten.observe(el, { childList: true }));
}
