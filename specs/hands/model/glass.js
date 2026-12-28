/* Pictures of hands made of real glass: light is followed through them, ray by ray, with plain WebGL (no library).
 * The same glass, lamps and colours as the site's glass icons (Drephie, 2026-12-22).
 *   const v = volume(mesh)                    a mesh of hand.js (smoothed) → how far each point of space is from its skin
 *   await glass({ hands, bars, view, w, h, rays }) → { rgba: Float32Array (premultiplied, 0 to 1, top row first), w, h }
 *     hands: up to two of { v, at: [x, y, z], size, glass: 'blue' | 'clear' | 'smoke', lit: [[from, to], …], cut }
 *            size: how much bigger or smaller, lit: fingers whose tip glows (from the knuckle to the tip, in the mesh's mm),
 *            milk: 0 = the clear glass of the icons, 8 to 20 = more and more milky, so what is behind shows less,
 *            frost: [from, to], heights in the mesh's mm between which the glass turns milky (the arm: nothing odd shines there),
 *            cut: y in the mesh's mm where the wrist ends, rounded (leave out: it goes on)
 *     bars:  [[x, y, height], …] and bar: their width; glowing blue sticks, in the picture's mm
 *     view:  [left, right, bottom, top] in mm, seen from straight in front */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// The distance from every point of a grid to the skin, negative inside. Where fingers and palm overlap they become one piece.
// polish: [from, to], heights (y, in mm) between which small creases are smoothed away: glass magnifies the one at the wrist.
export function volume(mesh, step = 1, polish = null) {
  const V = mesh.V, T = [], pad = 5 * step, lo = [0, 1, 2].map((k) => Math.min(...V.map((p) => p[k])) - pad), hi = [0, 1, 2].map((k) => Math.max(...V.map((p) => p[k])) + pad);
  for (const f of mesh.F) for (let i = 1; i < f.length - 1; i++) T.push([f[0], f[i], f[i + 1]]);
  { // the open end of the forearm gets a lid
    const edge = new Map(), key = (a, b) => a * 1e6 + b; for (const [a, b, c] of T) for (const [p, q] of [[a, b], [b, c], [c, a]]) if (edge.has(key(q, p))) edge.delete(key(q, p)); else edge.set(key(p, q), [p, q]);
    const rim = [...edge.values()]; if (rim.length) { const m = [0, 1, 2].map((k) => rim.reduce((s, [p]) => s + V[p][k], 0) / rim.length); V.push(m); for (const [p, q] of rim) T.push([q, p, V.length - 1]); }
  }
  let size = 0; for (const [a, b, c] of T) size += dot(V[a], cross(V[b], V[c])); if (size < 0) T.forEach((t) => t.reverse());
  const n = lo.map((v, k) => Math.ceil((hi[k] - v) / step) + 1), [nx, ny, nz] = n, D = new Float32Array(nx * ny * nz).fill(1e9), inside = new Uint8Array(D.length), at = (i, j, k) => (k * ny + j) * nx + i, g = (p) => p.map((v, k) => (v - lo[k]) / step);
  // inside or outside: go through each column and count the skins crossed
  const cols = Array.from({ length: nx * ny }, () => []), o = 0.0137;
  const P = V.map(g);
  for (const [a, b, c] of T) {
    const A = P[a], B = P[b], C = P[c], area = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); if (Math.abs(area) < 1e-12) continue;
    for (let j = Math.ceil(Math.min(A[1], B[1], C[1]) - o); j <= Math.max(A[1], B[1], C[1]) - o; j++) for (let i = Math.ceil(Math.min(A[0], B[0], C[0]) - o); i <= Math.max(A[0], B[0], C[0]) - o; i++) {
      const x = i + o, y = j + o, u = ((B[0] - x) * (C[1] - y) - (B[1] - y) * (C[0] - x)) / area, v = ((C[0] - x) * (A[1] - y) - (C[1] - y) * (A[0] - x)) / area, w = 1 - u - v;
      if (u >= 0 && v >= 0 && w >= 0) cols[j * nx + i].push([u * A[2] + v * B[2] + w * C[2], area > 0 ? -1 : 1]);
    }
  }
  cols.forEach((l, q) => { if (!l.length) return; l.sort((a, b) => a[0] - b[0]); let w = 0, m = 0; for (let k = 0; k < nz; k++) { while (m < l.length && l[m][0] <= k) w += l[m++][1]; if (w > 0) inside[k * nx * ny + q] = 1; } });
  // the exact distance near the skin; skin buried in another part of the hand does not count
  const near = 3;
  for (const [a, b, c] of T) {
    const A = P[a], B = P[b], C = P[c], ab = sub(B, A), ac = sub(C, A), bc = sub(C, B), N = cross(ab, ac), l = Math.hypot(...N); if (l < 1e-9) continue;
    const out = [0, 1, 2].map((k) => Math.round((A[k] + B[k] + C[k]) / 3 + N[k] / l * 1.1)); if (inside[at(...out)]) continue;
    const d00 = dot(ab, ab), d01 = dot(ab, ac), d11 = dot(ac, ac), den = d00 * d11 - d01 * d01, from = [0, 1, 2].map((k) => Math.max(0, Math.ceil(Math.min(A[k], B[k], C[k]) - near))), to = [0, 1, 2].map((k) => Math.min(n[k] - 1, Math.floor(Math.max(A[k], B[k], C[k]) + near)));
    const line = (p, d) => { const t = Math.max(0, Math.min(1, dot(p, d) / dot(d, d))); return (p[0] - d[0] * t) ** 2 + (p[1] - d[1] * t) ** 2 + (p[2] - d[2] * t) ** 2; };
    for (let k = from[2]; k <= to[2]; k++) for (let j = from[1]; j <= to[1]; j++) for (let i = from[0]; i <= to[0]; i++) {
      const p = [i - A[0], j - A[1], k - A[2]], h = dot(p, N) / l, q = at(i, j, k), old = D[q]; if (h * h >= old) continue;
      const e = dot(p, ab), f = dot(p, ac), v = (d11 * e - d01 * f) / den, w = (d00 * f - d01 * e) / den, r = v >= 0 && w >= 0 && v + w <= 1 ? h * h : Math.min(line(p, ab), line(p, ac), line([i - B[0], j - B[1], k - B[2]], bc));
      if (r < old) D[q] = r;
    }
  }
  const fixed = new Uint8Array(D.length); for (let q = 0; q < D.length; q++) if (D[q] < 1e8) { D[q] = Math.sqrt(D[q]); if (D[q] <= near) fixed[q] = 1; }
  // the rest: spread from there, sweeping the grid from each corner
  const s2 = nx * ny; for (let pass = 0; pass < 8; pass++) { const dx = pass & 1 ? -1 : 1, dy = pass & 2 ? -1 : 1, dz = pass & 4 ? -1 : 1;
    for (let k = dz > 0 ? 0 : nz - 1; k >= 0 && k < nz; k += dz) for (let j = dy > 0 ? 0 : ny - 1; j >= 0 && j < ny; j += dy) for (let i = dx > 0 ? 0 : nx - 1; i >= 0 && i < nx; i += dx) {
      const q = at(i, j, k); if (fixed[q]) continue;
      let a = Math.min(i ? D[q - 1] : 1e9, i < nx - 1 ? D[q + 1] : 1e9), b = Math.min(j ? D[q - nx] : 1e9, j < ny - 1 ? D[q + nx] : 1e9), c = Math.min(k ? D[q - s2] : 1e9, k < nz - 1 ? D[q + s2] : 1e9), t;
      if (a > b) { t = a; a = b; b = t; } if (b > c) { t = b; b = c; c = t; } if (a > b) { t = a; a = b; b = t; }
      let r = a + 1; if (r > b) { r = (a + b + Math.sqrt(Math.max(0, 2 - (a - b) ** 2))) / 2; if (r > c) { const s = a + b + c; r = (s + Math.sqrt(Math.max(0, s * s - 3 * (a * a + b * b + c * c - 1)))) / 3; } }
      if (r < D[q]) D[q] = r;
    } }
  for (let q = 0; q < D.length; q++) D[q] *= inside[q] ? -step : step;
  if (polish) {
    const j0 = Math.max(0, Math.floor((polish[0] - lo[1]) / step) - 12), j1 = Math.min(ny - 1, Math.ceil((polish[1] - lo[1]) / step) + 12), N = j1 - j0 + 1, size = [nx, N, nz], go = [1, nx, nx * N], R = Math.round(4 / step);
    let A = new Float32Array(nx * N * nz); for (let k = 0; k < nz; k++) A.set(D.subarray(at(0, j0, k), at(0, j1, k) + nx), k * nx * N);
    for (let pass = 0; pass < 6; pass++) { const c = pass % 3, B = new Float32Array(A.length), g = go[c], m = size[c], [u, v] = [0, 1, 2].filter((x) => x !== c);
      for (let q = 0; q < size[v]; q++) for (let p = 0; p < size[u]; p++) { const o = p * go[u] + q * go[v]; let sum = 0; const get = (i) => A[o + Math.max(0, Math.min(m - 1, i)) * g]; for (let i = -R; i <= R; i++) sum += get(i); for (let i = 0; i < m; i++) { B[o + i * g] = sum / (2 * R + 1); sum += get(i + R + 1) - get(i - R); } }
      A = B; }
    for (let j = j0; j <= j1; j++) { const y = lo[1] + j * step, e = Math.max(0, Math.min(1, Math.min(y - polish[0], polish[1] - y) / 10)), w = e * e * (3 - 2 * e); if (w > 0) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const q = at(i, j, k); D[q] += (A[(k * N + j - j0) * nx + i] - D[q]) * w; } }
  }
  return { D, n, lo, step };
}

const MM = 132; // how many mm of hand are one step in the renderer's own size, where the glass colours are set
// takes: how fast each colour fades inside the glass; milk: the light the glass itself gives back; light: a lit fingertip;
// body: the colour of the milk added on top (see milk)
const GLASS = {
  blue: { takes: [2.2, 1, 0.42], milk: [0.06, 0.27, 0.52], light: [1.2, 4.6, 7.8], body: [0.02, 0.105, 0.28] },
  clear: { takes: [2.4, 2, 1.7], milk: [0.62, 0.72, 0.82], light: [10, 9.8, 9.6], body: [0.21, 0.26, 0.32] },
  smoke: { takes: [3.6, 3.1, 2.7], milk: [0.3, 0.37, 0.45], light: [9, 4.4, 1], body: [0.09, 0.115, 0.145] },
}, vec = (v) => `vec3(${v.map((x) => x.toFixed(3)).join(', ')})`;
const VS = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`;
const FS = (hands, bars) => `#version 300 es
precision highp float; precision highp int; precision highp sampler3D;
uniform sampler2D prev; uniform int turn; uniform vec4 view; uniform vec2 px; uniform float bar;
${hands.map((_, i) => `uniform sampler3D V${i}; uniform vec3 lo${i}, n${i}, at${i}; uniform vec3 k${i}; uniform vec3 lit${i}[10]; uniform int many${i};`).join('\n')}
uniform vec3 bars[${Math.max(1, bars.length)}];
out vec4 o; uint s; const float PI = 3.14159265;
float R() { s = s * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; w = (w >> 22u) ^ w; return float(w) / 4294967296.; }
${hands.map((h, i) => `
float one${i}(vec3 q) { return textureLod(V${i}, (q + .5) / n${i}, 0.).r; }
// smoother than the grid (cubic), for the way the skin faces: glass shows every kink
float fine${i}(vec3 q) { vec3 b = floor(q), f = q - b, f2 = f * f, f3 = f2 * f, w0 = (1. - f) * (1. - f) * (1. - f) / 6., w1 = (4. - 6. * f2 + 3. * f3) / 6., w3 = f3 / 6., w2 = 1. - w0 - w1 - w3, g0 = w0 + w1, g1 = w2 + w3, h0 = b - 1. + w1 / g0, h1 = b + 1. + w3 / g1;
  return mix(mix(mix(one${i}(vec3(h1.x, h1.y, h1.z)), one${i}(vec3(h0.x, h1.y, h1.z)), g0.x), mix(one${i}(vec3(h1.x, h0.y, h1.z)), one${i}(vec3(h0.x, h0.y, h1.z)), g0.x), g0.y), mix(mix(one${i}(vec3(h1.x, h1.y, h0.z)), one${i}(vec3(h0.x, h1.y, h0.z)), g0.x), mix(one${i}(vec3(h1.x, h0.y, h0.z)), one${i}(vec3(h0.x, h0.y, h0.z)), g0.x), g0.y), g0.z); }
float hand${i}(vec3 p, bool fine) { p = (p - at${i}) / k${i}.x; vec3 q = (p - lo${i}) / k${i}.y, c = clamp(q, vec3(1.5), n${i} - 2.5); float d = (fine ? fine${i}(c) : one${i}(c)) + length(q - c) * k${i}.y;
  ${h.cut === undefined ? '' : `float e = k${i}.z - p.y, r = 21.; vec2 u = max(vec2(d, e) + r, 0.); d = min(max(d, e), -r) + length(u);`} return d * k${i}.x; }
float glow${i}(vec3 p) { p = (p - at${i}) / k${i}.x; float g = 0.; for (int j = 0; j < many${i}; j++) { vec3 a = lit${i}[j * 2], d = lit${i}[j * 2 + 1] - a; float e = dot(p - a, d) / dot(d, d), h = clamp(e, 0., 1.); g = max(g, (.2 * h * h * h + .65 * smoothstep(.62, .80, h) + 1.6 * smoothstep(.8, 1.1, e)) * exp(-pow(length(p - a - d * h) / 20., 4.))); } return g; }`).join('')}
float map(vec3 p, out int m, bool fine) { float d = 1e4, k; m = 0;
${hands.map((h, i) => `  k = hand${i}(p, fine); if (k < d) { d = k; m = ${i + 1}; }`).join('\n')}
${bars.length ? `  for (int i = 0; i < ${bars.length}; i++) { vec2 q = p.xy - bars[i].xy; q.y -= clamp(q.y, -bars[i].z, bars[i].z); vec2 u = vec2(length(q) - bar + bar * .95, abs(p.z) - bar + bar * .95); k = length(max(u, 0.)) + min(max(u.x, u.y), 0.) - bar * .95; if (k < d) { d = k; m = 9; } }` : ''}
  return d; }
vec3 nor(vec3 p, float wide) { int m; vec2 e = vec2(wide, -wide); return normalize(e.xyy * map(p + e.xyy, m, true) + e.yyx * map(p + e.yyx, m, true) + e.yxy * map(p + e.yxy, m, true) + e.xxx * map(p + e.xxx, m, true)); }
float box(vec3 rd, vec3 d, vec2 sz, float soft) { vec3 w = normalize(d), u = normalize(cross(w, vec3(0, 1, .01))), v = cross(u, w); float t = dot(rd, w); if (t <= 0.) return 0.; vec2 q = vec2(dot(rd, u), dot(rd, v)) / t; q = abs(q) - sz; return smoothstep(soft, -soft, max(q.x, q.y)); }
vec3 env(vec3 rd, float soft) { vec3 c = mix(vec3(.012, .02, .03), vec3(.05, .08, .11), rd.y * .5 + .5);
  c += vec3(1., .98, .95) * 7. * box(rd, vec3(-.5, 1.1, .75), vec2(.75, .28), soft); c += vec3(.55, .8, 1.) * 3.5 * box(rd, vec3(1.3, .1, .5), vec2(.16, .9), soft); c += vec3(.7, .88, 1.) * 1.6 * box(rd, vec3(-1.4, -.5, .4), vec2(.12, .7), soft); return c; }
vec3 cosd(vec3 n) { float z = R() * 2. - 1., a = R() * 2. * PI, r = sqrt(max(0., 1. - z * z)); return normalize(n + vec3(r * cos(a), r * sin(a), z) * .999); }
void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy); s = uint(ip.x) * 1973u + uint(ip.y) * 9277u + uint(turn) * 26699u + 1u; R(); R();
  vec2 f = (gl_FragCoord.xy + vec2(R(), R()) - .5) / px; vec3 ro = vec3(mix(view.x, view.y, f.x), mix(view.z, view.w, f.y), 220.), rd = vec3(0, 0, -1), L = vec3(0), T = vec3(1); float through = 0.; bool ins = false;
  for (int b = 0; b < 12; b++) {
    float t = .2; int m = 0; bool h = false; vec3 p;
    for (int i = 0; i < 260; i++) { p = ro + rd * t; float d = map(p, m, false); if (ins) d = -d; if (d < .03) { h = true; break; } t += d * .9; if (t > 900.) break; }
    if (!h) { if (rd.z < -.86) through = dot(T, vec3(.3333)); else L += T * env(rd, .08); break; }
    vec3 n = nor(p, .6); if (ins) n = -n; float c = max(0., dot(-rd, n));
    if (m == 9) { float q = .04 + .96 * pow(1. - c, 5.); if (R() < q) { rd = reflect(rd, n); ro = p + n * .3; continue; } L += T * vec3(.15, .5, 1.) * 1.3 * (.22 + .85 * pow(c, 1.6)); break; }
    vec3 mk = vec3(0), ab = vec3(1), base = vec3(0); float q;
${hands.map((h, i) => { const k = GLASS[h.glass], milk = h.milk || 0; return `    if (m == ${i + 1}) { float g = glow${i}(p + rd * -.5 * t * float(ins)); base = ${vec(k.milk)}; mk = base + ${vec(k.light)} * g; ab = ${vec(k.takes)};
      mk += (${vec(k.body)} + ${vec(k.light)} * .1 * g) * ${milk.toFixed(1)}; ab += ${milk.toFixed(1)}; ${h.frost ? `{ float f = 14. * smoothstep(${h.frost[0].toFixed(1)}, ${h.frost[1].toFixed(1)}, ((p + rd * -.5 * t * float(ins)) - at${i}).y / k${i}.x); mk += ${vec(k.body)} * f; ab += f; }` : ''} base += ${vec(k.body)} * ${(milk / 14).toFixed(3)}; }`; }).join('\n')}
    if (ins) { float w = t / ${MM}.; vec3 left = exp(-w * ab); L += T * mk * 1.12 * (1. - left) / ab; T *= left; }
    if (!ins) { // going in: the lamps mirrored on the skin, and a little of the light that the milk in the glass sends back
      vec3 polished = nor(p, 3.); q = .04 + .96 * pow(1. - c, 5.); L += T * q * env(reflect(rd, polished), .3) * (.3 + .7 * smoothstep(.93, .7, c)); T *= 1. - q; float lamp = .5 + .5 * dot(n, vec3(-.43, .52, .74)); L += T * base * .45 * max(-.12, lamp * lamp * lamp - .3);
      rd = normalize(refract(rd, n, 1. / 1.5) + .015 * (cosd(n) - n)); ro = p - n * .3; ins = true; continue; }
    float eta = 1.5, cc = c; vec3 rf = refract(rd, n, eta);
    if (rf == vec3(0)) q = 1.; else { cc = abs(dot(rf, n)); q = .04 + .96 * pow(1. - cc, 5.); }
    if (R() < q) { rd = reflect(rd, n); ro = p + n * .3; } else { rd = normalize(rf + .015 * (cosd(n) - n)); ro = p - n * .3; ins = !ins; }
    if (b > 4) { float z = max(T.x, max(T.y, T.z)); if (R() > z) break; T /= z; }
  }
  o = vec4(min(L, vec3(9.)), 1. - through) + (turn > 0 ? texelFetch(prev, ip, 0) : vec4(0)); }`;

export async function glass({ hands, bars = [], bar = 3, view, w, h, rays = 200 }) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 4; const gl = canvas.getContext('webgl2'); if (!gl || !gl.getExtension('EXT_color_buffer_float')) throw new Error('This browser cannot draw the picture (WebGL 2)');
  const P = gl.createProgram(); for (const [t, x] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS(hands, bars)]]) { const o = gl.createShader(t); gl.shaderSource(o, x); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(P, o); } gl.linkProgram(P); gl.useProgram(P);
  const U = (n) => gl.getUniformLocation(P, n);
  hands.forEach(({ v, at = [0, 0, 0], size = 1, lit = [], cut = 0 }, i) => {
    gl.activeTexture(gl.TEXTURE1 + i); gl.bindTexture(gl.TEXTURE_3D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage3D(gl.TEXTURE_3D, 0, gl.R16F, ...v.n, 0, gl.RED, gl.FLOAT, v.D);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.CLAMP_TO_EDGE);
    gl.uniform1i(U('V' + i), 1 + i); gl.uniform3fv(U('lo' + i), v.lo); gl.uniform3fv(U('n' + i), v.n); gl.uniform3fv(U('at' + i), at); gl.uniform3f(U('k' + i), size, v.step, cut); gl.uniform1i(U('many' + i), lit.length); if (lit.length) gl.uniform3fv(U('lit' + i), lit.flat(2));
  });
  gl.uniform4fv(U('view'), view); gl.uniform2f(U('px'), w, h); gl.uniform1f(U('bar'), bar); gl.uniform1i(U('prev'), 0); if (bars.length) gl.uniform3fv(U('bars'), bars.map(([x, y, H]) => [x, y, Math.max(0, H / 2 - bar)]).flat());
  gl.activeTexture(gl.TEXTURE0); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(P, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(P, 'p'), 2, gl.FLOAT, false, 0, 0);
  const film = [0, 1].map(() => { const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, w, h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f }; });
  gl.viewport(0, 0, w, h); const px = new Float32Array(w * h * 4);
  for (let k = 0; k < rays; k++) { gl.uniform1i(U('turn'), k); gl.bindFramebuffer(gl.FRAMEBUFFER, film[(k + 1) % 2].f); gl.bindTexture(gl.TEXTURE_2D, film[k % 2].t); gl.drawArrays(gl.TRIANGLES, 0, 3); if (k % 4 === 3) { gl.finish(); await new Promise((r) => setTimeout(r)); } }
  gl.bindFramebuffer(gl.FRAMEBUFFER, film[rays % 2].f); gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, px); gl.getExtension('WEBGL_lose_context')?.loseContext();
  // a little glow around the lit parts, then the film's soft response to light
  for (let i = 0; i < px.length; i++) px[i] /= rays;
  const R = Math.round(w / view.reduce((a, b, i) => (i < 2 ? b - a : a), 0) * 9), K = Array.from({ length: 2 * R + 1 }, (_, i) => Math.exp(-(((i - R) / R * 2.2) ** 2))), sum = K.reduce((a, b) => a + b), blur = (A, along) => { const B = new Float32Array(A.length); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let j = -R; j <= R; j++) { const X = along ? x + j : x, Y = along ? y : y + j; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; for (let c = 0; c < 3; c++) B[(y * w + x) * 3 + c] += A[(Y * w + X) * 3 + c] * K[j + R] / sum; } return B; };
  let shine = new Float32Array(w * h * 3); for (let i = 0; i < w * h; i++) { const g = (px[i * 4] + px[i * 4 + 1] + px[i * 4 + 2]) / 3, z = Math.max(0, Math.min(1, (g - 0.35) / 0.65)), k = z * z * (3 - 2 * z); for (let c = 0; c < 3; c++) shine[i * 3 + c] = k * (px[i * 4 + c] * 0.65 + g * 0.35); }
  shine = blur(blur(shine, true), false);
  const aces = (x) => Math.max(0, Math.min(1, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14))), rgba = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, t = ((h - 1 - y) * w + x) * 4; let most = px[i * 4 + 3]; for (let c = 0; c < 3; c++) { const v = aces((px[i * 4 + c] + shine[i * 3 + c] * 0.1) * 1.05) ** (1 / 2.2); rgba[t + c] = v; most = Math.max(most, v); } rgba[t + 3] = Math.min(1, most); }
  return { rgba, w, h };
}
