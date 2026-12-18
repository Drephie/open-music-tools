/* shared/ui/daily.js: page parts of the daily games (Intervle, Falls Flat). The
 * rules (day numbers, tries, streaks) are in shared/daily.js, the look in
 * shared/ui/daily.css. Nothing here runs at load, so tests can import it.
 *
 *   DAILY_STRINGS   the words every daily game uses, in en, es, it: merge them
 *                   under the game's own strings (mergeStrings, i18n.js)
 *   copyText(text) -> Promise<boolean>   puts a line on the clipboard (also on
 *                   the plain http test link); false when it isn't allowed
 *   fillPastGames(list, { today, day, modes, resultOf, dateText, t, onPick })
 *                   one row per day in the <ul> `list`, newest first, with a
 *                   mark per level. resultOf(n, mode): 'open' | 'won' | 'lost';
 *                   dateText(n, options): the date in the page's language;
 *                   onPick(n): a day was chosen. Needs #i-check and #i-cross.
 *   icon(id)        the page's <symbol id="i-…"> as an svg string
 */
export const DAILY_STRINGS = {
  en: {
    modesAria: "Modes", easy: "Easy", medium: "Medium", hard: "Hard", backToday: "Back to today",
    play: "Play", stop: "Stop", triesAria: "{n} of 3 tries left", right1: "Right, first try!", rightN: "Right in {n} tries!",
    wrong: "Not quite", lost: "Out of tries", copy: "Copy result", copied: "Copied!", copyFailed: "Couldn't copy",
    past: "Past games", pastNote: "Past days don't count for your streak.", notPlayed: "not played", streak: "{name} streak {n}", bestStreak: "best {n}",
    names: "Note names", namesSolfege: "Do Re Mi", namesLetters: "C D E", loading: "Loading the piano sound…", loadFailed: "The piano sound didn't load. Check your connection, then press Play again.",
  },
  es: {
    modesAria: "Modos", easy: "Fácil", medium: "Medio", hard: "Difícil", backToday: "Volver a hoy",
    play: "Tocar", stop: "Parar", triesAria: "Quedan {n} de 3 intentos", right1: "¡Correcto, al primer intento!", rightN: "¡Correcto en {n} intentos!",
    wrong: "No es esa", lost: "Sin intentos", copy: "Copiar resultado", copied: "¡Copiado!", copyFailed: "No se pudo copiar",
    past: "Retos anteriores", pastNote: "Los días pasados no cuentan para tu racha.", notPlayed: "sin jugar", streak: "Racha {name} {n}", bestStreak: "mejor {n}",
    names: "Nombres de las notas", namesSolfege: "Do Re Mi", namesLetters: "C D E", loading: "Cargando el sonido del piano…", loadFailed: "El sonido del piano no se cargó. Revisa tu conexión y pulsa Tocar de nuevo.",
  },
  it: {
    modesAria: "Modalità", easy: "Facile", medium: "Medio", hard: "Difficile", backToday: "Torna a oggi",
    play: "Suona", stop: "Ferma", triesAria: "Restano {n} tentativi su 3", right1: "Giusto, al primo tentativo!", rightN: "Giusto in {n} tentativi!",
    wrong: "Non proprio", lost: "Tentativi finiti", copy: "Copia il risultato", copied: "Copiato!", copyFailed: "Impossibile copiare",
    past: "Giochi passati", pastNote: "I giorni passati non contano per la serie.", notPlayed: "non giocato", streak: "Serie {name} {n}", bestStreak: "record {n}",
    names: "Nomi delle note", namesSolfege: "Do Re Mi", namesLetters: "C D E", loading: "Caricamento del suono del pianoforte…", loadFailed: "Il suono del pianoforte non si è caricato. Controlla la connessione, poi premi di nuovo Suona.",
  },
};

export const icon = (id) => `<svg aria-hidden="true"><use href="#i-${id}"/></svg>`;

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* no clipboard API on plain http */ }
  const ta = document.createElement('textarea');   // the older way, which also works on the http test link
  ta.value = text;
  ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { /* not allowed */ }
  ta.remove();
  return ok;
}

export function fillPastGames(list, { today, day, modes, resultOf, dateText, t, onPick }) {
  list.innerHTML = '';
  for (let n = today; n >= 1; n--) {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'past-row' + (n === day ? ' current' : '');
    const marks = modes.map((m) => { const r = resultOf(n, m); return `<span class="past-mark" data-result="${r}">${r === 'won' ? icon('check') : r === 'lost' ? icon('cross') : ''}</span>`; }).join('');
    b.innerHTML = `<span class="past-num">#${n}</span><span class="past-date"></span><span class="past-marks" aria-hidden="true">${marks}</span>`;
    b.querySelector('.past-date').textContent = dateText(n, { weekday: 'short', day: 'numeric', month: 'short' });
    b.setAttribute('aria-label', `#${n}, ${dateText(n, { weekday: 'long', day: 'numeric', month: 'long' })}: ` +
      modes.map((m) => `${t(m)} ${({ won: '✓', lost: '✗', open: t('notPlayed') })[resultOf(n, m)]}`).join(', '));
    b.addEventListener('click', () => onPick(n));
    li.appendChild(b);
    list.appendChild(li);
  }
}
