#!/usr/bin/env python3
"""Sound when a page is hidden, left and brought back (shared/audio-session.js), in
every tool that makes sound, in the Chrome on this Mac. Run it from the repo root
after changing audio-session.js, pitch.js or how a tool starts and stops its sound:

    python3 tests/tools/sound-test.py              all of it (about 4 minutes)
    python3 tests/tools/sound-test.py leave piano/    one part, one tool

  leave   each tool plays, the page is hidden (what plays goes on, a silent page lets
          go), shown again, left and brought back by the Back button, and plays again
  mic     each tool that listens, with made-up microphones: what it says and its Try again
  voice   the two tools that record your voice with the chords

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
        if what.startswith('js:'):   # a button that isn't on the screen now
            page.js(f"(document.querySelector('{what[3:]}').click(), true)")
            time.sleep(0.4)
            continue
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
    'karaoke-maker/': (['#play-btn'], True),
    'piano/': (['.middle-c'], False),
    'ear-trainer/': (['#mode-practice', '#game-btn', '#hear-btn'], False),
    'intervle/': (['#play-btn'], False),
    'falls-flat/': (['#play-btn'], False),
    'music-theory/': (['#course-next', '#learn-go', '#hear-btn'], False),
    'harmony-trainer/': (['#course-next', '.chip', '.hear-choice', '#setup-go', '#learn-go', '#hear-btn'], False),
    'pitch-training/': (['#start-note'], False),
    'vocal-tuner/?view=graph': (['#graph-canvas'], False),
}
SONGS = {'key-speed-changer/': '#file-input', 'bpm-key-finder/': '#file-input', 'karaoke-maker/': '#file-input'}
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
        heard = sounds(page, 10)
        if not heard:   # a key pressed before the piano was there makes no sound
            press(page, buttons[-1])
        check(f'{folder} plays', heard or sounds(page, 10), page.js('states()'))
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
        why = []   # Chrome's own reasons for throwing a page away instead of keeping it
        chrome.listeners.append(lambda m: why.extend(e['reason'] for e in m['params']['notRestoredExplanations']) if m.get('method') == 'Page.backForwardCacheNotUsed' else None)
        kept = leave_and_return(page, folder)
        if not kept:   # a busy Mac makes Chrome throw pages away now and then: once more
            time.sleep(2)
            kept = leave_and_return(page, folder)
        check('  left while it plays, then Back: the same page, from memory', kept, why)
        if kept:
            check('  it was let go on leaving', page.js("window.afterLeaving === undefined || !afterLeaving.includes('running')"), page.js('window.afterLeaving'))
            time.sleep(0.5)
            check('  Back: it stays let go until a tap', not page.js("states().includes('running')"), page.js('[states(), navigator.audioSession.type]'))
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
        if leave_and_return(page, folder):
            time.sleep(0.5)
            check('  Back after leaving: let go until a tap', not page.js("states().includes('running')"), page.js('[states(), navigator.audioSession.type]'))
            for kind in ('mousePressed', 'mouseReleased'):   # a real tap on the page's edge, on no button
                page.send('Input.dispatchMouseEvent', {'type': kind, 'x': 2, 'y': 300, 'button': 'left', 'clickCount': 1})
        else:   # the camera tools aren't kept in memory: a fresh page
            page.until('window.Tone && navigator.audioSession.type !== "auto"')
            page.js(RACK)
            page.js('Tone.start().then(() => true)')
        check('  awake at the tap', page.until(AWAKE, 3), page.js('[states(), navigator.audioSession.type]'))
        page.js('(rack.instruments.piano.triggerAttackRelease([262, 330, 392], 1), true)')
        check('  with sound', sounds(page, 4))
        check('  no errors', not page.errors, page.errors)
    chrome.close()


# Each tool that listens: what to press to make it listen, and to stop it.
LISTENS = {
    'vocal-tuner/': (['#listen-btn'], '#listen-btn'),
    'vocal-tuner/?view=graph': (['#listen-btn'], '#listen-btn'),
    'instrument-tuner/': (['#listen-btn'], '#listen-btn'),
    'pitch-training/': (['#go-btn', '.chip', '#voice-go'], '#go-btn'),   # the first Start asks for the voice
    'pitch-training/?find': (['#go-btn', '#find-btn', '#find-go'], None),   # the same page: finding the voice by talking
    'harmony-trainer/': (['#course-next', '.chip', '#find-btn', '#find-go'], None),
    'bpm-key-finder/': (['#mic-btn'], '#cancel-btn'),
    'learn-a-song/': (['js:#listen-btn'], 'js:#listen-btn'),   # on the song's page, which needs a song
}
CARD = "!!document.querySelector('#mic-notice')"
WORDS = {'en': 'Try again', 'es': 'Volver a intentarlo', 'it': 'Riprova'}


def mic_page(chrome, folder, microphones):
    page = chrome.page((390, 844), phone=True)
    # A first visit every time: Pitch Training asks for the voice only once, so a voice
    # saved by an earlier check would make Start train instead of opening the voice finder.
    page.before("try { localStorage.clear(); } catch { /* a blank page has none */ }")
    page.before((ROOT / 'tests/fake-mic.js').read_text())
    page.open(HOME + folder)
    time.sleep(0.6)
    page.js(f'(fakeMic.next = {microphones}, true)')
    return page


def test_mic():
    print('== A microphone that hears nothing (shared/pitch.js, shared/ui/mic-notice.js)')
    chrome = Chrome()
    for folder, (buttons, stop) in LISTENS.items():
        if ONLY and folder not in ONLY:
            continue
        rests = 'auto' if folder in ('vocal-tuner/', 'instrument-tuner/') else 'playback'
        asks = 1 if folder == 'bpm-key-finder/' else 2
        page = mic_page(chrome, folder, "['muted']")
        press(page, *buttons)
        check(f'{folder} muted: the card comes by itself', page.until(CARD, 12), page.js('[fakeMic.asked, document.body.innerText.slice(0, 300)]'))
        check(f'  asked {asks} time(s), nothing left open, the session at rest', page.js('[fakeMic.asked, fakeMic.open(), navigator.audioSession.type]') == [asks, 0, rests], page.js('[fakeMic.asked, fakeMic.open(), navigator.audioSession.type]'))
        check('  the card is on the screen, above everything', page.js("(() => { const b = document.querySelector('#mic-notice .again'), r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) && r.height >= 44; })()"))
        if '--pictures' in sys.argv:
            page.picture('/tmp/mic-' + folder.strip('/').replace('/?view=', '-') + '.png')
        page.js("(fakeMic.next = ['tone'], true)")
        press(page, '#mic-notice .again')
        heard = page.until("fakeMic.open() === 1 && navigator.audioSession.type === 'play-and-record'", 5)
        if folder.endswith('?find'):   # five seconds of listening, an answer, and the microphone is off
            check('  Try again: it listens, finds a voice and lets go of the microphone', heard and page.until("fakeMic.open() === 0 && !!document.querySelector('#voice-chips [aria-pressed=\"true\"]')", 9) and not page.js(CARD), page.js(f'[{CARD}, fakeMic.asked, fakeMic.open()]'))
        else:
            time.sleep(5)
            check('  Try again: it listens, and the card is gone', heard and not page.js(CARD) and page.js('fakeMic.open()') == 1, page.js(f'[{CARD}, fakeMic.asked, fakeMic.open(), navigator.audioSession.type]'))
            page.js('(fakeMic.end(), true)')
            if folder != 'bpm-key-finder/':   # there, what was heard is kept
                check('  it ends by itself: the card', page.until(CARD, 3))
        page.close()

        page = mic_page(chrome, folder, "['never']")
        press(page, *buttons)
        check('  no answer: the card', page.until(CARD, 11) and page.js('[fakeMic.asked, navigator.audioSession.type]') == [1, rests], page.js('[fakeMic.asked, navigator.audioSession.type]'))
        page.close()

        page = mic_page(chrome, folder, "['refused']")
        press(page, *buttons)
        time.sleep(1)
        check("  refused: the tool's own words, no card, asked once", not page.js(CARD) and page.js('fakeMic.asked') == 1, page.js('fakeMic.asked'))
        page.close()

        page = mic_page(chrome, folder, "['tone']")
        press(page, *buttons)
        if folder == 'pitch-training/':
            page.until('fakeMic.open() === 1')
        time.sleep(1)
        on = page.js('fakeMic.open()')
        if stop:
            press(page, stop)
            check('  Stop closes the microphone', on == 1 and page.until('fakeMic.open() === 0', 3), [on, page.js('fakeMic.open()')])
        page.send('Page.navigate', {'url': HOME})
        page.close()
    if not ONLY:
        for lang, word in WORDS.items():
            page = mic_page(chrome, f'vocal-tuner/?lang={lang}', "['muted']")
            press(page, '#listen-btn')
            check(f'{lang}: {word}', page.until(CARD, 12) and page.js("document.querySelector('#mic-notice .again').textContent") == word)
            page.close()
    chrome.close()


# The tools that record your voice with the chords: how to start the sound, and how to start and stop a recording.
VOICES = {
    'chordigits/': ("(document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit1', key: '1', bubbles: true })), true)", '#record-btn', '#rec-audio'),
    'choordination/': ("(document.querySelector('#acc-mode').value = 'keyboard', document.querySelector('#start-btn').click(), true)", '#record-btn', '#rec-audio-btn'),
}


def test_voice():
    print('== Your voice in a recording (shared/microphone.js watchVoice)')
    chrome = Chrome()
    for folder, (start, record, audio) in VOICES.items():
        if ONLY and folder not in ONLY:
            continue
        for microphone in ('tone', 'muted', 'refused'):
            page = mic_page(chrome, folder, f"['{microphone}']")
            page.js("(window.files = [], HTMLAnchorElement.prototype.click = function () { files.push(this.download); }, true)")
            page.js(start)
            recording = f"document.querySelector('{record}').classList.contains('recording')"
            page.until(f"(() => {{ if ({recording}) return true; document.querySelector('{record}').click(); const b = document.querySelector('{audio}'); if (b.offsetParent) b.click(); return false; }})()", 20)
            time.sleep(3)
            card = page.js(CARD)
            check(f'{folder} {microphone}: ' + ('no card' if microphone == 'tone' else 'the card says so, without Try again'), card == (microphone != 'tone') and not page.js("!!document.querySelector('#mic-notice .again')"), [card, page.js('fakeMic.asked')])
            check('  the recording goes on, with the right session', page.js(recording) and page.js('fakeMic.types[0]') == 'play-and-record', [page.js(recording), page.js('fakeMic.types')])
            page.js("(window.seen = 'hidden', Object.defineProperty(document, 'visibilityState', { get: () => seen }), document.dispatchEvent(new Event('visibilitychange')), true)")
            time.sleep(2.5)
            check('  also while the page is hidden', page.js("Tone.context.state") == 'running' and page.js(recording))
            page.js("(window.seen = 'visible', document.dispatchEvent(new Event('visibilitychange')), true)")
            page.js(f"(document.querySelector('{record}').click(), true)")
            # On a phone a card offers the file (shared/ui/save-take.js): Download gives it.
            page.until("!!document.querySelector('#take-card')", 10)
            page.js("(document.querySelector('#take-card div button')?.click(), true)")
            check('  it ends in a file, and nothing stays open', page.until('files.length === 1 && fakeMic.open() === 0', 10) and page.js('navigator.audioSession.type') == 'playback', page.js('[files, fakeMic.open(), navigator.audioSession.type]'))
            check('  no errors', not page.errors, page.errors)
            page.close()
    chrome.close()


PARTS = {'leave': test_leave, 'mic': test_mic, 'voice': test_voice}
ONLY = [a for a in sys.argv[1:] if a not in PARTS and not a.startswith('--')]

if __name__ == '__main__':
    for part in [p for p in sys.argv[1:] if p in PARTS] or PARTS:
        PARTS[part]()
    print(f'\n{failed} check(s) failed.' if failed else '\nAll sound checks pass.')
    sys.exit(failed > 0)
