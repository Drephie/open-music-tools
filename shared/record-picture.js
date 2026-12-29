/* shared/record-picture.js: draws what a camera tool shows into one picture, for its
 * recording (shared/recorder.js): the camera with the theme's colours, the tool's own
 * canvases, its name, the credit and the theme's frame. Buttons and windows are left out.
 *
 *   const picture = createPicture({ video, canvases, still, stage, toStage, shape })
 *     video        the camera's <video>, mirrored, filling the stage (object-fit: cover),
 *                  with its look in the CSS filter and opacity
 *     canvases     { under, over }  canvases as big as the stage: under the words, or over
 *                  them (the hands). Either may be missing
 *     still(pen)   draws what changes seldom: pen.text(el), pen.box(el, alpha), pen.frame(el)
 *                  copy an element of the page as it looks now; pen.svg(el) a drawing in it;
 *                  pen.moved(el, to, paint)  what paint() draws, moved: to({ x, y, w, h }) gives
 *                  the new { x, y } of the element's top left corner
 *     stage()      { width, height } of the stage in CSS pixels
 *     toStage(x, y)  a point of the window as { x, y } on the stage (a turned phone)
 *     shape        the element whose clip-path cuts the camera picture (the video, or
 *                  what is around it)
 *     back         the element whose background lies behind the picture (<body>)
 *   picture.canvas           the canvas it draws on
 *   picture.open(longest)    before a recording: takes the graphics chip, sets the size
 *   picture.draw(nowMs, at)  one picture. Call it right after the tool has drawn. With a
 *                            time `at` it draws the moment before this one and returns that
 *                            one's time, or null when it isn't ready (see HANDS)
 *   picture.changed(ms = 0)  the words or the theme changed: `still` is drawn again (and
 *                            at every picture for the next ms, for something that fades)
 *   picture.close()          gives the graphics chip back
 *   filmSize(width, height, tall) -> { width, height }   the biggest stage of a video's
 *                  shape, 16:9 (tall: 9:16), that fits in the window. The stage takes it
 *                  while a video is recorded, so people see what the video will show, and
 *                  a phone's long screen or a window's odd shape is not in it (Drephie, 2026-12-29)
 *
 * The graphics chip puts the layers together (WebGL), so it costs the page's own thread
 * well under a millisecond, and the colours work in Safari too, whose canvas has no
 * filters.
 * HANDS: copying the `over` canvas at once makes the graphics chip finish the hands' glow
 * while the hand tracking waits for it. A copy made meanwhile (createImageBitmap) takes
 * 4 to 5 ms less of every frame (measured in Choordination on an M1 Pro), and is there at the
 * next picture. So the camera picture of the same moment is kept with it, in one of two textures.
 * CSS colour filters are sums of the three colours: matrices here, one per filter.
 */

const VERTEX = `attribute vec2 p; varying vec2 at; void main() { at = vec2(p.x + 1.0, 1.0 - p.y) / 2.0; gl_Position = vec4(p, 0.0, 1.0); }`;
const MOST = 12;   // filters: the themes use up to 5, Camera picture adds 4
const FRAGMENT = `precision highp float;
varying vec2 at;
uniform sampler2D back, cam, under, still, over;
uniform vec2 size, cover;          // the stage in CSS pixels; how much of the camera picture shows
uniform vec4 inset; uniform float radius;
uniform mat4 colour[${MOST}]; uniform int filters;
uniform float shown, noise, seed, lines;
float grain(vec2 v) { return fract(sin(dot(v, vec2(12.9898, 78.233)) + seed) * 43758.5453); }
vec3 on(vec3 below, vec4 above) { return above.rgb + below * (1.0 - above.a); }
void main() {
  vec3 c = texture2D(back, at).rgb;
  vec2 px = at * size, half_ = (size - inset.yx - inset.wz) / 2.0, q = abs(px - inset.wx - half_) - half_ + radius;
  float inside = clamp(0.5 - (length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius), 0.0, 1.0);
  if (shown > 0.0) {
    vec2 v = (at - 0.5) * cover;
    vec4 s = vec4(texture2D(cam, vec2(0.5 - v.x, 0.5 + v.y)).rgb, 1.0);
    for (int i = 0; i < ${MOST}; i++) { if (i >= filters) break; s = vec4(clamp((colour[i] * s).rgb, 0.0, 1.0), 1.0); }
    c = mix(c, s.rgb, shown * inside);
    if (noise > 0.0) {
      vec3 g = vec3(0.25 + 0.5 * grain(floor(px))), lit = mix(2.0 * c * g, 1.0 - 2.0 * (1.0 - c) * (1.0 - g), step(0.5, c));
      c = mix(c, lit, noise * inside);
    }
  }
  c = on(on(on(c, texture2D(under, at)), texture2D(still, at)), texture2D(over, at));
  if (lines > 0.0) c *= 1.0 - lines * step(0.5, fract(px.y / 4.0));
  gl_FragColor = vec4(c, 1.0);
}`;

/* CSS filter functions as 4x4 matrices, written by columns as WebGL wants them
 * (the numbers are the Filter Effects specification's). */
const grey = (a) => [0.2126 + 0.7874 * a, 0.7152 - 0.7152 * a, 0.0722 - 0.0722 * a, 0.2126 - 0.2126 * a, 0.7152 + 0.2848 * a, 0.0722 - 0.0722 * a, 0.2126 - 0.2126 * a, 0.7152 - 0.7152 * a, 0.0722 + 0.9278 * a];
const MAKE = {
  brightness: (v) => [[v, 0, 0, 0, v, 0, 0, 0, v], 0],
  contrast: (v) => [[v, 0, 0, 0, v, 0, 0, 0, v], (1 - v) / 2],
  saturate: (v) => [[0.213 + 0.787 * v, 0.715 - 0.715 * v, 0.072 - 0.072 * v, 0.213 - 0.213 * v, 0.715 + 0.285 * v, 0.072 - 0.072 * v, 0.213 - 0.213 * v, 0.715 - 0.715 * v, 0.072 + 0.928 * v], 0],
  grayscale: (v) => [grey(1 - Math.min(1, v)), 0],
  sepia(v) {
    const a = 1 - Math.min(1, v);
    return [[0.393 + 0.607 * a, 0.769 - 0.769 * a, 0.189 - 0.189 * a, 0.349 - 0.349 * a, 0.686 + 0.314 * a, 0.168 - 0.168 * a, 0.272 - 0.272 * a, 0.534 - 0.534 * a, 0.131 + 0.869 * a], 0];
  },
  'hue-rotate'(v) {
    const c = Math.cos(v), s = Math.sin(v);
    return [[0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928, 0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.140, 0.072 - c * 0.072 - s * 0.283, 0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072], 0];
  },
};
const SAME = { brightness: 1, contrast: 1, saturate: 1, grayscale: 0, sepia: 0, 'hue-rotate': 0 };
export function filterMatrices(css) {
  const out = [];
  for (const [, name, number, unit] of String(css).matchAll(/([a-z-]+)\(\s*(-?[\d.e-]+)(%|deg|rad|turn)?\s*\)/g)) {
    if (!MAKE[name]) continue;
    const v = Number(number) * ({ '%': 0.01, deg: Math.PI / 180, turn: 2 * Math.PI }[unit] || 1);
    if (v === SAME[name]) continue;
    const [m, add] = MAKE[name](v);
    out.push([m[0], m[3], m[6], 0, m[1], m[4], m[7], 0, m[2], m[5], m[8], 0, add, add, add, 1]);
  }
  return out.slice(0, MOST);
}

/* "rgba(0, 0, 0, 0.9) 0px 1px 3px 0px inset, …" as the browser writes a shadow. */
function shadows(css) {
  if (!css || css === 'none') return [];
  return css.split(/,(?![^(]*\))/).map((one) => {
    const colour = one.match(/^\s*([a-z-]+\((?:[^()]|\([^()]*\))*\)|#\w+|[a-z]+)/i)?.[1] || '#000';
    const [x = 0, y = 0, blur = 0, spread = 0] = (one.replace(colour, '').match(/-?[\d.]+px/g) || []).map(parseFloat);
    return { colour, x, y, blur, spread, inset: /inset/.test(one) };
  });
}

export function filmSize(width, height, tall = false) {
  const shape = tall ? 9 / 16 : 16 / 9, even = (n) => 2 * Math.round(n / 2);
  return width / height > shape ? { width: even(height * shape), height } : { width, height: even(width / shape) };
}

export function createPicture({ video, canvases = {}, still, stage, toStage = (x, y) => ({ x, y }), shape = video, back = document.body }) {
  let canvas = null;   // a new one for each recording: the old one gives its memory back
  const stillCanvas = document.createElement('canvas'), ctx = stillCanvas.getContext('2d');
  const svgs = new Map();   // an element's drawing, as a picture: { key, img }
  let gl = null, at = {}, tex = {}, scale = 1, size = { width: 0, height: 0 }, fadesUntil = 0, dirty = true, lastVideo = -1, lookAt = 0;
  let slot = 0, drawn = false, kept = null;   // kept: the moment to draw next, { at, slot, over }

  // --- copying the page's own elements ---
  function place(r) {
    const a = toStage(r.left, r.top), z = toStage(r.right, r.bottom);
    return { x: Math.min(a.x, z.x), y: Math.min(a.y, z.y), w: Math.abs(z.x - a.x), h: Math.abs(z.y - a.y) };
  }
  const seen = (el) => el && !el.hidden && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
  const spaced = 'letterSpacing' in ctx;   // older Safari: letter by letter
  function write(s, x, y, gap) {
    if (spaced || !gap) { ctx.fillText(s, x, y); return; }
    for (const letter of s) { ctx.fillText(letter, x, y); x += ctx.measureText(letter).width + gap; }
  }
  const pen = {
    text(el, alpha = 1) {
      if (!seen(el)) return;
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), range = document.createRange();
      while (walk.nextNode()) {
        const node = walk.currentNode;
        if (!node.data.trim() || !seen(node.parentElement)) continue;
        range.selectNodeContents(node);
        const rects = range.getClientRects();
        if (!rects.length) continue;
        const r = place(rects[0]), cs = getComputedStyle(node.parentElement), gap = parseFloat(cs.letterSpacing) || 0;
        const words = node.data.replace(/\s+/g, ' ').replace(rects.length > 1 || !node.previousSibling ? /^ / : /^$/, '');
        const said = cs.textTransform === 'uppercase' ? words.toUpperCase() : cs.textTransform === 'lowercase' ? words.toLowerCase() : words;
        ctx.save();
        ctx.globalAlpha = alpha * Number(getComputedStyle(el).opacity);
        ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        if (spaced) ctx.letterSpacing = `${gap}px`;
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = cs.color;
        const m = ctx.measureText(said), up = m.fontBoundingBoxAscent, down = m.fontBoundingBoxDescent;
        const y = r.y + (r.h - up - down) / 2 + up;
        for (const s of shadows(cs.textShadow).reverse()) {
          Object.assign(ctx, { shadowColor: s.colour, shadowBlur: s.blur * scale, shadowOffsetX: s.x * scale, shadowOffsetY: s.y * scale });
          write(said, r.x, y, gap);
        }
        ctx.shadowColor = 'transparent';
        write(said, r.x, y, gap);
        ctx.restore();
      }
    },
    box(el, alpha = 1) {
      if (!seen(el)) return;
      const cs = getComputedStyle(el), r = place(el.getBoundingClientRect());
      ctx.save();
      ctx.globalAlpha = alpha * Number(cs.opacity);
      ctx.fillStyle = cs.backgroundColor;
      ctx.beginPath(); round(r.x, r.y, r.w, r.h, parseFloat(cs.borderTopLeftRadius) || 0); ctx.fill();
      ctx.restore();
    },
    frame(el) {
      if (!seen(el)) return;
      const cs = getComputedStyle(el), r = place(el.getBoundingClientRect()), wide = (side) => parseFloat(cs[`border${side}Width`]) || 0;
      const top = wide('Top'), right = wide('Right'), bottom = wide('Bottom'), left = wide('Left'), outer = parseFloat(cs.borderTopLeftRadius) || 0;
      const x = r.x + left, y = r.y + top, w = r.w - left - right, h = r.h - top - bottom, inner = Math.max(0, outer - Math.max(top, left));
      ctx.save();
      if (top + right + bottom + left > 0) {
        // Outside a round frame the page shows: here the frame's colour goes to the edge of the picture.
        ctx.fillStyle = cs[`border${top ? 'Top' : bottom ? 'Bottom' : left ? 'Left' : 'Right'}Color`];
        ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); round(x, y, w, h, inner); ctx.fill('evenodd');
      }
      ctx.beginPath(); round(x, y, w, h, inner); ctx.clip();
      for (const s of shadows(cs.boxShadow)) {
        if (!s.inset) continue;
        // The shadow of everything around the inside, thrown in from so far away that the thing itself isn't in the picture.
        const edge = (r.w + r.h) / 2, far = r.w + 2 * edge, k = s.spread;
        Object.assign(ctx, { fillStyle: '#000', shadowColor: s.colour, shadowBlur: s.blur * scale, shadowOffsetX: (s.x + far) * scale, shadowOffsetY: s.y * scale });
        ctx.beginPath();
        ctx.rect(x - far - edge, y - edge, w + 2 * edge, h + 2 * edge);
        round(x - far + k, y + k, Math.max(0, w - 2 * k), Math.max(0, h - 2 * k), Math.max(0, inner - k));
        ctx.fill('evenodd');
      }
      ctx.restore();
    },
    moved(el, to, paint) {
      if (!seen(el)) return;
      const r = place(el.getBoundingClientRect()), z = to(r);
      ctx.save();
      ctx.translate(z.x - r.x, z.y - r.y);
      paint();
      ctx.restore();
    },
    svg(el) {
      const svg = el?.querySelector('svg');
      if (!svg || !seen(el)) return;
      const r = place(el.getBoundingClientRect()), key = `${svg.childElementCount} ${r.w} ${r.h}`;
      let had = svgs.get(el);
      if (had?.key !== key) {
        const copy = svg.cloneNode(true), img = new Image();
        copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        copy.setAttribute('width', r.w); copy.setAttribute('height', r.h);
        img.onload = () => { had.ready = true; dirty = true; };
        svgs.set(el, had = { key, img, ready: false });
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(copy));
      }
      if (had.ready) ctx.drawImage(had.img, r.x, r.y, r.w, r.h);
    },
  };
  function round(x, y, w, h, r) { if (r && ctx.roundRect) ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); else ctx.rect(x, y, w, h); }

  /* The page's colour and its glows, as shared/ui/themes.css writes them. */
  function paintBack() {
    const cs = getComputedStyle(back), { width: w, height: h } = size;
    ctx.fillStyle = cs.backgroundColor;
    ctx.fillRect(0, 0, w, h);
    const glows = [...cs.backgroundImage.matchAll(/radial-gradient\(([\d.]+)% ([\d.]+)% at (-?[\d.]+)% (-?[\d.]+)%, (.+?) 0%, .+? ([\d.]+)%\)/g)];
    for (const [, rx, ry, x, y, colour, end] of glows.reverse()) {
      ctx.save();
      ctx.translate(x / 100 * w, y / 100 * h);
      ctx.scale(rx / 100 * w, ry / 100 * h);
      // The colour fades to nothing without passing through grey.
      const steps = 8, fade = ctx.createRadialGradient(0, 0, 0, 0, 0, end / 100);
      for (let i = 0; i <= steps; i++) fade.addColorStop(i / steps, `color-mix(in srgb, ${colour} ${100 - 100 * i / steps}%, transparent)`);
      ctx.fillStyle = fade;
      ctx.fillRect(-100, -100, 200, 200);
      ctx.restore();
    }
  }

  // --- the graphics chip ---
  function texture(unit) {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    return unit;
  }
  function fill(unit, source) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  }
  function setSize() {
    const s = stage();
    if (s.width === size.width && s.height === size.height) return;
    size = { width: s.width, height: s.height };
    // The file's size stays for the whole recording; a window made bigger or smaller fills it again.
    stillCanvas.width = canvas.width; stillCanvas.height = canvas.height;
    dirty = true;
  }
  function readLook() {
    const cs = getComputedStyle(video), [cut, corner] = (getComputedStyle(shape).clipPath.match(/inset\((.*)\)/)?.[1] || '0px').split('round');
    const side = cut.trim().split(/\s+/).map(parseFloat);
    const [t = 0, r = t, b = t, l = r] = side;
    gl.uniform4f(at.inset, t, r, b, l);
    gl.uniform1f(at.radius, parseFloat(corner) || 0);
    const list = filterMatrices(cs.filter);
    gl.uniform1i(at.filters, list.length);
    if (list.length) gl.uniformMatrix4fv(at.colour, false, list.flat());
    const body = getComputedStyle(document.body);
    at.opacity = Number(cs.opacity);
    gl.uniform1f(at.noise, document.body.classList.contains('cam-noise-on') ? Number(body.getPropertyValue('--cam-noise')) || 0 : 0);
    gl.uniform1f(at.lines, body.getPropertyValue('--crt-scanline').includes('repeating') ? 0.15 : 0);
  }

  function keep(when) {
    const one = kept = { at: when, slot, over: null };
    createImageBitmap(canvases.over, { premultiplyAlpha: 'premultiply' }).then((copy) => { if (kept === one) one.over = copy; else copy.close(); }, () => { if (kept === one) kept = null; });
  }
  function forget() { kept?.over?.close(); kept = null; }

  return {
    get canvas() { return canvas; },
    open(longest = 1920) {
      canvas = document.createElement('canvas');
      const s = stage(), fit = Math.min(longest / Math.max(s.width, s.height), 1080 / Math.min(s.width, s.height), Math.max(1, devicePixelRatio || 1));
      // Whole blocks of 16 where it can: some encoders on phones want them.
      canvas.width = Math.max(16, Math.round(s.width * fit / 16) * 16);
      canvas.height = Math.max(16, Math.round(s.height * fit / 2) * 2);
      size = { width: 0, height: 0 };
      gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false });
      if (!gl) throw new Error('no WebGL');
      const program = gl.createProgram();
      for (const [kind, code] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
        const shader = gl.createShader(kind);
        gl.shaderSource(shader, code); gl.compileShader(shader); gl.attachShader(program, shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`picture: ${gl.getProgramInfoLog(program)}`);
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const p = gl.getAttribLocation(program, 'p');
      gl.enableVertexAttribArray(p);
      gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      at = {}; tex = {};
      for (const n of ['size', 'cover', 'inset', 'radius', 'colour', 'filters', 'shown', 'noise', 'seed', 'lines']) at[n] = gl.getUniformLocation(program, n);
      ['back', 'cam', 'under', 'still', 'over'].forEach((n, i) => { tex[n] = texture(i); gl.uniform1i(at[n] = gl.getUniformLocation(program, n), i); });
      tex.cams = [tex.cam, texture(5)];
      gl.viewport(0, 0, canvas.width, canvas.height);
      dirty = true; lastVideo = -1; lookAt = -1000; slot = 0; drawn = false; forget();
      return { width: canvas.width, height: canvas.height };
    },
    changed(ms = 0) { dirty = true; if (ms) fadesUntil = Math.max(fadesUntil, performance.now() + ms); },
    draw(nowMs, when = null) {
      if (!gl || gl.isContextLost()) return null;
      const later = when !== null && drawn && canvases.over?.width && 'createImageBitmap' in window;
      if (later && kept && !kept.over) return null;
      setSize();
      if (fadesUntil && nowMs >= fadesUntil) { fadesUntil = 0; dirty = true; }   // how it ended
      if (nowMs - lookAt > 500) { lookAt = nowMs; readLook(); }   // Camera picture can be changed while it records
      if (dirty || fadesUntil) {
        const whole = dirty;
        dirty = false;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        scale = canvas.width / size.width;
        const tall = canvas.height / size.height;
        if (whole) {
          ctx.setTransform(scale, 0, 0, tall, 0, 0);
          paintBack();
          fill(tex.back, stillCanvas);
          ctx.setTransform(1, 0, 0, 1, 0, 0);
        }
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.setTransform(scale, 0, 0, tall, 0, 0);
        still(pen);
        fill(tex.still, stillCanvas);
      }
      const live = video.srcObject && video.readyState >= 2 && video.videoWidth;
      if (live && video.currentTime !== lastVideo) { lastVideo = video.currentTime; slot = 1 - slot; fill(tex.cams[slot], video); }
      const now = later ? kept : { at: when, slot, over: canvases.over };
      if (later) keep(when);
      if (!now) return null;
      gl.uniform1i(at.cam, tex.cams[now.slot]);
      if (canvases.under?.width) fill(tex.under, canvases.under);
      if (now.over?.width) fill(tex.over, now.over);
      if (later) now.over.close();
      if (live) {
        const fit = Math.max(size.width / video.videoWidth, size.height / video.videoHeight);
        gl.uniform2f(at.cover, size.width / fit / video.videoWidth, size.height / fit / video.videoHeight);
      }
      gl.uniform2f(at.size, size.width, size.height);
      gl.uniform1f(at.shown, live ? at.opacity : 0);
      gl.uniform1f(at.seed, Math.random() * 10);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      drawn = true;
      return now.at ?? 0;
    },
    close() {
      forget();
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
      gl = canvas = null;
      stillCanvas.width = stillCanvas.height = 0;
      svgs.clear();
    },
  };
}
