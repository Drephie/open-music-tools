#!/usr/bin/env python3
"""The box of "Learn a song" (shared/song-guide.js) in Chordigits and Choordination: it stays put.

    python3 tests/tools/guide-box-test.py [--pictures FOLDER]      about a minute, in the Chrome on this Mac

A made-up song whose lines are one word, very long and in between is gone through line by line. Checked in
every theme, on a computer and on a phone on its side: the box has one height and stands in the middle, so
the wheels under it never move; the words fit in it; the arrows show the new line at once, also while it
counts in; Back to the start; Record and Settings are in the box and the buttons under it can't be pressed.
Run it after changing song-guide.js, song-guide.css or how a tool places the box (`room`)."""
import functools
import http.server
import pathlib
import sys
import threading
import time

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from chrome import Chrome

ROOT = pathlib.Path(__file__).resolve().parents[2]
PICTURES = sys.argv[sys.argv.index('--pictures') + 1] if '--pictures' in sys.argv else None
THEMES = ['liquid', 'y2k', 'pink', 'bw', 'retro', 'rouge', 'snap', 'christmas']
LINES = ['Hey', 'I have been walking down this never ending winding road for such a long long time and I am still not home', 'One for every note I play', 'Oh',
         'We will be singing all the night away until the morning light comes over us', 'Now the song is in the sky']
failed = 0


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128


server = Server(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
threading.Thread(target=server.serve_forever, daemon=True).start()


def check(what, ok, more=''):
    global failed
    failed += not ok
    print(f"{'ok   ' if ok else 'FAIL '} {what}{'' if ok else f': {more}'}", flush=True)


# Every line in every theme, paused: the box, the words in it, what stands under it.
LOOK = r"""(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), $ = (s) => document.querySelector(s), wrong = [], box = (el) => el.getBoundingClientRect();
  const theme = $('#theme-select') || $('#theme-selector'), stage = $('.song-guide'), last = {};
  for (const name of THEMES) {
    theme.value = name; theme.dispatchEvent(new Event('change', { bubbles: true }));
    await wait(120); await document.fonts.ready;
    $('.sg-restart').click(); await wait(400);
    let first = null;
    for (let i = 0; i < 6; i++) {
      if (i) { $('.sg-forth').click(); await wait(120); }
      const say = (x) => wrong.push(`${name} line ${i + 1}: ${x}`), band = box($('.sg-band')), all = box(stage), words = box($('.sg-mid'));
      const size = [band.top, band.height, getComputedStyle(stage.parentElement).getPropertyValue('--sg-bottom')].map((x) => (typeof x === 'number' ? Math.round(x) : x.trim())).join(' ');
      if (first === null) first = size; else if (size !== first) say(`the box moved: ${first} -> ${size}`);
      if (Math.abs((band.left - all.left) - (all.right - band.right)) > 1) say(`not in the middle: ${band.left - all.left} and ${all.right - band.right}`);
      if (Math.abs(box($('.sg-toggle')).left + box($('.sg-toggle')).width / 2 - (all.left + all.width / 2)) > 2) say('Play is not in the middle');
      if (Math.abs(box($('.sg-next .sg-chord')).left + box($('.sg-next .sg-chord')).width / 2 - (all.left + all.width / 2)) > 2) say('the next chord is not in the middle');
      const text = $('.sg-line').textContent;
      if (!text.includes(FIRSTS[i])) say(`shows "${text.slice(0, 30)}"`);
      for (const el of document.querySelectorAll('.sg-line, .sg-after')) { const r = box(el); if (r.height && (r.top < words.top - 1 || r.bottom > words.bottom + 1 || el.scrollWidth > el.clientWidth + 1)) say(`${el.className} does not fit`); }
      for (const el of document.querySelectorAll('.sg-now :is(.sg-chord, .sg-hands), .sg-then :is(.sg-chord, .sg-hands), .sg-next :is(.sg-slice, .sg-signs > span), .sg-ctl')) {
        const r = box(el); if (r.width && (r.top < band.top - 1 || r.bottom > band.bottom + 1 || r.left < band.left - 1 || r.right > band.right + 1)) say(`${el.className} leaves the box by ${Math.round(Math.max(r.bottom - band.bottom, r.right - band.right, band.left - r.left))}`);
      }
      const hands = [...document.querySelectorAll('.sg-next :is(.sg-slice, .sg-signs > span)')].map(box);
      for (const h of hands) if (h.bottom > words.top + 6 && h.left < box($('.sg-line')).right && $('.sg-line').offsetHeight > words.height * 0.8) say(`a hand on the words (${Math.round(h.bottom - words.top)})`);
      last.size = parseFloat(getComputedStyle($('.sg-line')).fontSize); if (last.size < 9.5) say(`words only ${last.size} px`);
    }
  }
  return wrong;
})()"""


def one(chrome, tool, size):
    name, phone = f'{tool} {size[0]} x {size[1]}', size[1] < 500
    page = chrome.page(size=size, phone=phone)
    page.before("localStorage.setItem('open-music-tools.look.v1', JSON.stringify({theme:'liquid',lang:'en'})); localStorage.setItem('chordigits.settings.v2', JSON.stringify({seenHow:true})); addEventListener('storage', (e) => e.stopImmediatePropagation(), true)")
    page.open(f'http://localhost:{server.server_port}/{tool}/')
    page.until("!!document.getElementById('song-btn')", 15)
    time.sleep(1.5)
    if tool == 'choordination':
        page.js("document.getElementById('boot-nocam').click()")
        page.until("document.getElementById('boot-modal').style.display === 'none' && document.getElementById('ui-layer').style.display === 'none'", 30)
    page.js("document.getElementById('song-btn').click()")
    page.until("!!document.querySelector('.sg-choose') && document.querySelector('.sg-choose').offsetParent !== null", 25)
    page.js("(async () => { const m = await import('/tests/song-guide-song.js'); m.giveSong(document.querySelector('.sg-file'), await m.makeSong({ voice: true, lines: %s })); return 1; })()" % LINES)
    check(f'{name}: the song is there', page.until("document.querySelector('.sg-go').offsetParent !== null", 40))
    page.js("document.querySelector('.sg-go').click()")
    page.until("!document.querySelector('.song-guide').hidden", 10)
    firsts = [x.split(' ')[0] for x in LINES]
    wrong = page.js(LOOK.replace('THEMES', str(THEMES)).replace('FIRSTS', str(firsts)), 100)
    check(f'{name}: one size, in the middle, every line fits, in every theme', not wrong, f'{len(wrong)}: ' + '; '.join(wrong[:8]))
    if PICTURES:
        for theme, line in (('liquid', 1), ('retro', 4)):
            page.js("(async () => { const s = document.querySelector('#theme-select') || document.querySelector('#theme-selector'); s.value = '%s'; s.dispatchEvent(new Event('change', { bubbles: true })); document.querySelector('.sg-restart').click(); await new Promise((r) => setTimeout(r, 700)); for (let i = 0; i < %d; i++) document.querySelector('.sg-forth').click(); await new Promise((r) => setTimeout(r, 500)); return 1; })()" % (theme, line))
            page.picture(f'{PICTURES}/{tool}-{size[0]}-{theme}.png')
    # Playing: an arrow counts in, and the line is there at once.
    line, press = "document.querySelector('.sg-line').textContent", lambda what: page.js("document.querySelector('.sg-%s').click()" % what)
    counting = "document.querySelector('.sg-now').dataset.count"
    press('restart')
    press('toggle')
    page.until(f"{counting} !== ''", 5)
    press('forth')
    press('forth')
    time.sleep(0.35)
    now = page.js(f"[{line}, {counting}, getComputedStyle(document.querySelector('.sg-line')).visibility]")
    check(f'{name}: two lines on while it counts in: the third line at once', 'every' in now[0] and now[1] and now[2] == 'visible', now)
    if PICTURES:
        page.picture(f'{PICTURES}/{tool}-{size[0]}-count.png')
    press('back')
    time.sleep(0.35)
    check(f'{name}: one back: the second', 'walking' in page.js(line), page.js(line))
    page.until(f"{counting} === ''", 8)
    time.sleep(0.5)
    press('restart')
    time.sleep(0.35)
    now = page.js(f"[{line}, {counting}, document.querySelector('.sg-toggle').dataset.on]")
    check(f'{name}: back to the start, still playing', 'Hey' in now[0] and now[1] and now[2] == 'true', now)
    press('toggle')
    gear = "document.getElementById('settings-btn') || document.getElementById('settings-toggle')"
    check(f'{name}: the buttons under it can not be pressed', page.js(f"!!({gear}).closest('[inert]')"))
    if page.js("document.querySelector('.sg-record').offsetParent !== null"):
        press('record')
        check(f'{name}: Record is in the box', page.until("!!document.querySelector('.sg-rec-click input') && document.querySelector('.sg-rec-click input').offsetParent !== null", 15))
        page.js("document.querySelector('.sg-rec-click input').closest('[role=dialog]').querySelector('.close-btn, .modal-close').click()")
        time.sleep(0.4)
    press('gear')
    theme = "(document.querySelector('#theme-select') || document.querySelector('#theme-selector')).closest('[role=dialog]')"
    check(f'{name}: Settings too', page.until(f"{theme}.getBoundingClientRect().width > 0", 5))
    page.js(f"{theme}.querySelector('.close-btn').click()")
    press('leave')
    check(f'{name}: closed, the tool has its buttons back', page.until(f"document.querySelector('.song-guide').hidden && !({gear}).closest('[inert]')", 5))
    check(f'{name}: no errors', not page.errors, page.errors)
    page.close()


jobs = [(tool, size) for size in ((1280, 720), (844, 390), (1512, 860), (667, 375)) for tool in ('chordigits', 'choordination')]


def work():
    chrome = Chrome(flags=['--disable-renderer-backgrounding'])   # one each: only the page in front is drawn at full speed
    while jobs:
        job = jobs.pop(0)
        try:
            one(chrome, *job)
        except Exception as e:
            check(str(job), False, repr(e)[:400])
    chrome.close()


try:
    workers = [threading.Thread(target=work) for _ in range(3)]
    [w.start() for w in workers]
    [w.join() for w in workers]
finally:
    server.shutdown()
print('all pass' if not failed else f'{failed} failed')
sys.exit(1 if failed else 0)
