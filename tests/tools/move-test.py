#!/usr/bin/env python3
""""Move my progress" from one device to another, in the Chrome on this Mac: two
separate empty browsers, one a computer, one a phone. Run it from the repo root
after changing shared/progress.js, shared/ui/move-progress.js or how a course
saves its settings (under a minute):

    python3 tests/tools/move-test.py [-v] [folder for pictures]

A course on the computer gives its link; the phone opens it, sees what it would
get, adds it, and every course there really shows the stars. Also: pasting, the
file, a broken link, the same link twice, Not now, an open tab of another course,
and the window's size in every theme and language.
"""
import functools
import http.server
import json
import pathlib
import sys
import threading

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from chrome import Chrome  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
PICTURES = next((pathlib.Path(a) for a in sys.argv[1:] if a != '-v'), None)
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
    request_queue_size = 128

    def handle_error(self, request, address):
        pass


site = Site(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT))
threading.Thread(target=site.serve_forever, daemon=True).start()
HOME = f'http://localhost:{site.server_port}/'
COURSES = ['music-theory', 'ear-trainer', 'harmony-trainer', 'pitch-training']
OPEN = "document.querySelector('#move-modal')?.style.display === 'flex'"
STARS = {'music-theory': "document.querySelectorAll('svg.star.on').length", 'ear-trainer': "document.querySelectorAll('svg.star.on').length", 'harmony-trainer': "document.querySelectorAll('svg.star.on').length"}
TODAY = "new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)"
SAVED = """(() => { const today = %s, days = { streak: { last: today, count: 12, rest: null }, goal: { day: today, done: 1 }, goalSize: 3 }, put = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  put('music-theory.settings.v1', { stars: { 'highLow-meet': 3, 'highLow-practise': 2 }, ...days, cards: ['first'], lessons: 2 });
  put('ear-trainer.settings.v1', { course: { stars: { 'hl.meet': 3 }, ...days } });
  put('harmony-trainer.settings.v1', { stars: { 'hear.updown.meet': 1 }, ...days, voice: 'tenor' });
  put('pitch-training.settings.v1', { voice: 'tenor', asked: true, start: 50, far: 7, speed: 'fast' }); })()""" % TODAY


def visit(page, path):
    page.open('about:blank', wait=False)   # an address that differs only after the # wouldn't load the page again
    page.until("location.href === 'about:blank'", 5)
    page.open(HOME + path)
    page.until("document.querySelector('#move-btn')?.textContent", 10)


def window(page):
    page.js("document.querySelector('#settings-btn').click()")
    page.js("document.querySelector('#move-btn').click()")
    return page.until(OPEN, 3)


def do(page, code):
    page.js('(() => { ' + code + ' })()')


def text(page, name):
    return page.js(f"document.querySelector('#move-modal .{name}').innerText")


# Every theme and language, every size: whole on the screen, nothing cut, nothing to scroll sideways.
LOOK = """(() => { const m = document.querySelector('#move-modal'), r = m.getBoundingClientRect(), wide = [...m.querySelectorAll('*')].filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' && !e.matches('input, .visually-hidden')).map((e) => e.className || e.tagName);
  const small = [...m.querySelectorAll('button, .move-paste')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 43.5).map((e) => e.className);
  return { out: r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1, wide, small, scrolls: m.scrollHeight > m.clientHeight + 1 }; })()"""


def every_look(size, name):
    chrome = Chrome()
    try:
        page = chrome.page(size=size, phone=name != 'computer')
        page.open(HOME + 'privacy/')
        page.js(SAVED)
        for theme in ('liquid', 'rouge', 'bw', 'retro', 'snap', 'pink', 'y2k'):
            page.js("localStorage.setItem('open-music-tools.look.v1', JSON.stringify({ theme: '%s' }))" % theme)
            for lang in ('en', 'es', 'it'):
                visit(page, ('' if lang == 'en' else lang + '/') + 'music-theory/')
                window(page)
                page.js('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 500)))')
                got = page.js(LOOK)
                check(f'{name}, {theme}, {lang}: the window fits', not got['out'] and not got['wide'] and not got['small'] and (name != 'computer' or not got['scrolls']), got)
                if PICTURES:
                    page.picture(str(PICTURES / f'{name} {theme} {lang}.png'))
                do(page, "document.querySelector('.move-paste').value = 'x'; document.querySelector('.move-open').click()")
                got = page.js(LOOK)
                check(f'{name}, {theme}, {lang}: with a problem', not got['out'] and not got['wide'], got)
    except Exception as e:
        check(f'{name}: every look', False, repr(e))
    finally:
        chrome.close()


looks = [threading.Thread(target=every_look, args=x) for x in (((1280, 800), 'computer'), ((390, 844), 'phone'), ((320, 568), 'small phone'))]
for thread in looks:
    thread.start()
computer, phone = Chrome(), Chrome()
try:
    a = computer.page(size=(1280, 800))
    b = phone.page(size=(390, 844), phone=True)

    # Nothing saved: nothing to send.
    visit(a, 'music-theory/')
    check('the window opens from Settings', window(a))
    check('nothing to move yet', a.js("!document.querySelector('.move-none').hidden && document.querySelector('.move-send').hidden"))

    a.js(SAVED)
    visit(a, 'music-theory/')
    window(a)
    check('the stars in the code', '5' in text(a, 'move-have') and '3' in text(a, 'move-have'), text(a, 'move-have'))
    a.js("navigator.clipboard.writeText = async (x) => { window.copied = x; }")
    a.js("document.querySelector('.move-link').click()")
    a.until('window.copied', 3)
    link = a.js('window.copied')
    check('the link', link.startswith(HOME + 'music-theory/#progress=1.'), link)
    do(a, "URL.createObjectURL = (blob) => { blob.text().then((x) => { window.kept = x; }); return 'about:blank#'; }; HTMLAnchorElement.prototype.click = function () { window.fileName = this.download; }")
    a.js("document.querySelector('.move-save').click()")
    a.until('window.kept', 3)
    file = a.js('window.kept')
    check('the file', link in file and a.js('window.fileName').endswith('.txt'), file)

    # The phone opens the link.
    path = link[len(HOME):]
    visit(b, path)
    check('the phone asks', b.until(OPEN, 5) and b.js("!document.querySelector('.move-found').hidden && !document.querySelector('.move-add').hidden"))
    check('the link has left the address', b.js('location.hash') == '', b.js('location.href'))
    check('before and after', '0' in text(b, 'move-table') and '5' in text(b, 'move-table'), text(b, 'move-table'))
    check('nothing is added before the yes', not b.js("Object.keys(JSON.parse(localStorage['music-theory.settings.v1'] || '{}').stars || {}).length"))
    b.js("document.querySelector('.move-not').click()")
    check('Not now closes it', not b.js(OPEN))

    visit(b, path)
    b.until(OPEN, 5)
    do(b, "window.old = 1; document.querySelector('.move-add').click()")
    check('added: the page is new and says so', b.until("!window.old && document.querySelector('#move-modal')?.style.display === 'flex' && !document.querySelector('.move-ok').hidden", 10))
    check('what it has now', '5' in text(b, 'move-table'), text(b, 'move-table'))
    b.js("document.querySelector('.move-ok').click()")
    for course, want in (('music-theory', 5), ('ear-trainer', 3), ('harmony-trainer', 1)):
        visit(b, course + '/')
        got = b.js(STARS[course])
        check(f'{course} shows the stars', got >= want, got)
        check(f'{course} shows the streak', '12' in b.js("document.querySelector('.streak').innerText"), b.js("document.querySelector('.streak').innerText"))
        check(f'{course}: no second window', not b.js(OPEN))
    visit(b, 'pitch-training/')
    check('Pitch Training knows the voice', b.js("JSON.parse(localStorage['pitch-training.settings.v1']).voice") == 'tenor')

    # The same link again, by hand, in another course and language.
    visit(b, 'es/ear-trainer/')
    window(b)
    do(b, "document.querySelector('.move-paste').value = %s; document.querySelector('.move-open').click()" % json.dumps('  ' + link + ' '))
    check('twice: it has all of it', b.until("!document.querySelector('.move-found').hidden", 3) and b.js("document.querySelector('.move-add').hidden && !document.querySelector('.move-ok').hidden"))
    visit(b, 'ear-trainer/')
    window(b)
    do(b, "document.querySelector('.move-paste').value = %s; document.querySelector('.move-open').click()" % json.dumps(link[:-6]))
    check('a cut link says so', b.js("!document.querySelector('.move-problem').hidden && document.querySelector('.move-paste').getAttribute('aria-invalid') === 'true'"))
    visit(b, path[:-6])
    check('a cut link opened says so', b.until(OPEN, 5) and b.until("!document.querySelector('.move-problem').hidden", 3))

    # Practice here meets the file; an open tab of another course gets the new stars too.
    b.js("(() => { const k = 'ear-trainer.settings.v1', s = JSON.parse(localStorage[k]); s.course.stars['hl.practise'] = 2; delete s.course.stars['hl.meet']; localStorage[k] = JSON.stringify(s); })()")
    visit(b, 'harmony-trainer/')
    window(b)
    b.js("""(() => { const input = document.querySelector('.move-file'), data = new DataTransfer(); data.items.add(new File([%s], 'x.txt', { type: 'text/plain' })); input.files = data.files; input.dispatchEvent(new Event('change')); })()""" % json.dumps(file))
    check('the file opens', b.until("!document.querySelector('.move-found').hidden", 3))
    other = phone.page(size=(390, 844), phone=True)
    visit(other, 'ear-trainer/')
    other.js('window.old = 1')
    b.js("document.querySelector('.move-add').click()")
    check('the other tab reads the new stars', other.until("!window.old && document.querySelectorAll('svg.star.on').length >= 5", 10), other.js(STARS['ear-trainer']))
    both = b.js("JSON.stringify(JSON.parse(localStorage['ear-trainer.settings.v1']).course.stars)")
    check('both devices’ stars', json.loads(both) == {'hl.meet': 3, 'hl.practise': 2}, both)

    # The Ear Trainer's first lessons, from a device that never opened the course.
    b.js("localStorage.setItem('ear-trainer.settings.v1', JSON.stringify({ course: { stars: {}, carry: true }, stars: { intervals: [3] } }))")
    visit(b, 'ear-trainer/')
    check('first lessons are taken over', b.js(STARS['ear-trainer']) > 9, b.js(STARS['ear-trainer']))

    other.close()   # behind another tab a page draws nothing

    # Nothing can be saved.
    b.js('localStorage.clear()')
    visit(b, path)
    b.until(OPEN, 5)
    do(b, "Storage.prototype.setItem = () => { throw new Error('full'); }; document.querySelector('.move-add').click()")
    check('storage full: it says so', b.until("!document.querySelector('.move-blocked').hidden", 3) and not b.js("localStorage.length && localStorage['music-theory.settings.v1']?.includes('highLow')"))

    for page in (a, b):
        page.js("localStorage.clear()")
        visit(page, path)
        page.until(OPEN, 5)
        page.js('new Promise((r) => setTimeout(r, 500))')
        got = page.js(LOOK)
        check('the question fits', not got['out'] and not got['wide'] and not got['scrolls'], got)
        if PICTURES:
            page.picture(str(PICTURES / f'question {"computer" if page is a else "phone"}.png'))
    check('no errors on the pages', not a.errors and not b.errors, (a.errors, b.errors))
finally:
    computer.close()
    phone.close()
for thread in looks:
    thread.join()
print('FAIL: %d checks failed' % failed if failed else 'PASS')
sys.exit(failed > 0)
