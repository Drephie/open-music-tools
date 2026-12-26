/* harmony-trainer/parts.js: the music of the Harmony Trainer (spec:
 * specs/harmony-trainer.md), made by rule, never composed: a progression of
 * chords in a major key, a melody made from those chords by a pattern (a held
 * note, steps, the scale, arpeggios, runs, leaps), and your part worked out
 * from the melody and the chord by a rule (a 3rd above in the key, moved to
 * the chord's nearest note when it would clash with the chord on a strong
 * beat: Drephie). Pure: no DOM, no Web Audio.
 * Tested by tests/harmony-trainer.html and tests/tools/run-harmony-trainer-test.js.
 *
 * Steps: notes are worked out as steps of the major scale (0 = the key's Do,
 * 1 = Re, 7 = the Do an octave up, -1 = the Si below), then moved to MIDI so
 * your part sits in the middle of your voice.
 *
 * Minor keys (section I) use the same steps: natural minor is the major key's
 * notes with La (step -2, or 5) as home; harmonic minor also raises Sol (step
 * 4) a half step, so its V chord (Mi Sol♯ Si) pulls home. A spec's mode:
 *   MODES  { major: { home: 0 }, minor: { home: -2 }, harmonic: { home: -2, raise: 4 } }
 *   pitchOf(step, transpose, mode) -> MIDI (midiOf, with harmonic's raised Sol)
 *   scaleOf(mode) -> the 7 pitch classes from the major key's Do
 *   ROMAN_MINOR  by degree, as the chords are named in minor (i, iv, v, VI, III, VII;
 *                V in harmonic minor)
 *   Minor PROGS use the major key's degrees: i = 5, iv = 1, v / V = 2, VI = 3,
 *   III = 0, VII = 4.
 *
 *   PROGS        { name: [[degree, beats], …] } the chord progressions (degree 0 = I,
 *                3 = IV, 4 = V, 5 = vi, 1 = ii), from the Jam Machine's lists
 *   ROMAN        ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'] by degree
 *   chordSteps(degree) -> [root, 3rd, 5th] steps (root 0..6)
 *   isChordStep(step, degree)
 *   STRONG       [0, 2]: the strong beats of a 4/4 bar (beats 1 and 3)
 *
 *   An exercise spec: { id, prog, melody: { pat, on, end }, rule, bpm, mode }
 *     mode   'major' (left out), 'minor' or 'harmonic'
 *     prog   a PROGS name or a list of [degree, beats]
 *     melody.pat  'hold' (one note a chord), 'halves', 'neighbor', 'steps',
 *            'arp', 'arp8', 'run', 'leap', 'rootFifth', 'rootFifth4',
 *            'scaleUp', 'scaleDown', 'scale8' (whole-exercise scales),
 *            'echo', 'answer' (backing vocals), or 'voices' (three voices, no melody)
 *     melody.on  for hold/halves/neighbor: 'root' | 'third' | 'fifth' | 'near'
 *     melody.turn for neighbor: 'up' = the note above both times (above, then below, when left out)
 *     melody.end true: the last chord is one held note (an ending)
 *     rule   your part:
 *            { kind: 'interval', by, oct }  by steps from the melody (2 = a 3rd
 *                above, -2 a 3rd below, 4 a 5th, 3 a 4th, 0 unison, 7 an octave),
 *                plus oct octaves (a 6th below = by 2, oct -1); fixed to the
 *                chord's nearest note on strong beats
 *            { kind: 'alt', by: [a, b] }  by a on even chords, b on odd ones
 *            { kind: 'open' }   a 5th above when that is a chord note, else a 4th
 *            { kind: 'hold', dir: 1 | -1, per: 'chord' | 'half' }  one chord note
 *                per chord (or half bar), above (1) or below (-1) every melody
 *                note under it, nearest the last one
 *            { kind: 'voice', part: 0 | 1 | 2 | [per chord…] }  three voices:
 *                bottom, middle, top of the chord, moving as little as possible
 *            { kind: 'echo' }, { kind: 'answer' }  with the H patterns
 *   buildSteps(spec) -> { beats, chords: [{ deg, b0, b1 }], melody: [{ s, b0, b1 }],
 *                         others: [[{ s, b0, b1 }], …], part: [{ s, b0, b1, by }] }
 *     the exercise in steps, times in beats. others: the voices the app plays
 *     besides the melody (three voices: the two you don't sing; else []).
 *
 *   VOICES       { soprano: 67, mezzo: 64, alto: 62, tenor: 55, baritone: 52, bass: 48 }
 *                the middle of each voice type (MIDI: Sol4, Mi4, Re4, Sol3, Mi3, Do3)
 *   VOICE_ORDER  ['bass', 'baritone', 'tenor', 'alto', 'mezzo', 'soprano']
 *   SPEECH_LIFT  7: the comfortable middle of a singing voice sits about this many
 *                half steps above the pitch it talks at
 *   voiceFromSpeech(midi) -> voice id: the voice type whose middle is nearest
 *                the talking pitch (median MIDI) + SPEECH_LIFT; on a tie, the
 *                lower one (we never ask for the top of a voice)
 *   LOWEST, HIGHEST  36 and 93: your part stays within Do2..La6
 *   VIEW_LOW, VIEW_HIGH  33 and 95: everything played stays on the graph
 *   SHIFT_MAX    6: − / + moves an exercise up to 6 half steps either way
 *   baseTranspose(steps, voice) -> half steps that put the part's middle on the voice's middle
 *   shiftRange(spec, voice) -> { min, max }  the − / + shifts that keep everything in range
 *                (when 0 doesn't fit, as for a wide exercise and a bass, the
 *                range starts at the nearest shift that does; buildExercise
 *                holds a shift within it)
 *   buildExercise(spec, { voice, shift }) -> {
 *       spec, key (0..11, the major key's Do), transpose, mode, home (0..11, the
 *       home note: Do, or La in minor), beats, bpm,
 *       chords: [{ deg, roman, b0, b1, notes: [MIDI…] (the pad, close), bass }],
 *       melody: [{ midi, b0, b1 }], others: [[{ midi, b0, b1 }]…],
 *       part:   [{ midi, s, b0, b1, mel: [MIDI under it], melMain, by }] }   (s: its step)
 *     mel: the notes the app plays while it sounds (to find a slide to the
 *     melody); melMain: the melody note it starts with (or null).
 *   midiOf(step, transpose), stepOf(midi, key) -> the nearest scale step (fraction-free)
 *     or null when midi is not in the key
 *   inKey(midi, key, mode)   in the key's scale (harmonic: with Sol♯, without Sol)
 *
 *   roundPlan(ex, { help, hearing, intro }) -> one round's timeline, in seconds from its start
 *     help: 'with' (round 1: your part plays softly with you, shown), 'shown'
 *     (shown only), 'ear' (by ear: shown after the round).
 *     hearing: 'along' (headphones: count-in with your first note, then the
 *     melody and chords while you sing) or 'turns' (a speaker: the melody and
 *     chords first, in round 1 then your part alone, the count-in, then you
 *     sing with nothing beneath).
 *     { beat, demo, partDemo, countIn, sing, result, parts, sounds }
 *   SPEEDS, atSpeed(ex, by)   the same exercise slower or faster (Settings)
 *   hardBars(ex, results) -> { from, to } the two bars where most went wrong, or null
 *   onlyBars(ex, bars)    -> those bars alone, slower, as an exercise
 *       parts   ex.part with t0, t1 in seconds from `sing`
 *       demo, partDemo  when the melody (turns) and your part alone play, or null
 *       sounds  [{ time, kind, midi | notes, dur, level }] in time order; kind:
 *               'melody', 'other' (a third voice), 'part' (yours, soft),
 *               'chord' (notes), 'bass', 'click' (level 'strong' | 'normal'),
 *               'cue' (your first note in the count-in)
 *     intro: null | 'scale' | 'chord' first plays the key (keyIntro) and moves
 *     everything else later by its length
 *   keyIntro(T, { scale, mode }) -> { sounds, length }  the key before the notes:
 *     scale true: its scale up from home to home (Do, or La in minor; 0.3 s a
 *     note), then its home chord
 *     with the root below; false: the chord alone. Sounds kind 'key' (melody,
 *     notes) from 0; length in seconds, a short gap included.
 *   backingPlan(ex) -> sounds for Listen back: the melody, others and chords from 0
 *   COUNT_IN = 4
 */

export const MAJOR = [0, 2, 4, 5, 7, 9, 11];
export const ROMAN = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'];
export const ROMAN_MINOR = ['III', 'iv', 'v', 'VI', 'VII', 'i', 'ii°'];
export const MODES = { major: { home: 0 }, minor: { home: -2 }, harmonic: { home: -2, raise: 4 } };
export const STRONG = [0, 2];
export const COUNT_IN = 4;
const mod = (n, m) => ((n % m) + m) % m;

export const PROGS = {
  I: [[0, 4]],
  I2: [[0, 4], [0, 4]],
  I3: [[0, 4], [0, 4], [0, 4]],
  'I-IV-I': [[0, 4], [3, 4], [0, 4]],
  'I-V-I': [[0, 4], [4, 4], [0, 4]],
  'I-IV-V-I': [[0, 4], [3, 4], [4, 4], [0, 4]],
  'I-V-vi-IV': [[0, 4], [4, 4], [5, 4], [3, 4]],
  'I-vi-IV-V': [[0, 4], [5, 4], [3, 4], [4, 4]],
  'I-IV-I-V': [[0, 4], [3, 4], [0, 4], [4, 4]],
  'vi-IV-I-V': [[5, 4], [3, 4], [0, 4], [4, 4]],
  'I-ii-V-I': [[0, 4], [1, 4], [4, 4], [0, 4]],
  'I-IV-vi-V': [[0, 4], [3, 4], [5, 4], [4, 4]],
  // Two chords a bar (three voices, faster).
  'I-IV-I-V|vi-IV-V-I': [[0, 2], [3, 2], [0, 2], [4, 2], [5, 2], [3, 2], [4, 2], [0, 2]],
  'I-vi-IV-V|I-V-IV-I': [[0, 2], [5, 2], [3, 2], [4, 2], [0, 2], [4, 2], [3, 2], [0, 2]],
  // Echoes and answers: each chord for two bars (the phrase and its gap).
  'I-I-IV-IV': [[0, 4], [0, 4], [3, 4], [3, 4]],
  'I-I-V-V': [[0, 4], [0, 4], [4, 4], [4, 4]],
  'vi-vi-IV-IV': [[5, 4], [5, 4], [3, 4], [3, 4]],
  // Minor (section I), in the major key's degrees: i = 5, iv = 1, v / V = 2, VI = 3, III = 0, VII = 4.
  'i-iv-v-i': [[5, 4], [1, 4], [2, 4], [5, 4]],
  'i-iv-V-i': [[5, 4], [1, 4], [2, 4], [5, 4]],
  'i-VI-III-VII': [[5, 4], [3, 4], [0, 4], [4, 4]],
  'i-VI-iv-V': [[5, 4], [3, 4], [1, 4], [2, 4]],
  'i-VI-VII-i': [[5, 4], [3, 4], [4, 4], [5, 4]],
};

export const chordSteps = (deg) => [deg, deg + 2, deg + 4];
export const isChordStep = (s, deg) => [0, 2, 4].includes(mod(s - deg, 7));

// --- THE MELODY ---
// The chord note of a kind (root, third, fifth) nearest a step, in any octave,
// pulled a little toward the melody's middle (Mi) so it never wanders off.
function member(deg, on, near, center = 2) {
  const offs = on === 'root' ? [0] : on === 'third' ? [2] : on === 'fifth' ? [4] : on === 'rest' ? [0, 2] : [0, 2, 4];
  const cost = (s) => Math.abs(s - near) + 0.5 * Math.abs(s - center);
  let best = null;
  for (const o of offs) {
    for (let k = -2; k <= 2; k++) {
      const s = deg + o + 7 * k;
      if (best === null || cost(s) < cost(best) - 1e-9 || (Math.abs(cost(s) - cost(best)) <= 1e-9 && s < best)) best = s;
    }
  }
  return best;
}

// One chord's melody notes, times from the chord's start (beats). center keeps
// the melody from wandering away: patterns go up when below it, down when above.
function segment(pat, on, deg, beats, prev, center, turn) {
  const q = (list, len = 1) => list.map((s, i) => ({ s, b0: i * len, b1: (i + 1) * len }));
  switch (pat) {
    case 'hold': return [{ s: member(deg, on || 'near', prev, center), b0: 0, b1: beats }];
    case 'halves': {
      const c = member(deg, on || 'near', prev, center);
      const up = c <= center;
      const tones = [-7, -5, -3, 0, 2, 4, 7, 9, 11].map((o) => deg + o).filter((s) => isChordStep(s, deg) && s !== c);
      const c2 = tones.filter((s) => (up ? s > c : s < c)).sort((a, b) => Math.abs(a - c) - Math.abs(b - c))[0];
      return [{ s: c, b0: 0, b1: beats / 2 }, { s: on === 'root' ? c : c2, b0: beats / 2, b1: beats }];
    }
    case 'neighbor': {
      const c = member(deg, on || 'near', prev, center);
      return q([c, c + 1, c, turn === 'up' ? c + 1 : c - 1]);
    }
    case 'steps': {
      // Up from the root or the 3rd, down from the 5th or the 3rd: the 3rd note is a chord note too.
      const c = member(deg, 'near', prev, center);
      const role = mod(c - deg, 7);
      const up = role === 0 || (role === 2 && c <= center);
      const d = up ? 1 : -1;
      return q([c, c + d, c + 2 * d, c + d]);
    }
    case 'arp': {
      const r = member(deg, 'root', prev, center), f = member(deg, 'fifth', prev, center);
      return Math.abs(r - prev) <= Math.abs(f - prev) && r <= center + 1 ? q([r, r + 2, r + 4, r + 2]) : q([f, f - 2, f - 4, f - 2]);
    }
    case 'arp8': {
      const r = member(deg, 'root', prev - 1, center);
      return q([r, r + 2, r + 4, r + 7, r + 4, r + 2, r, r + 2], 0.5);
    }
    case 'run': {
      const r = member(deg, 'root', prev - 1, center);
      return q([r, r + 1, r + 2, r + 3, r + 4, r + 3, r + 2, r + 1], 0.5);
    }
    case 'leap': {
      const r = member(deg, 'root', prev - 2, center);
      return q([r, r + 4, r + 2, r + 7]);
    }
    case 'rootFifth': {
      const r = member(deg, 'root', prev, center);
      return [{ s: r, b0: 0, b1: beats / 2 }, { s: r + 4, b0: beats / 2, b1: beats }];
    }
    case 'rootFifth4': {
      const r = member(deg, 'root', prev - 2, center);
      return q([r, r + 4, r + 7, r + 4]);
    }
    default: throw new Error(`unknown pattern ${pat}`);
  }
}

// Whole-exercise scales over the I chord (and IV for scale8): strong beats on chord notes.
const SCALES = {
  scaleUp: { prog: [[0, 12]], notes: [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [3, 1], [2, 1], [1, 1], [0, 4]] },
  scaleDown: { prog: [[0, 12]], notes: [[4, 1], [3, 1], [2, 1], [1, 1], [0, 1], [1, 1], [2, 1], [3, 1], [4, 4]] },
  scale8: { prog: [[0, 4], [3, 4], [0, 4]], notes: [0, 1, 2, 3, 4, 5, 6, 7, 7, 6, 5, 4, 3, 2, 1, 0].map((s) => [s, 0.5]).concat([[0, 4]]) },
};

const progOf = (spec) => (SCALES[spec.melody.pat] ? SCALES[spec.melody.pat].prog : typeof spec.prog === 'string' ? PROGS[spec.prog] : spec.prog);

function chordsOf(prog) {
  let b = 0;
  return prog.map(([deg, n]) => { const c = { deg, b0: b, b1: b + n }; b += n; return c; });
}

export const chordAt = (chords, b) => chords.find((c) => b >= c.b0 - 1e-9 && b < c.b1 - 1e-9) || chords[chords.length - 1];
export const isStrong = (b) => Number.isInteger(b) && STRONG.includes(mod(b, 4));
// The strong beats a note sounds on.
export function strongBeatsOf(n) {
  const out = [];
  for (let b = Math.ceil(n.b0 - 1e-9); b < n.b1 - 1e-9; b++) if (isStrong(b)) out.push(b);
  return out;
}

function makeMelody(spec, chords) {
  const { pat, on, end } = spec.melody;
  if (SCALES[pat]) {
    let b = 0;
    return SCALES[pat].notes.map(([s, n]) => { const x = { s, b0: b, b1: b + n }; b += n; return x; });
  }
  const home = MODES[spec.mode || 'major'].home, center = home + 2;
  let prev = on === 'root' ? home : on === 'fifth' ? home + 4 : center;
  const out = [];
  chords.forEach((c, i) => {
    const last = end && i === chords.length - 1;
    // An ending rests on the chord's root or 3rd (a 5th sounds unfinished).
    const notes = segment(last ? 'hold' : pat, last ? (on === 'fifth' || on === 'root' ? on : 'rest') : on, c.deg, c.b1 - c.b0, prev, center, spec.melody.turn);
    for (const n of notes) out.push({ s: n.s, b0: c.b0 + n.b0, b1: c.b0 + n.b1 });
    prev = out[out.length - 1].s;
  });
  return out;
}

// --- YOUR PART ---
// The chord's note nearest an ideal step, never on the melody's own note and on
// the rule's side of it (above for a part above); ties go the rule's way.
export function fixToChord(ideal, deg, mel, dir) {
  const pick = (strict) => {
    let best = null;
    for (let s = ideal - 4; s <= ideal + 4; s++) {
      if (!isChordStep(s, deg)) continue;
      if (strict && mel !== null && mel !== undefined) {
        if (mod(s - mel, 7) === 0 && dir !== 0) continue;
        if (dir > 0 && s <= mel) continue;
        if (dir < 0 && s >= mel) continue;
      }
      const d = Math.abs(s - ideal), bd = best === null ? Infinity : Math.abs(best - ideal);
      if (d < bd || (d === bd && (dir >= 0 ? s > best : s < best))) best = s;
    }
    return best;
  };
  return pick(true) ?? pick(false);
}

function partByInterval(melody, chords, byOf) {
  return melody.map((n, i) => {
    const by = byOf(n, i);
    let s = n.s + by;
    const dir = Math.sign(by);
    for (const b of strongBeatsOf(n)) {
      const c = chordAt(chords, b);
      if (!isChordStep(s, c.deg)) s = fixToChord(n.s + by, c.deg, n.s, dir);
    }
    return { s, b0: n.b0, b1: n.b1, by };
  });
}

// One chord note per span, beyond every melody note in it, nearest the last one.
function partHold(melody, chords, dir, per) {
  const spans = [];
  for (const c of chords) {
    if (per === 'half' && c.b1 - c.b0 >= 4) spans.push({ deg: c.deg, b0: c.b0, b1: c.b0 + (c.b1 - c.b0) / 2 }, { deg: c.deg, b0: c.b0 + (c.b1 - c.b0) / 2, b1: c.b1 });
    else spans.push({ deg: c.deg, b0: c.b0, b1: c.b1 });
  }
  let prev = null;
  return spans.map((sp) => {
    const notes = melody.filter((n) => n.b0 < sp.b1 - 1e-9 && n.b1 > sp.b0 + 1e-9), under = notes.map((n) => n.s);
    const edge = dir > 0 ? Math.max(...under) : Math.min(...under);
    // Never the same note as the melody on a strong beat (in any octave).
    const strong = notes.filter((n) => strongBeatsOf(n).length).map((n) => mod(n.s, 7));
    const target = prev === null ? under[0] + 2 * dir : prev;
    let best = null;
    for (let k = 1; k <= 7; k++) {
      const s = edge + k * dir;
      if (!isChordStep(s, sp.deg) || mod(s - edge, 7) === 0 || strong.includes(mod(s, 7))) continue;
      if (best === null || Math.abs(s - target) < Math.abs(best - target)) best = s;
    }
    prev = best;
    return { s: best, b0: sp.b0, b1: sp.b1, by: null };
  });
}

// Three voices: close chords, each nearest the one before.
function voicings(chords) {
  let prev = [0, 2, 4];
  return chords.map((c) => {
    let best = null, bestD = Infinity;
    for (let base = c.deg - 7; base <= c.deg + 7; base++) {
      if (!isChordStep(base, c.deg)) continue;
      const v = [base];
      while (v.length < 3) { let s = v[v.length - 1] + 1; while (!isChordStep(s, c.deg)) s++; v.push(s); }
      if (v[0] < -3 || v[0] > 4) continue;
      const d = v.reduce((sum, s, i) => sum + Math.abs(s - prev[i]), 0);
      if (d < bestD) { bestD = d; best = v; }
    }
    prev = best;
    return best;
  });
}

// Backing vocals. Echo: the melody sings a phrase, then you sing its last three
// notes back a 3rd below in the gap. Answer: the melody calls, then holds its
// last note while you answer with the call a 3rd below.
function backing(kind, chords) {
  const melody = [], part = [];
  let prev = 2;
  for (let i = 0; i < chords.length; i += 2) {
    const c = chords[i], gap = chords[i + 1] || c;
    const call = segment('arp', null, c.deg, 4, prev, 2).map((n) => ({ s: n.s, b0: c.b0 + n.b0, b1: c.b0 + n.b1 }));
    melody.push(...call);
    prev = call[call.length - 1].s;
    const src = kind === 'echo' ? call.slice(1).map((n, k) => ({ s: n.s, len: k === 2 ? 2 : 1 })) : call.map((n) => ({ s: n.s, len: 1 }));
    if (kind === 'answer') melody.push({ s: prev, b0: gap.b0, b1: gap.b1 });
    let b = gap.b0;
    for (const { s: ms, len } of src) {
      const n = { s: ms - 2, b0: b, b1: b + len, by: -2 };
      const held = kind === 'answer' ? prev : null;
      for (const sb of strongBeatsOf(n)) {
        const ch = chordAt(chords, sb);
        if (!isChordStep(n.s, ch.deg) || (held !== null && mod(n.s - held, 7) === 0)) n.s = fixToChord(ms - 2, ch.deg, held ?? ms, -1);
      }
      if (held !== null && n.s >= held) n.s -= 7;
      part.push(n);
      b += len;
    }
  }
  return { melody, part };
}

export function buildSteps(spec) {
  const chords = chordsOf(progOf(spec));
  const beats = chords[chords.length - 1].b1;
  const r = spec.rule;
  if (spec.melody.pat === 'voices') {
    const vs = voicings(chords);
    const partOf = (i) => (Array.isArray(r.part) ? r.part[i % r.part.length] : r.part);
    const part = chords.map((c, i) => ({ s: vs[i][partOf(i)], b0: c.b0, b1: c.b1, by: null }));
    const others = [0, 1].map((k) => chords.map((c, i) => {
      const rest = [0, 1, 2].filter((j) => j !== partOf(i));
      return { s: vs[i][rest[k]], b0: c.b0, b1: c.b1 };
    }));
    return { beats, chords, melody: [], others, part, mode: spec.mode || 'major' };
  }
  if (r.kind === 'echo' || r.kind === 'answer') {
    const { melody, part } = backing(r.kind, chords);
    return { beats, chords, melody, others: [], part, mode: spec.mode || 'major' };
  }
  const melody = makeMelody(spec, chords);
  let part;
  if (r.kind === 'interval') part = partByInterval(melody, chords, () => r.by + 7 * (r.oct || 0));
  else if (r.kind === 'alt') part = partByInterval(melody, chords, (n) => r.by[chords.indexOf(chordAt(chords, n.b0)) % r.by.length]);
  else if (r.kind === 'open') part = partByInterval(melody, chords, (n) => (isChordStep(n.s + 4, chordAt(chords, n.b0).deg) ? 4 : 3));
  else if (r.kind === 'hold') part = partHold(melody, chords, r.dir, r.per);
  else throw new Error(`unknown rule ${r.kind}`);
  return { beats, chords, melody, others: [], part, mode: spec.mode || 'major' };
}

// --- VOICE TYPES AND KEYS ---
export const VOICES = { soprano: 67, mezzo: 64, alto: 62, tenor: 55, baritone: 52, bass: 48 };
export const VOICE_ORDER = ['bass', 'baritone', 'tenor', 'alto', 'mezzo', 'soprano'];
export const SPEECH_LIFT = 7;
export function voiceFromSpeech(midi) {
  const want = midi + SPEECH_LIFT;
  let best = VOICE_ORDER[0];
  for (const v of VOICE_ORDER) if (Math.abs(VOICES[v] - want) < Math.abs(VOICES[best] - want) - 1e-9) best = v;
  return best;
}
export const LOWEST = 36, HIGHEST = 93, VIEW_LOW = 33, VIEW_HIGH = 95, SHIFT_MAX = 6;

export const midiOf = (s, transpose) => 60 + MAJOR[mod(s, 7)] + 12 * Math.floor(s / 7) + transpose;
export const pitchOf = (s, transpose, mode = 'major') => midiOf(s, transpose) + (MODES[mode].raise === mod(s, 7) ? 1 : 0);
export const scaleOf = (mode = 'major') => MAJOR.map((pc, i) => pc + (MODES[mode].raise === i ? 1 : 0));
export const inKey = (midi, key, mode = 'major') => scaleOf(mode).includes(mod(Math.round(midi) - key, 12));
export function stepOf(midi, key) {
  const m = Math.round(midi) - key - 60, i = MAJOR.indexOf(mod(m, 12));
  return i < 0 ? null : i + 7 * Math.floor(m / 12);
}

export function baseTranspose(steps, voice) {
  const ms = steps.part.map((n) => pitchOf(n.s, 0, steps.mode));
  return Math.round(VOICES[voice] - (Math.min(...ms) + Math.max(...ms)) / 2);
}

function extent(steps, T) {
  const part = steps.part.map((n) => pitchOf(n.s, T, steps.mode));
  const all = [...steps.melody, ...steps.others.flat()].map((n) => pitchOf(n.s, T, steps.mode));
  return { pLo: Math.min(...part), pHi: Math.max(...part), lo: Math.min(...part, ...all), hi: Math.max(...part, ...all) };
}

// The shifts within ±SHIFT_MAX that keep everything in range. When the
// voice's own place doesn't fit (a wide exercise for a bass), the nearest
// place that does.
export function shiftRange(spec, voice) {
  const steps = buildSteps(spec), T = baseTranspose(steps, voice);
  const ok = (k) => { const e = extent(steps, T + k); return e.pLo >= LOWEST && e.pHi <= HIGHEST && e.lo >= VIEW_LOW && e.hi <= VIEW_HIGH; };
  let at = 0;
  for (let d = 0; d <= 24 && !ok(at); d++) at = ok(d) ? d : ok(-d) ? -d : at;
  let min = at, max = at;
  while (min > at - SHIFT_MAX && ok(min - 1)) min--;
  while (max < at + SHIFT_MAX && ok(max + 1)) max++;
  return { min, max };
}

// The chords underneath: close, in the octave below the lowest note sung or
// played (not lower than Mi2), and the root lower still.
function padNotes(deg, T, floor, mode) {
  const pcs = chordSteps(deg).map((s) => mod(pitchOf(s, T, mode), 12));
  const top = Math.max(52, floor - 1);
  const notes = [];
  for (let m = top; notes.length < 3 && m > top - 12; m--) if (pcs.includes(mod(m, 12))) notes.unshift(m);
  let bass = notes[0] - 1;
  while (mod(bass, 12) !== pcs[0]) bass--;
  if (bass > 52) bass -= 12;
  return { notes, bass };
}

export function buildExercise(spec, { voice = 'soprano', shift = 0 } = {}) {
  const steps = buildSteps(spec);
  const range = shiftRange(spec, voice);
  const k = Math.max(range.min, Math.min(range.max, Math.round(shift) || 0));
  const T = baseTranspose(steps, voice) + k;
  const key = mod(T, 12), mode = steps.mode, minor = mode !== 'major';
  const mm = (n) => ({ midi: pitchOf(n.s, T, mode), b0: n.b0, b1: n.b1 });
  const melody = steps.melody.map(mm);
  const others = steps.others.map((line) => line.map(mm));
  const played = [...melody, ...others.flat()];
  const floor = Math.min(...steps.part.map((n) => pitchOf(n.s, T, mode)), ...played.map((n) => n.midi));
  const roman = (deg) => (!minor ? ROMAN[deg] : mode === 'harmonic' && deg === 2 ? 'V' : ROMAN_MINOR[deg]);
  const chords = steps.chords.map((c) => ({ deg: c.deg, roman: roman(c.deg), b0: c.b0, b1: c.b1, ...padNotes(c.deg, T, floor, mode) }));
  const part = steps.part.map((n) => {
    const under = played.filter((p) => p.b0 < n.b1 - 1e-9 && p.b1 > n.b0 + 1e-9);
    const main = melody.find((p) => p.b0 <= n.b0 + 1e-9 && p.b1 > n.b0 + 1e-9);
    return { midi: pitchOf(n.s, T, mode), s: n.s, b0: n.b0, b1: n.b1, by: n.by, mel: [...new Set(under.map((p) => p.midi))], melMain: main ? main.midi : null };
  });
  return { spec, key, transpose: T, mode, home: mod(pitchOf(MODES[mode].home, T, mode), 12), shift: k, beats: steps.beats, bpm: spec.bpm, chords, melody, others, part };
}

// --- A ROUND ---
function backingSounds(ex, at, beat, out) {
  for (const n of ex.melody) out.push({ time: at + n.b0 * beat, kind: 'melody', midi: n.midi, dur: (n.b1 - n.b0) * beat });
  ex.others.forEach((line, v) => { for (const n of line) out.push({ time: at + n.b0 * beat, kind: 'other', voice: v, midi: n.midi, dur: (n.b1 - n.b0) * beat }); });
  for (const c of ex.chords) {
    out.push({ time: at + c.b0 * beat, kind: 'chord', notes: c.notes, dur: (c.b1 - c.b0) * beat });
    out.push({ time: at + c.b0 * beat, kind: 'bass', midi: c.bass, dur: (c.b1 - c.b0) * beat });
  }
}
const partSounds = (ex, at, beat, out) => { for (const n of ex.part) out.push({ time: at + n.b0 * beat, kind: 'part', midi: n.midi, dur: (n.b1 - n.b0) * beat }); };

export const SCALE_NOTE = 0.3, KEY_CHORD = 1.3, KEY_GAP = 0.35;
export function keyIntro(T, { scale = true, mode = 'major' } = {}) {
  const sounds = [], h = MODES[mode].home, p = (s) => pitchOf(s, T, mode);
  let at = 0;
  if (scale) {
    for (let k = 0; k <= 7; k++) sounds.push({ time: k * SCALE_NOTE, kind: 'key', notes: [p(h + k)], dur: k === 7 ? SCALE_NOTE * 1.5 : SCALE_NOTE * 0.95 });
    at = 8 * SCALE_NOTE + 0.25;
  }
  sounds.push({ time: at, kind: 'key', notes: [p(h) - 12, p(h), p(h + 2), p(h + 4)], dur: KEY_CHORD });
  return { sounds, length: at + KEY_CHORD + KEY_GAP };
}

export function roundPlan(ex, opts = {}) {
  const plan = roundPlanCore(ex, opts);
  if (!opts.intro) return plan;
  const { sounds, length: L } = keyIntro(ex.transpose, { scale: opts.intro === 'scale', mode: ex.mode });
  const at = (x) => (x === null ? null : x + L);
  return { ...plan, demo: at(plan.demo), partDemo: at(plan.partDemo), countIn: at(plan.countIn), sing: at(plan.sing), result: at(plan.result),
    intro: L, sounds: [...sounds, ...plan.sounds.map((x) => ({ ...x, time: x.time + L }))] };
}
function roundPlanCore(ex, { help = 'shown', hearing = 'along' } = {}) {
  const beat = 60 / ex.bpm, D = ex.beats * beat, sounds = [];
  let demo = null, partDemo = null, countIn;
  if (hearing === 'turns') {
    demo = 0;
    backingSounds(ex, 0, beat, sounds);
    if (help === 'with') { partDemo = D + beat; partSounds(ex, partDemo, beat, sounds); countIn = partDemo + D + beat; }
    else countIn = D + beat;
  } else countIn = 0;
  const sing = countIn + COUNT_IN * beat;
  for (let i = 0; i < COUNT_IN; i++) sounds.push({ time: countIn + i * beat, kind: 'click', level: i ? 'normal' : 'strong' });
  sounds.push({ time: countIn + 2 * beat, kind: 'cue', midi: ex.part[0].midi, dur: 1.8 * beat });
  if (hearing !== 'turns') {
    backingSounds(ex, sing, beat, sounds);
    if (help === 'with') partSounds(ex, sing, beat, sounds);
  }
  sounds.sort((a, b) => a.time - b.time);
  const parts = ex.part.map((n, i) => ({ ...n, i, t0: n.b0 * beat, t1: n.b1 * beat }));
  return { beat, demo, partDemo, countIn, sing, result: sing + D, parts, sounds, intro: 0 };
}

export const SPEEDS = { slow: 0.8, normal: 1, fast: 1.2 };
export const atSpeed = (ex, by) => (by === 1 ? ex : { ...ex, bpm: ex.bpm * by });
const BAR = 4, SLOWLY = 0.75;
// The two bars where most of a round went wrong: { from, to } (bars from 0, to not included). null: a short
// exercise, or nothing wrong. results: judgeRound's, one for each note of the part.
export function hardBars(ex, results) {
  const bars = Math.floor(ex.beats / BAR);
  if (bars < 4) return null;
  let best = null, most = 0;
  for (let from = 0; from + 2 <= bars; from++) {
    const wrong = ex.part.filter((n, i) => results[i] && results[i].state !== 'in' && n.b0 < (from + 2) * BAR && n.b1 > from * BAR).length;
    if (wrong > most) { most = wrong; best = { from, to: from + 2 }; }
  }
  return best;
}
// Those bars alone, slower, as an exercise like any other. A note cut to a bit under a beat by the edge is left out.
export function onlyBars(ex, { from, to }) {
  const a = from * BAR, b = to * BAR;
  const cut = (list, least = 0) => list.filter((n) => n.b0 < b && n.b1 > a).map((n) => ({ ...n, b0: Math.max(n.b0, a) - a, b1: Math.min(n.b1, b) - a, whole: n.b0 >= a && n.b1 <= b }))
    .filter((n) => n.whole || n.b1 - n.b0 >= least).map(({ whole, ...n }) => n);
  return { ...ex, beats: b - a, bpm: ex.bpm * SLOWLY, chords: cut(ex.chords), melody: cut(ex.melody), others: ex.others.map((o) => cut(o)), part: cut(ex.part, 0.9) };
}

export function backingPlan(ex) {
  const sounds = [];
  backingSounds(ex, 0, 60 / ex.bpm, sounds);
  return sounds.sort((a, b) => a.time - b.time);
}
