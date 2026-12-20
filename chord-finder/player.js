/* chord-finder/player.js: plays the song in one piece or in parts (vocals and
 * instrumental, together), each on or off, in another key if wanted. The key is
 * changed live by Signalsmith Stretch (MIT, shared/vendor/signalsmith-stretch/),
 * loaded the first time it is needed; at the song's own key the sound is untouched.
 *
 *   createSongPlayer() -> player
 *     player.wake()   call it in the tap when play() comes later (a sound still
 *         being made), so the browser allows it
 *     player.setParts([{ id, buffer, voice, whole, limit }])   AudioBuffers of one length;
 *         voice: true keeps a singer's own colour when the key moves. whole:
 *         true is the song itself, heard in place of the others while they are
 *         all on and the key is the song's own. While it plays, the new parts
 *         take over where the old ones were. limit: true for a part by itself
 *         (the music without the voice), which can peak above the song.
 *     await player.play(at)   from at seconds; call it in the tap. False when
 *         it was stopped meanwhile.
 *     player.stop(); player.playing
 *     player.time()           where the song is now, as it is heard
 *     player.setLevel(id, n)  how loud a part is, 0 to 1, at once
 *     await player.setSemitones(n)   the key, up or down; also while it plays
 *     player.clear()          lets the song go
 */
import { keepContext } from '../shared/audio-session.js';

const LEAD = 0.08, FADE = 0.015;

export function createSongPlayer() {
  let ctx = null, out = null, limited = null, parts = [], semitones = 0, run = 0;
  let live = null; // while playing: { from, at (context time), delay, moved }
  const levels = new Map(); // how loud each part is, 1 when not here
  const loud = (id) => levels.get(id) ?? 1;

  function context() {
    if (!ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      ctx = keepContext(new Ctx({ latencyHint: 'playback' }));
      out = ctx.createGain();
      out.connect(ctx.destination);
      // A part by itself, or a song in another key, can peak well above the song
      // (1.8 measured on a loud one): a limiter holds it, and a soft curve takes
      // what is too quick for the limiter. The song itself goes past both, untouched.
      const hold = ctx.createDynamicsCompressor(), soft = ctx.createWaveShaper(), trim = ctx.createGain();
      hold.threshold.value = -1; hold.knee.value = 0; hold.ratio.value = 20; hold.attack.value = 0.001; hold.release.value = 0.12;
      trim.gain.value = 10 ** (-1 * (1 - 1 / 20) * 0.6 / 20); // a compressor turns its sound up by itself by this much
      const STRAIGHT = 0.8, TOP = 4;
      soft.curve = Float32Array.from({ length: 8193 }, (_, i) => {
        const x = (i / 4096 - 1) * TOP, a = Math.abs(x);
        return Math.sign(x) * (a < STRAIGHT ? a : STRAIGHT + (0.98 - STRAIGHT) * Math.tanh((a - STRAIGHT) / (0.98 - STRAIGHT)));
      });
      limited = ctx.createGain();
      const into = ctx.createGain();
      into.gain.value = 1 / TOP;
      limited.connect(hold).connect(trim).connect(into).connect(soft).connect(ctx.destination);
    }
    return ctx;
  }
  async function shifter(part) {
    if (!part.shift) {
      part.shift = import('../shared/vendor/signalsmith-stretch/SignalsmithStretch.mjs').then(async ({ default: Stretch }) => {
        const node = await Stretch(ctx, { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
        node.connect(part.gain);
        return { node, delay: await node.latency() };
      });
      part.shift.catch(() => { part.shift = null; });
    }
    return part.shift;
  }
  const params = (part) => ({ active: true, semitones, tonalityHz: 8000, formantCompensation: !!part.voice });
  const allOn = () => parts.some((p) => p.whole) && !semitones && parts.every((p) => p.whole || loud(p.id) === 1);
  const level = (part) => (part.whole ? (allOn() ? 1 : 0) : allOn() ? 0 : loud(part.id) ** 2); // squared: half way sounds about half as loud

  function silence() {
    for (const part of parts) {
      if (part.source) {
        const s = part.source;
        part.source = null;
        s.onended = () => s.disconnect();
        try { s.stop(ctx.currentTime + FADE * 4); } catch { /* not started */ }
      }
      if (part.gain) { const g = part.gain.gain, now = ctx.currentTime; g.cancelScheduledValues(now); g.setTargetAtTime(0, now, FADE / 2); }
    }
  }
  async function start(at) {
    const my = ++run, moved = semitones !== 0;
    for (const part of parts) {
      if (!part.gain) { part.gain = ctx.createGain(); part.gain.gain.value = 0; } else part.gain.disconnect();
      part.gain.connect(moved || part.limit || (parts.length > 1 && !part.whole) ? limited : out);
    }
    const heard = moved && parts.length > 1 ? parts.filter((p) => !p.whole) : parts;
    const shifts = moved ? await Promise.all(heard.map(shifter)) : [];
    if (my !== run) return false;
    const begin = ctx.currentTime + LEAD, delay = moved ? shifts[0].delay : 0;
    heard.forEach((part, i) => {
      const s = part.source = ctx.createBufferSource();
      s.buffer = part.buffer;
      if (moved) { shifts[i].node.schedule(params(part)); s.connect(shifts[i].node); } else s.connect(part.gain);
      s.start(begin, at);
      // Open just as the new sound arrives, so nothing of the last one is heard.
      const g = part.gain.gain;
      g.setValueAtTime(0, begin + delay - FADE);
      g.linearRampToValueAtTime(level(part), begin + delay);
    });
    live = { from: at, at: begin, delay, moved };
    return true;
  }
  const time = () => (live ? Math.max(live.from, live.from + ctx.currentTime - live.at - live.delay - (ctx.outputLatency || 0)) : 0);
  async function again() {
    if (!live) return;
    const at = time();
    silence();
    await start(at);
  }

  return {
    get playing() { return !!live; },
    time,
    wake() { context(); ctx.resume(); },
    async play(at) {
      context();
      ctx.resume();
      silence();
      live = { from: at, at: Infinity, delay: 0 }; // waiting: time() stays at `at`
      try { return await start(at); } catch (e) { live = null; throw e; }
    },
    stop() { run++; if (ctx) silence(); live = null; },
    setParts(list) {
      const old = parts, at = live ? time() : 0;
      if (ctx) silence();
      parts = list.map((p) => ({ ...p }));
      if (live) start(at);
      setTimeout(() => old.forEach((p) => { if (p.gain) p.gain.disconnect(); if (p.shift) p.shift.then(({ node }) => node.disconnect(), () => {}); }), 300);
    },
    setLevel(id, n) {
      levels.set(id, n);
      for (const part of parts) if (part.source && live) part.gain.gain.setTargetAtTime(level(part), ctx.currentTime, FADE);
    },
    async setSemitones(n) {
      const was = semitones;
      semitones = n;
      if (!live || n === was) return;
      if (n && was && live.moved) { for (const part of parts) if (part.shift) part.shift.then(({ node }) => node.schedule(params(part))); } else await again();
    },
    clear() { this.stop(); this.setParts([]); levels.clear(); semitones = 0; },
  };
}
