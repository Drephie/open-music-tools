/* hub/liquid.js: the moving light of the home page's Liquid Glass (looks: hub/liquid.css).
 *   startLiquid(main)  call it once; it works only while the theme is Liquid Glass.
 * It draws the soft lights behind the page (drifting is CSS) and the grain of the frost, lights the edges of the
 * cards near the pointer or finger, and puts in each card's edge the pictures of the
 * cards beside it: a card that is pointed at lights its neighbours' edges up.
 */
// Each light: colour, strength, size and place (parts of the screen), how far and how slowly it drifts.
const LIGHTS = [
  ['34,110,184', 0.2, '105vmax', '12%', '8%', '16vmax', '12vmax', '47s'],
  ['20,130,142', 0.12, '88vmax', '96%', '30%', '-15vmax', '16vmax', '59s'],
  ['32,70,160', 0.22, '100vmax', '70%', '104%', '-18vmax', '-14vmax', '53s'],
  ['206,112,66', 0.1, '58vmax', '6%', '82%', '15vmax', '-13vmax', '67s'],
  ['112,182,220', 0.05, '40vmax', '60%', '46%', '-20vmax', '15vmax', '41s'],
];

function drawSky(sky) {
  const n = 128;
  for (const [rgb, strength, w, x, y, dx, dy, t] of LIGHTS) {
    const c = document.createElement('canvas');
    c.width = c.height = n;
    const g = c.getContext('2d'), image = g.createImageData(n, n), px = image.data, [r, gr, b] = rgb.split(',').map(Number);
    for (let i = 0; i < n * n; i++) {
      const d = Math.min(1, Math.hypot(i % n + 0.5 - n / 2, Math.floor(i / n) + 0.5 - n / 2) / (n / 2));
      const soft = (1 - d) * (1 - d) * (1 + 2 * d);
      // A grain of noise, so the dark fades don't show steps.
      px[i * 4] = r; px[i * 4 + 1] = gr; px[i * 4 + 2] = b;
      px[i * 4 + 3] = 255 * strength * soft + Math.random() - 0.5;
    }
    g.putImageData(image, 0, 0);
    for (const [name, value] of Object.entries({ w, x, y, dx, dy, t })) c.style.setProperty(`--${name}`, value);
    c.style.animationDelay = `-${Math.round(Math.random() * 40)}s`;
    sky.append(c);
  }
}

// The grain of the frost: a tile of fine light and dark specks, half a pixel of the page each.
function drawGrain() {
  const n = 192, c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d'), image = g.createImageData(n, n), px = image.data;
  for (let i = 0; i < n * n; i++) {
    const v = Math.random() + Math.random() - 1;
    px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = v > 0 ? 255 : 0;
    px[i * 4 + 3] = Math.abs(v) * (v > 0 ? 36 : 60);
  }
  g.putImageData(image, 0, 0);
  document.body.style.setProperty('--grain', `url(${c.toDataURL()}) 0 0 / ${n / 2}px`);
}

export function startLiquid(main) {
  const on = () => document.body.dataset.theme === 'liquid';
  const cards = [...main.querySelectorAll('a.tool-card')];
  const edges = new Map();   // card -> [[the neighbour whose edge shows it, that strip]]
  let boxes = [], ready = false;

  // Where the cards are on the page, and what each edge has beside it.
  function place() {
    if (!on()) return;
    boxes = cards.map((card) => { const r = card.getBoundingClientRect(); return { card, x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; });
    edges.clear();
    const lists = matchMedia('(max-width: 600px)').matches;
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
  const REACH = 260;
  let at = null, asked = false, lit = null;
  function shine() {
    asked = false;
    for (const { card, x, y, w, h } of boxes) {
      const light = card.firstElementChild;
      const mx = at ? at.x + scrollX - x : 0, my = at ? at.y + scrollY - y : 0;
      const far = at ? Math.hypot(Math.max(-mx, 0, mx - w), Math.max(-my, 0, my - h)) : REACH;
      if (far < REACH) {
        light.style.setProperty('--mx', `${mx}px`);
        light.style.setProperty('--my', `${my}px`);
        light.style.setProperty('--near', (1 - far / REACH).toFixed(2));
      } else if (light.style.getPropertyValue('--near') !== '0') light.style.setProperty('--near', '0');
    }
  }
  function light(point, card) {
    if (!ready || !on()) return;
    at = point;
    if (card !== lit) {
      edges.get(lit)?.forEach((strip) => strip.classList.remove('lit'));
      edges.get(card)?.forEach((strip) => strip.classList.add('lit'));
      lit = card;
    }
    if (!asked) { asked = true; requestAnimationFrame(shine); }
  }
  const follow = (e) => light({ x: e.clientX, y: e.clientY }, e.target.closest?.('a.tool-card') || null);
  const off = () => light(null, null);

  function start() {
    if (ready || !on()) return;
    ready = true;
    drawSky(document.querySelector('.glass-sky'));
    drawGrain();
    for (const card of cards) {
      const span = document.createElement('span');
      span.className = 'glass-light';
      span.setAttribute('aria-hidden', 'true');
      card.prepend(span);
    }
    addEventListener('pointermove', follow, { passive: true });
    addEventListener('pointerdown', follow, { passive: true });
    // A finger that lifts, or starts to scroll, takes its light away; a mouse that leaves the page too.
    addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') off(); }, { passive: true });
    addEventListener('pointercancel', off, { passive: true });
    document.documentElement.addEventListener('pointerleave', off);
    addEventListener('scroll', () => { if (at) light(at, lit); }, { passive: true });
    place();
    let wait = 0;
    new ResizeObserver(() => { cancelAnimationFrame(wait); wait = requestAnimationFrame(place); }).observe(main);
  }
  start();
  new MutationObserver(() => { start(); if (ready) requestAnimationFrame(place); }).observe(document.body, { attributes: true, attributeFilter: ['data-theme'] });
}
