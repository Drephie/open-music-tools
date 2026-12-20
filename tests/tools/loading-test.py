#!/usr/bin/env python3
"""Checks how the site loads, in a real browser (the Google Chrome on this Mac,
without a window and with an empty profile). From the repo root:

    python3 tests/tools/loading-test.py            everything (about 2 minutes)
    python3 tests/tools/loading-test.py worker     only this part (worker, page, prefetch, piano)

It serves copies of the site in which every file says which version it is, moves
a visitor from one version to the next, cuts the network, slows it down and
blocks files. See chrome.py for what drives the browser.
"""
import gzip
import hashlib
import http.server
import mimetypes
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time

from chrome import Chrome

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
TEMP = pathlib.Path(tempfile.mkdtemp(prefix='omt-site-'))
NETWORK_FIRST = '04c541f'   # the last version (v144) whose worker asked the network first
PHONE, COMPUTER = (390, 844), (1280, 800)
failed = 0


def check(name, ok, got=''):
    global failed
    failed += not ok
    print(('pass  ' if ok else 'FAIL  ') + name + (f': {got}' if got != '' else ''), flush=True)


# --- A site that can change version, and spoil a file ---
class Site(http.server.ThreadingHTTPServer):
    daemon_threads = True
    root, wrong, slow, posts = None, {}, {}, 0   # slow: { path: seconds before it answers }

    def handle_error(self, request, address):
        pass   # the browser hung up: a page was closed or the network cut


class Answer(http.server.BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def do_GET(self):
        path = self.path.split('?')[0].lstrip('/')
        if not path or path.endswith('/'):
            path += 'index.html'
        time.sleep(self.server.slow.get(path, 0))
        file = self.server.root / path
        body = self.server.wrong.get(path) or (file.read_bytes() if file.is_file() else None)
        status = 200 if body is not None else 404
        kind = {'.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.woff2': 'font/woff2'}.get(file.suffix) or mimetypes.guess_type(path)[0] or 'text/plain'
        body = body or b'not here'
        part = re.match(r'bytes=(\d+)-(\d+)', self.headers.get('Range', ''))
        if part:
            status, body = 206, body[int(part[1]):int(part[2]) + 1]
        self.send_response(status)
        if part:
            self.send_header('Content-Range', f'bytes {part[1]}-{part[2]}/*')
        elif kind.startswith('text/'):   # compressed, as GitHub Pages
            body = gzip.compress(body, 1)
            self.send_header('Content-Encoding', 'gzip')
        self.send_header('Content-Type', kind)
        self.send_header('Vary', 'Accept-Encoding')
        self.send_header('Cache-Control', 'max-age=600')   # as GitHub Pages
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        self.rfile.read(int(self.headers.get('Content-Length', 0)))
        self.server.posts += 1
        self.send_response(200)
        self.send_header('Content-Length', '0')
        self.end_headers()

    def log_message(self, *args):
        pass


def version(number, commit=None):
    """A copy of the site in which every script, style and page says its version."""
    folder = TEMP / f'v{number}'
    folder.mkdir()
    if commit:
        tar = subprocess.run(['git', 'archive', commit], cwd=ROOT, capture_output=True, check=True).stdout
        subprocess.run(['tar', '-x', '-C', folder], input=tar, check=True)
    else:
        listed = subprocess.run(['git', 'ls-files', '--cached', '--others', '--exclude-standard'], cwd=ROOT, capture_output=True, text=True).stdout.split('\n')
        for path in listed:
            if path and (ROOT / path).is_file() and not path.startswith(('tests/', 'docs/', '.')) and not path.endswith('.onnx'):
                (folder / path).parent.mkdir(parents=True, exist_ok=True)
                shutil.copy(ROOT / path, folder / path)
    for file in folder.rglob('*'):
        if file.suffix in ('.js', '.css', '.html') and 'vendor' not in file.parts and 'tests' not in file.parts and file.name != 'sw.js':
            mark = f'\n<!-- version {number} -->\n' if file.suffix == '.html' else f'\n/* version {number} */\n'
            file.write_bytes(file.read_bytes() + mark.encode())
    # A worker with a module of its own: it tells the versions it was made of.
    (folder / 'shared/test-worker.js').write_text(f"import {{ part }} from './test-part.js';\nsetTimeout(() => postMessage(['{number}', part]), 300);\n")
    (folder / 'shared/test-part.js').write_text(f"export const part = '{number}';\n")
    worker = (folder / 'sw.js').read_text()
    worker = re.sub(r"open-music-tools-v\d+", f'open-music-tools-v{number}', worker, count=1)
    if not commit:
        worker = worker.replace("const APP_SHELL = {\n", "const APP_SHELL = {\n  'shared/test-worker.js': '',\n  'shared/test-part.js': '',\n")
        worker = re.sub(r"^  '([^']+)': '[0-9a-f]*',$", lambda m: f"  '{m[1]}': '{hashlib.sha256((folder / m[1]).read_bytes()).hexdigest()[:10]}',", worker, flags=re.M)
    (folder / 'sw.js').write_text(worker)
    return folder


site = Site(('127.0.0.1', 0), Answer)
threading.Thread(target=site.serve_forever, daemon=True).start()
LIVE = f'http://live.localhost:{site.server_port}/'      # behaves as the real site
DEV = f'http://localhost:{site.server_port}/'            # behaves as on this computer

# In a page: the version of each of these files as the page gets them.
VERSIONS = """(async () => { const seen = [];
  for (const f of ['./', 'shared/ui/page.js', 'shared/ui/page.css', 'shared/ui/xmas-lights.js', 'hub/hub.js'])
    seen.push((/version (\\d+) (?:\\*|--)/.exec(await (await fetch('/' + f)).text()) || [])[1]);
  return [...new Set(seen)].join(' and '); })()"""
WORKER_VERSIONS = """new Promise((done) => { const w = new Worker('/shared/test-worker.js', { type: 'module' });
  w.onmessage = (e) => done([...new Set(e.data)].join(' and ')); w.onerror = () => done('error'); })"""
PAGE_VERSION = "(/version (\\d+)/.exec([...document.childNodes].map((n) => n.data).join()) || [])[1]"


def in_charge(page, number, seconds=30):
    """Waits until this version's worker is installed and in charge."""
    return page.until(f"(async () => navigator.serviceWorker.controller && (await (await caches.open('open-music-tools-pages')).match('/open-pages').then((r) => r.json())).current === 'open-music-tools-v{number}')()", seconds)


def test_worker():
    print('== Saved copies (sw.js)')
    v144, v900, v901 = version(144, NETWORK_FIRST), version(900), version(901)
    chrome = Chrome()
    page = chrome.page(PHONE, phone=True)

    # A returning visitor: the worker and the cache that are on the site now (v144).
    site.root = v144
    page.open(LIVE)
    page.js("navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready).then(() => 1)")
    page.until("navigator.serviceWorker.controller")
    page.js("caches.open('open-music-tools-models-v1').then((c) => c.put('/shared/vendor/whisper/test.onnx', new Response('model'))).then(() => 1)")
    page.js("caches.open('open-music-tools-cdn-v1').then((c) => c.put('https://tonejs.github.io/test.mp3', new Response('note'))).then(() => 1)")
    page.js("caches.open('someone-else').then(() => 1)")
    page.open(LIVE + 'metronome/')
    check('the version before: 144 is in charge', page.js('caches.keys().then((k) => k.join())').count('v144') == 1)

    site.root = v900   # the release
    page.open(LIVE + 'piano/')
    check('144 -> 900: the first page after the release is whole (from the network, as 144 does)', page.js(VERSIONS) == '900', page.js(VERSIONS))
    check('144 -> 900: the new worker takes over', in_charge(page, 900))
    check('144 -> 900: the open page still gets one version', page.js(VERSIONS) == '900', page.js(VERSIONS))
    page.open(LIVE)
    kept = sorted(page.js('caches.keys()'))
    check("the old set is gone; the models, the CDN files and other sites' caches stay", kept == ['open-music-tools-cdn-v1', 'open-music-tools-models-v1', 'open-music-tools-pages', 'open-music-tools-v900', 'someone-else'], kept)
    check('a saved model still opens', page.js("fetch('/shared/vendor/whisper/test.onnx').then((r) => r.text())") == 'model')

    # Saved first: with the network gone, every page opens.
    page.open(LIVE + 'ear-trainer/?utm_source=x')
    own = [r for r in page.requests if r[0].startswith(LIVE)]
    check('a return visit takes every file from the saved set', own and all(source == 'worker' for _, source in own), f'{len(own)} files')
    page.network(offline=True)
    opened = []
    for folder in ['', 'metronome/', 'chord-finder/', 'vocal-tuner/?view=graph', 'metronome/index.html', 'privacy/?lang=it']:
        page.open(LIVE + folder)
        opened.append(page.js(PAGE_VERSION) == '900' and page.js("document.fonts.size > 0 && !!document.querySelector('h1').textContent && location.href") == LIVE + folder)
    check('offline: the home page, tools, ?queries and the legal pages open at their own address', all(opened), opened)
    page.network()

    # What is not a saved file goes to the network as it is.
    check('a report (POST) reaches the server', page.js("fetch('/report', { method: 'POST', body: 'x' }).then((r) => r.status)") == 200 and site.posts == 1)
    check('a Range request goes to the network', page.js("fetch('/hub/hub.js', { headers: { Range: 'bytes=0-9' } }).then((r) => r.status)") == 206)
    check('a file outside the set comes from the network; a missing one is a 404', page.js("Promise.all([fetch('/robots.txt'), fetch('/nothing-here')]).then((r) => r.map((x) => x.status).join())") == '200,404')

    # The next release, with two pages open.
    other = chrome.page(COMPUTER)
    other.open(LIVE + 'metronome/')
    site.root = v901
    site.wrong = {'shared/ui/page.js': (v900 / 'shared/ui/page.js').read_bytes()}   # one server still has the old file
    page.open(LIVE + 'piano/')
    check('900 -> 901: the next page opens at once, in the saved version', page.js(PAGE_VERSION) == '900' and page.js(VERSIONS) == '900')
    time.sleep(3)
    check('a release with one old file in it is not installed', not in_charge(page, 901, 1) and page.js(VERSIONS) == '900')
    site.wrong = {}
    page.open(LIVE + 'intervle/')
    check('the next visit installs it whole', in_charge(page, 901))
    for name, p in (('the page that started the update', page), ('another open page', other)):
        check(f'{name} keeps the version it opened with', p.js(PAGE_VERSION) == '900' and p.js(VERSIONS) == '900', p.js(VERSIONS))
        check(f'{name}: a worker it starts now has that version too', p.js(WORKER_VERSIONS) == '900', p.js(WORKER_VERSIONS))
    # The browser stops an idle service worker: the list of open pages must survive that.
    page.send('ServiceWorker.enable')
    page.send('ServiceWorker.stopAllWorkers')
    time.sleep(0.5)
    check('also after the browser stopped the service worker', other.js(VERSIONS) == '900', other.js(VERSIONS))
    page.open(LIVE + 'piano/')
    check('the next page opened is the new version, whole', page.js(PAGE_VERSION) == '901' and page.js(VERSIONS) == '901' and page.js(WORKER_VERSIONS) == '901', page.js(VERSIONS))
    page.network(offline=True)
    page.open(LIVE + 'chordigits/')
    check('offline after the update', page.js(PAGE_VERSION) == '901')
    page.network()

    # One more release: the page from two versions ago, and what is thrown away.
    v902 = version(902)
    site.root = v902
    page.open(LIVE)
    check('901 -> 902 installs', in_charge(page, 902))
    check('a page open since two versions ago still has its own', other.js(VERSIONS) == '900', other.js(VERSIONS))
    other.close()
    page.open(LIVE)
    check('then 902, whole', page.js(VERSIONS) == '902')
    chrome.close()

    # A first visit, and a slow one that is cut short.
    chrome = Chrome()
    page = chrome.page(PHONE, phone=True)
    site.root = v901
    page.open(LIVE + 'piano/')
    check('a first visit saves the whole set', in_charge(page, 901) and page.js(VERSIONS) == '901')
    page.network(offline=True)
    page.open(LIVE + 'chord-finder/')
    check('and another tool opens offline after it', page.js(PAGE_VERSION) == '901')
    chrome.close()

    # On this computer the network comes first.
    chrome = Chrome()
    page = chrome.page()
    site.root = v900
    page.open(DEV)
    page.until('navigator.serviceWorker.controller')
    site.root = v901
    page.open(DEV)
    check('localhost: a changed file shows at once', page.js(PAGE_VERSION) == '901' and page.js(VERSIONS) == '901')
    page.network(offline=True)
    page.open(DEV)
    check('localhost: offline still opens', page.js(PAGE_VERSION) in ('900', '901'))
    chrome.close()


# --- The page opens when it is ready (look-early.js) ---
PAGES = sorted(str(p.parent.relative_to(ROOT)) + '/' for p in ROOT.glob('*/index.html') if p.parent.name not in ('pitch-detector', 'tests', 'docs'))
PAGES = ['', *PAGES, 'vocal-tuner/?view=graph']
# Notes what a person sees in the moment the page is uncovered.
WATCH = """new MutationObserver((_, watch) => { const root = document.documentElement;
    if (window.covered && !root.classList.contains('opening')) { watch.disconnect(); window.opened = { at: Math.round(performance.now()), text: seenText(), fonts: fontsThere() }; }
    if (root.classList.contains('opening')) window.covered = true;
  }).observe(document, { attributes: true, attributeFilter: ['class'], subtree: true });
function seenText() { return [...document.querySelectorAll('[data-i18n]')].filter((el) => !el.closest('#bug-report')).map((el) => el.textContent).join('|').slice(0, 4000); }
function fontsThere() { const css = getComputedStyle(document.body); return ['--font-main', '--font-display', '--font-num'].every((f) => document.fonts.check('16px ' + css.getPropertyValue(f).split(',')[0])); }"""
SIGN = "(document.getElementById('page-opening') || {}).className || ''"


NO_WORKER = {'sw.js': b'throw new Error("no worker in this test");'}


def look(page, theme, lang):
    page.js(f"localStorage.setItem('open-music-tools.look.v1', JSON.stringify({{ theme: '{theme}', lang: '{lang}' }}))")


def test_page():
    print('== A page opens when it is ready (look-early.js)')
    site.root = version(903)
    chrome = Chrome()
    page = chrome.page(PHONE, phone=True)
    page.before(WATCH)
    page.open(LIVE + 'robots.txt')
    titles = {}
    for (size, phone), theme, lang in (((PHONE, True), 'liquid', 'it'), ((PHONE, True), 'retro', 'en'), ((COMPUTER, False), 'liquid', 'en'), ((COMPUTER, False), 'retro', 'it')):
        page.resize(size, phone)
        look(page, theme, lang)
        bad, times = [], []
        for folder in PAGES:
            page.open(LIVE + folder)
            if not page.until('window.opened', 8):
                bad.append(f'{folder}: never opened')
                continue
            opened = page.js('window.opened')
            times.append(opened['at'])
            titles[folder, lang] = page.js("document.querySelector('[data-i18n]').closest('body').innerText.slice(0, 300)")
            if opened['text'] != page.js('seenText()') or page.js('document.documentElement.lang') != lang:
                bad.append(f'{folder}: the texts changed')
            if not opened['fonts'] or page.js("document.body.dataset.theme") != theme:
                bad.append(f'{folder}: the look changed')
            if page.js(SIGN) or page.errors:
                bad.append(f'{folder}: {page.js(SIGN)} {page.errors[:1]}')
        check(f"{'phone' if phone else 'computer'}, {theme}, {lang}: {len(PAGES)} pages open once, in their own font and language", not bad, '; '.join(bad) or f'in {sorted(times)[len(times) // 2]} ms (middle one), {max(times)} ms at most')
    same = [f for f in PAGES if titles.get((f, 'en')) == titles.get((f, 'it'))]
    check('every page is really in Italian when Italian is chosen', not same, same or '')
    page.js("localStorage.clear()")
    page.open(LIVE + 'metronome/?lang=es')
    check('an address with ?lang=es opens in Spanish', page.until('window.opened', 8) and page.js("document.documentElement.lang") == 'es' and page.js("window.opened.text === seenText()"))
    chrome.close()

    # Things that fail. No service worker here: every file comes from the network.
    site.wrong = NO_WORKER

    def visit(what, folder, seconds=8, block=(), slow=None, **network):
        chrome = Chrome()
        page = chrome.page(PHONE, phone=True)
        page.before(WATCH)
        page.block(list(block))
        site.slow = slow or {}
        page.network(**network)
        page.open(LIVE + folder, wait=False)
        opened = page.until('window.opened', seconds)
        return chrome, page, opened, (page.js('window.opened') or {}).get('at')

    for what, folder, block in (('a module', 'metronome/', '*/shared/ui/modal.js'), ("the page's own script", 'piano/', '*/piano.js'), ('a style sheet', 'intervle/', '*/intervle.css'), ('Tone.js', 'ear-trainer/', '*/Tone.js'), ("Choordination's sound module", 'choordination/', '*/shared/sound.js')):
        chrome, page, opened, at = visit(what, folder, block=[block])
        check(f"{what} doesn't load: the page shows, with the card", opened and page.until(f"({SIGN}) === 'failed'", 3), f'{at} ms')
        if what == 'a module':
            page.block([])
            page.js("document.querySelector('#page-opening .again').click()")
            check('its Reload button opens the page', page.until('window.opened', 8) and not page.js(SIGN))
        chrome.close()
    chrome, page, opened, at = visit('a font', 'metronome/', block=['*/familjen-grotesk.woff2'])
    check("the font doesn't load: the page shows, no card", opened and page.js(SIGN) == '', f'{at} ms')
    chrome.close()
    chrome, page, opened, at = visit('a slow font', 'metronome/', slow={'shared/fonts/familjen-grotesk.woff2': 15})
    check('the font hangs: the page shows a second after its module', opened and at < 3000 and page.js(SIGN) == '', f'{at} ms')
    chrome.close()
    chrome, page, opened, at = visit('a slow module', 'metronome/', slow={'shared/ui/modal.js': 6})
    check('a module hangs: the page shows after 4 s and says it is still loading', opened and 3900 < at < 4600 and page.js(SIGN) == 'still', f'{at} ms')
    check('and the note goes when the module has run', page.until(f"({SIGN}) === ''", 6) and page.js("document.documentElement.lang") == 'en')
    chrome.close()
    chrome, page, opened, at = visit('a dead module', 'metronome/', slow={'shared/ui/modal.js': 40})
    check('a module that never comes: the card after 20 s', page.until(f"({SIGN}) === 'failed'", 22))
    chrome.close()
    chrome, page, opened, at = visit('the bars', 'piano/', latency=150, kbps=1600)
    check('a first visit on a slow connection (1.6 Mbit/s, 150 ms) opens ready', opened and page.js('window.opened.text === seenText() && window.opened.fonts') and not page.js(SIGN), f'{at} ms')
    chrome.close()
    site.slow, site.wrong = {}, {}


def test_prefetch():
    print('== A tool is fetched when its card is pointed at (hub.js)')
    site.root = version(904)
    chrome = Chrome()
    page = chrome.page()
    site.wrong = NO_WORKER
    page.open(LIVE)
    page.until('!document.documentElement.classList.contains("opening")')

    def over(folder, ms):
        x, y = page.js(f"(() => {{ const el = document.querySelector('a.tool-card[href=\"{folder}\"]'); el.scrollIntoView({{ block: 'center', behavior: 'instant' }}); const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }})()")
        page.requests.clear()
        page.send('Input.dispatchMouseEvent', {'type': 'mouseMoved', 'x': x, 'y': y})
        time.sleep(ms / 1000)
        page.send('Input.dispatchMouseEvent', {'type': 'mouseMoved', 'x': 2, 'y': 2})
        time.sleep(1.5)
        return [address for address, _ in page.requests]
    check('a mouse passing over a card fetches nothing', over('chord-finder/', 10) == [])
    got = over('chord-finder/', 300)
    check('a mouse resting on it fetches the page and its modules', any(a.endswith('/chord-finder.js') for a in got) and any(a.endswith('/shared/cqt.js') for a in got), f'{len(got)} files')
    heavy = [a for a in got if re.search(r'\.(mp3|onnx|wasm|wav|woff2|task)$|/vendor/', a)]
    check('but no models, sounds or fonts', got and not heavy, heavy or '')
    page.open(LIVE + 'chord-finder/')
    again = [a for a, source in page.requests if a.startswith(LIVE) and source == 'network' and a.endswith(('.js', '.css'))]
    check('the tool then opens without fetching its scripts again', not [a for a in again if not a.endswith('/sw.js')], again or '')
    chrome.close()
    site.wrong = {}


PARTS = {'worker': test_worker, 'page': test_page, 'prefetch': test_prefetch}

if __name__ == '__main__':
    try:
        for name in sys.argv[1:] or PARTS:
            PARTS[name]()
    finally:
        shutil.rmtree(TEMP, ignore_errors=True)
    print(f'\n{failed} check(s) failed.' if failed else '\nAll loading checks pass.')
    sys.exit(failed > 0)
