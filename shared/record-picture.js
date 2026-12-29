/* shared/record-picture.js: draws what a camera tool shows into one picture, for its
 * recording (shared/recorder.js): the camera with the theme's colours, the tool's own
 * canvases, the theme's frame and the whole interface: the name, the buttons, the running
 * time, the credit (Drephie, 2026-12-29). Windows (Settings, …) are left out.
 *
 *   const picture = createPicture({ video, canvases, still, stage, toStage, shape })
 *     video        the camera's <video>, mirrored, filling the stage (object-fit: cover),
 *                  with its look in the CSS filter and opacity
 *     canvases     { under, over }  canvases as big as the stage: under the words, or over
 *                  them (the hands). Either may be missing
 *     still(pen)   draws the interface. pen.all(el) copies an element and everything in it as it
 *                  looks now: backgrounds, edges, shadows, icons, words. pen.frame(el) the
 *                  theme's frame, pen.svg(el) a drawing in it. Each element is drawn once and kept
 *                  as a picture (KEPT), drawn again by itself when a word, a class or a pressed
 *                  button in it changes: so give what changes often on its own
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
 *   picture.changed(ms = 0)  the theme, the language or the layout changed: all of it is drawn
 *                            again, now and when it has settled (after ms, at least 300)
 *   picture.fading(ms = 0)   something changed place or fades for the next ms (only the see-through
 *                            of an element given to pen.all is followed, not of one inside it)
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
 * KEPT: drawing the whole interface takes 7 ms on an M1 Pro, some 30 on a phone. Done at each
 * change it took a third of the hand tracking's pictures; putting ready pictures together does not.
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
  const stillCanvas = document.createElement('canvas'), stillCtx = stillCanvas.getContext('2d');
  let ctx = stillCtx;      // what is drawn on now: the picture itself, or an element's own
  const kepts = new Map();  // an element of the interface: { canvas, x, y, w, h, html, old }
  const svgs = new Map();   // an element's drawing, as a picture: { key, img }
  const tiles = new Map();  // a background's own picture (the grain of the glass), by its address
  const eye = new MutationObserver((changes) => {
    for (const [el, one] of kepts) {
      const mine = changes.filter((c) => el.contains(c.target));
      if (!mine.length || one.html === el.outerHTML) continue;   // the same words written again
      one.old = dirty = true;
      if (mine.some((c) => c.type === 'attributes')) { one.settles = true; settleAt = performance.now() + 300; }
    }
  });
  let settleAt = 0, settleAll = false;   // buttons change colour over a fifth of a second: drawn again when they have
  function forgetAll() { for (const one of kepts.values()) one.old = true; dirty = true; }
  let gl = null, at = {}, tex = {}, scale = 1, size = { width: 0, height: 0 }, fadesUntil = 0, newBack = true, dirty = true, lastVideo = -1, lookAt = 0;
  let slot = 0, drawn = false, kept = null;   // kept: the moment to draw next, { at, slot, over }

  // --- copying the page's own elements ---
  function place(r) {
    const a = toStage(r.left, r.top), z = toStage(r.right, r.bottom);
    return { x: Math.min(a.x, z.x), y: Math.min(a.y, z.y), w: Math.abs(z.x - a.x), h: Math.abs(z.y - a.y) };
  }
  function seen(el) {
    if (!el || el.hidden || !el.getClientRects().length) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && !cs.clip.startsWith('rect');   // rect: words for screen readers only
  }
  /* The words of a text that stands on more than one line, line by line. */
  function linesOf(node, range) {
    const lines = [];
    for (const word of node.data.matchAll(/\S+/g)) {
      range.setStart(node, word.index); range.setEnd(node, word.index + word[0].length);
      const r = place(range.getClientRects()[0] || range.getBoundingClientRect()), last = lines.at(-1);
      if (last && Math.abs(last.r.y - r.y) < r.h / 2) last.words += ' ' + word[0]; else lines.push({ r, words: word[0] });
    }
    return lines;
  }
  const spaced = 'letterSpacing' in ctx;   // older Safari: letter by letter
  function write(s, x, y, gap) {
    if (spaced || !gap) { ctx.fillText(s, x, y); return; }
    for (const letter of s) { ctx.fillText(letter, x, y); x += ctx.measureText(letter).width + gap; }
  }
  const pen = {
    frame(el) {
      const cs = el && getComputedStyle(el);
      if (seen(el) && (cs.boxShadow !== 'none' || cs.borderStyle !== 'none')) keptAs(el, 0, () => frame(el, cs));
    },
    all(root) {
      if (!seen(root)) return;
      const cs = getComputedStyle(root);
      stillCtx.globalAlpha = cs.animationName === 'none' ? Number(cs.opacity) : 1;   // a blinking button: as when it's lit
      if (stillCtx.globalAlpha) keptAs(root, 64, () => all(root));
      stillCtx.globalAlpha = 1;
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
  /* An element's own picture, with `pad` around it for its shadows: drawn when it is new, old or of another size. */
  function keptAs(el, pad, draw) {
    const r = place(el.getBoundingClientRect()), tall = canvas.height / size.height;
    let one = kepts.get(el);
    if (!one) {
      kepts.set(el, one = { canvas: document.createElement('canvas'), old: true });
      if (pad) eye.observe(el, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'hidden', 'aria-pressed'] });
    }
    if (one.old || Math.abs(one.w - r.w) > 0.1 || Math.abs(one.h - r.h) > 0.1) {
      const left = Math.floor((r.x - pad) * scale), top = Math.floor((r.y - pad) * tall);
      Object.assign(one, { old: false, x: r.x * scale - left, y: r.y * tall - top, w: r.w, h: r.h, html: pad ? el.outerHTML : '' });
      one.canvas.width = Math.ceil((r.w + 2 * pad) * scale) + 1; one.canvas.height = Math.ceil((r.h + 2 * pad) * tall) + 1;
      ctx = one.canvas.getContext('2d');
      ctx.setTransform(scale, 0, 0, tall, -left, -top);
      draw();
      ctx = stillCtx;
    }
    stillCtx.save();
    stillCtx.setTransform(1, 0, 0, 1, 0, 0);
    stillCtx.drawImage(one.canvas, Math.round(r.x * scale - one.x), Math.round(r.y * tall - one.y));
    stillCtx.restore();
  }
  function text(el) {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), range = document.createRange();
    while (walk.nextNode()) {
      const node = walk.currentNode;
      if (!node.data.trim() || !seen(node.parentElement)) continue;
      range.selectNodeContents(node);
      const rects = range.getClientRects();
      if (!rects.length) continue;
      const cs = getComputedStyle(node.parentElement), gap = parseFloat(cs.letterSpacing) || 0;
      const lines = rects.length > 1 ? linesOf(node, range) : [{ r: place(rects[0]), words: node.data.replace(/\s+/g, ' ').replace(node.previousSibling ? /^$/ : /^ /, '') }];
      ctx.save();
      ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      if (spaced) ctx.letterSpacing = `${gap}px`;
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = cs.color;
      for (const { r, words } of lines) {
        const said = cs.textTransform === 'uppercase' ? words.toUpperCase() : cs.textTransform === 'lowercase' ? words.toLowerCase() : words;
        const m = ctx.measureText(said), up = m.fontBoundingBoxAscent, y = r.y + (r.h - up - m.fontBoundingBoxDescent) / 2 + up;
        for (const s of shadows(cs.textShadow).reverse()) {
          Object.assign(ctx, { shadowColor: s.colour, shadowBlur: s.blur * scale, shadowOffsetX: s.x * scale, shadowOffsetY: s.y * scale });
          write(said, r.x, y, gap);
        }
        ctx.shadowColor = 'transparent';
        write(said, r.x, y, gap);
      }
      ctx.restore();
    }
  }
  function frame(el, cs) {
    const r = place(el.getBoundingClientRect()), wide = (side) => parseFloat(cs[`border${side}Width`]) || 0;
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
  }
  function all(root) {
    const visit = (el, above) => {
      if (!seen(el)) return;
      const cs = getComputedStyle(el), alpha = el === root ? 1 : above * Number(cs.opacity);   // the root's own: when it is put in the picture
      if (!alpha) return;
      ctx.globalAlpha = alpha;
      if (el instanceof SVGElement) { icon(el, cs); return; }
      const r = place(el.getBoundingClientRect());
      panel(r, cs);
      pseudo(el, r, cs, '::before'); pseudo(el, r, cs, '::after');
      for (const child of el.children) visit(child, alpha);
    };
    ctx.save();
    visit(root, 1);
    ctx.restore();
    text(root);
  }
  const clear = (colour) => !colour || colour === 'transparent' || /^rgba\(.*, 0\)$|\/ 0\)$/.test(colour);
  const parts = (css) => css.split(/,(?![^(]*\))/).map((s) => s.trim());
  // Commas outside every bracket: "linear-gradient(1deg, rgb(1, 2, 3)), none" is two layers.
  function layers(css) {
    const out = [];
    let depth = 0, from = 0;
    for (let i = 0; i <= css.length; i++) {
      if (css[i] === '(') depth++; else if (css[i] === ')') depth--;
      if (i === css.length || (css[i] === ',' && !depth)) { out.push(css.slice(from, i).trim()); from = i + 1; }
    }
    return out;
  }
  function stops(fade, list) {
    const at = list.map((s) => s.match(/^(.*?)(?:\s+(-?[\d.]+)%)?$/)).map((m) => ({ colour: m[1], at: m[2] === undefined ? null : m[2] / 100 }));
    at[0].at ??= 0; at.at(-1).at ??= 1;
    for (let i = 1, last = 0; i < at.length; i++) {
      if (at[i].at === null) continue;
      for (let k = last + 1; k < i; k++) at[k].at = at[last].at + (at[i].at - at[last].at) * (k - last) / (i - last);
      last = i;
    }
    for (const s of at) fade.addColorStop(Math.min(1, Math.max(0, s.at)), s.colour);
    return fade;
  }
  /* One layer of a background as something to fill with, or null: a gradient, or a small picture repeated. */
  function paint(layer, r, tile) {
    const [, kind, inside] = layer.match(/^(linear-gradient|conic-gradient|url)\((.*)\)$/s) || [];
    if (!kind) return null;
    if (kind === 'url') {
      const src = inside.replace(/^"|"$/g, '');
      if (!src.startsWith('data:')) return null;
      if (!tiles.has(src)) {
        const img = new Image();
        img.onload = forgetAll;
        img.src = src;
        tiles.set(src, img);
      }
      const img = tiles.get(src);
      if (!img.complete || !img.naturalWidth) return null;
      const pattern = ctx.createPattern(img, 'repeat'), k = (parseFloat(tile) || img.naturalWidth) / img.naturalWidth;
      pattern.setTransform(new DOMMatrix([k, 0, 0, k, r.x, r.y]));
      return pattern;
    }
    const list = layers(inside), way = list[0].match(/^(?:from )?(-?[\d.]+)deg$/);
    if (way) list.shift();
    if (kind === 'conic-gradient') return ctx.createConicGradient ? stops(ctx.createConicGradient(((way ? Number(way[1]) : 0) - 90) * Math.PI / 180, r.x + r.w / 2, r.y + r.h / 2), list) : null;
    const turn = (way ? Number(way[1]) : 180) * Math.PI / 180, sin = Math.sin(turn), cos = Math.cos(turn);
    const half = (Math.abs(r.w * sin) + Math.abs(r.h * cos)) / 2, x = r.x + r.w / 2, y = r.y + r.h / 2;
    return stops(ctx.createLinearGradient(x - sin * half, y + cos * half, x + sin * half, y - cos * half), list);
  }
  /* A box as CSS draws it: the shadow outside, the background, the shadow inside, the edge. */
  function panel(r, cs) {
    const radius = corners(cs, r);
    const wide = cs.borderTopStyle === 'none' ? 0 : parseFloat(cs.borderTopWidth) || 0, cast = shadows(cs.boxShadow).reverse();
    const inner = tighter(radius, r, wide), far = r.w + r.h + 400;
    for (const s of cast) {
      if (s.inset || clear(s.colour)) continue;
      ctx.save();
      // Only outside the box: glass shows what is behind it.
      ctx.beginPath(); ctx.rect(r.x - 200, r.y - 200, r.w + 400, r.h + 400); round(r.x, r.y, r.w, r.h, radius); ctx.clip('evenodd');
      Object.assign(ctx, { fillStyle: '#000', shadowColor: s.colour, shadowBlur: s.blur * scale, shadowOffsetX: (s.x + far) * scale, shadowOffsetY: s.y * scale });
      ctx.beginPath(); round(r.x - far - s.spread, r.y - s.spread, r.w + 2 * s.spread, r.h + 2 * s.spread, radius.map((one) => one && one + s.spread)); ctx.fill();
      ctx.restore();
    }
    const fillAll = (style) => { ctx.fillStyle = style; ctx.beginPath(); round(r.x, r.y, r.w, r.h, radius); ctx.fill(); };
    if (!clear(cs.backgroundColor)) fillAll(cs.backgroundColor);
    if (cs.backgroundImage !== 'none') {
      const sizes = parts(cs.backgroundSize), all = layers(cs.backgroundImage);
      for (let i = all.length - 1; i >= 0; i--) { const style = paint(all[i], r, sizes[i % sizes.length]); if (style) fillAll(style); }
    }
    for (const s of cast) {
      if (!s.inset || clear(s.colour)) continue;
      const x = r.x + wide, y = r.y + wide, w = r.w - 2 * wide, h = r.h - 2 * wide, k = s.spread;
      ctx.save();
      ctx.beginPath(); round(x, y, w, h, inner); ctx.clip();
      Object.assign(ctx, { fillStyle: '#000', shadowColor: s.colour, shadowBlur: s.blur * scale, shadowOffsetX: (s.x + far) * scale, shadowOffsetY: s.y * scale });
      ctx.beginPath(); ctx.rect(x - far - 100, y - 100, w + 200, h + 200);
      round(x - far + k, y + k, Math.max(0, w - 2 * k), Math.max(0, h - 2 * k), inner.map((one) => one - k)); ctx.fill('evenodd');
      ctx.restore();
    }
    if (wide && !clear(cs.borderTopColor)) ring(r, wide, radius, cs.borderTopColor);
  }
  function ring(r, wide, radius, style) {
    ctx.fillStyle = style;
    ctx.beginPath(); round(r.x, r.y, r.w, r.h, radius);
    round(r.x + wide, r.y + wide, r.w - 2 * wide, r.h - 2 * wide, tighter(radius, r, wide)); ctx.fill('evenodd');
  }
  /* What CSS adds to an element: the bright edge of the glass, or a dot in front of its words. */
  function pseudo(el, r, own, which) {
    const cs = getComputedStyle(el, which);
    if (cs.content !== '""' || cs.display === 'none') return;
    if (cs.position === 'absolute' && cs.maskImage && cs.maskImage !== 'none') {
      const style = paint(layers(cs.backgroundImage)[0], r);
      if (style) ring(r, parseFloat(cs.paddingTop) || 1, corners(own, r), style);
    } else if (cs.position === 'static' && !clear(cs.backgroundColor) && el.firstChild) {
      const range = document.createRange(), w = parseFloat(cs.width), h = parseFloat(cs.height);
      range.selectNodeContents(el);
      const words = [...range.getClientRects()].map(place).reduce((a, b) => (b.w && b.x > a.x ? b : a), { x: r.x, w: 0 });
      if (w && h && words.w) panel({ x: words.x - parseFloat(cs.marginRight) - w, y: r.y + (r.h - h) / 2, w, h }, cs);
    }
  }
  function icon(svg, cs) {
    const r = place(svg.getBoundingClientRect()), key = `${cs.color} ${r.w} ${r.h} ${scale}`;
    let had = svgs.get(svg);
    if (had?.key !== key) {
      const copy = svg.cloneNode(true), img = new Image();
      copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      copy.setAttribute('width', r.w * scale); copy.setAttribute('height', r.h * scale);
      copy.style.color = cs.color;
      img.onload = () => { one.ready = true; forgetAll(); };
      const one = had = { key, img, ready: false };
      svgs.set(svg, one);
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(copy));
    }
    if (had.ready) ctx.drawImage(had.img, r.x, r.y, r.w, r.h);
  }
  /* r: one number, or four (Rouge's leaf: top left, top right, bottom right, bottom left). */
  function round(x, y, w, h, r) { if (ctx.roundRect) ctx.roundRect(x, y, w, h, [r].flat().map((one) => Math.max(0, Math.min(one, w / 2, h / 2)))); else ctx.rect(x, y, w, h); }
  const corners = (cs, r) => ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'].map((c) => cs[`border${c}Radius`]).map((c) => (c.endsWith('%') ? Math.min(r.w, r.h) * parseFloat(c) / 100 : parseFloat(c) || 0));
  const tighter = (radius, r, wide) => radius.map((one) => Math.max(0, Math.min(one, r.w / 2, r.h / 2) - wide));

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
    forgetAll();
    newBack = true;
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
      newBack = dirty = true; lastVideo = -1; lookAt = -1000; slot = 0; drawn = false; settleAt = 0; forget();
      return { width: canvas.width, height: canvas.height };
    },
    changed(ms = 0) { forgetAll(); newBack = settleAll = true; settleAt = performance.now() + Math.max(300, ms); },
    fading(ms = 0) { dirty = true; if (ms) fadesUntil = Math.max(fadesUntil, performance.now() + ms); },
    draw(nowMs, when = null) {
      if (!gl || gl.isContextLost()) return null;
      const later = when !== null && drawn && canvases.over?.width && 'createImageBitmap' in window;
      if (later && kept && !kept.over) return null;
      setSize();
      if (fadesUntil && nowMs >= fadesUntil) { fadesUntil = 0; dirty = true; }   // how it ended
      if (settleAt && nowMs >= settleAt) {
        settleAt = 0; dirty = true;
        for (const one of kepts.values()) if (one.settles || settleAll) { one.old = true; one.settles = false; }
        newBack ||= settleAll; settleAll = false;
      }
      if (nowMs - lookAt > 500) { lookAt = nowMs; readLook(); }   // Camera picture can be changed while it records
      if (dirty || fadesUntil) {
        dirty = false;
        scale = canvas.width / size.width;
        const tall = canvas.height / size.height;
        ctx.setTransform(scale, 0, 0, tall, 0, 0);
        if (newBack) { newBack = false; paintBack(); fill(tex.back, stillCanvas); }
        ctx.clearRect(0, 0, size.width, size.height);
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
      eye.disconnect(); kepts.clear();
      svgs.clear(); tiles.clear();
    },
  };
}
