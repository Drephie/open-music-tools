/* shared/ui/find-words.js: a way to a song's right words: a link to AZLyrics' own search,
 * with the artist and the song already typed there (Drephie, 2026-12-28). Used by the Chord
 * Finder and the Karaoke Maker, wherever words are pasted or looked over. Needs find-words.css, and the strings find*
 * (chord-finder/strings.js) in the tool's own. Nothing is loaded from AZLyrics and nothing is
 * sent there before the person opens the link; then it gets the song's name.
 *
 *   createFindWords(row, { t, tf, open, close }) -> find
 *     row: an empty element. When the title says which song it is (songName, ../song-words.js),
 *     a link to look for it, and a button to change the name. When it doesn't, a question,
 *     and a button that opens a window asking for the artist and the song.
 *     open(window, opener), close(): the tool's modal manager
 *     find.window     the window, for createModalManager's list. Make this before the
 *                     manager and before the first i18n.apply()
 *     find.show(song, title)   song: any object that stands for this song (the name typed for
 *                     it is remembered while the page is open). title '' or null when there is none
 *     find.hide()
 */
import { songName } from '../song-words.js';

// Their search shows the name in its box; Search has to be pressed there.
const address = ({ artist, song }) => `https://www.azlyrics.com/search/?q=${encodeURIComponent(`${artist} ${song}`.trim())}`;
const both = ({ artist, song }) => [artist, song].filter(Boolean).join(' – ');

export function createFindWords(row, { t, tf, open, close }) {
  row.classList.add('find-words');
  row.innerHTML = `<p class="hint flat"></p>
    <a class="btn small-btn" target="_blank" rel="noopener noreferrer"></a>
    <button type="button" class="btn small-btn"></button>`;
  const [how, link, ask] = row.children;
  const box = document.createElement('div');
  box.id = 'find-modal'; box.className = 'centered-modal'; box.tabIndex = -1; box.style.display = 'none';
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'find-title');
  box.innerHTML = `<div class="modal-header">
      <h2 id="find-title" data-i18n="findTitle"></h2>
      <button class="close-btn" data-i18n-aria="closeAria">×</button>
    </div>
    <form class="find-form" novalidate>
      <label for="find-artist" class="setting-label" data-i18n="findArtist"></label>
      <input id="find-artist" class="find-field" type="text" maxlength="80" autocomplete="off" spellcheck="false" enterkeyhint="next">
      <label for="find-song" class="setting-label" data-i18n="findSong"></label>
      <input id="find-song" class="find-field" type="text" maxlength="80" autocomplete="off" spellcheck="false" enterkeyhint="go">
      <p class="about-small" data-i18n="findHow"></p>
      <button type="submit" class="btn btn-primary" data-i18n="findGo"></button>
    </form>`;
  document.body.append(box);
  const artist = box.querySelector('#find-artist'), song = box.querySelector('#find-song'), go = box.querySelector('[type="submit"]');
  const typed = new WeakMap();   // song -> { title, name }: the name typed for it, until its title changes
  let now = null, title = '';
  const name = () => { const was = typed.get(now); return was && was.title === title ? was.name : songName(title); };
  const draw = () => {
    const known = name(), any = both(known);
    how.textContent = t(any ? 'findKnown' : 'findUnknown');
    link.hidden = !any;
    link.textContent = tf('findLook', { song: any });
    link.href = address(known);
    ask.textContent = t(any ? 'findOther' : 'findAsk');
  };
  const ready = () => { go.disabled = !song.value.trim(); };
  ask.addEventListener('click', () => {
    const known = name();
    artist.value = known.artist; song.value = known.song;
    ready();
    open(box, ask);
    (known.song ? song : artist).focus({ preventScroll: true });
  });
  song.addEventListener('input', ready);
  box.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (go.disabled) return;
    const given = { artist: artist.value.trim(), song: song.value.trim() };
    typed.set(now, { title, name: given });
    window.open(address(given), '_blank', 'noopener,noreferrer');
    draw();
    close();
  });
  return {
    window: box,
    show(which, its) { now = which; title = its || ''; row.hidden = false; draw(); },
    hide() { row.hidden = true; },
  };
}
