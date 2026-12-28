/* shared/progress-ids.js: the place of every lesson and card in the code of
 * "Move my progress" (shared/progress.js). Data only, so any course can pack the
 * others without loading them.
 *
 * ONLY EVER ADD AT THE END of a list, also for a lesson in the middle of a
 * course. Never move, rename or remove one: codes and files people saved before
 * would give their stars to the wrong lesson. A lesson that left its course
 * stays here. tests/tools/run-progress-test.js says which new ones are missing.
 *
 * steps('a b') writes a unit's three lessons: a-meet a-practise a-mix, …; a name
 * with a ! is one lesson as it is (a check).
 */
const steps = (joint, names) => names.trim().split(/\s+/).flatMap((n) => (n.endsWith('!') ? [n.slice(0, -1)] : ['meet', 'practise', 'mix'].map((s) => n + joint + s)));

export const IDS = {
  // Music Theory
  m: steps('-', `
    highLow whiteKeys keyboard-check! staff lowNotes midNotes topNotes middleC treble-check! lengths bars dots rhythm-check!
    blackKeys steps sharps-check! bassLow bassMid bassTop bassClef grandStaff bass-check! ivCount ivThirds ivPerfect ivSixths
    intervals-check! scalePattern scaleKeys majorScale-check! sigSharps sigFlats signatures-check! triadBuild triadMajMin
    triadDimAug triads-check!`),
  // Ear Trainer
  e: steps('.', `
    hl sd step half basics.check! iv4_7 iv12 iv5 iv2 iv3 iv9 iv8 iv10_11 iv1_6 up.check! down together mixed down.check!
    ch_maj_min ch_dim ch_aug ch_sus ch_7_maj7 ch_m7 ch_dim7 chords.check! dg1_5 dg3 dg2 dg4 dg6_7 dg_all degrees.check! mel2
    mel3 mel7 melody.check! prog45 prog6 prog145 progpop prog.check! keymode mi135 mi1_5 mi_all minor.check!`),
  // Harmony Trainer
  h: steps('.', `
    hear.updown hear.clash hear.interval hear.check! hold.unison hold.fifth hold.third-up hold.third-down hold.check!
    above.together above.scale above.arps above.check! below.third-below below.sixth-below below.below-mixed below.check!
    open.fifth-open open.fourth open.open-moving open.check! chords.hold-note chords.switch chords.line chords.pop
    chords.check! three.bottom three.middle three.top three.switch-parts three.check! backing.oohs backing.echo
    backing.answer backing.check! minor.majmin minor.minor-above minor.minor-below minor.minor-chords minor.check!`),
  // Music Theory's cards
  cards: 'first perfect combo10 fast hattrick streak3 streak7 streak30 rest lessons10 lessons50 review gold sec-keyboard sec-treble sec-rhythm sec-sharps sec-bass sec-intervals sec-majorScale sec-signatures sec-triads level1 level2'.split(' '),
};
