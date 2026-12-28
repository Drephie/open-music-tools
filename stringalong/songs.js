/* stringalong/songs.js: the songs of Stringalong (spec: specs/stringalong.md). Pure data.
 * Only the tunes, all in the public domain in the US (published before 1931) and in the
 * EU (every author of the music dead before 1956, or traditional). Spain counts 80 years
 * for the old ones: Patty Hill died in 1946, so Happy Birthday waits for 2027 (tested). No recordings.
 *
 *   SONGS  [{ id, title, by, year, bpm, parts: [part, part, part] }]
 *     title  { en, es, it }, or one string for every language
 *     xmas   true for the Christmas songs, played only in the days around Christmas
 *     by     the composer, or null for a traditional tune; year: a number or null
 *     part   [tune, chords]. tune: 'C4 G4*2 A4/2': a note, then how many beats (1 if
 *            nothing; *1.5, /2, /4). chords: 'C*4 G7*2 -*1' in the same way (- is
 *            silence, for the notes before the first bar); both last equally long.
 * A song keeps its id for good: people's songbooks remember it.
 * tests/stringalong.html checks lengths, ranges and that the chords fit the tune.
 */
export const SONGS = [
  { id: 'ode', title: { en: 'Ode to Joy', es: 'Himno a la alegría', it: 'Inno alla gioia' }, by: 'Ludwig van Beethoven', year: 1824, bpm: 120, parts: [
    ['E4 E4 F4 G4 G4 F4 E4 D4', 'C*4 G7*4'],
    ['D4 D4 E4 C4 D4 E4/2 F4/2 E4 C4', 'G7*2 C*2 G7*2 C*2'],
    ['E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 D4*1.5 C4/2 C4*2', 'C*4 G7*4 C*4 G7*2 C*2']] },
  { id: 'twinkle', title: { en: 'Twinkle, Twinkle, Little Star', es: 'Estrellita, ¿dónde estás?', it: 'Brilla, brilla, stellina' }, by: null, year: 1761, bpm: 108, parts: [
    ['C4 C4 G4 G4 A4 A4 G4*2', 'C*4 F*2 C*2'],
    ['F4 F4 E4 E4 D4 D4 C4*2', 'F*2 C*2 G7*2 C*2'],
    ['G4 G4 F4 F4 E4 E4 D4*2 G4 G4 F4 F4 E4 E4 D4*2', 'C*2 F*2 C*2 G*2 C*2 F*2 C*2 G*2']] },
  { id: 'jacques', title: { en: 'Frère Jacques', es: 'Martinillo', it: 'Fra Martino' }, by: null, year: 1780, bpm: 126, parts: [
    ['C4 D4 E4 C4 C4 D4 E4 C4', 'C*8'],
    ['E4 F4 G4*2 E4 F4 G4*2', 'C*8'],
    ['G4/2 A4/2 G4/2 F4/2 E4 C4 G4/2 A4/2 G4/2 F4/2 E4 C4 C4 G3 C4*2', 'C*8 G*2 C*2']] },
  { id: 'birthday', title: { en: 'Happy Birthday', es: 'Cumpleaños feliz', it: 'Tanti auguri a te' }, by: 'Patty & Mildred Hill', year: 1893, bpm: 116, parts: [
    ['C4*0.75 C4/4 D4 C4 F4 E4*2', '-*1 F*3 C*2'],
    ['C4*0.75 C4/4 D4 C4 G4 F4*2', '-*1 C7*3 F*2'],
    ['C4*0.75 C4/4 C5 A4 F4 E4 D4 Bb4*0.75 Bb4/4 A4 F4 G4 F4*2', '-*1 F*3 Bb*3 F*2 C7*1 F*2']] },
  { id: 'silent', xmas: true, title: { en: 'Silent Night', es: 'Noche de paz', it: 'Astro del ciel' }, by: 'Franz Xaver Gruber', year: 1818, bpm: 96, parts: [
    ['G4*1.5 A4/2 G4 E4*3 G4*1.5 A4/2 G4 E4*3', 'C*12'],
    ['A4*2 A4 C5*1.5 B4/2 A4 G4*1.5 A4/2 G4 E4*3', 'F*6 C*6'],
    ['D5*2 D5 F5*1.5 D5/2 B4 C5*3 E5*3 C5 G4 E4 G4*1.5 F4/2 D4 C4*3', 'G7*6 C*6 C*3 G7*3 C*3']] },
  { id: 'elise', title: { en: 'Für Elise', es: 'Para Elisa', it: 'Per Elisa' }, by: 'Ludwig van Beethoven', year: 1810, bpm: 132, parts: [
    ['E5/2 D#5/2 E5/2 D#5/2 E5/2 B4/2 D5/2 C5/2 A4*2', '-*1 E7*3 Am*2'],
    ['C4/2 E4/2 A4/2 B4*1.5 E4/2 G#4/2 B4/2 C5*2', 'Am*1.5 E7*3 Am*2'],
    ['B4/2 C5/2 D5/2 E5*1.5 G4/2 F5/2 E5/2 D5*1.5 F4/2 E5/2 D5/2 C5*1.5 E4/2 D5/2 C5/2 B4*1.5', '-*1.5 C*3 G*3 Am*3 E*1.5']] },
  { id: 'swan', title: { en: 'Swan Lake', es: 'El lago de los cisnes', it: 'Il lago dei cigni' }, by: 'Pyotr Ilyich Tchaikovsky', year: 1877, bpm: 92, parts: [
    ['E5*2 A4/2 B4/2 C5/2 D5/2 E5*1.5 C5/2 E5*1.5 C5/2', 'Am*8'],
    ['E5*1.5 A4/2 C5/2 A4/2 F4/2 C5/2 A4*4', 'Am*2 F*2 Am*4'],
    ['E5*2 A4/2 B4/2 C5/2 D5/2 E5*1.5 C5/2 E5*1.5 C5/2 E5*1.5 A4/2 C5/2 A4/2 F4/2 C5/2 A4*4', 'Am*10 F*2 Am*4']] },
  { id: 'king', title: { en: 'In the Hall of the Mountain King', es: 'En la gruta del rey de la montaña', it: 'Nell’antro del re della montagna' }, by: 'Edvard Grieg', year: 1875, bpm: 126, parts: [
    ['A3/2 B3/2 C4/2 D4/2 E4/2 C4/2 E4', 'Am*4'],
    ['D#4/2 B3/2 D#4 D4/2 Bb3/2 D4', 'B*2 Bb*2'],
    ['A3/2 B3/2 C4/2 D4/2 E4/2 C4/2 E4/2 A4/2 G4/2 E4/2 C4/2 E4/2 G4*2', 'Am*4 C*4']] },
  { id: 'lullaby', title: { en: 'Brahms’ Lullaby', es: 'Canción de cuna de Brahms', it: 'Ninna nanna di Brahms' }, by: 'Johannes Brahms', year: 1868, bpm: 88, parts: [
    ['E4/2 G4/2 C5 B4*1.5 A4/2 A4 G4*2', '-*1 C*1 G*2 F*1 C*2'],
    ['D4/2 F4/2 B4/2 A4/2 G4 B4 C5*2', '-*1 G7*3 C*2'],
    ['C4/2 C4/2 C5*2 A4/2 F4/2 G4*2 E4/2 C4/2 F4 E4 D4 C4*2', '-*1 F*3 C*3 G7*3 C*2']] },
  { id: 'cancan', title: { en: 'The Can-Can', es: 'El cancán', it: 'Il can-can' }, by: 'Jacques Offenbach', year: 1858, bpm: 152, parts: [
    ['C4*2 D4/2 F4/2 E4/2 D4/2 G4 G4*3', 'C*2 G7*2 C*4'],
    ['G4 G4 G4/2 A4/2 E4/2 F4/2 D4*2', 'C*4 G7*2'],
    ['D4 D4 D4/2 F4/2 E4/2 D4/2 C4/2 C5/2 B4/2 A4/2 G4/2 F4/2 E4/2 D4/2 C4*2', 'G7*4 C*2 G7*2 C*2']] },
  { id: 'donna', title: 'La donna è mobile', by: 'Giuseppe Verdi', year: 1851, bpm: 152, parts: [
    ['E4 E4 E4 G4*1.5 F4/2 D4', 'C*3 G7*3'],
    ['D4 D4 D4 F4*1.5 E4/2 C4', 'G7*4.5 C*1.5'],
    ['E4 E4 E4 G4*1.5 F4/2 D4 D4 D4 D4 F4*1.5 E4/2 C4', 'C*3 G7*7.5 C*1.5']] },
  { id: 'largo', title: { en: 'New World Symphony (Largo)', es: 'Sinfonía del Nuevo Mundo (Largo)', it: 'Sinfonia Dal nuovo mondo (Largo)' }, by: 'Antonín Dvořák', year: 1893, bpm: 76, parts: [
    ['E4*1.5 G4/2 G4*2 E4*1.5 D4/2 C4*2', 'C*8'],
    ['E4*1.5 G4/2 G4*2 E4*1.5 D4/2 C4*2 D4*1.5 E4/2 D4*1.5 C4/2 C4*4', 'C*8 G*4 C*4'],
    ['A4*1.5 C5/2 C5*2 B4 G4 A4*2 A4 C5 B4 G4 A4*4', 'Am*4 Em*2 Am*2 Am*2 Em*2 Am*4']] },
  { id: 'greensleeves', title: 'Greensleeves', by: null, year: 1580, bpm: 160, parts: [
    ['A4 C5*2 D5 E5*1.5 F#5/2 E5 D5*2 B4 G4*3', '-*1 Am*6 G*6'],
    ['G5*3 G5*1.5 F#5/2 E5 D5*2 B4 G4*3', 'C*6 G*6'],
    ['D5*2 B4 G4*1.5 A4/2 B4 C5*2 A4 A4*1.5 G#4/2 A4 B4*2 G#4 E4*3', 'G*6 Am*6 E*6']] },
  { id: 'amazing', title: 'Amazing Grace', by: null, year: 1829, bpm: 92, parts: [
    ['D4 G4*2 B4/2 G4/2 B4*2 A4 G4*2 E4 D4*2', '-*1 G*6 C*3 G*2'],
    ['D4 G4*2 B4/2 G4/2 B4*2 A4 D5*5', '-*1 G*5 G*1 D*5'],
    ['B4 D5*1.5 B4/2 D5/2 B4/2 G4*2 D4 E4*1.5 G4/2 G4/2 E4/2 D4*2', '-*1 G*6 C*3 G*2']] },
  { id: 'syne', title: { en: 'Auld Lang Syne', es: 'La canción del adiós', it: 'Il valzer delle candele' }, by: null, year: 1799, bpm: 104, parts: [
    ['C4 F4*1.5 F4/2 F4 A4 G4*1.5 F4/2 G4', '-*1 F*4 C7*3'],
    ['A4 F4*1.5 F4/2 A4 C5 D5*3', '-*1 F*4 Bb*3'],
    ['D5 C5*1.5 A4/2 A4 F4 G4*1.5 F4/2 G4 A4 F4*1.5 D4/2 D4 C4 F4*3', '-*1 F*4 C7*4 Dm*2 C7*2 F*3']] },
  { id: 'london', title: { en: 'London Bridge Is Falling Down', es: 'El puente de Londres', it: 'Il ponte di Londra' }, by: null, year: 1879, bpm: 132, parts: [
    ['G4*1.5 A4/2 G4 F4 E4 F4 G4*2', 'C*8'],
    ['D4 E4 F4*2 E4 F4 G4*2', 'G7*4 C*4'],
    ['G4*1.5 A4/2 G4 F4 E4 F4 G4*2 D4*2 G4*2 E4 C4*3', 'C*8 G7*4 C*4']] },
  { id: 'mozart40', title: { en: 'Symphony No. 40', es: 'Sinfonía n.º 40', it: 'Sinfonia n. 40' }, by: 'Wolfgang Amadeus Mozart', year: 1788, bpm: 200, parts: [
    ['Bb4/2 A4/2 A4 Bb4/2 A4/2 A4 Bb4/2 A4/2 A4 F5*2', '-*1 Dm*7'],
    ['F5/2 E5/2 D5 D5/2 C5/2 Bb4 Bb4/2 A4/2 G4 G4*2', '-*1 Dm*3 Gm*4'],
    ['A4/2 G4/2 G4 E5*2 E5/2 D5/2 C#5 C#5/2 Bb4/2 A4 A4/2 G4/2 F4 F4*2', '-*1 A7*8 Dm*3']] },
  { id: 'morning', title: { en: 'Morning Mood', es: 'La mañana', it: 'Il mattino' }, by: 'Edvard Grieg', year: 1875, bpm: 156, parts: [
    ['G4 E4 D4 C4 D4 E4*2', 'C*7'],
    ['G4 E4 D4 C4 D4/2 E4/2 D4/2 E4/2', 'C*6'],
    ['G4 E4 G4 A4 E4 A4 G4 E4 D4 C4*3', 'C*3 Am*3 C*6']] },
  { id: 'jesu', title: { en: 'Jesu, Joy of Man’s Desiring', es: 'Jesús, alegría de los hombres', it: 'Gesù, gioia dei desideri umani' }, by: 'Johann Sebastian Bach', year: 1723, bpm: 200, parts: [
    ['G4 A4 B4 D5 C5 C5 E5 D5 D5*3', '-*2 G*3 C*3 G*3'],
    ['G5 F#5 G5 D5 B4 G4 A4 B4*4', '-*2 G*9'],
    ['C5 D5 E5 D5 C5 B4 A4 B4 G4 F#4 G4 A4 D4*3', 'C*3 G*3 Am*3 D*6']] },
  { id: 'minuet', title: { en: 'Minuet in G', es: 'Minueto en sol', it: 'Minuetto in sol' }, by: 'Christian Petzold', year: 1725, bpm: 126, parts: [
    ['D5 G4/2 A4/2 B4/2 C5/2 D5 G4 G4', 'G*6'],
    ['E5 C5/2 D5/2 E5/2 F#5/2 G5 G4 G4', 'C*3 G*3'],
    ['C5 D5/2 C5/2 B4/2 A4/2 B4 C5/2 B4/2 A4/2 G4/2 F#4 G4/2 A4/2 B4/2 G4/2 A4*3', 'Am*3 G*3 D*6']] },
  { id: 'canon', title: { en: 'Canon in D', es: 'Canon en re', it: 'Canone in re' }, by: 'Johann Pachelbel', year: 1690, bpm: 92, parts: [
    ['F#5 E5 D5 C#5 B4 A4 B4 C#5', 'D*1 A*1 Bm*1 F#m*1 G*1 D*1 G*1 A*1'],
    ['D5 C#5 B4 A4 G4 F#4 G4 E4', 'D*1 A*1 Bm*1 F#m*1 G*1 D*1 G*1 A*1'],
    ['D4/2 F#4/2 A4/2 G4/2 F#4/2 D4/2 F#4/2 E4/2 D4/2 B3/2 D4/2 A4/2 G4/2 B4/2 A4/2 G4/2', 'D*1 A*1 Bm*1 F#m*1 G*1 D*1 G*1 A*1']] },
  { id: 'fifth', title: { en: 'Symphony No. 5', es: 'Quinta sinfonía', it: 'Quinta sinfonia' }, by: 'Ludwig van Beethoven', year: 1808, bpm: 200, parts: [
    ['G4/2 G4/2 G4/2 Eb4*2.5 F4/2 F4/2 F4/2 D4*2.5', '-*1.5 Cm*4 G*2.5'],
    ['G4/2 G4/2 G4/2 Eb4/2 Ab4/2 Ab4/2 Ab4/2 G4/2 Eb5/2 Eb5/2 Eb5/2 C5*2', '-*1.5 Cm*6'],
    ['G4/2 G4/2 G4/2 D4/2 Ab4/2 Ab4/2 Ab4/2 G4/2 F5/2 F5/2 F5/2 D5*2', '-*1.5 G7*6']] },
  { id: 'surprise', title: { en: 'Surprise Symphony', es: 'Sinfonía Sorpresa', it: 'Sinfonia La sorpresa' }, by: 'Joseph Haydn', year: 1791, bpm: 112, parts: [
    ['C4 C4 E4 E4 G4 G4 E4*2', 'C*8'],
    ['F4 F4 D4 D4 B3 B3 G3*2', 'G7*8'],
    ['C4 C4 E4 E4 G4 G4 E4*2 C5 C5 F#4 F#4 G4*2', 'C*8 C*2 D7*2 G*2']] },
  { id: 'entertainer', title: 'The Entertainer', by: 'Scott Joplin', year: 1902, bpm: 168, parts: [
    ['D4/2 D#4/2 E4/2 C5 E4/2 C5 E4/2 C5*3', '-*1 C*1.5 F*2 C*3'],
    ['C5/2 D5/2 D#5/2 E5/2 C5/2 D5/2 E5 B4/2 D5 C5*2', '-*1.5 C*2.5 G7*1.5 C*2'],
    ['C5*1.5 A4/2 G4/2 F#4/2 A4/2 C5/2 E5 D5/2 C5/2 A4/2 D5*2', 'C*2 D7*4.5 G*2']] },
  { id: 'auclair', title: 'Au clair de la lune', by: null, year: 1790, bpm: 116, parts: [
    ['C4 C4 C4 D4 E4*2 D4*2', 'C*6 G*2'],
    ['D4 D4 D4 D4 A3*2 A3*2 D4 C4 B3 A3 G3*4', 'G*4 Am*4 G*8'],
    ['C4 C4 C4 D4 E4*2 D4*2 C4 E4 D4 D4 C4*4', 'C*6 G*2 C*2 G7*2 C*4']] },
  { id: 'jollygood', title: { en: 'For He’s a Jolly Good Fellow', es: 'Mambrú se fue a la guerra', it: 'Perché è un bravo ragazzo' }, by: null, year: 1780, bpm: 200, parts: [
    ['C4 E4*2 E4 E4 D4 E4 F4*3 E4*2', '-*1 C*6 F*3 C*2'],
    ['E4 D4*2 D4 D4 C4 D4 E4*3 C4*2', '-*1 G7*6 C*5'],
    ['C4 E4*2 E4 E4 D4 E4 F4*3 A4*2 A4 G4*2 G4 G4*2 F4 D4*3 C4*5', '-*1 C*6 F*6 C*3 G7*6 C*5']] },
  { id: 'spider', title: { en: 'Itsy Bitsy Spider', es: 'La araña pequeñita', it: 'Whisky il ragnetto' }, by: null, year: 1910, bpm: 184, parts: [
    ['C4 F4*2 F4 F4*2 G4 A4*3 A4*2', '-*1 F*11'],
    ['A4 G4*2 F4 G4*2 A4 F4*5', '-*1 C7*6 F*5'],
    ['A4*3 A4*2 Bb4 C5*5 C5 Bb4*2 A4 Bb4*2 C5 A4*5', 'F*12 C7*6 F*5']] },
  { id: 'sailor', title: { en: 'Drunken Sailor', es: 'Drunken Sailor', it: 'Drunken Sailor' }, by: null, year: 1839, bpm: 168, parts: [
    ['A4 A4/2 A4/2 A4 A4/2 A4/2 A4 D4 F4 A4', 'Dm*8'],
    ['G4 G4/2 G4/2 G4 G4/2 G4/2 G4 C4 E4 G4', 'C*8'],
    ['A4 A4/2 A4/2 A4 A4/2 A4/2 A4 B4 C5 D5 C5 A4 G4 E4 D4*2 D4*2', 'Dm*8 C*4 Dm*4']] },
  { id: 'cucaracha', title: 'La cucaracha', by: null, year: 1883, bpm: 176, parts: [
    ['C4/2 C4/2 C4/2 F4*1.5 A4 C4/2 C4/2 C4/2 F4*1.5 A4*2', '-*1.5 F*7.5'],
    ['F4 F4/2 E4/2 E4/2 D4/2 D4/2 C4*2.5', 'F*1.5 C7*4.5'],
    ['C4/2 C4/2 C4/2 E4*1.5 G4 C5 D5/2 C5/2 Bb4/2 A4/2 G4/2 F4*2.5', '-*1.5 C7*6 F*2.5']] },
  // Christmas: only from 18 to 26 December (game.js).
  { id: 'adeste', xmas: true, title: { en: 'O Come, All Ye Faithful', es: 'Adeste fideles', it: 'Adeste fideles' }, by: 'John Francis Wade', year: 1751, bpm: 116, parts: [
    ['G4 G4*2 D4 G4 A4*2 D4*2', '-*1 G*4 D*4'],
    ['B4 A4 B4 C5 B4*2 A4*2', 'G*4 G*2 D*2'],
    ['G4 G4*2 F#4 E4 F#4 G4 A4 B4 F#4*2 E4*1.5 D4/2 D4*3', '-*1 Em*4 D*4 D*2 A7*2 D*3']] },
  { id: 'tannenbaum', xmas: true, title: { en: 'O Christmas Tree', es: 'Oh, árbol de Navidad', it: 'O Tannenbaum' }, by: null, year: 1824, bpm: 100, parts: [
    ['C4 F4/2 F4/2 F4*1.5 G4/2 A4/2 A4/2 A4*2', '-*1 F*6'],
    ['A4/2 G4/2 A4/2 Bb4 E4 G4 F4*2', '-*0.5 C7*4 F*2'],
    ['C5/2 C5/2 A4/2 D5*1.5 C5/2 C5/2 Bb4/2 Bb4*1.5 Bb4/2 Bb4/2 G4/2 C5*1.5 Bb4/2 Bb4/2 A4/2 A4*2', '-*0.5 F*1 Bb*1.5 F*0.5 C7*6 F*3']] },
  { id: 'angels', xmas: true, title: { en: 'Angels We Have Heard on High', es: 'Gloria in excelsis Deo', it: 'Gli angeli delle campagne' }, by: null, year: 1855, bpm: 120, parts: [
    ['A4 A4 A4 C5 C5*1.5 Bb4/2 A4*2', 'F*4 C7*2 F*2'],
    ['A4 G4 A4 C5 A4*1.5 G4/2 F4*2', 'F*2 F*2 F*1.5 C7*0.5 F*2'],
    ['C5*2 D5/2 C5/2 Bb4/2 A4/2 Bb4*2 C5/2 Bb4/2 A4/2 G4/2 A4*2 Bb4/2 A4/2 G4/2 F4/2 G4*2', 'F*4 Gm*4 F*4 C*2']] },
  { id: 'joy', xmas: true, title: { en: 'Joy to the World', es: 'Al mundo paz', it: 'Gioia nel mondo' }, by: 'Lowell Mason', year: 1839, bpm: 108, parts: [
    ['C5 B4*0.75 A4/4 G4*1.5 F4/2 E4 D4 C4*2', 'C*4 C*1 G7*1 C*2'],
    ['G4/2 A4*1.5 A4/2 B4*1.5 B4/2 C5*3', '-*0.5 F*2 G*2 C*3'],
    ['C5/2 C5/2 B4/2 A4/2 G4/2 G4*0.75 F4/4 E4/2 C5/2 C5/2 B4/2 A4/2 G4/2 G4*0.75 F4/4 E4*2', '-*0.5 C*9']] },
  { id: 'deck', xmas: true, title: 'Deck the Halls', by: null, year: 1794, bpm: 144, parts: [
    ['C5*1.5 Bb4/2 A4 G4 F4 G4 A4 F4', 'F*8'],
    ['A4/2 B4/2 C5 D5/2 E5/2 F5 E5 D5 C5*2', 'F*2 C*1 F*1 C*1 G7*1 C*2'],
    ['D5/2 D5/2 D5/2 D5/2 C5*1.5 Bb4/2 A4 G4 F4*2', 'Bb*2 F*2 F*1 C7*1 F*2']] },
  { id: 'noel', xmas: true, title: 'The First Noel', by: null, year: 1833, bpm: 108, parts: [
    ['E4/2 D4/2 C4*1.5 D4/2 E4/2 F4/2 G4*2', '-*1 C*5'],
    ['A4/2 B4/2 C5 B4 A4 G4*2', '-*1 F*3 C*2'],
    ['A4/2 B4/2 C5 B4 A4 G4 A4 B4 C5 G4 F4 E4*2', '-*1 F*3 G*3 C*5']] },
  { id: 'wenceslas', xmas: true, title: { en: 'Good King Wenceslas', es: 'El buen rey Wenceslao', it: 'Il buon re Venceslao' }, by: null, year: 1582, bpm: 132, parts: [
    ['F4 F4 F4 G4 F4 F4 C4*2', 'F*3 C*1 F*2 C*2'],
    ['D4 C4 D4 E4 F4*2 F4*2', 'Bb*1 F*1 Bb*1 C*1 F*4'],
    ['C5 Bb4 A4 G4 A4 G4 F4*2 D4 C4 D4 E4 F4*2 F4*2', 'F*3 C*1 F*1 C*1 F*2 Bb*1 F*1 Bb*1 C*1 F*4']] },
  { id: 'hark', xmas: true, title: 'Hark! The Herald Angels Sing', by: 'Felix Mendelssohn', year: 1840, bpm: 120, parts: [
    ['D4 G4 G4*1.5 F#4/2 G4 B4 B4 A4', 'G*3.5 D*0.5 G*3 D*1'],
    ['D5 D5 D5*1.5 C5/2 B4 A4 B4*2', 'G*5 D*1 G*2'],
    ['E5*1.5 E5/2 E5 D5 C5 B4 C5*2 A4 B4/2 C5/2 D5*1.5 G4/2 G4 A4 G4*2', 'C*3 G*1 Am*1 E*1 Am*2 D7*2 G*3 D7*1 G*2']] },
];
