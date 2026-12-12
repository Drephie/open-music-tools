/* chord-finder/strings.js: the Chord Finder's own strings in en, es, it.
 * Merged over HUB_STRINGS (shared/ui/strings.js) and over the BPM & Key
 * Finder's strings, whose song-giving, listening, YouTube and error texts it
 * shares (bpm-key-finder/strings.js). {patreon}, {instagram} and {repo} are
 * interpolated; {time}, {chord}, {n} are filled in by chord-finder.js.
 */
import { FINDER_STRINGS } from '../bpm-key-finder/strings.js';

// What the two tools share (the BPM & Key Finder's wording).
const SHARED = ['aboutCredits', 'chooseSong', 'privacyLine', 'dropHint', 'youtubeTip', 'ytLabel', 'ytLoad', 'ytBad', 'ytClose', 'ytTip', 'ytWhole',
  'listeningLong', 'ytBusyTip', 'sourceYoutube', 'reading', 'loadingEngine', 'listeningFor', 'stopEarly', 'cancel', 'keyLabel', 'major', 'minor',
  'tooShort', 'badFile', 'tabDenied', 'tabNoAudio', 'unsupported', 'heardTooLittle', 'positionAria', 'play', 'pause', 'anotherSong',
  'names', 'namesSolfege', 'namesLetters', 'nothingFound'];
const PIANO = {
  en: 'Piano sound: <a href="https://archive.org/details/SalamanderGrandPianoV3" target="_blank" rel="noopener noreferrer">Salamander Grand Piano</a> by Alexander Holm, licensed under <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener noreferrer">CC BY 3.0</a>.',
  es: 'Sonido de piano: <a href="https://archive.org/details/SalamanderGrandPianoV3" target="_blank" rel="noopener noreferrer">Salamander Grand Piano</a> de Alexander Holm, con licencia <a href="https://creativecommons.org/licenses/by/3.0/deed.es" target="_blank" rel="noopener noreferrer">CC BY 3.0</a>.',
  it: 'Suono di pianoforte: <a href="https://archive.org/details/SalamanderGrandPianoV3" target="_blank" rel="noopener noreferrer">Salamander Grand Piano</a> di Alexander Holm, con licenza <a href="https://creativecommons.org/licenses/by/3.0/deed.it" target="_blank" rel="noopener noreferrer">CC BY 3.0</a>.',
};
const shared = (lang) => ({ ...Object.fromEntries(SHARED.map((k) => [k, FINDER_STRINGS[lang][k]])), aboutCredits: FINDER_STRINGS[lang].aboutCredits + '<br>' + PIANO[lang] });

export const CHORD_STRINGS = {
  en: {
    ...shared('en'),
    title: "Chord Finder",
    aboutTitle: "About the Chord Finder",
    aboutBody: 'Free, <a href="{repo}" target="_blank" rel="noopener noreferrer">open-source</a> music tools by <a href="{instagram}" target="_blank" rel="noopener noreferrer">Drephie</a>. No ads, no trackers, nothing uploaded: everything runs in your browser.<br><br>Finds the <strong>chords</strong> of a song beat by beat, listening to the bass first, and the <strong>key</strong> (the note and scale the song feels at home in). It gets most chords right, not all: trust your ears. Tap a chord to go there, tap it again to fix it, and turn on "Play the chords too" to check by ear. Your song and your changes are never uploaded or kept: copy the chords before you leave.',
    aboutKeys: "On a computer: Space plays or pauses, ← and → go to the previous or next chord, E fixes the chord playing, O chooses a file.",
    supportTitle: "Support the Chord Finder",
    supportBody: "Found your chords? Help keep these music tools free, ad-free and growing!",
    chooseHint: "An MP3, WAV or other song file from your device",
    ytFind: "Find the chords", ytWholeHint: "Find listens to 30 seconds. The whole song takes up to 10 minutes.",
    listening: "Finding the chords…",
    failed: "Something went wrong while listening. Try again, or try another file.",
    nowLabel: "Now", nextLabel: "Next", chordsTitle: "Chords",
    prevAria: "Previous chord", nextAria: "Next chord",
    chordSounds: "Play the chords too", chordSoundsHint: "A soft piano plays each chord with the song, to check it by ear.",
    loadingPiano: "Loading the piano…",
    copyChords: "Copy chords", copied: "Chords copied. Paste them anywhere.", copyFailed: "Couldn't copy here. Select the chords and copy them by hand.",
    undo: "Undo", sheetHint: "Tap a chord to go there. Tap it again to fix it.",
    noChords: "No chords found (only drums or speech?).",
    cardAria: "{chord} at {time}", cardFixed: "fixed by you",
    editTitle: "Fix the chord at {time}", rootLabel: "Note", typeLabel: "Type", bassLabel: "Bass note (lowest)", bassSame: "Same as the chord",
    hearIt: "Hear it", joinNext: "Join with the next", done: "Done",
    tMaj: "major", tMin: "minor", t7: "7", tM7: "m7", tMaj7: "maj7", tDim: "dim", tSus4: "sus4", tNone: "No chord", noChord: "No chord",
  },
  es: {
    ...shared('es'),
    title: "Detector de acordes",
    aboutTitle: "Acerca del Detector de acordes",
    aboutBody: 'Herramientas musicales gratuitas y <a href="{repo}" target="_blank" rel="noopener noreferrer">de código abierto</a> de <a href="{instagram}" target="_blank" rel="noopener noreferrer">Drephie</a>. Sin anuncios, sin rastreadores y sin subir nada: todo funciona en tu navegador.<br><br>Encuentra los <strong>acordes</strong> de una canción pulso a pulso, escuchando primero el bajo, y la <strong>tonalidad</strong> (la nota y la escala en las que la canción se siente en casa). Acierta la mayoría de los acordes, no todos: fíate de tu oído. Toca un acorde para ir allí, tócalo otra vez para corregirlo, y activa "Tocar también los acordes" para comprobarlo de oído. Tu canción y tus cambios nunca se suben ni se guardan: copia los acordes antes de irte.',
    aboutKeys: "En el ordenador: Espacio reproduce o pausa, ← y → van al acorde anterior o siguiente, E corrige el acorde que suena, O elige un archivo.",
    supportTitle: "Apoya el Detector de acordes",
    supportBody: "¿Encontraste tus acordes? ¡Ayuda a que estas herramientas musicales sigan gratis, sin anuncios y creciendo!",
    chooseHint: "Un MP3, WAV u otro archivo de audio de tu dispositivo",
    ytFind: "Encontrar los acordes", ytWholeHint: "Encontrar escucha 30 segundos. La canción entera tarda hasta 10 minutos.",
    listening: "Buscando los acordes…",
    failed: "Algo salió mal al escuchar. Inténtalo de nuevo o prueba con otro archivo.",
    nowLabel: "Ahora", nextLabel: "Después", chordsTitle: "Acordes",
    prevAria: "Acorde anterior", nextAria: "Acorde siguiente",
    chordSounds: "Tocar también los acordes", chordSoundsHint: "Un piano suave toca cada acorde con la canción, para comprobarlo de oído.",
    loadingPiano: "Cargando el piano…",
    copyChords: "Copiar acordes", copied: "Acordes copiados. Pégalos donde quieras.", copyFailed: "Aquí no se pudo copiar. Selecciona los acordes y cópialos a mano.",
    undo: "Deshacer", sheetHint: "Toca un acorde para ir allí. Tócalo otra vez para corregirlo.",
    noChords: "No se encontraron acordes (¿solo batería o voz hablada?).",
    cardAria: "{chord} en {time}", cardFixed: "corregido por ti",
    editTitle: "Corregir el acorde en {time}", rootLabel: "Nota", typeLabel: "Tipo", bassLabel: "Nota del bajo (la más grave)", bassSame: "La del acorde",
    hearIt: "Escucharlo", joinNext: "Unir con el siguiente", done: "Listo",
    tMaj: "mayor", tMin: "menor", t7: "7", tM7: "m7", tMaj7: "maj7", tDim: "dim", tSus4: "sus4", tNone: "Sin acorde", noChord: "Sin acorde",
  },
  it: {
    ...shared('it'),
    title: "Trova accordi",
    aboutTitle: "Informazioni su Trova accordi",
    aboutBody: 'Strumenti musicali gratuiti e <a href="{repo}" target="_blank" rel="noopener noreferrer">open source</a> di <a href="{instagram}" target="_blank" rel="noopener noreferrer">Drephie</a>. Niente pubblicità, niente tracciamento, niente caricato online: tutto funziona nel tuo browser.<br><br>Trova gli <strong>accordi</strong> di una canzone battito per battito, ascoltando prima il basso, e la <strong>tonalità</strong> (la nota e la scala in cui la canzone si sente a casa). Indovina la maggior parte degli accordi, non tutti: fidati delle tue orecchie. Tocca un accordo per andarci, toccalo di nuovo per correggerlo, e attiva "Suona anche gli accordi" per controllare a orecchio. La tua canzone e le tue modifiche non vengono mai caricate né salvate: copia gli accordi prima di uscire.',
    aboutKeys: "Al computer: Spazio avvia o mette in pausa, ← e → vanno all'accordo precedente o successivo, E corregge l'accordo che suona, O sceglie un file.",
    supportTitle: "Sostieni Trova accordi",
    supportBody: "Hai trovato i tuoi accordi? Aiuta questi strumenti musicali a restare gratuiti, senza pubblicità e a crescere!",
    chooseHint: "Un MP3, WAV o altro file audio dal tuo dispositivo",
    ytFind: "Trova gli accordi", ytWholeHint: "Trova ascolta 30 secondi. La canzone intera richiede fino a 10 minuti.",
    listening: "Cerco gli accordi…",
    failed: "Qualcosa è andato storto durante l'ascolto. Riprova, o prova un altro file.",
    nowLabel: "Ora", nextLabel: "Dopo", chordsTitle: "Accordi",
    prevAria: "Accordo precedente", nextAria: "Accordo successivo",
    chordSounds: "Suona anche gli accordi", chordSoundsHint: "Un pianoforte leggero suona ogni accordo con la canzone, per controllarlo a orecchio.",
    loadingPiano: "Carico il pianoforte…",
    copyChords: "Copia accordi", copied: "Accordi copiati. Incollali dove vuoi.", copyFailed: "Qui non si può copiare. Seleziona gli accordi e copiali a mano.",
    undo: "Annulla", sheetHint: "Tocca un accordo per andarci. Toccalo di nuovo per correggerlo.",
    noChords: "Nessun accordo trovato (solo batteria o parlato?).",
    cardAria: "{chord} a {time}", cardFixed: "corretto da te",
    editTitle: "Correggi l'accordo a {time}", rootLabel: "Nota", typeLabel: "Tipo", bassLabel: "Nota al basso (la più grave)", bassSame: "Quella dell'accordo",
    hearIt: "Ascoltalo", joinNext: "Unisci al successivo", done: "Fatto",
    tMaj: "maggiore", tMin: "minore", t7: "7", tM7: "m7", tMaj7: "maj7", tDim: "dim", tSus4: "sus4", tNone: "Nessun accordo", noChord: "Nessun accordo",
  },
};
