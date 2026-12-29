#!/usr/bin/env python3
"""The windows (Settings, About, Past games, …) behave the same in every tool, in the
Chrome on this Mac. Run it from the repo root after changing shared/ui/modal.js,
select.js, page.css or a tool's windows:

    python3 tests/tools/window-test.py            every page, computer and phone (about 2 minutes; name a
                                               third of the pages in each of three terminals to be quicker)
    python3 tests/tools/window-test.py piano/     one page or more

In every tool the name opens About, and the "?" (where there is one) stands before Settings.
Each header button that opens a window is clicked with a real mouse: the window is
solid, the focus goes in (not on the Patreon button) and stays in with Tab, the page
behind doesn't scroll; Escape closes an open list first, then the window; Escape, × and
a click outside all close it and give the focus back; nothing sticks out of the screen.
"""
import functools
import http.server
import pathlib
import sys
import threading
import time

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from chrome import Chrome  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
failed = 0


def check(name, ok, got=''):
    global failed
    failed += not ok
    if not ok or '-v' in sys.argv:
        print(('pass  ' if ok else 'FAIL  ') + name + (f': {got}' if not ok else ''), flush=True)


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
PAGES = [''] + sorted(p.parent.name + '/' for p in ROOT.glob('*/index.html') if p.parent.name not in ('tests', 'pitch-detector', 'es', 'it'))

# The open windows: shown, with a size. `now()` says everything a check needs.
SETUP = """window.now = () => {
  const open = [...document.querySelectorAll('[role="dialog"]')].filter((m) => getComputedStyle(m).display !== 'none' && m.offsetHeight);
  const m = open[open.length - 1], box = m && (m.querySelector('.centered-modal') || m), a = document.activeElement, r = box && box.getBoundingClientRect();
  const ground = box && getComputedStyle(box).backgroundColor, alpha = ground && (ground.match(/\\/ ([\\d.]+)\\)|rgba\\(.*, ([\\d.]+)\\)/) || []).slice(1).find(Boolean);
  return { open: open.length, id: m && m.id, inside: !!m && m.contains(a), patreon: !!a && a.matches('.patreon-btn'), focus: a && (a.id || a.className || a.tagName),
    solid: !box || (getComputedStyle(box).opacity === '1' && +(alpha || 1) >= 0.9), y: scrollY,
    out: !!r && (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1), box: r && [r.left, r.top, r.right, r.bottom].map(Math.round),
    list: !!document.querySelector('.select-items:not(.select-hide)'), width: document.querySelector('.page, #stage, body').getBoundingClientRect().left }; };"""


def mouse(page, x, y):
    for kind in ('mouseMoved', 'mousePressed', 'mouseReleased'):
        page.send('Input.dispatchMouseEvent', {'type': kind, 'x': x, 'y': y, 'button': 'none' if kind == 'mouseMoved' else 'left', 'clickCount': 1})


def key(page, name, code, shift=False):
    for kind in ('rawKeyDown', 'keyUp'):
        page.send('Input.dispatchKeyEvent', {'type': kind, 'key': name, 'code': name, 'windowsVirtualKeyCode': code, 'modifiers': 8 if shift else 0})


def middle(page, what):
    return page.js(f"(() => {{ const r = ({what}).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }})()")


def try_page(page, folder, size):
    page.open(HOME + folder)
    page.until("!document.documentElement.classList.contains('opening')", 10)
    time.sleep(0.3)
    if page.js('now().open'):   # a welcome window of the tool
        key(page, 'Escape', 27)
        time.sleep(0.1)
    if page.js('now().open'):
        page.js("[...document.querySelectorAll('[role=dialog]')].filter((m) => m.offsetHeight).forEach((m) => { m.style.display = 'none'; })")
    page.js("""(() => { window.openers = [...document.querySelectorAll('.title-btn, .header-actions button, .bar-icons button, .past-btn, #cards-btn, #settings-toggle, #tutorial-toggle, #choordination-watermark')].filter((b) => b.offsetParent && !b.disabled && !b.matches('#record-btn, .rec-btn, #lang-btn')); })()""")
    count, tried = page.js('openers.length'), 0
    if folder and folder not in ('mission/', 'privacy/', 'terms/', 'choordination/'):   # the name opens About; nothing else does (Choordination has its own markup)
        check(f'{folder} {size[0]}: the name is a button in the h1, with a window', page.js("!!document.querySelector('h1 > #title-btn') && !!document.getElementById('about-modal') && !document.getElementById('about-btn')"))
        if folder == 'chordigits/':   # its name has the bar for itself: How it works is the first button inside Settings
            check(f'{folder} {size[0]}: How it works is inside Settings', page.js("!!document.querySelector('#settings-modal > .modal-header + #help-btn')"))
        else:
            check(f'{folder} {size[0]}: a ? stands just before Settings, or there is no Help window', page.js("!document.getElementById('help-modal') === !document.querySelector('.header-actions > :is(#help-btn, .help-btn) + :is(#settings-btn, .settings-btn)')"))
    for i in range(count):
        button = f'openers[{i}]'
        if not page.js(f'{button}.offsetParent !== null'):
            continue
        left = page.js('now().width')
        mouse(page, *middle(page, button))
        first = page.js('now()')
        time.sleep(0.35)
        now = page.js('now()')
        if not now['open']:
            continue   # a button that does something else
        tried += 1
        name = f"{folder or 'home'} {size[0]} #{now['id']}"
        check(f'{name}: one window, solid at once', now['open'] == 1 and first['solid'], now)
        check(f'{name}: on the screen', not now['out'], now['box'])
        check(f'{name}: the focus is in it, not on Patreon', now['inside'] and not now['patreon'], now['focus'])
        check(f'{name}: the page does not jump', abs(page.js('now().width') - left) < 1)
        page.send('Input.dispatchMouseEvent', {'type': 'mouseWheel', 'x': 4, 'y': size[1] - 4, 'deltaX': 0, 'deltaY': 400})
        time.sleep(0.1)
        check(f'{name}: the page behind stays still', page.js('now().y') == now['y'])
        for back in (False,) * 4 + (True,) * 6:
            key(page, 'Tab', 9, back)
        check(f'{name}: Tab stays in it', page.js('now().inside'), page.js('now().focus'))
        if page.js("(() => { const t = [...document.querySelectorAll('[role=dialog] .select-selected')].find((e) => e.offsetParent); if (t) { t.focus(); t.click(); } return !!t; })()"):
            check(f'{name}: a list opens', page.js('now().list'))
            key(page, 'Escape', 27)
            check(f'{name}: Escape closes the list only', page.js('now()')['open'] == 1 and not page.js('now().list'))
        for how in ('Escape', '×', 'outside'):
            if not page.js('now().open'):
                mouse(page, *middle(page, button))
                time.sleep(0.3)
            if how == 'Escape':
                key(page, 'Escape', 27)
            elif how == '×':
                mouse(page, *middle(page, "[...document.querySelectorAll('[role=dialog] .close-btn')].find((b) => b.offsetParent)"))
            else:
                page.js("(() => { window.hits = 0; document.addEventListener('click', () => { hits++; }); })()")
                mouse(page, 3, size[1] // 2)
            time.sleep(0.1)
            after = page.js('now()')
            check(f'{name}: {how} closes it', after['open'] == 0, after)
            check(f'{name}: {how} gives the focus back', page.js(f'document.activeElement === {button}'), after['focus'])
            check(f'{name}: {how} lets the page scroll again', page.js("!document.documentElement.classList.contains('window-open') && !document.querySelector('.modal-scrim')"))
            if how == 'outside':
                check(f'{name}: the click outside goes no further', page.js('hits') == 0, page.js('hits'))
    check(f"{folder or 'home'} {size[0]}: has windows", tried > 0)
    check(f"{folder or 'home'} {size[0]}: no errors", not page.errors, page.errors[:1])


chrome = Chrome()
try:
    page = chrome.page()
    page.before(SETUP)
    for folder in [a for a in sys.argv[1:] if a != '-v'] or PAGES:
        for size in ((1280, 800), (375, 667)):
            page.resize(size, False)
            try:
                try_page(page, folder, size)
            except Exception as error:   # noqa: BLE001
                check(f'{folder} {size[0]}', False, repr(error)[:300])
finally:
    chrome.close()
print('all window checks pass' if not failed else f'{failed} failed')
sys.exit(failed > 0)
