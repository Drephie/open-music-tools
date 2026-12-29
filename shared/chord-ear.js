/* shared/chord-ear.js: listens to somebody playing a chord we asked for, through
 * the microphone, and says how it goes (Learn a Song). Nothing is recorded, kept
 * or uploaded: the latest second of sound is looked at and thrown away.
 * The sums are in ./chord-ear-rules.js; the microphone is ./pitch.js's.
 *
 *   const ear = await startChordEar({ onState, onEnd, context, source })
 *     Call it in the tap, with no await before it (phones). Asks for the
 *     microphone; rejects like startPitch, with .reason one of PITCH_ERRORS.
 *     onState(state): about 16 times a second while it waits for a chord:
 *       createChordJudge's { playing, right, heard, missing, extra }, with
 *       level and time. right comes once; then ear waits for the next want().
 *     onEnd(reason): the microphone stopped by itself.
 *     context, source: instead of the microphone (tests), as in startPitch
 *   ear.want([note classes] | null)  the chord to wait for (null: rest). It waits
 *     for new keys to be struck, so a chord still ringing from before is neither
 *     right nor a mistake.
 *   ear.pause(seconds)  deaf for a while: the page itself is playing
 *   ear.stop()
 */
import { startPitch } from './pitch.js';
import { createNoteReader, createChordJudge, createAttack } from './chord-ear-rules.js';

const EVERY = 60;        // ms between two looks

export async function startChordEar({ onState = () => {}, onEnd = () => {}, context, source, onLook = null } = {}) {
  let now = 0, judge = null, wanted = null, struck = null, deafUntil = 0, timer = 0, last = 0;
  const mic = await startPitch({ keep: 2, minFreq: 60, onFrame: (f) => { now = f.time; }, onEnd: (reason) => { clearInterval(timer); onEnd(reason); }, context, source });
  const reader = createNoteReader(mic.sampleRate), seconds = reader.size / mic.sampleRate;
  timer = setInterval(() => {
    if (now === last || now < deafUntil + seconds) return;
    last = now;
    const sound = mic.recall(now - seconds - 0.05, now);
    if (!sound || sound.samples.length < reader.size) return;
    const seen = reader.read(sound.samples.subarray(sound.samples.length - reader.size), judge && wanted);
    if (onLook) onLook({ ...seen, time: now, samples: sound.samples });
    if (!judge) return;
    if (!struck(seen.level)) { onState({ playing: false, right: false, heard: new Array(12).fill(false), missing: [], extra: [], level: seen.level, time: now }); return; }
    const state = judge.next({ time: now, ...seen });
    if (state.right) judge = null;
    onState({ ...state, level: seen.level, time: now });
  }, EVERY);
  return {
    want(notes) { wanted = notes; judge = notes ? createChordJudge(notes) : null; struck = createAttack(); },
    pause(s) { deafUntil = Math.max(deafUntil, now + s); if (judge) { judge.reset(); struck = createAttack(); } },
    stop() { clearInterval(timer); judge = null; mic.stop(); },
    recall: mic.recall, sampleRate: mic.sampleRate, get time() { return now; },
  };
}
