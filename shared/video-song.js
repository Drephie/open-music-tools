/* shared/video-song.js: which moments of a YouTube video are the song, so
 * that ads, loading and pauses stay out of what is recorded (the Chord Finder and
 * the BPM & Key Finder). followVideo is pure rules, tested by tests/chord-finder.html
 * and jsc; recordSong puts them to work on a listener of shared/analysis.js. The whole
 * way, from the link to the chords: python3 tests/tools/video-test.py
 *
 *   recordSong({ listener, command, id, duration, from, silent, sound, alive, onState }) -> tell(info)
 *     Call it when the listener can hear (its onStart; made with hold: true): it
 *     starts the video at `from` and records only the song, until it ends or the
 *     listener has its seconds.
 *     command(func, args): sends one to the player; alive(): false once this
 *       listening is over.
 *     onState(what): null while the song is recorded; 'away' while something else
 *       than the song plays; 'muted' while the player's own sound is off (nothing
 *       is recorded then); 'quiet' when it plays but no sound arrives for 6 s.
 *     silent: the tab is kept out of the speakers. Nobody hears the player, so a
 *       muted one gets its sound back each time. Otherwise only at the start: later
 *       the person muted it: the video waits there and goes on once it is turned on.
 *     sound: { muted, volume } as the player last told them (it only tells changes)
 *     tell(info): pass on everything the player sends, as long as alive().
 *     Until it plays, the player is asked again and again: what it is asked while it
 *     is still loading is lost ('away'). If its sound arrives and it says nothing for 15 s,
 *     all of it is recorded, from `from`.
 *
 *   followVideo({ id, duration, from }) -> { feed(info, now), phase, at }
 *     id, duration: the video's (0: unknown); from: where the song should start (s)
 *     feed(info, now)  info: what the player just sent ({ playerState, currentTime,
 *       duration, videoData, muted, volume }, any of them) or {} when time has only passed;
 *       now: ms. Gives what to do, or null:
 *       'start'   the song really plays: back to `at`, and record from there
 *       'pause'   something else plays, or nothing: stop recording for now
 *       'resume'  it goes on where it stopped: record again
 *       'again'   the same after an ad: back to `at`, then record again
 *       'end'     the song is over
 *     phase: 'before' (it hasn't started), 'on' or 'away'; at: s in the video
 *     muted: the player's sound is off (muted, or its volume at 0). It then plays
 *       nothing to record, so it counts as away: 'again' once the sound is back
 *
 * The player doesn't say "this is an ad". While one plays, the video's own clock
 * stands still or it isn't "playing", or it tells the ad's length or name instead of
 * the video's: each is enough. Two steps forward of the right clock are the song.
 */
const ENDED = 0, PLAYING = 1, PAUSED = 2, LOADING = 3, READY = 5;
const STILL = 1000; // ms without a step forward: not the song
const QUIET = 6000, HEARD = 0.001; // ms without a sound this loud (0..1), while the song plays

export function followVideo({ id = '', duration = 0, from = 0 } = {}) {
  let state = -1, pos = null, steps = 0, moved = 0, settling = false, turned = false, ad = false, other = false, mute = false, volume = 100, wrong = false;
  const me = { phase: 'before', at: from, muted: false, feed };
  function leave(isAd) { me.phase = 'away'; ad = isAd; steps = 0; return 'pause'; }
  function feed(info, now) {
    if (info.playerState !== undefined) state = info.playerState;
    const name = info.videoData && info.videoData.video_id;
    if (name || info.duration) other = !!(name && id && name !== id) || !!(info.duration && duration && Math.abs(info.duration - duration) > 2);
    if (typeof info.muted === 'boolean') mute = info.muted;
    if (typeof info.volume === 'number') volume = info.volume;
    me.muted = mute || volume === 0;
    wrong = other || me.muted;
    const before = pos;
    if (typeof info.currentTime === 'number') pos = info.currentTime;
    const forward = state === PLAYING && !wrong && before !== null && pos > before && pos - before < 3;
    if (forward) { steps++; moved = now; } else if (typeof info.currentTime === 'number' && state !== PLAYING) steps = 0;
    if (wrong) steps = 0;

    if (me.phase === 'before') {
      if (steps < 2) return null;
      me.phase = 'on'; settling = true; turned = false; moved = now; pos = null;
      return 'start';
    }
    if (me.phase === 'on') {
      if (wrong || state === -1) return leave(true);
      // Going back, it stops first, and then plays again.
      if (settling && state !== PLAYING) turned = true;
      if (forward && settling && turned) settling = false;
      if (forward && !settling) me.at = pos;
      if (settling) { if (now - moved > 4 * STILL) return leave(true); return null; }
      if (state === ENDED || (duration && me.at >= duration - 0.25)) return 'end';
      if (state === PAUSED || state === LOADING) return leave(false);
      return now - moved > STILL ? leave(true) : null;
    }
    if (state === -1 || wrong) ad = true;
    if (state === ENDED && !wrong && duration && me.at >= duration - 3) return 'end';
    if (!ad && state === PLAYING) { me.phase = 'on'; moved = now; return 'resume'; }
    if (steps < 2) return null;
    me.phase = 'on'; settling = true; turned = false; moved = now; pos = null;
    return 'again';
  }
  return me;
}

export function recordSong({ listener, command, id, duration, from, silent = false, sound = {}, alive, onState }) {
  const play = () => { soundOn(); command('seekTo', [from, true]); command('playVideo'); };
  const video = followVideo({ id, duration, from });
  const began = performance.now();
  let state = null, quiet = began, loud = began, spoke = false, blind = false, asked = began, unmuted = began, noVolume = sound.volume === 0, player, held = false;
  video.feed({ muted: sound.muted, volume: sound.volume }, began);
  function soundOn() { command('unMute'); if (noVolume) command('setVolume', [60]); }
  function tellState(is) { if (is !== state) { state = is; onState(is); } }
  function tell(info) {
    const now = performance.now();
    if (info.playerState !== undefined || info.currentTime !== undefined) spoke = true;
    if (info.playerState !== undefined) player = info.playerState;
    // What it was asked before it was ready is lost. -1 may be an advert: no jumping about in it.
    if (!blind && video.phase === 'before' && now - asked > 2000 && (!spoke || player === READY || player === -1)) {
      asked = now;
      if (player === -1) command('playVideo'); else play();
    }
    if (!spoke && !blind && now - began > 15000 && listener.peak > HEARD) { blind = true; tellState(null); listener.begin(); play(); }
    if ((!blind && video.phase !== 'on') || listener.peak > HEARD) loud = now;
    const quietly = now - loud > QUIET ? 'quiet' : null;
    if (blind) { if (info.playerState === ENDED) listener.stop(); tellState(quietly); return; }
    const todo = video.feed(info, now);
    if (typeof info.volume === 'number') noVolume = info.volume === 0;
    if (video.muted && (silent || video.phase === 'before') && now - unmuted > 500) { unmuted = now; soundOn(); }
    if (todo === 'start' || todo === 'again') {
      command('pauseVideo'); command('seekTo', [video.at, true]);
      setTimeout(() => {
        if (!alive()) return;
        if (todo === 'start') listener.begin(); else listener.resume();
        command('playVideo');
      }, 350);
    }
    if (todo === 'pause') { listener.pause(); if (video.muted && !silent) { held = true; command('pauseVideo'); } }
    if (held && !video.muted) { held = false; command('playVideo'); }
    if (todo === 'resume') listener.resume();
    if (todo === 'end') listener.stop();
    if (video.phase === 'on') quiet = now;
    tellState(now - quiet > 1500 ? (video.muted ? 'muted' : 'away') : quietly);
  }
  const timer = setInterval(() => { if (alive()) tell({}); else clearInterval(timer); }, 250);
  play();
  return tell;
}
