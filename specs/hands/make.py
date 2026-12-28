"""Renders the finished hands again, in the Chrome on this Mac:  python3 specs/hands/make.py [name …]
Writes <pose>.webp (the hand, in greys), <pose>-glass.webp (in glass, for Liquid Glass), <pose>-shadow.webp and <pose>.json (its place and the fingertips, in mm)."""
import base64, functools, http.server, json, pathlib, sys, threading
here = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(here.parents[1] / 'tests/tools'))
import chrome


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


http.server.ThreadingHTTPServer.request_queue_size = 128
server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(here)))
threading.Thread(target=server.serve_forever, daemon=True).start()
browser = chrome.Chrome()
try:
    page = browser.page((800, 600))
    page.open(f'http://localhost:{server.server_port}/model/make.html' + ('?only=' + ','.join(sys.argv[1:]) if sys.argv[1:] else ''), wait=False)
    if not page.until("document.title === 'ok'", 400):
        raise SystemExit(f'It did not finish: {page.errors}')
    files = page.js('window.FILES')
finally:
    browser.close()
if 'error' in files:
    raise SystemExit(files['error'])
for name, f in files.items():
    if name.endswith('.info'):
        far = {n: v['miss'] for n, v in f.items() if v.get('miss', 0) > 0.5}
        print(name[:-5], 'fingertips out of reach (mm): ' + str(far) if far else 'every fingertip in its place')
    elif name.endswith('.json'):
        (here / name).write_text(json.dumps(f) + '\n')
    elif name.endswith('.svg'):
        (here / name).write_text(f)
        print(name, round(len(f) / 1024), 'KB')
    else:
        data = base64.b64decode(f.split(',', 1)[1])
        (here / name).write_bytes(data)
        print(name, round(len(data) / 1024), 'KB')
