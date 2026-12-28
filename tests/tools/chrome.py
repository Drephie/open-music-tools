"""Drives the Google Chrome on this Mac, without a window, for loading-test.py.

Plain Python, nothing to install: it talks to Chrome's own DevTools protocol over
a pipe (Chrome(window=True) shows its window).
macOS gives a hidden Chrome only the two slow cores: to measure speed, add
flags=['--disable-renderer-backgrounding']. Each Chrome() has a new, empty profile that is deleted at the end, so it
never touches the Chrome you use.

    chrome = Chrome()
    page = chrome.page(size=(390, 844), phone=True)
    page.open(url)              waits for the load event (wait=False doesn't)
    page.js('document.title')   the value of a JavaScript expression (a promise is waited for)
    page.until('…', seconds)    waits for an expression to be true: True or False
    page.before('…')            a script run before every page's own
    page.network(latency=150, kbps=1600), page.network(offline=True), page.network()
    page.block(['*/page.js'])   these addresses fail; [] for none
    page.requests               [(address, 'worker' | 'cache' | 'network')] of this visit
    page.errors                 uncaught errors of this visit
    page.picture('file.png')
    page.close(); chrome.close()
"""
import base64
import itertools
import json
import os
import queue
import shutil
import subprocess
import tempfile
import threading
import time

APP = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'


class Chrome:
    def __init__(self, window=False, flags=()):
        self.profile = tempfile.mkdtemp(prefix='omt-chrome-')
        to_chrome, our_out = os.pipe()
        our_in, from_chrome = os.pipe()

        def plug_in():   # Chrome reads file 3 and writes file 4
            os.dup2(to_chrome, 100)
            os.dup2(from_chrome, 101)
            os.dup2(100, 3)
            os.dup2(101, 4)
        self.process = subprocess.Popen(
            [APP, *([] if window else ['--headless=new']), *flags, '--remote-debugging-pipe', '--no-first-run', '--no-default-browser-check',
             '--user-data-dir=' + self.profile, '--mute-audio', '--autoplay-policy=no-user-gesture-required', 'about:blank'],
            preexec_fn=plug_in, close_fds=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        os.close(to_chrome)
        os.close(from_chrome)
        self.out, self.inp = os.fdopen(our_out, 'wb', 0), os.fdopen(our_in, 'rb', 0)
        self.count, self.waiting, self.listeners = itertools.count(1), {}, []   # several threads may send
        threading.Thread(target=self._listen, daemon=True).start()

    def _listen(self):
        rest = b''
        while True:
            data = self.inp.read(1 << 16)
            if not data:
                return
            *messages, rest = (rest + data).split(b'\0')
            for message in map(json.loads, messages):
                if 'id' in message:
                    self.waiting.pop(message['id']).put(message)
                else:
                    for listener in list(self.listeners):
                        listener(message)

    def send(self, method, params=None, session=None, seconds=60):
        number = next(self.count)
        message = {'id': number, 'method': method, 'params': params or {}}
        if session:
            message['sessionId'] = session
        answer = self.waiting[number] = queue.Queue()
        self.out.write(json.dumps(message).encode() + b'\0')
        result = answer.get(timeout=seconds)
        if 'error' in result:
            raise RuntimeError(f"{method}: {result['error']['message']}")
        return result['result']

    def page(self, size=(1280, 800), phone=False):
        return Page(self, size, phone)

    def close(self):
        try:
            self.send('Browser.close', seconds=5)
            self.process.wait(8)
        except Exception:
            self.process.kill()
        shutil.rmtree(self.profile, ignore_errors=True)


class Page:
    def __init__(self, chrome, size, phone):
        self.chrome, self.requests, self.errors, self.remembered = chrome, [], [], set()
        self.target = chrome.send('Target.createTarget', {'url': 'about:blank'})['targetId']
        self.session = chrome.send('Target.attachToTarget', {'targetId': self.target, 'flatten': True})['sessionId']
        chrome.listeners.append(self._heard)
        for domain in ('Page', 'Runtime', 'Network'):
            self.send(domain + '.enable')
        self.resize(size, phone)

    def _heard(self, message):
        if message.get('sessionId') != self.session:
            return
        params = message['params']
        if message['method'] == 'Runtime.exceptionThrown':
            details = params['exceptionDetails']
            self.errors.append(details.get('exception', {}).get('description', details.get('text'))[:300])
        elif message['method'] == 'Network.requestServedFromCache':
            self.remembered.add(params['requestId'])
        elif message['method'] == 'Network.responseReceived':
            answer = params['response']
            source = 'worker' if answer.get('fromServiceWorker') else 'cache' if answer.get('fromDiskCache') or params['requestId'] in self.remembered else 'network'
            self.requests.append((answer['url'], source))

    def send(self, method, params=None, seconds=60):
        return self.chrome.send(method, params, self.session, seconds)

    def resize(self, size, phone=False):
        self.send('Emulation.setDeviceMetricsOverride', {'width': size[0], 'height': size[1], 'deviceScaleFactor': 1, 'mobile': phone})
        self.send('Emulation.setTouchEmulationEnabled', {'enabled': phone})

    def js(self, code, seconds=60):
        answer = self.send('Runtime.evaluate', {'expression': f'(async () => ({code}))()', 'awaitPromise': True, 'returnByValue': True, 'userGesture': True}, seconds)
        if 'exceptionDetails' in answer:
            raise RuntimeError(json.dumps(answer['exceptionDetails'])[:600])
        return answer['result'].get('value')

    def open(self, url, wait=True, seconds=40):
        self.requests.clear()
        self.errors.clear()
        self.send('Page.navigate', {'url': url}, seconds)
        if wait:
            self.until("document.readyState === 'complete' && location.href !== 'about:blank'", seconds)

    def until(self, condition, seconds=20):
        end = time.time() + seconds
        while time.time() < end:
            try:
                if self.js(condition):
                    return True
            except RuntimeError:
                pass   # between two pages
            time.sleep(0.05)
        return False

    def before(self, code):
        self.send('Page.addScriptToEvaluateOnNewDocument', {'source': code})

    def network(self, latency=0, kbps=0, offline=False):
        self.send('Network.emulateNetworkConditions', {'offline': offline, 'latency': latency, 'downloadThroughput': kbps * 125 if kbps else -1, 'uploadThroughput': -1})

    def block(self, addresses):
        self.send('Network.setBlockedURLs', {'urls': addresses})

    def picture(self, path):
        with open(path, 'wb') as f:
            f.write(base64.b64decode(self.send('Page.captureScreenshot', {'format': 'png'})['data']))

    def close(self):
        self.chrome.listeners.remove(self._heard)
        self.chrome.send('Target.closeTarget', {'targetId': self.target})
