/* chord-finder/snake.js: Chord Snake, the game on the Chord Finder's loading
 * screen: eat the three notes of a chord, in any order, then the next chord's.
 * It makes no sound itself (chord-finder.js plays what is eaten, unless a
 * video is being heard).
 *
 * The rules (pure, tested by tests/chord-finder.html and jsc):
 *   newGame({ cols, rows, random, notesOf }) -> game { cols, rows, snake: [[x, y], …]
 *     head first, foods: [{ x, y, note }], score (notes eaten), chords (complete
 *     ones), over }. notesOf(k) -> how many notes the k-th chord has (3).
 *     note: which of them it is.
 *   turn(game, dir)   'up' | 'down' | 'left' | 'right'; up to two turns wait for
 *     the next steps; turning straight back is ignored
 *   step(game) -> null, or { note, chord } when it ate (chord: that was the last
 *     one of its chord). Through a wall it comes out on the other side, as in
 *     Pac-Man (Drephie, 2026-12-18); only its own body ends the game.
 *   blocked(game) -> true when the next step would be a crash
 *   wander(game) -> the way a snake that plays by itself would go
 * The screen:
 *   createSnake(canvas, { best, area, chordAt, onEat({ note, chord, goal }), onChange(state) }) -> view
 *     chordAt(k) -> { name, notes: [name, …] } the k-th chord to collect
 *     state: { goal, got: [bool], score, chords, best, record, over, running, paused }
 *     view.demo() the snake plays by itself behind the start button; view.start()
 *     a new game, which waits for the first turn; view.stop(); view.pause(); view.resume(); view.turn(dir);
 *     view.redraw() (a new theme or language); view.running (also while paused);
 *     view.paused. Swipe anywhere in area (the canvas) to turn. The snake glides
 *     from square to square, and waits one moment before a crash, so a turn that
 *     comes just late still counts. It pauses when the page is hidden. Colours
 *     and letters come from the theme's CSS. With "reduce motion" nothing
 *     shakes, bursts or plays by itself.
 */
const STEP = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }, DIRS = Object.keys(STEP);
const WIDE = [19, 11], TALL = [13, 12], NARROW = 440; // the board's squares; below this width (px) the tall one

// A place past the edge is on the other side; the way from one place to another is
// the short one, which may go through a wall.
const wrap = (v, n) => ((v % n) + n) % n, way = (d, n) => wrap(d + n / 2, n) - n / 2;

export function newGame({ cols = WIDE[0], rows = WIDE[1], random = Math.random, notesOf = () => 3 } = {}) {
  const y = rows >> 1, x = cols >> 2;
  const game = { cols, rows, random, notesOf, snake: [[x, y], [x - 1, y], [x - 2, y]], dir: 'right', turns: [], foods: [], score: 0, chords: 0, over: false };
  placeFoods(game);
  return game;
}
// All the notes of the next chord, on free squares, not right in front of it.
function placeFoods(game) {
  const taken = new Set(game.snake.map(([x, y]) => y * game.cols + x)), [hx, hy] = game.snake[0];
  let free = [];
  for (let k = 0; k < game.cols * game.rows; k++) if (!taken.has(k)) free.push(k);
  const count = game.notesOf(game.chords), far = free.filter((k) => Math.abs(way(k % game.cols - hx, game.cols)) + Math.abs(way(Math.floor(k / game.cols) - hy, game.rows)) > 2);
  if (far.length >= count) free = far;
  if (!free.length) { game.over = true; return; }
  for (let note = 0; note < count && free.length; note++) {
    const [k] = free.splice(Math.min(free.length - 1, Math.floor(game.random() * free.length)), 1);
    game.foods.push({ x: k % game.cols, y: Math.floor(k / game.cols), note });
  }
}
export function turn(game, dir) {
  const last = game.turns[game.turns.length - 1] || game.dir;
  if (!STEP[dir] || dir === last || game.turns.length > 1) return;
  if (STEP[dir][0] + STEP[last][0] === 0 && STEP[dir][1] + STEP[last][1] === 0) return;
  game.turns.push(dir);
}
function ahead(game, dir) {
  const head = [wrap(game.snake[0][0] + STEP[dir][0], game.cols), wrap(game.snake[0][1] + STEP[dir][1], game.rows)];
  const food = game.foods.findIndex((f) => f.x === head[0] && f.y === head[1]);
  // The tail moves out of the way, unless it just ate.
  const body = food >= 0 ? game.snake : game.snake.slice(0, -1);
  return { head, food, body, crash: body.some(([x, y]) => x === head[0] && y === head[1]) };
}
export const blocked = (game) => ahead(game, game.turns[0] || game.dir).crash;
export function step(game) {
  if (game.over) return null;
  game.dir = game.turns.shift() || game.dir;
  const { head, food, body, crash } = ahead(game, game.dir);
  if (crash) { game.over = true; return null; }
  game.snake = [head, ...body];
  if (food < 0) return null;
  const [{ note }] = game.foods.splice(food, 1), chord = !game.foods.length;
  game.score++;
  if (chord) { game.chords++; placeFoods(game); }
  return { note, chord };
}
// Towards the nearest note, where there is room to go on.
export function wander(game) {
  const [back] = DIRS.filter((d) => STEP[d][0] + STEP[game.dir][0] === 0 && STEP[d][1] + STEP[game.dir][1] === 0);
  let best = game.dir, top = -Infinity;
  for (const dir of DIRS) {
    if (dir === back) continue;
    const { head, crash } = ahead(game, dir);
    if (crash) continue;
    const room = DIRS.filter((d) => { const x = wrap(head[0] + STEP[d][0], game.cols), y = wrap(head[1] + STEP[d][1], game.rows); return !game.snake.some((p) => p[0] === x && p[1] === y); }).length;
    const near = Math.min(...game.foods.map((f) => Math.abs(way(f.x - head[0], game.cols)) + Math.abs(way(f.y - head[1], game.rows))));
    const score = (room ? 0 : -100) - near + (dir === game.dir ? 0.5 : 0);
    if (score > top) { top = score; best = dir; }
  }
  return best;
}

// Black or white, whichever reads better on a colour the canvas knows.
function inkOn(ctx, color) {
  ctx.fillStyle = '#000'; ctx.fillStyle = color;
  const hex = /^#(..)(..)(..)/.exec(ctx.fillStyle), [r, g, b] = hex ? hex.slice(1).map((h) => (parseInt(h, 16) / 255) ** 2.2) : [1, 1, 1];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? '#0b0f14' : '#ffffff';
}
const smooth = (x) => { const v = Math.max(0, Math.min(1, x)); return v * v * (3 - 2 * v); };
const spring = (x) => (x >= 1 ? 1 : 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2); // a little too big, then right

export function createSnake(canvas, { best = 0, area = canvas, chordAt = (k) => ({ name: '', notes: ['', '', ''] }), onEat = () => {}, onChange = () => {} } = {}) {
  const ctx = canvas.getContext('2d'), calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  let game = null, was = null, frame = null, from = null, last = 0, clock = 0, waited = false, look = null, demo = false, record = false, waiting = false;
  let gulps = [], bits = [], waves = [], born = 0, crashed = 0, done = null; // what is moving besides the snake
  const view = { running: false, paused: false, demo: showDemo, start, stop, pause, resume, redraw, turn: steer };
  const changed = () => { const goal = chordAt(game.chords), left = new Set(game.foods.map((f) => f.note)); onChange({ goal, got: goal.notes.map((_, i) => !left.has(i)), score: demo ? 0 : game.score, chords: game.chords, best, record, over: game.over, running: view.running, paused: view.paused }); };
  const beat = () => (demo ? 190 : Math.max(88, 172 * 0.982 ** game.score)); // ms for one square

  function fresh() {
    const [cols, rows] = (canvas.clientWidth || 600) < NARROW ? TALL : WIDE;
    canvas.style.aspectRatio = `${cols} / ${rows}`;
    game = newGame({ cols, rows, notesOf: (k) => chordAt(k).notes.length }); was = game.snake;
    clock = 0; waited = false; gulps = []; bits = []; waves = []; done = null; crashed = 0; record = false;
    born = performance.now();
  }
  function showDemo() { if (view.running) return; demo = true; fresh(); redraw(); if (!calm.matches) run(); }
  function start() { demo = false; fresh(); waiting = true; view.running = true; view.paused = false; redraw(); run(); }
  function stop() { view.running = view.paused = demo = false; cancelAnimationFrame(frame); if (game) changed(); }
  function pause() { if (!view.running || view.paused) return; view.paused = true; cancelAnimationFrame(frame); changed(); }
  function resume() { if (!view.paused) return; view.paused = false; clock = -500; changed(); run(); }
  function run() { cancelAnimationFrame(frame); last = performance.now(); frame = requestAnimationFrame(loop); }
  function steer(dir) {
    if (!view.running || view.paused) return;
    waiting = false;
    turn(game, dir);
    // It was standing at the edge of a crash: off it goes.
    if (waited && !blocked(game)) clock = beat();
  }
  function loop(now) {
    if (!waiting) clock += Math.min(100, Math.max(0, now - last));
    last = now;
    while ((view.running || demo) && clock >= beat()) tick();
    draw(now);
    if (view.running || demo || now - crashed < 700) frame = requestAnimationFrame(loop);
  }
  function tick() {
    if (demo) { const dir = wander(game); if (dir !== game.dir) game.turns = [dir]; if (blocked(game) || game.snake.length > 24) { fresh(); return; } }
    // One moment more to turn away from a crash.
    if (!waited && blocked(game)) { waited = true; clock -= Math.max(90, beat() * 0.8); return; }
    clock -= beat(); waited = false;
    const before = game.snake, goal = game.chords, now = performance.now(), ate = step(game);
    if (ate) {
      gulps.push(now);
      if (!calm.matches && !demo) burst(game.snake[0], now, ate.chord ? 16 : 7);
      if (ate.chord) { done = { name: chordAt(goal).name, at: now }; born = now; if (!demo) waves.push({ at: now, x: game.snake[0][0], y: game.snake[0][1] }); }
      if (!demo) { if (game.score > best) { best = game.score; record = true; } onEat({ ...ate, goal }); }
      changed();
    }
    if (game.over) { was = game.snake; crashed = now; view.running = view.paused = false; changed(); return; }
    was = before;
  }
  function burst([x, y], at, count) {
    for (let k = 0; k < count; k++) { const a = (k + Math.random() * 0.6) / count * 2 * Math.PI, v = 2.2 + Math.random() * 2.4; bits.push({ at, x: x + 0.5, y: y + 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 0.07 + Math.random() * 0.07 }); }
  }

  function redraw() { look = null; if (game) { changed(); draw(performance.now()); } }
  function readLook() {
    const css = getComputedStyle(canvas), v = (name) => css.getPropertyValue(name).trim();
    look = { snake: v('--color-left'), note: v('--color-right'), text: v('--color-text'), font: css.fontFamily, weight: css.fontWeight, glass: document.body.dataset.theme === 'liquid' };
    look.onSnake = inkOn(ctx, look.snake); look.onNote = inkOn(ctx, look.note);
  }
  function write(text, x, y, size, width) {
    ctx.font = `${look.weight} ${size}px ${look.font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const wide = ctx.measureText(text).width;
    if (wide > width) ctx.font = `${look.weight} ${size * width / wide}px ${look.font}`;
    const m = ctx.measureText(text);
    ctx.fillText(text, x, y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
  }
  // Liquid Glass: the light on a glass bead.
  function shine(x, y, r) {
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = r * 0.1; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(x, y, r * 0.86, Math.PI * 1.08, Math.PI * 1.72); ctx.stroke();
    ctx.strokeStyle = 'rgba(20,90,140,0.35)'; ctx.beginPath(); ctx.arc(x, y, r * 0.9, Math.PI * 0.12, Math.PI * 0.85); ctx.stroke();
  }
  function draw(now) {
    const w = canvas.clientWidth, scale = window.devicePixelRatio || 1;
    if (!w || !game) return;
    const wide = Math.round(w * scale), high = Math.round(w * scale * game.rows / game.cols);
    if (canvas.width !== wide || canvas.height !== high) { canvas.width = wide; canvas.height = high; }
    if (!look) readLook();
    const cell = canvas.width / game.cols, at = (v) => (v + 0.5) * cell, still = calm.matches;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const shake = !still && crashed && now - crashed < 320 ? (1 - (now - crashed) / 320) * cell * 0.22 : 0;
    if (shake) ctx.translate(Math.sin(now / 17) * shake, Math.cos(now / 23) * shake * 0.6);
    // The board.
    ctx.fillStyle = look.text; ctx.globalAlpha = 0.045;
    for (let y = 0; y < game.rows; y++) for (let x = y % 2; x < game.cols; x += 2) ctx.fillRect(x * cell, y * cell, cell + 0.5, cell + 0.5);
    // The chord to collect, large behind everything; the one just completed lights up.
    const since = done ? (now - done.at) / 900 : 1, name = since < 1 ? done.name : chordAt(game.chords).name;
    ctx.fillStyle = since < 1 ? look.note : look.text; ctx.globalAlpha = since < 1 ? 0.12 + 0.6 * (1 - smooth(since)) : 0.1;
    write(name, canvas.width / 2, canvas.height / 2, canvas.height * 0.5 * (since < 1 && !still ? 1 + 0.12 * (1 - smooth(since * 2)) : 1), canvas.width * 0.8);
    ctx.globalAlpha = 1;
    for (const { at: t, x, y } of waves) {
      const p = (now - t) / 650;
      if (p >= 1 || still) continue;
      ctx.globalAlpha = 0.5 * (1 - p); ctx.strokeStyle = look.note; ctx.lineWidth = cell * 0.22 * (1 - p);
      ctx.beginPath(); ctx.arc(at(x), at(y), cell * (0.5 + 6 * smooth(p)), 0, 7); ctx.stroke();
    }
    waves = waves.filter((v) => now - v.at < 650);
    // The notes, by name.
    const names = chordAt(game.chords).notes;
    for (const f of game.foods) {
      const grown = still ? 1 : Math.max(0, spring((now - born - f.note * 70) / 260)), x = at(f.x), y = at(f.y) + (still ? 0 : Math.sin(now / 420 + f.note * 2) * cell * 0.05), r = cell * 0.56 * grown;
      if (r <= 0) continue;
      ctx.globalAlpha = 0.22; ctx.fillStyle = look.note; ctx.beginPath(); ctx.arc(x, y, r * 1.3, 0, 7); ctx.fill();
      ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
      if (look.glass) shine(x, y, r);
      if (grown > 0.6) { ctx.fillStyle = look.onNote; write(names[f.note], x, y, cell * 0.62, r * 1.62); }
    }
    // Between two squares: the head leaves the last one, the tail follows.
    const p = game.snake === was || waited ? 1 : Math.max(0, Math.min(1, clock / beat())), part = ([a, b], [c, d], q) => [a + way(c - a, game.cols) * q, b + way(d - b, game.rows) * q], between = (a, b) => part(a, b, p);
    // A place near an edge, and the same one past the other edge: half the snake on each side.
    const sides = (v, n) => { const u = wrap(v + 0.5, n) - 0.5; return u < 0.5 ? [u, u + n] : u > n - 1.5 ? [u, u - n] : [u]; };
    const places = ([a, b]) => sides(a, game.cols).flatMap((x) => sides(b, game.rows).map((y) => [at(x), at(y)]));
    const head = game.snake === was ? was[0] : between(was[0], game.snake[0]);
    const line = game.snake === was ? was.slice(1) : was.slice(), n = line.length;
    if (game.snake !== was && game.snake.length === was.length) line[n - 1] = n > 1 ? between(was[n - 1], was[n - 2]) : head;
    // Thinner towards the tail; what it ate travels down its body.
    const body = [head, ...line], eaten = still ? [] : gulps.map((t) => (now - t) / 55).filter((v) => v < body.length + 2);
    gulps = gulps.filter((t) => (now - t) / 55 < body.length + 2);
    const thick = (i) => cell * (0.74 - 0.34 * (i / body.length) ** 1.4 + Math.max(0, ...eaten.map((v) => 0.24 * Math.max(0, 1 - Math.abs(v - i) / 1.4))));
    ctx.strokeStyle = ctx.fillStyle = look.snake; ctx.lineCap = ctx.lineJoin = 'round';
    ctx.globalAlpha = game.over && crashed ? 0.45 : 1;
    const tube = (share, up) => {
      ctx.beginPath();
      for (let i = body.length - 1; i > 0; i--) {
        for (let k = 8; k >= 0; k--) for (const [x, y] of places(part(body[i - 1], body[i], k / 8))) { const r = thick(i - 1 + k / 8) / 2 * share; ctx.moveTo(x + r, y - up); ctx.arc(x, y - up, r, 0, 2 * Math.PI); }
      }
      ctx.fill();
    };
    if (look.glass) ctx.fillStyle = '#a3c6e0';   // Liquid Glass: a tube with the light on top
    tube(1, 0);
    if (look.glass) { ctx.fillStyle = look.snake; tube(0.72, cell * 0.07); }
    // The head opens its mouth for a note, and looks at the nearest one.
    const [dx, dy] = STEP[game.dir], r = cell * 0.47;
    const target = game.foods.reduce((b, f) => { const x = way(f.x - head[0], game.cols), y = way(f.y - head[1], game.rows), d = Math.hypot(x, y); return !b || d < b.d ? { d, x, y } : b; }, null);
    const facing = target && (target.x * dx + target.y * dy) > 0 && Math.abs(target.x * dy + target.y * dx) < 0.6;
    const open = facing && !game.over ? 0.75 * smooth((2.4 - target.d) / 1.4) : 0, angle = Math.atan2(dy, dx), dim = ctx.globalAlpha;
    for (const [x, y] of places(head)) {
      ctx.globalAlpha = dim; ctx.fillStyle = look.snake;
      ctx.beginPath(); ctx.moveTo(x - dx * r * 0.35, y - dy * r * 0.35); ctx.arc(x, y, r, angle + open, angle - open + 2 * Math.PI); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1; ctx.fillStyle = look.onSnake; ctx.strokeStyle = look.onSnake;
      for (const side of [-1, 1]) {
        const ex = x + (-dx * 0.06 - dy * 0.23 * side) * cell, ey = y + (-dy * 0.06 + dx * 0.23 * side) * cell;
        if (game.over && crashed) { ctx.lineWidth = cell * 0.05; const q = cell * 0.08; ctx.beginPath(); ctx.moveTo(ex - q, ey - q); ctx.lineTo(ex + q, ey + q); ctx.moveTo(ex + q, ey - q); ctx.lineTo(ex - q, ey + q); ctx.stroke(); continue; }
        const gaze = target && target.d ? [target.x / target.d * cell * 0.04, target.y / target.d * cell * 0.04] : [0, 0];
        ctx.beginPath(); ctx.arc(ex + gaze[0], ey + gaze[1], cell * 0.085, 0, 7); ctx.fill();
      }
    }
    ctx.fillStyle = look.note;
    for (const b of bits) { const q = (now - b.at) / 480; if (q < 1) { const go = 1 - (1 - q) ** 2; ctx.globalAlpha = 1 - q; ctx.beginPath(); ctx.arc((b.x + b.vx * go * 0.55) * cell, (b.y + b.vy * go * 0.55) * cell, b.r * cell * (1 - q * 0.5), 0, 7); ctx.fill(); } }
    bits = bits.filter((b) => now - b.at < 480);
    ctx.globalAlpha = 1;
  }
  // A swipe anywhere in the area turns as soon as the finger has moved enough,
  // and one finger can draw many turns.
  area.addEventListener('pointerdown', (e) => { if (!e.target.closest('button')) from = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
  window.addEventListener('pointermove', (e) => {
    if (!from || e.pointerId !== from.id) return;
    const dx = e.clientX - from.x, dy = e.clientY - from.y, far = Math.max(Math.abs(dx), Math.abs(dy));
    if (far < 12) return;
    // Nearly diagonal: wait until it's clear which way.
    if (far < 30 && Math.min(Math.abs(dx), Math.abs(dy)) > far * 0.7) return;
    steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
    from.x = e.clientX; from.y = e.clientY;
  });
  for (const end of ['pointerup', 'pointercancel']) window.addEventListener(end, () => { from = null; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  new ResizeObserver(() => { if (canvas.clientWidth && game) { if (demo) { const tall = canvas.clientWidth < NARROW; if (tall !== (game.cols === TALL[0])) fresh(); } draw(performance.now()); } }).observe(canvas);
  return view;
}
