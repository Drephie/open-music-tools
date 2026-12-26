/* pitch-training/exercises.js: the exercises, the voice types and the rounds of
 * a warm-up (spec: specs/pitch-training.md). Pure: no DOM, no Web Audio.
 * Tested by tests/pitch-training.html and tests/tools/run-pitch-training-test.js.
 *
 *   EXERCISES  [{ id, kind, parts: [[from, to, beats], …] }] in list order. from
 *     and to are steps of the major scale (1 = the starting note, 8 the octave
 *     above, up to 10; 0 is the 7th just below the starting note); a part with
 *     from ≠ to is a slide. An exercise with half: true counts its parts in half
 *     steps from the starting note (the chromatic scales; top: the step reached).
 *     minor: 'natural' or 'harmonic' (the 7th raised) counts them in that minor scale. kind: 'scale' | 'arpeggio' |
 *     'interval' | 'slide'.
 *     level: 'easy' | 'medium' | 'hard' (the list is grouped by it). A part
 *     [null, null, beats] is a rest.
 *   ALL_EXERCISES  with the drafts too (draft: true): exercises Drephie hasn't tried yet,
 *     in the list only with ?new in the address (NEW), and then nothing is saved
 *   LEVELS  ['easy', 'medium', 'hard']
 *   exerciseById(id)  the exercise, or the five-note scale for an unknown id
 *   digits(ex)        '1 2 3 4 5 4 3 2 1', or '1 ↗ 5 ↘ 1' for a slide: for the list
 *   span(ex)          half steps from its lowest to its highest note
 *   below(ex)         half steps its lowest note lies under the starting note (0 or 1)
 *
 *   VOICES  { soprano: 60, mezzo: 57, alto: 55, tenor: 48, baritone: 45, bass: 41 }
 *           a comfortable starting note (MIDI) for each voice type
 *   SPEEDS  { slow: 60, medium: 80, fast: 100 } beats a minute; one note is one beat
 *   FAR_CHOICES  [3, 5, 7, 12] half steps up before coming back down
 *   LOWEST, HIGHEST  36 and 93: every note sung stays within Do2..La6, where the
 *           pitch engine hears well
 *   startRange(ex, far) -> { min, max }  the starting notes for which every round
 *           stays within LOWEST..HIGHEST
 *   clampStart(midi, ex, far)
 *   roundStarts(start, far) -> [start, start+1, …, start+far, …, start]
 *           (2·far + 1 rounds: up a half step at a time, then back down)
 *
 *   buildRound(ex, start, bpm) -> { parts: [{ m0, m1, t0, t1, i }], beats, seconds }
 *     the pattern on a starting note: MIDI from m0 to m1 (equal for a held note),
 *     times in seconds from its first note
 *   roundPlan(ex, start, bpm, hearing) -> one round's timeline, in seconds from
 *     its start. hearing: 'listen' (the piano plays the pattern, then you sing it
 *     back) or 'along' (headphones: the piano plays while you sing).
 *     { parts, beat, demo, countIn, sing, result, end, sounds }
 *       demo     when the piano plays the pattern (null in 'along')
 *       countIn  the first of COUNT_IN count-in clicks
 *       sing     when the first note is to be sung (the parts' t0 count from here)
 *       result   when the pattern sung ends (plus the LATE allowance, it is scored)
 *       end      the next round starts here (RESULT_BEATS after result)
 *       sounds   [{ time, kind, … }] in time order:
 *                { kind: 'note', midi, dur }  the piano
 *                { kind: 'glide', points: [[time, midi], …], dur }  a soft gliding
 *                    tone that moves straight between the points (slides: a piano
 *                    can't glide; the whole pattern is played by it)
 *                { kind: 'click', level: 'strong' | 'normal' }  a click on every beat
 *                    of the demo, and the count-in (its first one strong)
 *       In 'along' the count-in also sounds the first note on the piano, for two beats.
 *   COUNT_IN = 4, RESULT_BEATS = 4
 *
 *   keyNames(start, solfege, ex) -> 12 names by pitch class: the round's key, major or minor,
 *     spelled as the key spells it (Fa# in Re major), null off the scale
 *   startName(midi, solfege, ex) -> { name, octave }  a starting note as its key spells it
 *     (Reb4, not Do#4: it starts Reb major). Names use ASCII # and b.
 */
import { laneNames } from '../shared/pitch-line.js';
import { keyRootName, spellOnLetter, tonicLetterIdx } from '../shared/theory.js';

const MAJOR = [-1, 0, 2, 4, 5, 7, 9, 11, 12, 14, 16];
const MINOR = { natural: [-2, 0, 2, 3, 5, 7, 8, 10, 12, 14, 15], harmonic: [-1, 0, 2, 3, 5, 7, 8, 11, 12, 14, 15] };
// A chromatic exercise ({ half: true }) counts its parts in half steps from the
// starting note instead of steps of the scale; `top` is the step it reaches.
const offs = (ex, v) => (ex.half ? v : (MINOR[ex.minor] || MAJOR)[v]);
const notes = (ex) => ex.parts.filter((p) => p[0] !== null);
// One beat per step, the last held for two; '-' is a one-beat rest.
const seq = (steps) => steps.map((v, i) => (v === '-' ? [null, null, 1] : [v, v, i === steps.length - 1 ? 2 : 1]));
const chrom = (id, n, top) => {
  const up = Array.from({ length: n + 1 }, (_, i) => i);
  return { id, kind: 'scale', half: true, top, parts: up.concat(up.slice(0, -1).reverse()).map((v, i, a) => [v, v, i === a.length - 1 ? 2 : 1]) };
};

export const ALL_EXERCISES = [
  // easy
  { id: 'repeat', kind: 'scale', parts: seq([1, 1, 1, 1, 1, 1, 1, 1]), level: 'easy' },
  { id: 'steps12', kind: 'scale', parts: seq([1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1]), level: 'easy' },
  { id: 'five', kind: 'scale', parts: [[1, 1, 1], [2, 2, 1], [3, 3, 1], [4, 4, 1], [5, 5, 1], [4, 4, 1], [3, 3, 1], [2, 2, 1], [1, 1, 2]], level: 'easy' },
  { id: 'arp', kind: 'arpeggio', parts: [[1, 1, 1], [3, 3, 1], [5, 5, 1], [3, 3, 1], [1, 1, 2]], level: 'easy' },
  { id: 'third', kind: 'interval', parts: [[1, 1, 2], [3, 3, 2], [1, 1, 2]], level: 'easy' },
  { id: 'fifth', kind: 'interval', parts: [[1, 1, 2], [5, 5, 2], [1, 1, 2]], level: 'easy' },
  { id: 'slide5', kind: 'slide', parts: [[1, 1, 1], [1, 5, 2], [5, 5, 1], [5, 1, 2], [1, 1, 1]], level: 'easy' },
  { ...chrom('chrom3', 4, 3), level: 'easy' },
  { id: 'minorFive', kind: 'scale', minor: 'natural', parts: seq([1, 2, 3, 4, 5, 4, 3, 2, 1]), level: 'easy', draft: true },
  { id: 'minorArp', kind: 'arpeggio', minor: 'natural', parts: seq([1, 3, 5, 3, 1]), level: 'easy', draft: true },
  // medium
  { id: 'groups3', kind: 'scale', parts: seq([1, 2, 3, '-', 1, 2, 3, '-', 1, 2, 3, 2, 1, 0, 1]), level: 'medium' },
  { id: 'scale', kind: 'scale', parts: [1, 2, 3, 4, 5, 6, 7, 8, 7, 6, 5, 4, 3, 2].map((s) => [s, s, 1]).concat([[1, 1, 2]]), level: 'medium' },
  { id: 'thirds', kind: 'scale', parts: [1, 3, 2, 4, 3, 5, 4, 2].map((s) => [s, s, 1]).concat([[1, 1, 2]]), level: 'medium' },
  { id: 'arp8', kind: 'arpeggio', parts: [[1, 1, 1], [3, 3, 1], [5, 5, 1], [8, 8, 1], [5, 5, 1], [3, 3, 1], [1, 1, 2]], level: 'medium' },
  { id: 'arp888', kind: 'arpeggio', parts: [1, 3, 5, 8, 8, 8, 5, 3].map((s) => [s, s, 1]).concat([[1, 1, 2]]), level: 'medium' },
  { id: 'octave', kind: 'interval', parts: [[1, 1, 2], [8, 8, 2], [1, 1, 2]], level: 'medium' },
  { id: 'slide8', kind: 'slide', parts: [[1, 1, 1], [1, 8, 2], [8, 8, 1], [8, 1, 2], [1, 1, 1]], level: 'medium' },
  { ...chrom('chrom5', 7, 5), level: 'medium' },
  { id: 'minorScale', kind: 'scale', minor: 'natural', parts: seq([1, 2, 3, 4, 5, 6, 7, 8, 7, 6, 5, 4, 3, 2, 1]), level: 'medium', draft: true },
  // hard
  { id: 'thirds10', kind: 'scale', parts: [1, 3, 2, 4, 3, 5, 4, 6, 5, 7, 6, 8, 7, 9, 8, 8, 10, 8, 9, 7, 8, 6, 7, 5, 6, 4, 5, 3, 4, 2].map((s) => [s, s, 1]).concat([[1, 1, 2]]), level: 'hard' },
  { id: 'fours', kind: 'scale', parts: [5, 4, 3, 2, 5, 4, 3, 2, 5, 4, 3, 2, 1, 0, 1, 2].map((s) => [s, s, 1]).concat([[1, 1, 2]]), level: 'hard' },
  { ...chrom('chrom8', 12, 8), level: 'hard' },
  { id: 'minorHarm', kind: 'scale', minor: 'harmonic', parts: seq([1, 2, 3, 4, 5, 6, 7, 8, 7, 6, 5, 4, 3, 2, 1]), level: 'hard', draft: true },
];
export const NEW = typeof location !== 'undefined' && new URLSearchParams(location.search).has('new');
export const EXERCISES = ALL_EXERCISES.filter((e) => NEW || !e.draft);

export const LEVELS = ['easy', 'medium', 'hard'];
export const exerciseById = (id) => EXERCISES.find((e) => e.id === id) || EXERCISES.find((e) => e.id === 'five');

export function digits(ex) {
  if (ex.half) return `1 ⋯ ${ex.top} ⋯ 1`;
  if (ex.kind !== 'slide') return ex.parts.map((p) => (p[0] === null ? '-' : p[0])).join(' ');
  const out = [String(ex.parts[0][0])];
  for (const [a, b] of ex.parts) if (a !== b) out.push(b > a ? '↗' : '↘', String(b));
  return out.join(' ');
}

export function span(ex) {
  const all = notes(ex).flatMap(([a, b]) => [offs(ex, a), offs(ex, b)]);
  return Math.max(...all) - Math.min(...all);
}

export function below(ex) {
  return Math.max(0, -Math.min(...notes(ex).flatMap(([a, b]) => [offs(ex, a), offs(ex, b)])));
}

export const VOICES = { soprano: 60, mezzo: 57, alto: 55, tenor: 48, baritone: 45, bass: 41 };
export const SPEEDS = { slow: 60, medium: 80, fast: 100 };
export const FAR_CHOICES = [3, 5, 7, 12];
export const LOWEST = 36, HIGHEST = 93;
export const COUNT_IN = 4, RESULT_BEATS = 4;

export const startRange = (ex, far) => ({ min: LOWEST + below(ex), max: HIGHEST - span(ex) + below(ex) - far });
export function clampStart(midi, ex, far) {
  const { min, max } = startRange(ex, far);
  return Math.max(min, Math.min(max, Math.round(midi)));
}

export function roundStarts(start, far) {
  const up = Array.from({ length: far + 1 }, (_, i) => start + i);
  return up.concat(up.slice(0, -1).reverse());
}

export function buildRound(ex, start, bpm) {
  const beat = 60 / bpm;
  let b = 0;
  const parts = [];
  for (const [from, to, n] of ex.parts) {
    if (from !== null) parts.push({ m0: start + offs(ex, from), m1: start + offs(ex, to), t0: b * beat, t1: (b + n) * beat, i: parts.length });
    b += n;
  }
  return { parts, beats: b, seconds: b * beat };
}

export function roundPlan(ex, start, bpm, hearing = 'listen') {
  const { parts, beats, seconds } = buildRound(ex, start, bpm);
  const beat = 60 / bpm;
  const along = hearing === 'along';
  const demo = along ? null : 0;
  const countIn = along ? 0 : seconds;
  const sing = countIn + COUNT_IN * beat;
  const result = sing + seconds;
  const end = result + RESULT_BEATS * beat;
  const sounds = [];
  const play = (at) => {
    if (ex.kind === 'slide') {
      const points = [[at + parts[0].t0, parts[0].m0], ...parts.map((p) => [at + p.t1, p.m1])];
      sounds.push({ time: at, kind: 'glide', points, dur: seconds });
    } else {
      for (const p of parts) sounds.push({ time: at + p.t0, kind: 'note', midi: p.m0, dur: p.t1 - p.t0 });
    }
  };
  if (!along) {
    play(demo);
    for (let i = 0; i < beats; i++) sounds.push({ time: demo + i * beat, kind: 'click', level: 'normal' });
  } else {
    sounds.push({ time: countIn, kind: 'note', midi: parts[0].m0, dur: 2 * beat });
    play(sing);
  }
  for (let i = 0; i < COUNT_IN; i++) sounds.push({ time: countIn + i * beat, kind: 'click', level: i ? 'normal' : 'strong' });
  sounds.sort((a, b) => a.time - b.time);
  return { parts, beat, demo, countIn, sing, result, end, sounds };
}

const pcOf = (m) => ((m % 12) + 12) % 12;
const modeOf = (ex) => (ex?.minor ? 'min' : 'maj');
export function keyNames(start, solfege, ex = null) {
  const root = pcOf(start), names = laneNames(`${root}_${modeOf(ex)}`, solfege);
  if (ex?.minor === 'harmonic') {   // the raised 7th, on its own letter, in place of the scale's
    names[(root + 10) % 12] = null;
    names[(root + 11) % 12] = spellOnLetter(tonicLetterIdx(root, 'min') + 6, (root + 11) % 12, solfege);
  }
  return names;
}

export function startName(midi, solfege, ex = null) {
  return { name: keyRootName(pcOf(midi), modeOf(ex), solfege), octave: Math.floor(midi / 12) - 1 };
}
