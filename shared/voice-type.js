/* shared/voice-type.js: the voice types, and which one to start with from how
 * someone talks (the Harmony Trainer and Pitch Training). Pure: no DOM, no sound.
 *
 *   VOICE_MIDDLES { soprano: 67, mezzo: 64, alto: 62, tenor: 55, baritone: 52, bass: 48 }
 *                 the middle of each voice type (MIDI: Sol4, Mi4, Re4, Sol3, Mi3, Do3)
 *   VOICE_ORDER   ['bass', 'baritone', 'tenor', 'alto', 'mezzo', 'soprano']
 *   SPEECH_LIFT   7: the comfortable middle of a singing voice sits about this many
 *                 half steps above the pitch it talks at
 *   voiceFromSpeech(midi) -> voice id: the type whose middle is nearest the talking
 *                 pitch (median MIDI) + SPEECH_LIFT; on a tie, the lower one (we never
 *                 ask for the top of a voice)
 */
export const VOICE_MIDDLES = { soprano: 67, mezzo: 64, alto: 62, tenor: 55, baritone: 52, bass: 48 };
export const VOICE_ORDER = ['bass', 'baritone', 'tenor', 'alto', 'mezzo', 'soprano'];
export const SPEECH_LIFT = 7;
export function voiceFromSpeech(midi) {
  const want = midi + SPEECH_LIFT;
  let best = VOICE_ORDER[0];
  for (const v of VOICE_ORDER) if (Math.abs(VOICE_MIDDLES[v] - want) < Math.abs(VOICE_MIDDLES[best] - want) - 1e-9) best = v;
  return best;
}
