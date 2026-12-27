/* shared/ui/modal.js: dialogs with focus trap, Escape and focus return.
 *
 * Modals are elements hidden with style="display:none" and shown as flex,
 * with role="dialog" aria-modal="true". Only one is open at a time. While one is
 * open the page behind it is dimmed (a .modal-scrim put just before the window; its
 * look is in page.css; not behind a .modal-overlay, which is its own) and doesn't
 * scroll (html.window-open).
 *
 *   const modals = createModalManager({ modals, fallback, onHidden, escapeAction, scrim })
 *     modals        the managed elements
 *     fallback()    a dialog to treat as current when none is open (e.g. a
 *                   welcome screen shown with other code), or null
 *     onHidden(wasOpen)    after hideAll(), with the modals that were open
 *     escapeAction(modal)  what Escape does: 'hide' (default), 'ignore', or a
 *                          function to call instead
 *     scrim                false: the page isn't dimmed or held still (Choordination,
 *                          whose camera stays in view)
 *   modals.open(modal, opener)   hides the others, shows this one, focuses its
 *                                first control (not a link in a paragraph nor
 *                                the Patreon button; close buttons last; when it is
 *                                a choice in a .choice-grid, the one in use); focus
 *                                returns to `opener` when it is hidden
 *   modals.hideAll(returnFocus = true)
 *   modals.dismiss()             what Escape and a tap outside do (escapeAction):
 *                                false when the window has to be answered instead
 *   modals.current()             the open modal, else fallback(), else null
 *   modals.focusablesIn(el)
 *
 * On touch screens a .has-dropdowns window too tall for the screen scrolls (class
 * "scrolls"), and Android's Back closes the open list, then the window.
 *
 * Creating a manager adds one document keydown listener (Escape, and Tab kept
 * inside the current dialog). Close buttons conventionally have class "close-btn".
 */

import { closeAllSelect } from './select.js';

const byTouch = matchMedia('not all and (hover: hover) and (pointer: fine)');   // as in page.css
const LIST = '.select-items:not(.select-hide)';

export const focusablesIn = (el) => [...el.querySelectorAll('button, [href], input, select, [tabindex]:not([tabindex="-1"])')]
  .filter(n => !n.disabled && n.offsetParent !== null);

export function createModalManager({ modals, fallback = () => null, onHidden = null, escapeAction = () => 'hide', scrim = true }) {
  const root = document.documentElement;
  let dim = null;
  let openModalEl = null;
  let modalOpener = null;

  // On a touch screen a window with dropdowns lets their lists reach past its edge, until it is
  // too tall for the screen: then it scrolls (class "scrolls", page.css). Measured again whenever
  // something in it changes size (another language, a note, the bug report), not under an open list.
  function fit() {
    const w = openModalEl;
    if (!w || !w.matches('.centered-modal.has-dropdowns') || w.querySelector(LIST)) return;
    const top = w.scrollTop;
    w.classList.remove('scrolls');
    if (!byTouch.matches || w.scrollHeight <= w.clientHeight + 1) return;
    w.style.setProperty('--win-top', getComputedStyle(w).paddingTop);
    w.classList.add('scrolls');
    w.scrollTop = top;
  }
  const sizes = new ResizeObserver(fit);
  window.addEventListener('resize', fit);
  document.addEventListener('listclosed', fit);

  // Android's Back closes what is open first: the list, then the window. A window that has to be
  // answered gets no watcher, so Back leaves the page as before.
  let watcher = null;
  function watch(modal) {
    if (!window.CloseWatcher || !matchMedia('(pointer: coarse)').matches || escapeAction(modal) === 'ignore') return;
    watcher = new CloseWatcher();
    watcher.onclose = () => {
      watcher = null;
      if (modal.querySelector(LIST)) { closeAllSelect(null); watch(modal); return; }
      if (dismiss() && openModalEl === modal && !watcher) watch(modal);
    };
  }
  function unwatch() {
    const w = watcher;
    watcher = null;
    if (w) { w.onclose = null; w.destroy(); }
  }

  function hold(modal) {
    if (!scrim) return;
    // A scroll bar that takes room keeps it, so the page doesn't jump sideways.
    root.classList.toggle('keeps-scrollbar', window.innerWidth > root.clientWidth);
    root.classList.add('window-open');
    if (modal.classList.contains('modal-overlay')) return;
    dim = document.createElement('div');
    dim.className = 'modal-scrim';
    modal.before(dim);
  }
  function letGo() {
    root.classList.remove('window-open', 'keeps-scrollbar');
    if (dim) dim.remove();
    dim = null;
  }
  function open(modal, opener) {
    hideAll(false);
    hold(modal);
    modal.style.display = 'flex';
    openModalEl = modal;
    modalOpener = opener || null;
    fit();
    for (const child of modal.children) sizes.observe(child);
    watch(modal);
    const f = focusablesIn(modal);
    // The first control, but not a link inside running text (an About window:
    // its first link sits mid-paragraph) and not the Patreon button (a window that
    // opens on it looks like it opened to ask for money), then the close button.
    const first = (f.find(n => !n.matches('.close-btn, .patreon-btn') && !n.closest('p')) || f.find(n => n.classList.contains('close-btn')) || f[0] || modal);
    // A window that opens on its choices opens on the one in use.
    const chosen = first.closest('.choice-grid') && f.find(n => n.closest('.choice-grid') && n.matches('[aria-pressed="true"], [aria-checked="true"]'));
    (chosen || first).focus({ preventScroll: true }); // a long window opens at its top, not at its button
    if (chosen) chosen.scrollIntoView({ block: 'nearest' });
  }
  function hideAll(returnFocus = true) {
    const wasOpen = modals.filter(m => m.style.display === 'flex');
    modals.forEach(m => { m.style.display = 'none'; m.classList.remove('scrolls'); });
    sizes.disconnect();
    unwatch();
    letGo();
    if (onHidden) onHidden(wasOpen);
    if (returnFocus && modalOpener && document.contains(modalOpener)) modalOpener.focus();
    openModalEl = null;
    modalOpener = null;
  }
  function current() {
    return openModalEl || fallback() || null;
  }
  function dismiss() {
    const modal = current();
    const action = modal ? escapeAction(modal) : 'ignore';
    if (action === 'ignore') return false;
    if (typeof action === 'function') action();
    else hideAll();
    return true;
  }
  document.addEventListener('keydown', (e) => {
    const modal = current();
    if (!modal) return;
    if (e.key === 'Escape') {
      if (dismiss()) e.preventDefault();
      return;
    }
    if (e.key === 'Tab') {
      const f = focusablesIn(modal);
      if (f.length === 0) { e.preventDefault(); return; }
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || !modal.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !modal.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    }
  });
  return { open, hideAll, dismiss, current, focusablesIn };
}
