#!/usr/bin/env python3
"""The way to a song's right words (shared/ui/find-words.js) in the Chord Finder, as it opens:
the words are found by themselves, and the link to AZLyrics stands beside them. Run it from the
repo root after changing find-words.js or how the Chord Finder shows its words (under a minute):

    python3 tests/tools/find-words-test.py [--pictures FOLDER]

The Chrome on this Mac, hidden: this Mac's own voice speaks made-up lines over chords. The new
tab is only noted, never opened: nothing goes to AZLyrics.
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
WORDS = ['Paper boats are sailing down the rainy street', 'Every little window has a light for me', 'Hold the lantern higher till the morning comes']
options = argparse.ArgumentParser()
options.add_argument('--pictures')
options = options.parse_args()
failed = 0


def check(name, ok, more=''):
    global failed
    failed += not ok
    print(('ok    ' if ok else 'FAIL  ') + name + ('' if ok else f'  ({more})'), flush=True)


def made_up_song(folder, name, sung=True, seconds=20, rate=44100):
    chords = [[261.6, 329.6, 392.0], [220, 261.6, 329.6], [174.6, 220, 261.6], [196, 246.9, 293.7]]
    mix = [sum(math.sin(2 * math.pi * f * i / rate) for f in chords[int(i / rate / 2) % 4]) * 0.055 * (0.4 + math.exp(-3 * (i / rate % 0.5))) for i in range(seconds * rate)]
    for k, line in enumerate(WORDS if sung else []):
        spoken, wav = str(folder / f'{k}.aiff'), str(folder / f'{k}.wav')
        for attempt in range(3):   # the Mac's voice sometimes never answers
            try:
                subprocess.run(['say', '-v', 'Samantha', '-r', '150', '-o', spoken, line], check=True, timeout=12)
                break
            except subprocess.TimeoutExpired:
                if attempt == 2:
                    raise
        subprocess.run(['afconvert', '-f', 'WAVE', '-d', f'LEI16@{rate}', '-c', '1', spoken, wav], check=True)
        with wave.open(wav) as w:
            for j, x in enumerate(array.array('h', w.readframes(w.getnframes()))):
                mix[int((2 + k * 5) * rate) + j] += x / 32768 * 0.7
    path = str(folder / name)
    with wave.open(path, 'wb') as out:
        out.setparams((1, 2, rate, 0, 'NONE', ''))
        out.writeframes(array.array('h', [int(max(-1, min(1, x)) * 32000) for x in mix]).tobytes())
    return path


def give(page, path):
    root = page.send('DOM.getDocument')['root']['nodeId']
    node = page.send('DOM.querySelector', {'nodeId': root, 'selector': '#file-input'})['nodeId']
    page.send('DOM.setFileInputFiles', {'files': [path], 'nodeId': node})


def press(page, selector):
    page.js(f"document.querySelector('{selector}').click()")


def seen(page, selector):
    return page.js(f"!!document.querySelector('{selector}') && document.querySelector('{selector}').getClientRects().length > 0")


def picture(page, name):
    if options.pictures:
        page.js("document.getElementById('find-words').scrollIntoView({ block: 'center' })")
        page.picture(f'{options.pictures}/{name}.png')


NOTES = "window.opened = []; window.open = (...a) => { window.opened.push(a); return null; };"
LINK = "document.querySelector('#find-words a').href"
READY = "!!document.querySelector('[data-view]') && document.querySelector('[data-view]').getClientRects().length > 0"


def song_page(path, place, phone=False):
    page = chrome.page(size=(375, 667) if phone else (1200, 850), phone=phone)
    page.before(NOTES)
    page.open(f'{address}/{place}')
    page.until("document.getElementById('theme-select').options.length > 0", 20)
    give(page, path)
    ready = page.until(READY, 120)
    press(page, '[data-view="words"]')
    return page, ready


def with_words(path):
    page, ready = song_page(path, 'chord-finder/')
    check('words found by themselves: the link is there at once', ready and seen(page, '#song-words') and seen(page, '#find-words a'), page.errors)
    check('it looks for the artist and the song', page.js(LINK).endswith('/search/?q=Some%20Singer%20Paper%20Boats'), page.js(LINK))
    check('and the button to paste them stands with it', seen(page, '#rough-paste'))
    picture(page, 'found')
    press(page, '#rough-close')
    check('the note closed: the link goes with it', not seen(page, '#find-words a'))
    press(page, '#words-edit')
    check('Edit the words: it is back', seen(page, '#find-words a') and seen(page, '#words-swap'))
    press(page, '#words-swap')
    check('and over the empty box', seen(page, '#find-words a') and seen(page, '#words-input'))
    page.js("(() => { const x = document.getElementById('words-input'); x.value = 'la la'; x.dispatchEvent(new Event('input')); })()")
    check('gone once their own words are there', not seen(page, '#find-words a'))
    check('no errors', not page.errors, page.errors)


def without_words(path):
    page, ready = song_page(path, 'it/chord-finder/', phone=True)
    check('no words and no name: the page asks for the title', ready and seen(page, '#find-words button') and not seen(page, '#find-words a'), page.errors)
    picture(page, 'none')
    press(page, '#find-words button')
    check('the window asks for the artist first', page.js("document.activeElement.id") == 'find-artist')
    page.js("(() => { for (const [id, v] of [['find-artist', 'Official'], ['find-song', 'Music']]) { const x = document.getElementById(id); x.value = v; x.dispatchEvent(new Event('input', { bubbles: true })); } })()")
    press(page, '.find-form [type="submit"]')
    check('it opens the search, in a new tab', page.js('window.opened') == [['https://www.azlyrics.com/search/?q=Official%20Music', '_blank', 'noopener,noreferrer']], page.js('window.opened'))
    check('the name stays, as a link', seen(page, '#find-words a') and page.js(LINK).endswith('?q=Official%20Music'))
    page.js("(() => { document.querySelector('#find-words button').click(); const x = document.getElementById('find-song'); x.value = 'A Very Long Name Of A Song That Never Seems To End On A Phone'; x.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('.find-form [type=submit]').click(); })()")
    for theme in ['liquid', 'retro', 'pink', 'bw', 'y2k']:
        page.js(f"document.body.dataset.theme = '{theme}'")
        time.sleep(0.4)
        check(f'a long name stays inside its row ({theme})', page.js("document.querySelector('#find-words a').getBoundingClientRect().right <= document.getElementById('find-words').getBoundingClientRect().right + 0.5"))
    check('nothing sticks out', page.js('document.documentElement.scrollWidth') <= 375)
    check('no errors', not page.errors, page.errors)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128


server = Server(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
threading.Thread(target=server.serve_forever, daemon=True).start()
address = f'http://localhost:{server.server_address[1]}'
chrome = tools.Chrome()
try:
    with tempfile.TemporaryDirectory() as folder:
        folder = pathlib.Path(folder)
        with_words(made_up_song(folder, 'Some Singer - Paper Boats (Official Video).wav'))
        without_words(made_up_song(folder, 'Track 01.wav', sung=False))
finally:
    chrome.close()
    server.shutdown()
print(f'{failed} failed')
sys.exit(1 if failed else 0)
