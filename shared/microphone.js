/* shared/microphone.js: asking for the microphone, and noticing one that is open
 * but hears nothing. Safari can open the microphone and then send only silence
 * (another page or app holds it, its microphone sign is off), or never answer at
 * all, and reports no error for either.
 *
 *   stream = await askMicrophone(audio, waits)
 *     getUserMedia({ audio }) that always ends: when the browser hasn't answered
 *     after WAITS.granted ms (the microphone is already allowed) or WAITS.answer
 *     ms (someone may be reading the browser's question) it rejects with the
 *     .reason 'no-answer', and a stream that arrives later is closed. Other
 *     errors come as the browser gives them (shared/media-errors.js reads them).
 *   watch = createMicWatch(waits)   does sound come in? Times in ms.
 *     watch.frame(rms, now)   on every frame of sound
 *     watch.check(now, muted) -> null, or what is wrong: 'muted' (the browser says
 *       so), 'no-frames' (nothing arrives: the AudioContext is asleep, or the
 *       microphone is dead), 'zeros' (exact silence since the start, which no
 *       working microphone in a room gives). Call it every WATCH_MS.
 *     watch.rest(now)   counts from now again (the page was hidden)
 *   watchVoice(track, onLost) -> stop()   for a recording: onLost() once, when the
 *     track ends by itself or stays muted. The recording goes on.
 *
 * Tests: tests/sound-and-mic.html.
 */

export const WATCH_MS = 250;
export const WAITS = { granted: 8000, answer: 20000, muted: 1500, frames: 2500, zeros: 3000 };

export async function askMicrophone(audio, waits) {
  const { granted, answer } = { ...WAITS, ...waits };
  let over = false, timer = 0;
  const asked = navigator.mediaDevices.getUserMedia({ audio });
  asked.then((stream) => { if (over) stream.getTracks().forEach((tr) => tr.stop()); }, () => {});
  const silence = new Promise((_, reject) => {
    const giveUp = () => {
      over = true;
      reject(Object.assign(new Error('Microphone: no-answer'), { reason: 'no-answer' }));
    };
    timer = setTimeout(giveUp, answer);
    const since = Date.now();
    Promise.resolve(navigator.permissions && navigator.permissions.query({ name: 'microphone' })).then((p) => {
      if (over || !timer || !p || p.state !== 'granted') return;
      clearTimeout(timer);
      timer = setTimeout(giveUp, Math.max(0, granted - (Date.now() - since)));
    }).catch(() => { /* not every browser answers about the microphone */ });
  });
  try { return await Promise.race([asked, silence]); } finally { clearTimeout(timer); timer = 0; }
}

export function createMicWatch(waits) {
  const { muted: mutedMs, frames: framesMs, zeros: zerosMs } = { ...WAITS, ...waits };
  let since = null, lastFrame = 0, lastCheck = 0, mutedAt = null, heard = false;
  function rest(now) { since = lastFrame = lastCheck = now; mutedAt = null; }
  return {
    rest,
    frame(rms, now) { lastFrame = now; if (rms > 0) heard = true; },
    check(now, muted = false) {
      // The first look, or the page itself was held up (loading, a sleeping phone).
      if (since === null || now - lastCheck > 1000) { rest(now); return null; }
      lastCheck = now;
      mutedAt = muted ? mutedAt ?? now : null;
      if (muted && now - mutedAt >= mutedMs) return 'muted';
      if (now - lastFrame >= framesMs) return 'no-frames';
      if (!heard && now - since >= zerosMs) return 'zeros';
      return null;
    },
  };
}

export function watchVoice(track, onLost, waits) {
  const { muted: mutedMs } = { ...WAITS, ...waits };
  let mutedFor = 0;
  const stop = () => { clearInterval(timer); track.removeEventListener('ended', lost); };
  const lost = () => { stop(); onLost(); };
  const timer = setInterval(() => {
    mutedFor = track.muted ? mutedFor + WATCH_MS : 0;
    if (mutedFor >= mutedMs || track.readyState === 'ended') lost();
  }, WATCH_MS);
  track.addEventListener('ended', lost);
  return stop;
}
