/* shared/ui/move-progress.js: "Move my progress", the window that brings the
 * courses' stars to another device with a QR code, a link or a file (spec:
 * specs/move-progress.md; what is moved and how two devices are combined:
 * shared/progress.js). Look: move-progress.css. Words: move… in strings.js.
 *
 *   const move = createMove({ t })     builds the window and its button at the end
 *                                      of #settings-modal (above Start the course over).
 *                                      Call it before createModalManager
 *   move.modal                         for the manager's list of windows
 *   move.connect(modals)               after the manager is made
 *   move.start()                       the last thing the page does: opens what came
 *                                      with the address (#progress=…)
 *
 * The progress in a link is after the #, which browsers never send to a site, and
 * leaves the address bar as soon as it is read. What is added is written to
 * localStorage, then the page reloads, so every tool reads it as if it had always
 * been there; other open tabs of the courses reload too.
 */
import { readProgress, pack, unpack, findCode, combine, changes, starCount, isEmpty } from '../progress.js';
import { qrMatrix, qrPath } from '../qr.js';
import { dayKey } from '../streak.js';
import { loadSettings, showProblem, hideProblem } from './page.js';

const MOVED = 'open-music-tools.moved', DONE = 'open-music-tools.move-done';
const COURSES = [['m', 'moveTheory'], ['e', 'moveEar'], ['h', 'moveHarmony']];
const touch = () => matchMedia('(pointer: coarse)').matches;
const seenMove = () => { try { return localStorage.getItem(MOVED); } catch { return null; } };

const HTML = `
  <div class="modal-header">
    <h2 id="move-title" data-i18n="moveBtn">Move my progress</h2>
    <button class="close-btn" data-i18n-aria="closeAria" aria-label="Close">×</button>
  </div>
  <div class="move-main">
    <div class="move-cols">
      <section class="move-part" aria-labelledby="move-send-h">
        <h3 id="move-send-h" data-i18n="moveSendH"></h3>
        <p class="move-none flat" data-i18n="moveNone" hidden></p>
        <div class="move-send">
          <p class="flat" data-i18n="moveSend"></p>
          <div class="move-code"></div>
          <p class="move-have about-small"></p>
          <button type="button" class="btn move-link"></button>
          <button type="button" class="btn move-save" data-i18n="moveFile"></button>
        </div>
      </section>
      <section class="move-part" aria-labelledby="move-get-h">
        <h3 id="move-get-h" data-i18n="moveGetH"></h3>
        <p id="move-get-p" class="flat" data-i18n="moveGet"></p>
        <form class="move-form">
          <input type="url" class="move-paste" placeholder="https://" autocomplete="off" autocapitalize="off" spellcheck="false" data-i18n-aria="movePaste" aria-describedby="move-get-p">
          <button type="submit" class="btn move-open" data-i18n="moveOpen"></button>
        </form>
        <p class="mic-msg move-problem" role="alert" hidden></p>
        <button type="button" class="btn move-pick" data-i18n="movePick"></button>
        <input type="file" class="move-file" accept=".txt,text/plain" hidden>
        <p class="about-small" data-i18n="moveHome"></p>
        <p class="about-small move-private" data-i18n="movePrivate"></p>
      </section>
    </div>
  </div>
  <div class="move-found" hidden>
    <p class="move-say flat"></p>
    <table class="move-table"><thead><tr><th scope="col" data-i18n="moveStars"></th><th scope="col" class="move-here" data-i18n="moveHere"></th><th scope="col" class="move-after" data-i18n="moveAfter"></th></tr></thead><tbody></tbody></table>
    <p class="about-small move-keep" data-i18n="moveKeep"></p>
    <p class="mic-msg move-blocked" role="alert" hidden></p>
    <div class="move-actions">
      <button type="button" class="btn move-not" data-i18n="moveNot"></button>
      <button type="button" class="btn btn-primary move-add" data-i18n="moveAdd"></button>
      <button type="button" class="btn btn-primary move-ok" data-i18n="moveOk"></button>
    </div>
  </div>`;

export function createMove({ t }) {
  const modal = document.createElement('div');
  modal.id = 'move-modal';
  modal.className = 'centered-modal move-modal';
  modal.style.display = 'none';
  for (const [name, value] of [['role', 'dialog'], ['aria-modal', 'true'], ['aria-labelledby', 'move-title'], ['tabindex', '-1']]) modal.setAttribute(name, value);
  modal.innerHTML = HTML;
  const settings = document.getElementById('settings-modal'), $ = (name) => modal.querySelector(`.${name}`);
  settings.after(modal);

  const group = document.createElement('div'), reset = settings.querySelector('.reset-group');
  group.className = 'control-group move-group';
  group.innerHTML = '<button type="button" id="move-btn" class="btn" data-i18n="moveBtn"></button>';
  if (reset) reset.before(group); else settings.append(group);
  const button = group.firstElementChild;

  const linkBtn = $('move-link'), paste = $('move-paste'), problem = $('move-problem'), blocked = $('move-blocked');
  let modals = null, found = null, saidCopied = 0;
  const loadedAt = seenMove();

  const link = () => `${location.origin}${location.pathname}#progress=${pack(readProgress(loadSettings))}`;
  const canShare = () => touch() && !!navigator.share;
  const linkWords = () => { linkBtn.textContent = t(canShare() ? 'moveShare' : 'moveCopy'); };

  function show(view) {
    $('move-main').hidden = view !== 'main';
    $('move-found').hidden = view === 'main';
    modal.classList.toggle('wide', view === 'main');
    hideProblem(problem);
    hideProblem(blocked);
  }
  function drawMain() {
    const mine = readProgress(loadSettings), none = isEmpty(mine);
    $('move-none').hidden = !none;
    $('move-send').hidden = none;
    paste.value = '';
    if (none) return;
    const { d, size } = qrPath(qrMatrix(link()));
    $('move-code').innerHTML = `<svg viewBox="0 0 ${size} ${size}" role="img" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
    $('move-code').firstElementChild.setAttribute('aria-label', t('moveCode'));
    const have = COURSES.filter(([id]) => starCount(mine, id));
    $('move-have').textContent = have.length ? `${t('moveHave')} ${have.map(([id, key]) => `${t(key)}: ${starCount(mine, id)}`.replaceAll(' ', '\u00a0')).join(' · ')}` : '';
    linkWords();
  }
  // The stars, course by course: before and after, or (after null) only what there is.
  function drawTable(before, after) {
    const last = after || before, list = COURSES.filter(([id]) => starCount(last, id));
    $('move-table').hidden = !list.length;
    $('move-here').textContent = after ? t('moveHere') : '';
    $('move-after').textContent = after ? t('moveAfter') : '';
    $('move-table').querySelector('tbody').replaceChildren(...list.map(([id, key]) => {
      const row = document.createElement('tr'), name = document.createElement('th');
      name.scope = 'row';
      name.textContent = t(key);
      row.append(name, ...[after ? starCount(before, id) : '', starCount(last, id)].map((n) => { const cell = document.createElement('td'); cell.textContent = n; return cell; }));
      return row;
    }));
  }
  function open(view, opener = null) {
    show(view);
    modals.open(modal, opener);
    // A phone's keyboard would jump up over the window.
    if (document.activeElement === paste && touch()) modal.focus({ preventScroll: true });
  }
  // `ask`: something new to add; else this device has all of it, or has just got it (done).
  function drawFound(words, ask) {
    $('move-say').textContent = t(words);
    $('move-keep').hidden = $('move-not').hidden = $('move-add').hidden = !ask;
    $('move-ok').hidden = ask;
  }
  function look(code, problemKey, opener) {
    const read = code ? unpack(code, dayKey()) : { error: 'broken' };
    if (read.error) {
      if (!modals.current()) { drawMain(); open('main', opener); }
      showProblem(problem, () => t(read.error === 'newer' ? 'moveNewer' : problemKey));
      return false;
    }
    found = read.progress;
    const mine = readProgress(loadSettings), more = Object.keys(changes(loadSettings, found, dayKey())).length > 0;
    drawTable(mine, more ? combine(mine, found, dayKey()) : null);
    drawFound(more ? 'moveFound' : 'moveSame', more);
    if (modals.current() === modal) { show('found'); $(more ? 'move-add' : 'move-ok').focus({ preventScroll: true }); modal.scrollTop = 0; } else { open('found', opener); $(more ? 'move-add' : 'move-ok').focus({ preventScroll: true }); }
    return true;
  }
  function add() {
    const out = changes(loadSettings, found, dayKey()), old = {};
    try {
      for (const key of Object.keys(out)) old[key] = localStorage.getItem(key);
      for (const [key, value] of Object.entries(out)) localStorage.setItem(key, JSON.stringify(value));
      localStorage.setItem(MOVED, String(Date.now()));
    } catch {   // all or nothing
      for (const [key, value] of Object.entries(old)) try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* storage unavailable */ }
      showProblem(blocked, () => t('moveBlocked'));
      return;
    }
    try { sessionStorage.setItem(DONE, '1'); } catch { /* it reloads without a word */ }
    location.reload();
  }

  button.addEventListener('click', () => { drawMain(); open('main', document.getElementById('settings-btn')); });
  function copy(text) {
    const said = () => { linkBtn.textContent = t('bugCopied'); clearTimeout(saidCopied); saidCopied = setTimeout(linkWords, 2000); };
    const byHand = () => {
      const all = document.createElement('textarea');
      all.value = text;
      modal.append(all);
      all.select();
      if (document.execCommand('copy')) said();
      all.remove();
      linkBtn.focus({ preventScroll: true });
    };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(said, byHand); else byHand();
  }
  linkBtn.addEventListener('click', () => {
    const url = link();
    if (canShare()) navigator.share({ url }).catch((e) => { if (e.name !== 'AbortError') copy(url); }); else copy(url);
  });
  $('move-save').addEventListener('click', () => {
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([`Open Music Tools: ${t('moveBtn')}, ${dayKey()}\n${link()}\n`], { type: 'text/plain' }));
    a.href = url;
    a.download = `Open Music Tools ${dayKey()}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  });
  $('move-form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!look(findCode(paste.value), 'moveBad')) { paste.setAttribute('aria-invalid', 'true'); paste.focus(); paste.select(); }
  });
  $('move-form').noValidate = true;
  paste.addEventListener('input', () => { paste.removeAttribute('aria-invalid'); hideProblem(problem); });
  $('move-pick').addEventListener('click', () => $('move-file').click());
  $('move-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    let text = '';
    try { if (file.size < 100000) text = await file.text(); } catch { /* it can't be read: said below */ }
    if (modals.current() === modal) look(findCode(text), 'moveBadFile');
  });
  $('move-add').addEventListener('click', add);
  for (const name of ['move-not', 'move-ok']) $(name).addEventListener('click', () => modals.hideAll());
  // Letters typed here are not the tool's keys.
  paste.addEventListener('keydown', (e) => { if (e.key !== 'Escape' && e.key !== 'Tab') e.stopPropagation(); });

  function fromAddress(opener) {
    if (!location.hash.startsWith('#progress=')) return false;
    const code = findCode(location.hash);
    history.replaceState(history.state, '', location.pathname + location.search);
    look(code, 'moveBad', opener);
    return true;
  }
  return {
    modal,
    connect(manager) { modals = manager; },
    start() {
      let done = false;
      try { done = !!sessionStorage.getItem(DONE); sessionStorage.removeItem(DONE); } catch { /* storage unavailable */ }
      if (!fromAddress() && done) { drawTable(readProgress(loadSettings), null); drawFound('moveDone', false); open('found'); }
      // A link opened while the page is already there only changes the address.
      window.addEventListener('hashchange', () => fromAddress());
      // Progress added in another tab, or before coming Back here: this page still has the old one.
      window.addEventListener('storage', (e) => { if (e.key === MOVED && e.newValue) location.reload(); });
      window.addEventListener('pageshow', (e) => { if (e.persisted && seenMove() !== loadedAt) location.reload(); });
    },
  };
}
