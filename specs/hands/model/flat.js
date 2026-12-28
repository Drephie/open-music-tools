/* The same hands drawn flat, for the icons of every theme that is not glass: outlines, a thin gap around whatever lies in
 * front (folded fingers, a thumb across the palm), and the lit fingertips as pieces of their own.
 *   flat(posed, { place, lit, gap, cut }) → { body, tips }: SVG paths
 *     posed: a result of seen() (hand.js weights included), place: [x, y] in mm → [x, y] in the picture,
 *     lit: names of the lit fingers, gap: mm, cut: y in mm where the wrist ends, rounded */
import { smooth, sub as sub3, dot as dot3, len, FINGERS } from './hand.js';
const NAMES = ['thumb', ...FINGERS], STEP = 0.5, clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// The hand from the front: `whole` is all of it, `own` each finger as seen on its own, `end` only its last two bones
function look(p) {
  const weigh = (f) => { const sum = {}; for (const i of f) for (const [b, w] of Object.entries(p.W[i])) sum[b] = (sum[b] || 0) + w / f.length; return NAMES.map((n) => { const e = (sum[n + 1] || 0) + (sum[n + 2] || 0); return [e + (sum[n + 0] || 0), e]; }); };
  let m = { V: p.V, F: p.F }, part = p.F.map(weigh); for (let k = 0; k < 2; k++) { part = part.flatMap((n, i) => m.F[i].map(() => n)); m = smooth(m); }
  const x0 = Math.min(...m.V.map((v) => v[0])) - 12, x1 = Math.max(...m.V.map((v) => v[0])) + 12, y0 = -40, y1 = Math.max(...m.V.map((v) => v[1])) + 12, w = Math.ceil((x1 - x0) / STEP), h = Math.ceil((y1 - y0) / STEP), masks = () => NAMES.map(() => new Uint8Array(w * h)), whole = new Uint8Array(w * h), own = masks(), end = masks();
  m.F.forEach((f, n) => { const into = [whole]; part[n].forEach(([a, e], k) => { if (a > 0.5) into.push(own[k]); if (e > 0.4) into.push(end[k]); });
    for (let t = 1; t < f.length - 1; t++) { const [A, B, C] = [f[0], f[t], f[t + 1]].map((i) => [(m.V[i][0] - x0) / STEP, (m.V[i][1] - y0) / STEP]), area = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); if (!area) continue;
      for (let j = Math.max(0, Math.ceil(Math.min(A[1], B[1], C[1]))); j <= Math.min(h - 1, Math.max(A[1], B[1], C[1])); j++) for (let i = Math.max(0, Math.ceil(Math.min(A[0], B[0], C[0]))); i <= Math.min(w - 1, Math.max(A[0], B[0], C[0])); i++) {
        const u = ((B[0] - i) * (C[1] - j) - (B[1] - j) * (C[0] - i)) / area, v = ((C[0] - i) * (A[1] - j) - (C[1] - j) * (A[0] - i)) / area; if (u >= 0 && v >= 0 && u + v <= 1) for (const q of into) q[j * w + i] = 1; } } });
  return { x0, y0, w, h, whole, own, end };
}
// distance in mm to the nearest marked point
function away(marked, w, h) {
  const D = Float64Array.from(marked, (v) => (v ? 0 : 1e12)), f = new Float64Array(Math.max(w, h)), V = new Int32Array(f.length), z = new Float64Array(f.length + 1);
  const line = (o, st, l) => { for (let i = 0; i < l; i++) f[i] = D[o + i * st]; let k = 0; V[0] = 0; z[0] = -1e20; z[1] = 1e20; for (let i = 1; i < l; i++) { let s; do { const r = V[k]; s = (f[i] - f[r] + i * i - r * r) / (i - r) / 2; } while (s <= z[k] && --k > -1); k++; V[k] = i; z[k] = s; z[k + 1] = 1e20; } k = 0; for (let i = 0; i < l; i++) { while (z[k + 1] < i) k++; const r = V[k]; D[o + i * st] = f[r] + (i - r) * (i - r); } };
  for (let x = 0; x < w; x++) line(x, w, h); for (let y = 0; y < h; y++) line(y * w, 1, w); return D.map((v) => Math.sqrt(v) * STEP);
}
const edge = (inside, w, h) => { const o = away(inside, w, h), n = away(inside.map((v) => !v), w, h); return o.map((v, i) => v - n[i]); }; // negative inside
const soften = (A, w, h) => { for (let k = 0; k < 9; k++) { const B = A.slice(); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; B[i] = (4 * A[i] + 2 * (A[i - 1] + A[i + 1] + A[i - w] + A[i + w]) + A[i - w - 1] + A[i - w + 1] + A[i + w - 1] + A[i + w + 1]) / 16; } A = B; } return A; };

// The line where a field is 0, as closed loops
function trace(G, w, h) {
  const seg = new Map(), add = (a, b) => seg.set(a[2], [a, b]);
  for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) {
    const v = [G[j * w + i], G[j * w + i + 1], G[(j + 1) * w + i + 1], G[(j + 1) * w + i]], P = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], c = [];
    for (let k = 0; k < 4; k++) { const a = v[k], b = v[(k + 1) % 4]; if ((a < 0) !== (b < 0)) { const t = a / (a - b), A = P[k], B = P[(k + 1) % 4]; c.push([[A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, Math.min(A[0], B[0]) + '_' + Math.min(A[1], B[1]) + (A[1] === B[1] ? 'h' : 'v')], a < 0]); } }
    for (const [a, b] of c.length === 2 ? [[0, 1]] : c.length === 4 ? [[0, 1], [2, 3]] : []) if (c[a][1]) add(c[a][0], c[b][0]); else add(c[b][0], c[a][0]);
  }
  const loops = []; while (seg.size) { let [k, s] = seg.entries().next().value; const L = []; while (s) { seg.delete(k); L.push(s[0]); k = s[1][2]; s = seg.get(k); } if (L.length > 12) loops.push(L); } return loops;
}
// Smooth curves through a loop, its corners kept (Schneider's curve fitting)
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], dot = (a, b) => a[0] * b[0] + a[1] * b[1], unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l]; }, go = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k];
const on = (b, t) => { const u = 1 - t; return [0, 1].map((i) => u * u * u * b[0][i] + 3 * u * u * t * b[1][i] + 3 * u * t * t * b[2][i] + t * t * t * b[3][i]); };
function fit(P, t1, t2, e, out) {
  const m = P.length; if (m < 3) { const l = Math.hypot(...sub(P[m - 1], P[0])) / 3; out.push([P[0], go(P[0], t1, l), go(P[m - 1], t2, l), P[m - 1]]); return; }
  let u = [0], b, far, k; for (let i = 1; i < m; i++) u.push(u[i - 1] + Math.hypot(...sub(P[i], P[i - 1]))); u = u.map((v) => v / u[m - 1]);
  for (let it = 0; it < 6; it++) {
    let c00 = 0, c01 = 0, c11 = 0, x0 = 0, x1 = 0; for (let i = 0; i < m; i++) { const t = u[i], v = 1 - t, A = t1.map((q) => q * 3 * v * v * t), B = t2.map((q) => q * 3 * v * t * t), h0 = v * v * v + 3 * v * v * t, h1 = 1 - h0, q = [0, 1].map((j) => P[i][j] - P[0][j] * h0 - P[m - 1][j] * h1); c00 += dot(A, A); c01 += dot(A, B); c11 += dot(B, B); x0 += dot(A, q); x1 += dot(B, q); }
    const D = c00 * c11 - c01 * c01, L = Math.hypot(...sub(P[m - 1], P[0])); let a = D ? (x0 * c11 - x1 * c01) / D : 0, z = D ? (c00 * x1 - c01 * x0) / D : 0; if (a < L * 0.05 || z < L * 0.05) a = z = L / 3; b = [P[0], go(P[0], t1, a), go(P[m - 1], t2, z), P[m - 1]];
    far = 0; k = m >> 1; for (let i = 1; i < m - 1; i++) { const d = Math.hypot(...sub(on(b, u[i]), P[i])); if (d > far) { far = d; k = i; } } if (far < e) { out.push(b); return; }
    u = u.map((t, i) => { const h = 1e-3, d = sub(on(b, Math.min(1, t + h)), on(b, Math.max(0, t - h))).map((v) => v / (2 * h)), g = dot(d, d); return clamp(t - (g ? dot(sub(on(b, t), P[i]), d) / g : 0), 0, 1); }); u[0] = 0; u[m - 1] = 1;
  }
  const w = Math.min(6, k, m - 1 - k) || 1, tc = unit(sub(P[k - w], P[k + w])); fit(P.slice(0, k + 1), t1, tc, e, out); fit(P.slice(k), [-tc[0], -tc[1]], t2, e, out);
}
function path(L, e = 0.09) {
  { const Q = []; let c = 0; for (let i = 0; i < L.length; i++) { const a = L[i], b = L[(i + 1) % L.length], l = Math.hypot(...sub(b, a)); while (c < l) { Q.push(go(a, sub(b, a), c / l)); c += 0.18; } c -= l; } L = Q; }
  const m = L.length, W = 5, at = (i) => L[((i % m) + m) % m], bend = L.map((p, i) => Math.acos(clamp(dot(unit(sub(p, at(i - W))), unit(sub(at(i + W), p))), -1, 1)));
  let C = []; bend.forEach((v, i) => { if (v > 0.75) { for (let k = 1; k <= W; k++) if (bend[(i + k) % m] > v || bend[(i - k + m) % m] >= v) return; C.push(i); } }); if (!C.length) C = [0];
  const R = L.map((p, i) => (C.some((c) => Math.min(Math.abs(c - i), m - Math.abs(c - i)) < 2) ? p : [0, 1].map((k) => (at(i - 2)[k] + 2 * at(i - 1)[k] + 3 * p[k] + 2 * at(i + 1)[k] + at(i + 2)[k]) / 9))), out = [], num = (v) => String(+v.toFixed(1));
  C.forEach((c, j) => { const to = C.length > 1 ? C[(j + 1) % C.length] : c, n = (to - c + m) % m || m, P = []; for (let i = 0; i <= n; i++) P.push(R[(c + i) % m]); const w = Math.min(4, P.length - 1); let a = unit(sub(P[w], P[0])), b = unit(sub(P[P.length - 1 - w], P[P.length - 1])); if (C.length === 1 && bend[c] <= 0.75) { a = unit(sub(P[w], P[P.length - 1 - w])); b = [-a[0], -a[1]]; } fit(P, a, b, e, out); });
  return `M${num(out[0][0][0])} ${num(out[0][0][1])}` + out.map((b) => 'C' + b.slice(1).map((p) => num(p[0]) + ' ' + num(p[1])).join(' ')).join('') + 'Z';
}

// WIDER: mm added all around, so the fingers are as wide as an average adult's (the model's are 2.4 mm thinner, see README.md)
const WIDER = 1.2;
export function flat(p, { place, lit, gap = 3, cut = -6 }) {
  const { x0, y0, w, h, whole, own, end } = look(p), n = w * h, spot = (i) => [x0 + (i % w) * STEP, y0 + (i / w | 0) * STEP], field = (f) => Float64Array.from({ length: n }, (_, i) => f(i)), ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const close = (A, r) => { const B = edge(Array.from(A, (v) => v < r), w, h); return field((i) => Math.min(A[i], B[i] + r)); }; // dents narrower than 2 r are filled
  const open = (A, r) => { const B = away(Array.from(A, (v) => v < -r), w, h); return field((i) => Math.max(A[i], B[i] - r)); };  // slivers narrower than 2 r go away
  // a bent finger or a thumb from the front, its outline pulled tight like a rubber band: no bumps
  const tight = (mask) => {
    const P = []; for (let y = 0; y < h; y++) { let a = -1, b = -1; for (let x = 0; x < w; x++) if (mask[y * w + x]) { if (a < 0) a = x; b = x; } if (a >= 0) P.push([a, y], [b, y]); } P.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const half = (L) => { const H = []; for (const q of L) { while (H.length > 1 && (H[H.length - 1][0] - H[H.length - 2][0]) * (q[1] - H[H.length - 2][1]) <= (H[H.length - 1][1] - H[H.length - 2][1]) * (q[0] - H[H.length - 2][0])) H.pop(); H.push(q); } H.pop(); return H; }, H = [...half(P), ...half(P.slice().reverse())];
    return field((i) => { const x = i % w, y = i / w | 0; let most = -1e9; H.forEach((a, k) => { const b = H[(k + 1) % H.length], d = [b[0] - a[0], b[1] - a[1]]; most = Math.max(most, ((x - a[0]) * d[1] - (y - a[1]) * d[0]) / Math.hypot(...d)); }); return most * STEP; });
  };
  const curled = (f) => { const J = p.joints[f]; return f !== 'thumb' && len(sub3(J[3], J[0])) < 0.72 * J.slice(1).reduce((s, q, i) => s + len(sub3(q, J[i])), 0); }, bent = NAMES.map((f, k) => k).filter((k) => curled(NAMES[k]));
  const crossing = !lit.includes('thumb'), top = crossing ? 72 : 45, thumb = tight(end[0]), seenAll = edge(whole, w, h), all = crossing ? field((i) => Math.min(seenAll[i], thumb[i])) : seenAll, heel = close(all, 16), r = 21;
  const shape = field((i) => { const y = spot(i)[1], v = all[i] + (heel[i] - all[i]) * clamp((top - y) / 15, 0, 1) - WIDER, e = cut - y; return Math.min(Math.max(v, e), -r) + Math.hypot(Math.max(v + r, 0), Math.max(e + r, 0)); });
  // the thumb lies in front when it crosses the hand: a gap around it that runs out towards its root
  const T = p.joints.thumb, axis = [T[3][0] - T[1][0], T[3][1] - T[1][1]], long = Math.hypot(...axis), I = p.joints.index[1], toIndex = Math.sign((I[0] - T[1][0]) * axis[1] - (I[1] - T[1][1]) * axis[0]); // the side of the pointing finger: there the gap ends sooner
  const front = crossing ? field((i) => { const q = spot(i), t = ((q[0] - T[1][0]) * axis[0] + (q[1] - T[1][1]) * axis[1]) / long / long, up = ((q[0] - T[1][0]) * axis[1] - (q[1] - T[1][1]) * axis[0]) * toIndex > 0; return Math.min((gap + 9) * ease(up ? (t - 0.35) / 0.4 : (t + 0.2) / 0.5) - 9 - Math.max(0, thumb[i] - WIDER), thumb[i] - WIDER > 0 ? 1e9 : thumb[i] - WIDER); }) : null; // above 0: in the gap
  // bent fingers: each a clean shape, split from its neighbour halfway, behind the thumb
  const F = Object.fromEntries(bent.map((k) => [k, tight(end[k])])), split = Object.fromEntries(bent.map((k) => {
    // a straight line halfway to each neighbour, from between their knuckles to between their tips
    const lines = bent.filter((j) => Math.abs(j - k) === 1).map((j) => { const A = p.joints[NAMES[k]], B = p.joints[NAMES[j]], m = [1, 2].map((q) => [0, 1].map((c) => (A[q][c] + B[q][c]) / 2)), d = [m[1][0] - m[0][0], m[1][1] - m[0][1]], l = Math.hypot(...d), off = (q) => ((q[0] - m[0][0]) * d[1] - (q[1] - m[0][1]) * d[0]) / l, side = Math.sign(off(B[1])); return (i) => side * off(spot(i)) + gap / 2; });
    return [k, field((i) => Math.max(F[k][i] - WIDER, ...lines.map((f) => f(i))))]; }));
  const hidden = (i) => (front ? Math.max(front[i], thumb[i] - WIDER <= 0 ? -(thumb[i] - WIDER) : -1e9) : -1e9); // above 0: under the thumb or in its gap
  const behind = open(field((i) => Math.max(shape[i], ...bent.map((k) => gap - (F[k][i] - WIDER)), front ? front[i] : -1e9)), 2.2), back = front ? field((i) => Math.min(behind[i], thumb[i] - WIDER)) : behind;
  // the end of a lit finger is a piece of its own
  const light = lit.map((f) => { const a = p.joints[f][0], b = p.joints[f][3], d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d); return { own: edge(own[NAMES.indexOf(f)], w, h), at: (i) => { const s = spot(i); return ((s[0] - a[0]) * d[0] + (s[1] - a[1]) * d[1]) / l - 0.62 * l; } }; });
  const draw = (f) => trace(soften(field(f), w, h), w, h).map((L) => L.map(([x, y]) => place([x0 + x * STEP, y0 + y * STEP]))).filter((L) => Math.abs(L.reduce((s, q, i) => { const t = L[(i + 1) % L.length]; return s + q[0] * t[1] - t[0] * q[1]; }, 0)) > 6).map((L) => path(L)).join('');
  return {
    body: draw((i) => Math.max(back[i], ...light.map((f) => Math.min(f.at(i) + gap / 2, WIDER + 2 - f.own[i])))) + bent.map((k) => draw((i) => Math.max(split[k][i], hidden(i)))).join(''),
    tips: light.map((f) => draw((i) => Math.max(shape[i], f.own[i] - WIDER - 1, gap / 2 - f.at(i)))).join(''),
  };
}
