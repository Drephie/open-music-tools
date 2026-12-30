/* shared/ui/strings.js: strings every tool in the hub uses, in en, es, it.
 *
 *   HUB_STRINGS = { en: {...}, es: {...}, it: {...} }
 *
 * Merge them under a tool's own strings with mergeStrings() from
 * shared/ui/i18n.js. Keys stay as they were in Choordination, so its
 * data-i18n attributes keep working. Interval names (iv0..iv12) are shared by
 * the Piano and the Ear Trainer. A tool-specific string (anything that
 * names the tool or its features) belongs in the tool, not here.
 */

export const HUB_STRINGS = {
  en: {
    learnSong: "Learn a song", songFailed: "Learn a song couldn’t open. Check your connection and try again.",
    songCredits: 'Learn a song: the chords are heard by <a href="https://github.com/music-x-lab/ISMIR2019-Large-Vocabulary-Chord-Recognition" target="_blank" rel="noopener noreferrer">lv-chordia</a> (Junyan Jiang, Ke Chen, Wei Li, Gus Xia), the beats by <a href="https://github.com/CPJKU/beat_this" target="_blank" rel="noopener noreferrer">Beat This!</a> (Francesco Foscarin, Jan Schlüter, Gerhard Widmer), the voice is separated by <a href="https://github.com/ZFTurbo/Music-Source-Separation-Training" target="_blank" rel="noopener noreferrer">SC-Former</a> (Roman Solovyev’s collection), the words are heard by <a href="https://github.com/openai/whisper" target="_blank" rel="noopener noreferrer">Whisper</a> (OpenAI), all run by <a href="https://onnxruntime.ai" target="_blank" rel="noopener noreferrer">ONNX Runtime</a> (Microsoft); songs are slowed down by <a href="https://signalsmith-audio.co.uk/code/stretch/" target="_blank" rel="noopener noreferrer">Signalsmith Stretch</a> (Geraint Luff). All MIT licensed. The key is found by <a href="https://essentia.upf.edu" target="_blank" rel="noopener noreferrer">Essentia.js</a> (Music Technology Group, Universitat Pompeu Fabra), AGPL-3.0. YouTube videos play in YouTube’s own player.',
    // Hub footer and links
    supportLink: "Support on Patreon", designedBy: "Designed by",
    privacyLink: "Privacy", termsLink: "Terms",
    // Common controls
    lang: "Language", vol: "Master Volume", closeAria: "Close", cardAria: "Show the lesson’s card", retry: "Retry", waitReady: "Ready",
    settings: "Settings", about: "About", help: "How it works", home: "Home: all the tools",
    // The "!" of what is still being worked on, and "Report a bug" in Settings (shared/ui/bug-report.js)
    devLabel: "Under development", devTool: "This tool is still under development and may break at any point. Bug reports and feedback are welcome.", devInstrument: "This instrument is still under development and may break at any point. Bug reports and feedback are welcome.", devCourse: "This course is still under development and may break at any point. Bug reports and feedback are welcome.",
    bugReport: "Report a bug", bugAsk: "What went wrong?", bugNote: "With your words we send the page you are on, your browser and screen size, this page’s settings, any errors, and the last 20 things you tapped, pressed or changed here. Never your sound, your pictures, your songs or other text you typed.", bugWith: "See and change what is sent", bugWithNote: "This is all of it. Delete anything you don’t want to share, or everything.", bugAnon: "Drephie can’t reply, so please leave out names and contact details.", bugSend: "Send", bugSending: "Sending…", bugSent: "Sent. Thank you!", bugFail: "It couldn’t be sent. Check your connection and try again, or copy it.", bugCopy: "Copy", bugCopied: "Copied", bugBack: "Back",
    // Move my progress (move-progress.js), in the four courses
    moveBtn: "Move my progress", moveSendH: "To another device", moveSend: "Point the other device’s camera at this code. It opens this course there, with your stars.", moveCode: "QR code with your progress", moveHave: "Stars in it:", moveNone: "There are no stars on this device yet.",
    moveShare: "Send the link", moveCopy: "Copy the link", moveFile: "Save as a file", moveGetH: "To this device", moveGet: "Open “Move my progress” on the other device and scan its code with this one. Or paste its link here:", movePaste: "The link from the other device",
    moveOpen: "Open", movePick: "Open a saved file", moveHome: "On an iPhone or iPad, do you open this course from your home screen? Then paste the link: a scanned code opens in Safari, which keeps its own stars.", movePrivate: "It moves the stars of every course. They are inside the link itself: they never reach our site, and there is no account. Later progress doesn’t follow by itself: move it again when you switch.", moveFound: "Here is the progress from your other device. Add it to this one?", moveKeep: "Nothing you have here is lost: every lesson keeps its best stars. Streaks and cards come along too.",
    moveStars: "Stars", moveHere: "Here now", moveAfter: "After", moveAdd: "Add it", moveNot: "Not now", moveSame: "This device already has all of it.",
    moveDone: "Added. Stars on this device now:", moveOk: "OK", moveBad: "That isn’t a whole “Move my progress” link. Copy it again on the other device and paste all of it.", moveBadFile: "There is no progress in that file. Choose the one you saved with “Save as a file”.", moveNewer: "The other device has a newer version of the site. Close this page, wait a minute and open the link again.", moveBlocked: "This browser doesn’t let the site save anything, so nothing was added. Try outside a private window.",
    moveTheory: "Music Theory", moveEar: "Ear Trainer", moveHarmony: "Harmony Trainer",
    // Patreon window (shared/ui/page.js createSupportPrompt)
    aboutSite: 'Free, <a href="{repo}" target="_blank" rel="noopener noreferrer">open-source</a> music tools by <a href="{instagram}" target="_blank" rel="noopener noreferrer">Drephie</a>. No ads, no trackers, nothing uploaded: everything runs in your browser.',   // every tool's About window
    supportContinue: "Continue", supportWait: "Continue in {s} s…",
    // Themes (shared/ui/themes.css)
    seasonNote: "New for the holidays: a Christmas theme, here until 27 December.", theme: "Theme", themeLiquid: "Liquid Glass", themeY2k: "Y2K Cyber", themePink: "Soft Pink", themeBw: "Monochrome", themeRetro: "Retro CRT", themeRouge: "Rouge", themeSnap: "Retrosnap", themeChristmas: "Christmas",
    // Instrument rack (shared/sound.js INSTRUMENTS)
    inst: "Instrument Rack", instPiano: "Grand Piano", instEpiano: "Classic Electric Piano", instEsynth: "Electric Synth", instPad: "Smooth Analog Pad", instOrgan: "Warm Organ", instHarp: "Dream Harp", instDreamy: "Dreamy Synth",
    // Metronome sounds (shared/transport.js CLICK_SOUNDS)
    metClick: "Click", metBeep: "Beep", metWood: "Wood", metHat: "Hi-hat",
    // Camera picture (shared/camera-look.js, the camera tools)
    // While listening: nothing has come in for a while (shared/ui/hearing.js)
    micQuiet: "Can’t hear anything yet. Is the microphone on and not muted?",
    // The microphone doesn't work, and no setting says why (shared/ui/mic-notice.js)
    // Refused: with a mouse, on a touch screen, by the computer itself (micErrorKey in shared/ui/mic-notice.js)
    errDenied: "The microphone is blocked. Click the icon next to the web address, allow the microphone, then click {button}.",
    errDeniedTouch: "The microphone is blocked. Tap the icon next to the web address (on an iPhone: aA, then Website Settings), set the microphone to Allow, then tap {button}.",
    errDeniedSystem: "This computer doesn’t let your browser use the microphone. Allow it in the computer’s privacy settings, then click {button}.",
    camDenied: "The camera is blocked. Click the icon next to the web address, allow the camera, then click Retry. All video stays on your device.",
    micAgain: "Try again",
    // A recording (shared/recorder.js, shared/ui/save-take.js)
    recFailed: "The recording didn’t work. Try again, or choose Audio only.", takeReady: "Your recording is ready.", takeShare: "Save or share", takeDownload: "Download",
    micSilent: "No sound is coming from the microphone. Another app or another page may be using it: close it, then try again.",
    micNoAnswer: "The browser hasn’t opened the microphone. If it’s asking you about it, choose Allow. Then try again.",
    micStopped: "The microphone stopped. Try again to go on.",
    micNoVoice: "Your voice isn’t being recorded: the microphone is blocked or sends no sound. The instruments are still recorded.",
    camLook: "Camera picture", camBrightness: "Brightness", camContrast: "Contrast", camSaturation: "Saturation", camHue: "Hue", camNoise: "Noise", camReset: "Reset the picture",
    // A camera that didn't start, other than refused (shared/media-errors.js cameraErrorKey; refused is the tool's own errCamera)
    camNone: "No camera was found. Connect one, then press Retry, or play without the camera.",
    camBusy: "Another app is using the camera (a video call, perhaps). Close it, then press Retry.",
    camInsecure: "The camera only works on a secure page. Open this page from its https address.",
    camFailed: "The camera couldn’t start. Press Retry to try again, or play without the camera.",
    // Interval names by semitones (shared/theory.js INTERVAL_SHORT; iv0 and iv12 are the octave)
    iv0: "octave", iv1: "minor 2nd", iv2: "major 2nd", iv3: "minor 3rd", iv4: "major 3rd", iv5: "perfect 4th", iv6: "tritone",
    iv7: "perfect 5th", iv8: "minor 6th", iv9: "major 6th", iv10: "minor 7th", iv11: "major 7th", iv12: "octave",
    // The courses' streak, daily goal and path (shared/streak.js, shared/ui/course-path.js: the Ear Trainer, the Harmony Trainer)
    goalLabel: "Daily goal (lessons)", streakShort: "Streak: {n}", goalShort: "{n}/{g} today", streakAria: "{n} days in a row", goalAria: "Today: {n} of {g} lessons", goalDone: "Goal done", sectionN: "Section {n}",
    pathAria: "Lessons: the left and right arrows go from one to the next",
    // The voice types, and finding yours by talking (voice-finder.js)
    voice_soprano: "Soprano", voice_mezzo: "Mezzo-soprano", voice_alto: "Alto", voice_tenor: "Tenor", voice_baritone: "Baritone", voice_bass: "Bass",
    findBtn: "Don’t know your voice type?",
    findHow: "Tap Listen and talk for 5 seconds in your everyday voice, for example count from 1 to 10. Nothing is recorded or kept.",
    findGo: "Listen", findAgain: "Listen again", findListening: "Keep talking… {n}",
    findNothing: "We couldn’t hear you talking. Try again a little closer to the microphone.",
    findResult: "From how you talk, start with {voice}. The notes stay in the easy middle of your voice, never at the top or bottom. You can always change it.",
    checkpoint: "Checkpoint", type_meet: "Meet", type_practise: "Practise", type_mix: "Mix", nodeLocked: "{name}, locked", nodeStars: "{name}, {s} of 3 stars", dayN: "Day {n}!", goalReached: "Goal reached!", goalOf: "Today: {n} of {g}", lockTip: "First finish “{name}”", courseFinished: "Course finished. Repeat any lesson to keep it fresh.", toFix: "{n} to fix", backCourse: "Back to the course", again: "Again", wrong: "Not quite", right: "Right!",
  },
  es: {
    learnSong: "Aprende una canción", songFailed: "No se pudo abrir Aprende una canción. Comprueba tu conexión e inténtalo de nuevo.",
    songCredits: 'Aprende una canción: los acordes los escucha <a href="https://github.com/music-x-lab/ISMIR2019-Large-Vocabulary-Chord-Recognition" target="_blank" rel="noopener noreferrer">lv-chordia</a> (Junyan Jiang, Ke Chen, Wei Li, Gus Xia) y el pulso <a href="https://github.com/CPJKU/beat_this" target="_blank" rel="noopener noreferrer">Beat This!</a> (Francesco Foscarin, Jan Schlüter, Gerhard Widmer), la voz la separa <a href="https://github.com/ZFTurbo/Music-Source-Separation-Training" target="_blank" rel="noopener noreferrer">SC-Former</a> (de la colección de Roman Solovyev) y la letra la escucha <a href="https://github.com/openai/whisper" target="_blank" rel="noopener noreferrer">Whisper</a> (OpenAI), todos con <a href="https://onnxruntime.ai" target="_blank" rel="noopener noreferrer">ONNX Runtime</a> (Microsoft); las canciones las ralentiza <a href="https://signalsmith-audio.co.uk/code/stretch/" target="_blank" rel="noopener noreferrer">Signalsmith Stretch</a> (Geraint Luff). Todos con licencia MIT. La tonalidad la encuentra <a href="https://essentia.upf.edu" target="_blank" rel="noopener noreferrer">Essentia.js</a> (Music Technology Group, Universitat Pompeu Fabra), AGPL-3.0. Los vídeos de YouTube suenan en el reproductor de YouTube.',
    // Hub footer and links
    supportLink: "Apóyanos en Patreon", designedBy: "Diseñado por",
    privacyLink: "Privacidad", termsLink: "Condiciones",
    // Common controls
    lang: "Idioma", vol: "Volumen", closeAria: "Cerrar", cardAria: "Ver la ficha de la lección", retry: "Reintentar", waitReady: "Listo",
    settings: "Ajustes", about: "Información", help: "Cómo funciona", home: "Inicio: todas las herramientas",
    // The "!" of what is still being worked on, and "Report a bug" in Settings (shared/ui/bug-report.js)
    devLabel: "En desarrollo", devTool: "Esta herramienta sigue en desarrollo y puede fallar en cualquier momento. Agradecemos avisos de errores y sugerencias.", devInstrument: "Este instrumento sigue en desarrollo y puede fallar en cualquier momento. Agradecemos avisos de errores y sugerencias.", devCourse: "Este curso sigue en desarrollo y puede fallar en cualquier momento. Agradecemos avisos de errores y sugerencias.",
    bugReport: "Informar de un error", bugAsk: "¿Qué ha fallado?", bugNote: "Con tus palabras enviamos la página en la que estás, tu navegador y el tamaño de la pantalla, los ajustes de esta página, los errores que haya y las últimas 20 cosas que tocaste, pulsaste o cambiaste aquí. Nunca tu sonido, tus imágenes, tus canciones ni otros textos que escribiste.", bugWith: "Ver y cambiar lo que se envía", bugWithNote: "Esto es todo. Borra lo que no quieras compartir, o bórralo entero.", bugAnon: "Drephie no puede responder, así que no incluyas nombres ni datos de contacto.", bugSend: "Enviar", bugSending: "Enviando…", bugSent: "Enviado. ¡Gracias!", bugFail: "No se pudo enviar. Revisa tu conexión y vuelve a intentarlo, o cópialo.", bugCopy: "Copiar", bugCopied: "Copiado", bugBack: "Volver",
    // Move my progress (move-progress.js), in the four courses
    moveBtn: "Llevar mi progreso", moveSendH: "A otro dispositivo", moveSend: "Apunta con la cámara del otro dispositivo a este código. Allí se abre este curso, con tus estrellas.", moveCode: "Código QR con tu progreso", moveHave: "Estrellas que lleva:", moveNone: "En este dispositivo aún no hay estrellas.",
    moveShare: "Enviar el enlace", moveCopy: "Copiar el enlace", moveFile: "Guardar en un archivo", moveGetH: "A este dispositivo", moveGet: "Abre «Llevar mi progreso» en el otro dispositivo y escanea su código con este. O pega aquí su enlace:", movePaste: "El enlace del otro dispositivo",
    moveOpen: "Abrir", movePick: "Abrir un archivo guardado", moveHome: "En un iPhone o iPad, ¿abres este curso desde la pantalla de inicio? Entonces pega el enlace: un código escaneado se abre en Safari, que guarda sus propias estrellas.", movePrivate: "Lleva las estrellas de todos los cursos. Van dentro del propio enlace: nunca llegan a nuestro sitio y no hay ninguna cuenta. Lo que avances después no pasa solo: vuelve a llevarlo cuando cambies de dispositivo.", moveFound: "Este es el progreso de tu otro dispositivo. ¿Lo añades a este?", moveKeep: "No se pierde nada de lo que tienes aquí: cada lección conserva sus mejores estrellas. También vienen las rachas y las cartas.",
    moveStars: "Estrellas", moveHere: "Aquí ahora", moveAfter: "Después", moveAdd: "Añadir", moveNot: "Ahora no", moveSame: "Este dispositivo ya lo tiene todo.",
    moveDone: "Añadido. Estrellas que hay ahora en este dispositivo:", moveOk: "Vale", moveBad: "Ese no es un enlace completo de «Llevar mi progreso». Cópialo otra vez en el otro dispositivo y pégalo entero.", moveBadFile: "En ese archivo no hay ningún progreso. Elige el que guardaste con «Guardar en un archivo».", moveNewer: "El otro dispositivo tiene una versión más nueva del sitio. Cierra esta página, espera un minuto y vuelve a abrir el enlace.", moveBlocked: "Este navegador no deja que el sitio guarde nada, así que no se ha añadido nada. Prueba fuera de una ventana privada.",
    moveTheory: "Teoría musical", moveEar: "Oído musical", moveHarmony: "Armonías vocales",
    // Patreon window (shared/ui/page.js createSupportPrompt)
    aboutSite: 'Herramientas musicales gratuitas y <a href="{repo}" target="_blank" rel="noopener noreferrer">de código abierto</a> de <a href="{instagram}" target="_blank" rel="noopener noreferrer">Drephie</a>. Sin anuncios, sin rastreadores y sin subir nada: todo funciona en tu navegador.',   // every tool's About window
    supportContinue: "Continuar", supportWait: "Continuar en {s} s…",
    // Themes (shared/ui/themes.css)
    seasonNote: "Novedad para las fiestas: un tema de Navidad, disponible hasta el 27 de diciembre.", theme: "Tema", themeLiquid: "Cristal líquido", themeY2k: "Cyber Y2K", themePink: "Rosa suave", themeBw: "Monocromo", themeRetro: "CRT Retro", themeRouge: "Rouge", themeSnap: "Retrosnap", themeChristmas: "Navidad",
    // Instrument rack (shared/sound.js INSTRUMENTS)
    inst: "Instrumento", instPiano: "Piano de cola", instEpiano: "Piano eléctrico clásico", instEsynth: "Sintetizador eléctrico", instPad: "Pad analógico suave", instOrgan: "Órgano cálido", instHarp: "Arpa de ensueño", instDreamy: "Sintetizador soñador",
    // Metronome sounds (shared/transport.js CLICK_SOUNDS)
    metClick: "Clic", metBeep: "Bip", metWood: "Madera", metHat: "Hi-hat",
    micQuiet: "Todavía no se oye nada. ¿El micrófono está encendido y sin silenciar?",
    // The microphone doesn't work, and no setting says why (shared/ui/mic-notice.js)
    // Refused: with a mouse, on a touch screen, by the computer itself (micErrorKey in shared/ui/mic-notice.js)
    errDenied: "El micrófono está bloqueado. Haz clic en el icono junto a la dirección web, permite el micrófono y haz clic en {button}.",
    errDeniedTouch: "El micrófono está bloqueado. Pulsa el icono junto a la dirección web (en un iPhone: aA y luego Ajustes del sitio web), pon el micrófono en Permitir y pulsa {button}.",
    errDeniedSystem: "Tu sistema no permite que tu navegador use el micrófono. Permítelo en los ajustes de privacidad del sistema y haz clic en {button}.",
    camDenied: "La cámara está bloqueada. Haz clic en el icono junto a la dirección web, permite la cámara y haz clic en Reintentar. Todo el vídeo se queda en tu dispositivo.",
    micAgain: "Volver a intentarlo",
    // A recording (shared/recorder.js, shared/ui/save-take.js)
    recFailed: "La grabación no ha funcionado. Vuelve a intentarlo o elige Solo audio.", takeReady: "Tu grabación está lista.", takeShare: "Guardar o compartir", takeDownload: "Descargar",
    micSilent: "El micrófono no envía ningún sonido. Puede que lo esté usando otra app u otra página: ciérrala y vuelve a intentarlo.",
    micNoAnswer: "El navegador no ha abierto el micrófono. Si te está preguntando por él, elige Permitir. Después vuelve a intentarlo.",
    micStopped: "El micrófono se detuvo. Vuelve a intentarlo para seguir.",
    micNoVoice: "Tu voz no se está grabando: el micrófono está bloqueado o no envía sonido. Los instrumentos sí se graban.",
    camLook: "Imagen de la cámara", camBrightness: "Brillo", camContrast: "Contraste", camSaturation: "Saturación", camHue: "Matiz", camNoise: "Ruido", camReset: "Restablecer la imagen",
    camNone: "No se encontró ninguna cámara. Conecta una y pulsa Reintentar, o toca sin la cámara.",
    camBusy: "Otra app está usando la cámara (quizá una videollamada). Ciérrala y pulsa Reintentar.",
    camInsecure: "La cámara solo funciona en una página segura. Abre esta página desde su dirección https.",
    camFailed: "No se pudo activar la cámara. Pulsa Reintentar para volver a intentarlo, o toca sin la cámara.",
    // Interval names by semitones (shared/theory.js INTERVAL_SHORT; iv0 and iv12 are the octave)
    iv0: "octava", iv1: "segunda menor", iv2: "segunda mayor", iv3: "tercera menor", iv4: "tercera mayor", iv5: "cuarta justa", iv6: "tritono",
    iv7: "quinta justa", iv8: "sexta menor", iv9: "sexta mayor", iv10: "séptima menor", iv11: "séptima mayor", iv12: "octava",
    // The courses' streak, daily goal and path (shared/streak.js, shared/ui/course-path.js: the Ear Trainer, the Harmony Trainer)
    goalLabel: "Meta diaria (lecciones)", streakShort: "Racha: {n}", goalShort: "{n}/{g} hoy", streakAria: "Días seguidos: {n}", goalAria: "Hoy: {n} de {g} lecciones", goalDone: "Meta cumplida", sectionN: "Sección {n}",
    pathAria: "Lecciones: las flechas izquierda y derecha pasan de una a otra",
    // The voice types, and finding yours by talking (voice-finder.js)
    voice_soprano: "Soprano", voice_mezzo: "Mezzosoprano", voice_alto: "Contralto", voice_tenor: "Tenor", voice_baritone: "Barítono", voice_bass: "Bajo",
    findBtn: "¿No sabes tu tipo de voz?",
    findHow: "Pulsa Escuchar y habla 5 segundos con tu voz de siempre, por ejemplo cuenta del 1 al 10. No se graba ni se guarda nada.",
    findGo: "Escuchar", findAgain: "Escuchar otra vez", findListening: "Sigue hablando… {n}",
    findNothing: "No te oímos hablar. Prueba otra vez un poco más cerca del micrófono.",
    findResult: "Por cómo hablas, empieza con {voice}. Las notas se quedan en el centro cómodo de tu voz, nunca en lo más agudo ni en lo más grave. Puedes cambiarlo cuando quieras.",
    checkpoint: "Prueba", type_meet: "Conocer", type_practise: "Practicar", type_mix: "Mezclar", nodeLocked: "{name}, bloqueada", nodeStars: "{name}, {s} de 3 estrellas", dayN: "¡Día {n}!", goalReached: "¡Meta cumplida!", goalOf: "Hoy: {n} de {g}", lockTip: "Primero termina «{name}»", courseFinished: "Curso terminado. Repite cualquier lección para no perder la práctica.", toFix: "{n} por corregir", backCourse: "Volver al curso", again: "Otra vez", wrong: "No es eso", right: "¡Bien!",
  },
  it: {
    learnSong: "Impara una canzone", songFailed: "Impara una canzone non si è aperto. Controlla la connessione e riprova.",
    songCredits: 'Impara una canzone: gli accordi li ascolta <a href="https://github.com/music-x-lab/ISMIR2019-Large-Vocabulary-Chord-Recognition" target="_blank" rel="noopener noreferrer">lv-chordia</a> (Junyan Jiang, Ke Chen, Wei Li, Gus Xia) e il tempo <a href="https://github.com/CPJKU/beat_this" target="_blank" rel="noopener noreferrer">Beat This!</a> (Francesco Foscarin, Jan Schlüter, Gerhard Widmer), la voce la separa <a href="https://github.com/ZFTurbo/Music-Source-Separation-Training" target="_blank" rel="noopener noreferrer">SC-Former</a> (dalla raccolta di Roman Solovyev) e il testo lo ascolta <a href="https://github.com/openai/whisper" target="_blank" rel="noopener noreferrer">Whisper</a> (OpenAI), tutti con <a href="https://onnxruntime.ai" target="_blank" rel="noopener noreferrer">ONNX Runtime</a> (Microsoft); le canzoni le rallenta <a href="https://signalsmith-audio.co.uk/code/stretch/" target="_blank" rel="noopener noreferrer">Signalsmith Stretch</a> (Geraint Luff). Tutti con licenza MIT. La tonalità la trova <a href="https://essentia.upf.edu" target="_blank" rel="noopener noreferrer">Essentia.js</a> (Music Technology Group, Universitat Pompeu Fabra), AGPL-3.0. I video di YouTube suonano nel lettore di YouTube.',
    // Hub footer and links
    supportLink: "Sostienici su Patreon", designedBy: "Progettato da",
    privacyLink: "Privacy", termsLink: "Condizioni",
    // Common controls
    lang: "Lingua", vol: "Volume", closeAria: "Chiudi", cardAria: "Mostra la scheda della lezione", retry: "Riprova", waitReady: "Pronto",
    settings: "Impostazioni", about: "Informazioni", help: "Come funziona", home: "Home: tutti gli strumenti",
    // The "!" of what is still being worked on, and "Report a bug" in Settings (shared/ui/bug-report.js)
    devLabel: "In sviluppo", devTool: "Questo strumento è ancora in sviluppo e potrebbe smettere di funzionare in qualsiasi momento. Segnalazioni di errori e suggerimenti sono benvenuti.", devInstrument: "Questo strumento è ancora in sviluppo e potrebbe smettere di funzionare in qualsiasi momento. Segnalazioni di errori e suggerimenti sono benvenuti.", devCourse: "Questo corso è ancora in sviluppo e potrebbe smettere di funzionare in qualsiasi momento. Segnalazioni di errori e suggerimenti sono benvenuti.",
    bugReport: "Segnala un errore", bugAsk: "Cosa non ha funzionato?", bugNote: "Con le tue parole inviamo la pagina in cui sei, il browser e le dimensioni dello schermo, le impostazioni di questa pagina, gli eventuali errori e le ultime 20 cose che hai toccato, premuto o cambiato qui. Mai il tuo suono, le tue immagini, i tuoi brani o altri testi che hai scritto.", bugWith: "Vedi e cambia cosa viene inviato", bugWithNote: "È tutto qui. Cancella ciò che non vuoi condividere, o anche tutto.", bugAnon: "Drephie non può rispondere, quindi non scrivere nomi o contatti.", bugSend: "Invia", bugSending: "Invio…", bugSent: "Inviato. Grazie!", bugFail: "Invio non riuscito. Controlla la connessione e riprova, oppure copia il testo.", bugCopy: "Copia", bugCopied: "Copiato", bugBack: "Indietro",
    // Move my progress (move-progress.js), in the four courses
    moveBtn: "Sposta i miei progressi", moveSendH: "Su un altro dispositivo", moveSend: "Inquadra questo codice con la fotocamera dell’altro dispositivo. Lì si apre questo corso, con le tue stelle.", moveCode: "Codice QR con i tuoi progressi", moveHave: "Stelle che contiene:", moveNone: "Su questo dispositivo non ci sono ancora stelle.",
    moveShare: "Invia il link", moveCopy: "Copia il link", moveFile: "Salva in un file", moveGetH: "Su questo dispositivo", moveGet: "Apri «Sposta i miei progressi» sull’altro dispositivo e inquadra il suo codice con questo. Oppure incolla qui il suo link:", movePaste: "Il link dell’altro dispositivo",
    moveOpen: "Apri", movePick: "Apri un file salvato", moveHome: "Su iPhone o iPad, apri questo corso dalla schermata Home? Allora incolla il link: un codice inquadrato si apre in Safari, che conserva le sue stelle.", movePrivate: "Sposta le stelle di tutti i corsi. Sono dentro il link stesso: non arrivano mai al nostro sito e non c’è nessun account. I progressi successivi non passano da soli: spostali di nuovo quando cambi dispositivo.", moveFound: "Ecco i progressi dell’altro dispositivo. Li aggiungi a questo?", moveKeep: "Non perdi niente di quello che hai qui: ogni lezione conserva le sue stelle migliori. Arrivano anche le serie e le carte.",
    moveStars: "Stelle", moveHere: "Qui ora", moveAfter: "Dopo", moveAdd: "Aggiungi", moveNot: "Non ora", moveSame: "Questo dispositivo ha già tutto.",
    moveDone: "Aggiunti. Stelle ora su questo dispositivo:", moveOk: "OK", moveBad: "Questo non è un link completo di «Sposta i miei progressi». Copialo di nuovo sull’altro dispositivo e incollalo tutto.", moveBadFile: "In quel file non ci sono progressi. Scegli quello salvato con «Salva in un file».", moveNewer: "L’altro dispositivo ha una versione più nuova del sito. Chiudi questa pagina, aspetta un minuto e riapri il link.", moveBlocked: "Questo browser non permette al sito di salvare niente, quindi non è stato aggiunto nulla. Prova fuori da una finestra privata.",
    moveTheory: "Teoria musicale", moveEar: "Orecchio musicale", moveHarmony: "Armonie vocali",
    // Patreon window (shared/ui/page.js createSupportPrompt)
    aboutSite: 'Strumenti musicali gratuiti e <a href="{repo}" target="_blank" rel="noopener noreferrer">open source</a> di <a href="{instagram}" target="_blank" rel="noopener noreferrer">Drephie</a>. Niente pubblicità, niente tracciamento, nulla viene caricato online: tutto funziona nel tuo browser.',   // every tool's About window
    supportContinue: "Continua", supportWait: "Continua tra {s} s…",
    // Themes (shared/ui/themes.css)
    seasonNote: "Novità per le feste: un tema Natale, disponibile fino al 27 dicembre.", theme: "Tema", themeLiquid: "Vetro Liquido", themeY2k: "Cyber Y2K", themePink: "Rosa Tenue", themeBw: "Monocromatico", themeRetro: "CRT Retrò", themeRouge: "Rouge", themeSnap: "Retrosnap", themeChristmas: "Natale",
    // Instrument rack (shared/sound.js INSTRUMENTS)
    inst: "Strumento", instPiano: "Pianoforte a coda", instEpiano: "Piano elettrico classico", instEsynth: "Synth elettrico", instPad: "Pad analogico morbido", instOrgan: "Organo caldo", instHarp: "Arpa da sogno", instDreamy: "Synth sognante",
    // Metronome sounds (shared/transport.js CLICK_SOUNDS)
    metClick: "Clic", metBeep: "Bip", metWood: "Legno", metHat: "Hi-hat",
    micQuiet: "Non si sente ancora niente. Il microfono è acceso e non silenziato?",
    // The microphone doesn't work, and no setting says why (shared/ui/mic-notice.js)
    // Refused: with a mouse, on a touch screen, by the computer itself (micErrorKey in shared/ui/mic-notice.js)
    errDenied: "Il microfono è bloccato. Clicca l’icona accanto all’indirizzo web, consenti il microfono, poi clicca {button}.",
    errDeniedTouch: "Il microfono è bloccato. Tocca l’icona accanto all’indirizzo web (su iPhone: aA, poi Impostazioni sito web), imposta il microfono su Consenti, poi tocca {button}.",
    errDeniedSystem: "Questo computer non permette al browser di usare il microfono. Consentilo nelle impostazioni di privacy del computer, poi clicca {button}.",
    camDenied: "La fotocamera è bloccata. Clicca l’icona accanto all’indirizzo web, consenti la fotocamera, poi clicca Riprova. Tutto il video resta sul tuo dispositivo.",
    micAgain: "Riprova",
    // A recording (shared/recorder.js, shared/ui/save-take.js)
    recFailed: "La registrazione non ha funzionato. Riprova, oppure scegli Solo audio.", takeReady: "La tua registrazione è pronta.", takeShare: "Salva o condividi", takeDownload: "Scarica",
    micSilent: "Dal microfono non arriva nessun suono. Forse lo sta usando un’altra app o un’altra pagina: chiudila, poi riprova.",
    micNoAnswer: "Il browser non ha aperto il microfono. Se ti sta chiedendo il permesso, scegli Consenti. Poi riprova.",
    micStopped: "Il microfono si è fermato. Riprova per continuare.",
    micNoVoice: "La tua voce non viene registrata: il microfono è bloccato o non manda suono. Gli strumenti vengono registrati lo stesso.",
    camLook: "Immagine della fotocamera", camBrightness: "Luminosità", camContrast: "Contrasto", camSaturation: "Saturazione", camHue: "Tinta", camNoise: "Rumore", camReset: "Ripristina l’immagine",
    camNone: "Nessuna fotocamera trovata. Collegane una e premi Riprova, oppure suona senza fotocamera.",
    camBusy: "Un’altra app sta usando la fotocamera (forse una videochiamata). Chiudila, poi premi Riprova.",
    camInsecure: "La fotocamera funziona solo su una pagina sicura. Apri questa pagina dal suo indirizzo https.",
    camFailed: "La fotocamera non è partita. Premi Riprova per riprovare, oppure suona senza fotocamera.",
    // Interval names by semitones (shared/theory.js INTERVAL_SHORT; iv0 and iv12 are the octave)
    iv0: "ottava", iv1: "seconda minore", iv2: "seconda maggiore", iv3: "terza minore", iv4: "terza maggiore", iv5: "quarta giusta", iv6: "tritono",
    iv7: "quinta giusta", iv8: "sesta minore", iv9: "sesta maggiore", iv10: "settima minore", iv11: "settima maggiore", iv12: "ottava",
    // The courses' streak, daily goal and path (shared/streak.js, shared/ui/course-path.js: the Ear Trainer, the Harmony Trainer)
    goalLabel: "Obiettivo del giorno (lezioni)", streakShort: "Serie: {n}", goalShort: "{n}/{g} oggi", streakAria: "{n} giorni di fila", goalAria: "Oggi: {n} di {g} lezioni", goalDone: "Obiettivo raggiunto", sectionN: "Sezione {n}",
    pathAria: "Lezioni: le frecce sinistra e destra passano da una all’altra",
    // The voice types, and finding yours by talking (voice-finder.js)
    voice_soprano: "Soprano", voice_mezzo: "Mezzosoprano", voice_alto: "Contralto", voice_tenor: "Tenore", voice_baritone: "Baritono", voice_bass: "Basso",
    findBtn: "Non conosci il tuo tipo di voce?",
    findHow: "Tocca Ascolta e parla per 5 secondi con la tua voce di tutti i giorni, per esempio conta da 1 a 10. Non si registra né si salva niente.",
    findGo: "Ascolta", findAgain: "Ascolta di nuovo", findListening: "Continua a parlare… {n}",
    findNothing: "Non ti sento. Riprova un po’ più vicino al microfono.",
    findResult: "Da come parli, inizia con {voice}. Le note restano nel centro comodo della tua voce, mai nel punto più acuto o più grave. Puoi cambiarlo quando vuoi.",
    checkpoint: "Verifica", type_meet: "Scopri", type_practise: "Esercitati", type_mix: "Mescola", nodeLocked: "{name}, bloccata", nodeStars: "{name}, {s} stelle su 3", dayN: "Giorno {n}!", goalReached: "Obiettivo raggiunto!", goalOf: "Oggi: {n} di {g}", lockTip: "Prima finisci «{name}»", courseFinished: "Corso finito. Ripeti le lezioni che vuoi per tenerti in allenamento.", toFix: "{n} da correggere", backCourse: "Torna al corso", again: "Di nuovo", wrong: "Non è questa", right: "Giusto!",
  },
};
