/* shared/pitch.js: microphone to note. The detector runs in an AudioWorklet
 * (shared/pitch-worklet.js) on the audio thread; nothing is recorded, kept or
 * uploaded: the sound is analysed as it comes and thrown away.
 *
 *   const listener = await startPitch({ onFrame, onEnd, minFreq, maxFreq, hopMs, waveform, keep, context, source })
 *     Call it from a tap or click (it creates and resumes the AudioContext
 *     before its first await, as iPhones require). Asks for the microphone with
 *     echo cancellation, noise suppression and automatic gain off (they bend
 *     pitch and loudness).
 *     onFrame({ time, freq, clarity, rms })  about every hopMs (default 20 ms):
 *       freq in Hz, 0 when no note is sounding; time in the context's seconds;
 *       clarity 0..1; rms 0..1 (loudness, also during silence and noise). See
 *       shared/pitch-worklet.js createPitchStream.
 *     onEnd(reason)  the microphone stopped by itself. Not called by stop().
 *       'ended'   unplugged, permission taken back, another app took it
 *       'silent'  it was open but nothing came from it (muted by the browser,
 *                 only exact silence, or no sound at all: shared/microphone.js).
 *                 It has then been asked for once more by itself, without help.
 *       Show shared/ui/mic-notice.js for both: its Try again is the tap that
 *       iPhones want for a new start.
 *     minFreq, maxFreq  the range of notes to find (default 40..2000 Hz; the
 *       window, and so the delay before a note shows, is 2.5 periods of minFreq)
 *     waveform  true: also keep the latest WAVEFORM_SIZE samples of the sound,
 *       for drawing it (listener.readWaveform)
 *     keep      seconds (up to KEEP_MAX): also keep that much of the latest
 *       microphone sound in memory, for Listen back (the Harmony Trainer).
 *       Only in this page's memory: never saved or sent; it is overwritten as
 *       new sound comes and gone with listener.stop() or listener.forget().
 *       listener.recall(t0, t1) -> { samples, sampleRate, start } or null: the
 *       sound from t0 to t1 (the context's seconds, as frame times), a copy;
 *       start is the time of its first sample (later than t0 when the memory
 *       begins later)
 *     context  an AudioContext to use instead of a new one (it is not closed by stop)
 *     source   an AudioNode in that context to listen to instead of the
 *              microphone (tests and test signals)
 *     Rejects with an Error whose .reason is one of PITCH_ERRORS:
 *       'insecure'     the page is not https (or localhost): no microphone
 *       'unsupported'  the browser has no microphone access
 *       'denied'       the person or the browser said no
 *       'no-mic'       no microphone found
 *       'busy'         the microphone is in use by another app
 *       'no-answer'    the browser never answered (show the mic notice)
 *       'failed'       anything else
 *     While it listens the page's audio session records (shared/audio-session.js).
 *     waits     shorter waits for the tests (WAITS in shared/microphone.js)
 *     listener.stop()        stops the microphone (the browser's mic sign goes
 *                            off) and closes its own AudioContext
 *     listener.reset()       forgets the room's noise level and the current note
 *     listener.setRange(minFreq, maxFreq)  a new range of notes while listening
 *                            (the Instrument Tuner's instruments), without asking
 *                            for the microphone again; starts afresh like reset()
 *     listener.readWaveform(out)  with waveform: true, fills out (a Float32Array
 *                            of WAVEFORM_SIZE) with the latest sound, oldest first
 *     listener.context, listener.sampleRate, listener.worklet (false = the
 *     ScriptProcessor fallback, for browsers without AudioWorklet),
 *     listener.windowSeconds (for the current range)
 *
 *   createPitchSmoother({ speed = 'calm', holdMs })
 *     What a display shows, from the frames: .push(frame) -> { freq, clarity }
 *     or null when nothing has sounded for holdMs. 'calm': the median of the
 *     last 5 pitched frames, eased with a 70 ms time constant (settles within
 *     a cent in about a quarter of a second); 'quick': the median of 3, 20 ms
 *     (shows vibrato). A jump of more than half a semitone (a new note) is
 *     shown at once. holdMs defaults to 250 (calm) or 150 (quick). .reset()
 *
 *   createSoundMemory({ seconds, sampleRate })  the memory behind `keep`: the
 *     latest `seconds` of sound. .push(samples, time) (time: the context time
 *     of samples[0]; a later push that doesn't follow on starts afresh),
 *     .recall(t0, t1) as above, .clear(). Pure (tested by tests/harmony-trainer.html).
 *   KEEP_MAX = 60
 *
 *   freqToMidi(freq, a4 = 440)  MIDI number with a fraction (A4 = 69)
 *   midiToFreq(midi, a4 = 440)
 *   nearestNote(freq, a4 = 440, prevMidi = null, stickCents = 8)
 *     -> { midi, cents }: the nearest note and how far from it, -50..+50
 *     cents (a cent is 1/100 of a half step). With prevMidi, that note is kept
 *     until the pitch is more than 50 + stickCents cents away, so a pitch on
 *     the border doesn't flicker between two names.
 *
 * Tests: tests/pitch.html (also through the real worklet, rendered offline)
 * and tests/tools/run-pitch-test.js.
 */

import { createPitchStream } from './pitch-worklet.js';
import { mediaErrorReason, systemRefused } from './media-errors.js';
import { askMicrophone, createMicWatch, WATCH_MS } from './microphone.js';
import { keepContext, recordingSession } from './audio-session.js';

export const PITCH_ERRORS = ['insecure', 'unsupported', 'denied', 'no-mic', 'busy', 'no-answer', 'failed'];
export const WAVEFORM_SIZE = 2048;
export const KEEP_MAX = 60;
const MIC = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 };

// --- LISTEN BACK: the latest sound, in memory only ---
export function createSoundMemory({ seconds, sampleRate }) {
  const size = Math.max(1, Math.round(Math.min(KEEP_MAX, seconds) * sampleRate));
  const buf = new Float32Array(size);
  let written = 0, first = NaN;   // samples written since `first` (the time of sample 0)
  function push(samples, time) {
    const expected = first + written / sampleRate;
    if (Number.isNaN(first) || Math.abs(time - expected) > 0.05) { first = time; written = 0; }
    for (let i = 0; i < samples.length; i++) buf[(written + i) % size] = samples[i];
    written += samples.length;
  }
  function recall(t0, t1) {
    if (!written) return null;
    const oldest = Math.max(0, written - size);
    let a = Math.round((t0 - first) * sampleRate), b = Math.round((t1 - first) * sampleRate);
    a = Math.max(a, oldest); b = Math.min(b, written);
    if (b <= a) return null;
    const out = new Float32Array(b - a);
    for (let i = a; i < b; i++) out[i - a] = buf[i % size];
    return { samples: out, sampleRate, start: first + a / sampleRate };
  }
  function clear() { buf.fill(0); written = 0; first = NaN; }
  return { push, recall, clear };
}

const loadedContexts = new WeakSet();

function pitchError(reason, cause) {
  const err = new Error(`Microphone: ${reason}`);
  err.reason = reason;
  err.cause = cause;
  err.system = systemRefused(cause);   // the computer said no, not the browser (micErrorKey in shared/ui/mic-notice.js)
  return err;
}

function micErrorReason(err) {
  if (err && err.reason === 'no-answer') return err.reason;
  const reason = mediaErrorReason(err);   // shared/media-errors.js, the same reading as the camera tools
  return reason === 'no-device' ? 'no-mic' : reason;
}

export async function startPitch({ onFrame, onEnd, minFreq = 40, maxFreq = 2000, hopMs = 20, waveform = false, keep = 0, context, source, forceFallback = false, waits } = {}) {
  if (!source) {
    if (typeof window !== 'undefined' && window.isSecureContext === false) throw pitchError('insecure');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw pitchError('unsupported');
  }
  const ownContext = !context;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (ownContext && !AC) throw pitchError('unsupported');
  const ctx = context || new AC({ latencyHint: 'interactive' });
  // Resume inside the tap, before any await (iPhones need that).
  const isOffline = typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext;
  if (!isOffline && ctx.state === 'suspended') ctx.resume().catch(() => {});

  // Before asking: Safari refuses the microphone to a page whose session only plays.
  const doneRecording = source ? () => {} : recordingSession();
  let stream = null, timer = 0;
  const closeStream = () => { if (stream) stream.getTracks().forEach((tr) => tr.stop()); stream = null; };
  const cleanup = () => {
    clearInterval(timer);
    closeStream();
    doneRecording();
    if (ownContext) ctx.close().catch(() => {});
  };
  try {
    if (!source) {
      if (ownContext) keepContext(ctx);
      stream = await askMicrophone(MIC, waits);
    }
  } catch (err) {
    cleanup();
    throw pitchError(micErrorReason(err), err);
  }

  let node = null, worklet = false, input = null, mute = null, analyser = null, resetDetector = () => {};
  let ended = false;
  const watch = createMicWatch(waits);
  const deliver = (frame) => {
    if (ended) return;
    watch.frame(frame.rms, performance.now());
    if (onFrame) onFrame(frame);
  };
  const memory = keep > 0 ? createSoundMemory({ seconds: keep, sampleRate: ctx.sampleRate }) : null;
  let options = { minFreq, maxFreq, hopMs };
  let setRange = () => {};
  try {
    input = source || ctx.createMediaStreamSource(stream);
    if (ctx.audioWorklet && typeof AudioWorkletNode !== 'undefined' && !forceFallback) {
      try {
        if (!loadedContexts.has(ctx)) {
          await ctx.audioWorklet.addModule(new URL('./pitch-worklet.js', import.meta.url).href);
          loadedContexts.add(ctx);
        }
        node = new AudioWorkletNode(ctx, 'pitch-detector', {
          numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], processorOptions: { ...options, keep: !!memory },
        });
        node.port.onmessage = (e) => {
          if (e.data && e.data.samples) { if (memory && !ended) memory.push(e.data.samples, e.data.time); }
          else deliver(e.data);
        };
        resetDetector = () => node.port.postMessage('reset');
        setRange = () => node.port.postMessage({ range: { minFreq: options.minFreq, maxFreq: options.maxFreq } });
        worklet = true;
      } catch { node = null; }
    }
    // Fallback for browsers without AudioWorklet: the same detector on the main thread.
    if (!node) {
      let base = 0;
      const makeStream = () => createPitchStream({
        ...options, sampleRate: ctx.sampleRate,
        onFrame: (f) => deliver({ time: base + f.time, freq: f.freq, clarity: f.clarity, rms: f.rms }),
      });
      let ps = makeStream();
      setRange = () => { ps = makeStream(); };
      node = ctx.createScriptProcessor(1024, 1, 1);
      // playbackTime is when this block's output would be heard, about two
      // blocks after its input arrived.
      const delay = 2048 / ctx.sampleRate;
      node.onaudioprocess = (e) => {
        base = e.playbackTime - delay - ps.samplesIn / ctx.sampleRate;
        const data = e.inputBuffer.getChannelData(0);
        if (memory) memory.push(data, e.playbackTime - delay);
        ps.push(data);
      };
      resetDetector = () => ps.reset();
    }
    // Nothing is heard: the node feeds a silent gain so the browser keeps it running.
    mute = ctx.createGain();
    mute.gain.value = 0;
    input.connect(node);
    node.connect(mute);
    mute.connect(ctx.destination);
    if (waveform) {
      analyser = ctx.createAnalyser();
      analyser.fftSize = WAVEFORM_SIZE;
      analyser.smoothingTimeConstant = 0;
      input.connect(analyser);
      analyser.connect(mute);
    }
  } catch (err) {
    cleanup();
    throw pitchError('failed', err);
  }

  // --- IS IT REALLY LISTENING? ---
  function giveUp(reason) {
    if (ended) return;
    stop();
    if (onEnd) onEnd(reason);
  }
  function noticeEnd() {
    const mine = stream;
    mine.getAudioTracks().forEach((tr) => tr.addEventListener('ended', () => { if (stream === mine) giveUp('ended'); }));
  }
  // Once for each start, never in a loop: the microphone is closed and asked for again.
  let askedAgain = false, asking = false;
  async function askAgain() {
    askedAgain = asking = true;
    closeStream();
    try {
      const fresh = await askMicrophone(MIC, waits);
      if (ended) { fresh.getTracks().forEach((tr) => tr.stop()); return; }
      stream = fresh;
      input.disconnect();
      input = ctx.createMediaStreamSource(stream);
      input.connect(node);
      if (analyser) input.connect(analyser);
      noticeEnd();
      resetDetector();
      watch.rest(performance.now());
    } catch { giveUp('silent'); }
    asking = false;
  }
  if (stream) {
    noticeEnd();
    timer = setInterval(() => {
      const now = performance.now();
      if (asking) return;
      if (document.visibilityState === 'hidden') { watch.rest(now); return; }
      // Asleep after the microphone opened: a page that listens may wake it without a tap.
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
      if (!watch.check(now, stream.getAudioTracks().some((tr) => tr.muted))) return;
      if (askedAgain) giveUp('silent'); else askAgain();
    }, WATCH_MS);
  }

  function stop() {
    if (ended) return;
    ended = true;
    try {
      if (worklet) node.port.postMessage('stop');
      else node.onaudioprocess = null;
      input.disconnect(node);
      node.disconnect();
      if (analyser) { input.disconnect(analyser); analyser.disconnect(); }
      mute.disconnect();
    } catch { /* already disconnected */ }
    if (memory) memory.clear();
    cleanup();
  }

  return {
    stop,
    recall: (t0, t1) => (memory && !ended ? memory.recall(t0, t1) : null),
    forget: () => { if (memory) memory.clear(); },
    reset: () => resetDetector(),
    setRange(min, max) {
      if (ended) return;
      options = { ...options, minFreq: min, maxFreq: max };
      setRange();
    },
    readWaveform: analyser ? (out) => analyser.getFloatTimeDomainData(out) : undefined,
    context: ctx,
    sampleRate: ctx.sampleRate,
    worklet,
    get windowSeconds() { return createPitchStream({ ...options, sampleRate: ctx.sampleRate, onFrame() {} }).windowSeconds; },
  };
}

// --- WHAT A DISPLAY SHOWS ---
export function createPitchSmoother({ speed = 'calm', holdMs } = {}) {
  const calm = speed !== 'quick';
  const size = calm ? 5 : 3;
  const tau = calm ? 0.07 : 0.02;
  const hold = (holdMs ?? (calm ? 250 : 150)) / 1000;
  const recent = [];
  let value = null, clarity = 0, lastTime = null, lastPitched = -Infinity;

  function push({ time, freq, clarity: c }) {
    const dt = lastTime === null ? 0 : Math.max(0, time - lastTime);
    lastTime = time;
    if (freq > 0) {
      lastPitched = time;
      recent.push(freqToMidi(freq));
      if (recent.length > size) recent.shift();
      const sorted = recent.slice().sort((a, b) => a - b);
      const median = sorted[sorted.length >> 1];
      if (value === null || Math.abs(median - value) > 0.5) value = median;
      else value += (median - value) * (1 - Math.exp(-dt / tau));
      clarity = c;
    } else if (time - lastPitched > hold) {
      value = null;
      recent.length = 0;
    }
    return value === null ? null : { freq: midiToFreq(value), clarity };
  }

  function reset() { value = null; recent.length = 0; lastTime = null; lastPitched = -Infinity; }
  return { push, reset };
}

// --- NOTES ---
export function freqToMidi(freq, a4 = 440) { return 69 + 12 * Math.log2(freq / a4); }
export function midiToFreq(midi, a4 = 440) { return a4 * Math.pow(2, (midi - 69) / 12); }

export function nearestNote(freq, a4 = 440, prevMidi = null, stickCents = 8) {
  const m = freqToMidi(freq, a4);
  let midi = Math.round(m);
  if (prevMidi !== null && Math.abs(m - prevMidi) * 100 <= 50 + stickCents) midi = prevMidi;
  return { midi, cents: (m - midi) * 100 };
}
