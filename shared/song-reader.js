/* shared/song-reader.js: from a song's sound to its chords, key and beats, on the
 * device: the one recipe that the Chord Finder and Learn a Song share, so both
 * always say the same. The chords are heard by ./chord-model.js, the key and the
 * beats by ./analysis.js; the rules are in ./chords.js and ./bars.js. Where the
 * models can't be used, the chords come from the simpler reader instead.
 *
 *   await readSongSound(buffer, { signal, onStage, onProgress, onArrived }) -> fields | null
 *     buffer: an AudioBuffer (analysis.js decodeFile). null: signal (an
 *       AbortSignal) stopped it.
 *     onStage('listening' | 'download')   'download' only when the models really
 *       have to be fetched (the browser keeps them), then 'listening' again
 *     onProgress(0..1)   of the stage
 *     onArrived()   the models are here: a good moment to fetch something else
 *     fields: { seconds, key, keys: [{ time, key }], chords, beats, simple (read
 *       without the models), reason: null | 'silent' | 'short' (no chords then) }
 */
import { toMono, analyse, findBeats } from './analysis.js';
import { hearChords, canUseModel } from './chord-model.js';
import { readChords, onBeats, placeKeyChanges } from './chords.js';
import { bestBeats, maybeDouble, steadyBeats } from './bars.js';

export async function readSongSound(buffer, { signal = null, onStage = () => {}, onProgress = () => {}, onArrived = () => {} } = {}) {
  const off = () => !!(signal && signal.aborted);
  const samples = await toMono(buffer);
  if (off()) return null;
  // The models hear the chords while Essentia finds the key and the beats.
  let heard = null, result;
  if (canUseModel()) {
    const stop = new AbortController(), began = performance.now(), pass = () => stop.abort();
    if (signal) signal.addEventListener('abort', pass);
    let arrived = false, shown = false;
    const hearing = hearChords(samples, {
      signal: stop.signal,
      // Only worth a word when it really downloads (the browser keeps the files).
      onDownload: (p) => {
        if (off()) return;
        if (!arrived && performance.now() - began > 400) { if (!shown && p < 1) { shown = true; onStage('download'); } if (shown) onProgress(p); }
        if (p >= 1) { arrived = true; onArrived(); onStage('listening'); }
      },
      onProgress: (p) => { arrived = true; if (!off()) onProgress(p * 0.97); },
    }).catch((e) => { if (!off()) console.warn('chord models:', e.message); return null; });
    onStage('listening');
    try {
      result = await analyse(samples, { quick: true });
      if (result.reason) stop.abort();
    } catch (e) { stop.abort(); throw e; } finally { heard = await hearing; if (signal) signal.removeEventListener('abort', pass); }
    if (off()) return null;
  }
  const simple = !heard && !(result && result.reason);
  if (simple) { onStage('listening'); result = await analyse(samples, { chords: true, onProgress: (p) => { if (!off()) onProgress(p); } }); }
  if (off()) return null;
  const key = result.key ? result.key.key : null, model = (heard && heard.beats) || [];
  // The slow beat finder only has a say when the model may have counted at double speed, or heard no beats.
  let other = result.beat ? result.beat.beats : [];
  if (heard && !result.reason && maybeDouble(model, result.quickBeats)) { other = await findBeats(samples).catch(() => []); if (off()) return null; }
  const found = bestBeats(model, other);
  // The chords as heard help to put the beats on an even pulse; then the chords go on the beats.
  const rough = heard && !result.reason ? heard.chords : [];
  const beats = steadyBeats(found, result.seconds, rough.slice(1).map((c) => c.start));
  const chords = result.reason ? [] : heard ? onBeats(rough, beats)
    : result.chroma ? readChords({ chroma: result.chroma, beats, seconds: result.seconds, key }) : [];
  return {
    seconds: buffer.duration, key, keys: [{ time: 0, key }, ...(key ? placeKeyChanges(result.key.changes, key, chords) : [])],
    chords, beats, simple: simple && !result.reason, reason: result.reason,
  };
}
