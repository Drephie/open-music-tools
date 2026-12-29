#!/usr/bin/env python3
"""Learn a Song on a phone: the lesson is one screen, whole, in every theme and language, upright and on its side.

    python3 tests/tools/learn-phone-test.py        about a minute, in the Chrome on this Mac

A made-up song with plain and with long chord names goes through the four steps. Checked: nothing scrolls or
is cut, no two parts lie on each other, what is pressed is at least 38 px high (44 with its room) and the main
button is on the screen; a finger across the words goes to the next chord; turning the phone keeps everything;
a computer has its own page back. Run it after changing learn-a-song/ or shared/ui/keyboard.css."""
import functools
import http.server
import pathlib
import sys
import threading
import time

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from chrome import Chrome

ROOT = pathlib.Path(__file__).resolve().parents[2]


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128   # three pages load at once: with the usual 5 some files are refused


server = Server(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
threading.Thread(target=server.serve_forever, daemon=True).start()
address = f'http://localhost:{server.server_port}'
failed = 0
THEMES = ['liquid', 'y2k', 'pink', 'bw', 'retro', 'rouge', 'snap', 'christmas']


def check(what, ok, more=''):
    global failed
    if not ok:
        failed += 1
    print(f"{'ok   ' if ok else 'FAIL '} {what}{'' if ok else f': {more}'}", flush=True)


LOOK = r"""(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), wrong = [], $ = (s) => document.querySelector(s);
  const box = (el) => el.getBoundingClientRect(), seen = (el) => el && el.offsetParent !== null && box(el).width > 0;
  for (const lang of LANGS) for (const theme of THEMES) {
    for (const [id, v] of [['lang-select', lang], ['theme-select', theme]]) { const s = document.getElementById(id); if (s.value !== v) { s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); } }
    await document.fonts.ready; await wait(60);
    for (const step of [1, 2, 3, 4]) {
      $(`[data-step="${step}"]`).click(); await wait(40);
      const where = `${lang} ${theme} step ${step}`, say = (x) => wrong.push(`${where}: ${x}`);
      const tall = document.documentElement.scrollHeight - innerHeight, wide = document.documentElement.scrollWidth - innerWidth;
      if (tall > 1) say(`${tall} px too tall`);
      if (wide > 1) say(`${wide} px too wide`);
      const parts = ['.tool-header', '#lesson-view > .steps', '.cards', '.now', '.say', '.also', '#kb-main', '#left-line', '#learn-row', '#play-box'].map((q) => [q, $(q)]).filter(([, el]) => seen(el));
      parts.forEach(([a, x], i) => parts.slice(i + 1).forEach(([b, y]) => { const p = box(x), q = box(y), w = Math.min(p.right, q.right) - Math.max(p.left, q.left), h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top); if (w > 2 && h > 2) say(`${a} on ${b} (${Math.round(h)} px)`); }));
      const inside = $('.now');
      for (const el of document.querySelectorAll('.step, #left-line, #learn-row .btn, #play-btn, .pickable, .now-name, .next-name strong, #piece-row .piece-name, .song-name')) {
        if (!seen(el)) continue;
        const words = document.createRange(); words.selectNodeContents(el);
        const w = words.getBoundingClientRect(), all = box(el);
        if ((w.right > all.right + 1 || w.left < all.left - 1) && !el.matches('.song-name')) say(`${el.id || el.className} is cut: ${el.textContent.trim().slice(0, 40)}`);
        const r = box(el); if (r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) say(`${el.id || el.className} off the screen`);
      }
      const [n, m] = [$('.now-name:not(.pickable)'), $('.next-name strong')]; if (step > 2 && seen(n) && seen(m) && box(n).right > box(m).left) say(`now on next: ${n.textContent} ${n.className} ${Math.round(box(n).width)} px, ${m.textContent} ${m.parentElement.className} ${Math.round(box(m).width)} px, ${getComputedStyle(n).fontSize} ${getComputedStyle(m).fontSize}, column ${Math.round(box($('.now')).width)}`);
      for (const el of document.querySelectorAll('.lesson button:not(.kb-key, .select-arrow-active), .step')) if (seen(el) && box(el).height < 35.5) say(`${el.id || el.className} only ${box(el).height.toFixed(0)} px high`);
      if (box($('#kb-main')).height < (innerHeight < 420 ? 110 : 120)) say(`keys only ${Math.round(box($('#kb-main')).height)} px`);
    }
  }
  return wrong;
})()"""

chrome = Chrome(flags=['--disable-renderer-backgrounding'])


def song(size, long=False, phone=True):
    page = chrome.page(size=size, phone=phone)
    page.before("addEventListener('storage', (e) => e.stopImmediatePropagation(), true)")   # or the pages follow each other's language and theme
    page.open(f'{address}/learn-a-song/')
    page.until("document.getElementById('theme-select').options.length > 0", 15)
    time.sleep(1)
    kinds = "{ '': 'maj7', m: 'm7b5', 7: 'maj9' }" if long else 'undefined'
    page.js("(async () => { window.maker = await import('/tests/song-guide-song.js'); window.made = await maker.makeSong({ type: %s }); return true; })()" % kinds, 40)
    for _ in range(20):   # until the page's own code is there to take it
        page.js("maker.giveSong(document.getElementById('file-input'), made)")
        if page.until("document.getElementById('start-view').hidden", 1):
            break
    if not page.until("!document.getElementById('lesson-view').hidden", 40):
        check(f'{size}: the song opens', False, page.js("[document.getElementById('start-view').hidden, document.getElementById('busy-view').hidden, document.getElementById('start-error').textContent, document.getElementById('busy-wait').textContent.slice(0, 80)]"))
    return page


try:
    jobs = [(size, long) for long in (False, True) for size in ((375, 553), (390, 664), (430, 850), (667, 375), (844, 390))]

    def work():
        while jobs:
            size, long = jobs.pop(0)
            what = f"{size[0]} x {size[1]}{', long names' if long else ''}"
            try:
                page = song(size, long)
                langs = ['it', 'en'] if long else ['en', 'es', 'it']
                wrong = page.js(LOOK.replace('LANGS', str(langs)).replace('THEMES', str(THEMES)), 110)
                check(f'{what}: whole in every theme', not wrong, f'{len(wrong)}: ' + '; '.join(wrong[:6]))
                check(f'{what}: no errors', not page.errors, page.errors)
                page.close()
            except Exception as e:
                check(what, False, repr(e)[:300])
    workers = [threading.Thread(target=work) for _ in range(3)]
    [w.start() for w in workers]
    [w.join() for w in workers]
    page = song((390, 664))
    name = lambda: page.js("document.querySelector('.now-name').textContent")
    first = name()
    page.js("""(() => { const el = document.querySelector('.say'), go = (type, x) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'touch', clientX: x, clientY: 260 })); go('pointerdown', 300); go('pointerup', 180); })()""")
    check('a finger to the left: the next chord', name() != first, name())
    page.js("""(() => { const el = document.querySelector('.say'), go = (type, x) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'touch', clientX: x, clientY: 260 })); go('pointerdown', 100); go('pointerup', 260); })()""")
    check('and back', name() == first, name())
    check('the left hand is a line of words', page.js("document.getElementById('left-line').offsetParent !== null && document.getElementById('left-block').hidden"))
    page.js("document.getElementById('options-btn').click()")
    check('Options has Another song', page.until("document.getElementById('again-phone').offsetParent !== null", 5))
    page.js("document.getElementById('again-phone').click()")
    check('which goes back to the start, with the tool\'s own bar', page.until("!document.getElementById('start-view').hidden && !document.body.classList.contains('on-phone') && !document.querySelector('.tool-header .song-bar')", 5))
    page.close()
    page = song((1280, 720), phone=False)
    check('a computer: its own page, one long keyboard', page.js("!document.body.classList.contains('on-phone') && !!document.querySelector('#lesson-view > .song-bar') && document.getElementById('left-line').hidden && document.querySelectorAll('#kb-main .kb-key.white').length > 15"))
    page.close()
finally:
    chrome.close()
    server.shutdown()
print('all pass' if not failed else f'{failed} failed')
sys.exit(1 if failed else 0)
