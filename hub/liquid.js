/* hub/liquid.js: the home page's cards in Liquid Glass (looks: hub/liquid.css; the light behind
 * the page and the grain: shared/ui/glass.js).
 *   startLiquid(main)  call it once; it works only while the theme is Liquid Glass.
 * It lights the edges of the cards near the pointer or finger, and puts in each card's
 * edge the pictures of the cards beside it: a card that is pointed at lights its
 * neighbours' edges up. The boxes under the tools (mission, About, questions, contact)
 * take the pointer's light too.
 */
import { startGlass, isGlass, followPointer, shineOn } from '../shared/ui/glass.js';

export function startLiquid(main) {
  const cards = [...main.querySelectorAll('a.tool-card')];
  const panels = [...main.querySelectorAll('.hub-mission, .hub-about-box, .contact-box')];   // they take the light only
  const edges = new Map();   // card -> [[the neighbour whose edge shows it, that strip]]
  let boxes = [], ready = false, drawn = '';

  // Where the cards are on the page, and what each edge has beside it.
  function place(again) {
    if (!isGlass()) return;
    boxes = cards.map((card) => { const r = card.getBoundingClientRect(); return { card, x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; });
    const lists = matchMedia('(max-width: 600px), (pointer: coarse) and (orientation: landscape) and (max-height: 500px)').matches;
    // Something under the cards opened or closed: the cards didn't move, so their edges stay (drawing them all takes long).
    const now = JSON.stringify([lists, boxes]);
    if (now === drawn && !again) return;
    drawn = now;
    edges.clear();
    for (const a of boxes) {
      const light = a.card.querySelector('.glass-light');
      light.replaceChildren();
      if (lists && a.card.closest('.tool-list')) continue;
      const own = a.card.querySelector('.card-glass').getBoundingClientRect(), haze = document.createElement('b');
      haze.style.cssText = `left:${own.left + scrollX - a.x}px;top:${own.top + scrollY - a.y}px;width:${own.width}px;height:${own.height}px`;
      light.append(haze);
      const sides = { left: null, right: null, top: null, bottom: null };
      for (const b of boxes) {
        if (a === b || (lists && b.card.closest('.tool-list'))) continue;
        const across = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y), along = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const gaps = across > 20 ? { left: a.x - b.x - b.w, right: b.x - a.x - a.w } : along > 20 ? { top: a.y - b.y - b.h, bottom: b.y - a.y - a.h } : {};
        for (const [side, gap] of Object.entries(gaps)) {
          if (gap >= 0 && gap < 60 && (!sides[side] || gap < sides[side].gap || along > sides[side].along)) sides[side] = { b, gap, along };
        }
      }
      for (const [side, near] of Object.entries(sides)) {
        if (!near) continue;
        const { b } = near, strip = document.createElement('i');
        strip.className = side;
        strip.style.setProperty('--card', getComputedStyle(b.card).getPropertyValue('--card'));
        // As tall (or wide) as the neighbour's picture, and level with it.
        const p = b.card.querySelector('.card-glass').getBoundingClientRect();
        if (side === 'left' || side === 'right') { strip.style.top = `${p.top + scrollY - a.y}px`; strip.style.height = `${p.height}px`; }
        else { strip.style.left = `${p.left + scrollX - a.x}px`; strip.style.width = `${p.width}px`; }
        light.append(strip);
        if (!edges.has(b.card)) edges.set(b.card, []);
        edges.get(b.card).push(strip);
      }
    }
  }

  // The light of the pointer, on every card it comes near.
  let at = null, asked = false, lit = null, scrolled = false;
  function mark(card) {
    if (card === lit) return;
    edges.get(lit)?.forEach((strip) => strip.classList.remove('lit'));
    edges.get(card)?.forEach((strip) => strip.classList.add('lit'));
    lit = card;
  }
  function shine() {
    asked = false;
    // Scrolling moves another card under a still mouse.
    if (scrolled && at) mark(document.elementFromPoint(at.x, at.y)?.closest('a.tool-card') || null);
    scrolled = false;
    for (const { card, x, y, w, h } of boxes) shineOn(card.firstElementChild, at, { x: x - scrollX, y: y - scrollY, w, h });
    // Measured each time: they move and grow as they open.
    const places = panels.map((p) => p.getBoundingClientRect());
    panels.forEach((p, i) => shineOn(p.firstElementChild, at, { x: places[i].left, y: places[i].top, w: places[i].width, h: places[i].height }));
  }
  function light(point, card) {
    if (!ready || !isGlass()) return;
    at = point;
    mark(card);
    if (!asked) { asked = true; requestAnimationFrame(shine); }
  }
  const follow = (e) => light({ x: e.clientX, y: e.clientY }, e.target.closest?.('a.tool-card') || null);
  const off = () => light(null, null);

  function begin() {
    ready = true;
    for (const card of [...cards, ...panels]) {
      const span = document.createElement('span');
      span.className = 'glass-light';
      span.setAttribute('aria-hidden', 'true');
      card.prepend(span);
    }
    followPointer(follow, off);
    addEventListener('scroll', () => {
      if (!at || !isGlass()) return;
      scrolled = true;
      if (!asked) { asked = true; requestAnimationFrame(shine); }
    }, { passive: true });
    place();
    let wait = 0;
    new ResizeObserver(() => { cancelAnimationFrame(wait); wait = requestAnimationFrame(() => place()); }).observe(main);
  }
  startGlass({ begin, changed: () => requestAnimationFrame(() => place(true)) });
}
