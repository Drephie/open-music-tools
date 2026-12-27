#!/usr/bin/env python3
"""Opens every Spanish and Italian page (/es/…, /it/…) in the Chrome on this Mac and
compares it with the English address set to that language. From the repo root:

    python3 tests/tools/language-test.py     (under a minute)

Also checks: every file is found, links stay in the language, the old ?lang= addresses
go to the new pages with the rest of their address, and picking a language in Settings.
"""
import functools
import http.server
import pathlib
import sys
import threading
from concurrent.futures import ThreadPoolExecutor

sys.dont_write_bytecode = True
from chrome import Chrome

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
TOOLS = [''] + sorted(p.parent.name + '/' for p in (ROOT / 'es').glob('*/index.html'))
failed = 0
missing = []


class Site(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args): pass

    def send_error(self, code, *args):
        missing.append(self.path)
        super().send_error(code, *args)


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128
    daemon_threads = True

    def handle_error(self, *args): pass   # a page that is left stops its downloads


server = Server(('127.0.0.1', 0), functools.partial(Site, directory=str(ROOT)))
threading.Thread(target=server.serve_forever, daemon=True).start()
HOME = f'http://localhost:{server.server_port}/'

READY = "document.readyState === 'complete' && !document.documentElement.classList.contains('opening') && !document.getElementById('page-opening')"
# The page's texts, and what is on it (the same page must have the same things).
SEEN = """JSON.stringify({ title: document.title, lang: document.documentElement.lang,
  texts: [...document.querySelectorAll('[data-i18n], [data-i18n-aria]')].map((e) => (e.dataset.i18n ? e.innerHTML : '') + '|' + (e.getAttribute('aria-label') || '')),
  count: document.querySelectorAll('button, a, select, input').length })"""


def check(name, ok, got=''):
    global failed
    failed += not ok
    print(('pass  ' if ok else 'FAIL  ') + name + (f': {got}' if got and not ok else ''), flush=True)


def compare(lang, tools):
    """The pages of one language, in a Chrome of their own."""
    chrome, results = Chrome(), []
    page = chrome.page(size=(390, 844), phone=True)
    page.open(HOME + 'robots.txt')
    page.js(f"localStorage.setItem('open-music-tools.look.v1', JSON.stringify({{ lang: '{lang}' }}))")
    for tool in tools:
        seen = []
        for address in (tool, f'{lang}/{tool}'):
            page.open(HOME + address)
            ready = page.until(READY, 12)
            seen.append(page.js(SEEN) if ready else 'not ready')
        problems = [str(e) for e in page.errors]
        if seen[0] != seen[1]:
            problems.append('differs from the English address in this language')
        if page.js("document.querySelector('link[rel=canonical]').href") != f'https://openmusictools.org/{lang}/{tool}':
            problems.append('canonical link')
        outside = page.js(f"[...document.querySelectorAll('a[href]')].filter((a) => a.origin === location.origin && !a.pathname.startsWith('/{lang}/')).map((a) => a.pathname).join()")
        if outside:
            problems.append('links out of the language: ' + outside)
        results.append((f'/{lang}/{tool}', problems))
    chrome.close()
    return results


def moving():
    """Old addresses and choosing a language."""
    chrome, results = Chrome(), []
    page = chrome.page(size=(1280, 800))
    at = 'location.pathname + location.search + location.hash'
    for old, new in (('?lang=es', '/es/'), ('metronome/?lang=es&bpm=90', '/es/metronome/?bpm=90'), ('privacy/?lang=it#x', '/it/privacy/#x'),
                     ('pitch-detector/?lang=it', '/it/vocal-tuner/?view=graph'), ('metronome/?lang=en', '/metronome/?lang=en')):
        page.open(HOME + old)
        ok = page.until(f"{at} === '{new}' && {READY}", 12)
        results.append((f'/{old} opens {new}', [] if ok else [page.js(at)]))
    pick = "(l) => { const s = document.getElementById('lang-select'); s.value = l; s.dispatchEvent(new Event('change', { bubbles: true })); }"
    page.open(HOME + 'es/metronome/')
    page.until(READY, 12)
    for lang, new in (('it', '/it/metronome/'), ('en', '/metronome/')):
        page.js(f"({pick})('{lang}')")
        got = page.js(f"[{at}, document.documentElement.lang, new URL(document.querySelector('link[rel=canonical]').href).pathname, document.querySelector('.home-btn').pathname].join(' ')")
        want = f"{new} {lang} {new} {'/' if lang == 'en' else '/it/'}"
        results.append((f'Settings: {lang} goes to {new}', [] if got == want else [got]))
    results.append(('the service worker is the hub’s one', [] if page.until("navigator.serviceWorker.getRegistration().then((r) => !!r && new URL(r.scope).pathname === '/')", 15) else ['not registered']))
    chrome.close()
    return results


with ThreadPoolExecutor(5) as pool:
    half = len(TOOLS) // 2
    jobs = [pool.submit(compare, lang, part) for lang in ('es', 'it') for part in (TOOLS[:half], TOOLS[half:])] + [pool.submit(moving)]
    for job in jobs:
        for name, problems in job.result():
            check(name, not problems, '; '.join(problems)[:400])
lost = sorted({m for m in missing if m != '/favicon.ico'})
check('every file is found', not lost, ', '.join(lost)[:400])
print(f'\n{failed} check(s) failed' if failed else '\nall language checks pass')
sys.exit(failed > 0)
