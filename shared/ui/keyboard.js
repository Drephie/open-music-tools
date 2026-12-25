/* shared/ui/keyboard.js: a piece of piano keyboard that shows where the fingers
 * go (Learn a Song). Styles: shared/ui/keyboard.css; colours: --key-* in themes.css.
 *
 *   createKeyboard(el, { lo, hi, label, onPress(midi), middle }) -> keyboard
 *     el: an empty element; lo, hi: MIDI notes, both white keys. label: what a
 *     screen reader calls it. onPress: a key tapped, clicked or pressed with
 *     Enter or Space; the arrow keys move along the keys (one Tab stop).
 *     middle: the words for middle C's little mark, read by screen readers (or a
 *     function that gives them)
 *   keyboard.show(keys, nameOf)
 *     keys: [{ midi, hand: 'right' | 'left', finger, stays, heard, missing }]
 *       finger: the number on the key, round for the right hand and square for
 *       the left, so colour is never the only sign. stays: the finger was
 *       already there (a small = on the key). heard: the microphone heard it.
 *       missing: it didn't. from: true, with no hand: where a finger comes from
 *       or goes to (a dashed outline).
 *     nameOf(midi) -> 'Sib' | '': the name written on a key (shared/theory.js names)
 *   keyboard.range(lo, hi)   other keys
 *   keyboard.flash(midi)     lights a key for a moment, as when it is heard
 */
import { accidentalHtml, prettyName } from './accidentals.js';
import { BLACK_KEY_LEAN } from '../theory.js';

const BLACK = [1, 3, 6, 8, 10];
const black = (midi) => BLACK.includes(midi % 12);
const realKeys = matchMedia('(min-width: 1000px) and (pointer: fine)');   // black keys where a real piano has them

export function createKeyboard(el, { lo, hi, label = '', onPress = () => {}, middle = '' }) {
  let keys = new Map(), shown = [], names = () => '';
  el.classList.add('kb');
  el.setAttribute('role', 'group');
  if (label) el.setAttribute('aria-label', label);

  function range(from, to) {
    [lo, hi] = [from, to];
    el.replaceChildren();
    keys = new Map();
    const all = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i), whites = all.filter((m) => !black(m));
    el.style.setProperty('--kb-whites', whites.length);
    for (const midi of all) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `kb-key ${black(midi) ? 'black' : 'white'}`;
      b.tabIndex = -1;
      b.dataset.midi = midi;
      if (midi === 60) b.classList.add('middle');
      b.innerHTML = '<span class="kb-finger" aria-hidden="true"></span><span class="kb-name" aria-hidden="true"></span>';
      keys.set(midi, b);
      el.append(b);
    }
    place();
    show(shown, names);
  }

  // Where a key stands: the white keys before it.
  function place() {
    const whites = [...keys.keys()].filter((m) => !black(m));
    keys.forEach((b, midi) => b.style.setProperty('--at', whites.filter((w) => w < midi).length + (black(midi) && realKeys.matches ? BLACK_KEY_LEAN[midi % 12] : 0)));
  }
  realKeys.addEventListener('change', place);

  function show(list, nameOf = names) {
    shown = list; names = nameOf;
    const on = new Map(list.map((k) => [k.midi, k]));
    let stop = null;
    keys.forEach((b, midi) => {
      const k = on.get(midi), name = names(midi);
      for (const c of ['right', 'left']) b.classList.toggle(c, !!k && k.hand === c);
      for (const c of ['stays', 'heard', 'missing', 'from']) b.classList.toggle(c, !!(k && k[c]));
      b.children[0].textContent = k && k.finger ? k.finger : '';
      b.children[1].innerHTML = name ? accidentalHtml(name) : '';
      b.setAttribute('aria-label', [name && prettyName(name), midi === 60 && (typeof middle === 'function' ? middle() : middle), k && k.finger].filter(Boolean).join(', ') || String(midi));
      b.tabIndex = -1;
      if (k && k.hand && stop === null) stop = b;
    });
    (stop || keys.get(60) || keys.values().next().value).tabIndex = 0;
  }

  const keyOf = (e) => { const b = e.target.closest && e.target.closest('.kb-key'); return b ? Number(b.dataset.midi) : null; };
  function flash(midi) {
    const b = keys.get(midi);
    if (!b) return;
    b.classList.remove('flash');
    void b.offsetWidth; // so it lights again when it is already lit
    b.classList.add('flash');
  }
  el.addEventListener('animationend', (e) => { if (e.target.classList.contains('kb-key')) e.target.classList.remove('flash'); });
  function press(midi) { flash(midi); onPress(midi); }
  // A finger may land on two keys at once: each counts.
  el.addEventListener('pointerdown', (e) => { const midi = keyOf(e); if (midi !== null && e.button === 0) press(midi); });
  el.addEventListener('keydown', (e) => {
    const midi = keyOf(e);
    if (midi === null || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) press(midi); return; }
    const to = { ArrowLeft: midi - 1, ArrowRight: midi + 1, Home: lo, End: hi }[e.key];
    if (to === undefined) return;
    e.preventDefault(); e.stopPropagation();
    const next = keys.get(to);
    if (next) { keys.get(midi).tabIndex = -1; next.tabIndex = 0; next.focus(); }
  });
  // A screen reader's own "press" comes as a click with no pointer.
  el.addEventListener('click', (e) => { const midi = keyOf(e); if (midi !== null && e.detail === 0) press(midi); });

  range(lo, hi);
  return { show, range, flash };
}
