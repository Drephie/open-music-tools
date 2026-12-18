/* key-speed-changer/limiter.js: keeps the changed song under full scale.
 * Changing the key moves the waves against each other, so the peaks of a loud
 * song rise well over 1 (1.4 to 1.9 measured), and anything over 1 is chopped
 * off in a file or a loudspeaker: distortion. This turns the sound down around
 * each such peak only, smoothly, from a few milliseconds before it.
 * Used for the file (engine.js) and for Try it (limiter-worklet.js).
 *
 *   createLimiter(channelCount, sampleRate) -> { delay, process(channels, count) }
 *     process: changes `count` samples of each Float32Array in place, the same
 *     gain for every channel. They come out `delay` samples late, never over CEILING.
 *     Sound that stays under CEILING is not changed.
 */
export const CEILING = 0.95;  // a little room: an MP3 rebuilds peaks slightly higher
const AHEAD = 0.005, RELEASE = 0.08;  // seconds

export function createLimiter(C, sampleRate) {
  const L = Math.max(2, Math.round(AHEAD * sampleRate));
  const back = 1 - Math.exp(-1 / (RELEASE * sampleRate));
  const late = Array.from({ length: C }, () => new Float32Array(L));
  const gains = new Float64Array(L).fill(1);
  // The lowest gain needed in the last L samples (a queue of rising values).
  const qAt = new Float64Array(L + 1), qGain = new Float64Array(L + 1);
  let head = 0, size = 0, n = 0, held = 1, sum = L;
  return {
    delay: L - 1,
    process(channels, count) {
      for (let i = 0; i < count; i++, n++) {
        let peak = 0;
        for (let c = 0; c < C; c++) { const a = Math.abs(channels[c][i]); if (a > peak) peak = a; }
        const need = peak > CEILING ? CEILING / peak : 1;
        while (size && qGain[(head + size - 1) % (L + 1)] >= need) size--;
        qAt[(head + size) % (L + 1)] = n; qGain[(head + size) % (L + 1)] = need; size++;
        if (qAt[head] <= n - L) { head = (head + 1) % (L + 1); size--; }
        held = Math.min(qGain[head], held + (1 - held) * back);
        if (held > 0.99999) held = Math.min(qGain[head], 1);
        const slot = n % L, out = (n + 1) % L;
        sum += held - gains[slot]; gains[slot] = held;
        const g = sum / L;
        for (let c = 0; c < C; c++) {
          late[c][slot] = channels[c][i];
          channels[c][i] = late[c][out] * g;
        }
      }
    },
  };
}
