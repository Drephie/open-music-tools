/* shared/analysis.js: a song's beats, BPM and key, on the device (spec:
 * specs/bpm-key-finder.md). The measuring runs in a background worker
 * (./analysis-worker.js, Essentia.js 0.1.3 from ./vendor/essentia/, AGPL-3.0),
 * loaded only on the first analyse(); the rules are in ./analysis-rules.js.
 * Nothing is uploaded or kept.
 *
 *   await decodeFile(file, rate) -> AudioBuffer   any song or video the browser
 *       can play, at that sample rate (left out: this device's own). Throws Error('decode') when it can't.
 *   toMono(audioBuffer) -> Promise<Float32Array> at 44100 Hz (both channels mixed)
 *   await analyse(samples, { onProgress(0..1), solfege }) -> result
 *     samples: mono 44100 Hz (toMono). result:
 *       { seconds, reason: null | 'silent' | 'short',
 *         beat: null | { bpm, beats: [s], half, double, range: { low, high, changes } },
 *         key: null | { key, alt, strength, relative (same notes, other mode),
 *                       relativeClose (the song is really split between them),
 *                       changes: [{ time, key }] } }
 *       measured: { confidence, strengths } as Essentia gave them (for tests)
 *     chords: true also returns result.chroma (the notes over time for the
 *       Chord Finder: { hop, offset, treble, bass }, 12 numbers per frame;
 *       frame i is centred at offset + i * hop seconds). Slower: off by default.
 *     quick: true for whoever has a better beat finder of their own (./song-reader.js): no
 *       beat, but result.quickBeats [s], found in a seventh of the time, only good to compare with.
 *     reason 'silent' or 'short' (under MIN_SECONDS): beat and key are null
 *     and nothing is measured.
 *   await findBeats(samples) -> [s]   the beats alone, as analyse finds them; [] when there is no steady beat
 *   listen(source, { seconds = 30, onLevel(0..1), onTime(s) }) -> listener
 *     source 'mic' (the microphone, with echo cancelling, noise cleaning and
 *     automatic volume off) or 'tab' (getDisplayMedia: the person picks a tab
 *     and ticks "Share tab audio"). Records until seconds or stop().
 *     currentTab: true offers this same tab first (a video embedded in the page).
 *     silent: true keeps a shared tab out of the speakers while it is heard, where
 *       canListenSilently(). onStart({ silent }): it can hear now (silent: the browser
 *       really does that); onStop(): just before the tab is let go and can be
 *       heard again, the moment to pause what plays in it.
 *       listener.done: Promise<AudioBuffer>, rejects with Error(reason):
 *         'unsupported' (no way to listen in this browser), 'denied'
 *         (permission refused or picking cancelled), 'no-mic' (no microphone
 *         found), 'busy' (another app is using the microphone), 'no-audio' (a tab shared
 *         without its sound), 'too-short' (stopped before 3 s),
 *         'no-answer' (the browser never answered about the microphone), 'silent' (it
 *         is open but no sound comes): shared/ui/mic-notice.js shows these two
 *       listener.stop()  stop now and keep what was heard
 *       hold: true waits for listener.begin() to start recording; listener.pause()
 *       and resume() leave a part out. Only what is recorded counts as seconds.
 *       listener.cancel()  stop and keep nothing (done rejects 'cancelled')
 *       listener.peak  how loud it is right now, 0..1
 *     Every track (microphone, the shared tab) is stopped when it ends.
 *   canListenToTab()  true where tab sharing with sound is offered (Chrome and
 *     Edge on computers): getDisplayMedia exists and the screen isn't a touch one
 *   canListenSilently()  true where a shared tab can be kept out of the speakers
 */
import { SAMPLE_RATE, MIN_SECONDS, soundLevel, isSilent, parseKey, halfDouble, tempoRange, readBeat, readKey, keyChanges, keyAgreement, openingKey, sameKey, relativeOf, relativeShare } from './analysis-rules.js';
import { mediaErrorReason, systemRefused } from './media-errors.js';
import { askMicrophone, createMicWatch } from './microphone.js';
import { recordingSession } from './audio-session.js';

let worker = null, nextId = 1;
const pending = new Map();

function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('./analysis-worker.js', import.meta.url));
  worker.onmessage = ({ data }) => {
    const p = pending.get(data.id);
    if (!p) return;
    if (data.progress !== undefined) { if (p.onProgress) p.onProgress(data.progress); return; }
    pending.delete(data.id);
    if (data.error) p.reject(new Error(data.error)); else p.resolve(data.result);
  };
  worker.onerror = (e) => { for (const p of pending.values()) p.reject(new Error(e.message || 'worker')); pending.clear(); worker = null; };
  return worker;
}

export async function decodeFile(file, rate = 0) {
  const data = await file.arrayBuffer();
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = rate ? new OfflineAudioContext(1, 1, rate) : new Ctx();
  try {
    return await new Promise((resolve, reject) => {
      const p = ctx.decodeAudioData(data, resolve, () => reject(new Error('decode')));
      if (p && p.catch) p.catch(() => reject(new Error('decode')));
    });
  } finally {
    if (ctx.close) ctx.close().catch(() => {});
  }
}

export async function toMono(buffer) {
  const length = Math.max(1, Math.ceil(buffer.duration * SAMPLE_RATE));
  const off = new OfflineAudioContext(1, length, SAMPLE_RATE);
  const src = off.createBufferSource();
  src.buffer = buffer; src.connect(off.destination); src.start();
  return (await off.startRendering()).getChannelData(0);
}

function measure(samples, options, onProgress) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject, onProgress });
    const copy = samples.slice();
    getWorker().postMessage({ id, samples: copy, ...options }, [copy.buffer]);
  });
}

export async function findBeats(samples) {
  const found = readBeat({ ...await measure(samples, { beats: 'only' }), seconds: samples.length / SAMPLE_RATE });
  return found ? found.beats : [];
}

export async function analyse(samples, { onProgress, chords = false, quick = false } = {}) {
  const seconds = samples.length / SAMPLE_RATE;
  if (seconds < MIN_SECONDS) return { seconds, reason: 'short', beat: null, key: null };
  if (isSilent(soundLevel(samples))) return { seconds, reason: 'silent', beat: null, key: null };
  const raw = await measure(samples, { chords, beats: quick ? 'quick' : 'all' }, onProgress);
  if (onProgress) onProgress(1);
  const found = quick ? null : readBeat({ bpm: raw.bpm, confidence: raw.confidence, beats: raw.beats, seconds });
  const beat = found ? { bpm: raw.bpm, beats: found.beats, ...halfDouble(raw.bpm), range: tempoRange(raw.bpm, raw.intervals) } : null;
  const profiles = raw.profiles.map((p) => ({ key: parseKey(p.key, p.scale), strength: p.strength }));
  const windows = raw.windows.map((w) => ({ time: w.time, key: w.strength >= 0.3 ? parseKey(w.key, w.scale) : null, strength: w.strength }));
  let k = readKey(profiles, windows, raw.notes);
  const start = k && openingKey(windows, k.key);
  if (start) k = { ...k, key: start, alt: sameKey(k.alt, start) ? null : k.alt };
  const key = k ? { ...k, relative: relativeOf(k.key), relativeClose: relativeShare(windows, k.key) >= 0.25, changes: keyChanges(windows, k.key) } : null;
  return { seconds, reason: null, beat, key, ...(quick ? { quickBeats: raw.beats } : {}), ...(raw.chroma ? { chroma: raw.chroma } : {}), measured: { confidence: raw.confidence, strengths: raw.profiles.map((p) => p.strength), agree: k ? keyAgreement(windows, k.key) : null, notes: raw.notes } };
}

export const canListenToTab = () => !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia)
  && !(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

export const canListenSilently = () => canListenToTab() && !!(navigator.mediaDevices.getSupportedConstraints && navigator.mediaDevices.getSupportedConstraints().suppressLocalAudioPlayback);

export function listen(source, { seconds = 30, onLevel, onTime, onStart, onStop, currentTab = false, silent = false, hold = false } = {}) {
  let stream = null, recorder = null, timer = null, ctx = null, trouble = null, cancelled = false, before = 0, since = 0, giveUp = null;
  const chunks = [], watch = createMicWatch();
  // Before asking: Safari refuses the microphone to a page whose session only plays.
  const doneRecording = source === 'mic' ? recordingSession() : () => {};
  let recording = null, peak = 0;
  const time = () => (before + (since ? performance.now() - since : 0)) / 1000;
  const begin = () => { if (recorder && recorder.state === 'inactive' && !since) { recorder.start(1000); since = performance.now(); } };
  const end = () => { if (recorder && recorder.state !== 'inactive') recorder.stop(); else if (giveUp) giveUp(); };
  const stopTracks = () => { if (stream) stream.getTracks().forEach((t) => t.stop()); if (ctx) ctx.close().catch(() => {}); clearInterval(timer); doneRecording(); };
  const done = (async () => {
    const md = navigator.mediaDevices;
    if (!md || (source === 'mic' ? !md.getUserMedia : !md.getDisplayMedia) || typeof MediaRecorder === 'undefined') throw new Error('unsupported');
    try {
      stream = source === 'mic'
        ? await askMicrophone({ echoCancellation: false, noiseSuppression: false, autoGainControl: false })
        : await md.getDisplayMedia({ video: true, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, ...(silent ? { suppressLocalAudioPlayback: true } : {}) }, preferCurrentTab: currentTab, selfBrowserSurface: currentTab ? 'include' : 'exclude', systemAudio: 'include' });
    } catch (e) {
      // The right fix for each: a missing or busy microphone is not a blocked one (shared/media-errors.js).
      stopTracks();
      if (e.reason === 'no-answer') throw new Error('no-answer');
      const reason = mediaErrorReason(e);
      if (reason === 'insecure') throw new Error('unsupported');
      if (reason === 'no-device') throw new Error(source === 'mic' ? 'no-mic' : 'unsupported');
      throw Object.assign(new Error(source === 'mic' && reason === 'busy' ? 'busy' : 'denied'), { system: systemRefused(e) });
    }
    if (cancelled) { stopTracks(); throw new Error('cancelled'); }
    const audio = stream.getAudioTracks();
    if (!audio.length) { stopTracks(); throw new Error('no-audio'); }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    ctx = new Ctx();
    const analyser = ctx.createAnalyser(); analyser.fftSize = 1024;
    ctx.createMediaStreamSource(new MediaStream(audio)).connect(analyser);
    const buf = new Float32Array(analyser.fftSize);
    recorder = new MediaRecorder(new MediaStream(audio));
    recorder.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    const stopped = new Promise((resolve) => { recorder.onstop = giveUp = resolve; });
    // A tab whose sharing is ended from the browser's own bar stops the recording.
    audio[0].addEventListener('ended', end);
    if (!hold) begin();
    if (onStart) onStart({ silent: !!(audio[0].getSettings && audio[0].getSettings().suppressLocalAudioPlayback) });
    timer = setInterval(() => {
      const t = time();
      analyser.getFloatTimeDomainData(buf);
      peak = 0; for (const x of buf) peak = Math.max(peak, Math.abs(x));
      if (onLevel) onLevel(Math.min(1, peak * 1.5));
      if (source === 'tab' && ctx.state !== 'running') ctx.resume().catch(() => {});
      if (source === 'mic') {
        // Open, but silent: say so now instead of after the whole recording.
        const now = performance.now();
        if (ctx.state === 'running') watch.frame(peak, now); else ctx.resume().catch(() => {});
        if (document.visibilityState === 'hidden') watch.rest(now);
        else if (watch.check(now, audio.some((tr) => tr.muted))) { trouble = 'silent'; end(); return; }
      }
      if (onTime && since) onTime(Math.min(seconds, t));
      if (t >= seconds) end();
    }, 100);
    await stopped;
    const heard = time();
    if (onStop) { onStop(); await new Promise((resolve) => { setTimeout(resolve, 250); }); }
    stopTracks();
    if (cancelled) throw new Error('cancelled');
    if (trouble) throw new Error(trouble);
    if (heard < 3) throw new Error('too-short');
    recording = new Blob(chunks, { type: recorder.mimeType || chunks[0]?.type || '' });
    return decodeFile(recording);
  })();
  done.catch(() => {});
  return {
    done,
    get recording() { return recording; },
    get peak() { return peak; },
    begin, stop: end,
    pause() { if (recorder && recorder.state === 'recording') { recorder.pause(); before += performance.now() - since; since = 0; } },
    resume() { if (recorder && recorder.state === 'paused') { recorder.resume(); since = performance.now(); } },
    cancel() { cancelled = true; if (giveUp) end(); else stopTracks(); },
  };
}
