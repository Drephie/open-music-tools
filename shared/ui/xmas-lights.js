/* shared/ui/xmas-lights.js: the Christmas theme's string of lights, hung like a
 * real one (Drephie's pick, option B of specs/mockups/christmas-lights.html).
 *
 *   mountLights(host, layout)  →  { redraw(), flare(), watch(element) }
 *
 * host: an empty element at the top of the page, positioned by the page (it
 *   sets top/left/right/height and z-index) with class "xmas-lights". It shows
 *   only while <body data-theme="christmas">, never takes a tap, and is hidden
 *   from screen readers.
 * layout(): called before each drawing, in host pixels:
 *   { k,          bulb size: 0.8 on a computer, 0.55 on a phone
 *     maxDepth,   how far a loop may hang below the top
 *     tight,      [[x0, x1], …]: the wire runs flat along the top there
 *                 (titles, buttons)
 *     shallow }   [{ x0, x1, cap }, …]: loops crossing there hang at most cap
 *                 (e.g. over a chord name)
 * The loops are uneven (a fixed seed per visit, so a redraw keeps them); the
 * bulbs are not: one size, the same distance apart along the wire, colours in
 * a fixed order. Each pin sits exactly halfway between two bulbs, so the bulbs
 * either side of it fan apart instead of meeting. The bulbs twinkle; flare()
 * sends a swell along the string from the middle out (e.g. on each chord).
 * With reduced motion both stay still and lit.
 * It redraws itself when the host's parent changes size or <body>'s theme or
 * class changes; watch(element) adds an element whose style or class changes
 * the layout (e.g. a menu that appears).
 */

const COLOURS = ['#ff4a3d', '#ffb52e', '#4fdc6a', '#fff1c9', '#59b6ff'];
const SVG_NS = 'http://www.w3.org/2000/svg';
const STYLE = `
body:not([data-theme="christmas"]) .xmas-lights { display: none; }
.xmas-lights { pointer-events: none; }
.xmas-lights svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.xmas-lights .xb { animation: xmas-twinkle var(--tw, 2.4s) ease-in-out var(--td, 0s) infinite alternate; }
.xmas-lights.flare .xb { animation: xmas-flare 0.7s cubic-bezier(0.16, 1, 0.3, 1) var(--fd, 0s) both; }
@keyframes xmas-twinkle { from { opacity: 1; } to { opacity: 0.5; } }
@keyframes xmas-flare { 0% { opacity: 1; transform: scale(1); } 25% { opacity: 1; transform: scale(1.4); } 100% { opacity: 1; transform: scale(1); } }
@media (prefers-reduced-motion: reduce) { .xmas-lights .xb, .xmas-lights.flare .xb { animation: none; } }
`;

export function mountLights(host, layout) {
  if (!document.getElementById('xmas-lights-style')) {
    const style = document.createElement('style');
    style.id = 'xmas-lights-style';
    style.textContent = STYLE;
    document.head.appendChild(style);
  }
  host.classList.add('xmas-lights');
  host.setAttribute('aria-hidden', 'true');
  const seed0 = Math.floor(Math.random() * 2147483646) + 1;

  function draw() {
    if (document.body.dataset.theme !== 'christmas') return;
    const W = host.clientWidth, H = host.clientHeight;
    if (!W || !H) return;
    let seed = seed0;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    const between = (a, b) => a + rnd() * (b - a);
    const { k, maxDepth, tight = [], shallow = [] } = layout();
    const every = 46 * k, phone = k < 0.7;
    const capAt = (x0, x1) => Math.min(Infinity, ...shallow.filter((z) => x0 < z.x1 && x1 > z.x0).map((z) => Math.max(1, z.cap)));
    const pins = [[-30, -4]], sags = [];
    let x = -30;
    const loopsTo = (x1) => {
      const w = x1 - x, n = Math.max(1, Math.round(w / (phone ? 230 : 300)));
      for (let i = 1; i <= n; i++) {
        const span = w / n, px = i === n ? x1 : x + span * i + between(-0.25, 0.25) * span;
        const prev = pins[pins.length - 1][0];
        pins.push([px, between(-4, 1)]);
        sags.push(Math.max(1, Math.min(maxDepth * between(0.6, 1), span * 0.3, capAt(prev, px))));
      }
      x = x1;
    };
    for (const [a, b] of [...tight].sort((p, q) => p[0] - q[0])) {
      if (b <= x) continue;
      if (a > x + 40) loopsTo(a);
      pins.push([Math.max(b, x + 1), -4]); sags.push(1); x = Math.max(b, x + 1);
    }
    if (x < W + 30) loopsTo(W + 30);

    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const wire = document.createElementNS(SVG_NS, 'path');
    svg.appendChild(wire);
    host.replaceChildren(svg);
    const pathD = (n) => {
      let d = `M ${pins[0][0]} ${pins[0][1]}`;
      for (let i = 1; i <= n; i++) {
        const [x0, y0] = pins[i - 1], [x1, y1] = pins[i];
        d += ` Q ${(x0 + x1) / 2} ${(y0 + y1) / 2 + 2 * sags[i - 1]} ${x1} ${y1}`;
      }
      return d;
    };
    // Slide each pin until the wire's length up to it is a whole number of
    // bulb gaps: then it sits halfway between two bulbs.
    for (let i = 1; i < pins.length - 1; i++) {
      let target = null;
      for (let step = 0; step < 6; step++) {
        wire.setAttribute('d', pathD(i));
        const L = wire.getTotalLength();
        if (target === null) target = Math.max(every, Math.round(L / every) * every);
        if (Math.abs(target - L) < 0.3) break;
        pins[i][0] += (target - L) * 0.9;
      }
    }
    wire.setAttribute('d', pathD(pins.length - 1));
    wire.setAttribute('fill', 'none'); wire.setAttribute('stroke', '#3f6544'); wire.setAttribute('stroke-width', 2 * k); wire.setAttribute('stroke-linecap', 'round');
    const L = wire.getTotalLength();
    let html = '';
    for (let s = every / 2, n = 0; s < L; s += every, n++) {
      const p = wire.getPointAtLength(s);
      if (p.x < -20 || p.x > W + 20) continue;
      const a = wire.getPointAtLength(Math.max(0, s - 1)), b = wire.getPointAtLength(Math.min(L, s + 1));
      const deg = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI * 0.6 + between(-6, 6);
      const i = n % COLOURS.length;
      html += `<g transform="translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${deg.toFixed(1)}) scale(${k})"><g class="xb" style="--tw:${between(1.8, 3.2).toFixed(2)}s;--td:${(-between(0, 3)).toFixed(2)}s;--fd:${Math.round(Math.abs(p.x - W / 2) * 0.55)}ms">`
        + `<circle cy="15" r="20" fill="url(#xg${i})"/><rect x="-3.5" y="-1" width="7" height="6" rx="1.5" fill="#2c4a30"/>`
        + `<path d="M -4.5 5 C -7 11, -4.5 20, 0 22 C 4.5 20, 7 11, 4.5 5 Z" fill="${COLOURS[i]}"/><path d="M -2 8 C -3 12, -2 16, -0.5 18" fill="none" stroke="#fff" stroke-opacity="0.45" stroke-width="1.2" stroke-linecap="round"/></g></g>`;
    }
    const glows = COLOURS.map((c, i) => `<radialGradient id="xg${i}"><stop offset="0%" stop-color="${c}" stop-opacity="0.75"/><stop offset="35%" stop-color="${c}" stop-opacity="0.25"/><stop offset="100%" stop-color="${c}" stop-opacity="0"/></radialGradient>`).join('');
    svg.insertAdjacentHTML('beforeend', `<defs>${glows}</defs>${html}`);
  }

  let frame = 0;
  const redraw = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(draw); };
  new ResizeObserver(redraw).observe(host.parentElement);
  new MutationObserver(redraw).observe(document.body, { attributes: true, attributeFilter: ['data-theme', 'class'] });
  let flareTimer = 0;
  return {
    redraw,
    watch(element) { new MutationObserver(redraw).observe(element, { attributes: true, attributeFilter: ['style', 'class'] }); },
    flare() {
      if (document.body.dataset.theme !== 'christmas') return;
      host.classList.remove('flare');
      void host.offsetWidth; // restart when it comes again quickly
      host.classList.add('flare');
      clearTimeout(flareTimer);
      flareTimer = setTimeout(() => host.classList.remove('flare'), 750 + host.clientWidth * 0.28);
    },
  };
}
