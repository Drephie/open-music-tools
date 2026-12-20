/* learn-a-song/practice-player.js: plays the song for practising: slower at the
 * same pitch, a piece of it in a loop, with a bar of clicks first. The speed and
 * the key are changed live by Signalsmith Stretch (MIT,
 * shared/vendor/signalsmith-stretch/), loaded the first time it is needed; at full
 * speed, in its own key and without a loop, the song's sound is untouched.
 *
 *   createPracticePlayer() -> player
 *     player.setSong(buffer | null, semitones = 0)   an AudioBuffer (null lets it go)
 *     await player.play({ at, speed, loop: [from, to] | null, clicks: [s] })
 *         Call it in the tap. clicks: when to click before the song starts, in
 *         the song's seconds before at: [2, 1.5, 1, 0.5] for four clicks, the
 *         first one strong; they follow the speed. False when it was stopped
 *         meanwhile. Rejects when the sound can't start.
 *     player.setSpeed(n)   0.4 to 1; also while it plays
 *     player.time()     where the song is now, as it is heard (in a loop, always
 *         inside it); before the song starts, at minus the time to wait
 *     player.soon(t)    in how many real seconds t will be heard (under 0: past);
 *         in a loop, the next time round when t is behind
 *     player.stop(); player.playing
 *     player.setVolume(n)  0 to 1
 *     player.context   its AudioContext (after the first play)
 */
const FADE = 0.015, LEAD = 0.2;

import { keepContext } from '../shared/audio-session.js';

export function createPracticePlayer() {
  let ctx = null, out = null, buffer = null, semitones = 0, run = 0, volume = 1;
  let stretch = null, plain = null, clicks = null; // { node, gain }; { source, gain }; the clicks' gain
  let live = null; // { at: song time, when: context time it is heard, speed, loop, stretched }

  function context() {
    if (ctx) return ctx;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    ctx = keepContext(new Ctx({ latencyHint: 'playback' }));
    out = ctx.createGain();
    out.gain.value = volume ** 2;
    // A slowed song can peak above the song itself.
    const hold = ctx.createDynamicsCompressor(), trim = ctx.createGain();
    hold.threshold.value = -2; hold.knee.value = 0; hold.ratio.value = 20; hold.attack.value = 0.001; hold.release.value = 0.12;
    trim.gain.value = 10 ** (-2 * (1 - 1 / 20) * 0.6 / 20); // a compressor turns its sound up by itself by this much
    ctx.tame = hold;
    hold.connect(trim).connect(out);
    out.connect(ctx.destination);
    return ctx;
  }
  // One stretcher for each song: it keeps the sound inside, so it can loop.
  function stretcher() {
    if (stretch) return stretch;
    const song = buffer;
    const made = stretch = import('../shared/vendor/signalsmith-stretch/SignalsmithStretch.mjs').then(async ({ default: Stretch }) => {
      // One input, left unconnected: with none, the library's worklet fails while paused.
      const node = await Stretch(ctx, { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
      const own = await atRate(song, ctx.sampleRate), sound = Array.from({ length: Math.min(2, own.numberOfChannels) }, (_, i) => own.getChannelData(i).slice());
      await node.addBuffers(sound, sound.map((c) => c.buffer));
      const gain = ctx.createGain();
      gain.gain.value = 0;
      node.connect(gain).connect(ctx.tame);
      return { node, gain };
    });
    made.catch(() => { if (stretch === made) stretch = null; });
    return made;
  }
  async function atRate(song, rate) {
    if (song.sampleRate === rate) return song;
    const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const off = new Off(song.numberOfChannels, Math.ceil(song.duration * rate), rate), s = off.createBufferSource();
    s.buffer = song; s.connect(off.destination); s.start();
    return off.startRendering();
  }
  const fade = (gain, to, when) => { gain.gain.cancelScheduledValues(when); gain.gain.setTargetAtTime(to, when, FADE / 2); };
  function hush() {
    const now = ctx.currentTime;
    if (plain) { const p = plain; plain = null; fade(p.gain, 0, now); p.source.onended = () => p.gain.disconnect(); try { p.source.stop(now + FADE * 5); } catch { /* not started */ } }
    if (clicks) { const c = clicks; clicks = null; fade(c, 0, now); setTimeout(() => c.disconnect(), 200); }
    if (stretch) stretch.then(({ node, gain }) => { if (live && live.stretched) return; fade(gain, 0, ctx.currentTime); node.schedule({ active: false, output: ctx.currentTime + FADE * 5 }); }, () => {});
  }
  function click(to, when, strong) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = strong ? 1500 : 1000;
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(strong ? 0.5 : 0.32, when + 0.002);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.06);
    o.connect(g).connect(to);
    o.start(when); o.stop(when + 0.08);
  }
  const heardNow = () => ctx.currentTime - (ctx.outputLatency || 0);
  function place(when) {
    let t = live.at + (when - live.when) * live.speed;
    if (live.loop && t >= live.loop[1]) t = live.loop[0] + ((t - live.loop[0]) % (live.loop[1] - live.loop[0]));
    return t;
  }

  async function play({ at = 0, speed = 1, loop = null, clicks: before = [] } = {}) {
    const my = ++run;
    context();
    ctx.resume();
    live = null;
    hush();
    live = { at, when: Infinity, speed, loop, stretched: speed !== 1 || !!semitones || !!loop };
    const s = live.stretched ? await stretcher().catch((e) => { if (my === run) live = null; throw e; }) : null;
    if (my !== run) return false;
    const begin = ctx.currentTime + LEAD, wait = before.length ? Math.max(...before) / speed : 0, when = begin + wait;
    if (before.length) {
      clicks = ctx.createGain();
      clicks.connect(out);
      before.forEach((b, i) => click(clicks, when - b / speed, i === 0));
    }
    if (s) {
      s.node.schedule({ active: true, input: at, output: when, rate: speed, semitones, tonalityHz: 8000, loopStart: loop ? loop[0] : 0, loopEnd: loop ? loop[1] : 0 });
      s.gain.gain.cancelScheduledValues(ctx.currentTime);
      s.gain.gain.setTargetAtTime(0, ctx.currentTime, FADE / 2); // what was playing
      s.gain.gain.setValueAtTime(0, when - FADE);
      s.gain.gain.linearRampToValueAtTime(1, when);
    } else {
      const source = ctx.createBufferSource(), gain = ctx.createGain();
      source.buffer = buffer;
      source.connect(gain).connect(out);
      gain.gain.setValueAtTime(0, when);
      gain.gain.linearRampToValueAtTime(1, when + FADE);
      source.start(when, at);
      plain = { source, gain };
    }
    live.when = when;
    return true;
  }

  return {
    get playing() { return !!live; },
    get context() { return ctx; },
    play,
    time() { return !live ? 0 : live.when === Infinity ? live.at : place(heardNow()); },
    soon(t) {
      if (!live || live.when === Infinity) return Infinity;
      const now = place(heardNow());
      let gap = t - now;
      if (gap < 0 && live.loop && now >= live.loop[0]) gap += live.loop[1] - live.loop[0];
      return gap / live.speed;
    },
    setSpeed(speed) {
      if (!live || speed === live.speed) return Promise.resolve();
      if (live.when === Infinity) { live.speed = speed; return Promise.resolve(); }
      const { loop } = live, soundAsIs = speed === 1 && !loop && !semitones;
      // Still clicking: it begins at once. From the song's own sound to the slowed one and back: the same.
      if (ctx.currentTime < live.when) return play({ at: live.at, speed, loop });
      if (soundAsIs || !live.stretched) return play({ at: place(heardNow()), speed, loop });
      const when = ctx.currentTime + 0.05, from = place(when);
      live = { ...live, at: from, when, speed };
      return stretch.then(({ node }) => { node.schedule({ input: from, output: when, rate: speed }); });
    },
    stop() { run++; live = null; if (ctx) hush(); },
    setVolume(n) { volume = n; if (ctx) out.gain.setTargetAtTime(n ** 2, ctx.currentTime, 0.02); },
    setSong(next, shift = 0) {
      this.stop();
      const old = stretch;
      stretch = null; buffer = next; semitones = shift;
      if (old) old.then(({ node, gain }) => setTimeout(() => { gain.disconnect(); node.dropBuffers(); node.disconnect(); }, 300), () => {});
    },
  };
}
