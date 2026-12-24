/* falls-flat/strings.js: Falls Flat's own strings in en, es, it.
 * Merged over HUB_STRINGS (shared/ui/strings.js) and DAILY_STRINGS
 * (shared/ui/daily.js: the words every daily game uses). {patreon}, {instagram}
 * and {repo} are interpolated; {note}, {deg}, {n} are filled in by falls-flat.js.
 * cq_<id>: a chord's name after its note (ids from falls-flat/game.js CHORDS);
 * deg_<semitones>: the note's place in the chord.
 */
import { mergeStrings } from '../shared/ui/i18n.js';
import { DAILY_STRINGS } from '../shared/ui/daily.js';

const SALAMANDER = '<a href="https://archive.org/details/SalamanderGrandPianoV3" target="_blank" rel="noopener noreferrer">Salamander Grand Piano</a>';

export const FALLS_FLAT_STRINGS = mergeStrings(DAILY_STRINGS, {
  en: {
    title: "Falls Flat",
    aboutTitle: "About Falls Flat",
    aboutBody: 'Free, <a href="{repo}" target="_blank" rel="noopener noreferrer">open-source</a> music tools by <a href="{instagram}" target="_blank" rel="noopener noreferrer">Drephie</a>. No ads, no trackers, nothing uploaded: everything runs in your browser.<br><br>Three chords a day, the same for everyone, each with a note out of tune. Play the chord, then its notes one by one, and find the wrong one: is it too high (<strong>sharp</strong>) or too low (<strong>flat</strong>)? You have 3 tries. <strong>Easy</strong>: 3 notes, about 40 cents off (100 cents are one half step: one piano key to the very next). <strong>Medium</strong>: 4 notes, about 25. <strong>Hard</strong>: 5 notes, about 15, and some days two of them are off. New chords every midnight.',
    aboutCredits: `Piano sound: ${SALAMANDER} by Alexander Holm, licensed under <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener noreferrer">CC BY 3.0</a>.`,
    aboutKeys: "On a computer: Space plays the chord, 1 to 5 play its notes, left and right choose a note, up and down move it above or below the line, Enter checks. In Past games, ↑ and ↓ go from day to day.",
    supportTitle: "Support Falls Flat",
    supportBody: "Enjoying your daily ear puzzle? Help keep these music tools free, ad-free and growing!",
    ask1: "Which note is off?", ask2: "Two notes are off. Which ones?",
    playChord: "Play the chord", playSlide: "Hear it slide",
    notesAria: "The chord's notes", playNote: "Play {note}", tooHigh: "{note} too high", tooLow: "{note} too low", noteInTune: "{note} in tune",
    bandHigh: "Too high", bandLow: "Too low",
    markHow: "Press a note to hear it. Too high? Drag it up. Too low? Drag it down.", tried: "You tried: {pair}", markOne: "Mark one more note",
    check: "Check", off: "Off", inTune: "In tune", compareAria: "Compare",
    oneRight: "One of the two is right",
    wasHigh: "{note} ({deg}) was {n} cents too high", wasLow: "{note} ({deg}) was {n} cents too low",
    deg_0: "root", deg_3: "3rd", deg_4: "3rd", deg_7: "5th", deg_9: "6th", deg_10: "7th", deg_11: "7th", deg_14: "9th",
    cq_maj: "major", cq_min: "minor", cq_7: "dominant 7th", cq_maj7: "major 7th", cq_m7: "minor 7th", cq_6: "6th", cq_maj9: "major 9th", cq_m9: "minor 9th", cq_9: "dominant 9th",
  },
  es: {
    title: "Falls Flat",
    aboutTitle: "Acerca de Falls Flat",
    aboutBody: 'Herramientas musicales gratuitas y de <a href="{repo}" target="_blank" rel="noopener noreferrer">código abierto</a> de <a href="{instagram}" target="_blank" rel="noopener noreferrer">Drephie</a>. Sin anuncios, sin rastreadores, nada se sube: todo funciona en tu navegador.<br><br>Tres acordes al día, los mismos para todo el mundo, cada uno con una nota desafinada. Escucha el acorde, luego sus notas una a una, y encuentra la que falla: ¿está demasiado alta o demasiado baja? Tienes 3 intentos. <strong>Fácil</strong>: 3 notas, unos 40 cents de error (100 cents son un semitono: de una tecla del piano a la siguiente). <strong>Medio</strong>: 4 notas, unos 25. <strong>Difícil</strong>: 5 notas, unos 15, y algunos días fallan dos. Acordes nuevos cada medianoche.',
    aboutCredits: `Sonido de piano: ${SALAMANDER} de Alexander Holm, con licencia <a href="https://creativecommons.org/licenses/by/3.0/deed.es" target="_blank" rel="noopener noreferrer">CC BY 3.0</a>.`,
    aboutKeys: "Con el teclado: Espacio toca el acorde, 1 a 5 tocan sus notas, izquierda y derecha eligen una nota, arriba y abajo la mueven por encima o por debajo de la línea, Enter comprueba. En Retos anteriores, ↑ y ↓ pasan de un día a otro.",
    supportTitle: "Apoya Falls Flat",
    supportBody: "¿Te gusta tu reto de oído diario? ¡Ayuda a que estas herramientas musicales sigan siendo gratuitas y sin anuncios, y a que crezcan!",
    ask1: "¿Qué nota está desafinada?", ask2: "Hay dos notas desafinadas. ¿Cuáles?",
    playChord: "Escuchar el acorde", playSlide: "Oír cómo se afina",
    notesAria: "Las notas del acorde", playNote: "Escuchar {note}", tooHigh: "{note} demasiado alta", tooLow: "{note} demasiado baja", noteInTune: "{note} afinada",
    bandHigh: "Demasiado alta", bandLow: "Demasiado baja",
    markHow: "Pulsa una nota para oírla. ¿Suena alta? Arrástrala arriba. ¿Baja? Abajo.", tried: "Has probado: {pair}", markOne: "Marca una nota más",
    check: "Comprobar", off: "Desafinado", inTune: "Afinado", compareAria: "Comparar",
    oneRight: "Una de las dos es correcta",
    wasHigh: "{note} ({deg}) sonaba {n} cents por encima", wasLow: "{note} ({deg}) sonaba {n} cents por debajo",
    deg_0: "fundamental", deg_3: "3.ª", deg_4: "3.ª", deg_7: "5.ª", deg_9: "6.ª", deg_10: "7.ª", deg_11: "7.ª", deg_14: "9.ª",
    cq_maj: "mayor", cq_min: "menor", cq_7: "7.ª de dominante", cq_maj7: "7.ª mayor", cq_m7: "menor 7.ª", cq_6: "6.ª", cq_maj9: "9.ª mayor", cq_m9: "menor 9.ª", cq_9: "9.ª de dominante",
  },
  it: {
    title: "Falls Flat",
    aboutTitle: "Informazioni su Falls Flat",
    aboutBody: 'Strumenti musicali gratuiti e <a href="{repo}" target="_blank" rel="noopener noreferrer">open source</a> di <a href="{instagram}" target="_blank" rel="noopener noreferrer">Drephie</a>. Niente pubblicità, niente tracciamento, niente viene caricato: tutto funziona nel tuo browser.<br><br>Tre accordi al giorno, uguali per tutti, ognuno con una nota stonata. Suona l\'accordo, poi le sue note una alla volta, e trova quella sbagliata: è troppo alta (<strong>crescente</strong>) o troppo bassa (<strong>calante</strong>)? Hai 3 tentativi. <strong>Facile</strong>: 3 note, circa 40 cent di errore (100 cent sono un semitono: da un tasto del pianoforte al successivo). <strong>Medio</strong>: 4 note, circa 25. <strong>Difficile</strong>: 5 note, circa 15, e certi giorni quelle stonate sono due. Accordi nuovi ogni mezzanotte.',
    aboutCredits: `Suono di pianoforte: ${SALAMANDER} di Alexander Holm, con licenza <a href="https://creativecommons.org/licenses/by/3.0/deed.it" target="_blank" rel="noopener noreferrer">CC BY 3.0</a>.`,
    aboutKeys: "Al computer: Spazio suona l'accordo, da 1 a 5 le sue note, sinistra e destra scelgono una nota, su e giù la spostano sopra o sotto la linea, Invio controlla. In Giochi passati, ↑ e ↓ passano da un giorno all'altro.",
    supportTitle: "Sostieni Falls Flat",
    supportBody: "Ti piace il tuo gioco d'orecchio quotidiano? Aiutaci a tenere questi strumenti gratuiti e senza pubblicità, e a crearne di nuovi!",
    ask1: "Quale nota è stonata?", ask2: "Due note sono stonate. Quali?",
    playChord: "Suona l'accordo", playSlide: "Senti come si intona",
    notesAria: "Le note dell'accordo", playNote: "Suona {note}", tooHigh: "{note} troppo alta", tooLow: "{note} troppo bassa", noteInTune: "{note} intonata",
    bandHigh: "Troppo alta", bandLow: "Troppo bassa",
    markHow: "Premi una nota per ascoltarla. Troppo alta? Trascinala in su. Bassa? In giù.", tried: "Hai provato: {pair}", markOne: "Segna un'altra nota",
    check: "Controlla", off: "Stonata", inTune: "Intonata", compareAria: "Confronta",
    oneRight: "Una delle due è giusta",
    wasHigh: "{note} ({deg}): {n} cent troppo alta", wasLow: "{note} ({deg}): {n} cent troppo bassa",
    deg_0: "fondamentale", deg_3: "3ª", deg_4: "3ª", deg_7: "5ª", deg_9: "6ª", deg_10: "7ª", deg_11: "7ª", deg_14: "9ª",
    cq_maj: "maggiore", cq_min: "minore", cq_7: "7ª di dominante", cq_maj7: "7ª maggiore", cq_m7: "minore 7ª", cq_6: "6ª", cq_maj9: "9ª maggiore", cq_m9: "minore 9ª", cq_9: "9ª di dominante",
  },
});
