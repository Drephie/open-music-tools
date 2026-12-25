/* shared/ui/song-wait.js: the wait while a song is read. The song's own wave is the
 * progress bar: its bars light up from left to right as far as the tool really is,
 * drawn the way each theme draws things. Under it, what is happening and how far.
 * Its looks are in song-wait.css (load it too); it makes its own HTML in `host`.
 *
 *   const wait = createSongWait(host, { tool })   host class "big": the page-wide wave.
 *                            tool: () => the tool's name, and the browser tab says how
 *                            far it is while it is hidden (waitTitle in page.js)
 *   wait.say(text, note)     what is happening, and a smaller line under it. A
 *                            function (() => t('key')) is asked again by redraw()
 *   wait.progress(p, label)  0..1 (it may start again for a new step), or null: not
 *                            known, the bars breathe. label: instead of the percentage
 *                            ('0:12 / 3:40'); '' shows none
 *   wait.sound(buffer)       the song's shape grows in; null: low, even bars again
 *   wait.live(on)            what is heard is written as it comes: level(0..1) gives the
 *   wait.level(v)            bar that progress has reached its height
 *   wait.reading(buffer, { download, why, listening, then })  -> { onStage, onProgress }
 *                            for readSongSound (song-reader.js)
 *   wait.redraw()            after a change of theme or language
 *
 *   For a wave that moves (the Vocal Splitter's, the Key & Speed Changer's):
 *   themeBars(theme, W)              { n, step, w }: how many bars, how far apart, how wide
 *   themeBar(g, theme, x, y, w, h)   one bar in the theme's shape, in the fillStyle set
 *   themeRest(el)                    [colour, how much of it shows] of what isn't done yet; el: in .song-wait
 *   themeBlocks(g, theme, W, H)      at the end: cuts it into blocks, in the themes that are screens
 *
 * It costs next to nothing while a song is read: both pictures are drawn once, then
 * only the bar that lights up is copied. What moves by itself is CSS opacity.
 */
import { waitTitle } from './page.js';

const SHAPE = 360;
// The width of a bar and of the air after it, at the small size.
const LOOKS = { liquid: [3, 3], pink: [6, 4], bw: [3, 2], retro: [6, 2], y2k: [6, 3], rouge: [6, 3], snap: [7, 2], christmas: [5, 5] };
const words = (x) => (typeof x === 'function' ? x() : x) || '';

export function themeBars(theme, W) {
  const [b, a] = LOOKS[theme] || LOOKS.liquid, k = W > 560 ? 1.3 : 1, n = Math.max(24, Math.min(130, Math.floor(W / ((b + a) * k))));
  return { n, step: W / n, w: Math.max(2, W / n * b / (b + a)) };
}
export function themeBar(g, theme, x, y, w, h) {
  if (theme === 'bw' || theme === 'snap' || theme === 'retro' || theme === 'y2k') { g.fillRect(x, y, w, h); return; }
  g.beginPath();
  if (theme === 'rouge') { const cut = Math.min(w * 1.1, h / 2); g.moveTo(x, y + cut); g.lineTo(x + w, y); g.lineTo(x + w, y + h - cut); g.lineTo(x, y + h); g.closePath(); }
  else g.roundRect(x, y, w, h, Math.min(w, h) / 2);
  g.fill();
}
export function themeRest(el) {
  const css = getComputedStyle(el);
  return [css.getPropertyValue('--wave-rest-1').trim(), Number(css.getPropertyValue('--wave-faint')) || 1];
}
export function themeBlocks(g, theme, W, H) {
  if (theme === 'retro' || theme === 'y2k') for (let y = theme === 'retro' ? 4 : 3, cell = y + 2; y < H; y += cell) g.clearRect(0, y, W, 2);
}

// How loud the song is, in SHAPE steps. It looks at some of the samples: enough to draw.
function shapeOf(buffer) {
  const data = buffer.getChannelData(0), out = new Float32Array(SHAPE), span = data.length / SHAPE, step = Math.max(1, Math.floor(span / 900));
  let most = 0;
  for (let i = 0; i < SHAPE; i++) {
    let sum = 0, n = 0;
    for (let j = Math.floor(i * span), end = Math.min(data.length, (i + 1) * span); j < end; j += step) { sum += data[j] * data[j]; n++; }
    out[i] = Math.sqrt(sum / Math.max(1, n));
    most = Math.max(most, out[i]);
  }
  return out.map((v) => (most ? (v / most) ** 1.25 : 0));
}

export function createSongWait(host, { tool = null } = {}) {
  host.classList.add('song-wait');
  host.innerHTML = `<div class="wait-wave" role="progressbar" aria-valuemin="0" aria-valuemax="100"><canvas aria-hidden="true"></canvas><i class="wait-next"></i></div>
    <p class="wait-line"><span class="wait-doing" role="status"></span><span class="wait-num" aria-hidden="true"></span></p><p class="wait-note" role="status"></p>`;
  const box = host.firstElementChild, canvas = box.firstElementChild, next = box.lastElementChild, g = canvas.getContext('2d');
  const doing = host.querySelector('.wait-doing'), num = host.querySelector('.wait-num'), note = host.querySelector('.wait-note');
  const pics = [document.createElement('canvas'), document.createElement('canvas')]; // the whole wave, dark and lit
  let shape = null, heard = null, at = 0, lit = -1, said = ['', ''], look = null, grow = false;

  function measure() {
    const W = box.clientWidth, H = box.clientHeight;
    if (!W || !H) return null;
    const theme = document.body.dataset.theme, css = getComputedStyle(host), c = (v) => css.getPropertyValue(v).trim();
    const k = host.classList.contains('big') ? (W > 700 ? 1.8 : 1.4) : W > 560 ? 1.15 : 1, [b, a] = LOOKS[theme] || LOOKS.liquid;
    const bar = Math.round(b * k), gap = Math.round(a * k), n = Math.max(2, Math.floor((W + gap) / (bar + gap)));
    const colours = [1, 2, 3].map((i) => [c(`--wave-rest-${i}`), c(`--wave-lit-${i}`)]);
    return { W, H, d: Math.min(3, devicePixelRatio || 1), k, theme, bar, gap, n, step: (W - bar) / (n - 1), colours, faint: Number(c('--wave-faint')) || 1 };
  }
  const height = (i) => {
    if (heard) return heard[i] || 0;
    if (!shape) return 0;
    let v = 0;
    for (let j = Math.floor(i / look.n * SHAPE), end = Math.max(j + 1, Math.floor((i + 1) / look.n * SHAPE)); j < end; j++) v = Math.max(v, shape[j]);
    return v;
  };
  // One bar, the way the theme draws things. on: 0 or 1. Gives where it starts and how tall it is.
  function drawBar(p, i, v, on) {
    const { W, H, d, k, theme, bar, step, colours, faint } = look, px = (y) => Math.round(y * d) / d, x = px(i * step), mid = H / 2;
    const one = colours[0][on], two = colours[1][on];
    let h = Math.max(bar, v * H);
    p.fillStyle = one; p.globalAlpha = on ? 1 : faint;
    if (theme === 'bw') { // ink, or only a line
      h = px(h); p.fillRect(on ? x : x + (bar - 1) / 2, px(mid - h / 2), on ? bar : 1, h);
    } else if (theme === 'retro' || theme === 'y2k') { // blocks on a screen
      const cell = Math.round((theme === 'retro' ? 4 : 3) * k), air = Math.round(2 * k), most = Math.floor(H / 2 / (cell + air)), rows = Math.max(1, Math.min(most, Math.round(h / 2 / (cell + air))));
      for (let r = -rows; r < rows; r++) {
        if (theme === 'y2k') p.fillStyle = Math.abs(r + 0.5) / most > 0.6 ? two : one;
        p.fillRect(x, px(mid + r * (cell + air) + air / 2), bar, cell);
      }
      h = rows * 2 * (cell + air) - air;
    } else if (theme === 'rouge') { // blades
      const cut = bar * 1.1, y = mid - Math.max(h, cut * 2) / 2; h = Math.max(h, cut * 2);
      p.beginPath(); p.moveTo(x, y + cut); p.lineTo(x + bar, y); p.lineTo(x + bar, y + h - cut); p.lineTo(x, y + h); p.closePath(); p.fill();
      if (on) { p.globalAlpha = 0.5; p.fillStyle = two; p.fillRect(x + bar - 1, y + 1, 1, h - cut - 1); }
    } else if (theme === 'snap') { // stripes: the louder, the more of them
      for (let q = 2; q >= 0; q--) if (!q || h > H * q / 3) { const tall = px(Math.min(h, H * (q + 1) / 3)); p.fillStyle = colours[q][on]; p.fillRect(x, px(mid - tall / 2), bar, tall); }
    } else if (theme === 'christmas') { // candles, lit one after the other
      const room = 14 * k, tall = Math.max(bar, v * (H - room)), y = H - tall;
      p.beginPath(); p.roundRect(x, y, bar, tall, [bar / 3, bar / 3, 0, 0]); p.fill();
      if (on) {
        const fx = x + bar / 2, fy = y - 5 * k;
        p.fillStyle = two; p.beginPath(); p.moveTo(fx, fy - 6 * k);
        p.bezierCurveTo(fx + 3.4 * k, fy - k, fx + 2.8 * k, fy + 3.4 * k, fx, fy + 3.4 * k);
        p.bezierCurveTo(fx - 2.8 * k, fy + 3.4 * k, fx - 3.4 * k, fy - k, fx, fy - 6 * k); p.fill();
      }
      return [x, y, tall];
    } else { // rounded bars; the glass ones go from blue to ice along the song
      if (on && theme === 'liquid') { const ice = p.createLinearGradient(0, 0, W, 0); ice.addColorStop(0, one); ice.addColorStop(1, two); p.fillStyle = ice; }
      p.beginPath(); p.roundRect(x, mid - h / 2, bar, h, bar / 2); p.fill();
    }
    return [x, mid - h / 2, h];
  }
  function sized(c) { c.width = Math.round(look.W * look.d); c.height = Math.round(look.H * look.d); const p = c.getContext('2d'); p.setTransform(look.d, 0, 0, look.d, 0, 0); return p; }
  function draw() {
    look = measure();
    if (!look) return;
    pics.forEach((pic, on) => { const p = sized(pic); for (let i = 0; i < look.n; i++) drawBar(p, i, height(i), on); });
    if (look.theme === 'y2k' || look.theme === 'christmas') { // the lit ones shine: a small copy, made big again, under them
      const small = document.createElement('canvas'), p = pics[1].getContext('2d');
      small.width = Math.ceil(look.W / 5); small.height = Math.ceil(look.H / 5);
      const s = small.getContext('2d'); s.imageSmoothingQuality = 'high'; s.drawImage(pics[1], 0, 0, small.width, small.height);
      p.globalCompositeOperation = 'destination-over'; p.globalAlpha = 0.55; p.imageSmoothingQuality = 'high'; p.drawImage(small, 0, 0, look.W, look.H);
    }
    sized(canvas); lit = -1;
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(pics[0], 0, 0);
    if (heard) heard.forEach((v, i) => { if (i < look.n) copy(pics[1], i); }); // turned, or another theme: what was heard stays lit
    light();
    if (grow) { grow = false; box.classList.remove('grows'); void box.offsetWidth; box.classList.add('grows'); }
  }
  const front = () => Math.min(look.n - 1, Math.floor((at || 0) * look.n) - 1);
  function copy(pic, i) { // the column of one bar, with half the air on each side
    const { step, gap, d } = look, x = Math.max(0, Math.round((i * step - gap / 2) * d)), w = Math.min(canvas.width, Math.round(((i + 1) * step - gap / 2) * d)) - x;
    if (w > 0) { g.clearRect(x, 0, w, canvas.height); g.drawImage(pic, x, 0, w, canvas.height, x, 0, w, canvas.height); }
  }
  function light() {
    if (!look) return;
    const to = front();
    if (to < lit) { g.clearRect(0, 0, canvas.width, canvas.height); g.drawImage(pics[0], 0, 0); lit = -1; }
    if (to === lit && lit >= 0) return;
    if (!heard) while (lit < to) copy(pics[1], ++lit);
    lit = to;
    // The bar being worked on, blinking until it is done.
    const i = to + 1, on = at !== null && i < look.n;
    next.hidden = !on;
    if (on && !heard) { const [x, y, h] = [i * look.step, ...where(i)]; next.style.cssText = `width:${look.bar}px;height:${h}px;transform:translate(${x}px,${y}px)`; }
  }
  function where(i) {
    const { H, k, bar, theme } = look, v = height(i);
    if (theme === 'retro') return [0, H]; // the screen's cursor
    if (theme === 'christmas') { const tall = Math.max(bar, v * (H - 14 * k)); return [H - tall, tall]; }
    const h = Math.max(bar, v * H);
    return [(H - h) / 2, h];
  }
  const wait = {
    say(text, more = '') {
      said = [text, more];
      if (doing.textContent !== words(text)) { doing.textContent = words(text); box.setAttribute('aria-label', words(text)); }
      if (note.textContent !== words(more)) note.textContent = words(more);
    },
    progress(p, label = null) {
      const n = p === null ? 0 : Math.floor(Math.min(1, Math.max(0, p)) * 100);
      at = p;
      box.classList.toggle('waiting', p === null);
      if (p === null) box.removeAttribute('aria-valuenow'); else box.setAttribute('aria-valuenow', n);
      if (label !== null) num.innerHTML = label.replace('%', '<small>%</small>'); else if (p === null) num.textContent = ''; else num.innerHTML = `${n}<small>%</small>`;
      if (tool) waitTitle(label ?? (p === null ? '' : `${n}%`), tool());
      light();
    },
    sound(buffer) {
      heard = null; shape = buffer ? shapeOf(buffer) : null; grow = !!shape;
      draw();
    },
    live(on) { heard = on ? [] : null; shape = null; draw(); },
    level(v) {
      if (!heard || !look) return;
      const i = Math.min(look.n - 1, front() + 1);
      if (v <= (heard[i] || 0)) return;
      heard[i] = Math.min(1, v);
      const { step, gap, d } = look, x = Math.max(0, Math.round((i * step - gap / 2) * d));
      g.clearRect(x, 0, Math.round(step * d), canvas.height);
      g.setTransform(d, 0, 0, d, 0, 0); drawBar(g, i, heard[i], 1); g.setTransform(1, 0, 0, 1, 0, 0);
    },
    reading(buffer, { download, why, listening, then = '' }) {
      let stage = '';
      return {
        // Fetching the tools fills the low bars; the song's shape comes when it is really being heard.
        onStage(s) { stage = s; if (s === 'download') { if (shape) wait.sound(null); wait.say(download, why); } else wait.say(listening, then); wait.progress(0); },
        onProgress(p) { if (stage === 'listening' && !shape) wait.sound(buffer); wait.progress(p); },
      };
    },
    redraw() { wait.say(...said); draw(); },
  };
  new ResizeObserver(() => { const now = measure(); if (now && (!look || now.W !== look.W || now.H !== look.H)) draw(); }).observe(box);
  return wait;
}
