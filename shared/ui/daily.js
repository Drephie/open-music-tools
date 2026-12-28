/* shared/ui/daily.js: page parts of the daily games (Intervle, Falls Flat, Stringalong). The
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
 *   fillPastGraph(el, { today, modes, mode, resultOf, triesOf, dateText, t })
 *                   the graph of your own past games in the <div> `el`: a choice
 *                   of level, a column for each day (the taller, the fewer tries;
 *                   a cross under the line when it wasn't solved; nothing on a day
 *                   not played), how many of each, and a line about the day you
 *                   point at or tap (left and right on the keyboard). mode: the
 *                   level to show first; triesOf(n, mode): how many tries were used;
 *                   the rest as in fillPastGames. Fill it again for a new language:
 *                   it keeps the level. It fits any width, from about 280 px
 *   pastBeside({ modal, aside, show, close }) -> { refresh(key) }
 *                   on a computer the past games sit beside the game, always in
 *                   view: in a wide window (WIDE, the same in daily.css) the
 *                   contents of the Past games window `modal` move to `aside`
 *                   (an empty, hidden .past-side), and back when it gets narrow.
 *                   show() fills them, close() closes the window if it is open.
 *                   refresh(key): while they are beside the game, fills them again when
 *                   key (the day, the level, the answers, the language) has changed
 *   showStreak(el, { name, n, best, t, tf })   the flame and the days in a row; at 0 the
 *                   flame is grey and the best run so far (2 or more) stands beside it
 *   icon(id)        the page's <symbol id="i-…"> as an svg string
 */
import { pastResults } from '../daily.js';

export const DAILY_STRINGS = {
  en: {
    modesAria: "Modes", easy: "Easy", medium: "Medium", hard: "Hard", backToday: "Back to today",
    play: "Play", stop: "Stop", triesAria: "{n} of 3 tries left", right1: "Right, first try!", rightN: "Right in {n} tries!",
    wrong: "Not quite", already: "You already tried {name}", circles: "Circles: Easy, Medium, Hard.", lost: "Out of tries", copy: "Copy result", copied: "Copied!", copyFailed: "Couldn't copy",
    past: "Past games", pastNote: "Past days don't count for your streak.", notPlayed: "not played", streak: "{name} streak {n}", bestStreak: "best {n}",
    levelAria: "Level of the graph", inTries1: "1 try", inTries2: "2 tries", inTries3: "3 tries", unsolved: "Not solved", total: "Total", todayWord: "Today", unfinished: "not finished",
    graphHint: "Taller means fewer tries. Choose a day to read it.", graphEmpty: "No games at this level yet. Finish one and it shows up here.",
    names: "Note names", namesSolfege: "Do Re Mi", namesLetters: "C D E", loading: "Loading the piano sound", loadFailed: "The piano sound didn't load. Check your connection, then try again.",
  },
  es: {
    modesAria: "Modos", easy: "Fácil", medium: "Medio", hard: "Difícil", backToday: "Volver a hoy",
    play: "Escuchar", stop: "Parar", triesAria: "Intentos que quedan: {n} de 3", right1: "¡Correcto, al primer intento!", rightN: "¡Correcto en {n} intentos!",
    wrong: "No es eso", already: "Ya has probado {name}", circles: "Círculos: Fácil, Medio, Difícil.", lost: "Sin intentos", copy: "Copiar resultado", copied: "¡Copiado!", copyFailed: "No se pudo copiar",
    past: "Retos anteriores", pastNote: "Los días pasados no cuentan para tu racha.", notPlayed: "sin jugar", streak: "Racha {name} {n}", bestStreak: "mejor {n}",
    levelAria: "Nivel del gráfico", inTries1: "1 intento", inTries2: "2 intentos", inTries3: "3 intentos", unsolved: "Sin resolver", total: "Total", todayWord: "Hoy", unfinished: "sin terminar",
    graphHint: "Cuanto más alta, menos intentos. Elige un día para leerlo.", graphEmpty: "Aún no hay retos en este nivel. Termina uno y aparecerá aquí.",
    names: "Nombres de las notas", namesSolfege: "Do Re Mi", namesLetters: "C D E", loading: "Cargando el sonido del piano", loadFailed: "El sonido del piano no se cargó. Revisa tu conexión y vuelve a intentarlo.",
  },
  it: {
    modesAria: "Modalità", easy: "Facile", medium: "Medio", hard: "Difficile", backToday: "Torna a oggi",
    play: "Suona", stop: "Ferma", triesAria: "Tentativi rimasti: {n} su 3", right1: "Giusto, al primo tentativo!", rightN: "Giusto in {n} tentativi!",
    wrong: "Non ancora", already: "Hai già provato {name}", circles: "Cerchi: Facile, Medio, Difficile.", lost: "Tentativi finiti", copy: "Copia il risultato", copied: "Copiato!", copyFailed: "Impossibile copiare",
    past: "Giochi passati", pastNote: "I giorni passati non contano per la serie.", notPlayed: "non giocato", streak: "Serie {name} {n}", bestStreak: "record {n}",
    levelAria: "Livello del grafico", inTries1: "1 tentativo", inTries2: "2 tentativi", inTries3: "3 tentativi", unsolved: "Non risolti", total: "Totale", todayWord: "Oggi", unfinished: "non finito",
    graphHint: "Più è alta, meno tentativi. Scegli un giorno per leggerlo.", graphEmpty: "Ancora nessun gioco a questo livello. Finiscine uno e comparirà qui.",
    names: "Nomi delle note", namesSolfege: "Do Re Mi", namesLetters: "C D E", loading: "Carico il suono del pianoforte", loadFailed: "Il suono del pianoforte non si è caricato. Controlla la connessione, poi riprova.",
  },
};

export const icon = (id) => `<svg aria-hidden="true"><use href="#i-${id}"/></svg>`;

export function showStreak(el, { name, n, best, t, tf }) {
  const lost = !n && best >= 2;
  el.innerHTML = `<svg class="flame" aria-hidden="true"><use href="#i-flame"/></svg><span class="streak-num">${n}</span>${lost ? `<span class="streak-best">${tf('bestStreak', { n: best })}</span>` : ''}`;
  el.classList.toggle('out', !n);
  el.title = tf('streak', { name, n }) + ', ' + tf('bestStreak', { n: best });
  el.setAttribute('aria-label', el.title);
}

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

export const WIDE = '(min-width: 1000px) and (min-height: 600px)';
export function pastBeside({ modal, aside, show, close }) {
  const wide = matchMedia(WIDE), parts = [...modal.children].filter((el) => !el.matches('.modal-header'));
  const place = () => {
    if (wide.matches) close();
    (wide.matches ? aside : modal).append(...parts);
    aside.hidden = !wide.matches;
    if (wide.matches) show();
  };
  let shown = '';
  wide.addEventListener('change', place);
  place();
  return { refresh(key) { if (key === shown) return; shown = key; if (wide.matches) show(); } };
}

export function fillPastGames(list, { today, day, modes, resultOf, dateText, t, onPick }) {
  const hadFocus = list.contains(document.activeElement), at = list.scrollTop;   // filled again while it is in use
  list.innerHTML = '';
  for (let n = today; n >= 1; n--) {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'past-row' + (n === day ? ' current' : '');
    const marks = modes.map((m) => { const r = resultOf(n, m); return `<span class="past-mark" data-result="${r}" title="${t(m)}">${r === 'won' ? icon('check') : r === 'lost' ? icon('cross') : ''}</span>`; }).join('');
    b.innerHTML = `<span class="past-num">#${n}</span><span class="past-date"></span><span class="past-marks" aria-hidden="true">${marks}</span>`;
    const date = dateText(n, { weekday: 'short', day: 'numeric', month: 'short' });
    b.querySelector('.past-date').textContent = date.charAt(0).toLocaleUpperCase(document.documentElement.lang || undefined) + date.slice(1);
    b.setAttribute('aria-label', `#${n}, ${dateText(n, { weekday: 'long', day: 'numeric', month: 'long' })}: ` +
      modes.map((m) => `${t(m)} ${({ won: '✓', lost: '✗', open: t('notPlayed') })[resultOf(n, m)]}`).join(', '));
    b.addEventListener('click', () => onPick(n));
    b.tabIndex = n === (day >= 1 && day <= today ? day : today) ? 0 : -1;   // one stop for Tab, then the arrows
    li.appendChild(b);
    list.appendChild(li);
  }
  if (!list.dataset.keys) {
    list.dataset.keys = 'on';
    list.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const rows = [...list.querySelectorAll('.past-row')], i = rows.indexOf(document.activeElement);
      const to = { ArrowUp: Math.max(0, i - 1), ArrowDown: Math.min(rows.length - 1, i + 1), Home: 0, End: rows.length - 1 }[e.key];
      if (i < 0 || to === undefined) return;
      e.preventDefault();
      rows[i].tabIndex = -1;
      rows[to].tabIndex = 0;
      rows[to].focus({ preventScroll: true });
      rows[to].scrollIntoView({ block: 'nearest' });
    });
  }
  list.scrollTop = at;
  if (hadFocus) list.querySelector('.current')?.focus({ preventScroll: true });
}

const COL = 18, ROW = 26, LINE = ROW * 3 + 4, DATES = 16;   // the graph's columns and rows, in px
export function fillPastGraph(el, options) {
  const { today, modes, resultOf, triesOf, dateText, t } = options;
  const mode = el.dataset.mode || options.mode;
  const { days, counts, played } = pastResults(today, (n) => resultOf(n, mode), (n) => triesOf(n, mode));
  const rows = [['inTries1', counts[1]], ['inTries2', counts[2]], ['inTries3', counts[3]], ['unsolved', counts.lost]];
  const width = days.length * COL, height = LINE + ROW + DATES;
  const x = (i) => i * COL;
  const mark = ({ result, tries }, i) => {
    if (result === 'won') { const h = (4 - tries) * ROW - 4; return `<rect class="g-won" x="${x(i) + 3}" y="${LINE - h}" width="${COL - 6}" height="${h}" rx="3"/>`; }
    if (result === 'lost') return `<path class="g-lost" d="M${x(i) + 5} ${LINE + 9}l8 8m0-8l-8 8"/>`;
    return `<circle class="g-none" cx="${x(i) + COL / 2}" cy="${LINE}" r="1.5"/>`;
  };
  // A date every week, counted back from today: it starts under its day, so the first one in view is whole.
  const dates = days.map((d, i) => [d, i]).filter(([d, i]) => (today - d.n) % 7 === 0 && (i >= 2 || d.n === today))
    .map(([d, i]) => (d.n === today ? `<text class="g-date" x="${x(i + 1) - 1}" y="${height - 3}" text-anchor="end">${t('todayWord')}</text>`
      : `<text class="g-date" x="${x(i) + 3}" y="${height - 3}">${dateText(d.n, { day: 'numeric', month: 'short' })}</text>`)).join('');
  el.classList.add('past-graph');
  el.innerHTML = `<div class="seg" role="group" aria-label="${t('levelAria')}">${modes.map((m) => `<button type="button" data-mode="${m}" aria-pressed="${m === mode}">${t(m)}</button>`).join('')}</div>
    <div class="g-box">
      <div class="g-names" aria-hidden="true">${rows.map(([key]) => `<span>${t(key)}</span>`).join('')}</div>
      <div class="g-scroll" tabindex="0" role="img" aria-label="${t(mode)}: ${rows.map(([key, n]) => `${t(key)}: ${n}`).join(', ')}">
        <svg width="${width}" height="${height}" aria-hidden="true">
          <rect class="g-day" width="${COL}" height="${LINE + ROW}" rx="4" visibility="hidden"/>
          ${[1, 2].map((r) => `<path class="g-grid" d="M0 ${LINE - r * ROW}H${width}"/>`).join('')}<path class="g-line" d="M0 ${LINE}H${width}"/>
          ${days.map(mark).join('')}${dates}
        </svg>
      </div>
      <div class="g-counts" aria-hidden="true">${rows.map(([, n]) => `<span>${n}</span>`).join('')}<small>${t('total')}</small></div>
    </div>
    <p class="g-read" aria-live="polite">${t(played ? 'graphHint' : 'graphEmpty')}</p>`;
  const scroll = el.querySelector('.g-scroll'), band = el.querySelector('.g-day'), read = el.querySelector('.g-read');
  const fade = () => scroll.classList.toggle('more', scroll.scrollLeft > 0);   // older days on the left
  scroll.addEventListener('scroll', fade);
  scroll.scrollLeft = width;   // today is at the right end
  fade();
  let at = -1;
  const point = (i) => {
    if (i < 0 || i >= days.length || i === at) return;
    at = i;
    const { n, result, tries } = days[i];
    band.setAttribute('x', x(i));
    band.setAttribute('visibility', 'visible');
    read.textContent = `#${n} · ${dateText(n, { weekday: 'long', day: 'numeric', month: 'long' })}: ` +
      ({ won: t('inTries' + tries), lost: t('unsolved'), open: t('unfinished'), none: t('notPlayed') })[result].toLocaleLowerCase();
  };
  const under = (e) => point(Math.floor((e.clientX - scroll.firstElementChild.getBoundingClientRect().left) / COL));
  scroll.addEventListener('click', under);
  scroll.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') under(e); });
  scroll.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!d) return;
    e.preventDefault();
    point(at < 0 ? days.length - 1 : at + d);
    scroll.scrollLeft = Math.min(x(at), Math.max(scroll.scrollLeft, x(at + 1) - scroll.clientWidth));
  });
  el.querySelectorAll('.seg button').forEach((b) => b.addEventListener('click', () => {
    el.dataset.mode = b.dataset.mode;
    fillPastGraph(el, options);
    el.querySelector(`[data-mode="${b.dataset.mode}"]`).focus();
  }));
}
