#!/usr/bin/env python3
"""The pictures a link to the site shows when it is sent to somebody (share.jpg in each
tool's folder and in hub/, 1200x630), drawn in the Chrome on this Mac from the home page
as it is now: its glass, its cards' pictures, names and descriptions (in English).

    python3 tests/tools/share-pictures.py           draws them again and saves the ones that changed
    python3 tests/tools/share-pictures.py --check   saves nothing; fails if one no longer looks like the site

Run it after changing the home page's look or a tool's picture, name or description. A new
tool needs nothing here: every card of the home page that is a link gets its picture.
About 20 seconds. Two drawings of the same page are the same to the eye, not to the byte,
so a picture is saved only when it looks different.
"""
import base64
import functools
import http.server
import json
import pathlib
import re
import sys
import threading

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from chrome import Chrome  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
CHECK = '--check' in sys.argv
SAME = 5      # the most that a small square of the picture may differ, of 255
HEAVY = 250   # KB: some apps don't show a heavy picture
OLD = {'vocal-tuner': 'pitch-detector'}   # an old address that leads to a tool has its picture too


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


class Site(http.server.ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 128

    def handle_error(self, request, address):
        pass


site = Site(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT))
threading.Thread(target=site.serve_forever, daemon=True).start()
HOME = f'http://localhost:{site.server_port}/'

STYLE = """
.glass-sky canvas { animation: none !important; }
.share { position: fixed; inset: 0; z-index: 99; width: 1200px; height: 630px; overflow: hidden; background: #03060a; text-align: center; }
.share .glass-sky { position: absolute; }
.share .tool-card { position: absolute !important; inset: 36px; box-sizing: border-box; display: block; padding: 0; border-radius: 44px; transition: none; }
.share .stack { position: absolute; inset: 14px 60px 72px; display: flex; flex-direction: column; justify-content: center; }
.share .glow { position: absolute; inset: 0; background: var(--card) center / contain no-repeat; opacity: 0.5; filter: blur(46px) saturate(1.3); transform: scale(1.35); }
.share .art { position: relative; flex: none; width: 560px; height: 280px; margin: 0 auto; background: none; }
.share .art::after { content: ''; position: absolute; inset: 0; background: var(--card) center / contain no-repeat; }
.share .name { margin: 0; font: 700 80px/1.05 var(--font-display); letter-spacing: -0.035em; color: var(--color-title); white-space: nowrap; }
.share .desc { max-width: 860px; margin: 12px auto 0; font: 500 32px/1.25 var(--font-main); color: var(--color-text); text-wrap: balance; }
.share .foot { position: absolute; left: 0; right: 0; bottom: 26px; display: flex; justify-content: center; align-items: center; gap: 12px; font: 600 25px/1 var(--font-main); color: var(--color-right); }
.share .foot i { width: 34px; height: 34px; background: url(/hub/logo-liquid.webp) center / contain no-repeat; }
.share.home .logo { position: absolute; left: 527px; top: 38px; width: 146px; height: 146px; background: url(/hub/logo-liquid.webp) center / contain no-repeat; }
.share.home .words { position: absolute; left: 60px; right: 60px; top: 204px; }
.share.home .desc { max-width: none; font-size: 34px; }
.share.home .name { font-size: 96px; }
.share.home .row { position: absolute; left: 40px; right: 40px; top: 400px; height: 190px; display: grid; grid-template-columns: repeat(4, 1fr); gap: 18px; }
.share.home .row .tool-card { position: relative !important; inset: auto; border-radius: 30px; }
.share.home .row .art { position: absolute; inset: 0 6px; width: auto; height: auto; }
"""

# The tools with a finished card, and one picture's page: the site's own glass, with only this in front of it.
SETUP = """(() => {
  document.head.append(Object.assign(document.createElement('style'), { textContent: %s }));
  const cards = {};
  for (const a of document.querySelectorAll('a.tool-card[href$="/"]')) {
    const say = (c) => a.querySelector(c).textContent.trim();
    cards[a.getAttribute('href').replace(/\\/$/, '')] = [say('.tool-name'), say('.tool-desc'), getComputedStyle(a).getPropertyValue('--card')];
  }
  const el = (c, text = '') => Object.assign(document.createElement('div'), { className: c, textContent: text });
  const sky = document.querySelector('.glass-sky');
  window.share = async (tool) => {
    document.querySelector('.share')?.remove();
    const page = el('share'), words = el('words');
    page.append(sky);
    if (tool) {
      const [name, desc, art] = cards[tool], card = el('tool-card'), foot = el('foot');
      card.style.setProperty('--card', art);
      words.append(el('name', name), el('desc', desc));
      foot.append(document.createElement('i'), 'openmusictools.org');
      const stack = el('stack'), picture = el('art');
      picture.append(el('glow'));
      stack.append(picture, words);
      card.append(stack, foot);
      page.append(card);
    } else {
      const row = el('row');
      page.classList.add('home');
      words.append(el('name', document.querySelector('.hub-name').textContent), el('desc', document.querySelector('.hub-tagline').textContent));
      for (const t of ['choordination', 'chordigits', 'piano', 'intervle']) {
        const card = el('tool-card');
        card.style.setProperty('--card', cards[t][2]);
        card.append(el('art'));
        row.append(card);
      }
      page.append(el('logo'), words, row);
    }
    document.body.append(page);
    // Every picture and font is here before the photograph.
    const names = [...page.querySelectorAll('.art, .logo, .foot i')].map((e) => getComputedStyle(e, e.className === 'art' ? '::after' : null).backgroundImage.match(/url\\("([^"]+)"\\)/)?.[1]);
    const missing = [];
    await Promise.all(names.map((src) => new Promise((done) => {
      const image = new Image(); image.onload = done; image.onerror = () => { missing.push(src); done(); }; image.src = src || 'none';
    })));
    await document.fonts.ready;
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const name = page.querySelector('.name'), desc = page.querySelector('.desc'), foot = page.querySelector('.foot, .row');
    if (name.scrollWidth > name.clientWidth) missing.push('the name is too long');
    if (page.querySelector('.stack')?.scrollHeight > page.querySelector('.stack')?.clientHeight || desc.getBoundingClientRect().bottom > foot.getBoundingClientRect().top - 8) missing.push('the description is too long');
    return missing;
  };
  // How different two pictures look: the most that one square of 10 by 10 differs, of 255.
  window.differ = async (a, b) => {
    const read = async (src) => {
      const image = new Image(); image.src = src;
      try { await image.decode(); } catch { return null; }
      if (image.width !== 1200 || image.height !== 630) return null;
      const g = Object.assign(document.createElement('canvas'), { width: 1200, height: 630 }).getContext('2d');
      g.drawImage(image, 0, 0);
      return g.getImageData(0, 0, 1200, 630).data;
    };
    const [x, y] = [await read(a), await read(b)];
    if (!x || !y) return 255;
    const sums = new Float64Array(120 * 63);
    for (let i = 0; i < x.length; i += 4) {
      const p = i / 4, at = Math.floor(Math.floor(p / 1200) / 10) * 120 + Math.floor((p %% 1200) / 10);
      sums[at] += Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]);
    }
    return Math.round(Math.max(...sums) / 30) / 10;
  };
  return Object.keys(cards);
})()""" % json.dumps(STYLE)

bad, saved = [], []
chrome = Chrome()
try:
    page = chrome.page((1200, 630))
    # The same grain and the same sky every time.
    page.before("""{ let n = 7; Math.random = () => (n = n * 16807 % 2147483647) / 2147483647;
      localStorage.setItem('open-music-tools.look.v1', '{"theme":"liquid","lang":"en"}'); }""")
    page.open(HOME)
    if not page.until("document.body.dataset.theme === 'liquid' && document.querySelector('.glass-sky canvas') && !document.documentElement.classList.contains('opening')"):
        sys.exit('FAIL  the home page did not open in Liquid Glass')
    tools = page.js(SETUP)
    if len(tools) < 10:
        sys.exit(f'FAIL  only {len(tools)} tools found on the home page')
    for tool in [None, *tools]:
        for problem in page.js(f'share({json.dumps(tool)})'):
            bad.append(f'{tool or "hub"}: {problem}')
        data = page.send('Page.captureScreenshot', {'format': 'jpeg', 'quality': 90})['data']
        for folder in [tool or 'hub', *([OLD[tool]] if tool in OLD else [])]:
            path = f'{folder}/share.jpg'
            if page.js(f"differ('/{path}', 'data:image/jpeg;base64,{data}')") > SAME:
                saved.append(path)
                if not CHECK:
                    (ROOT / path).write_bytes(base64.b64decode(data))
            if len(data) * 3 / 4 / 1024 > HEAVY:
                bad.append(f'{path}: {len(data) * 3 // 4096} KB, more than {HEAVY}')
        # The page itself has to name its picture.
        html = (ROOT / (tool or '.') / 'index.html').read_text()
        if not re.search(rf'<meta property="og:image" content="https://openmusictools.org/{tool or "hub"}/share\.jpg">', html):
            bad.append(f'{tool or "home page"}: its og:image is not its share.jpg')
    bad += [f'error on the page: {e}' for e in page.errors]
finally:
    chrome.close()

if CHECK:
    bad += [f'{p}: no longer looks like the site (python3 tests/tools/share-pictures.py)' for p in saved]
elif saved:
    print('drawn again: ' + ', '.join(saved))
print('\n'.join('FAIL  ' + b for b in bad) or ('every share picture looks like the site' if CHECK or not saved else f'{len(saved)} saved'))
sys.exit(bool(bad))
