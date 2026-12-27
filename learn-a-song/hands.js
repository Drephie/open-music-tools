/* learn-a-song/hands.js: two hands on the keys with the fingers' numbers, for the wait
 * while a song is read and for How it works: 1 to 5 light up one after the other, on both hands together.
 *
 *   drawHands(el)   fills el (class "hands-pic" in learn-a-song.css); with the class
 *                   "one" it shows the right hand only. It is a picture: say it in words too
 *
 * Everything stands in millimetres from the front edge of the keys and from the middle
 * between the hands, times --mm. The hands are 3D models (specs/hands/, its make.py makes
 * hands*.webp), posed on real keys of this size: move nothing without posing them again.
 */
import { BLACK_KEY_LEAN } from '../shared/theory.js';

const KEY = 23.5, MIDDLE = -36.25, FIRST = -21, COUNT = 36;   // a white key; 0 is the right thumb's C; the keys drawn, more than any screen shows
const TIPS = [[1, -10], [24, -37], [47, -42], [70, -36], [91, -16]];   // the right hand's fingertips, thumb first
const mm = (v) => `calc(${+v.toFixed(2)} * var(--mm))`;

export function drawHands(el) {
  const key = (at, more = '', style = '') => `<i class="kb-key ${more}" style="--at: ${at}${style}"></i>`;
  let keys = '';
  for (let i = 0; i < COUNT; i++) {
    keys += key(i, 'white');
    const semis = { 0: 1, 1: 3, 3: 6, 4: 8, 5: 10 }[(((i + FIRST) % 7) + 7) % 7];
    if (semis) keys += key(i + 1 + BLACK_KEY_LEAN[semis], 'black');
  }
  let tips = '';
  TIPS.forEach(([x, y], n) => {
    for (const [hand, on, to] of [['left', -3 - n, 94 - x - 7 * KEY], ['right', n, x]]) {
      keys += key(on - FIRST, `white lit ${hand}`, `; --n: ${n}`);
      tips += `<b class="tip ${hand}" style="left: ${mm(to - MIDDLE)}; top: ${mm(y)}">${n + 1}</b>`;
    }
  });
  el.innerHTML = `<div><div class="kb" style="--kb-whites: ${COUNT}; left: ${mm((FIRST - 0.5) * KEY - MIDDLE)}; width: ${mm(COUNT * KEY)}">${keys}</div><i class="hands-cast"></i><i class="hands-skin"></i>${tips}</div>`;
}
