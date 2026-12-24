/* intervle/strings.js: Intervle's own strings in en, es, it.
 * Merged over HUB_STRINGS (shared/ui/strings.js: themes, footer, Patreon window
 * buttons, interval names iv1..iv12) and DAILY_STRINGS (shared/ui/daily.js:
 * the words every daily game uses). {patreon}, {instagram} and {repo} are
 * interpolated; {n}, {date}, {note}, {name}, {t} are filled in by intervle.js.
 * ch_<id>: Hard's chord buttons (ids from intervle/game.js ANSWERS.hard);
 * chw_<id>: their name in words, under the button.
 */
import { mergeStrings } from '../shared/ui/i18n.js';
import { DAILY_STRINGS } from '../shared/ui/daily.js';

const ABOUT_CREDITS = {
  en: 'Piano sound: <a href="https://archive.org/details/SalamanderGrandPianoV3" target="_blank" rel="noopener noreferrer">Salamander Grand Piano</a> by Alexander Holm, licensed under <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener noreferrer">CC BY 3.0</a>.',
  es: 'Sonido de piano: <a href="https://archive.org/details/SalamanderGrandPianoV3" target="_blank" rel="noopener noreferrer">Salamander Grand Piano</a> de Alexander Holm, con licencia <a href="https://creativecommons.org/licenses/by/3.0/deed.es" target="_blank" rel="noopener noreferrer">CC BY 3.0</a>.',
  it: 'Suono di pianoforte: <a href="https://archive.org/details/SalamanderGrandPianoV3" target="_blank" rel="noopener noreferrer">Salamander Grand Piano</a> di Alexander Holm, con licenza <a href="https://creativecommons.org/licenses/by/3.0/deed.it" target="_blank" rel="noopener noreferrer">CC BY 3.0</a>.',
};
const CHORDS = { ch_sus2: 'sus2', ch_sus4: 'sus4', ch_7: '7', ch_maj7: 'maj7', ch_m7: 'm7', ch_6: '6', ch_9: '9' };

export const INTERVLE_STRINGS = mergeStrings(DAILY_STRINGS, {
  en: {
    title: "Intervle",
    aboutTitle: "About Intervle",
    aboutBody: 'Free, <a href="{repo}" target="_blank" rel="noopener noreferrer">open-source</a> music tools by <a href="{instagram}" target="_blank" rel="noopener noreferrer">Drephie</a>. No ads, no trackers, nothing uploaded: everything runs in your browser.<br><br>Three ear puzzles a day, the same for everyone, with 3 tries each. <strong>Easy</strong>: how far apart are two notes (the <strong>interval</strong>, counted in half steps: one piano key to the very next)? <strong>Medium</strong>: you know the first note; name the second. <strong>Hard</strong>: you know the first note; then comes a whole chord: pick its note and its type (e.g. F♯m7). Stuck? <strong>Hint</strong> plays the chord one note at a time. A new puzzle every midnight.',
    aboutCredits: ABOUT_CREDITS.en,
    aboutKeys: "On a computer: Space plays the puzzle, the number keys answer (as shown on the buttons), or type your answer (\"m3\", \"E\", \"Mi\", \"F#m7\") and press Enter. In Past games, ↑ and ↓ go from day to day.",
    supportTitle: "Support Intervle",
    supportBody: "Enjoying your daily ear puzzle? Help keep these music tools free, ad-free and growing!",
    askEasy: "How far apart are the two notes?", askMedium: "The first note played is {note}. Which note comes next?", askHard: "The first note played is {note}. Which chord comes next?", rootAria: "The chord's note", typeGroupAria: "The chord's type",
    hint: "Hint",
    notAnAnswer: "That's not one of the answers. Type, for example, {ex}.",
    hear: "Choose an answer to hear it", hearHard: "Choose another note or type to hear the difference",
    typeHint: "Or type your answer, then Enter", typeAria: "Type your answer",
    answerWas: "The answer was: {name}",
    halfSteps: "{n} half steps", halfStep1: "1 half step",
    ...CHORDS,
    chw_sus2: "suspended 2nd", chw_sus4: "suspended 4th", chw_7: "dominant 7th", chw_maj7: "major 7th", chw_m7: "minor 7th", chw_6: "sixth", chw_9: "ninth",
  },
  es: {
    title: "Intervle",
    aboutTitle: "Acerca de Intervle",
    aboutBody: 'Herramientas musicales gratuitas y de <a href="{repo}" target="_blank" rel="noopener noreferrer">código abierto</a> de <a href="{instagram}" target="_blank" rel="noopener noreferrer">Drephie</a>. Sin anuncios, sin rastreadores, nada se sube: todo funciona en tu navegador.<br><br>Tres retos de oído al día, los mismos para todo el mundo, con 3 intentos cada uno. <strong>Fácil</strong>: ¿qué distancia hay entre dos notas (el <strong>intervalo</strong>, contado en semitonos: de una tecla del piano a la siguiente)? <strong>Medio</strong>: conoces la primera nota; di cuál es la segunda. <strong>Difícil</strong>: conoces la primera nota; luego suena un acorde entero: elige su nota y su tipo (p. ej. Fa♯m7). ¿Te cuesta? <strong>Pista</strong> toca el acorde nota a nota. Un reto nuevo cada medianoche.',
    aboutCredits: ABOUT_CREDITS.es,
    aboutKeys: "Con el teclado: Espacio toca el reto, las teclas numéricas responden (como en los botones), o escribe tu respuesta («m3», «Mi», «E», «Fa#m7») y pulsa Enter. En Retos anteriores, ↑ y ↓ pasan de un día a otro.",
    supportTitle: "Apoya Intervle",
    supportBody: "¿Te gusta tu reto de oído diario? ¡Ayuda a que estas herramientas musicales sigan siendo gratuitas y sin anuncios, y a que crezcan!",
    askEasy: "¿Qué distancia hay entre las dos notas?", askMedium: "La primera nota que suena es {note}. ¿Qué nota viene después?", askHard: "La primera nota que suena es {note}. ¿Qué acorde viene después?", rootAria: "La nota del acorde", typeGroupAria: "El tipo de acorde",
    hint: "Pista",
    notAnAnswer: "Esa no es una de las respuestas. Escribe, por ejemplo, {ex}.",
    hear: "Elige una respuesta para oírla", hearHard: "Elige otra nota u otro tipo para oír la diferencia",
    typeHint: "O escribe tu respuesta y pulsa Enter", typeAria: "Escribe tu respuesta",
    answerWas: "La respuesta era: {name}",
    halfSteps: "{n} semitonos", halfStep1: "1 semitono",
    ...CHORDS,
    chw_sus2: "2.ª suspendida", chw_sus4: "4.ª suspendida", chw_7: "séptima de dominante", chw_maj7: "séptima mayor", chw_m7: "menor séptima", chw_6: "sexta", chw_9: "novena",
  },
  it: {
    title: "Intervle",
    aboutTitle: "Informazioni su Intervle",
    aboutBody: 'Strumenti musicali gratuiti e <a href="{repo}" target="_blank" rel="noopener noreferrer">open source</a> di <a href="{instagram}" target="_blank" rel="noopener noreferrer">Drephie</a>. Niente pubblicità, niente tracciamento, niente viene caricato: tutto funziona nel tuo browser.<br><br>Tre giochi d\'orecchio al giorno, uguali per tutti, con 3 tentativi ciascuno. <strong>Facile</strong>: quanto sono distanti due note (l\'<strong>intervallo</strong>, contato in semitoni: da un tasto del pianoforte al successivo)? <strong>Medio</strong>: conosci la prima nota; di\' qual è la seconda. <strong>Difficile</strong>: conosci la prima nota; poi arriva un accordo intero: scegli la sua nota e il suo tipo (es. Fa♯m7). Non ci arrivi? Il pulsante <strong>Suggerimento</strong> suona l\'accordo una nota alla volta. Un gioco nuovo ogni mezzanotte.',
    aboutCredits: ABOUT_CREDITS.it,
    aboutKeys: "Al computer: Spazio suona il gioco, i tasti numerici rispondono (come sui pulsanti), oppure scrivi la risposta (\"m3\", \"Mi\", \"E\", \"Fa#m7\") e premi Invio. In Giochi passati, ↑ e ↓ passano da un giorno all'altro.",
    supportTitle: "Sostieni Intervle",
    supportBody: "Ti piace il tuo gioco d'orecchio quotidiano? Aiutaci a tenere questi strumenti gratuiti e senza pubblicità, e a crearne di nuovi!",
    askEasy: "Quanto sono distanti le due note?", askMedium: "La prima nota suonata è {note}. Quale nota viene dopo?", askHard: "La prima nota suonata è {note}. Quale accordo viene dopo?", rootAria: "La nota dell'accordo", typeGroupAria: "Il tipo di accordo",
    hint: "Suggerimento",
    notAnAnswer: "Non è una delle risposte. Scrivi, per esempio, {ex}.",
    hear: "Scegli una risposta per ascoltarla", hearHard: "Scegli un'altra nota o un altro tipo per sentire la differenza",
    typeHint: "Oppure scrivi la risposta, poi Invio", typeAria: "Scrivi la risposta",
    answerWas: "La risposta era: {name}",
    halfSteps: "{n} semitoni", halfStep1: "1 semitono",
    ...CHORDS,
    chw_sus2: "seconda sospesa", chw_sus4: "quarta sospesa", chw_7: "settima di dominante", chw_maj7: "settima maggiore", chw_m7: "minore settima", chw_6: "sesta", chw_9: "nona",
  },
});
