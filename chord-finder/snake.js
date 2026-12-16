/* chord-finder/snake.js: Snake, to play while the Chord Finder listens (silent,
 * so a YouTube song being heard isn't disturbed).
 *
 * The rules (pure, tested by tests/chord-finder.html and jsc):
 *   newGame({ cols, rows, random }) -> game { cols, rows, snake: [[x, y], …]
 *     head first, food: [x, y] | null, score, over }
 *   turn(game, dir)   'up' | 'down' | 'left' | 'right'; up to two turns wait for
 *     the next steps; turning straight back is ignored
 *   step(game) -> true when it ate. Walls and its own body end the game.
 *   blocked(game) -> true when the next step would be a crash
 * The screen:
 *   createSnake(canvas, { best, area, onChange({ score, best, over, running, paused }) }) -> view
 *     view.start() a new game; view.stop(); view.pause(); view.resume();
 *     view.turn(dir); view.redraw() (a new theme); view.running (also while
 *     paused); view.paused. Swipe anywhere in area (the canvas) to turn, tap the
 *     canvas to start. The snake glides from square to square, and waits one
 *     moment before a crash, so a turn that comes just late still counts. It
 *     pauses when the page is hidden. Colours come from the theme's CSS variables.
 */
const STEP = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const COLS = 17, ROWS = 12;

export function newGame({ cols = COLS, rows = ROWS, random = Math.random } = {}) {
  const y = rows >> 1, x = cols >> 2;
  const game = { cols, rows, random, snake: [[x, y], [x - 1, y], [x - 2, y]], dir: 'right', turns: [], food: null, score: 0, over: false };
  placeFood(game);
  return game;
}
function placeFood(game) {
  const taken = new Set(game.snake.map(([x, y]) => y * game.cols + x)), free = [];
  for (let k = 0; k < game.cols * game.rows; k++) if (!taken.has(k)) free.push(k);
  if (!free.length) { game.food = null; game.over = true; return; }
  const k = free[Math.min(free.length - 1, Math.floor(game.random() * free.length))];
  game.food = [k % game.cols, Math.floor(k / game.cols)];
}
export function turn(game, dir) {
  const last = game.turns[game.turns.length - 1] || game.dir;
  if (!STEP[dir] || dir === last || game.turns.length > 1) return;
  if (STEP[dir][0] + STEP[last][0] === 0 && STEP[dir][1] + STEP[last][1] === 0) return;
  game.turns.push(dir);
}
function ahead(game, dir) {
  const head = [game.snake[0][0] + STEP[dir][0], game.snake[0][1] + STEP[dir][1]];
  const ate = !!game.food && head[0] === game.food[0] && head[1] === game.food[1];
  // The tail moves out of the way, unless it just ate.
  const body = ate ? game.snake : game.snake.slice(0, -1);
  return { head, ate, body, crash: head[0] < 0 || head[1] < 0 || head[0] >= game.cols || head[1] >= game.rows || body.some(([x, y]) => x === head[0] && y === head[1]) };
}
export const blocked = (game) => ahead(game, game.turns[0] || game.dir).crash;
export function step(game) {
  if (game.over) return false;
  game.dir = game.turns.shift() || game.dir;
  const { head, ate, body, crash } = ahead(game, game.dir);
  if (crash) { game.over = true; return false; }
  game.snake = [head, ...body];
  if (ate) { game.score++; placeFood(game); }
  return ate;
}

export function createSnake(canvas, { best = 0, area = canvas, onChange = () => {} } = {}) {
  const ctx = canvas.getContext('2d');
  let game = newGame(), was = game.snake, frame = null, from = null, last = 0, clock = 0, waited = false, ate = 0, colors = null;
  const view = { running: false, paused: false, start, stop, pause, resume, redraw, turn: steer };
  const changed = () => onChange({ score: game.score, best, over: game.over, running: view.running, paused: view.paused });
  const beat = () => Math.max(82, 160 * 0.975 ** game.score); // ms for one square

  function start() {
    game = newGame(); was = game.snake;
    view.running = true; view.paused = false;
    clock = 0; waited = false; ate = 0;
    redraw(); changed(); run();
  }
  function stop() { view.running = view.paused = false; cancelAnimationFrame(frame); changed(); }
  function pause() { if (!view.running || view.paused) return; view.paused = true; cancelAnimationFrame(frame); changed(); }
  function resume() { if (!view.paused) return; view.paused = false; changed(); run(); }
  function run() { cancelAnimationFrame(frame); last = performance.now(); frame = requestAnimationFrame(loop); }
  function steer(dir) {
    if (!view.running || view.paused) return;
    turn(game, dir);
    // It was standing at the edge of a crash: off it goes.
    if (waited && !blocked(game)) clock = beat();
  }
  function loop(now) {
    clock += Math.min(100, Math.max(0, now - last)); last = now;
    while (view.running && clock >= beat()) tick();
    draw(now);
    if (view.running) frame = requestAnimationFrame(loop);
  }
  function tick() {
    // One moment more to turn away from a crash.
    if (!waited && blocked(game)) { waited = true; clock -= Math.max(90, beat() * 0.8); return; }
    clock -= beat(); waited = false;
    const before = game.snake;
    if (step(game)) { ate = performance.now(); if (game.score > best) best = game.score; changed(); }
    if (game.over) { was = game.snake; stop(); return; }
    was = before;
  }
  function redraw() { colors = null; draw(performance.now()); }
  function draw(now) {
    const w = canvas.clientWidth, scale = window.devicePixelRatio || 1;
    if (!w) return;
    const wide = Math.round(w * scale), high = Math.round(w * scale * game.rows / game.cols);
    if (canvas.width !== wide || canvas.height !== high) { canvas.width = wide; canvas.height = high; }
    if (!colors) { const css = getComputedStyle(canvas); colors = { snake: css.getPropertyValue('--color-left').trim(), eye: css.getPropertyValue('--color-text-pinched').trim(), note: css.getPropertyValue('--color-text').trim() }; }
    const cell = canvas.width / game.cols, at = (v) => (v + 0.5) * cell;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // The food is a note.
    if (game.food) {
      const [x, y] = game.food;
      ctx.fillStyle = ctx.strokeStyle = colors.note;
      ctx.lineWidth = cell * 0.1;
      ctx.beginPath(); ctx.ellipse((x + 0.4) * cell, (y + 0.72) * cell, cell * 0.2, cell * 0.15, -0.3, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo((x + 0.57) * cell, (y + 0.7) * cell); ctx.lineTo((x + 0.57) * cell, (y + 0.14) * cell); ctx.lineTo((x + 0.82) * cell, (y + 0.32) * cell); ctx.stroke();
    }
    // Between two squares: the head leaves the last one, the tail follows.
    const p = game.snake === was || waited ? 1 : Math.max(0, Math.min(1, clock / beat())), between = ([a, b], [c, d]) => [a + (c - a) * p, b + (d - b) * p];
    const head = game.snake === was ? was[0] : between(was[0], game.snake[0]);
    const line = game.snake === was ? was.slice(1) : was.slice(), n = line.length;
    if (game.snake !== was && game.snake.length === was.length) line[n - 1] = n > 1 ? between(was[n - 1], was[n - 2]) : head;
    ctx.strokeStyle = ctx.fillStyle = colors.snake;
    ctx.lineCap = ctx.lineJoin = 'round'; ctx.lineWidth = cell * 0.68;
    ctx.beginPath(); ctx.moveTo(at(head[0]), at(head[1]));
    for (const [x, y] of line) ctx.lineTo(at(x), at(y));
    ctx.stroke();
    // The head, rounder for a moment when it has just eaten.
    const swell = Math.max(0, 1 - (now - ate) / 180), [dx, dy] = STEP[game.dir], x = at(head[0]), y = at(head[1]);
    ctx.beginPath(); ctx.arc(x, y, cell * (0.42 + 0.12 * swell), 0, 7); ctx.fill();
    ctx.fillStyle = colors.eye;
    for (const side of [-1, 1]) { ctx.beginPath(); ctx.arc(x + (dx * 0.12 - dy * 0.18 * side) * cell, y + (dy * 0.12 + dx * 0.18 * side) * cell, cell * 0.08, 0, 7); ctx.fill(); }
  }
  // A swipe anywhere in the area turns as soon as the finger has moved enough,
  // and one finger can draw many turns; a tap starts.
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
  canvas.addEventListener('click', () => { if (!view.running) start(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  return view;
}
