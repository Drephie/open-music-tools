#!/usr/bin/env python3
"""Recording in the Piano (piano/record.js), in the Chrome on this Mac. Run it from the
repo root after changing piano/record.js, piano/metronome.js, shared/transport.js or
shared/recorder*.js:

    python3 tests/tools/piano-record-test.py

Real takes, read back from the MP3: with the metronome, beat 1 is always at the same place
(0.12 s: 0.1 s of room and the MP3's own delay) and the clicks are exactly a beat apart; with
the click off the file is silent when nobody plays; dense chords and the click never clip;
the microphone is asked for only with Record my voice, and let go of; a refused one loses
nothing. Half of the takes are the first of a page, where Chrome skips some sound.
"""
import functools
import http.server
import pathlib
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from chrome import Chrome  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
failed = 0


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class Site(http.server.ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 128

    def handle_error(self, request, address):
        pass


site = Site(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT))
threading.Thread(target=site.serve_forever, daemon=True).start()
PAGE = f'http://localhost:{site.server_port}/piano/'

SETUP = """window.saved = []; window.asked = 0;
const url = URL.createObjectURL; URL.createObjectURL = (b) => { if (b instanceof File) saved.push(b); return url.call(URL, b); };
HTMLAnchorElement.prototype.click = function () {};
const ask = navigator.mediaDevices.getUserMedia; navigator.mediaDevices.getUserMedia = async (a) => { asked++; window.mic = await ask.call(navigator.mediaDevices, a); return mic; };
window.wait = (ms) => new Promise((r) => setTimeout(r, ms));
window.key = (code, ms) => { const say = (type) => document.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true })); say('keydown'); setTimeout(() => say('keyup'), ms); };
window.take = async ({ met, click = false, voice = false, chords = false, ms = 1200 }) => {
  const turn = (id, on) => { const b = document.getElementById(id); if ((b.ariaChecked === 'true') !== on) b.click(); };
  turn('rec-click', click); turn('rec-voice', voice);
  const s = document.getElementById('met-bpm-slider'); s.value = 240; s.dispatchEvent(new Event('input'));
  const start = document.getElementById('met-start'); if (start.classList.contains('playing') !== met) start.click();
  const dot = document.querySelector('.rec-btn');
  saved.length = 0; dot.click();
  for (let i = 0; i < 400 && !dot.matches('.recording:not(.counting)'); i++) await wait(25);   // after the count
  for (let left = ms; left > 0; left -= 550) { if (chords) for (const c of 'ASDFGHJKWE') key('Key' + c, 500); await wait(Math.min(550, left)); }
  dot.click();
  for (let i = 0; i < 100 && !saved.length; i++) await wait(50);
  if (!saved.length) return null;
  const x = (await new OfflineAudioContext(1, 1, 48000).decodeAudioData(await saved[0].arrayBuffer())).getChannelData(0), hits = [];
  let peak = 0;
  for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > peak) peak = v; if (v > 0.05 && i > (hits[hits.length - 1] ?? -1) * 48000 + 4800) hits.push(i / 48000); }
  return { name: saved[0].name, seconds: x.length / 48000, peak, hits, asked, mic: window.mic ? mic.getTracks()[0].readyState : null, notice: !!document.getElementById('mic-notice') };
}"""


def check(name, ok, got=''):
    global failed
    failed += not ok
    print(('pass  ' if ok else 'FAIL  ') + name + ('' if ok else f': {got}'), flush=True)


def visit(flags=()):
    chrome = Chrome(flags=['--disable-renderer-backgrounding', '--use-fake-device-for-media-stream', *flags])
    page = chrome.page()
    page.before(SETUP)
    return chrome, page


def opened(page):
    page.open(PAGE)
    page.until("!document.documentElement.classList.contains('opening') && !document.documentElement.dataset.piano", 15)
    time.sleep(0.5)


def beats():
    chrome, page = visit()
    for i in range(5):
        opened(page)
        for which in ('first', 'second'):
            r = page.js('take({ met: true, click: true })')
            ok = r and len(r['hits']) >= 2 and abs(r['hits'][0] - 0.12) < 0.012 and all(abs(b - a - 0.25) < 0.004 for a, b in zip(r['hits'], r['hits'][1:]))
            check(f'page {i + 1}, {which} take: beat 1 in its place, clicks a beat apart', ok, r)
    check('no errors', not page.errors, page.errors)
    chrome.close()


def files():
    chrome, page = visit(['--use-fake-ui-for-media-stream'])
    opened(page)
    r = page.js('take({ met: true })')
    check('click off, nobody plays: a silent file', r and r['peak'] < 0.001 and r['seconds'] > 0.5, r)
    check('an MP3 with the day in its name', r and r['name'].startswith('piano-20') and r['name'].endswith('.mp3'), r)
    r = page.js('take({ met: true, click: true, chords: true, ms: 2200 })')
    check('ten notes and the click: loud, never clipped', r and 0.3 < r['peak'] < 0.99, r)
    check('the microphone was never asked for', r and r['asked'] == 0, r)
    r = page.js('take({ met: false, voice: true })')
    check('Record my voice: asked once, heard, let go of', r and r['asked'] == 1 and r['peak'] > 0.05 and r['mic'] == 'ended', r)
    page.js("document.querySelector('.rec-btn').click()")
    check('while recording: Stop on the button, the tempo locked', page.until("document.querySelector('.rec-btn').matches('.recording') && document.getElementById('met-tap').disabled", 10))
    page.js("document.querySelector('.rec-btn').click()")
    page.until("!document.getElementById('met-tap').disabled", 10)
    n = page.js('saved.length')
    page.js("(document.getElementById('rec-voice').click(), document.getElementById('met-start').click(), document.querySelector('.rec-btn').click())")
    counting = page.until("document.querySelector('.rec-btn').matches('.counting')", 10)
    page.js("document.querySelector('.rec-btn').click()")
    page.until("!document.getElementById('met-tap').disabled", 10)
    check('stopped during the count: no file, no message', counting and page.js('saved.length') == n and not page.js("!!document.getElementById('mic-notice')"))
    check('no errors', not page.errors, page.errors)
    chrome.close()


def refused():
    chrome, page = visit(['--deny-permission-prompts'])
    opened(page)
    r = page.js('take({ met: false, voice: true, chords: true })')
    check('microphone refused: the piano is recorded, and a message says so', r and r['notice'] and r['peak'] > 0.05, r)
    chrome.close()


with ThreadPoolExecutor(3) as pool:
    for done in [pool.submit(part) for part in (beats, files, refused)]:
        done.result()
print(f'{failed} failed' if failed else 'All passed')
sys.exit(bool(failed))
