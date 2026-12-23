/* shared/sound.js: the instrument rack. Uses the Tone.js global (14.8.49).
 *
 *   await startAudio()   Tone.start() plus a 20 ms scheduling look-ahead.
 *                        Call it from a user gesture (click, tap, key).
 *   const rack = await createRack({ onSamplesLoading, onSample, wholePiano })
 *     Builds the chain and waits for the piano's first 5 recordings (PIANO_FIRST),
 *     so it can be played at once. The other 12 arrive in the background; until
 *     then a note is played by the nearest recording there is (up to 4 half steps
 *     away instead of 1; 9 for the top C). With wholePiano: true it waits for all 17, which
 *     pianoFreq needs. onSamplesLoading() is called just before that wait (to
 *     show a loading message); onSample(n, of) after each recording it waits
 *     for (1 of 5 … 5 of 5; of 17 with wholePiano).
 *     Meanwhile <html data-piano="loading"> and its --piano-in (0 to 5) let page.css
 *     draw five keys that light up before a tool's loading words (.loading, .piano-keys).
 *     rack.pianoWhole   a promise: true when all 17 are there, false when one
 *                       didn't load (the nearest one goes on playing its notes)
 *     rack.instruments  { piano, epiano, esynth, pad, organ, harp, dreamy }:
 *                       Tone instruments; play with triggerAttack(freqs, time),
 *                       triggerRelease(freqs, time), releaseAll(time).
 *     rack.glideTo(freqs, time)  Dreamy chords that slide into each other
 *                       (Chordigits' Glide): the notes, low to high, each glide
 *                       from the last chord's note in the same place (0.22 s);
 *                       after a silence they start fresh. Up to 6 notes.
 *     rack.releaseGlide(time)    lets the gliding chord fade out
 *     rack.slidePiano(from, to, time, { hold, slide, dur })  a piano chord whose
 *                       notes start at the frequencies `from`, and after `hold`
 *                       seconds glide to `to` (same length) in `slide` seconds;
 *                       let go `dur` seconds after the start (Falls Flat: a note
 *                       sliding into tune). silence() cuts it like any note.
 *     rack.silence()    cuts every sound now, reverb tail included (fades in
 *                       about 25 ms, no click): for moving on to the next
 *                       question, so nothing carries over. releaseAll lets
 *                       notes ring out (the piano 1.2 s, the reverb 2.2 s);
 *                       this doesn't. Sounds scheduled 50 ms or more later
 *                       play normally.
 *     rack.master       the final Tone.Volume (connect recorders to it)
 *     rack.setVolume(percent)  0..125; 0 mutes. Strings are parsed; junk -> 100.
 *     rack.dispose()
 *     If building fails, everything built so far is disposed and the error
 *     is rethrown, so calling createRack again is safe.
 *   pianoFreq(midi, cents = 0)  the frequency to ask the piano for so that it
 *                 sounds `cents` away from equal temperament: the recordings
 *                 themselves are up to 11 cents off (PIANO_DRIFT), which most
 *                 tools can ignore and a game about tuning can't. C2 to C6, and
 *                 only with createRack({ wholePiano: true }): each recording has
 *                 its own error.
 *   INSTRUMENTS   the rack's ids in menu order
 *   LOOK_AHEAD    0.02 (seconds)
 *
 * Chain: instruments -> Reverb -> Compressor -> Limiter -> duck Gain -> master Volume ->
 * speakers. The -3 dB limiter ceiling leaves headroom for the +1.9 dB max
 * master volume (125%), so full volume can never clip the output.
 * The piano is the Salamander Grand Piano (Alexander Holm, CC BY 3.0):
 * credit it in any tool that uses the rack.
 */

export const INSTRUMENTS = ['piano', 'epiano', 'esynth', 'pad', 'organ', 'harp', 'dreamy'];

// The piano's recordings, C2 to C6 every 3 half steps, by MIDI number (17 files, 1.2 MB),
// and the ones it starts with: 9 half steps apart, about 0.35 MB.
const PIANO_URL = new URL('./vendor/salamander/', import.meta.url).href;
const PIANO_NOTES = Array.from({ length: 17 }, (_, i) => 36 + 3 * i);
const PIANO_FIRST = [39, 48, 57, 66, 75];
const pianoFile = (midi) => `${['C', 'Ds', 'Fs', 'A'][(midi % 12) / 3]}${Math.floor(midi / 12) - 1}.mp3`;

// How far each piano recording is from equal temperament, in cents, C2 to C6 every
// 3 half steps: the first three partials of 1.2 s of each, weighted by loudness
// (measured 2026-12-18). A note is played by the nearest recording.
export const PIANO_DRIFT = [-11, -8, -5, -4, -5, -3, -5, 1, 0, 0, -2, 2, 4, 4, 6, 9, 7];
export function pianoFreq(midi, cents = 0) {
  const i = Math.max(0, Math.min(PIANO_DRIFT.length - 1, Math.round((midi - 36) / 3)));
  return 440 * 2 ** ((midi - 69 + (cents - PIANO_DRIFT[i]) / 100) / 12);
}

// Dreamy: a soft wave (the note and four quiet overtones), three copies 1.5
// cents apart, a slow smooth fade-in and a long fade-out, through a soft
// low-pass filter. Our own sound on the idea of Eric Wei's Gesture Synth.
const DREAMY_DB = -12; // as loud as the pad (measured with Tone.Offline: held triad, -14 dB RMS)
const DREAMY = {
  oscillator: { type: 'fatcustom', partials: [1, 0.24, 0.11, 0.045, 0.018], count: 3, spread: 3 },
  envelope: { attack: 0.18, attackCurve: 'sine', decay: 0.1, sustain: 1, release: 0.9 },
};

// Tone's default 100 ms scheduling look-ahead makes gestures feel laggy;
// 20 ms keeps scheduling stable while making pinch->sound near-instant.
export const LOOK_AHEAD = 0.02;

export async function startAudio() {
  await Tone.start();
  Tone.getContext().lookAhead = LOOK_AHEAD;
}

// How much of the piano is here, for the page's styles; null: nothing to wait for.
function pianoSign(p) {
  const root = document.documentElement;
  if (p === null) { delete root.dataset.piano; return; }
  root.dataset.piano = 'loading';
  root.style.setProperty('--piano-in', Math.floor(p * 5));
}

export async function createRack({ onSamplesLoading, onSample = () => {}, wholePiano = false } = {}) {
  let instruments = {};
  let masterVolume = null, limiter = null, compressor = null, reverb = null;
  let padFilter = null, synthFilter = null, organVibrato = null, dreamyFilter = null;
  let glideVoices = [], gliding = [];
  let duck = null, unduck = null;
  const liveSamples = new Set();   // the piano's samples still sounding (Tone forgets them once their stop is scheduled)

  const rack = {
    get instruments() { return instruments; },
    get master() { return masterVolume; },
    glideTo(freqs, time) {
      glideVoices.forEach((v, i) => {
        if (i < freqs.length) {
          if (gliding[i]) v.setNote(freqs[i], time); // slides (portamento)
          else v.triggerAttack(freqs[i], time);       // set at once: its envelope is near silent
          gliding[i] = true;
        } else if (gliding[i]) { v.triggerRelease(time); gliding[i] = false; }
      });
    },
    slidePiano(from, to, time, { hold = 1.2, slide = 0.9, dur = 4 } = {}) {
      const piano = instruments.piano;
      piano.triggerAttack(from, time);
      from.forEach((f, i) => {
        // Tone's Sampler has no pitch bend: turn the speed of the recording it just started.
        const src = (piano._activeSources.get(Math.round(69 + 12 * Math.log2(f / 440))) || []).at(-1);
        if (!src || to[i] === f) return;
        const rate = src.playbackRate;
        rate.setValueAtTime(rate.value, time + hold);
        rate.exponentialRampToValueAtTime(rate.value * to[i] / f, time + hold + slide);
      });
      piano.triggerRelease(from, time + dur);
    },
    silence() {
      if (!duck) return;
      const now = Tone.immediate(), FADE = 0.025;
      const g = duck.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.getValueAtTime(now), now);
      g.linearRampToValueAtTime(0, now + FADE);
      // Samples: stop each with a short fade instead of the piano's long release.
      liveSamples.forEach((src) => { try { src.fadeOut = FADE; src.stop(now); } catch { /* already over */ } });
      liveSamples.clear();
      Object.values(instruments).forEach((inst) => {
        try {
          inst.releaseAll(now);
          // Synth voices: their release can be seconds long, so fade the envelope itself.
          (inst._voices || []).forEach((v) => {
            const sig = v.envelope && v.envelope._sig;
            if (!sig) return;
            v.envelope.cancel(now);
            sig.cancelAndHoldAtTime(now);
            sig.linearRampToValueAtTime(0, now + FADE);
          });
        } catch { /* not playing */ }
      });
      gliding = gliding.map(() => false);
      glideVoices.forEach((v) => { try { v.triggerRelease(now); } catch { /* silent */ } });
      clearTimeout(unduck);
      unduck = setTimeout(() => {
        // A new impulse response empties the reverb, so its tail doesn't come back with the sound.
        try { const c = reverb && reverb._convolver; if (c && c.buffer) c.buffer = c.buffer; } catch { /* keep the tail */ }
        const t = Tone.immediate();
        g.cancelScheduledValues(t);
        g.setValueAtTime(0, t);
        g.linearRampToValueAtTime(1, t + 0.01);
      }, (FADE + 0.015) * 1000);
    },
    releaseGlide(time) {
      glideVoices.forEach((v, i) => { if (gliding[i]) v.triggerRelease(time); gliding[i] = false; });
    },
    setVolume(value) {
      if (!masterVolume) return;
      let pct = parseInt(value, 10);
      if (isNaN(pct)) pct = 100;
      pct = Math.max(0, Math.min(125, pct));
      if (pct === 0) {
        masterVolume.mute = true;
      } else {
        masterVolume.mute = false;
        masterVolume.volume.value = Tone.gainToDb(pct / 100);
      }
    },
    dispose() {
      [...Object.values(instruments), ...glideVoices, padFilter, synthFilter, organVibrato, dreamyFilter, reverb, compressor, limiter, duck, masterVolume].forEach(n => {
        try { if (n) n.dispose(); } catch { /* already disposed */ }
      });
      instruments = {};
      clearTimeout(unduck);
      liveSamples.clear();
      masterVolume = duck = limiter = compressor = reverb = padFilter = synthFilter = organVibrato = dreamyFilter = null;
      glideVoices = []; gliding = [];
    },
  };

  try {
    masterVolume = new Tone.Volume(0).toDestination();
    duck = new Tone.Gain(1).connect(masterVolume);   // silence() fades this
    limiter = new Tone.Limiter(-3).connect(duck);
    compressor = new Tone.Compressor({ threshold: -18, ratio: 3, attack: 0.005, release: 0.25 }).connect(limiter);
    reverb = new Tone.Reverb({ decay: 2.2, preDelay: 0.02, wet: 0.28 }).connect(compressor);

    padFilter = new Tone.Filter(2400, 'lowpass').connect(reverb);
    synthFilter = new Tone.Filter(1700, 'lowpass').connect(reverb);
    dreamyFilter = new Tone.Filter({ frequency: 1200, type: 'lowpass', Q: 0.7 }).connect(reverb);

    instruments = {
      piano: new Tone.Sampler({ urls: {}, release: 1.2 }).connect(reverb),
      // Rhodes-style FM electric piano
      epiano: new Tone.PolySynth(Tone.FMSynth, {
        harmonicity: 3,
        modulationIndex: 12,
        oscillator: { type: 'sine' },
        envelope: { attack: 0.004, decay: 1.4, sustain: 0.35, release: 0.8 },
        modulation: { type: 'sine' },
        modulationEnvelope: { attack: 0.002, decay: 0.35, sustain: 0.05, release: 0.4 }
      }).connect(reverb),
      esynth: new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'fatsawtooth', count: 3, spread: 18 },
        envelope: { attack: 0.015, decay: 0.35, sustain: 0.5, release: 0.7 }
      }).connect(synthFilter),
      pad: new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'fatsine', count: 3, spread: 24 },
        envelope: { attack: 0.5, decay: 0.6, sustain: 0.8, release: 2.4 }
      }).connect(padFilter),
      // Drawbar-style additive organ with gentle vibrato
      organ: new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'custom', partials: [1, 0.7, 0.45, 0.3, 0.15, 0.1] },
        envelope: { attack: 0.04, decay: 0.2, sustain: 0.9, release: 0.35 }
      }).connect(organVibrato = new Tone.Vibrato(5.5, 0.08).connect(reverb)),
      // Plucked FM harp: bell-like attack, no sustain, long shimmering tail
      harp: new Tone.PolySynth(Tone.FMSynth, {
        harmonicity: 2,
        modulationIndex: 5,
        oscillator: { type: 'sine' },
        envelope: { attack: 0.002, decay: 1.8, sustain: 0, release: 1.6 },
        modulation: { type: 'sine' },
        modulationEnvelope: { attack: 0.002, decay: 0.25, sustain: 0, release: 0.2 }
      }).connect(reverb),
      dreamy: new Tone.PolySynth(Tone.Synth, DREAMY).connect(dreamyFilter),
    };
    const piano = instruments.piano, attack = piano.triggerAttack.bind(piano);
    piano.triggerAttack = (notes, time, velocity) => {
      const known = new Set();
      piano._activeSources.forEach((list) => list.forEach((src) => known.add(src)));
      attack(notes, time, velocity);
      piano._activeSources.forEach((list) => list.forEach((src) => { if (!known.has(src)) liveSamples.add(src); }));
      liveSamples.forEach((src) => { if (src._stopTime > 0 && src.now() > src._stopTime + 0.1) liveSamples.delete(src); });
      return piano;
    };
    glideVoices = Array.from({ length: 6 }, () => new Tone.Synth({ ...DREAMY, portamento: 0.22 }).connect(dreamyFilter));
    // Level-match the rack
    instruments.piano.volume.value = -1;
    instruments.epiano.volume.value = -7;
    instruments.esynth.volume.value = -14;
    instruments.pad.volume.value = -9;
    instruments.organ.volume.value = -12;
    instruments.harp.volume.value = -6;
    instruments.dreamy.volume.value = DREAMY_DB;
    glideVoices.forEach((v) => { v.volume.value = DREAMY_DB; });

    if (onSamplesLoading) onSamplesLoading();
    pianoSign(0);
    // A recording joins the piano once it is there: the piano never picks one that isn't.
    const waitedFor = (wholePiano ? PIANO_NOTES : PIANO_FIRST).length;
    let there = 0;
    const record = (midi) => new Promise((done, failed) => {
      const recording = new Tone.ToneAudioBuffer(PIANO_URL + pianoFile(midi), () => {
        if (instruments.piano === piano) piano.add(midi, recording); else recording.dispose();
        if (++there <= waitedFor) { onSample(there, waitedFor); if (!rack.pianoWhole) pianoSign(there / waitedFor); }
        done();
      }, failed);
    });
    // The reverb tail is made while the piano files download, not before them.
    await Promise.all([reverb.ready, ...PIANO_FIRST.map(record)]);
    const rest = Promise.all(PIANO_NOTES.filter((midi) => !PIANO_FIRST.includes(midi)).map(record));
    if (wholePiano) await rest;
    rack.pianoWhole = rest.then(() => true, () => false);
  } catch (err) {
    pianoSign(null);
    rack.dispose();
    throw err;
  }
  pianoSign(null);
  return rack;
}
