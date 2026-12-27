#!/usr/bin/env python3
"""Are the texts good to read? Measured in the Chrome on this Mac, on every page and in
every window, in the three languages, on a computer and on phones. Run it from the repo
root after changing a text, a font, a width or the text rules in shared/ui/page.css:

    python3 tests/tools/text-test.py              everything (about 4 minutes; name a third of
                                               the pages in each of three terminals to be quicker)
    python3 tests/tools/text-test.py privacy/     one page or more ("home" is the home page)
    python3 tests/tools/text-test.py --theme=retro     another theme (its font is another width)
    python3 tests/tools/text-test.py --all        also lists every text of 2 lines or more

A justified line (flat on both sides) may stretch its spaces to WIDE times the font's own
space; one line, or a quarter of them, to WIDE_HERE (WIDE_LONG in a text of 6 lines or more); nothing is cut off at the sides.
A last line of one short word is only a note: on small phones a few can't be helped. Windows and
hidden parts are shown by force, so a few are measured without what is usually in them.
"""
import functools
import http.server
import json
import pathlib
import sys
import threading
import time

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from chrome import Chrome  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
WIDE, WIDE_HERE, WIDE_LONG = 2.2, 2.8, 3.6
SIZES = ((1440, 900), (390, 763), (320, 568))


class Quiet(http.server.SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, *args):
        pass


class Site(http.server.ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 128   # a page asks for 30 files at once

    def handle_error(self, request, address):
        pass   # the browser hung up


site = Site(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT))
threading.Thread(target=site.serve_forever, daemon=True).start()
HOME = f'http://localhost:{site.server_port}/'
PAGES = ['home'] + sorted(p.parent.name + '/' for p in ROOT.glob('*/index.html') if p.parent.name not in ('tests', 'pitch-detector', 'es', 'it'))

MEASURE = r"""(async () => {
  const drawn = () => new Promise((go) => setTimeout(go, 0));   // flat-text.js has looked
  const found = [], seen = new Set(), pen = document.createElement('canvas').getContext('2d');
  const words = (e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim().length > 1);
  function lines(e) {   // every word's box, in lines: [{ left, right, gaps, text }]
    const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), out = [], r = document.createRange(), f = e.getBoundingClientRect(), turned = document.body.classList.contains('turned') && !!e.closest('#stage, #container');   // a page turned on its side
    for (let n; (n = walk.nextNode());) if (!n.parentElement.closest('.cdg-signs')) for (const m of n.data.matchAll(/\S+/g)) {
      r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
      const parts = [...r.getClientRects()].map((b) => (!turned ? b : document.body.classList.contains('flipped') ? { left: -b.bottom, right: -b.top, top: b.left, width: b.height, height: b.width } : { left: b.top, right: b.bottom, top: -b.right, width: b.height, height: b.width })).filter((b) => b.width > 0.5);
      parts.forEach((b, i) => {
        const last = out[out.length - 1], mid = b.top + b.height / 2;
        if (last && mid < last.bottom && mid > last.top && b.left >= last.right - 2) {
          if (b.left - last.right > 0.5) last.gaps.push(b.left - last.right);
          last.right = b.right; last.text += (i ? '' : ' ') + m[0]; last.words++;
        } else out.push({ left: b.left, right: b.right, top: b.top, bottom: b.top + b.height, gaps: [], text: i ? '…' + m[0] : m[0], words: 1 });
      });
    }
    return out;
  }
  function look(where) {
    for (const e of document.querySelectorAll('body *')) {
      const c = getComputedStyle(e);
      if (!words(e) || e.closest('button, .btn, a, label, h1, h2, h3') || c.display === 'inline' || e.offsetWidth < 20 || c.visibility === 'hidden' || e.closest('script, style, select, textarea, svg, .visually-hidden')) continue;
      const l = lines(e);
      if (l.length < 2) continue;
      const key = (e.id || e.className) + e.textContent;
      if (seen.has(key)) continue;
      seen.add(key);
      pen.font = `${c.fontStyle} ${c.fontWeight} ${c.fontSize} ${c.fontFamily}`;
      const space = pen.measureText(' ').width;
      const edge = Math.max(...l.map((x) => x.right));   // a line that ends sooner has a break after it, it isn't stretched
      const wide = c.textAlign !== 'justify' ? [] : l.slice(0, -1).filter((x) => x.right > edge - 2).map((x) => [x.gaps.length ? Math.max(...x.gaps) / space : 0, x.text]).filter((x) => x[0] > %WIDE%);
      const end = l[l.length - 1], box = { left: Math.min(...l.map((x) => x.left)), width: e.offsetWidth }, real = e.getBoundingClientRect();
      found.push({ where, what: (e.id ? '#' + e.id : e.tagName.toLowerCase() + '.' + String(e.className).trim().split(/\s+/).join('.')), align: c.textAlign, lines: l.length, width: Math.round(box.width),
        wide: wide.map(([n, s]) => [Math.round(n * 10) / 10, s]), alone: l.length > 2 && !end.gaps.length && end.right - end.left < Math.min(60, box.width * 0.2) ? end.text : '',
        cut: real.width === box.width && l.some((x) => x.right > real.right + 2 || x.left < real.left - 2), text: e.textContent.trim().replace(/\s+/g, ' ').slice(0, 50), hyphens: l.filter((x) => x.text.startsWith('…')).length });
    }
  }
  look('page');
  for (const d of document.querySelectorAll('[role=dialog]')) {
    if (getComputedStyle(d).display !== 'none') continue;
    d.style.display = 'flex'; if (d.matches('.centered-modal') && getComputedStyle(d).flexDirection === 'row') d.style.display = 'block'; await drawn(); d.style.animation = d.style.transition = 'none'; look(d.id); d.style.display = 'none';
  }
  document.querySelectorAll('details').forEach((d) => { d.open = true; });
  document.querySelectorAll('main[hidden], main [hidden]').forEach((h) => { h.hidden = false; });
  await drawn();
  look('hidden');
  return found;
})()""".replace('%WIDE%', str(WIDE))

failed, measured, flat = 0, 0, 0
args = [a for a in sys.argv[1:] if not a.startswith('--')]
theme = next((a[8:] for a in sys.argv if a.startswith('--theme=')), 'liquid')
chrome = Chrome()
try:
    page = chrome.page()
    page.open(HOME + 'robots.txt')
    for folder in args or PAGES:
        for lang in ('en', 'es', 'it'):
            path = ('' if lang == 'en' else lang + '/') + ('' if folder == 'home' else folder)
            for size in SIZES:
                page.resize(size, size[0] < 600)
                page.js(f"localStorage.setItem('open-music-tools.look.v1', {json.dumps(json.dumps({'theme': theme, 'lang': lang}))})")
                page.open(HOME + path)
                page.until("!document.documentElement.classList.contains('opening')", 10)
                page.js('document.fonts.ready.then(() => true)')
                time.sleep(0.6 if folder == 'choordination/' and size[0] < 600 else 0.15)   # its stage takes its size a little later
                for x in page.js(MEASURE):
                    measured += 1
                    flat += x['align'] == 'justify'
                    bad = []
                    if len(x['wide']) > max(1, x['lines'] / 4) or any(n > (WIDE_LONG if x['lines'] > 5 else WIDE_HERE) + 0.1 for n, _ in x['wide']):
                        bad.append('wide gaps ' + ', '.join(f'×{n} “{s}”' for n, s in x['wide']))
                    if x['alone'] and x['align'] in ('justify', 'center'):
                        bad.append(f"alone on the last line: {x['alone']}")
                    if x['cut'] and x['align'] in ('justify', 'center'):
                        bad.append('cut off')
                    failed += any(not b.startswith('alone') for b in bad)
                    if bad or '--all' in sys.argv:
                        print(('FAIL  ' if any(not b.startswith('alone') for b in bad) else 'note  ' if bad else 'pass  ') + f"{folder} {lang} {size[0]} {x['where']} {x['what']} ({x['align']}, {x['lines']} lines, {x['width']} px): {'; '.join(bad)} | {x['text']}", flush=True)
finally:
    chrome.close()
print(f'{measured} texts measured, {flat} of them justified: ' + ('all read well' if not failed else f'{failed} to look at'))
sys.exit(failed > 0)
