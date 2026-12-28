/* stringalong/strings.js: Stringalong's own strings in en, es, it.
 * Merged over HUB_STRINGS (shared/ui/strings.js) and DAILY_STRINGS
 * (shared/ui/daily.js). {patreon}, {instagram} and {repo} are interpolated;
 * {n}, {song}, {by}, {year}, {date} are filled in by stringalong.js.
 */
import { mergeStrings } from '../shared/ui/i18n.js';
import { DAILY_STRINGS } from '../shared/ui/daily.js';

const SALAMANDER = '<a href="https://archive.org/details/SalamanderGrandPianoV3" target="_blank" rel="noopener noreferrer">Salamander Grand Piano</a>';
const BY = '<a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener noreferrer">CC BY 3.0</a>';

export const STRINGALONG_STRINGS = mergeStrings(DAILY_STRINGS, {
  en: {
    title: "Stringalong",
    aboutTitle: "About Stringalong",
    aboutBody: 'A daily melody puzzle: a famous song hides on three small boards, the same for everyone. Draw one line through every pad until the line sings the tune.<br><br>A new song every midnight.',
    helpBody: '<ol class="about-text"><li>Press <strong>Listen</strong> to hear a short tune.</li><li>From the glowing pad, draw one line through <strong>every</strong> pad, in any direction, also diagonally, so that it plays the same tune.</li><li>Slide back whenever you like: it costs nothing.</li><li>When the line can go no further, it sings. That is one <strong>take</strong>. A wrong note drops off, and you carry on from there.</li></ol><h3>Good to know</h3><ul class="about-text"><li>The fuller a pad, the higher its note. In parts 2 and 3 a pad fills up once you touch it.</li><li>A right note can still be the wrong pad, if it leaves others out.</li><li><strong>Hint</strong> shows the next pad. You can’t lose.</li><li>A heart means you finished a part without pressing Listen.</li></ul>',
    aboutCredits: `Every song is in the public domain. Piano sound: ${SALAMANDER} by Alexander Holm, licensed under ${BY}.`,
    helpKeys: "On a computer: Space listens, the arrows go from pad to pad, Enter joins a pad to the line, Backspace takes the last one off, H gives a hint.",
    supportTitle: "Support Stringalong",
    supportBody: "Enjoying your daily song? Help keep these music tools free, ad-free and growing!",
    partsAria: "The three parts", part: "Part {n}", partLocked: "Part {n}: finish the part before it first", boardAria: "The board",
    past: "Songbook", bookNote: "A song’s name shows once its three parts are finished.",
    listen: "Listen", again: "Hear it again", whole: "Whole song", next: "Go to part {n}", hint: "Hint",
    start: "Press Listen. Then draw one line through every pad to play the same tune.", start2: "New tune. The pads are blank now: touch them to find out.", start3: "Last part. One line through every pad.",
    left: "Pads still to join: {n}", stuck: "The line is stuck", stuckMore: "Slide back, or let go to hear it.",
    trap: "Right notes, wrong way", trapMore: "This way leaves pads out. Go back a little and try another.",
    wrongTake: "Good up to here", wrongMore: "Carry on from this pad.", wrongStart: "Not that one", wrongStartMore: "Press Listen again: does the tune go up, down, or stay?",
    won1: "In one take!", wonN: "Got it in {n} takes", heart: "Without listening. What an ear!", hinted: "Next: the glowing pad", hintBack: "The line went back a little: that way leaves pads out.", tip: "The fuller a pad, the higher its note. Start from the glowing one.",
    doneBy: "{by}, {year}", trad: "Traditional, {year}", tradNoYear: "Traditional",
    padBlank: "Pad {n}", padKnown: "Pad {n}, height {h} of {max}", padStart: "start", padOn: "on the line",
    takes1: "1 take", takesN: "{n} takes", hints0: "no hints", hints1: "1 hint", hintsN: "{n} hints", dayStreak: "Days in a row",
  },
  es: {
    title: "Stringalong",
    aboutTitle: "Acerca de Stringalong",
    aboutBody: 'Un reto diario de melodías: una canción famosa se esconde en tres tableros pequeños, los mismos para todo el mundo. Dibuja una sola línea por todos los botones hasta que la línea cante la melodía.<br><br>Una canción nueva cada medianoche.',
    helpBody: '<ol class="about-text"><li>Pulsa <strong>Escuchar</strong> para oír una melodía corta.</li><li>Desde el botón que brilla, dibuja una sola línea que pase por <strong>todos</strong> los botones, en cualquier dirección, también en diagonal, para que suene la misma melodía.</li><li>Puedes volver atrás cuando quieras: no cuesta nada.</li><li>Cuando la línea no puede seguir, canta. Eso es una <strong>toma</strong>. La nota equivocada se cae y sigues desde ahí.</li></ol><h3>Conviene saber</h3><ul class="about-text"><li>Cuanto más lleno está un botón, más aguda es su nota. En las partes 2 y 3 un botón se llena cuando lo tocas.</li><li>Una nota correcta puede estar en el botón equivocado, si deja otros fuera.</li><li><strong>Pista</strong> muestra el siguiente botón. No se puede perder.</li><li>Un corazón significa que terminaste una parte sin pulsar Escuchar.</li></ul>',
    aboutCredits: `Todas las canciones son de dominio público. Sonido del piano: ${SALAMANDER} de Alexander Holm, con licencia ${BY}.`,
    helpKeys: "Con el teclado: la barra espaciadora escucha, las flechas van de botón en botón, Enter une un botón a la línea, Retroceso quita el último, H da una pista.",
    supportTitle: "Apoya Stringalong",
    supportBody: "¿Te gusta tu canción de cada día? Ayuda a que estas herramientas sigan siendo gratuitas, sin anuncios y creciendo.",
    partsAria: "Las tres partes", part: "Parte {n}", partLocked: "Parte {n}: termina antes la parte anterior", boardAria: "El tablero",
    past: "Cancionero", bookNote: "El nombre de una canción aparece cuando terminas sus tres partes.",
    listen: "Escuchar", again: "Oírla otra vez", whole: "Canción entera", next: "Ir a la parte {n}", hint: "Pista",
    start: "Pulsa Escuchar. Luego dibuja una línea por todos los botones para tocar la misma melodía.", start2: "Otra melodía. Ahora los botones están vacíos: tócalos para descubrirlos.", start3: "Última parte. Una sola línea por todos los botones.",
    left: "Botones por unir: {n}", stuck: "La línea no puede seguir", stuckMore: "Vuelve atrás, o suelta para oírla.",
    trap: "Notas correctas, otro camino", trapMore: "Así quedan botones fuera. Vuelve un poco atrás y prueba otro.",
    wrongTake: "Bien hasta aquí", wrongMore: "Sigue desde este botón.", wrongStart: "Ese no", wrongStartMore: "Pulsa Escuchar otra vez: ¿la melodía sube, baja o sigue igual?",
    won1: "¡En una sola toma!", wonN: "Conseguido en {n} tomas", heart: "Sin escuchar. ¡Qué oído!", hinted: "El siguiente: el botón que brilla", hintBack: "La línea volvió un poco atrás: por ahí quedaban botones fuera.", tip: "Cuanto más lleno, más aguda la nota. Empieza por el botón que brilla.",
    doneBy: "{by}, {year}", trad: "Tradicional, {year}", tradNoYear: "Tradicional",
    padBlank: "Botón {n}", padKnown: "Botón {n}, altura {h} de {max}", padStart: "inicio", padOn: "en la línea",
    takes1: "1 toma", takesN: "{n} tomas", hints0: "sin pistas", hints1: "1 pista", hintsN: "{n} pistas", dayStreak: "Días seguidos",
  },
  it: {
    title: "Stringalong",
    aboutTitle: "Informazioni su Stringalong",
    aboutBody: 'Un gioco quotidiano di melodie: una canzone famosa si nasconde in tre piccole griglie, uguali per tutti. Disegna una sola linea attraverso tutti i tasti, finché la linea canta la melodia.<br><br>Una canzone nuova ogni mezzanotte.',
    helpBody: '<ol class="about-text"><li>Premi <strong>Ascolta</strong> per sentire una breve melodia.</li><li>Dal tasto che brilla, disegna una sola linea che passi per <strong>tutti</strong> i tasti, in ogni direzione, anche in diagonale, per suonare la stessa melodia.</li><li>Puoi tornare indietro quando vuoi: non costa niente.</li><li>Quando la linea non può più andare avanti, canta. Questa è una <strong>ripresa</strong>. La nota sbagliata cade e continui da lì.</li></ol><h3>Buono a sapersi</h3><ul class="about-text"><li>Più un tasto è pieno, più la sua nota è acuta. Nelle parti 2 e 3 un tasto si riempie quando lo tocchi.</li><li>Una nota giusta può essere sul tasto sbagliato, se ne lascia fuori altri.</li><li><strong>Indizio</strong> mostra il tasto successivo. Non si può perdere.</li><li>Un cuore vuol dire che hai finito una parte senza premere Ascolta.</li></ul>',
    aboutCredits: `Tutte le canzoni sono di pubblico dominio. Suono del pianoforte: ${SALAMANDER} di Alexander Holm, con licenza ${BY}.`,
    helpKeys: "Con la tastiera: Spazio ascolta, le frecce vanno da un tasto all’altro, Invio unisce un tasto alla linea, Backspace toglie l’ultimo, H dà un indizio.",
    supportTitle: "Sostieni Stringalong",
    supportBody: "Ti piace la tua canzone quotidiana? Aiuta questi strumenti a restare gratuiti, senza pubblicità e a crescere!",
    partsAria: "Le tre parti", part: "Parte {n}", partLocked: "Parte {n}: prima finisci la parte precedente", boardAria: "La griglia",
    past: "Canzoniere", bookNote: "Il nome di una canzone compare quando finisci le sue tre parti.",
    listen: "Ascolta", again: "Risentila", whole: "Canzone intera", next: "Vai alla parte {n}", hint: "Indizio",
    start: "Premi Ascolta. Poi disegna una linea attraverso tutti i tasti per suonare la stessa melodia.", start2: "Un’altra melodia. Ora i tasti sono vuoti: toccali per scoprirli.", start3: "Ultima parte. Una sola linea attraverso tutti i tasti.",
    left: "Tasti ancora da unire: {n}", stuck: "La linea è bloccata", stuckMore: "Torna indietro, o solleva il dito per sentirla.",
    trap: "Note giuste, strada sbagliata", trapMore: "Così restano fuori dei tasti. Torna un po’ indietro e provane un’altra.",
    wrongTake: "Bene fin qui", wrongMore: "Continua da questo tasto.", wrongStart: "Non è quello", wrongStartMore: "Premi di nuovo Ascolta: la melodia sale, scende o resta uguale?",
    won1: "In una sola ripresa!", wonN: "Ce l’hai fatta in {n} riprese", heart: "Senza ascoltare, che orecchio!", hinted: "Il prossimo: il tasto che brilla", hintBack: "La linea è tornata un po’ indietro: di lì restavano fuori dei tasti.", tip: "Più un tasto è pieno, più la nota è acuta. Parti da quello che brilla.",
    doneBy: "{by}, {year}", trad: "Tradizionale, {year}", tradNoYear: "Tradizionale",
    padBlank: "Tasto {n}", padKnown: "Tasto {n}, altezza {h} di {max}", padStart: "inizio", padOn: "sulla linea",
    takes1: "1 ripresa", takesN: "{n} riprese", hints0: "nessun indizio", hints1: "1 indizio", hintsN: "{n} indizi", dayStreak: "Giorni di fila",
  },
});
