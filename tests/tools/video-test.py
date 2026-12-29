#!/usr/bin/env python3
"""A YouTube video listened to, from the link to the result, in the Chord Finder, the
BPM & Key Finder, the Karaoke Maker and Learn a Song. Run it from the repo root after changing shared/video-song.js, shared/youtube.js, listen()
in shared/analysis.js, or how one of the four tools hears a video (about a minute):

    python3 tests/tools/video-test.py
    python3 tests/tools/video-test.py guide      Learn a song in Chordigits and Choordination (shared/song-guide.js)

The Chrome on this Mac, hidden, with a made-up player that talks like YouTube's and
plays three chords: nothing is loaded from YouTube. It checks that the listening always
ends in a result, also when the player starts muted, is muted halfway or is slow to load.
"""
import functools
import http.server
import pathlib
import sys
import threading
import time

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import chrome as tools  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent

# In the page, before its own code. #yt-frame's window is a port that answers as the player
# does; what it plays is what the shared tab gives, and only while it has sound.
PLAYER = """if (top === window) {
  const START = %s, LENGTH = %s, p = window.player = { state: 5, at: 0, muted: START.muted || false, volume: START.volume ?? 100, sent: [] };
  const ctx = new AudioContext(), out = ctx.createMediaStreamDestination(), gain = ctx.createGain();
  gain.connect(out); gain.gain.value = 0;
  const chords = [[261.6, 329.6, 392], [349.2, 440, 523.3], [392, 493.9, 587.3]], voices = [0, 1, 2].map((v) => {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; g.gain.value = 0.2; o.connect(g).connect(gain); o.start(); return o;
  });
  const { port1: port, port2: far } = new MessageChannel(), tell = (info) => {
    window.dispatchEvent(new MessageEvent('message', { origin: 'https://www.youtube-nocookie.com', source: port, data: JSON.stringify({ event: 'infoDelivery', info }) }));
  };
  const all = () => ({ playerState: p.state, currentTime: p.at, duration: LENGTH, muted: p.muted, volume: p.volume, videoData: { video_id: 'aaaaaaaaaaa', title: 'Made up' } });
  const go = (state) => { p.state = state; tell({ playerState: state, currentTime: p.at, duration: LENGTH }); };
  const does = {
    playVideo() { if (p.state !== 1) { go(3); setTimeout(() => go(1), 60); } }, pauseVideo() { if (p.state === 1 || p.state === 3) go(2); },
    seekTo([s]) { p.at = s; }, mute() { p.muted = true; tell({ muted: true, volume: p.volume }); },
    unMute() { p.muted = false; tell({ muted: false, volume: p.volume }); }, setVolume([v]) { p.volume = v; tell({ muted: p.muted, volume: v }); },
  };
  p.does = does;
  // late: what it is told in its first seconds is lost, as while the real one loads.
  port.postMessage = (text) => { if (performance.now() < (START.late || 0)) return; const m = JSON.parse(text); if (m.event === 'listening') tell(all()); else { p.sent.push(m.func); does[m.func](m.args); } };
  let last = performance.now(), told = 0;
  setInterval(() => {
    const now = performance.now(), on = p.state === 1; ctx.resume();
    if (on) { p.at += (now - last) / 1000; if (p.at >= LENGTH) { p.at = LENGTH; go(0); } else if (now - told > 240) { told = now; tell({ currentTime: p.at }); } }
    last = now;
    gain.gain.value = p.state === 1 && !p.muted ? p.volume / 100 : 0;
    voices.forEach((o, i) => { o.frequency.value = chords[Math.floor(p.at / 2) %% 3][i]; });
  }, 40);
  const real = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow').get;
  Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', { get() { return this.id === 'yt-frame' || this.className === 'sg-video' ? port : real.call(this); } });
  MediaDevices.prototype.getDisplayMedia = async (o) => {
    const track = out.stream.getAudioTracks()[0].clone(), real = track.getSettings.bind(track);
    track.getSettings = () => ({ ...real(), suppressLocalAudioPlayback: !!(o.audio && o.audio.suppressLocalAudioPlayback) });
    return new MediaStream([track]);
  };
  localStorage.setItem('chord-finder.settings.v1', JSON.stringify({ autoWords: false }));
}"""

SAYS = "[document.querySelector('.wait-doing').textContent, document.querySelector('.wait-note').textContent]"
passed, failed = [], []


def check(name, ok, more=''):
    (passed if ok else failed).append(name)
    print(('ok    ' if ok else 'FAIL  ') + name + ('' if ok else f'  ({more})'))


def safely(name, *args, **more):
    try:
        video(chrome, address, name, *args, **more)
    except Exception as e:
        check(f'{name}: the test itself', False, repr(e))


def video(chrome, address, name, tool, silent=False, start='{}', length=17, halfway=False, stop=False):
    page = chrome.page()
    page.before(PLAYER % (start, length))
    page.block(['*youtube.com*', '*youtube-nocookie.com*'])   # not shared/youtube.js
    page.open(f'{address}/{tool}/')
    if tool in ('chordigits', 'choordination'):
        through_guide(page, name, tool, silent, stop)
        return
    if not page.until("!!document.querySelector('.wait-doing')", 30):
        check(name, False, 'the page did not start')
        return
    page.js("(document.getElementById('yt-input').value = 'https://youtu.be/aaaaaaaaaaa', document.querySelector('#yt-form button').click())")
    time.sleep(1)
    if silent:
        page.js("document.getElementById('yt-silent').click()")
    page.js(f"document.getElementById('{'yt-whole' if tool == 'bpm-key-finder' else 'yt-find'}').click()")
    if halfway:
        page.until('player.at > 5', 15)
        page.js('player.does.mute()')
        time.sleep(2.5)
        if silent:
            check(f'{name}: the sound comes back by itself', page.js('!player.muted'))
        else:
            said = page.js(SAYS)
            check(f'{name}: it says so and waits', 'muted' in said[0] and page.js('player.state') == 2 and page.js('player.muted'), said)
            page.js('player.does.unMute()')
    if stop:
        page.until("!document.getElementById('stop-early-btn').disabled", 40)
        page.js("document.getElementById('stop-early-btn').click()")
    if tool == 'karaoke-maker':
        done = page.until("!document.getElementById('stage-view').hidden", 90)
        check(f'{name}: it ends on the stage', done and not page.errors, page.errors or page.js(SAYS))
        there = "Number(document.getElementById('pos-slider').max) > 5 && !document.getElementById('play-btn').disabled"
        check(f'{name}: the song is there to play', page.js(there), page.js("document.getElementById('stage-view').innerText.slice(0, 200)"))
        page.close()
        return
    if tool == 'learn-a-song':
        done = page.until("!document.getElementById('lesson-view').hidden", 90)
        check(f'{name}: it ends in a lesson', done and not page.errors, page.errors or page.js(SAYS))
        cards = page.js("[...document.querySelectorAll('#cards .card')].map((c) => c.textContent.trim())")
        check(f'{name}: with the three chords that were played', [any(c.startswith(x) for c in cards) for x in 'CFG'] == [True] * 3, cards)
        check(f'{name}: its name, and the video is gone', page.js("document.getElementById('song-name').textContent === 'Made up' && document.getElementById('yt-view').hidden"))
        page.close()
        return
    ready = "!document.getElementById('result-view').hidden || (document.getElementById('ready-btn') && !document.getElementById('ready-btn').hidden && (document.getElementById('ready-btn').click(), true))"
    done = page.until(ready, 90) and page.until("!document.getElementById('result-view').hidden", 5)
    check(f'{name}: it ends in a result', done and not page.errors, page.errors or page.js(SAYS))
    if done:
        heard = page.js("document.getElementById('result-notice') ? document.getElementById('result-notice').hidden : !/^\\W*$/.test(document.getElementById('result-view').innerText)")
        check(f'{name}: something was heard', heard, page.js("document.getElementById('result-view').innerText.slice(0, 200)"))
    page.close()


# Learn a song inside a camera tool (shared/song-guide.js).
def through_guide(page, name, tool, silent, stop):
    page.js("localStorage.setItem('chordigits.settings.v2', JSON.stringify({ seenHow: true }))")
    page.open(f'{address}/{tool}/')
    time.sleep(3)
    if tool == 'choordination':
        page.js("document.getElementById('boot-nocam').click()")
        page.until("document.body.classList.contains('engine-on') && !document.body.classList.contains('booting')", 60)
    page.js("document.getElementById('song-btn').click()")
    if not page.until("!!document.querySelector('.sg-choose') && document.querySelector('.sg-choose').offsetParent !== null", 30):
        check(name, False, 'the window did not open')
        return
    page.js("(document.getElementById('sg-link').value = 'https://youtu.be/aaaaaaaaaaa', document.querySelector('.sg-yt button').click())")
    time.sleep(1)
    if silent:
        page.js("document.querySelector('.sg-silent').click()")
    page.js("document.querySelector('.sg-find').click()")
    if stop:
        page.until("!document.querySelector('.sg-early').disabled", 40)
        page.js("document.querySelector('.sg-early').click()")
    done = page.until("document.querySelector('.sg-go').offsetParent !== null", 90)
    check(f'{name}: the chords are ready', done and not page.errors, page.errors or page.js(SAYS))
    check(f'{name}: its name, and the video is gone', page.js("document.querySelector('.sg-name').textContent === 'Made up' && !document.querySelector('.sg-video').src.includes('youtube')"), page.js("document.querySelector('.sg-name').textContent + document.querySelector('.sg-video').src"))
    page.js("document.querySelector('.sg-go').click()")
    time.sleep(0.6)
    check(f'{name}: the guide is on the stage', page.js("!document.querySelector('.song-guide').hidden && /^(C|F|G|Let go)/.test(document.querySelector('.sg-now .sg-chord').textContent.trim() || document.querySelector('.sg-next .sg-chord').textContent.trim())"), page.js("document.querySelector('.sg-band').innerText"))
    page.close()


class Files(http.server.SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, *_):
        pass


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128


server = Server(('127.0.0.1', 0), functools.partial(Files, directory=str(ROOT)))
threading.Thread(target=server.serve_forever, daemon=True).start()
address = f'http://localhost:{server.server_port}'
chrome = tools.Chrome(flags=['--disable-renderer-backgrounding', '--disable-background-timer-throttling'])
try:
    runs = [threading.Thread(target=safely, args=a, kwargs=k) for a, k in [
        (('Chord Finder, to the end', 'chord-finder'), {}),
        (('Chord Finder, in silence, muted before, Done', 'chord-finder'), {'silent': True, 'start': '{ muted: true }', 'length': 60, 'stop': True}),
        (('Chord Finder, in silence, muted halfway', 'chord-finder'), {'silent': True, 'halfway': True}),
        (('Chord Finder, muted halfway', 'chord-finder'), {'halfway': True}),
        (('Chord Finder, a player that is ready late', 'chord-finder'), {'start': '{ late: 8000 }'}),
        (('Karaoke Maker, to the end', 'karaoke-maker'), {}),
        (('Karaoke Maker, in silence, Done', 'karaoke-maker'), {'silent': True, 'start': '{ muted: true }', 'length': 60, 'stop': True}),
        (('Learn a Song, to the end', 'learn-a-song'), {}),
        (('Learn a Song, in silence, muted before, Done', 'learn-a-song'), {'silent': True, 'start': '{ muted: true }', 'length': 60, 'stop': True}),
        (('BPM & Key Finder, volume at 0 before', 'bpm-key-finder'), {'silent': True, 'start': '{ volume: 0 }'}),
    ] if 'guide' not in sys.argv] or [threading.Thread(target=safely, args=a, kwargs=k) for a, k in [   # Learn a song in the camera tools
        (('Chordigits, to the end', 'chordigits'), {}),
        (('Choordination, in silence, Done', 'choordination'), {'silent': True, 'start': '{ muted: true }', 'length': 60, 'stop': True}),
    ]]
    for run in runs:
        run.start()
    for run in runs:
        run.join()
finally:
    chrome.close()
print(f'\n{len(passed)} passed, {len(failed)} failed')
sys.exit(1 if failed or not passed else 0)
