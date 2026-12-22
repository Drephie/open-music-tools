/* shared/ui/glass.js: the moving light of Liquid Glass (looks and how to load it: shared/ui/glass.css).
 * All of it works only while the theme is Liquid Glass.
 *   startGlass({ begin, changed })   call it once. It draws the soft lights behind the page (drifting is
 *                  CSS) and the grain of the frost. begin(): once, when the page first is in Liquid
 *                  Glass; changed(): after each change of theme from then on
 *   isGlass()      is the theme Liquid Glass now?
 *   followPointer(near, away)   near(event) while a mouse moves or a finger is down, away() when it leaves
 *   shineOn(el, at, box)   the light of the pointer at `at` ({ x, y }, or null) on an element: sets its
 *                  --mx, --my (where) and --near (0 to 1). box: { x, y, w, h }, measured from the same corner
 *   lightEdges(root, selector)   does that for everything in root that matches, also what is added later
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

export const isGlass = () => document.body.dataset.theme === 'liquid';

export function startGlass({ begin = () => {}, changed = () => {} } = {}) {
  let ready = false;
  function start() {
    if (ready || !isGlass()) return;
    ready = true;
    drawSky(document.querySelector('.glass-sky'));
    drawGrain();
    begin();
  }
  start();
  new MutationObserver(() => { start(); if (ready) changed(); }).observe(document.body, { attributes: true, attributeFilter: ['data-theme'] });
}

export function followPointer(near, away) {
  addEventListener('pointermove', near, { passive: true });
  addEventListener('pointerdown', near, { passive: true });
  // A finger that lifts, or starts to scroll, takes its light away; a mouse that leaves the page too.
  addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') away(); }, { passive: true });
  addEventListener('pointercancel', away, { passive: true });
  document.documentElement.addEventListener('pointerleave', away);
}

const REACH = 260;   // how far the light of the pointer goes
export function shineOn(el, at, { x, y, w, h }) {
  const mx = at ? at.x - x : 0, my = at ? at.y - y : 0;
  const far = at ? Math.hypot(Math.max(-mx, 0, mx - w), Math.max(-my, 0, my - h)) : REACH;
  if (far < REACH) {
    el.style.setProperty('--mx', `${mx}px`);
    el.style.setProperty('--my', `${my}px`);
    el.style.setProperty('--near', (1 - far / REACH).toFixed(2));
  } else if (el.style.getPropertyValue('--near') !== '0') el.style.setProperty('--near', '0');
}

export function lightEdges(root, selector) {
  let at = null, asked = false;
  function shine() {
    asked = false;
    const all = [...root.querySelectorAll(selector)], boxes = all.map((el) => el.getBoundingClientRect());
    all.forEach((el, i) => shineOn(el, at, { x: boxes[i].left, y: boxes[i].top, w: boxes[i].width, h: boxes[i].height }));
  }
  const light = (point) => {
    if (!isGlass() || (!point && !at)) return;
    at = point;
    if (!asked) { asked = true; requestAnimationFrame(shine); }
  };
  // A finger lights the place it touches; following it as well would be much drawing for a phone.
  followPointer((e) => { if (e.type === 'pointerdown' || e.pointerType !== 'touch') light({ x: e.clientX, y: e.clientY }); }, () => light(null));
}
