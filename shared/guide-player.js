/* shared/guide-player.js: the song guide's clock and its sound (spec: specs/song-guide.md):
 * the song, whole or as voice and instruments, at any speed at the same pitch, with a click
 * on every beat. None of it goes into a recording: it has its own AudioContext, and the
 * recorder takes only the instrument's sound. With everything silent it still keeps the time.
 *
 *   createGuidePlayer({ onEnd }) -> player
 *     player.setSong({ seconds, parts: [{ id, buffer, voice }], beats: [s], strong: [true for the
 *         first of a bar], semitones })   parts: AudioBuffers of one length
 *     player.setParts(parts)   the same song in other parts (the voice has just been taken
 *         out); while it plays they take over where it is
 *     await player.play(at, { clicks = 0 })   call it in the tap. clicks: how many to
 *         count in first, at the song's speed. False when it was stopped meanwhile
 *     player.pause() -> where it stopped; player.playing
 *     player.begins            where it was started: after a count-in the song is heard from there
 *     player.time()            where the song is, as it is heard; while counting in, before `at`
 *     player.setSpeed(n)       0.5 to 1, also while it plays
 *     player.setLevel(id, n)   0 to 1, for each part, and 'click'
 *     player.setQuiet(on, { click = false })   a recording: no song, and the click only when
 *         asked for (in headphones); the time goes on
 *     player.close()           lets the song go
 *   beatAfter(beats, time) -> the number of the first beat at or after a time
 *
 * The speed and the key are changed live by Signalsmith Stretch (MIT), all the parts in one
 * stretcher, so they can't drift apart. At full speed, in its own key, the sound is untouched.
 */
import { keepContext } from './audio-session.js';

const FADE = 0.015, LEAD = 0.12, AHEAD = 0.35, LOOK_MS = 60;

export function beatAfter(beats, time) {
  let lo = 0, hi = beats.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (beats[mid] < time - 1e-6) lo = mid + 1; else hi = mid; }
  return lo;
}

export function createGuidePlayer({ onEnd = () => {} } = {}) {
  let ctx = null, songOut = null, clickOut = null, run = 0, timer = 0, speed = 1, quiet = false, still = false, at = 0;   // still: no click either
 
  let song = { seconds: 0, parts: [], beats: [], strong: [], semitones: 0 };
  let set = null;    // the parts as they sound: { parts: [{ id, gain }], stretch: a Promise, sources, stretched: which of the two is heard }
  let live = null;   // { from: song time, when: context time, clicked: the next beat to click, count }
  const levels = { click: 1 }, loud = (id) => (levels[id] ?? 1) ** 2;   // squared: half way sounds about half as loud
  const clickLevel = () => (still ? 0 : quiet ? 0.5 : loud('click'));   // asked for in a recording: heard, also when it is off for practice

  function context() {
    if (ctx) return ctx;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    ctx = keepContext(new Ctx({ latencyHint: 'interactive' }));
    // A part by itself, or a slowed one, can peak above the song.
    const hold = ctx.createDynamicsCompressor();
    hold.threshold.value = -2; hold.knee.value = 0; hold.ratio.value = 20; hold.attack.value = 0.001; hold.release.value = 0.12;
    songOut = ctx.createGain(); clickOut = ctx.createGain();
    const trim = ctx.createGain();
    trim.gain.value = 10 ** (-2 * (1 - 1 / 20) * 0.6 / 20);   // a compressor turns its sound up by itself by this much
    songOut.connect(hold).connect(trim).connect(ctx.destination);
    clickOut.connect(ctx.destination);
    songOut.gain.value = quiet ? 0 : 1; clickOut.gain.value = clickLevel();
    return ctx;
  }
  const heard = () => ctx.currentTime - (ctx.outputLatency || 0);
  const place = (when) => live.from + (when - live.when) * speed;
  const whenIs = (time) => live.when + (time - live.from) / speed;
  const plain = () => speed === 1 && !song.semitones;

  function build() {
    if (set) return set;
    set = { parts: song.parts.map((p) => { const gain = ctx.createGain(); gain.gain.value = loud(p.id); gain.connect(songOut); return { id: p.id, gain }; }), stretch: null, sources: [], stretched: false };
    return set;
  }
  function drop(old) {
    if (!old) return;
    hush(old);
    setTimeout(() => {
      old.parts.forEach((p) => p.gain.disconnect());
      if (old.stretch) old.stretch.then(({ node, split }) => { node.dropBuffers(); node.disconnect(); split.disconnect(); }, () => {});
    }, 300);
  }
  async function atRate(buffer) {
    if (buffer.sampleRate === ctx.sampleRate) return buffer;
    const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const off = new Off(buffer.numberOfChannels, Math.ceil(buffer.duration * ctx.sampleRate), ctx.sampleRate), s = off.createBufferSource();
    s.buffer = buffer; s.connect(off.destination); s.start();
    return off.startRendering();
  }
  // One stretcher with two channels for each part.
  function stretcher(mine) {
    if (mine.stretch) return mine.stretch;
    const parts = song.parts, channels = parts.length * 2;
    const made = mine.stretch = import('./vendor/signalsmith-stretch/SignalsmithStretch.mjs').then(async ({ default: Stretch }) => {
      const node = await Stretch(ctx, { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [channels] });
      const sound = [];
      for (const p of parts) { const b = await atRate(p.buffer); for (const c of [0, 1]) sound.push(b.getChannelData(Math.min(c, b.numberOfChannels - 1)).slice()); }
      await node.addBuffers(sound, sound.map((c) => c.buffer));
      const split = ctx.createChannelSplitter(channels);
      node.connect(split);
      const gates = mine.parts.map((p, i) => {
        const join = ctx.createChannelMerger(2), gate = ctx.createGain();
        gate.gain.value = 0;
        split.connect(join, i * 2, 0); split.connect(join, i * 2 + 1, 1);
        join.connect(gate).connect(p.gain);
        return gate;
      });
      return { node, split, gates };
    });
    made.catch(() => { if (mine.stretch === made) mine.stretch = null; });
    return made;
  }
  function hush(mine) {
    const now = ctx.currentTime;
    for (const { source, gate } of mine.sources) {
      gate.gain.cancelScheduledValues(now); gate.gain.setTargetAtTime(0, now, FADE / 2);
      source.onended = () => gate.disconnect();
      try { source.stop(now + FADE * 5); } catch { /* not started */ }
    }
    mine.sources = [];
    if (mine.stretch) mine.stretch.then(({ node, gates }) => {
      if (mine === set && live && mine.stretched) return;
      const t = ctx.currentTime;
      gates.forEach((g) => { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, FADE / 2); });
      node.schedule({ active: false, output: t + FADE * 5 });
    }, () => {});
  }

  function click(when, strong) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = strong ? 1500 : 1000;
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(strong ? 0.5 : 0.32, when + 0.002);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.06);
    o.connect(g).connect(clickOut);
    o.start(when); o.stop(when + 0.08);
    const one = { o, g, when };
    clicks.push(one);
    o.onended = () => { g.disconnect(); clicks = clicks.filter((c) => c !== one); };
  }
  let clicks = [];
  // Clicks that are asked for but haven't sounded yet: taken back.
  function dropClicks(from = 0) { for (const c of clicks) if (c.when > from) { try { c.g.disconnect(); c.o.stop(); } catch { /* already */ } } clicks = clicks.filter((c) => c.when <= from); }
  function look() {
    if (!live || live.when === Infinity) return;
    const until = ctx.currentTime + AHEAD;
    while (live.clicked < song.beats.length && whenIs(song.beats[live.clicked]) < until) {
      const when = whenIs(song.beats[live.clicked]);
      if (when > ctx.currentTime) click(when, !!song.strong[live.clicked]);
      live.clicked++;
    }
    if (place(heard()) >= song.seconds) { api.pause(); at = song.seconds; onEnd(); }
  }

  async function play(from = at, { clicks: count = 0 } = {}) {
    const my = ++run;
    context();
    ctx.resume();
    clearInterval(timer);
    if (set) { live = null; hush(set); }
    dropClicks();
    at = Math.max(0, Math.min(from, song.seconds));
    const mine = build(), begin = at;
    live = { from: begin, when: Infinity, clicked: beatAfter(song.beats, begin - 0.02) };
    mine.stretched = !plain();
    let s = null;
    if (mine.stretched && mine.parts.length) { try { s = await stretcher(mine); } catch (e) { if (my === run) live = null; throw e; } }
    if (my !== run) return false;
    // The count-in: as many beats as asked, at the pace of the beats there.
    const b = Math.min(live.clicked, Math.max(0, song.beats.length - 2)), gap = song.beats.length > 1 ? song.beats[b + 1] - song.beats[b] : 0.5;
    const now = ctx.currentTime + LEAD, when = now + count * gap / speed;
    for (let i = 0; i < count; i++) click(now + i * gap / speed, i === 0);
    if (s) {
      const t = ctx.currentTime;
      s.node.schedule({ active: true, input: begin, output: when, rate: speed, semitones: song.semitones, tonalityHz: 8000 });
      s.gates.forEach((g) => { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, FADE / 2); g.gain.setValueAtTime(0, when - FADE); g.gain.linearRampToValueAtTime(1, when); });
    } else {
      mine.sources = song.parts.map((p, i) => {
        const source = ctx.createBufferSource(), gate = ctx.createGain();
        source.buffer = p.buffer;
        source.connect(gate).connect(mine.parts[i].gain);
        gate.gain.setValueAtTime(0, when);
        gate.gain.linearRampToValueAtTime(1, when + FADE);
        source.start(when, begin);
        return { source, gate };
      });
    }
    live.when = when;
    timer = setInterval(look, LOOK_MS);
    look();
    return true;
  }

  const api = {
    play,
    get playing() { return !!live; },
    get begins() { return live ? live.from : at; },
    get context() { return ctx; },
    time: () => (!live ? at : live.when === Infinity ? live.from : Math.min(song.seconds, place(heard()))),
    pause() {
      if (live) at = Math.max(live.when === Infinity ? live.from : 0, Math.min(song.seconds, live.when === Infinity ? live.from : Math.max(live.from, place(heard()))));
      run++; live = null;
      clearInterval(timer);
      if (ctx) { dropClicks(ctx.currentTime); if (set) hush(set); }
      return at;
    },
    seek(time) { at = Math.max(0, Math.min(time, song.seconds)); if (live) return play(at); return Promise.resolve(true); },
    setSpeed(n) {
      if (n === speed) return Promise.resolve(true);
      if (!live) { speed = n; return Promise.resolve(true); }
      const here = Math.max(live.from, api.time());
      speed = n;
      return play(here);
    },
    setLevel(id, n) {
      levels[id] = n;
      if (!ctx) return;
      if (id === 'click') { clickOut.gain.setTargetAtTime(clickLevel(), ctx.currentTime, FADE); return; }
      if (set) for (const p of set.parts) if (p.id === id) p.gain.gain.setTargetAtTime(loud(id), ctx.currentTime, FADE);
    },
    setQuiet(on, { click = false } = {}) {
      quiet = on; still = on && !click;
      if (!ctx) return;
      const now = ctx.currentTime;
      songOut.gain.setTargetAtTime(on ? 0 : 1, now, FADE / 2);
      clickOut.gain.setTargetAtTime(clickLevel(), now, FADE / 2);
    },
    setParts(parts) {
      const was = live, here = was ? api.time() : at, old = set;
      song = { ...song, parts };
      set = null;
      if (was) { live = null; run++; clearInterval(timer); dropClicks(ctx.currentTime); }
      if (ctx) drop(old);
      return was ? play(Math.max(0, here)) : Promise.resolve(true);
    },
    setSong(next) {
      api.pause();
      const old = set;
      set = null; at = 0;
      song = { semitones: 0, beats: [], strong: [], ...next };
      if (ctx) drop(old);
    },
    close() { api.setSong({ seconds: 0, parts: [] }); },
  };
  return api;
}
