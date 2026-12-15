/* chord-finder/snake.js: Snake, to play while the Chord Finder listens (silent,
 * so a YouTube song being heard isn't disturbed).
 *
 * The rules (pure, tested by tests/chord-finder.html and jsc):
 *   newGame({ cols, rows, random }) -> game { cols, rows, snake: [[x, y], …]
 *     head first, food: [x, y] | null, score, over }
 *   turn(game, dir)   'up' | 'down' | 'left' | 'right'; up to two turns wait for
 *     the next steps; turning straight back is ignored
 *   step(game) -> true when it ate. Walls and its own body end the game.
 * The screen:
 *   createSnake(canvas, { best, onChange({ score, best, over, running }) }) -> view
 *     view.start() a new game; view.stop(); view.turn(dir); view.redraw() (a new
 *     theme); view.running. Swipe on the canvas to turn, tap to start. Colours
 *     come from the theme's CSS variables.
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
export function step(game) {
  if (game.over) return false;
  game.dir = game.turns.shift() || game.dir;
  const head = [game.snake[0][0] + STEP[game.dir][0], game.snake[0][1] + STEP[game.dir][1]];
  const ate = game.food && head[0] === game.food[0] && head[1] === game.food[1];
  // The tail moves out of the way, unless it just ate.
  const body = ate ? game.snake : game.snake.slice(0, -1);
  if (head[0] < 0 || head[1] < 0 || head[0] >= game.cols || head[1] >= game.rows || body.some(([x, y]) => x === head[0] && y === head[1])) { game.over = true; return false; }
  game.snake = [head, ...body];
  if (ate) { game.score++; placeFood(game); }
  return !!ate;
}

export function createSnake(canvas, { best = 0, onChange = () => {} } = {}) {
  const ctx = canvas.getContext('2d');
  let game = newGame(), timer = null, from = null;
  const view = { running: false, start, stop, redraw, turn: (dir) => { if (view.running) turn(game, dir); } };
  const changed = () => onChange({ score: game.score, best, over: game.over, running: view.running });

  function start() {
    game = newGame();
    view.running = true;
    redraw(); changed();
    clearTimeout(timer);
    timer = setTimeout(tick, 400);
  }
  function stop() { view.running = false; clearTimeout(timer); changed(); }
  function tick() {
    const ate = step(game);
    if (game.score > best) best = game.score;
    redraw();
    if (game.over) { stop(); return; }
    if (ate) changed();
    timer = setTimeout(tick, Math.max(85, 170 - game.score * 4));
  }
  function redraw() {
    const w = canvas.clientWidth, scale = window.devicePixelRatio || 1;
    if (!w) return;
    canvas.width = Math.round(w * scale); canvas.height = Math.round(w * scale * game.rows / game.cols);
    const css = getComputedStyle(canvas), cell = canvas.width / game.cols;
    const color = (name) => css.getPropertyValue(name).trim();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const box = ([x, y], gap, round) => { ctx.beginPath(); ctx.roundRect((x + gap) * cell, (y + gap) * cell, (1 - 2 * gap) * cell, (1 - 2 * gap) * cell, round * cell); ctx.fill(); };
    ctx.fillStyle = color('--color-left');
    game.snake.forEach((p, i) => { ctx.globalAlpha = i ? 0.75 : 1; box(p, i ? 0.07 : 0.02, 0.28); });
    ctx.globalAlpha = 1;
    // The food is a note.
    if (game.food) {
      const [x, y] = game.food;
      ctx.fillStyle = ctx.strokeStyle = color('--color-text');
      ctx.lineWidth = cell * 0.1;
      ctx.beginPath(); ctx.ellipse((x + 0.4) * cell, (y + 0.72) * cell, cell * 0.2, cell * 0.15, -0.3, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo((x + 0.57) * cell, (y + 0.7) * cell); ctx.lineTo((x + 0.57) * cell, (y + 0.14) * cell); ctx.lineTo((x + 0.82) * cell, (y + 0.32) * cell); ctx.stroke();
    }
  }
  // A swipe turns as soon as the finger has moved enough; a tap starts.
  canvas.addEventListener('pointerdown', (e) => { from = [e.clientX, e.clientY]; try { canvas.setPointerCapture(e.pointerId); } catch { /* already gone */ } });
  canvas.addEventListener('pointermove', (e) => {
    if (!from) return;
    const dx = e.clientX - from[0], dy = e.clientY - from[1];
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
    view.turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
    from = [e.clientX, e.clientY];
  });
  canvas.addEventListener('pointerup', () => { from = null; });
  canvas.addEventListener('pointercancel', () => { from = null; });
  canvas.addEventListener('click', () => { if (!view.running) start(); });
  return view;
}
