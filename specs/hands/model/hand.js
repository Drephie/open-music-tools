/* Bends the MakeHuman hand (hand.json) so that each fingertip touches its key.
 *   const hand = await load(url);  const p = bend(hand, POSES.pianoRight)   → { V, F, tips, info }, in mm
 * x runs right along the keys (0 = the middle of the thumb's key), y away from the player (0 = the front edge of the
 * white keys), z up (0 = the top of the white keys). One white key is 23.5 wide. */
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a) => Math.hypot(...a), unit = (a) => { const l = len(a) || 1; return a.map((v) => v / l); }, clamp = (v, [a, b]) => Math.max(a, Math.min(b, v)), RAD = Math.PI / 180;
export const turn = (v, k, deg) => { const c = Math.cos(deg * RAD), s = Math.sin(deg * RAD), d = dot(k, v) * (1 - c), x = cross(k, v); return [0, 1, 2].map((i) => v[i] * c + x[i] * s + k[i] * d); };
export const FINGERS = ['index', 'middle', 'ring', 'little'], NAMES = ['thumb', ...FINGERS];
export const POSES = {
  // wrist: where the wrist crease is; yaw, pitch, roll: how the hand is turned; arm: the forearm to the side and down;
  // end: how much the end joint bends with the middle one; upright: 1 = each finger bends in an upright plane;
  // then where each fingertip is: [along the keys, in from the front edge]
  pianoRight: { wrist: [52, -109, 18], yaw: 0, pitch: 13, roll: 5, arm: [8, 2], end: 0.35, upright: 1, thumbRoll: 32, thumb: [1, 11], index: [23.5, 41], middle: [47, 45], ring: [70, 41], little: [91.5, 21] },
};
export const load = async (url) => { const h = await (await fetch(url)).json(); return h; };

export function bend(hand, pose, points = true) {
  const J = hand.J, info = {}, bones = { hand: (p) => p };
  const out = (v) => turn(turn(turn(v, [0, 1, 0], pose.roll), [1, 0, 0], pose.pitch), [0, 0, 1], -pose.yaw), back = (v) => turn(turn(turn(v, [0, 0, 1], pose.yaw), [1, 0, 0], -pose.pitch), [0, 1, 0], -pose.roll);
  const world = (p) => add(out(p), pose.wrist), inside = (p) => back(sub(p, pose.wrist)), high = back([0, 0, 1]);
  const chain = (n, [a, b, c, s, twist = 0]) => {
    const P = J[n], f = unit(sub(P[1], P[0])), ax = unit(cross(n === 'thumb' ? [0.75, 0, 0.66] : [0, 0, 1], f)), up = unit(cross(f, ax));
    const r2 = (p) => add(P[2], turn(sub(p, P[2]), ax, c)), r1 = (p) => add(P[1], turn(sub(p, P[1]), ax, b)), r0 = (p) => add(P[0], turn(turn(sub(p, P[0]), ax, a), up, s));
    let g = [r0, (p) => r0(r1(p)), (p) => r0(r1(r2(p)))];
    if (twist) { // round the line from the knuckle to the fingertip
      const tip = g[2](P[3]), k = unit(sub(tip, P[0])), q = (p) => add(P[0], turn(sub(p, P[0]), k, twist)); g = g.map((h) => (p) => q(h(p)));
    }
    return g;
  };
  // Three angles that bring the fingertip to its place (damped least squares, by small steps)
  const reach = (n, target, start, limits) => {
    let x = start.slice(); const full = (v) => (n === 'thumb' ? [v[0], v[2], v[2], v[1]] : [v[1], v[2], v[2] * pose.end, v[0]]), tip = (v) => world(chain(n, full(v))[2](J[n][3]));
    for (let it = 0; it < 80; it++) {
      const t = tip(x), e = sub(target, t); if (len(e) < 0.03) break;
      const D = [0, 1, 2].map((i) => { const y = x.slice(); y[i] += 0.5; return sub(tip(y), t).map((v) => v * 2); }), A = [0, 1, 2].map((i) => [0, 1, 2].map((j) => dot(D[i], D[j]) + (i === j ? 1e-4 : 0))), b = D.map((d) => dot(d, e)), det = (m) => dot(m[0], cross(m[1], m[2])), all = det(A);
      x = x.map((v, i) => clamp(v + clamp(det(A.map((r, k) => r.map((w, c) => (c === i ? b[k] : w)))) / all, [-8, 8]), limits[i]));
    }
    let full4 = full(x);
    if (n === 'thumb' && pose.thumbRoll) full4 = [...full4, pose.thumbRoll]; // its nail turned a little upwards
    if (n !== 'thumb' && pose.upright) { // the finger bends in an upright plane: its middle joint over the line from knuckle to fingertip
      const g = chain(n, full4), a = J[n][0], k = unit(sub(g[2](J[n][3]), a)), m = sub(g[1](J[n][1]), a), flat = (v) => unit(sub(v, k.map((w) => w * dot(v, k)))), from = flat(m), to = flat(high);
      const angle = Math.atan2(dot(cross(from, to), k), dot(from, to)) / RAD; full4 = [...full4, clamp(angle * pose.upright, [-30, 30])]; info[n] = { twist: +angle.toFixed(1) };
    }
    const g = chain(n, full4); info[n] = { ...info[n], angles: x.map((v) => +v.toFixed(1)), miss: +len(sub(target, world(g[2](J[n][3])))).toFixed(2) }; return g;
  };
  // the fingertip's skin touches the key (z = 0): solve, see how high the skin is, solve again
  const skin = Object.fromEntries(NAMES.map((n) => [n, hand.V.map((p, i) => [p, hand.W[i]]).filter(([, w]) => (w[n + 2] || 0) > 0.7)]));
  for (const n of NAMES) {
    const thumb = n === 'thumb'; let z = pose[n][2] ?? (thumb ? 7 : 1), g;
    for (let k = 0; k < 4; k++) { g = reach(n, [pose[n][0], pose[n][1], z], thumb ? [0, 0, 10] : [0, 15, 30], thumb ? [[-50, 50], [-50, 50], [-15, 50]] : [[-25, 25], [-30, 80], [-5, 100]]); if (pose[n].length > 2) break; const low = Math.min(...skin[n].map(([p, w]) => world(Object.entries(w).reduce((o, [b, q]) => add(o, b.startsWith(n) ? g[+b.slice(-1)](p) : p, q), [0, 0, 0]))[2])); if (Math.abs(low + 0.4) < 0.1) break; z -= low + 0.4; }
    g.forEach((f, i) => { bones[n + i] = f; });
  }
  { const d = unit(J.elbow), [side, down] = pose.arm, want = back(unit([Math.sin(side * RAD), -Math.cos(side * RAD), -Math.sin(down * RAD)])), ax = unit(cross(d, want)), a = Math.acos(clamp(dot(d, want), [-1, 1])) / RAD; bones.arm = (p) => turn(p, ax, a); }
  const tips = Object.fromEntries(NAMES.map((n) => [n, world(bones[n + 2](J[n][3]))])), joints = Object.fromEntries(NAMES.map((n) => [n, J[n].map((p, i) => world(bones[n + Math.max(0, i - 1)](p)))]));
  const V = points ? hand.V.map((p, i) => { let o = [0, 0, 0]; for (const [b, k] of Object.entries(hand.W[i])) o = add(o, bones[b](p), k); return world(o); }) : [];
  return { V, F: hand.F, W: hand.W, info, tips, joints };
}

// Catmull-Clark, for quads and triangles, with open edges
export function smooth(m){const{V,F}=m,E=new Map(),fp=F.map(f=>f.reduce((a,i)=>add(a,V[i]),[0,0,0]).map(v=>v/f.length)),key=(a,b)=>a<b?a*1e6+b:b*1e6+a;
  F.forEach((f,fi)=>f.forEach((a,i)=>{const b=f[(i+1)%f.length],k=key(a,b);(E.get(k)||E.set(k,{a,b,f:[]}).get(k)).f.push(fi)}));
  const out=V.map(()=>null),nf=V.map(()=>[]),ne=V.map(()=>[]);F.forEach((f,fi)=>f.forEach(i=>nf[i].push(fi)));for(const e of E.values()){ne[e.a].push(e);ne[e.b].push(e)}
  const W=[];V.forEach((p,i)=>{const n=nf[i].length;if(!n){W.push(p);return}const open=ne[i].filter(e=>e.f.length===1);
    if(open.length){let s=p.map(v=>v*6);open.slice(0,2).forEach(e=>s=add(s,V[e.a===i?e.b:e.a]));W.push(s.map(v=>v/(6+Math.min(2,open.length))));return}
    let Fm=[0,0,0],Rm=[0,0,0];nf[i].forEach(f=>Fm=add(Fm,fp[f],1/n));ne[i].forEach(e=>Rm=add(Rm,add(V[e.a],V[e.b]),.5/ne[i].length));W.push([0,1,2].map(c=>(Fm[c]+2*Rm[c]+(n-3)*p[c])/n))});
  const fi0=W.length;fp.forEach(p=>W.push(p));for(const e of E.values()){e.i=W.length;W.push(e.f.length===2?add(add(V[e.a],V[e.b]),add(fp[e.f[0]],fp[e.f[1]])).map(v=>v/4):add(V[e.a],V[e.b]).map(v=>v/2))}
  const G=[];F.forEach((f,fi)=>f.forEach((a,i)=>{const b=f[(i+1)%f.length],z=f[(i+f.length-1)%f.length];G.push([a,E.get(key(a,b)).i,fi0+fi,E.get(key(z,a)).i])}));return{...m,V:W,F:G}}
