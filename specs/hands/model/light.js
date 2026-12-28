/* Pictures of a hand in soft light, with plain WebGL (no library).
 *   const p = studio(meshes)                       meshes: [{ V, F, tone, kind }] in mm (kind: 'hand' or 'keys')
 *   p.shoot({ from, at, up, box, w, h, kinds, lights }) → { rgb: Float32Array (light on each point, 1 = full), a, w, h }
 * The light is many small lamps one after the other (a soft one from the upper left and the whole sky), averaged. */
const VS = `#version 300 es
in vec3 p, n; uniform mat4 cam, lamp; uniform float push; out vec3 N, S; invariant gl_Position;
void main() { gl_Position = cam * vec4(p, 1.); N = n; vec4 q = lamp * vec4(p + n * push, 1.); S = q.xyz * .5 + .5; }`;
const FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 N, S; uniform sampler2DShadow dark; uniform vec3 L, E; uniform float tone, power, count; out vec4 o;
void main() {
  vec3 n = normalize(N); float d = max(dot(n, L), 0.), s = 0.;
  if (d > 0.) { for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) s += texture(dark, vec3(S.xy + vec2(x, y) / 2048., S.z - .0008)); s /= 9.; }
  float shine = pow(max(dot(n, normalize(L + E)), 0.), 26.) * .22;
  o = vec4(vec3(tone * d + (d > 0. ? shine : 0.)) * s * power / count, 1. / count);
}`;
const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
// looking from `from` to `at`, no perspective; box: how many mm from the middle to the left, right, bottom, top
function look(from, at, up, [l, r, b, t], deep = 1000) {
  const z = unit(sub(from, at)), x = unit(cross(up, z)), y = cross(z, x), sx = 2 / (r - l), sy = 2 / (t - b), sz = -2 / deep;
  return new Float32Array([x[0] * sx, y[0] * sy, z[0] * sz, 0, x[1] * sx, y[1] * sy, z[1] * sz, 0, x[2] * sx, y[2] * sy, z[2] * sz, 0, -dot(x, at) * sx - (r + l) / (r - l), -dot(y, at) * sy - (t + b) / (t - b), -dot(z, at) * sz, 1]);
}
function normals(V, F) {
  const N = V.map(() => [0, 0, 0]);
  for (const f of F) for (let i = 0; i < f.length; i++) { const a = V[f[i]], b = V[f[(i + 1) % f.length]], c = V[f[(i + f.length - 1) % f.length]], n = cross(sub(b, a), sub(c, a)); for (let k = 0; k < 3; k++) N[f[i]][k] += n[k]; }
  return N.map(unit);
}
export function studio(meshes, middle = [47, -30, 0]) {
  const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl2', { antialias: false }); if (!gl || !gl.getExtension('EXT_color_buffer_float')) throw new Error('This browser cannot draw the picture (WebGL 2)');
  gl.getExtension('EXT_float_blend');
  const make = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  const P = gl.createProgram(); gl.attachShader(P, make(gl.VERTEX_SHADER, VS)); gl.attachShader(P, make(gl.FRAGMENT_SHADER, FS)); gl.bindAttribLocation(P, 0, 'p'); gl.bindAttribLocation(P, 1, 'n'); gl.linkProgram(P); gl.useProgram(P);
  const u = (n) => gl.getUniformLocation(P, n), U = Object.fromEntries(['cam', 'lamp', 'push', 'L', 'E', 'tone', 'power', 'count', 'dark'].map((n) => [n, u(n)]));
  const things = meshes.map((m) => {
    const vao = gl.createVertexArray(), ix = []; gl.bindVertexArray(vao); for (const f of m.F) for (let i = 1; i < f.length - 1; i++) ix.push(f[0], f[i], f[i + 1]);
    [m.V, normals(m.V, m.F)].forEach((d, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d.flat()), gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 0, 0); });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(ix), gl.STATIC_DRAW); return { ...m, vao, n: ix.length };
  });
  const draw = (list) => { for (const t of list) { gl.bindVertexArray(t.vao); gl.uniform1f(U.tone, t.tone); gl.drawElements(gl.TRIANGLES, t.n, gl.UNSIGNED_INT, 0); } };
  const SZ = 2048, dark = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, dark); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SZ, SZ); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const lampRoom = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, lampRoom); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, dark, 0); gl.drawBuffers([gl.NONE]);
  gl.enable(gl.DEPTH_TEST);
  return { shoot({ from, at, up, box, w, h, show = () => true, cast = () => true, lights = 96, finer = 2 }) {
    const W = w * finer, H = h * finer, room = gl.createFramebuffer(), film = gl.createRenderbuffer(), deep = gl.createRenderbuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, room); gl.bindRenderbuffer(gl.RENDERBUFFER, film); gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA32F, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, film); gl.bindRenderbuffer(gl.RENDERBUFFER, deep); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, deep);
    const cam = look(from, at, up, box, 1400), seen = things.filter(show), casting = things.filter(cast), R = 190;
    gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.uniformMatrix4fv(U.cam, false, cam); gl.uniform1i(U.dark, 0); gl.uniform3fv(U.E, unit(sub(from, at))); gl.uniform1f(U.count, lights);
    gl.colorMask(false, false, false, false); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null); gl.depthFunc(gl.LESS); draw(seen); gl.colorMask(true, true, true, true); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = 0; i < lights; i++) {
      const key = i % 2 === 0, k = ((i >> 1) + 0.5) / (lights / 2), a = i * 2.39996; let L;
      if (key) { const q = 0.3 * Math.sqrt(k); L = unit([-0.42 + q * Math.cos(a), 0.36 + q * Math.sin(a), 1]); } else { const z = 1 - 0.94 * k, q = Math.sqrt(1 - z * z); L = [q * Math.cos(a), q * Math.sin(a), z]; }
      const lamp = look(middle.map((v, j) => v + L[j] * 300), middle, Math.abs(L[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], [-R, R, -R, R], 900);
      gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, lampRoom); gl.viewport(0, 0, SZ, SZ); gl.depthMask(true); gl.depthFunc(gl.LESS); gl.disable(gl.BLEND); gl.clear(gl.DEPTH_BUFFER_BIT); gl.uniformMatrix4fv(U.cam, false, lamp); gl.uniform1f(U.push, 0); draw(casting);
      gl.bindFramebuffer(gl.FRAMEBUFFER, room); gl.viewport(0, 0, W, H); gl.bindTexture(gl.TEXTURE_2D, dark); gl.depthMask(false); gl.depthFunc(gl.EQUAL); gl.enable(gl.BLEND); gl.uniformMatrix4fv(U.cam, false, cam); gl.uniformMatrix4fv(U.lamp, false, lamp); gl.uniform1f(U.push, 0.7); gl.uniform3fv(U.L, L); gl.uniform1f(U.power, key ? 1.15 : 1.05); draw(seen);
    }
    gl.depthMask(true); const px = new Float32Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.FLOAT, px); for (const x of [film, deep]) gl.deleteRenderbuffer(x); gl.deleteFramebuffer(room);
    const light = new Float32Array(w * h), a = new Float32Array(w * h), n = finer * finer; // smaller and top row first
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = (y * W + x) * 4, t = (h - 1 - (y / finer | 0)) * w + (x / finer | 0); light[t] += px[s] / n; a[t] += px[s + 3] / n; }
    for (let i = 0; i < light.length; i++) { a[i] = Math.min(1, a[i]); light[i] = a[i] > 0 ? light[i] / a[i] : 0; }
    return { light, a, w, h };
  } };
}
// The keys around the hand, with rounded edges: a white key is 23.5 wide, a black one 13.7 and 12 high
export function keyboard(first = -1, count = 8) {
  const box = (x0, x1, y0, y1, z0, z1, r, tone, name) => { const V = [], F = [], ring = (i, z) => { const o = V.length; V.push([x0 + i, y0 + i, z], [x1 - i, y0 + i, z], [x1 - i, y1, z], [x0 + i, y1, z]); return o; }; const S = [ring(0, z0), ring(0, z1 - r), ring(r * 0.3, z1 - r * 0.3), ring(r, z1)]; for (let s = 0; s < 3; s++) for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; const o = V.length; V.push(V[S[s] + i], V[S[s] + j], V[S[s + 1] + j], V[S[s + 1] + i]); F.push([o, o + 1, o + 2, o + 3]); } const o = V.length; for (let i = 0; i < 4; i++) V.push(V[S[3] + i]); F.push([o, o + 1, o + 2, o + 3]); return { V, F, tone, name }; };
  const out = []; for (let i = first; i < first + count; i++) { out.push(box((i - 0.5) * 23.5 + 0.4, (i + 0.5) * 23.5 - 0.4, 0, 145, -20, 0, 1, 0.92, 'white')); if (i < first + count - 1 && !'EB'.includes('CDEFGAB'[(i + 7) % 7])) out.push(box((i + 0.5) * 23.5 - 6.85, (i + 0.5) * 23.5 + 6.85, 50, 145, -10, 12, 2, 0.05, 'black')); }
  return out;
}
