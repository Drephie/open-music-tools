/* shared/video-song.js: which moments of a YouTube video are the song, so
 * that ads, loading and pauses stay out of what is recorded (the Chord Finder and
 * the BPM & Key Finder). followVideo is pure rules, tested by tests/chord-finder.html
 * and jsc; recordSong puts them to work on a listener of shared/analysis.js.
 *
 *   recordSong({ listener, command, id, duration, from, alive, onWait }) -> tell(info)
 *     Call it when the listener can hear (its onStart; made with hold: true): it
 *     starts the video at `from` and records only the song, until it ends or the
 *     listener has its seconds.
 *     command(func, args): sends one to the player; alive(): false once this
 *       listening is over; onWait(on): true while something else than the song plays.
 *     tell(info): pass on everything the player sends, as long as alive().
 *     A player that doesn't say a word for 15 s (it is asked to play again
 *     and again, in case it was still loading): all of it is recorded, from `from`.
 *
 *   followVideo({ id, duration, from }) -> { feed(info, now), phase, at }
 *     id, duration: the video's (0: unknown); from: where the song should start (s)
 *     feed(info, now)  info: what the player just sent ({ playerState, currentTime,
 *       duration, videoData }, any of them) or {} when time has only passed;
 *       now: ms. Gives what to do, or null:
 *       'start'   the song really plays: back to `at`, and record from there
 *       'pause'   something else plays, or nothing: stop recording for now
 *       'resume'  it goes on where it stopped: record again
 *       'again'   the same after an ad: back to `at`, then record again
 *       'end'     the song is over
 *     phase: 'before' (it hasn't started), 'on' or 'away'; at: s in the video
 *
 * The player doesn't say "this is an ad". While one plays, the video's own clock
 * stands still or it isn't "playing", or it tells the ad's length or name instead of
 * the video's: each is enough. Two steps forward of the right clock are the song.
 */
const ENDED = 0, PLAYING = 1, PAUSED = 2, LOADING = 3;
const STILL = 1000; // ms without a step forward: not the song

export function followVideo({ id = '', duration = 0, from = 0 } = {}) {
  let state = -1, pos = null, steps = 0, moved = 0, settling = false, turned = false, ad = false, wrong = false;
  const me = { phase: 'before', at: from, feed };
  function leave(isAd) { me.phase = 'away'; ad = isAd; steps = 0; return 'pause'; }
  function feed(info, now) {
    if (info.playerState !== undefined) state = info.playerState;
    const name = info.videoData && info.videoData.video_id;
    if (name || info.duration) wrong = !!(name && id && name !== id) || !!(info.duration && duration && Math.abs(info.duration - duration) > 2);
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

export function recordSong({ listener, command, id, duration, from, alive, onWait }) {
  const play = () => { command('seekTo', [from, true]); command('playVideo'); };
  const video = followVideo({ id, duration, from });
  const began = performance.now();
  let waiting = false, quiet = began, spoke = false, blind = false, asked = began;
  function tell(info) {
    const now = performance.now();
    if (info.playerState !== undefined || info.currentTime !== undefined) spoke = true;
    if (!spoke && !blind && now - asked > 2000) { asked = now; play(); }
    if (!spoke && !blind && now - began > 15000) { blind = true; onWait(false); listener.begin(); play(); }
    if (blind) { if (info.playerState === ENDED) listener.stop(); return; }
    const todo = video.feed(info, now);
    if (todo === 'start' || todo === 'again') {
      command('pauseVideo'); command('seekTo', [video.at, true]);
      setTimeout(() => {
        if (!alive()) return;
        if (todo === 'start') listener.begin(); else listener.resume();
        command('playVideo');
      }, 350);
    }
    if (todo === 'pause') listener.pause();
    if (todo === 'resume') listener.resume();
    if (todo === 'end') listener.stop();
    if (video.phase === 'on') quiet = now;
    const wait = now - quiet > 1500;
    if (wait !== waiting) { waiting = wait; onWait(wait); }
  }
  const timer = setInterval(() => { if (alive()) tell({}); else clearInterval(timer); }, 250);
  play();
  return tell;
}
