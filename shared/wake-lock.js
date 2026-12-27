/* shared/wake-lock.js: keeps the screen on while a tool plays, listens or sees:
 * nobody touches the phone then, so it would dim and lock.
 *
 *   keepAwake(true)   when the sound, the microphone or the camera runs
 *   keepAwake(false)  when it stops, pauses or fails: never while nothing runs
 *
 * Calling it twice does no harm. The browser drops the lock when the page is
 * hidden or left; it is asked for again when the page comes back, while still
 * wanted. Where the browser can't do it, or refuses, nothing happens.
 */

let lock = null, wanted = false, asking = false;

export async function keepAwake(on) {
  wanted = on;
  try {
    if (on && !lock && !asking && 'wakeLock' in navigator) {
      asking = true;
      const got = await navigator.wakeLock.request('screen').finally(() => { asking = false; });
      // Stopped while the browser was granting it: let the screen sleep after all.
      if (!wanted) { got.release(); return; }
      lock = got;
      got.addEventListener('release', () => { if (lock === got) lock = null; });
    } else if (!on && lock) {
      const old = lock;
      lock = null;
      await old.release();
    }
  } catch { lock = null; }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && wanted) keepAwake(true);
});
