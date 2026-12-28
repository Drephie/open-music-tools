/* shared/ui/seo.js: what search engines and link previews show for each page,
 * in English, Spanish and Italian: the tab title, the description under the
 * link in search results, and one or two plain sentences about the tool
 * (#seo-about, read by screen readers and search engines, not shown).
 *
 *   SEO[folder][lang]   { title, desc, about? }; folder '' is the home page
 *   applySeo(lang, urlLang)   sets <title>, the description and Open Graph
 *                       texts and #seo-about in lang, and the canonical link:
 *                       the address of the page (urlLang: the Spanish or
 *                       Italian one). createI18n's apply() calls it.
 *
 * Each English page's <head> has the English texts too, plus the language
 * addresses (hreflang), the canonical link, the share picture (share.jpg) and
 * the schema.org description: change a text here and there. Then
 * python3 tests/tools/site-lists.py writes the Spanish and Italian pages
 * (es/, it/) with the texts of this file. sitemap.xml lists every page in every
 * language. python3 tests/tools/seo-check.py checks all of this.
 */

export const SEO = {
  "": {
    "en": {
      "title": "Open Music Tools – Free Online Music Tools by Drephie",
      "desc": "Free music tools in your browser: find a song’s chords, split the vocals, train your ear and voice, play daily pitch games. By vocal coach Drephie. No ads."
    },
    "es": {
      "title": "Open Music Tools – Herramientas musicales gratis de Drephie",
      "desc": "Herramientas musicales gratis en tu navegador: acordes de canciones, separador de voz, cursos de entrenamiento auditivo y canto, juegos diarios. De Drephie, vocal coach. Sin anuncios."
    },
    "it": {
      "title": "Open Music Tools – Strumenti musicali gratis di Drephie",
      "desc": "Strumenti musicali gratis nel browser: accordi delle canzoni, separatore di voce, corsi di ear training e canto, giochi quotidiani. Di Drephie, vocal coach. Niente pubblicità."
    }
  },
  "choordination": {
    "en": {
      "title": "Choordination – Play Chords with Hand Gestures | Open Music Tools",
      "desc": "Choordination by Drephie: play chords with your hands in front of your webcam. A free hand-tracking chord instrument in your browser for singers and songwriters. Nothing leaves your device.",
      "about": "Choordination is a free online chord instrument by Drephie: show your hands to the camera and your gestures play chords, so you can accompany yourself while you sing. The hand tracking runs on your device, on phone or computer, and you can record yourself playing."
    },
    "es": {
      "title": "Choordination – Toca acordes con gestos de las manos | Open Music Tools",
      "desc": "Choordination, de Drephie: toca acordes con las manos delante de la cámara. Un instrumento gratis en el navegador para cantantes y compositores. Nada sale de tu dispositivo.",
      "about": "Choordination es un instrumento de acordes gratis y online creado por Drephie: muestra las manos a la cámara y tus gestos tocan acordes, para acompañarte mientras cantas. El seguimiento de las manos funciona en tu dispositivo, sea grande o pequeño, y puedes grabarte tocando."
    },
    "it": {
      "title": "Choordination – Suona accordi con i gesti delle mani | Open Music Tools",
      "desc": "Choordination, di Drephie: suona accordi con le mani davanti alla webcam. Uno strumento gratuito nel browser per cantanti e cantautori. Tutto avviene sul tuo dispositivo.",
      "about": "Choordination è uno strumento di accordi gratuito e online creato da Drephie: mostra le mani alla fotocamera e i tuoi gesti suonano accordi, così puoi accompagnarti mentre canti. Il riconoscimento delle mani funziona sul tuo dispositivo, su telefono o computer, e puoi registrarti mentre suoni."
    }
  },
  "chordigits": {
    "en": {
      "title": "Chordigits – Count Chords on Your Fingers (I to VII) | Open Music Tools",
      "desc": "Chordigits: hold up one to seven fingers in front of your camera to play chords I to VII of any key, and show your palm or the back of your hand for major or minor. Free, in your browser; nothing is uploaded.",
      "about": "Chordigits is a free online chord instrument: hold up fingers in front of your camera to play the chords of a key by number, from I to VII, and show your palm or the back of your hand to switch between major and minor. A simple way to learn chord numbers."
    },
    "es": {
      "title": "Chordigits – Toca acordes con los dedos (I a VII) | Open Music Tools",
      "desc": "Chordigits: levanta de uno a siete dedos delante de la cámara para tocar los acordes I a VII de cualquier tonalidad, y muestra la palma o el dorso de la mano para mayor o menor. Gratis, en el navegador; nada se sube.",
      "about": "Chordigits es un instrumento de acordes gratis y online: levanta los dedos delante de la cámara para tocar los acordes de una tonalidad por número, del I al VII, y muestra la palma o el dorso de la mano para cambiar entre mayor y menor. Una forma sencilla de aprender los grados de los acordes."
    },
    "it": {
      "title": "Chordigits – Conta gli accordi con le dita (I–VII) | Open Music Tools",
      "desc": "Chordigits: alza da uno a sette dita davanti alla fotocamera per suonare gli accordi dal I al VII di qualsiasi tonalità, e mostra il palmo o il dorso della mano per maggiore o minore. Gratis, nel browser; niente viene caricato.",
      "about": "Chordigits è uno strumento di accordi gratuito e online: alza le dita davanti alla fotocamera per suonare gli accordi di una tonalità per numero, dal I al VII, e mostra il palmo o il dorso della mano per passare da maggiore a minore. Un modo semplice per imparare i gradi degli accordi."
    }
  },
  "piano": {
    "en": {
      "title": "Online Piano that Names Your Chords – Free | Open Music Tools",
      "desc": "A free online piano that tells you the name of the chord you play, with a metronome and recording to MP3. Real piano sound, touch or mouse. Nothing is uploaded.",
      "about": "A free online piano: play the keys on the screen and it shows the name of the chord or note you play. Useful for learning chords and checking the notes of a song."
    },
    "es": {
      "title": "Piano online que te dice los acordes – Gratis | Open Music Tools",
      "desc": "Un piano online gratis que te dice el nombre del acorde que tocas, con metrónomo y grabación en MP3. Sonido de piano real, con el dedo o el ratón. Nada se sube.",
      "about": "Un piano online gratis: toca las teclas en la pantalla y te muestra el nombre del acorde o la nota que tocas. Útil para aprender acordes y comprobar las notas de una canción."
    },
    "it": {
      "title": "Pianoforte online che riconosce gli accordi – Gratis | Open Music Tools",
      "desc": "Un pianoforte online gratuito che ti dice il nome dell’accordo che suoni, con metronomo e registrazione in MP3. Suono vero, con il dito o il mouse. Niente viene caricato.",
      "about": "Un pianoforte online gratuito: suona i tasti sullo schermo e ti mostra il nome dell’accordo o della nota che suoni. Utile per imparare gli accordi e controllare le note di una canzone."
    }
  },
  "ear-trainer": {
    "en": {
      "title": "Ear Trainer – Free Ear Training for Intervals and Chords | Open Music Tools",
      "desc": "Free online ear training: learn to recognise intervals, chords and scale degrees with short lessons and a streak game. For beginners, singers and musicians. Runs in your browser.",
      "about": "A free ear trainer for beginners and musicians: short lessons and a game teach you to hear intervals, major and minor chords and scale degrees, with letter names or solfège (do re mi)."
    },
    "es": {
      "title": "Entrenamiento auditivo gratis: intervalos y acordes | Open Music Tools",
      "desc": "Entrenamiento auditivo online y gratis: aprende a reconocer intervalos, acordes y grados de la escala con lecciones cortas y un juego de rachas. Para principiantes, cantantes y músicos.",
      "about": "Un entrenador auditivo gratis para principiantes y músicos: lecciones cortas y un juego te enseñan a oír intervalos, acordes mayores y menores y grados de la escala, con letras o con do re mi."
    },
    "it": {
      "title": "Ear training gratis: intervalli e accordi | Open Music Tools",
      "desc": "Ear training online e gratuito: impara a riconoscere intervalli, accordi e gradi della scala con lezioni brevi e un gioco a serie. Per principianti, cantanti e musicisti. Funziona nel browser.",
      "about": "Un ear trainer gratuito per principianti e musicisti: lezioni brevi e un gioco ti insegnano a sentire intervalli, accordi maggiori e minori e gradi della scala, con le lettere o con do re mi."
    }
  },
  "intervle": {
    "en": {
      "title": "Intervle – Daily Ear Training Puzzle Game | Open Music Tools",
      "desc": "Intervle is a free daily music puzzle: every day, guess one interval, one note and one chord by ear, and keep your streak. A new ear training game each day, in your browser.",
      "about": "Intervle is a free daily ear training game: every day there are three new puzzles, an interval, a note and a chord to guess by ear. Share your result and keep your streak going."
    },
    "es": {
      "title": "Intervle – Juego diario de oído musical | Open Music Tools",
      "desc": "Intervle es un juego musical diario y gratis: cada día adivina de oído un intervalo, una nota y un acorde, y mantén tu racha. Un nuevo reto de entrenamiento auditivo cada día.",
      "about": "Intervle es un juego diario y gratis para entrenar el oído: cada día hay tres retos nuevos, un intervalo, una nota y un acorde que adivinar de oído. Comparte tu resultado y mantén tu racha."
    },
    "it": {
      "title": "Intervle – Gioco quotidiano per l’orecchio musicale | Open Music Tools",
      "desc": "Intervle è un gioco musicale quotidiano e gratuito: ogni giorno indovina a orecchio un intervallo, una nota e un accordo, e mantieni la tua serie. Una nuova sfida di ear training ogni giorno.",
      "about": "Intervle è un gioco quotidiano e gratuito per allenare l’orecchio: ogni giorno ci sono tre nuove sfide, un intervallo, una nota e un accordo da indovinare a orecchio. Condividi il risultato e mantieni la serie."
    }
  },
  "falls-flat": {
    "en": {
      "title": "Falls Flat – Daily Pitch Game: Find the Wrong Note | Open Music Tools",
      "desc": "Falls Flat is a free daily ear training game: three chords a day, each with a note out of tune. Find the wrong note, say if it is sharp or flat, and keep your streak.",
      "about": "Falls Flat is a free daily ear training game: every day there are three chords with a note out of tune. Listen to the chord and to its notes one by one, and find which one is too sharp or too flat."
    },
    "es": {
      "title": "Falls Flat – Juego diario de afinación | Open Music Tools",
      "desc": "Falls Flat es un juego diario y gratis para entrenar el oído: tres acordes al día, cada uno con una nota desafinada. Encuentra cuál es, di si está alta o baja y mantén tu racha.",
      "about": "Falls Flat es un juego diario y gratis para entrenar el oído: cada día hay tres acordes con una nota desafinada. Escucha el acorde y sus notas una a una, y encuentra cuál está demasiado alta o demasiado baja."
    },
    "it": {
      "title": "Falls Flat – Gioco quotidiano: trova la nota stonata | Open Music Tools",
      "desc": "Falls Flat è un gioco quotidiano e gratuito per allenare l’orecchio: tre accordi al giorno, ognuno con una nota stonata. Trova quale, di’ se è crescente o calante e mantieni la serie.",
      "about": "Falls Flat è un gioco quotidiano e gratuito per allenare l’orecchio: ogni giorno ci sono tre accordi con una nota stonata. Ascolta l’accordo e le sue note una alla volta, e trova quale è troppo alta o troppo bassa."
    }
  },
  "stringalong": {
    "en": {
      "title": "Stringalong – Daily Melody Puzzle: Draw the Tune | Open Music Tools",
      "desc": "Stringalong is a free daily music puzzle: draw one line through every pad until it sings a famous tune. A new hidden song every day, in three parts, to play by ear.",
      "about": "Stringalong is a free daily music puzzle: every day a famous song hides on three small boards. Listen to a phrase, then draw one unbroken line through every pad so that the line sings the same tune."
    },
    "es": {
      "title": "Stringalong – Juego diario de melodías | Open Music Tools",
      "desc": "Stringalong es un juego musical diario y gratis: dibuja una línea por todos los botones hasta que cante una melodía famosa. Cada día, una canción escondida en tres partes.",
      "about": "Stringalong es un juego musical diario y gratis: cada día una canción famosa se esconde en tres tableros pequeños. Escucha una frase y dibuja una sola línea por todos los botones para que la línea cante la misma melodía."
    },
    "it": {
      "title": "Stringalong – Gioco quotidiano di melodie | Open Music Tools",
      "desc": "Stringalong è un gioco musicale quotidiano e gratuito: disegna una linea attraverso tutti i tasti finché canta una melodia famosa. Ogni giorno una canzone nascosta in tre parti.",
      "about": "Stringalong è un gioco musicale quotidiano e gratuito: ogni giorno una canzone famosa si nasconde in tre piccole griglie. Ascolta una frase e disegna una sola linea attraverso tutti i tasti, così che la linea canti la stessa melodia."
    }
  },
  "jam-machine": {
    "en": {
      "title": "Jam Machine – Free Backing Tracks and Chord Progressions | Open Music Tools",
      "desc": "Jam Machine: a free backing band to play and sing over. Pick a style and a key, get chord progressions with drums and bass, and change the chords yourself. Runs in your browser.",
      "about": "Jam Machine is a free online backing track maker: choose a style and a key and it plays chord progressions with drums and bass, so you can practise, improvise, sing or write songs over them."
    },
    "es": {
      "title": "Jam Machine – Pistas de acompañamiento y progresiones gratis | Open Music Tools",
      "desc": "Jam Machine: una banda de acompañamiento gratis para tocar y cantar encima. Elige un estilo y una tonalidad, con batería y bajo, y cambia los acordes a tu gusto. En el navegador.",
      "about": "Jam Machine crea pistas de acompañamiento gratis y online: elige un estilo y una tonalidad y toca progresiones de acordes con batería y bajo, para practicar, improvisar, cantar o componer encima."
    },
    "it": {
      "title": "Jam Machine – Basi musicali e giri di accordi gratis | Open Music Tools",
      "desc": "Jam Machine: una band di accompagnamento gratuita su cui suonare e cantare. Scegli uno stile e una tonalità, con batteria e basso, e cambia gli accordi come vuoi. Nel browser.",
      "about": "Jam Machine crea basi musicali gratuite e online: scegli uno stile e una tonalità e suona giri di accordi con batteria e basso, per esercitarti, improvvisare, cantare o scrivere canzoni."
    }
  },
  "chord-finder": {
    "en": {
      "title": "Chord Finder – See the Chords of Any Song | Open Music Tools",
      "desc": "See the chords of a song on your device, free: choose an MP3 or WAV, or paste a YouTube link on a computer. Follow them as it plays and fix any chord by hand. Nothing is uploaded.",
      "about": "Find the chords of a song you have, on your own device: choose an MP3, WAV or other song file, or paste a YouTube link on a computer. The chords show in order and light up as the song plays, with the key; tap one to fix it, hear it, and copy the chords."
    },
    "es": {
      "title": "Buscador de acordes – Los acordes de cualquier canción | Open Music Tools",
      "desc": "Mira gratis los acordes de una canción en tu dispositivo: elige un MP3 o WAV, o pega un enlace de YouTube en un navegador de escritorio. Síguelos mientras suena y corrige cualquier acorde a mano. No se sube nada.",
      "about": "Encuentra los acordes de una canción que tengas, en tu propio dispositivo: elige un MP3, WAV u otro archivo de audio, o pega un enlace de YouTube en un navegador de escritorio. Los acordes aparecen en orden y se iluminan mientras suena, con la tonalidad; pulsa uno para corregirlo, escucharlo y copiar los acordes."
    },
    "it": {
      "title": "Trova accordi – Gli accordi di qualsiasi canzone | Open Music Tools",
      "desc": "Guarda gratis gli accordi di una canzone sul tuo dispositivo: scegli un MP3 o WAV, o incolla un link di YouTube dal computer. Seguili mentre suona e correggi a mano qualsiasi accordo. Niente viene caricato.",
      "about": "Trova gli accordi di una canzone che hai, sul tuo dispositivo: scegli un MP3, WAV o altro file audio, o incolla un link di YouTube dal computer. Gli accordi appaiono in ordine e si illuminano mentre suona, con la tonalità; toccane uno per correggerlo, ascoltarlo e copiare gli accordi."
    }
  },
  "bpm-key-finder": {
    "en": {
      "title": "BPM & Key Finder – Find a Song’s Tempo and Key | Open Music Tools",
      "desc": "Find the BPM and the key of any song on your device, free. Choose a file, or listen with the microphone or to another tab; check the tempo with clicks over the song. Nothing is uploaded.",
      "about": "Find the tempo in BPM and the key of a song you have, on your own device: choose a song or video file, or listen with the microphone or to another browser tab. Check the tempo with a click on every beat, halve or double it, or tap along."
    },
    "es": {
      "title": "Detector de BPM y tonalidad – Tempo y tonalidad de una canción | Open Music Tools",
      "desc": "Encuentra gratis los BPM y la tonalidad de cualquier canción en tu dispositivo. Elige un archivo, o escucha con el micrófono u otra pestaña; comprueba el tempo con clics sobre la canción. No se sube nada.",
      "about": "Encuentra el tempo en BPM y la tonalidad de una canción que tengas, en tu propio dispositivo: elige un archivo de audio o vídeo, o escucha con el micrófono u otra pestaña del navegador. Comprueba el tempo con un clic en cada pulso, divídelo o duplícalo, o márcalo tú."
    },
    "it": {
      "title": "Trova BPM e tonalità – Tempo e tonalità di una canzone | Open Music Tools",
      "desc": "Trova gratis i BPM e la tonalità di qualsiasi canzone sul tuo dispositivo. Scegli un file, o ascolta con il microfono o un’altra scheda; controlla il tempo con i clic sulla canzone. Niente viene caricato.",
      "about": "Trova il tempo in BPM e la tonalità di una canzone che hai, sul tuo dispositivo: scegli un file audio o video, o ascolta con il microfono o un’altra scheda del browser. Controlla il tempo con un clic su ogni battito, dimezzalo o raddoppialo, o battilo tu."
    }
  },
  "key-speed-changer": {
    "en": {
      "title": "Key & Speed Changer – Transpose a Song and Change Its Tempo | Open Music Tools",
      "desc": "Change the key of a song and slow it down or speed it up, free, on your device. Open an MP3 or WAV, move it up or down in semitones, change the speed without changing the pitch, and download it. Nothing is uploaded.",
      "about": "Change the key and the speed of a song on your own device: open an MP3 or WAV, move it up or down in semitones, make it slower or faster without changing its pitch, listen, and download it as the same kind of file."
    },
    "es": {
      "title": "Cambia tono y velocidad – Transporta una canción y cambia su tempo | Open Music Tools",
      "desc": "Cambia gratis el tono de una canción y hazla más lenta o más rápida, en tu dispositivo. Abre un MP3 o WAV, súbelo o bájalo en semitonos, cambia la velocidad sin cambiar el tono y descárgalo. No se sube nada.",
      "about": "Cambia el tono y la velocidad de una canción en tu propio dispositivo: abre un MP3 o WAV, súbelo o bájalo en semitonos, hazlo más lento o más rápido sin cambiar el tono, escúchalo y descárgalo en el mismo tipo de archivo."
    },
    "it": {
      "title": "Cambia tonalità e velocità – Trasporta una canzone e cambia il tempo | Open Music Tools",
      "desc": "Cambia gratis la tonalità di una canzone e rallentala o accelerala, sul tuo dispositivo. Apri un MP3 o WAV, alzala o abbassala di semitoni, cambia la velocità senza cambiare la tonalità e scaricala. Niente viene caricato.",
      "about": "Cambia la tonalità e la velocità di una canzone sul tuo dispositivo: apri un MP3 o WAV, alzala o abbassala di semitoni, rendila più lenta o più veloce senza cambiare la tonalità, ascoltala e scaricala nello stesso tipo di file."
    }
  },
  "learn-a-song": {
    "en": {
      "title": "Learn a Song on the Piano – Chords Step by Step | Open Music Tools",
      "desc": "Give it a song you like: it finds the chords and shows your hands how to play them on a piano, slowly and then with the song. Free, for beginners. Nothing is uploaded.",
      "about": "Learn to play a song you like on the piano: choose an MP3 or another song file, see which keys and fingers play each chord, practise the changes, play a few bars slowly in a loop, then play along with the whole song. It can listen to your piano and tell you when the chord is right."
    },
    "es": {
      "title": "Aprende una canción al piano – Los acordes paso a paso | Open Music Tools",
      "desc": "Dale una canción que te guste: encuentra los acordes y enseña a tus manos a tocarlos en un piano, despacio y luego con la canción. Gratis, para principiantes. No se sube nada.",
      "about": "Aprende a tocar al piano una canción que te gusta: elige un MP3 u otro archivo, mira con qué teclas y dedos se toca cada acorde, practica los cambios, toca unos compases despacio en bucle y luego toca con toda la canción."
    },
    "it": {
      "title": "Impara una canzone al pianoforte – Gli accordi un passo alla volta | Open Music Tools",
      "desc": "Dai una canzone che ti piace: trova gli accordi e ti mostra dove mettere le mani sul pianoforte, prima lentamente e poi con la canzone. Gratis, per principianti. Niente viene caricato.",
      "about": "Impara a suonare al pianoforte una canzone che ti piace: scegli un MP3 o un altro file, guarda con quali tasti e dita si suona ogni accordo, esercitati sui cambi, suona qualche battuta lentamente in loop e poi suona con tutta la canzone."
    }
  },
  "karaoke-maker": {
    "en": {
      "title": "Karaoke Maker – Make Karaoke from Any Song or YouTube Link, Free | Open Music Tools",
      "desc": "Make karaoke from a song you have, free, on your device. Open a sound or video file, or paste a YouTube link on a computer: the voice goes quiet and the words light up as they are sung. Nothing is uploaded.",
      "about": "Turn a song you have into karaoke on your own device: open a sound or video file, or paste a YouTube link on a computer. The voice is taken out, the words are found and light up as they are sung, and you can fix any wrong word."
    },
    "es": {
      "title": "Creador de karaoke – Haz karaoke con cualquier canción o YouTube, gratis | Open Music Tools",
      "desc": "Haz karaoke gratis con una canción que tengas, en tu dispositivo. Abre un archivo de sonido o vídeo, o pega un enlace de YouTube en un equipo de escritorio o portátil: la voz se apaga y la letra se ilumina a tiempo. No se sube nada.",
      "about": "Convierte una canción que tengas en karaoke en tu propio dispositivo: abre un archivo de sonido o vídeo, o pega un enlace de YouTube en un equipo de escritorio o portátil. Se quita la voz, se encuentra la letra, que se ilumina a medida que se canta, y puedes corregir cualquier palabra."
    },
    "it": {
      "title": "Crea karaoke – Fai il karaoke da una canzone o da YouTube, gratis | Open Music Tools",
      "desc": "Crea gratis il karaoke di una canzone che hai, sul tuo dispositivo. Apri un file audio o video, o incolla un link di YouTube su un computer: la voce si spegne e le parole si illuminano a tempo. Niente viene caricato.",
      "about": "Trasforma una canzone che hai in karaoke sul tuo dispositivo: apri un file audio o video, o incolla un link di YouTube su un computer. La voce viene tolta, le parole vengono trovate e si illuminano mentre si cantano, e puoi correggere ogni parola sbagliata."
    }
  },
  "vocal-splitter": {
    "en": {
      "title": "Vocal Splitter – Free Vocal Remover, Get the Instrumental and the Voice | Open Music Tools",
      "desc": "Take the vocals out of a song, free, on your device. Open a sound or video file and get the instrumental and the voice as two files, MP3 or WAV. Hear both with their own volume first. Nothing is uploaded.",
      "about": "Split a song into its voice and its instrumental on your own device: open a sound or video file, hear each part with its own volume, and download the voice, the instrumental or your own mix as MP3 or WAV."
    },
    "es": {
      "title": "Separa voz y música – Quita la voz de una canción gratis | Open Music Tools",
      "desc": "Quita gratis la voz de una canción, en tu dispositivo. Abre un archivo de sonido o vídeo y consigue el instrumental y la voz en dos archivos, MP3 o WAV. Antes, escucha cada parte con su propio volumen. No se sube nada.",
      "about": "Separa una canción en su voz y su instrumental en tu propio dispositivo: abre un archivo de sonido o vídeo, escucha cada parte con su volumen y descarga la voz, el instrumental o tu propia mezcla en MP3 o WAV."
    },
    "it": {
      "title": "Separa voce e base – Togli la voce da una canzone gratis | Open Music Tools",
      "desc": "Togli gratis la voce da una canzone, sul tuo dispositivo. Apri un file audio o video e ottieni la base e la voce in due file, MP3 o WAV. Prima ascolta ogni parte con il suo volume. Niente viene caricato.",
      "about": "Separa una canzone nella sua voce e nella sua base sul tuo dispositivo: apri un file audio o video, ascolta ogni parte con il suo volume e scarica la voce, la base o il tuo mix in MP3 o WAV."
    }
  },
  "metronome": {
    "en": {
      "title": "Online Metronome – Free, with Tap Tempo | Open Music Tools",
      "desc": "A free online metronome with tap tempo, accents, beats per bar and in-between clicks (subdivisions). Works on phone and computer, offline too. No ads, nothing uploaded.",
      "about": "A free online metronome for practising music: set the BPM or tap the tempo, choose the beats in a bar and accents, and add in-between clicks for eighth notes or triplets."
    },
    "es": {
      "title": "Metrónomo online – Gratis, con tap tempo | Open Music Tools",
      "desc": "Un metrónomo online gratis con tap tempo, acentos, tiempos por compás y clics intermedios (subdivisiones). En cualquier dispositivo, también sin conexión. Sin anuncios, nada se sube.",
      "about": "Un metrónomo online gratis para practicar: elige los BPM o marca el tempo con un toque, los tiempos del compás y los acentos, y añade clics intermedios para corcheas o tresillos."
    },
    "it": {
      "title": "Metronomo online – Gratis, con tap tempo | Open Music Tools",
      "desc": "Un metronomo online gratuito con tap tempo, accenti, battiti per battuta e clic intermedi (suddivisioni). Su telefono e computer, anche offline. Niente pubblicità, niente viene caricato.",
      "about": "Un metronomo online gratuito per esercitarti: scegli i BPM o batti il tempo con un tocco, i battiti della battuta e gli accenti, e aggiungi clic intermedi per crome o terzine."
    }
  },
  "vocal-tuner": {
    "en": {
      "title": "Pitch Detection – Free Vocal Tuner and Pitch Graph | Open Music Tools",
      "desc": "Free online pitch detection and vocal tuner: sing into your microphone and see your note, if you are in tune, and a graph of your pitch over time. Nothing is recorded or uploaded.",
      "about": "A free online pitch detector and vocal tuner: sing into your microphone and see the note you sing and whether you are flat, sharp or in tune, or watch your pitch as a moving line over the notes to check vibrato, slides and held notes. Your voice never leaves your device."
    },
    "es": {
      "title": "Detección de tono – Afinador vocal y gráfico de tu voz | Open Music Tools",
      "desc": "Detección de tono y afinador vocal online y gratis: canta y mira tu nota, si estás afinado y un gráfico de tu tono en el tiempo. Nada se graba ni se sube.",
      "about": "Un detector de tono y afinador vocal online y gratis: canta al micrófono y mira la nota que cantas y si cantas bajo, alto o afinado, o mira tu tono como una línea que se mueve sobre las notas para comprobar el vibrato, los deslizamientos y las notas largas. Tu voz nunca sale de tu dispositivo."
    },
    "it": {
      "title": "Rilevamento dell’intonazione – Accordatore vocale e grafico | Open Music Tools",
      "desc": "Rilevamento dell’intonazione e accordatore vocale online e gratuito: canta e vedi la tua nota, se la nota è intonata e un grafico della tua voce nel tempo. Niente viene registrato né caricato.",
      "about": "Un rilevatore di intonazione e accordatore vocale online e gratuito: canta nel microfono e vedi la nota che canti e se la nota è calante, crescente o intonata, oppure guarda la tua intonazione come una linea che si muove sulle note, per controllare il vibrato, i glissandi e le note lunghe. La tua voce non lascia mai il tuo dispositivo."
    }
  },
  "instrument-tuner": {
    "en": {
      "title": "Online Tuner for Guitar, Bass, Ukulele, Violin and Cello | Open Music Tools",
      "desc": "A free online tuner for guitar, bass, ukulele, violin, viola and cello: play a string and see which way to turn the peg. Uses your microphone; nothing is recorded or uploaded.",
      "about": "A free online instrument tuner: play a string of your guitar, bass, ukulele, violin, viola or cello into the microphone and it shows the string, whether it is too low or too high, and which way to turn the peg."
    },
    "es": {
      "title": "Afinador online de guitarra, bajo, ukelele, violín y chelo | Open Music Tools",
      "desc": "Un afinador online y gratis para guitarra, bajo, ukelele, violín, viola y violonchelo: toca una cuerda y mira hacia dónde girar la clavija. Usa el micrófono; nada se graba ni se sube.",
      "about": "Un afinador de instrumentos online y gratis: toca una cuerda de tu guitarra, bajo, ukelele, violín, viola o violonchelo cerca del micrófono y te muestra la cuerda, si está baja o alta y hacia dónde girar la clavija."
    },
    "it": {
      "title": "Accordatore online per chitarra, basso, ukulele, violino | Open Music Tools",
      "desc": "Un accordatore online gratuito per chitarra, basso, ukulele, violino, viola e violoncello: suona una corda e vedi da che parte girare la chiavetta. Usa il microfono; niente viene registrato o caricato.",
      "about": "Un accordatore online gratuito: suona una corda della chitarra, del basso, dell’ukulele, del violino, della viola o del violoncello vicino al microfono e ti mostra la corda, se è calante o crescente e da che parte girare la chiavetta."
    }
  },
  "music-theory": {
    "en": {
      "title": "Music Theory – A Free Course From Zero | Open Music Tools",
      "desc": "Learn music theory from zero, a few minutes a day: the keyboard, reading notes, rhythm, scales and chords, with streaks, a band that grows and cards to collect. Free, no account.",
      "about": "A free music theory course for total beginners: short lessons teach the keyboard, reading the treble and bass staff, rhythm, sharps and flats, intervals, scales, key signatures and chords, with letter names or solfège (do re mi)."
    },
    "es": {
      "title": "Teoría musical – Un curso gratis desde cero | Open Music Tools",
      "desc": "Aprende teoría musical desde cero, unos minutos al día: el teclado, leer notas, el ritmo, escalas y acordes, con rachas, una banda que crece y cartas para coleccionar. Gratis, sin cuenta.",
      "about": "Un curso gratis de teoría musical para principiantes: lecciones cortas enseñan el teclado, a leer en clave de sol y de fa, el ritmo, sostenidos y bemoles, intervalos, escalas, armaduras y acordes, con nombres en letras o en solfeo (do re mi)."
    },
    "it": {
      "title": "Teoria musicale – Un corso gratuito da zero | Open Music Tools",
      "desc": "Impara la teoria musicale da zero, pochi minuti al giorno: la tastiera, leggere le note, il ritmo, scale e accordi, con serie, una band che cresce e carte da collezionare. Gratis, senza account.",
      "about": "Un corso gratuito di teoria musicale per principianti: lezioni brevi insegnano la tastiera, a leggere in chiave di violino e di basso, il ritmo, diesis e bemolli, intervalli, scale, armature di chiave e accordi, con i nomi in lettere o in solfeggio (do re mi)."
    }
  },
  "harmony-trainer": {
    "en": {
      "title": "Harmony Trainer – Learn to Sing Harmony | Open Music Tools",
      "desc": "Free online harmony singing course: the app plays a melody and its chords, you sing the second part, and you see your voice over your part. Nothing is recorded.",
      "about": "A free course in singing harmony: hear a melody and its chords, sing the second part, a 3rd above, below, in 5ths or as backing vocals, and see your voice on a graph."
    },
    "es": {
      "title": "Armonías vocales – Aprende a cantar armonías | Open Music Tools",
      "desc": "Curso gratis para cantar armonías online: la app toca una melodía y sus acordes, tú cantas la segunda voz y ves tu voz sobre tu parte. Nada se graba.",
      "about": "Un curso gratis para cantar armonías: oye una melodía y sus acordes, canta la segunda voz, una tercera encima, debajo, en quintas o como coro, y mira tu voz en un gráfico."
    },
    "it": {
      "title": "Armonie vocali – Impara a cantare le armonie | Open Music Tools",
      "desc": "Corso gratuito per cantare le armonie online: l’app suona una melodia e i suoi accordi, tu canti la seconda voce e vedi la tua voce sulla tua parte. Niente viene registrato.",
      "about": "Un corso gratuito per cantare le armonie: senti una melodia e i suoi accordi, canta la seconda voce, una terza sopra, sotto, per quinte o come coro, e guarda la tua voce su un grafico."
    }
  },
  "pitch-training": {
    "en": {
      "title": "Pitch Training – Singing Exercises to Sing in Tune | Open Music Tools",
      "desc": "Free online singing exercises: the piano plays a vocal warm-up over a beat, you sing it back, and you see which notes you sang in tune. Nothing is recorded.",
      "about": "Free vocal warm-ups and singing exercises: listen to the piano, sing each exercise back, and see note by note where you were in tune, to train your pitch and sing better."
    },
    "es": {
      "title": "Vocalizaciones – Ejercicios para cantar afinado | Open Music Tools",
      "desc": "Ejercicios de canto online y gratis: el piano toca un calentamiento vocal sobre un ritmo, tú lo cantas y ves qué notas cantaste afinadas. Nada se graba.",
      "about": "Calentamientos vocales y ejercicios de canto gratis: escucha el piano, canta cada ejercicio y mira nota a nota dónde estabas afinado, para entrenar la afinación y cantar mejor."
    },
    "it": {
      "title": "Vocalizzi – Esercizi per cantare intonati | Open Music Tools",
      "desc": "Esercizi di canto online e gratuiti: il pianoforte suona un vocalizzo su una base, tu lo ricanti e vedi quali note hai cantato intonate. Niente viene registrato.",
      "about": "Vocalizzi ed esercizi di canto gratuiti: ascolta il pianoforte, ricanta ogni esercizio e guarda nota per nota dove la tua voce era intonata, per allenare l’intonazione e cantare meglio."
    }
  },
  "privacy": {
    "en": {
      "title": "Privacy and cookies – Open Music Tools",
      "desc": "What Open Music Tools stores and which other sites your browser contacts: no cookies, no tracking, nothing uploaded."
    },
    "es": {
      "title": "Privacidad y cookies – Open Music Tools",
      "desc": "Qué guarda Open Music Tools y con qué otros sitios se conecta tu navegador: sin cookies, sin rastreo, nada se sube."
    },
    "it": {
      "title": "Privacy e cookie – Open Music Tools",
      "desc": "Cosa salva Open Music Tools e con quali altri siti si collega il tuo browser: niente cookie, niente tracciamento, niente viene caricato."
    }
  },
  "terms": {
    "en": {
      "title": "Terms of use – Open Music Tools",
      "desc": "The terms for using the free Open Music Tools."
    },
    "es": {
      "title": "Condiciones de uso – Open Music Tools",
      "desc": "Las condiciones para usar las herramientas gratuitas de Open Music Tools."
    },
    "it": {
      "title": "Condizioni d’uso – Open Music Tools",
      "desc": "Le condizioni per usare gli strumenti gratuiti di Open Music Tools."
    }
  }
};

const SITE = 'https://openmusictools.org';

function pageKey() {
  const first = location.pathname.replace(/^\/(es|it)(?=\/)/, '').split('/').filter(Boolean)[0] || '';
  return first === 'index.html' ? '' : first;
}

function setContent(selector, value) {
  const el = document.querySelector(selector);
  if (el && value) el.setAttribute('content', value);
}

export function applySeo(lang, urlLang) {
  const key = pageKey();
  const page = SEO[key];
  if (!page) return;
  const s = page[lang] || page.en;
  document.title = s.title;
  setContent('meta[name="description"]', s.desc);
  setContent('meta[property="og:title"]', s.title);
  setContent('meta[property="og:description"]', s.desc);
  const about = document.getElementById('seo-about');
  if (about && s.about) about.textContent = s.about;
  let canonical = document.querySelector('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.rel = 'canonical';
    document.head.appendChild(canonical);
  }
  const folder = urlLang && urlLang !== 'en' ? `${urlLang}/` : '';
  canonical.href = `${SITE}/${folder}${key ? key + '/' : ''}`;
}
