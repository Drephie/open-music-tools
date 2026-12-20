#!/usr/bin/env python3
"""Sound when a page is hidden, left and brought back (shared/audio-session.js), in
every tool that makes sound, in the Chrome on this Mac. Run it from the repo root
after changing audio-session.js, pitch.js or how a tool starts and stops its sound:

    python3 tests/tools/sound-test.py              all of it (about 4 minutes)
    python3 tests/tools/sound-test.py leave piano/    one part, one tool

  leave   each tool plays, the page is hidden (what plays goes on, a silent page lets
          go), shown again, left and brought back by the Back button, and plays again
  mic     each tool that listens, with made-up microphones: what it says and its Try again

Chrome has no navigator.audioSession, so a stand-in follows Safari's rules: it keeps
the type, and the microphone is refused while the type is 'playback'. This checks our
code, not what a real iPhone does.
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
    print(('pass  ' if ok else 'FAIL  ') + name + (f': {got}' if got != '' and not ok else ''), flush=True)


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

# Every AudioContext of the page, what reaches the speakers, Safari's audio session and a page that can be hidden.
SETUP = """(() => {
  const Real = window.AudioContext, connect = AudioNode.prototype.connect, meters = new Map();
  window.contexts = []; window.loudest = 0; window.seen = 'visible';
  window.AudioContext = class extends Real { constructor(...a) { super(...a); contexts.push(this); } };
  AudioNode.prototype.connect = function (to, ...rest) {
    if (to instanceof AudioDestinationNode && this.context instanceof Real) {
      if (!meters.has(this.context)) { const m = this.context.createAnalyser(), data = new Float32Array(2048); m.fftSize = 2048; meters.set(this.context, m);
        setInterval(() => { if (this.context.state !== 'running') return; m.getFloatTimeDomainData(data); for (const v of data) if (Math.abs(v) > loudest) loudest = Math.abs(v); }, 20); }
      connect.call(this, meters.get(this.context)); }
    return connect.call(this, to, ...rest); };
  window.states = () => contexts.filter((c) => c.state !== 'closed').map((c) => c.state);
  Object.defineProperty(navigator, 'audioSession', { value: { type: 'auto' } });
  Object.defineProperty(document, 'visibilityState', { get: () => seen });
  Object.defineProperty(document, 'hidden', { get: () => seen === 'hidden' });
  window.turn = (to) => { seen = to; document.dispatchEvent(new Event('visibilitychange')); return true; };
  window.addEventListener('pageshow', (e) => { if (e.persisted) window.fromMemory = true; });
})()"""
WHERE = """(() => { const el = [...document.querySelectorAll('%s')].find((e) => e.offsetParent); if (!el) return null; el.scrollIntoView({ block: 'center', behavior: 'instant' });
  const r = el.getBoundingClientRect(); return [r.x + (el.tagName === 'CANVAS' ? 16 : r.width / 2), r.y + r.height * 0.6]; })()"""


def press(page, *buttons):
    for what in buttons:
        at = page.js(WHERE % what)
        if at:
            for kind in ('mousePressed', 'mouseReleased'):
                page.send('Input.dispatchMouseEvent', {'type': kind, 'x': at[0], 'y': at[1], 'button': 'left', 'clickCount': 1})
            time.sleep(0.4)


def sounds(page, seconds=12):
    page.js('(loudest = 0, true)')
    return page.until('loudest > 0.004', seconds)


SONG = """(async () => { const rate = 44100, n = rate * 12, b = new DataView(new ArrayBuffer(44 + n * 2)), s = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  s(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); s(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); s(36, 'data'); b.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) { const t = i / rate, beat = t %% 0.5; b.setInt16(44 + i * 2, 9000 * (Math.sin(2764 * t) + Math.sin(3482 * t) + Math.sin(4142 * t)) / 3 + 12000 * Math.exp(-beat * 40) * Math.sin(600 * beat), true); }
  const data = new DataTransfer(); data.items.add(new File([b.buffer], 'test.wav', { type: 'audio/wav' }));
  const input = document.querySelector('%s'); input.files = data.files; input.dispatchEvent(new Event('change', { bubbles: true })); return true; })()"""
RACK = "import('/shared/sound.js').then(async ({ createRack }) => { window.rack = await createRack(); return true; })"

# Each tool: what to press to hear it, and whether it goes on while the page is hidden.
PLAYS = {
    'metronome/': (['#start-btn'], True),
    'jam-machine/': (['#play-btn'], True),
    'key-speed-changer/': (['#play-btn'], True),
    'bpm-key-finder/': (['#play-btn'], True),
    'piano/': (['.middle-c'], False),
    'ear-trainer/': (['#mode-practice', '#game-btn', '#hear-btn'], False),
    'intervle/': (['#play-btn'], False),
    'falls-flat/': (['#play-btn'], False),
    'music-theory/': (['#course-next', '#learn-go', '#hear-btn'], False),
    'harmony-trainer/': (['#course-next', '.chip', '.hear-choice', '#setup-go', '#learn-go', '#hear-btn'], False),
    'pitch-training/': (['#start-note'], False),
    'vocal-tuner/?view=graph': (['#graph-canvas'], False),
}
SONGS = {'key-speed-changer/': '#file-input', 'bpm-key-finder/': '#file-input'}
# These need a song and a model, or a camera: their page's own piano instead.
OTHERS = ('chord-finder/', 'learn-a-song/', 'chordigits/', 'choordination/')
ALL_ASLEEP = "states().length > 0 && states().every((s) => s === 'suspended') && navigator.audioSession.type === 'auto'"
AWAKE = "states().includes('running') && navigator.audioSession.type !== 'auto'"


def leave_and_return(page, name):
    page.js("(addEventListener('pagehide', () => setTimeout(() => { window.afterLeaving = states().join(); }, 0)), true)")
    page.js('(window.mark = 1)')
    page.send('Page.navigate', {'url': 'about:blank'})
    page.until("location.href === 'about:blank'")
    time.sleep(0.5)
    history = page.send('Page.getNavigationHistory')
    page.send('Page.navigateToHistoryEntry', {'entryId': history['entries'][history['currentIndex'] - 1]['id']})
    page.until("location.href !== 'about:blank' && document.readyState === 'complete'")
    return page.js('!!window.fromMemory && window.mark === 1')


def test_leave():
    print('== Hidden, left and brought back (shared/audio-session.js)')
    for folder, (buttons, goes_on) in PLAYS.items():
        if ONLY and folder not in ONLY:
            continue
        chrome = Chrome()
        page = chrome.page((390, 844), phone=True)
        page.before(SETUP)
        page.open(HOME + folder)
        if folder in SONGS:
            page.js(SONG % SONGS[folder])
            page.until("(() => { const b = document.querySelector('#play-btn'); return b && b.offsetParent && !b.disabled; })()", 60)
        time.sleep(0.6)
        press(page, *buttons)
        check(f'{folder} plays', sounds(page, 20), page.js('states()'))
        if goes_on:
            page.js("turn('hidden')")
            time.sleep(2.5)
            check('  hidden while it plays: it goes on', sounds(page, 3), page.js('states()'))
            page.js("turn('visible')")
            press(page, buttons[-1])   # stop
        # What was sounding ends by itself (a question, a note), then the silent page lets go.
        page.js("turn('hidden')")
        check('  hidden and silent: it lets go of the sound', page.until(ALL_ASLEEP, 25), page.js('[states(), navigator.audioSession.type]'))
        page.js("turn('visible')")
        check('  back: it has the sound again', page.until(AWAKE, 3), page.js('[states(), navigator.audioSession.type]'))
        press(page, buttons[-1])
        check('  and plays at the next tap', sounds(page, 12), page.js('states()'))
        kept = leave_and_return(page, folder)
        check('  left while it plays, then Back: the same page, from memory', kept)
        if kept:
            check('  it was let go on leaving', page.js("window.afterLeaving === undefined || !afterLeaving.includes('running')"), page.js('window.afterLeaving'))
            time.sleep(0.5)
            page.js('(loudest = 0, true)')
            time.sleep(1.2)
            check('  it comes back silent', page.js('loudest') < 0.004, page.js('loudest'))
            press(page, buttons[-1])
            check('  and plays at the next tap, without a reload', sounds(page, 12), page.js('[states(), navigator.audioSession.type]'))
        check('  no errors', not page.errors, page.errors)
        chrome.close()
    chrome = Chrome()
    page = chrome.page()
    page.before(SETUP)
    for folder in OTHERS:
        if ONLY and folder not in ONLY:
            continue
        page.open(HOME + folder)
        page.js(RACK)
        page.js('Tone.start().then(() => true)')
        page.js("turn('hidden')")
        check(f'{folder} hidden and silent: it lets go of the sound', page.until(ALL_ASLEEP, 6), page.js('[states(), navigator.audioSession.type]'))
        page.js("turn('visible')")
        page.js('(rack.instruments.piano.triggerAttackRelease([262, 330, 392], 1), true)')
        check('  back: it plays', page.until(AWAKE, 3) and sounds(page, 4), page.js('[states(), navigator.audioSession.type]'))
        if not leave_and_return(page, folder):   # the camera tools aren't kept in memory: a fresh page
            page.until('window.Tone && navigator.audioSession.type !== "auto"')
            page.js(RACK)
            page.js('Tone.start().then(() => true)')
        check('  Back after leaving: it is awake', page.until(AWAKE, 3), page.js('[states(), navigator.audioSession.type]'))
        page.js('(rack.instruments.piano.triggerAttackRelease([262, 330, 392], 1), true)')
        check('  with sound', sounds(page, 4))
        check('  no errors', not page.errors, page.errors)
    chrome.close()


PARTS = {'leave': test_leave}
ONLY = [a for a in sys.argv[1:] if a not in PARTS]

if __name__ == '__main__':
    for part in [p for p in sys.argv[1:] if p in PARTS] or PARTS:
        PARTS[part]()
    print(f'\n{failed} check(s) failed.' if failed else '\nAll sound checks pass.')
    sys.exit(failed > 0)
