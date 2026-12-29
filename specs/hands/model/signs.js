/* Hand signs in the air (counting, a pinch): each joint gets its own angle.
 *   sign(hand, SIGNS.two) → { V, F, joints, info }   in hand axes: x to the little finger, y up from the wrist, z out of the back
 *   seen(result, 'palm' | 'back' | 'edge' | 'pinch') turned to the viewer (z towards the viewer): a right hand as its owner
 *                                                    sees it on screen, in the mirror picture of the camera (palm: thumb left);
 *                                                    side: nearly edge-on, so that fingers held up can be counted
 * A finger: [knuckle, middle joint, end joint] bent in degrees (0 = straight), then where it points (degrees from straight
 * up, towards the little finger), then how much a folded finger leans towards its neighbours. The thumb goes to a place:
 * at [x, y, z] in mm (or tipOf a finger, and by how much beside it), bent in the proportion [middle, end], its nail
 * looking towards nail. */
import { add, sub, dot, cross, len, unit, clamp, turn, RAD, FINGERS } from './hand.js';

const UP = [4, 6, 4], IN = [82, 98, 58];   // a finger held up; a finger folded in
const up = (aim) => [...UP, aim], shut = (aim, lean = 0) => [...IN, aim, lean];
const OVER = { at: [6, 80, -50], bend: [15, 25], nail: [-0.2, 0.3, -1] };   // the thumb lying over the folded fingers
const OUT = { at: [-79, 100, -31], bend: [8, 12], nail: [-0.5, -0.3, 0.7] }, WIDE = { ...OUT, at: [-94, 84, -25] };   // the thumb held out
export const SIGNS = {
  // the two hands of the Chordigits icon: small, so their fingers stay closer together than in the signs below
  iconOne: { index: up(-2), middle: shut(0, 3), ring: shut(-2, 0), little: shut(-5, -5), thumb: { ...OVER, at: [10, 78, -51] } },
  iconFive: { index: up(-5.5), middle: up(0), ring: up(5.5), little: up(13), thumb: { ...OUT, at: [-72, 104, -31] } },
  fist: { index: shut(2, 11), middle: shut(0, 1), ring: shut(-2, 0), little: shut(-4, -5), thumb: OVER },
  one: { index: up(-3), middle: shut(0, 1), ring: shut(-2, 0), little: shut(-4, -5), thumb: OVER },
  two: { index: up(-10), middle: up(6), ring: shut(-2, 0), little: shut(-4, -5), thumb: { ...OVER, at: [16, 76, -50] } },
  three: { index: up(-12), middle: up(1), ring: up(13), little: shut(-4, -5), thumb: { ...OVER, at: [20, 75, -49] } },
  four: { index: up(-10), middle: up(-1), ring: up(9), little: up(20), thumb: { at: [14, 74, -32], bend: [15, 25], nail: [-0.4, 0.2, -1] } },
  five: { index: up(-11), middle: up(-1), ring: up(9), little: up(22), thumb: OUT },
  six: { index: shut(2, 11), middle: shut(0, 1), ring: shut(-2, 0), little: up(26), thumb: WIDE },
  seven: { index: up(-7), middle: shut(0, 1), ring: shut(-2, 0), little: up(16), thumb: OVER },
  // sign language: the thumb touches the little finger (6) or the ring finger (7), the others are up
  sixAsl: { index: up(-9), middle: up(0), ring: up(8), little: [62, 58, 30, -6], thumb: { tipOf: 'little', by: [-4, -2, -3], bend: [14, 22], nail: [-0.7, 0.1, -0.7] } },
  sevenAsl: { index: up(-9), middle: up(-1), ring: [58, 54, 26, 0], little: up(18), thumb: { tipOf: 'ring', by: [-4, -2, -3], bend: [14, 22], nail: [-0.7, 0.1, -0.7] } },
  chop: { index: [6, 8, 5, -1], middle: [5, 8, 5, 0], ring: [6, 9, 5, 1], little: [8, 10, 6, 4], thumb: { at: [-38, 104, -30], bend: [15, 20], nail: [-1, 0, 0.1] } },
  pinch: { index: [48, 52, 24, 2], middle: [26, 34, 16, 2], ring: [18, 28, 14, 7], little: [12, 24, 12, 16], thumb: { tipOf: 'index', by: [-5, -1, -1], bend: [14, 22], nail: [-0.9, -0.2, -0.4] } },
};

export function sign(hand, pose) {
  const J = hand.J, info = {}, move = {};
  for (const n of FINGERS) {
    const P = J[n], d = [0, 1, 2].map((i) => unit(sub(P[i + 1], P[i]))), ax = unit(cross([0, 0, 1], d[0])), angle = (u, v) => Math.atan2(dot(cross(u, v), ax), dot(u, v)) / RAD;
    const [a, b, c, aim, lean = 0] = pose[n], A = a - angle(unit([d[0][0], d[0][1], 0]), d[0]), B = b - angle(d[0], d[1]), C = c - angle(d[1], d[2]), side = Math.atan2(d[0][0], d[0][1]) / RAD - aim;
    move[n] = (p, s0, s1, s2) => { let q = add(P[2], turn(sub(p, P[2]), ax, C * s2)); q = add(P[1], turn(sub(q, P[1]), ax, B * s1)); return add(P[0], turn(turn(turn(sub(q, P[0]), ax, A * s0), [0, 0, 1], side * s0), [0, 1, 0], -lean * s0)); };
  }
  { // the thumb: it bends until it is as long as the way to its place, points there, and rolls until its nail looks the right way
    const P = J.thumb, t = pose.thumb, d1 = unit(sub(P[2], P[1])), d2 = unit(sub(P[3], P[2])), ax = unit(cross(d1, d2)), nail = unit(cross(ax, d2)).map((v) => -v), place = t.at || add(move[t.tipOf](J[t.tipOf][3], 1, 1, 1), t.by), want = sub(place, P[0]), reach = len(want);
    const bent = (k) => (p, s1, s2) => { const q = add(P[2], turn(sub(p, P[2]), ax, t.bend[1] * k * s2)); return add(P[1], turn(sub(q, P[1]), ax, t.bend[0] * k * s1)); };
    let lo = -0.6, hi = 2.5; for (let it = 0; it < 40; it++) { const k = (lo + hi) / 2; if (len(sub(bent(k)(P[3], 1, 1), P[0])) > reach) lo = k; else hi = k; }
    const g = bent((lo + hi) / 2), from = unit(sub(g(P[3], 1, 1), P[0])), to = unit(want), k1 = unit(cross(from, to)), a1 = Math.acos(clamp(dot(from, to), [-1, 1])) / RAD;
    const n0 = turn(turn(turn(nail, ax, t.bend[1] * lo), ax, t.bend[0] * lo), k1, a1), flat = (v) => unit(sub(v, to.map((w) => w * dot(v, to)))), u = flat(n0), v = flat(t.nail), roll = Math.atan2(dot(cross(u, v), to), dot(u, v)) / RAD;
    info.thumb = { bent: +lo.toFixed(2), turned: Math.round(a1), roll: Math.round(roll), miss: +Math.abs(len(sub(g(P[3], 1, 1), P[0])) - reach).toFixed(1) };
    move.thumb = (p, s0, s1, s2) => add(P[0], turn(turn(sub(g(p, s1, s2), P[0]), k1, a1 * s0), to, roll * (0.6 * s0 + 0.4 * s1)));
  }
  // Folded fingers press against each other and flatten: each one widens until halfway to its folded neighbour
  const widen = {}, bones = Object.fromEntries(FINGERS.map((n) => [n, J[n].map((p, i) => move[n](p, i > 0 ? 1 : 0, i > 1 ? 1 : 0, i > 2 ? 1 : 0))])), folded = FINGERS.filter((n) => pose[n][0] > 60);
  for (const n of folded) {
    const P = J[n], ax = unit(cross([0, 0, 1], unit(sub(P[1], P[0])))), seg = [1, 2].map((k) => sub(P[k + 1], P[k])), skin = hand.V.filter((_, i) => (hand.W[i][n + 1] || 0) + (hand.W[i][n + 2] || 0) > 0.6);
    const along = (p) => { const t = seg.map((d, k) => dot(sub(p, P[k + 1]), d) / dot(d, d)); return t[0] < 1 ? clamp(t[0], [0, 1]) : 1 + clamp(t[1], [0, 1]); }, middle = (t) => add(P[1 + Math.min(1, t | 0)], seg[Math.min(1, t | 0)], t - Math.min(1, t | 0)), across = (p) => dot(sub(p, middle(along(p))), ax);
    const at = [0, 1, 1.6], half = [1, -1].map((side) => at.map((t) => Math.max(...skin.filter((p) => Math.abs(along(p) - t) < 0.2).map((p) => side * across(p)))));
    const want = [1, -1].map((side, q) => { const m = FINGERS[FINGERS.indexOf(n) - side]; if (!folded.includes(m)) return half[q].map((v) => v * 1.18); /* the outer side: over its own knuckle */ return at.map((t) => { const put = (f, u) => { const B = bones[f], k = Math.min(1, u | 0); return add(B[k + 1], sub(B[k + 2], B[k + 1]), u - k); }; const here = put(n, t); let best = 1e9; for (let u = 0; u <= 2; u += 0.05) best = Math.min(best, len(sub(put(m, u), here))); return best / 2 + 0.5; }); });
    const read = (l, t) => (t < 1 ? l[0] + (l[1] - l[0]) * t : l[1] + (l[2] - l[1]) * Math.min(1, (t - 1) / 0.6));
    widen[n] = (p, s0, s1) => { const t = along(p), u = across(p), q = u > 0 ? 0 : 1, H = read(half[q], t), T = read(want[q], t), v = Math.abs(u) / H; if (T === H) return p; return add(p, ax, (Math.sign(u) * T * (v < 1 ? v ** 0.72 : v) - u) * (0.3 * s0 + 0.7 * s1)); };
    info[n] = { half: half.flat().map((v) => +v.toFixed(1)), want: want.flat().map((v) => +v.toFixed(1)) };
  }
  // The skin turns little by little across each joint, so a folded finger keeps its thickness
  const V = hand.V.map((p, i) => { const w = hand.W[i]; let o = p; for (const n of [...FINGERS, 'thumb']) { const s2 = w[n + 2] || 0, s1 = s2 + (w[n + 1] || 0), s0 = s1 + (w[n + 0] || 0); if (s0 > 0) o = add(o, sub(move[n](widen[n] ? widen[n](p, s0, s1) : p, s0, s1, s2), p)); } return o; });
  const joints = Object.fromEntries([...FINGERS, 'thumb'].map((n) => [n, J[n].map((p, i) => move[n](p, i > 0 ? 1 : 0, i > 1 ? 1 : 0, i > 2 ? 1 : 0))]));
  return { V, F: hand.F, joints, info };
}
const about = (deg) => (p) => turn(p, [0, 1, 0], deg);
// palm: turned to the viewer. The others start from it: the hand turns on its forearm, as it does in front of a camera
const facing = (deg) => ([x, y, z]) => about(deg)([x, y, -z]);
const VIEWS = { back: (p) => p, palm: facing(0), edge: facing(-90), side: facing(-62), pinch: facing(-45) };
export const seen = (r, side) => ({ ...r, V: r.V.map(VIEWS[side]), F: side !== 'back' ? r.F.map((f) => f.slice().reverse()) : r.F, joints: Object.fromEntries(Object.entries(r.joints).map(([n, l]) => [n, l.map(VIEWS[side])])) });
