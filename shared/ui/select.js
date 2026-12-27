/* shared/ui/select.js: accessible custom dropdowns (combobox + listbox).
 *
 * Markup: a native <select> inside <div class="custom-select">, ideally in a
 * .control-group with a <label> (used as the accessible name):
 *   <div class="control-group"><label>Key</label>
 *     <div class="custom-select"><select id="key">...</select></div></div>
 * The native select stays the source of truth: read select.value and listen
 * for its 'change' event as usual.
 *
 *   setupCustomSelects()          (re)builds every .custom-select on the page;
 *                                 call it again after changing options or labels
 *   buildCustomSelect(container)  (re)builds one
 *   closeAllSelect(except)        closes every open list except `except`
 *
 * Keyboard: arrows, Home/End, Enter/Space, Escape, Tab, and letters that jump to a
 * name. Disabled options are skipped. After a choice with the mouse the focus lets
 * go, so the page's own keys work again; in a window it stays. Importing this module adds one document click listener that closes
 * open lists. Styles: shared/ui/select.css.
 *
 * A list opens below its trigger, or above it (class "select-up") when there
 * is more room there, and is shortened to fit the screen, so it never needs the
 * page scrolled. Highlighting an option scrolls only the list. A list is as wide as
 * its longest name and stays inside the page and any container that scrolls (on a page
 * drawn turned, as wide as its box). By finger, a list with more names than fit ends in the
 * middle of one, and a tap beside an open list only closes it. A list that closes sends
 * 'listclosed' from its .custom-select (modal.js). On a phone a scrolling container other
 * than a .scrolls window (modal.js) cuts a list off: give it overflow: visible.
 *
 *   setSelectRoom(fn)  replaces how that room is measured: fn(trigger) ->
 *                      { above, below } in px. For a page drawn turned by a
 *                      CSS transform (the Piano on an upright phone), where
 *                      the screen's top is not the page's top.
 */
const computer = matchMedia('(min-width: 701px) and (hover: hover) and (pointer: fine)');   // as in select.css
const touch = matchMedia('(pointer: coarse)');
let measureRoom = (trigger) => {
  const r = trigger.getBoundingClientRect();
  return { above: r.top, below: window.innerHeight - r.bottom };
};
export function setSelectRoom(fn) { measureRoom = fn; }

export function closeAllSelect(except) {
  document.querySelectorAll('.custom-select').forEach(cs => {
    if (cs === except) return;
    const list = cs.querySelector('.select-items');
    const trig = cs.querySelector('.select-selected');
    if (list && !list.classList.contains('select-hide')) { list.classList.add('select-hide'); cs.dispatchEvent(new Event('listclosed', { bubbles: true })); }
    if (trig) { trig.classList.remove('select-arrow-active'); trig.setAttribute('aria-expanded', 'false'); trig.removeAttribute('aria-activedescendant'); }
  });
}
document.addEventListener('click', () => closeAllSelect(null));
// A finger beside an open list only closes it: what is under it isn't pressed (the click that
// follows is dropped). Except another list's box, a text box, and a button that stops what is
// running. A tool with another such button: add it here.
const STOPS = ':is(#start-btn, #play-btn, #listen-btn, #go-btn, #compare-btn)[aria-pressed="true"], #play-btn.busy, button.recording, button:has(use[href="#i-stop"])';
let dropClick = false;
window.addEventListener('pointerdown', (e) => {
  dropClick = false;
  if (e.pointerType !== 'touch') return;
  const box = document.querySelector('.select-arrow-active')?.closest('.custom-select'), at = e.target;
  if (!box || box.contains(at)) return;
  closeAllSelect(null);
  // A slider (a computer with a touch screen; elsewhere select.css lets it alone) must see its whole press.
  if (at.closest?.(`.select-selected, input:not([type="checkbox"], [type="radio"]), textarea, ${STOPS}`)) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  dropClick = true;
}, true);
window.addEventListener('pointercancel', () => { dropClick = false; }, true);   // it scrolled: no click follows
window.addEventListener('click', (e) => {
  if (!dropClick || !e.detail) return;   // detail 0: a key pressed the button, not the finger
  dropClick = false;
  e.preventDefault();
  e.stopImmediatePropagation();
}, true);
// A list was measured for the window it opened in (a phone's keyboard also resizes the page, so not there).
window.addEventListener('resize', () => { if (computer.matches) closeAllSelect(null); });

export function buildCustomSelect(container) {
  const sel = container.querySelector('select');
  if (!sel) return;
  // Rebuilt while in use (e.g. a new language chosen in it): focus stays on it.
  const hadFocus = container.contains(document.activeElement);
  container.querySelectorAll('.select-selected, .select-items').forEach(n => n.remove());

  const labelEl = container.closest('.control-group')?.querySelector('label') || document.querySelector(`label[for="${sel.id}"]`);
  const listId = 'listbox-' + sel.id;
  const trigger = document.createElement('div');
  trigger.className = 'select-selected';
  trigger.tabIndex = 0;
  trigger.setAttribute('role', 'combobox');
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', listId);
  const name = labelEl ? labelEl.textContent : sel.getAttribute('aria-label');
  if (name) trigger.setAttribute('aria-label', name);

  const list = document.createElement('div');
  list.className = 'select-items select-hide';
  list.id = listId;
  list.setAttribute('role', 'listbox');

  const optionEls = [];
  let highlight = Math.max(0, sel.selectedIndex), px, py;

  const syncTriggerText = () => {
    const opt = sel.options[Math.max(0, sel.selectedIndex)];
    trigger.textContent = opt ? opt.textContent : '';
  };
  const isOpen = () => !list.classList.contains('select-hide');
  // Below the trigger, or above when there is more room there; never taller than the room.
  const placeList = () => {
    list.classList.remove('select-up');
    list.style.maxHeight = '';
    list.style.left = '';
    list.style.maxWidth = '';
    const room = measureRoom(trigger), r = trigger.getBoundingClientRect();
    const turned = document.body.classList.contains('turned');   // drawn sideways: its lists are as wide as their boxes
    const wider = computer.matches || (touch.matches && !turned);
    let min = 8, max = document.documentElement.clientWidth - 8;
    // Also inside the window that scrolls it (Chordigits' Settings; on phones a window too tall for the
    // screen, whose title stays at its top). Other scrolling boxes on phones only limit the width.
    const scroller = container.closest('.scrolls');
    if (wider || scroller) for (let p = container.parentElement; p && p !== document.body; p = p.parentElement) {
      if (getComputedStyle(p).overflowX === 'visible') continue;
      const b = p.getBoundingClientRect(), left = b.left + p.clientLeft, top = b.top + p.clientTop;
      min = Math.max(min, left + 8); max = Math.min(max, left + p.clientWidth - 8);
      if (computer.matches) { room.above = Math.min(room.above, r.top - top); room.below = Math.min(room.below, top + p.clientHeight - r.bottom); }
      if (computer.matches || p !== scroller) continue;
      // Through measureRoom, so it is right on a page drawn turned too.
      const own = measureRoom(trigger), its = measureRoom(p), border = p.offsetHeight - p.clientHeight - p.clientTop;
      const title = p.querySelector('.modal-header')?.offsetHeight || 0;
      room.above = Math.min(room.above, own.above - its.above - p.clientTop - title); room.below = Math.min(room.below, own.below - its.below - border);
    }
    if (wider && !computer.matches && !container.classList.contains('compact-grid')) list.style.maxWidth = Math.max(trigger.offsetWidth, Math.floor(max - min)) + 'px';
    const below = room.below - 14, above = room.above - 14;   // 6 px gap + 8 px to the edge
    const need = list.offsetHeight;
    const up = need > below && above > below;
    list.classList.toggle('select-up', up);
    const space = up ? above : below;
    if (need > space) list.style.maxHeight = Math.max(96, Math.floor(space)) + 'px';
    // By finger there is no scroll bar to see: a list that goes on ends in the middle of a name.
    if (touch.matches && list.scrollHeight > list.clientHeight) {
      const middles = optionEls.map(o => o.offsetTop + o.offsetHeight / 2).filter(y => y <= list.clientHeight);
      const cut = Math.floor(Math.max(0, ...middles)) + list.offsetHeight - list.clientHeight;
      if (cut >= 96) list.style.maxHeight = cut + 'px';
    }
    // A list wider than its box: moved left until it fits the page or the window that scrolls it.
    if (!wider) return;
    const wide = list.offsetWidth;
    if (wide <= trigger.offsetWidth) return;
    const x = Math.max(min, Math.min(r.left, max - wide));
    if (x !== r.left) list.style.left = (x - r.left) + 'px';
  };
  const open = () => {
    closeAllSelect(container);
    list.classList.remove('select-hide');
    placeList();
    trigger.classList.add('select-arrow-active');
    trigger.setAttribute('aria-expanded', 'true');
    highlight = Math.max(0, sel.selectedIndex);
    const now = optionEls[highlight];
    // By finger the choice in use opens in the middle, with names above and below it.
    if (touch.matches && now && (now.offsetTop < list.scrollTop || now.offsetTop + now.offsetHeight > list.scrollTop + list.clientHeight)) list.scrollTop = now.offsetTop - (list.clientHeight - now.offsetHeight) / 2;
    updateHighlight();
  };
  const close = () => {
    list.classList.add('select-hide');
    container.dispatchEvent(new Event('listclosed', { bubbles: true }));   // modal.js measures its window again
    trigger.classList.remove('select-arrow-active');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.removeAttribute('aria-activedescendant');
  };
  const updateHighlight = (reveal = true) => {
    optionEls.forEach((o, i) => o.classList.toggle('option-highlight', i === highlight));
    const o = optionEls[highlight];
    if (!o) return;
    trigger.setAttribute('aria-activedescendant', o.id);
    if (!reveal) return;
    // Scroll the list only (scrollIntoView would also scroll the page or a window).
    if (o.offsetTop < list.scrollTop) list.scrollTop = o.offsetTop;
    else if (o.offsetTop + o.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = o.offsetTop + o.offsetHeight - list.clientHeight;
  };
  // After the mouse, the page's own keys work again (Space, the piano's letters): the focus lets go.
  // In a window it stays (Tab needs it), and with the keyboard or a screen reader too (detail 0).
  // A change can rebuild this select (a new language), so the trigger is looked up again.
  const letGo = (e) => {
    const now = container.querySelector('.select-selected');
    if (e.detail > 0 && !container.closest('.centered-modal')) now.blur(); else now.focus();
  };
  // Letters typed in an open list jump to a name, as in a system menu; the same letter again: the next one.
  let typed = '', typedAt = 0;
  const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/♭/g, 'b').replace(/♯/g, '#').toLowerCase().trim();
  const jump = (key) => {
    const now = Date.now();
    typed = (now - typedAt > 600 ? '' : typed) + plain(key); typedAt = now;
    const names = optionEls.map(o => o.classList.contains('option-disabled') ? '' : plain(o.textContent));
    const n = names.length, same = typed.length > 1 && [...typed].every(c => c === typed[0]);
    const next = (word, from) => { for (let k = 0; k < n; k++) { const i = (from + k) % n; if (names[i].startsWith(word)) return i; } return -1; };
    let i = names.indexOf(typed);
    if (i < 0 || (i === highlight && typed.length === 1)) i = next(typed, typed.length === 1 ? highlight + 1 : highlight);
    if (i < 0 && same) i = next(typed[0], highlight + 1);
    if (i >= 0) { highlight = i; updateHighlight(); }
  };
  // Match by value (via selectedIndex), never by innerHTML.
  const commit = (i) => {
    if (!sel.options[i] || sel.options[i].disabled) return;
    if (sel.selectedIndex !== i) {
      sel.selectedIndex = i;
      optionEls.forEach((o, j) => { o.classList.toggle('same-as-selected', j === i); o.setAttribute('aria-selected', String(j === i)); });
      syncTriggerText();
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    }
  };
  const move = (delta) => {
    let i = highlight;
    for (let guard = 0; guard < sel.options.length; guard++) {
      i = (i + delta + sel.options.length) % sel.options.length;
      if (!sel.options[i].disabled) { highlight = i; break; }
    }
    updateHighlight();
  };

  [...sel.options].forEach((opt, i) => {
    const o = document.createElement('div');
    o.id = listId + '-opt-' + i;
    o.setAttribute('role', 'option');
    o.dataset.value = opt.value;
    o.textContent = opt.textContent;
    o.setAttribute('aria-selected', String(i === sel.selectedIndex));
    if (i === sel.selectedIndex) o.classList.add('same-as-selected');
    if (opt.disabled) { o.setAttribute('aria-disabled', 'true'); o.classList.add('option-disabled'); }
    o.addEventListener('click', (e) => { e.stopPropagation(); if (opt.disabled) return; commit(i); close(); letGo(e); });
    o.addEventListener('pointermove', (e) => {   // one marked row: the mouse and the arrows move the same one
      if (e.clientX === px && e.clientY === py) return;   // the list moved, not the mouse
      px = e.clientX; py = e.clientY;
      if (e.pointerType !== 'mouse' || opt.disabled || highlight === i) return;
      list.classList.remove('kbd'); highlight = i; updateHighlight(false);
    });
    list.appendChild(o);
    optionEls.push(o);
  });
  syncTriggerText();

  trigger.addEventListener('click', (e) => { e.stopPropagation(); list.classList.remove('kbd'); if (isOpen()) { close(); letGo(e); } else open(); });
  list.addEventListener('mousedown', (e) => { if (e.target !== list || e.offsetX < list.clientWidth) e.preventDefault(); });   // the trigger keeps the focus
  list.addEventListener('click', (e) => e.stopPropagation());   // the thin edge beside the names
  trigger.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') list.classList.add('kbd');   // the highlight outline is for arrow keys only
    switch (e.key) {
      case 'ArrowDown': e.preventDefault(); isOpen() ? move(1) : open(); break;
      case 'ArrowUp': e.preventDefault(); isOpen() ? move(-1) : open(); break;
      case 'Enter': case ' ': e.preventDefault(); if (isOpen()) { commit(highlight); close(); } else open(); break;
      case 'Home': if (isOpen()) { e.preventDefault(); highlight = -1; move(1); } break;
      case 'End': if (isOpen()) { e.preventDefault(); highlight = 0; move(-1); } break;
      case 'Escape': if (isOpen()) { e.preventDefault(); e.stopPropagation(); close(); } break;
      case 'Tab': if (isOpen()) close(); break;
      default: if (isOpen() && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); e.stopPropagation(); jump(e.key); }
    }
  });

  container.appendChild(trigger);
  container.appendChild(list);
  if (hadFocus) trigger.focus();
}
export function setupCustomSelects() {
  document.querySelectorAll('.custom-select').forEach(buildCustomSelect);
}
