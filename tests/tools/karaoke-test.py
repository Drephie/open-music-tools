#!/usr/bin/env python3
"""The Karaoke Maker from a song to the karaoke and back. Run it from the repo root after
changing karaoke-maker/, or the vocals and words engines (about a minute):

    python3 tests/tools/karaoke-test.py [--pictures FOLDER]
    python3 tests/tools/karaoke-test.py --guide [--phone]      the same song in Learn a song (shared/song-guide.js) in Chordigits
    python3 tests/tools/karaoke-test.py --chords     the same song in the Chord Finder, its words given by hand

The Chrome on this Mac, hidden, with a made-up song: this Mac's own voice speaks made-up
words over three chords, so it is known when each line is said. It checks that the words
come at the right time and light up, that fixing, undoing and pasting do what they say with
real keys, and that a saved song opens again as it was. Whether it sounds right is for ears.
A YouTube video: python3 tests/tools/video-test.py
"""
import argparse
import array
import functools
import http.server
import math
import pathlib
import subprocess
import sys
import tempfile
import threading
import time
import wave

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import chrome as tools  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
WORDS = ['Paper boats are sailing down the rainy street', 'Every little window has a light for me', 'Hold the lantern higher till the morning comes',
         'We will sing together under yellow suns', 'Paper boats are sailing slowly out to sea', 'Leave the window open, leave a light for me']
STARTS = [7.0, 11.5, 16.0, 20.5, 33.0, 37.5]
options = argparse.ArgumentParser()
options.add_argument('--pictures')
options.add_argument('--guide', action='store_true')
options.add_argument('--phone', action='store_true')
options.add_argument('--chords', action='store_true')
options = options.parse_args()
passed, failed = [], []


def check(name, ok, more=''):
    (passed if ok else failed).append(name)
    print(('ok    ' if ok else 'FAIL  ') + name + ('' if ok else f'  ({more})'), flush=True)


def made_up_song(folder, seconds=46):
    rate, name = 44100, str(folder / 'Paper Boats.wav')
    chords = [[261.6, 329.6, 392.0], [220, 261.6, 329.6], [174.6, 220, 261.6], [196, 246.9, 293.7]]
    mix = []
    for i in range(seconds * rate):
        t = i / rate
        c, fade = chords[int(t / 2.25) % 4], 0.4 + math.exp(-3 * (t % 0.5625))
        mix.append(sum(math.sin(2 * math.pi * f * t) for f in c) * 0.055 * fade + math.sin(math.pi * c[0] * t) * 0.09)
    for k, (line, at) in enumerate(zip(WORDS, STARTS)):
        spoken, wav = str(folder / f'{k}.aiff'), str(folder / f'{k}.wav')
        subprocess.run(['say', '-v', 'Samantha', '-r', '150', '-o', spoken, line], check=True)
        subprocess.run(['afconvert', '-f', 'WAVE', '-d', f'LEI16@{rate}', '-c', '1', spoken, wav], check=True)
        with wave.open(wav) as w:
            for j, x in enumerate(array.array('h', w.readframes(w.getnframes()))):
                mix[int(at * rate) + j] += x / 32768 * 0.7
    with wave.open(name, 'wb') as out:
        out.setparams((1, 2, rate, 0, 'NONE', ''))
        out.writeframes(array.array('h', [int(max(-1, min(1, x)) * 32000) for x in mix]).tobytes())
    return name


KEYS = {'Enter': 13, 'Backspace': 8, ' ': 32, 'z': 90, 'ArrowRight': 39}


def key(page, name, command=False):
    text = {'Enter': '\r', ' ': ' '}.get(name, '') if not command else ''
    for kind in ['keyDown' if text else 'rawKeyDown', 'keyUp']:
        page.send('Input.dispatchKeyEvent', {'type': kind, 'key': name, 'windowsVirtualKeyCode': KEYS[name], 'modifiers': 4 if command else 0, **({'text': text} if text and kind == 'keyDown' else {})})


def give(page, path):
    root = page.send('DOM.getDocument')['root']['nodeId']
    node = page.send('DOM.querySelector', {'nodeId': root, 'selector': '#file-input'})['nodeId']
    page.send('DOM.setFileInputFiles', {'files': [path], 'nodeId': node})


STAGE = "!document.getElementById('stage-view').hidden"
LINES = "[...document.querySelectorAll('.sing-line')].map((l) => [...l.querySelectorAll('.w')].map((w) => w.dataset.text).join(' '))"
FIELDS = "[...document.querySelectorAll('#fix-list textarea')].map((x) => x.value)"
BEFORE = "{ const make = URL.createObjectURL; URL.createObjectURL = (b) => { if (b.type === 'application/octet-stream') window.saved = b; return make.call(URL, b); }; }"
DATA = """(async () => { const { readProject } = await import(new URL('../shared/project-file.js', location.href)); const p = readProject(await saved.arrayBuffer()); return { ...p.data, voiceBytes: p.voice && p.voice.byteLength, kind: p.kind }; })()"""


def open_tool(size=(1280, 720), phone=False):
    page = chrome.page(size=size, phone=phone)
    page.before(BEFORE)
    page.before(NOTED)
    page.open(f'{address}/karaoke-maker/')
    page.until("document.getElementById('theme-select').options.length > 0", 20)
    return page


LINK = "(document.querySelector('#find-words a') || {}).href"
NOTED = "window.went = []; window.open = (...a) => { window.went.push(a); return null; };"   # nothing goes to AZLyrics


def shown(page, selector):
    return page.js(f"[...document.querySelectorAll('{selector}')].some((x) => x.getClientRects().length > 0)")


def write(page, name, text):
    page.js(f"(() => {{ const x = document.getElementById('{name}'); x.value = '{text}'; x.dispatchEvent(new Event('input', {{ bubbles: true }})); }})()")


def picture(page, name):
    if options.pictures:
        page.picture(f'{options.pictures}/{name}.png')


def right_words(page):
    check('the link to the right words, under what it heard', shown(page, '#lines .notice #find-words a') and page.js(LINK).endswith('/search/?q=Paper%20Boats'), page.js(LINK))
    page.js("document.querySelector('#lines [data-paste]').click()")
    write(page, 'paste-words', 'la la')
    check('in the paste window too', shown(page, '#paste-modal #find-words a'))
    picture(page, 'paste')
    page.js("document.querySelector('#find-words button').click()")
    check('another name: its own window', shown(page, '#find-modal') and not shown(page, '#paste-modal'))
    write(page, 'find-artist', 'Some Singer')
    page.js("document.querySelector('.find-form [type=submit]').click()")
    page.until("document.getElementById('paste-modal').style.display === 'flex'", 3)
    check('it opens the search in a new tab', page.js('went') == [['https://www.azlyrics.com/search/?q=Some%20Singer%20Paper%20Boats', '_blank', 'noopener,noreferrer']], page.js('went'))
    check('and the paste window is back, with what was in it', shown(page, '#paste-modal #find-words a') and page.js("document.getElementById('paste-words').value") == 'la la' and page.js('document.activeElement.id') == 'paste-words')
    write(page, 'paste-words', '')
    page.js("document.querySelector('#paste-modal .close-btn').click()")
    time.sleep(0.2)
    check('closed: it stays closed, the link goes back', not shown(page, '.centered-modal') and shown(page, '#lines .notice #find-words a'))
    press(page, 'play-btn')
    page.until("Number(document.getElementById('pos-slider').value) > 0.3", 8)
    press(page, 'play-btn')
    press(page, 'fix-btn')
    check('and in Fix the words', shown(page, '#fix-view #find-words a'))
    picture(page, 'fix')
    press(page, 'fix-done')
    press(page, 'play-btn'); press(page, 'play-btn')


def press(page, name):
    page.js(f"document.getElementById('{name}').click()")


def plain(text):
    return ''.join(ch for ch in text.lower() if ch.isalnum() or ch == ' ')


def whole_way(song):
    page = open_tool()
    give(page, song)
    ready = page.until(STAGE, 120)
    lines = page.js(LINES)
    check('a song becomes karaoke', ready and len(lines) >= 5 and not page.errors, [lines, page.errors])
    heard, right = plain(' '.join(lines)).split(), plain(' '.join(WORDS)).split()
    check('most of its words are heard', sum(w in heard for w in right) > 0.8 * len(right), lines)
    check('better words are one press away', page.js("!!document.querySelector('#lines [data-better]')"))
    check('it says that words can be wrong', page.js("document.querySelector('#lines .notice').textContent.length > 20"))
    check('the voice is off, Play has the focus', page.js("document.getElementById('voice-level').value === '0' && document.activeElement.id === 'play-btn'"))
    if options.pictures:
        page.picture(f'{options.pictures}/stage.png')

    right_words(page)
    page.js("document.getElementById('play-btn').focus()")
    key(page, ' ')
    page.until("Number(document.getElementById('pos-slider').value) > 8.2", 20)
    lit = page.js("[...document.querySelectorAll('.sing-line.now .w')].map((w) => parseFloat(w.style.getPropertyValue('--lit')))")
    check('the words light up in order while they are sung', lit and lit[0] == 100 and lit[-1] == 0 and lit == sorted(lit, reverse=True), lit)
    check('no dots while it sings', page.js("document.querySelector('.sing-line.now').dataset.dots") == '0')
    key(page, 'ArrowRight')
    time.sleep(0.3)
    check('the arrow goes to the next line', page.js("document.querySelector('.sing-line.now').dataset.r") == '1')
    page.js("document.getElementById('lines').dispatchEvent(new WheelEvent('wheel'))")
    check('looking ahead: Follow the song', page.js("!document.getElementById('follow-btn').hidden"))
    press(page, 'follow-btn')
    check('and back', page.js("document.getElementById('follow-btn').hidden"))
    press(page, 'key-down'); press(page, 'key-down')
    at = page.js("Number(document.getElementById('pos-slider').value)")
    moved = page.until(f"Number(document.getElementById('pos-slider').value) > {at + 1}", 8)
    check('the key goes down while it plays', moved and page.js("document.getElementById('key-now').textContent") == '−2', page.js("document.getElementById('key-now').textContent"))
    key(page, ' ')
    check('Space pauses', page.js("document.getElementById('play-btn').getAttribute('aria-pressed')") == 'false')

    press(page, 'fix-btn')
    first = page.js(FIELDS)
    page.js("(() => { const f = document.querySelectorAll('#fix-list textarea')[1]; f.focus(); f.setSelectionRange(0, 5); })()")
    page.send('Input.insertText', {'text': 'Any'})
    page.js("(() => { const f = document.querySelectorAll('#fix-list textarea')[0]; f.focus(); f.setSelectionRange(11, 11); })()")
    key(page, 'Enter')
    cut = page.js(FIELDS)
    check('a word changed, a line cut in two', cut[0] + ' ' + cut[1] == first[0] and cut[2].startswith('Any ') and len(cut) == len(first) + 1, cut)
    key(page, 'Backspace')
    joined = page.js(FIELDS)
    check('Backspace joins it again', joined[0] == first[0] and joined[1:] == cut[2:], joined)
    for _ in range(2):
        key(page, 'z', command=True)
    after = page.js(FIELDS)
    check('Undo twice: only the word is still changed', after == joined, after)
    key(page, 'z', command=True)
    check('Undo again: as it was', page.js(FIELDS) == first and page.js("document.getElementById('undo-btn').disabled"), page.js(FIELDS))
    page.js("document.querySelectorAll('.hear')[2].click()")
    time.sleep(0.6)
    check('one line plays by itself', page.js("document.querySelectorAll('#fix-list li')[2].classList.contains('on')"))
    check('and stops at its end', page.until("!document.querySelector('#fix-list li.on')", 8))
    page.js("(() => { const f = document.querySelectorAll('#fix-list textarea')[1]; f.focus(); f.value = ''; f.blur(); })()")
    time.sleep(0.6)
    check('an empty line goes away', page.js(FIELDS) == first[:1] + first[2:], page.js(FIELDS))

    press(page, 'paste-btn')
    page.send('Input.insertText', {'text': '[Verse]\n' + '\n'.join(WORDS)})
    press(page, 'paste-go')
    page.until(STAGE, 40)
    check('pasted words stay as they were written', page.js(LINES) == WORDS, page.js(LINES))
    press(page, 'paste-btn')
    page.send('Input.insertText', {'text': '\n'.join(['Completely different text about pizza'] * 6)})
    press(page, 'paste-go')
    time.sleep(0.5)
    page.until(STAGE, 40)
    check("another song's words don't go in, and it says so", page.js(LINES) == WORDS and 'Few of the words you pasted' in page.js("document.querySelector('#lines .notice').textContent"), page.js(LINES))
    press(page, 'save-btn')
    page.until('!!window.saved', 40)
    data = page.js(DATA)
    began = [next(w for w in line['words'])[1] for line in data['words']]
    check('each line starts when it is sung', all(abs(a - b) < 0.45 for a, b in zip(began, STARTS)) and len(began) == len(STARTS), list(zip(began, STARTS)))
    check('the file has the voice too', data['kind'] == 'karaoke-maker' and data['voiceBytes'] > 10000, data['voiceBytes'])
    press(page, 'again-btn')
    check('saved: nothing is asked', page.js("!document.getElementById('start-view').hidden && document.getElementById('leave-modal').style.display === 'none'"))
    page.js("(() => { const d = new DataTransfer(); d.items.add(new File([saved], 'Paper Boats.omt')); const i = document.getElementById('saved-input'); i.files = d.files; i.dispatchEvent(new Event('change')); })()")
    began = time.time()
    opened = page.until(STAGE, 20)
    check('in the key it was saved in', page.js("document.getElementById('key-now').textContent") == '−2')
    check('a saved song opens as it was, at once', opened and page.js(LINES) == WORDS and time.time() - began < 10, [time.time() - began, page.js(LINES)])
    page.until("!document.getElementById('play-btn').disabled", 2)
    press(page, 'play-btn')
    time.sleep(1.5)
    check('and plays', page.js("Number(document.getElementById('pos-slider').value) > 0.5"))
    check('no errors', not page.errors, page.errors)
    page.close()


def while_waiting(song):
    page = open_tool((390, 664), True)
    give(page, song)
    page.until("!document.getElementById('wait-paste').hidden", 30)
    page.js("document.getElementById('wait-words').focus()")
    page.send('Input.insertText', {'text': '\n'.join(WORDS)})
    check('words given: it cannot start without their places', page.js("document.getElementById('skip-btn').disabled"))
    ready = page.until("!document.getElementById('go-btn').hidden", 150)
    check('phone size: someone typing is not interrupted', ready and not page.js(STAGE))
    if options.pictures:
        page.picture(f'{options.pictures}/wait.png')
    press(page, 'go-btn')
    page.until(STAGE, 60)
    check('their own words: no link over them', not shown(page, '#find-words a'))
    check('words given while waiting', page.js(LINES) == WORDS, page.js(LINES))
    check('the page fits the phone', page.js('document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight + 1'), page.js('[document.documentElement.scrollWidth, document.documentElement.scrollHeight, innerHeight]'))
    check('no errors at phone size', not page.errors, page.errors)
    page.close()


def without_words(song, folder):
    page = open_tool((375, 667), True)
    bad = folder / 'not a song.mp3'
    bad.write_bytes(b'hello' * 100)
    give(page, str(bad))
    check('a file that is not a song: it says so', page.until("!document.getElementById('start-error').hidden && !document.getElementById('start-view').hidden", 20))
    give(page, song)
    page.until("!document.getElementById('skip-btn').hidden && !document.getElementById('skip-btn').disabled", 120)
    press(page, 'skip-btn')
    page.until(STAGE, 10)
    check('Start without the words', page.js("!document.getElementById('empty').hidden && document.getElementById('fix-btn').hidden"))
    check('the link is there without words too', shown(page, '#empty #find-words a'))
    picture(page, 'none')
    press(page, 'play-btn')
    time.sleep(1.5)
    check('the music plays without them', page.js("Number(document.getElementById('pos-slider').value) > 0.5"))
    press(page, 'empty-find')
    check('they can still be found', page.until(STAGE, 90) and len(page.js(LINES)) >= 5, page.js(LINES))
    picture(page, 'phone')
    press(page, 'play-btn')
    time.sleep(1.2)
    check('Play brings the first line into sight', page.js("(() => { const a = document.querySelector('.sing-line').getBoundingClientRect(), b = document.getElementById('lines').getBoundingClientRect(); return a.top >= b.top && a.bottom <= b.bottom; })()"))
    press(page, 'play-btn')
    check('the link fits a phone', shown(page, '#lines .notice #find-words a') and page.js('document.documentElement.scrollWidth <= innerWidth'))
    check('no errors without words', not page.errors, page.errors)
    page.close()


# Learn a song in Chordigits (shared/song-guide.js) with the same song: its chords first, then the voice and the words while it plays.
# The Chord Finder with the words given by hand before the song was listened to.
def in_chords(song):
    page = chrome.page(size=(1280, 720))
    page.before("localStorage.setItem('chord-finder.settings.v1', JSON.stringify({ autoWords: false }))")
    page.open(f'{address}/chord-finder/')
    page.until("document.getElementById('theme-select').options.length > 0", 20)
    time.sleep(1)
    give(page, song)
    page.until("!document.getElementById('result-view').hidden || (!document.getElementById('ready-btn').hidden && (document.getElementById('ready-btn').click(), false))", 100)
    page.js("document.querySelector('[data-view=words]').click()")
    write(page, 'words-input', '\\n'.join(WORDS))
    check('chords: words nobody has heard can only be matched', page.js("document.getElementById('words-done').hidden && !document.getElementById('words-hear').hidden"))
    press(page, 'words-hear')
    check('chords: then they stand over the song', page.until("!document.getElementById('words-wrap').hidden && document.getElementById('words-busy').hidden", 120), page.js("document.getElementById('words-note').textContent"))
    text = plain(page.js("[...document.querySelectorAll('#song-words .w-text')].map((x) => { const c = x.cloneNode(true); c.querySelectorAll('.w-at, .w-dash').forEach((b) => b.remove()); return c.textContent; }).join(' ')")).replace(' ', '')
    check('chords: as they were written', plain(WORDS[0]).replace(' ', '') in text, text[:200])
    press(page, 'words-edit'); press(page, 'words-swap')
    write(page, 'words-input', '\\n'.join(['Completely different text about pizza'] * 6))
    press(page, 'words-done')
    time.sleep(1)
    check('chords: the words of another song stay in the box', page.js("!document.getElementById('words-box').hidden && /Few of these/.test(document.getElementById('words-note').textContent)"), page.js("document.getElementById('words-note').textContent"))
    check('chords: no errors', not page.errors, page.errors)
    page.close()


def in_the_guide(song, phone=False):
    page = chrome.page(size=(844, 390) if phone else (1280, 720), phone=phone)
    name = 'guide, phone size' if phone else 'guide'
    page.open(f'{address}/chordigits/')
    page.js("localStorage.setItem('chordigits.settings.v2', JSON.stringify({ seenHow: true }))")
    page.open(f'{address}/chordigits/')
    time.sleep(3)
    press(page, 'song-btn')
    page.until("!!document.querySelector('.sg-choose') && document.querySelector('.sg-choose').offsetParent !== null", 20)
    root = page.send('DOM.getDocument')['root']['nodeId']
    page.send('DOM.setFileInputFiles', {'files': [song], 'nodeId': page.send('DOM.querySelector', {'nodeId': root, 'selector': '.sg-file'})['nodeId']})
    ready = page.until("document.querySelector('.sg-go').offsetParent !== null", 100)
    check(f'{name}: the chords are ready', ready, page.js("document.querySelector('.sg-problem').textContent"))
    go = "document.querySelector('.sg-go')"
    if phone:
        check(f'{name}: with no words pasted it can start without them', page.until(f"{go}.textContent === 'Start without the words' && !{go}.disabled", 5), page.js(f'{go}.textContent'))
    # Pasted before the voice was heard: it doesn't start until each word has its place (Drephie, 2026-12-29).
    put = lambda text: page.js("(() => { const b = document.querySelector('.sg-paste'); b.value = " + repr(text) + "; b.dispatchEvent(new Event('input')); })()")
    put('\n'.join(WORDS))
    page.js(f'{go}.click()')
    time.sleep(0.5)
    check(f'{name}: words pasted, not placed yet: it does not start', page.js(f"{go}.disabled && document.querySelector('.song-guide').hidden && /in its place/.test(document.querySelector('.sg-rest').textContent)"), page.js("document.querySelector('.sg-rest').textContent"))
    check(f'{name}: then it can', page.until(f'!{go}.disabled', 120))
    if not phone:
        put('\n'.join(['Completely different text about pizza'] * 6))
        page.js(f'{go}.click()')
        time.sleep(1)
        check(f'{name}: the words of another song: it says so and does not start', page.js("document.querySelector('.song-guide').hidden && /Few of these/.test(document.querySelector('.sg-rest').textContent)"), page.js("document.querySelector('.sg-rest').textContent"))
        put('\n'.join(WORDS))
    page.js(f'{go}.click()')
    check(f'{name}: it starts', page.until("!document.querySelector('.song-guide').hidden", 60))
    if not phone:
        page.js("document.querySelector('.sg-options').click()")
        check(f'{name}: the voice and the instruments have their own volume', page.js("!document.querySelector('[data-row=voice]').hidden && !document.querySelector('[data-row=band]').hidden && document.querySelector('[data-row=volume]').hidden"))
        page.js("document.querySelector('#song-options .close-btn, #song-options .modal-close').click()")
    # Back to the start, and through the first four lines: each stands there while it is sung.
    page.js("document.querySelector('.sg-toggle').dataset.on === 'true' && document.querySelector('.sg-toggle').click()")
    for _ in range(9):
        page.js("document.querySelector('.sg-back').click()")
    page.js("(window.when = [], window.zero = 0, setInterval(() => { const n = document.querySelector('.sg-mid').dataset.count; if (n) zero = -1; else if (zero === -1) zero = performance.now(); const w = [...document.querySelectorAll('.sg-line .sg-w')]; w.forEach((x) => { const word = x.lastChild && x.lastChild.textContent; if (zero > 0 && x.classList.contains('sg-sung') && !x.classList.contains('sg-alone')) { const c = x.closest('.sg-line').cloneNode(true); c.querySelectorAll('b').forEach((b) => b.remove()); const line = c.textContent; if (!when.some((y) => y[0] === line)) when.push([line, (performance.now() - zero) / 1000]); } }); }, 30), true)")
    page.js("document.querySelector('.sg-toggle').click()")
    page.until('when.length >= 4', 40)
    when = page.js('when')
    check(f'{name}: each pasted line comes when it is sung', len(when) >= 4 and all(plain(a[0]).replace(' ', '') == plain(b).replace(' ', '') and abs(a[1] - s) < 0.6 for a, b, s in zip(when, WORDS, STARTS)), when)
    page.js("document.querySelector('.sg-toggle').click()")
    for _ in range(9):
        page.js("document.querySelector('.sg-back').click()")
    page.until("/rainy/.test(document.querySelector('.sg-band').innerText)", 10)
    text = plain(page.js("[...document.querySelectorAll('.sg-line, .sg-after')].map((x) => { const c = x.cloneNode(true); c.querySelectorAll('b').forEach((b) => b.remove()); return c.textContent; }).join(' ')"))
    check(f'{name}: pasted words stay as they were written', plain(WORDS[0]).replace(' ', '') in text.replace(' ', ''), text)
    check(f'{name}: no errors', not page.errors, page.errors)
    picture(page, name.replace(', ', '-').replace(' ', '-'))
    page.close()


class Files(http.server.SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, *_):
        pass


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128


def safely(run, *args):
    try:
        run(*args)
    except Exception as e:
        check(f'{run.__name__}: the test itself', False, repr(e))


server = Server(('127.0.0.1', 0), functools.partial(Files, directory=str(ROOT)))
threading.Thread(target=server.serve_forever, daemon=True).start()
address = f'http://localhost:{server.server_port}'
chrome = tools.Chrome(flags=['--disable-renderer-backgrounding', '--disable-background-timer-throttling'])
try:
    with tempfile.TemporaryDirectory() as folder:
        folder = pathlib.Path(folder)
        song = made_up_song(folder)
        runs = [threading.Thread(target=safely, args=a) for a in [(whole_way, song), (while_waiting, song), (without_words, song, folder)]] if not options.guide and not options.chords else [threading.Thread(target=safely, args=(in_chords, song))] if options.chords else [threading.Thread(target=safely, args=a) for a in [(in_the_guide, song, options.phone)]]
        for run in runs:
            run.start()
        for run in runs:
            run.join()
finally:
    chrome.close()
print(f'\n{len(passed)} passed, {len(failed)} failed')
sys.exit(1 if failed or not passed else 0)
