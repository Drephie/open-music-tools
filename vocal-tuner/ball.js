/* vocal-tuner/ball.js: the wave ball (spec: specs/vocal-tuner.md). A 3D ball of
 * rings drawn on a canvas; each ring is a snapshot of the voice's sound wave.
 * New rings start at the equator and drift to the poles. At rest (silence, or
 * not listening) it is a calm wireframe sphere at half size that breathes
 * slowly; it grows with loudness, is round and in the accent colour with a
 * ring around it when in tune, and gets more chaotic the further off the note is.
 *
 *   const ball = createWaveBall(canvas)
 *   ball.setColors(line, tune, glass)   CSS colours (hex or rgb[a]) of the rings, off and in
 *     tune; glass: Liquid Glass, where the rings are inside a ball of glass that lights up in tune
 *   ball.pushRing(shape, chaos, tune)
 *     shape: Float32Array(RING_POINTS), -1..1 (waveShape), or null for silence;
 *     chaos 0 (round) .. 1 (wild); tune 0..1 (how much of the accent colour)
 *   ball.draw(dt, { level, lean, cx, cy, maxR, presence, glow })
 *     level 0..1 (size: 0 = the resting half size), lean -1..1 (tilts toward
 *     low / high), centre and full-size radius in CSS px, presence 0..1 (how
 *     visible the resting ball is), glow 0..1 (the in-tune ring)
 *   ball.restRadius(maxR)   the resting radius, for fitting a prompt inside
 *   ball.moving()           false when motion is reduced (one still frame is enough)
 *   ball.resize()   after the canvas changed size
 * Ring shapes come from waveShape in shared/wave.js.
 */

export const RING_POINTS = 96;
const RINGS = 13;

function parseColor(c) {
  c = (c || '').trim();
  let m = c.match(/^#([0-9a-f]{3})$/i);
  if (m) return [...m[1]].map((h) => parseInt(h + h, 16));
  m = c.match(/^#([0-9a-f]{6})/i);
  if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
  m = c.match(/rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
  if (m) return [m[1], m[2], m[3]].map(Number);
  return [255, 255, 255];
}

export function createWaveBall(canvas) {
  const ctx = canvas.getContext('2d');
  const rings = [];
  const calm = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  let line = [255, 255, 255], tune = [138, 212, 255];
  let glass = false, w = 0, h = 0, dpr = 1, spin = 0, tilt = 0, clock = 0, seed = 1;
  const REST = 0.6;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
  }

  function setColors(lineColor, tuneColor, isGlass = false) { line = parseColor(lineColor); tune = parseColor(tuneColor); glass = isGlass; }

  // Each ring keeps the state it was born with: its wave (made bumpier and
  // jittered by chaos), its colour, and a small random wobble out of its plane.
  function pushRing(shape, chaos = 0, tuneAmount = 0) {
    const pts = new Float32Array(RING_POINTS);
    const bump = 0.035 + 0.22 * chaos;
    // Chaos: a few slow random swells around the ring, plus a little grit.
    const swells = [2, 3, 5, 7].map((m) => ({ m, a: (rand() - 0.5) * 0.3 * chaos, p: rand() * 2 * Math.PI }));
    for (let i = 0; i < RING_POINTS; i++) {
      const a = 2 * Math.PI * i / RING_POINTS;
      let v = (shape ? shape[i] : 0) * bump + (rand() - 0.5) * 0.05 * chaos;
      for (const s of swells) v += s.a * Math.sin(s.m * a + s.p);
      pts[i] = v;
    }
    rings.unshift({
      pts, tune: tuneAmount,
      wobX: (rand() - 0.5) * 0.7 * chaos, wobZ: (rand() - 0.5) * 0.7 * chaos, turn: rand() * 2 * Math.PI * chaos,
    });
    if (rings.length > RINGS) rings.pop();
  }

  // Liquid Glass: the ball itself, clear in the middle and brighter toward its rim, with a lamp above it.
  function drawGlass(x, y, r, glow) {
    const disc = (g, ...stops) => { for (const [at, c] of stops) g.addColorStop(at, c); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.fill(); };
    const far = Math.max(r * 1.02, Math.min(r * 1.35, x, y, w - x, h - y));   // the light ends before the canvas does
    const halo = ctx.createRadialGradient(x, y, r * 0.95, x, y, far);
    halo.addColorStop(0, `rgba(120,204,255,${0.12 + 0.34 * glow})`); halo.addColorStop(1, 'rgba(120,204,255,0)');
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(x, y, far, 0, 2 * Math.PI); ctx.fill();
    disc(ctx.createRadialGradient(x, y, 0, x, y, r), [0, 'rgba(10,20,32,0.5)'], [0.72, 'rgba(30,46,62,0.42)'], [0.93, `rgba(154,210,245,${0.26 + 0.2 * glow})`], [0.985, `rgba(226,243,255,${0.55 + 0.4 * glow})`], [1, 'rgba(255,255,255,0.12)']);
    disc(ctx.createRadialGradient(x - r * 0.3, y - r * 0.62, 0, x - r * 0.3, y - r * 0.62, r * 0.62), [0, 'rgba(255,255,255,0.34)'], [0.4, 'rgba(255,255,255,0.1)'], [1, 'rgba(255,255,255,0)']);
    disc(ctx.createRadialGradient(x + r * 0.1, y + r * 1.02, 0, x + r * 0.1, y + r * 1.02, r * 0.7), [0, `rgba(154,219,255,${0.34 + 0.36 * glow})`], [1, 'rgba(154,219,255,0)']);
  }

  function draw(dt, { level = 0, lean = 0, cx = w / 2, cy = h / 2, maxR = Math.min(w, h) * 0.42, presence = 0.5, glow = 0 }) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    clock += dt;
    // At rest it breathes: 3.5% bigger and smaller over about 4 seconds.
    const breath = calm.matches ? 1 : 1 + 0.035 * Math.sin(clock * 2 * Math.PI / 4.2);
    const R = (REST + level * (1 - REST)) * maxR * breath;
    const focal = maxR * 3.2;
    if (!calm.matches) spin += dt * (0.18 + level * 0.6);
    tilt += (lean - tilt) * Math.min(1, dt * 5);
    const ct = Math.cos(0.38 + tilt * 0.5), st = Math.sin(0.38 + tilt * 0.5);
    const cl = Math.cos(tilt * 0.6), sl = Math.sin(tilt * 0.6);
    const alpha = Math.min(1, presence + level * 1.2);

    if (glass) drawGlass(cx, cy, R * 1.06, glow);
    for (let k = rings.length - 1; k >= 0; k--) {
      const ring = rings[k];
      const fade = 1 - k / RINGS;
      const col = line.map((v, i) => Math.round(v + (tune[i] - v) * ring.tune));
      ctx.strokeStyle = `rgb(${col[0]},${col[1]},${col[2]})`;
      for (const side of k === 0 ? [1] : [1, -1]) {
        const lat = side * (k / RINGS) * (Math.PI / 2) * 0.96;
        const cosLat = Math.cos(lat), sinLat = Math.sin(lat);
        const flat = 1 - Math.abs(lat) / 1.7;
        const spinK = spin + ring.turn, cs = Math.cos(spinK), ss = Math.sin(spinK);
        const front = new Path2D(), back = new Path2D();
        let prev = null;
        for (let j = 0; j <= RING_POINTS; j++) {
          const a = 2 * Math.PI * j / RING_POINTS;
          const r = R * (1 + ring.pts[j % RING_POINTS] * flat * Math.min(1, level * 1.5 + 0.2));
          // On the ring, then the ring's own wobble, the spin, the tilt toward the viewer, the lean.
          let x = r * cosLat * Math.cos(a), y = r * sinLat, z = r * cosLat * Math.sin(a);
          let y1 = y + ring.wobX * z, z1 = z - ring.wobX * y;
          let x1 = x + ring.wobZ * y1; y1 -= ring.wobZ * x;
          const x2 = x1 * cs + z1 * ss, z2 = -x1 * ss + z1 * cs;
          const y3 = y1 * ct - z2 * st, z3 = y1 * st + z2 * ct;
          const x4 = x2 * cl - y3 * sl, y4 = x2 * sl + y3 * cl;
          const p = focal / (focal + z3);
          const pt = [cx + x4 * p, cy + y4 * p, z3];
          if (prev) {
            const path = prev[2] + pt[2] < 0 ? front : back;
            path.moveTo(prev[0], prev[1]);
            path.lineTo(pt[0], pt[1]);
          }
          prev = pt;
        }
        ctx.globalAlpha = 0.22 * (0.25 + 0.75 * fade) * alpha;
        ctx.lineWidth = 0.8;
        ctx.stroke(back);
        ctx.globalAlpha = 0.9 * (0.25 + 0.75 * fade) * alpha;
        ctx.lineWidth = k < 3 ? 1.5 : 1.1;
        ctx.stroke(front);
      }
    }
    // In tune: a crisp ring around the ball, and a fainter one outside it.
    if (glow > 0.01) {
      ctx.strokeStyle = `rgb(${tune[0]},${tune[1]},${tune[2]})`;
      for (const [k, a, lw] of [[1.08, 0.9, 2.2], [1.15, 0.35, 1.2]]) {
        ctx.globalAlpha = glow * a;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.arc(cx, cy, R * k, 0, 2 * Math.PI);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  resize();
  for (let i = 0; i < RINGS; i++) pushRing(null);   // the resting sphere from the start
  return { pushRing, draw, resize, setColors, restRadius: (maxR) => REST * maxR, moving: () => !calm.matches };
}
