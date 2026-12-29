#!/usr/bin/env python3
"""Recording in Chordigits and Choordination (shared/recorder.js), in the Chrome on this
Mac, with a made-up camera: a film of the tools' own hand pictures, which the hand
tracking reads like real hands. Run it from the repo root after changing recorder.js,
its workers, record-picture.js, mp4.js or how the two tools draw:

    python3 tests/tools/recorder-test.py page                 tests/recorder.html
        --minutes 5   a long film with a flash and a beep every second: do they stay together?
    python3 tests/tools/recorder-test.py speed chordigits     off and on, in turns (1 minute)
        --rounds N    more turns, when the Mac is busy (8 or more to trust it)
        --phone       a phone's size and a processor 4 times slower
        --window      a Chrome you can see: only when nobody is using this Mac
    python3 tests/tools/recorder-test.py looks choordination [theme …]   records in each theme:
                      the film must look like the page
        --phone       a phone's size
        --size 1000x900   another window
    python3 tests/tools/recorder-test.py long chordigits --minutes 5     memory, and sync at the end
        --save DIR    keeps the films and the pictures
    python3 tests/tools/recorder-test.py guide chordigits     Learn a song (shared/song-guide.js):
                      the guide, the click and the song are in no film; and practising with it

speed fails when recording takes more than 12 in 100 of the frames: on this Mac (M1 Pro, busy) it
takes about 5 to 10. It prints, for each turn: frames per second, the time between frames (the middle one,
95 in 100, the worst), how many took over 33 ms, camera pictures read per second, the
page's own work per frame, tasks over 50 ms, Chrome's processor use (cores) and memory.
own ms is the recorder's own code; the rest of what it costs is waiting for the graphics chip.
Run it with nothing else running.
"""
import argparse
import base64
import functools
import http.server
import json
import os
import pathlib
import re
import statistics
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from chrome import Chrome  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
ask = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ask.add_argument('part', choices=['page', 'speed', 'looks', 'long', 'guide'])
ask.add_argument('tool', nargs='?', default='chordigits', choices=['chordigits', 'choordination'])
ask.add_argument('themes', nargs='*')
ask.add_argument('--rounds', type=int, default=3)
ask.add_argument('--minutes', type=float)
ask.add_argument('--phone', action='store_true')
ask.add_argument('--size')
ask.add_argument('--window', action='store_true')
ask.add_argument('--save')
args = ask.parse_args()
sys.stdout.reconfigure(line_buffering=True)
THEMES = args.themes or ['liquid', 'y2k', 'pink', 'bw', 'retro', 'rouge', 'snap', 'christmas']
SAVE = pathlib.Path(args.save) if args.save else pathlib.Path(tempfile.mkdtemp(prefix='omt-films-'))
SAVE.mkdir(parents=True, exist_ok=True)
failed = 0


def check(name, ok, got=''):
    global failed
    failed += not ok
    print(('pass  ' if ok else 'FAIL  ') + name + (f': {got}' if got != '' else ''))


# The hand tracking's files (20 MB), kept on this Mac after the first run: each Chrome here starts empty.
KEPT = pathlib.Path(tempfile.gettempdir()) / 'omt-vision-files'
OUTSIDE = {'code': 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/', 'models': 'https://storage.googleapis.com/mediapipe-models/'}
one_at_a_time = threading.Lock()


class Quiet(http.server.SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def do_GET(self):
        path = self.path.split('?')[0]
        _, first, rest = (path + '//').split('/', 2)
        if path == '/shared/vision-files.js':
            data = (ROOT / 'shared/vision-files.js').read_text()
            for name, address in OUTSIDE.items():
                data = data.replace(address, HOME + 'outside-' + name + '/')
            return self.give(data.encode(), 'text/javascript')
        if not first.startswith('outside-'):
            return super().do_GET()
        rest = rest.strip('/')
        file = KEPT / rest.replace('/', '_')
        with one_at_a_time:
            if not file.exists():
                KEPT.mkdir(exist_ok=True)
                data = urllib.request.urlopen(OUTSIDE[first[8:]] + rest, timeout=120).read()
                file.with_suffix('.part').write_bytes(data)
                file.with_suffix('.part').rename(file)
        self.give(file.read_bytes(), 'application/wasm' if rest.endswith('.wasm') else 'text/javascript' if rest.endswith('js') else 'application/octet-stream')

    def give(self, data, kind):
        self.send_response(200)
        self.send_header('Content-Type', kind)
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *a):
        pass


class Site(http.server.ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 128   # a page asks for 30 files at once

    def handle_error(self, *a):
        pass   # the browser hung up


site = Site(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT))
threading.Thread(target=site.serve_forever, daemon=True).start()
HOME = f'http://localhost:{site.server_port}/'

# 4 s of film. Signs of chordigits/hands.webp by place; the camera sees them the other way round.
FILM = """(async () => {
  const load = async (n) => { const i = new Image(); i.src = '/chordigits/' + n + '.webp'; await i.decode(); return i; };
  const grey = await load('hands'), shape = await load('hands-shape');
  const hand = (k) => { const c = new OffscreenCanvas(240, 300), x = c.getContext('2d'); x.drawImage(grey, -240 * k, 0);
    x.globalCompositeOperation = 'hard-light'; x.fillStyle = 'rgba(222, 158, 128, 0.55)'; x.fillRect(0, 0, 240, 300);
    x.globalCompositeOperation = 'destination-in'; x.drawImage(shape, -240 * k, 0); return c; };
  const pinch = async () => { const out = [], g = new Image(), s = new Image(); g.src = '/choordination/hands.webp'; s.src = '/choordination/hands-shape.webp'; await g.decode(); await s.decode();
    for (const k of [0, 1]) { const c = new OffscreenCanvas(320, 400), x = c.getContext('2d'); x.drawImage(g, -320 * k, 0); x.globalCompositeOperation = 'hard-light'; x.fillStyle = 'rgba(222, 158, 128, 0.55)'; x.fillRect(0, 0, 320, 400);
      x.globalCompositeOperation = 'destination-in'; x.drawImage(s, -320 * k, 0); out.push(c); } return out; };
  const [left, right, open] = %s ? [...await pinch(), hand(4)] : [hand(10), hand(3), hand(4)];
  const c = new OffscreenCanvas(1280, 720), x = c.getContext('2d'); let all = '';
  for (let i = 0; i < 120; i++) {
    const a = i / 30 * Math.PI;
    x.setTransform(1, 0, 0, 1, 0, 0);
    const g = x.createLinearGradient(0, 0, 1280, 720); g.addColorStop(0, '#59667a'); g.addColorStop(1, '#a09c94'); x.fillStyle = g; x.fillRect(0, 0, 1280, 720);
    x.setTransform(-1, 0, 0, 1, 1280, 0);
    x.drawImage(left, 120, 130 + 5 * Math.cos(a), 400, 500);
    x.drawImage(i < 60 ? right : open, 760 + 6 * Math.sin(a), 130, 400, 500);
    const b = new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: 0.85 })).arrayBuffer());
    let s = ''; for (let k = 0; k < b.length; k += 8192) s += String.fromCharCode(...b.subarray(k, k + 8192)); all += (all ? ' ' : '') + btoa(s);
  }
  return all;
})()"""

# Every frame, every camera picture the page could read, its own work, and the takes instead of downloads.
WATCH = """(() => {
  const w = window.watch = { frames: [], tasks: [], camera: 0, work: 0, own: 0 };
  window.takes = [];
  const make = URL.createObjectURL; URL.createObjectURL = (b) => { if (b instanceof File) takes.push(b); return make(b); };
  const press = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (!this.download) press.call(this); };
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) w.tasks.push([e.startTime, e.duration]); }).observe({ type: 'longtask' }); } catch {}
  const real = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (f) => real((t) => { const a = performance.now(); try { f(t); } finally { w.work += performance.now() - a; } });
  // The recorder's own calls: it is the only one here that draws with WebGL 1 (the hand tracking uses 2).
  const timed = (on, name) => { const was = on[name]; on[name] = function (...a) { const t = performance.now(); try { return was.apply(this, a); } finally { w.own += performance.now() - t; } }; };
  for (const name of ['texImage2D', 'drawArrays']) timed(WebGLRenderingContext.prototype, name);
  if (window.VideoFrame) window.VideoFrame = new Proxy(VideoFrame, { construct(V, a) { const t = performance.now(); try { return new V(...a); } finally { w.own += performance.now() - t; } } });
  let last = 0, seen = -1;
  const frame = (now) => { const v = document.getElementById('webcam'); if (v && v.currentTime !== seen) { seen = v.currentTime; w.camera++; } if (last) w.frames.push(now - last); last = now; real(frame); };
  real(frame);
})()"""


def family(root):
    """Processor seconds and memory in MB of this Chrome, and of everything else."""
    rows, children = {}, {}
    for line in subprocess.run(['ps', '-Axo', 'pid=,ppid=,cputime=,rss='], capture_output=True, text=True).stdout.splitlines():
        pid, parent, cpu, rss = line.split()
        seconds = 0
        for part in re.split('[:-]', cpu):
            seconds = seconds * 60 + float(part)
        rows[int(pid)] = (seconds, int(rss) / 1024)
        children.setdefault(int(parent), []).append(int(pid))
    ours, todo = [], [root]
    while todo:
        pid = todo.pop()
        if pid in rows:
            ours.append(rows.pop(pid))
        todo += children.get(pid, [])
    return sum(r[0] for r in ours), sum(r[1] for r in ours), sum(r[0] for r in rows.values())


def share(values, p):
    values = sorted(values)
    return values[min(len(values) - 1, int(len(values) * p))] if values else 0


chrome = None
SIZE = tuple(map(int, args.size.split('x'))) if args.size else (844, 390) if args.phone else (1440, 810)


def begin():
    """The tool with its camera on, the hands seen and the sound awake."""
    global chrome
    maker = Chrome()
    try:
        page = maker.page()
        page.open(HOME + 'tests/hands.html')
        film = b''.join(base64.b64decode(p) for p in page.js(FILM % ('true' if args.tool == 'choordination' else 'false'), 60).split())
    finally:
        maker.close()
    path = SAVE / f'camera-{args.tool}.mjpeg'
    path.write_bytes(film)
    chrome = Chrome(window=args.window, flags=['--disable-renderer-backgrounding', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-video-capture={path}'])
    page = chrome.page(size=SIZE, phone=args.phone)
    page.send('Emulation.setDeviceMetricsOverride', {'width': SIZE[0], 'height': SIZE[1], 'deviceScaleFactor': 3 if args.phone else 2, 'mobile': args.phone})
    page.before(WATCH)
    page.open(HOME + 'tests/hands.html')
    page.js("localStorage.setItem('chordigits.settings.v2', JSON.stringify({ seenHow: true }))")
    page.js("localStorage.setItem('open-music-tools.look.v1', JSON.stringify({ theme: '%s', lang: 'en' }))" % THEMES[0])
    page.open(HOME + args.tool + '/')
    time.sleep(1.5)
    if args.tool == 'chordigits':
        page.js("document.getElementById('start-camera').offsetParent && document.getElementById('start-camera').click()")
        ok = page.until("document.body.classList.contains('camera-on')", 90)
    else:
        page.js("document.getElementById('start-btn').click()")
        ok = page.until("document.body.classList.contains('engine-on') && !document.body.classList.contains('booting')", 90)
    page.js("window.dispatchEvent(new MouseEvent('click'))")
    check('the camera and the hands are on', ok)
    if not ok:
        sys.exit('no hands: nothing here would mean anything')
    if args.phone and args.part == 'speed':
        page.send('Emulation.setCPUThrottlingRate', {'rate': 4})
    time.sleep(4)
    return page


CHORD = "document.getElementById('chord-live').textContent"


def start(page, film=True, voice=True):
    button = 'touch-record-btn' if page.js("!document.getElementById('record-btn').offsetParent") else 'record-btn'
    page.js(f"document.getElementById('{button}').click()")
    page.until("document.getElementById('%s').style.display !== 'none'" % ('rec-modal' if args.tool == 'chordigits' else 'rec-choice-modal'), 10)
    time.sleep(0.5)
    page.js("document.getElementById('rec-voice').checked = %s" % ('true' if voice else 'false'))
    page.js("document.getElementById('%s').click()" % (('rec-video' if film else 'rec-audio') + ('' if args.tool == 'chordigits' else '-btn')))
    return page.until("document.getElementById('record-btn').classList.contains('recording')", 15)


def stop(page, name=None):
    page.js('takes.length = 0')
    page.js("document.getElementById('record-btn').click()")
    if not page.until("takes.length > 0 || !!document.getElementById('take-card')", 40):
        return None
    page.js("document.querySelector('#take-card .close')?.click()")
    about = page.js('[takes[0].name, takes[0].size, takes[0].type]')
    if name:
        with open(SAVE / (name + '.' + about[0].rsplit('.', 1)[1]), 'wb') as out:
            for at in range(0, about[1], 3 << 20):
                out.write(base64.b64decode(page.js("new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(takes[0].slice(%d, %d)); })" % (at, at + (3 << 20)))))
    return about


def turn(page, label, seconds):
    page.js("Object.assign(watch, { frames: [], tasks: [], camera: 0, work: 0, own: 0 }) && true")
    cpu, _, others = family(chrome.process.pid)
    began = time.time()
    time.sleep(seconds)
    w = page.js('watch')
    span = time.time() - began
    cpu2, memory, others2 = family(chrome.process.pid)
    f = w['frames']
    row = {'turn': label, 'fps': len(f) / span, 'middle': share(f, .5), 'p95': share(f, .95), 'worst': max(f, default=0), 'over33': 100 * sum(d > 34 for d in f) / max(1, len(f)),
           'camera': w['camera'] / span, 'work': w['work'] / max(1, len(f)), 'own': w['own'] / max(1, len(f)), 'tasks': sum(d > 50 for _, d in w['tasks']), 'cores': (cpu2 - cpu) / span, 'memory': memory, 'others': (others2 - others) / span}
    print(''.join((f'{v:.1f}' if isinstance(v, float) else str(v)).rjust(9) for v in row.values()))
    return row


def speed():
    page = begin()
    print('chord heard:', page.js(CHORD))
    print(''.join(n.rjust(9) for n in ('turn', 'fps', 'middle', 'p95', 'worst', '>33 ms %', 'camera/s', 'work ms', 'own ms', 'tasks', 'cores', 'MB', 'others')))
    pairs = []
    for i in range(args.rounds):
        pair = {}
        for label in ('off', 'ON') if i % 2 == 0 else ('ON', 'off'):   # in turns, so a Mac that gets busier doesn't blame one of them
            if label == 'ON' and not start(page):
                return check('it records', False)
            time.sleep(1.5)
            pair[label] = turn(page, label, 6)
            if label == 'ON':
                about = stop(page)
                if not about or about[1] < 100000:
                    check('a film', False, about)
        pairs.append(pair)
    for key, most in (('fps', 12), ('camera', 12), ('work', 15)):
        off = statistics.mean(p['off'][key] for p in pairs)
        change = [100 * (p['ON'][key] - p['off'][key]) / p['off'][key] for p in pairs]
        mean, unsure = statistics.mean(change), statistics.stdev(change) / len(change) ** 0.5 if len(change) > 1 else 0
        check(f'{key}: {off:.1f} without recording, {mean:+.1f}% with it (give or take {unsure:.1f})', (mean if key == 'work' else -mean) <= most)
    check('no error in the page', not page.errors, page.errors or '')


# The camera moves a little between the two pictures, so each place is an average of a square.
# The whole picture is compared: the video shows the page with its buttons, the time and the credit.
# Not its four corners: outside a round frame the film has the frame's colour, the page its own.
APART = """(async () => { const read = async (b, part) => { const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); const c = new OffscreenCanvas(640, 360), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; const [l, t, w, h] = part || [0, 0, 1, 1]; x.drawImage(i, l * i.width, t * i.height, w * i.width, h * i.height, 0, 0, 640, 360);
    const d = x.getImageData(0, 0, 640, 360).data, sums = new Float64Array(32 * 18 * 4); for (let k = 0; k < d.length; k++) { const n = k >> 2; sums[4 * (32 * Math.floor(n / 640 / 20) + Math.floor(n %% 640 / 20)) + (k & 3)] += d[k] / 400; } return sums; };
  const a = await read('%s', %s), b = await read('%s'); let most = [0];
  for (let y = 0; y < 18; y++) for (let x = 0; x < 32; x++) { if ((x === 0 || x === 31) && (y === 0 || y === 17)) continue; const k = 4 * (y * 32 + x), d = Math.max(...[0, 1, 2].map((n) => Math.abs(a[k + n] - b[k + n]))); if (d > most[0]) most = [Math.round(d), x, y]; }
  return most; })()"""


# Where the stage is in the window (parts of its width and height), and its shape.
STAGE = "(() => { const r = document.querySelector('#stage, #container').getBoundingClientRect(); return [r.left / innerWidth, r.top / innerHeight, r.width / innerWidth, r.height / innerHeight, r.width / r.height]; })()"


def looks():
    page = begin()
    offered = page.js("[...document.querySelector('#theme-select, #theme-selector').options].map((o) => o.value)")   # Christmas only in its season
    print('not offered today:', [t for t in THEMES if t not in offered] or 'none')
    for theme in [t for t in THEMES if t in offered]:
        page.js("(() => { const s = document.querySelector('#theme-select, #theme-selector'); s.value = '%s'; s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()" % theme)
        time.sleep(1.2)
        going = start(page)
        page.js("document.activeElement?.blur(), document.getElementById('record-btn').style.animation = 'none', true")   # no ring, no blink: the two pictures are not of the same moment
        time.sleep(0.5)
        if args.tool == 'chordigits':   # another chord while it films: its light must move in the film too
            page.js("(() => { const all = [...document.querySelectorAll('#numbers > *')]; all.forEach((b, i) => b.classList.toggle('on', i === 1)); return true; })()")
        time.sleep(1.1)
        if args.tool == 'chordigits':
            check(f'{theme}: the second chord is lit when the pictures are taken', page.js("[...document.querySelectorAll('#numbers > *')].findIndex((b) => b.classList.contains('on'))") == 1)
        page.picture(str(SAVE / f'{args.tool}-{theme}-page.png'))
        if theme == THEMES[0]:   # a wrong name in a tool's `still` leaves a button out without a word
            source = (ROOT / ('chordigits/chordigits.js' if args.tool == 'chordigits' else 'choordination/index.html')).read_text()
            names = [n for n in re.findall(r"'([#.][\w .#-]+)'", re.search(r"for \(const part of \[(.*?)\]\)", source).group(1))] if args.tool == 'chordigits' else []
            check('every element the film names is on the page', all(page.js(f'!!document.querySelector({json.dumps(n)})') for n in names), names)
        stage = page.js(STAGE)
        time.sleep(0.6)
        about = stop(page, f'{args.tool}-{theme}') if going else None
        check(f'{theme}: a film', bool(about) and about[2] == 'video/mp4', about)
        if about:
            shot = page.js("""(async () => { const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(new Blob([takes[0]], { type: takes[0].type })); await new Promise((r) => { v.onloadeddata = r; });
              v.currentTime = Math.min(1.7, v.duration - 0.1); await new Promise((r) => { v.onseeked = r; }); const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); return [c.toDataURL('image/png').split(',')[1], v.videoWidth, v.videoHeight, v.duration]; })()""")
            (SAVE / f'{args.tool}-{theme}-film.png').write_bytes(base64.b64decode(shot[0]))
            print('      ', shot[1:])
            off = page.js(APART % (base64.b64encode((SAVE / f'{args.tool}-{theme}-page.png').read_bytes()).decode(), json.dumps(stage), shot[0]))
            check(f'{theme}: the stage and the film have the same shape, 16:9', abs(shot[1] / shot[2] - 16 / 9) < 0.02 and abs(stage[4] - 16 / 9) < 0.02, [shot[1:3], stage])
            check(f'{theme}: the film looks like the page', off[0] < 40, f'the most different place: {off}')
    full = page.js(STAGE)
    check('after the film the stage fills the window again', full[:4] == [0, 0, 1, 1], full)
    if start(page, film=False, voice=True):
        time.sleep(3)
    about = stop(page, f'{args.tool}-sound')
    check('the sound alone', bool(about) and about[2] == 'audio/wav' and about[1] > 400000, about)
    check('no error in the page', not page.errors, page.errors or '')
    print('films and pictures:', SAVE)


def long():
    page = begin()
    zero = family(chrome.process.pid)[1]
    if not start(page):
        check('it records', False)
        return
    started = time.time()
    rows, end = [], time.time() + (args.minutes or 5) * 60
    while time.time() < end:
        time.sleep(min(30, max(1, end - time.time())))
        rows.append(family(chrome.process.pid)[1])
        clock = page.js("document.getElementById('record-btn').textContent.trim()")
        print(f'       {clock}  {rows[-1]:.0f} MB (before: {zero:.0f})')
    began, recorded = time.time(), time.time() - started
    about = stop(page, f'{args.tool}-long')
    check('the long take', bool(about), about)
    length = page.js("""(async () => { const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(takes[0]); await new Promise((r) => { v.onloadedmetadata = r; });
      v.currentTime = v.duration - 0.2; await new Promise((r) => { v.onseeked = r; }); return [v.duration, v.readyState >= 2]; })()""")
    check('all of it, to the last picture', length[1] and abs(length[0] - recorded) < 1.5, f'{length[0]:.1f} s of {recorded:.1f}')
    print(f'       finished in {time.time() - began:.1f} s, file: {SAVE}')
    check('no error in the page', not page.errors, page.errors or '')


# How much of a picture is the colour the test gives the guide, in parts of a thousand.
PINK = """const pink = (c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let k = 0; k < d.length; k += 4) if (d[k] > 200 && d[k + 1] < 90 && d[k + 2] > 200) n++; return Math.round(4000 * n / d.length * 10) / 10; };"""
LOUD = """(async () => { const c = new OfflineAudioContext(1, 44100, 44100), b = await c.decodeAudioData(await takes[0].arrayBuffer()), x = b.getChannelData(0); let most = 0; for (const v of x) most = Math.max(most, Math.abs(v)); return [most, b.duration]; })()"""


def guide():
    page = begin()
    now = "document.querySelector('.sg-now .sg-chord').textContent"
    press = lambda what: page.js("document.querySelector('.sg-%s').click()" % what)
    page.js("document.getElementById('song-btn').click()")
    check('the window opens', page.until("!!document.querySelector('.sg-choose') && document.querySelector('.sg-choose').offsetParent !== null", 15))
    page.js("(async () => { const m = await import('/tests/song-guide-song.js'); m.giveSong(document.querySelector('.sg-file'), await m.makeSong({ voice: true })); return true; })()", 40)
    check('the song is ready', page.until("document.querySelector('.sg-go').offsetParent !== null", 40))
    press('go')
    # Bright pink, so a trace of it in the film can't be missed.
    page.js("(() => { const s = document.createElement('style'); s.textContent = '.sg-band, .sg-band * { background: #ff00ff !important; } .sg-aim * { stroke: #ff00ff !important; fill: #ff00ff !important; }'; document.head.append(s); window.counts = []; new MutationObserver(() => { const n = document.querySelector('.sg-band').dataset.count; if (n) counts.push([n, document.getElementById('record-btn').classList.contains('recording')]); }).observe(document.querySelector('.sg-band'), { attributes: true }); return true; })()")
    time.sleep(0.5)
    check('it films', start(page))
    counts = page.js('counts')
    check('it counts in, and the film begins on the last beat', [c[0] for c in counts][:3] == ['4', '3', '2'] and not any(c[1] for c in counts[:3]), counts)
    first = page.js(now)
    time.sleep(1.5)
    page.picture(str(SAVE / f'{args.tool}-guide-page.png'))
    time.sleep(2.2)
    check('the guide goes on while it films', page.js(now) != first, [first, page.js(now)])
    check('the beat is seen in their place', page.js("getComputedStyle(document.querySelector('.sg-pulse')).display === 'flex' && document.querySelectorAll('.sg-pulse .sg-lit').length === 1"))
    check('its buttons are away', page.js("getComputedStyle(document.querySelector('.sg-bar')).visibility") == 'hidden')
    about = stop(page, f'{args.tool}-guide')
    check('a film', bool(about) and about[2] == 'video/mp4', about)
    there = page.js("(async () => { %s const i = new Image(); i.src = 'data:image/png;base64,%s'; await i.decode(); const c = document.createElement('canvas'); c.width = 640; c.height = 360; c.getContext('2d').drawImage(i, 0, 0, 640, 360); return pink(c); })()" % (PINK, base64.b64encode((SAVE / f'{args.tool}-guide-page.png').read_bytes()).decode()))
    check('the guide is on the screen', there > 50, f'{there} in 1000')
    film = page.js("(async () => { %s const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(new Blob([takes[0]], { type: takes[0].type })); await new Promise((r) => { v.onloadeddata = r; }); const c = document.createElement('canvas'), out = []; c.width = 640; c.height = 360; for (const at of [0.05, 0.5, 1, 1.7, 2.5, 3.2]) { v.currentTime = Math.min(at, v.duration - 0.05); await new Promise((r) => { v.onseeked = r; }); c.getContext('2d').drawImage(v, 0, 0, 640, 360); out.push(pink(c)); } c.width = 1280; c.height = 720; c.getContext('2d').drawImage(v, 0, 0, 1280, 720); return [out, c.toDataURL('image/png').split(',')[1]]; })()" % PINK, 30)
    (SAVE / f'{args.tool}-guide-film.png').write_bytes(base64.b64decode(film[1]))
    check('and in no picture of the film', max(film[0]) < 1, film[0])
    check('the buttons are back', page.until("getComputedStyle(document.querySelector('.sg-bar')).visibility === 'visible' && document.querySelector('.sg-toggle').dataset.on === 'false'", 5))

    # Without hands, so whatever is heard in the sound is the song or the click.
    if args.tool == 'chordigits':
        page.js("document.querySelector('.cam-switch').click(), true")
    else:
        page.js("(() => { const s = document.getElementById('acc-mode'); s.value = 'keyboard'; s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()")
    time.sleep(1.5)
    key = lambda code, kind='keydown': page.js("document.body.dispatchEvent(new KeyboardEvent('%s', { code: '%s', key: '%s', bubbles: true })), true" % (kind, code, 'Enter' if code == 'Enter' else code[-1]))
    page.js("document.getElementById('record-btn').click()")
    check('the Record window offers the click', page.until("!!document.querySelector('input:is(.sg-rec-click *)') && document.querySelector('.sg-rec-click input').offsetParent !== null", 10))
    page.js("document.querySelector('.sg-rec-click input').click()")
    page.picture(str(SAVE / f'{args.tool}-guide-window.png'))
    page.js("[...document.querySelectorAll('.close-btn')].find((b) => b.offsetParent).click()")
    check('it records the sound, with the click in the ears', start(page, film=False, voice=False))
    time.sleep(3)
    about = stop(page)
    loud = page.js(LOUD, 20)
    check('neither the song nor the click is in it', loud[0] < 0.003 and loud[1] > 2.5, loud)

    # Practising: the right chord, waiting, another key, the way back.
    def play(degree, kind=None):
        if kind is not None:
            key(kind)
        key(f'Digit{degree}')
        if args.tool == 'choordination':
            key('Enter')

    def leave(degree):
        key(f'Digit{degree}', 'keyup')
        if args.tool == 'choordination':
            key('Enter', 'keyup')
    done = "document.querySelector('.sg-now').classList.contains('sg-done')"
    press('back')
    page.js("document.querySelector('.sg-back').click(), true")
    check('back at the beginning', page.until(f"/^(C|Do)/.test({now}.trim())", 3), page.js(now))
    kinds = page.js("[...document.querySelectorAll('.sg-now .sg-slice')].map((s) => s.textContent)")
    play(1, 'KeyQ' if args.tool == 'choordination' else None)
    check('the right chord is seen', page.until(done, 3), [page.js(CHORD), kinds])
    leave(1)
    page.js("document.querySelector('.sg-options').click(), true")
    time.sleep(0.3)
    page.js("document.querySelector('[data-switch=waitMe]').click(), document.querySelector('#song-options .close-btn').click(), true")
    press('toggle')
    waits = lambda name: page.until("document.querySelector('.sg-tell').textContent.includes('%s')" % name, 9)
    check('"Wait for me": the song stops at the first chord', waits('C'), page.js(now))
    play(1)
    page.until("document.querySelector('.sg-tell').textContent === ''", 3)
    leave(1)
    check('once played it goes on, and stops at the next', waits('G'), page.js("document.querySelector('.sg-tell').textContent"))
    where = page.js(now)
    time.sleep(1)
    check('and stays there', page.js(now) == where and where.strip().startswith('G'), page.js(now))
    play(5)
    check('until it is played', page.until("document.querySelector('.sg-tell').textContent === ''", 3))
    leave(5)
    check('then goes on to the one after', page.until(f"{now}.includes('A')", 5), page.js(now))
    press('toggle')
    for _ in range(4):
        press('forth')
    check('in the last line the chords are in the new key', page.until(f"/^D/.test({now}.trim())", 3), page.js(now))
    if args.tool == 'chordigits':
        names = page.js("document.getElementById('numbers').textContent")
        check('and so are the numbers', 'IDii' in names.replace(' ', ''), names)
    press('leave')
    check('closed, the tool has its own key and kinds again', page.until("document.querySelector('.song-guide').hidden && !document.body.classList.contains('song-guided')", 3)
          and (page.js("document.getElementById('numbers').textContent.replace(/ /g, '').startsWith('IC')") if args.tool == 'chordigits' else page.js("document.getElementById('mode-selector').value === '0_maj' && JSON.parse(localStorage.getItem('choordination.settings.v1')).key === '0_maj'")))
    check('no error in the page', not page.errors, page.errors or '')
    print('films and pictures:', SAVE)


def page_():
    global chrome
    chrome = Chrome(flags=['--disable-renderer-backgrounding'])
    page = chrome.page(size=(1280, 1300))
    page.open(HOME + 'tests/recorder.html' + (f'?ways=codecs&seconds={args.minutes * 60:.0f}' if args.minutes else ''))
    page.js("document.getElementById('start').click()")
    done = page.until("/PASS|FAIL/.test(document.getElementById('summary').textContent)", 120 + 180 * (args.minutes or 0))
    print(page.js("[...document.querySelectorAll('li')].map((l) => l.textContent).join('\\n')"))
    check('tests/recorder.html', done and page.js("document.getElementById('summary').className === 'pass'"), page.js("document.getElementById('summary').textContent"))


try:
    {'page': page_, 'speed': speed, 'looks': looks, 'long': long, 'guide': guide}[args.part]()
finally:
    if chrome:
        chrome.close()
print(f'{failed} failed' if failed else 'all pass')
sys.exit(bool(failed))
