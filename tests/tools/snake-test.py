#!/usr/bin/env python3
"""How smooth Chord Snake is while the Chord Finder works on a song, in the Chrome on
this Mac. Run it from the repo root after changing the loading screen, snake.js,
chord-model.js, stems.js, lyrics.js or their workers, with nothing else running:

    python3 tests/tools/snake-test.py                       drephie-1.mp3, once
    python3 tests/tools/snake-test.py song.mp3 --times 3
        --phone      a phone's size, touch, and the page's processor 4 times slower
        --chords     only the chords, without the vocals and the words
        --window     in a real window instead of a hidden one
        --root DIR   another copy of the site (to compare before and after)
        --save FILE  every number, as JSON

A robot plays the snake from the first moment. For each stage: how long it took, the time
between frames (the middle one, 95 and 99 in 100, the worst), how many took over 33 ms,
tasks over 50 ms on the page's own thread, workers at once, processor time (cores in
use), how busy the graphics chip is (the whole Mac's), Chrome's memory, and how many cores
everything else on the Mac used: over 1.5, don't trust the numbers.
The aim: no more than 1 frame in 100 over 33 ms, and no task over 50 ms.
"""
import argparse
import json
import os
import pathlib
import re
import subprocess
import sys
import threading
import time

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import chrome as tools  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
ask = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ask.add_argument('song', nargs='?', default=str(ROOT / 'tests/analysis-songs/drephie-1.mp3'))
ask.add_argument('--times', type=int, default=1)
ask.add_argument('--root', default=str(ROOT))
ask.add_argument('--save')
for flag in ('phone', 'chords', 'window'):
    ask.add_argument('--' + flag, action='store_true')
args = ask.parse_args()
sys.stdout.reconfigure(line_buffering=True)

# In the page, before its own code: every worker, every frame, every long task.
WATCH = """(() => {
  const w = window.watch = { frames: [], tasks: [], events: [], playing: 0, scores: [] };
  const Real = window.Worker;
  window.Worker = class extends Real {
    constructor(url, o) { super(url, o); this.kind = String(url).split('/').pop().replace('-worker.js', ''); w.events.push([performance.now(), 'open', this.kind]); }
    terminate() { if (!this.gone) { this.gone = true; w.events.push([performance.now(), 'close', this.kind]); } super.terminate(); }
  };
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) w.tasks.push([e.startTime, e.duration]); }).observe({ type: 'longtask' }); } catch {}
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) w.events.push([e.startTime, 'slow', Math.round(e.duration) + ' ms: ' + e.scripts.map((s) => `${s.sourceFunctionName || s.invoker} ${Math.round(s.duration)}`).join(', ')]); }).observe({ type: 'long-animation-frame' }); } catch {}
  let last = 0, turns = 0;
  const key = (k) => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })) ;
  const frame = (now) => { if (last) w.frames.push([now, now - last]); last = now; requestAnimationFrame(frame); };
  requestAnimationFrame(frame);
  setInterval(() => { // the robot: down and right, for ever
    const seen = (id) => { const e = document.getElementById(id); return e && e.offsetParent ? e : null; };
    for (const id of ['game-play', 'game-again', 'game-on']) { const b = seen(id); if (b && !seen('game-see')) { if (id === 'game-again') w.scores.push(document.getElementById('game-score').textContent); b.click(); return; } }
    document.dispatchEvent(new KeyboardEvent('keydown', { key: ++turns % 2 ? 'ArrowDown' : 'ArrowRight', bubbles: true, cancelable: true }));
  }, 330);
})()"""


def family(root):
    """Every process of this Chrome, and all the others: [(processor seconds, memory in MB, what)]"""
    rows, children = {}, {}
    for line in subprocess.run(['ps', '-Axo', 'pid=,ppid=,cputime=,rss=,command='], capture_output=True, text=True).stdout.splitlines():
        pid, parent, cpu, rss, command = line.split(None, 4)
        seconds = 0
        for part in re.split('[:-]', cpu):
            seconds = seconds * 60 + float(part)
        kind = re.search(r'--type=([\w-]+)', command)
        rows[int(pid)] = (seconds, int(rss) / 1024, kind.group(1) if kind else 'browser')
        children.setdefault(int(parent), []).append(int(pid))
    out, todo = [], [root]
    while todo:
        pid = todo.pop()
        if pid in rows:
            out.append(rows.pop(pid))
        todo += children.get(pid, [])
    return out, list(rows.values())


def quiet(chrome, minutes=2):
    """Waits until the rest of the Mac uses under 2 cores for 6 seconds."""
    good, end, before = 0, time.time() + minutes * 60, None
    while good < 3 and time.time() < end:
        now = sum(p[0] for p in family(chrome.process.pid)[1])
        if before is not None:
            good = good + 1 if 0 <= (now - before) / 2 < 2 else 0
        before = now
        time.sleep(2)
    return good >= 3


def gpu():
    found = re.search(r'"Device Utilization %"=(\d+)', subprocess.run(['ioreg', '-r', '-d', '1', '-c', 'IOAccelerator'], capture_output=True, text=True).stdout)
    return int(found.group(1)) if found else 0


def share(values, p):
    values = sorted(values)
    return values[min(len(values) - 1, int(len(values) * p))] if values else 0


def summary(name, a, b, watch, samples):
    frames = [d for at, d in watch['frames'] if a < at - d / 2 <= b]
    tasks = [d for at, d in watch['tasks'] if a <= at < b and d > 50]
    inside = [s for s in samples if a <= s['at'] <= b]
    now, most = 0, 0
    for at, what, _ in watch['events']:
        now += (what == 'open') - (what == 'close')
        if a <= at <= b:
            most = max(most, now)
    cpu = inside[-1]['cpu'] - inside[0]['cpu'] if len(inside) > 1 else 0
    span = (inside[-1]['at'] - inside[0]['at']) / 1000 if len(inside) > 1 else 1
    others = (inside[-1]['others'] - inside[0]['others']) / span if len(inside) > 1 else 0
    return {'stage': name, 'others': others, 'seconds': (b - a) / 1000, 'frames': len(frames), 'median': share(frames, .5), 'p95': share(frames, .95), 'p99': share(frames, .99), 'worst': max(frames, default=0),
            'over33': 100 * sum(d > 33.5 for d in frames) / max(1, len(frames)), 'tasks': len(tasks), 'longest': max(tasks, default=0), 'workers': most, 'cpu': cpu, 'cores': cpu / span,
            'gpu': sum(s['gpu'] for s in inside) / max(1, len(inside)), 'memory': max((s['memory'] for s in inside), default=0)}


def run(chrome, page, url):
    page.open(url)
    page.until("document.body.dataset.theme !== undefined && document.getElementById('file-input') !== null", 30)
    time.sleep(1.5)
    root = page.send('DOM.getDocument')['root']['nodeId']
    node = page.send('DOM.querySelector', {'nodeId': root, 'selector': 'input[type=file]'})['nodeId']
    if not quiet(chrome):
        print('the Mac never got quiet: these numbers are not to be trusted')
    load = os.getloadavg()[0]
    zero = page.js('performance.now()')
    began = time.time()
    samples, over = [], threading.Event()

    def sample():
        while not over.is_set():
            all_of_it, others = family(chrome.process.pid)
            samples.append({'at': zero + (time.time() - began) * 1000, 'cpu': sum(p[0] for p in all_of_it), 'memory': sum(p[1] for p in all_of_it), 'gpu': gpu(), 'others': sum(p[0] for p in others)})
            over.wait(0.4)
    thread = threading.Thread(target=sample)
    thread.start()
    page.send('DOM.setFileInputFiles', {'files': [os.path.abspath(args.song)], 'nodeId': node})
    # The end: the chart, or the game stopped with "See the chords".
    seen = "(!document.getElementById('result-view').hidden || !document.getElementById('game-see').hidden)"
    done = False
    while not done and time.time() - began < 900:
        time.sleep(0.3)
        done = page.js(seen)
    end = page.js('performance.now()')
    over.set()
    thread.join()
    watch = page.js('watch')
    print('load average before:', round(load, 1), '| finished' if done else '| NOT FINISHED', '| errors:', page.errors or 'none', '| games ended at', watch['scores'])
    out = [summary('everything', zero, end, watch, samples)]
    # A stage lasts from its first worker's start to its last one's end.
    for name, kind in (('chords', 'chord-model'), ('vocals', 'stems'), ('words', 'lyrics')):
        at = [e[0] for e in watch['events'] if e[2] == kind]
        if at:
            out.append(summary(name, at[0], at[-1] if len(at) > 1 else end, watch, samples))
    slow = [e for e in watch['events'] if e[1] == 'slow' and zero <= e[0] < end]
    for e in slow[:14]:
        print(f"   slow at {(e[0] - zero) / 1000:6.1f} s, {e[2]}")
    return {'load': load, 'stages': out, 'slow': slow, 'events': watch['events'], 'zero': zero}


COLUMNS = [('stage', '', 11), ('seconds', '.1f', 8), ('median', '.1f', 7), ('p95', '.1f', 7), ('p99', '.1f', 7), ('worst', '.0f', 6), ('over33', '.2f', 7), ('tasks', 'd', 6), ('longest', '.0f', 8), ('workers', 'd', 8), ('cpu', '.1f', 7), ('cores', '.2f', 6), ('gpu', '.0f', 5), ('memory', '.0f', 7), ('others', '.2f', 7)]
port = 8765
SERVE = '''import functools, http.server as h, sys
h.SimpleHTTPRequestHandler.protocol_version = 'HTTP/1.1'
h.ThreadingHTTPServer.request_queue_size = 128  # a page asks for 30 files at once
h.ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1])), functools.partial(h.SimpleHTTPRequestHandler, directory=sys.argv[2])).serve_forever()'''
# In a process of its own, so it never waits for this one.
server = subprocess.Popen([sys.executable, '-c', SERVE, str(port), args.root], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
browser = tools.Chrome(window=args.window, flags=['--disable-renderer-backgrounding'])  # else it only gets the slow cores
runs = []
try:
    size = (390, 844) if args.phone else (1440, 860)
    page = browser.page(size=size, phone=args.phone)
    page.send('Emulation.setDeviceMetricsOverride', {'width': size[0], 'height': size[1], 'deviceScaleFactor': 3 if args.phone else 2, 'mobile': args.phone})
    page.before(WATCH)
    page.before("try { const k = 'chord-finder.settings.v1', s = JSON.parse(localStorage.getItem(k) || '{}'); s.autoWords = %s; localStorage.setItem(k, JSON.stringify(s)); } catch {}" % ('false' if args.chords else 'true'))
    url = f'http://localhost:{port}/chord-finder/'
    page.open(url)
    # Everything is on the device first: this measures the work, not the download.
    page.js("navigator.serviceWorker.ready.then(() => true)", 300)
    page.js("""(async () => { const m = await import('/shared/model-files.js'), s = await import('/shared/stems.js'), l = await import('/shared/lyrics.js');
      const chords = [['onnxruntime/ort-wasm-simd-threaded.wasm', 14848852], ...[1, 2, 3, 4, 5].map((k) => [`lv-chordia/chords-${k}.onnx`, 958747]), ['beat-this/beats.onnx', 4720195]];
      return m.fetchAhead([...chords, ...await s.splitFiles(), ...l.wordFiles('usual')]); })()""", 300)
    print('graphics:', page.js("navigator.gpu ? navigator.gpu.requestAdapter().then((a) => a ? a.info.vendor + ' ' + a.info.architecture : 'no adapter') : 'no WebGPU'"), '| cores:', page.js('navigator.hardwareConcurrency'))
    if args.phone:
        page.send('Emulation.setCPUThrottlingRate', {'rate': 4})
    for k in range(args.times):
        result = run(browser, page, url)
        runs.append(result)
        print(''.join(name.rjust(w) for name, _, w in COLUMNS))
        for s in result['stages']:
            print(''.join(format(s[name], f).rjust(w) for name, f, w in COLUMNS), flush=True)
    page.close()
finally:
    server.terminate()
    browser.close()
    if args.save:
        pathlib.Path(args.save).write_text(json.dumps(runs))
