/* shared/recorder.js: records a performance inside the page: the sound alone (WAV), or
 * the picture with it (MP4). No screen sharing, nothing sent anywhere. Chordigits and
 * Choordination use it.
 *
 *   const recorder = createRecorder({ name, master, picture, voiceLost, onChange })
 *     name         the file's name begins with it
 *     master()     the Tone node with all of the tool's sound (rack.master)
 *     picture      shared/record-picture.js, or null for a tool with sound only
 *     voiceLost()  the voice was asked for and doesn't get in; the recording goes on
 *     onChange()   it began or ended: read .on, .finishing, .seconds
 *   recorder.prepare()   when the Record window opens: loads what it needs, so it starts at once
 *   recorder.canFilm()   false where the browser can't record a picture
 *   await recorder.start({ film, voice, before }) -> true, or false when it couldn't. In the tap:
 *                        the microphone is asked for here. before: (optional) an async function,
 *                        run once everything is ready: it begins when it comes back (a count-in)
 *   recorder.frame(nowMs, fresh)   after the tool has drawn, on every animation frame.
 *                        fresh: a new camera picture was used
 *   await recorder.stop() -> { file, seconds, began } (a File; began: when it starts, on the
 *                        AudioContext's clock), or null when nothing was recorded
 *
 * HOW: shared/record-picture.js puts the picture together on the graphics chip, up to 30
 * times a second. The sound is tapped on the audio thread (recorder-worklet.js). Both go
 * to a worker (recorder-worker.js), where the browser's own encoders (WebCodecs: H.264
 * and AAC, usually in the chip) and shared/mp4.js make the file. A page too busy to keep
 * up skips a picture, never a chord. The picture is timed by the sound's clock, so the
 * two can't drift apart in a long take.
 * Without WebCodecs (Firefox, Safari before 26) the browser's MediaRecorder takes the
 * same picture and sound. It isn't the first choice: Safari 26.0 and 26.1 lose the end
 * of its MP4 files (WebKit bug 299164).
 *
 * The voice goes only into the recording, never to the speakers, and as it is: echo
 * cancelling and noise cleaning muted it under the chords (Drephie's test; on an iPhone
 * echo cancelling is needed all the same, see micWishes). People sing
 * to what they hear, which is late by the way to their ears (wireless headphones: up to
 * 0.2 s and more), so the chords go into the recording that much later when there is a voice.
 * Tests: tests/recorder.html, tests/tools/recorder-test.py.
 */
import { recordingSession } from './audio-session.js';
import { askMicrophone, watchVoice } from './microphone.js';

// An iPhone or iPad plays much quieter while the microphone is on, unless echo cancelling is
// on too (WebKit bug 326286; Drephie compared six ways on a phone with tests/phone-volume.html,
// 2026-12-29). Only there: people have to hear the chords they sing to. In iOS 27.0 the
// loudspeaker crackles with it (reported as fixed in 27.2); the chords in the recording don't come from there.
// Every browser on an iPhone has Safari's engine; an iPad may call itself a Mac.
const quietPhone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const micWishes = () => ({ echoCancellation: quietPhone(), noiseSuppression: false, autoGainControl: false });
const NEXT_MS = 20, STILL_MS = 32;   // between two pictures: with a new camera picture, and without
const WAITING = 4;                   // pictures the encoder may be behind before one is skipped
const LATEST = 0.35;                 // the most the chords are moved, in seconds

export function createRecorder({ name, master, picture = null, voiceLost = () => {}, onChange = () => {}, way = null }) {
  let state = 'off', worker = null, node = null, bus = null, delay = null, media = null, began = 0;
  let mic = null, micNode = null, doneVoice = () => {}, stopWatching = () => {};
  let film = false, waiting = 0, lastAt = 0, clock = 0, clockAt = 0, ready = null, result = null, skipped = 0, sent = 0;
  const touch = matchMedia('(pointer: coarse)');

  const sound = () => window.Tone.getContext();
  const set = (to) => { state = to; onChange(); };
  const codecs = () => way !== 'media' && 'VideoEncoder' in window && 'AudioEncoder' in window && 'VideoFrame' in window;
  const canMedia = () => 'MediaRecorder' in window && 'captureStream' in HTMLCanvasElement.prototype;

  function newWorker() {
    const w = new Worker(new URL('./recorder-worker.js', import.meta.url), { type: 'module' });
    w.said = new Map();
    w.onmessage = ({ data }) => {
      if (data.took) { waiting--; return; }
      const key = 'can' in data ? 'can' : 'file';
      w.said.get(key)?.(data);
      if (data.error) { console.warn('Recorder:', data.error); for (const tell of w.said.values()) tell(data); }
    };
    w.onerror = (e) => { for (const tell of w.said.values()) tell({ error: e.message || 'the worker did not load' }); };
    w.next = (key) => new Promise((done) => w.said.set(key, done));
    return w;
  }
  function prepare() {
    if (!ready) ready = sound().addAudioWorkletModule(new URL('./recorder-worklet.js', import.meta.url).href, 'recorder-tap').catch((err) => { ready = null; throw err; });
    if (!worker) { worker = newWorker(); if (picture && codecs()) worker.postMessage({ warm: 1 }); }
    ready.catch(() => {});
    return ready;
  }

  async function openVoice() {
    doneVoice = recordingSession();
    try {
      mic = await askMicrophone(micWishes());
      micNode = sound().rawContext.createMediaStreamSource(mic);
      stopWatching = watchVoice(mic.getAudioTracks()[0], voiceLost);
    } catch (err) {
      // No microphone, or refused: the chords are recorded, and the tool says so.
      console.warn('Recorder: microphone', err);
      closeVoice();
      voiceLost();
    }
  }
  function closeVoice() {
    stopWatching(); stopWatching = () => {};
    try { micNode?.disconnect(); } catch { /* already */ }
    mic?.getTracks().forEach((track) => track.stop());
    mic = micNode = null;
    doneVoice(); doneVoice = () => {};
  }
  function lateness() {
    const raw = sound().rawContext, late = Number((raw._nativeAudioContext || raw._nativeContext || raw).outputLatency) || 0;
    return Math.min(LATEST, Math.max(0, late));
  }
  function connect(to) {
    const raw = sound().rawContext;
    bus = raw.createGain();
    delay = raw.createDelay(1);
    delay.delayTime.value = micNode ? lateness() : 0;
    window.Tone.connect(master(), delay);
    delay.connect(bus);
    micNode?.connect(bus);
    bus.connect(to);
  }
  function disconnect() {
    try { if (delay) window.Tone.disconnect(master(), delay); } catch { /* the sound was built again */ }
    for (const n of [delay, bus, node]) try { n?.disconnect(); } catch { /* already */ }
    delay = bus = node = null;
  }

  async function startCodecs() {
    const rate = sound().sampleRate;
    let about = { video: false, rate };
    if (film) {
      const size = picture.open(touch.matches ? 1280 : 1920), asked = worker.next('can');
      worker.postMessage({ ask: { ...size, rate } });
      const { can } = await asked;
      if (!can) { picture.close(); return false; }
      about = { video: true, rate, ...size, ...can };
    }
    node = sound().createAudioWorkletNode('recorder-tap', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 2, channelCountMode: 'explicit', outputChannelCount: [2] });
    const { port1, port2 } = new MessageChannel();
    result = worker.next('file');
    worker.postMessage({ start: about, sound: port2 }, [port2]);
    connect(node);
    // It plays silence; connected, so that every browser runs it.
    node.connect(sound().rawContext.destination);
    node.port.postMessage({ to: port1 }, [port1]);
    return true;
  }

  function startMedia() {
    const raw = sound().rawContext, out = raw.createMediaStreamDestination(), tracks = [...out.stream.getAudioTracks()];
    if (film) {
      picture.open(touch.matches ? 1280 : 1920);
      picture.draw(performance.now());
      tracks.unshift(...picture.canvas.captureStream(30).getVideoTracks());
    }
    const kinds = film ? ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/webm;codecs=vp8,opus', 'video/mp4', 'video/webm'] : ['audio/mp4', 'audio/webm;codecs=opus'];
    const mimeType = kinds.find((k) => MediaRecorder.isTypeSupported(k));
    const chunks = [];
    media = new MediaRecorder(new MediaStream(tracks), { mimeType, videoBitsPerSecond: 6000000, audioBitsPerSecond: 192000 });
    media.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
    const m = media;
    result = new Promise((done) => {
      m.onstop = () => { m.stream.getTracks().forEach((track) => track.stop()); done({ file: new Blob(chunks, { type: (m.mimeType || mimeType).split(';')[0] }), seconds: (performance.now() - began) / 1000 }); };
      m.onerror = (e) => done({ error: String(e.error) });
    });
    connect(out);
    media.start(1000);
  }

  // The AudioContext's clock moves in steps: this one moves evenly, and follows it.
  function now(ms) {
    const real = sound().rawContext.currentTime, guess = clock + (ms - clockAt) / 1000;
    clock = Math.abs(real - guess) > 0.1 ? real : guess + (real - guess) * 0.05;
    clockAt = ms;
    return clock;
  }

  return {
    prepare: () => { prepare().catch((err) => console.warn('Recorder:', err)); },
    canFilm: () => !!picture && (codecs() || canMedia()),
    get on() { return state === 'on'; },
    get busy() { return state !== 'off'; },
    get finishing() { return state === 'finishing'; },
    get seconds() { return state === 'on' ? (performance.now() - began) / 1000 : 0; },
    get counts() { return { sent, skipped }; },
    async start({ film: wantsFilm = false, voice = false, before = null } = {}) {
      if (state !== 'off') return false;
      state = 'starting';
      film = wantsFilm && !!picture;
      waiting = sent = skipped = lastAt = clock = clockAt = 0;
      try {
        const loaded = prepare();
        if (voice) await openVoice();
        const raw = sound().rawContext;
        if (raw.state !== 'running') await raw.resume();
        if (before) { await loaded.catch(() => {}); await before(); }
        let going = false;
        if (codecs() || !film) going = await loaded.then(startCodecs, (err) => { console.warn('Recorder:', err); return false; });
        if (!going) { disconnect(); startMedia(); }
        began = performance.now();
        set('on');
        return true;
      } catch (err) {
        console.warn('Recorder:', err);
        disconnect(); closeVoice(); if (film) picture.close();
        media = null;
        set('off');
        return false;
      }
    },
    frame(ms, fresh) {
      if (state !== 'on' || !film) return;
      const at = now(ms);
      if (ms - lastAt < (fresh ? NEXT_MS : STILL_MS)) return;
      if (waiting >= WAITING) { skipped++; return; }
      const shown = picture.draw(ms, media ? null : at);   // the time of what it drew
      if (shown === null) return;
      lastAt = ms;
      sent++;
      if (media) return;   // captureStream takes it from the canvas
      const frame = new VideoFrame(picture.canvas, { timestamp: Math.round(shown * 1e6), alpha: 'discard' });
      waiting++;
      worker.postMessage({ frame }, [frame]);
    },
    async stop() {
      if (state !== 'on') return null;
      set('finishing');
      if (media) media.stop(); else node.port.postMessage({});
      closeVoice();
      const { file, seconds, began: first, error } = await result;
      disconnect();
      if (film) picture.close();
      media = null;
      worker?.terminate();
      worker = null;
      set('off');
      if (error || !file?.size) return null;
      const end = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'audio/wav': 'wav', 'audio/mp4': 'm4a', 'audio/webm': 'webm' }[file.type] || 'mp4';
      const day = new Date(), two = (n) => String(n).padStart(2, '0');
      const stamp = `${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())}-${two(day.getHours())}-${two(day.getMinutes())}-${two(day.getSeconds())}`;
      return { file: new File([file], `${name}-${stamp}.${end}`, { type: file.type }), seconds, began: first };
    },
  };
}
