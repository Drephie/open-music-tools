/* shared/ui/course-path.js: a course's path, drawn like a score (moved from
 * the Ear Trainer for the Harmony Trainer; styles in course-path.css): a
 * rehearsal letter for each section, a short staff for each unit with its
 * three lessons as three rising notes, their names under them like lyrics and
 * stars under those; a checkpoint is a whole note before the final bar line.
 * Also the streak and goal bar over it and the goal's small marks.
 * Importing it touches no DOM (the rules are tested with JavaScriptCore).
 *
 * Lessons: [{ index, section, unit, type: 'meet' | 'practise' | 'mix' | 'check' }]
 * in path order; stars: one number 0..3 per lesson.
 *   lessonOpenIn(lessons, stars, i)  the first lesson, or the one before has
 *                    stars, or it has stars itself, or it is a checkpoint (those
 *                    can always be tried, to skip ahead)
 *   nextLessonIn(lessons, stars)     the first open lesson without stars (or the
 *                    first without stars, or the last)
 *   skipSection(lessons, stars, i, got)  stars after passing checkpoint i: got
 *                    for every lesson of its section that has none
 *   pathHtml({ lessons, sectionCount, sections, stars, next, starsHtml, names })
 *     -> the path's HTML. sections: only these (a level's), default all sectionCount. names: { section(si), unit(si, ui), check, lyric(lesson),
 *        label(lesson) } (label: the full name for screen readers; the
 *        locked and stars wording is added from the hub strings via names.t / names.tf)
 *     A note: <button class="note [done] [locked] [next] [whole]" data-i="…">.
 *   goalTicks(done, size) -> HTML of the goal's marks (one per lesson of the goal)
 *   showDays({ streak, num, goal, ticks, text }, { count, cold, done, size }, { t, tf })
 *     fills the streak and goal bar (elements; strings streakShort,
 *     streakAria, goalDone, goalShort, goalAria from shared/ui/strings.js)
 *   allDone(stars)   every lesson has stars
 *   showFinished(nextBtn, done, text)  the whole course is done: the Start
 *                    button goes, and on a computer this line takes its place
 *   guardStartOver()  Settings' "Start the course over": a second click in the same place
 *                    never erases, and "Everything starts over" goes after 4 s
 *   reviewUnderStart(btn)  on a computer the Review button sits under Start,
 *                    below 1000px it goes back to the bar
 *   firstOpenBefore(lessons, stars, i)  the lesson to finish before locked lesson i
 *   lockTip(note, text)  a note that is locked was pressed: says why, over the
 *                    note (computers) and to screen readers
 *   plainNumbers(names)  every answer on screen is a number from 1 to 9
 *   answerIndex(names, key, keys)  the answer a number key chooses, or -1: the
 *                    answer with that number, otherwise by its place in keys
 *   finishButtons(main, again, low)  the end of a lesson: after one star (low)
 *                    Again is the bright button and comes first
 *   pathKeys(path)   the path is one stop for Tab: left and right go from note to
 *                    note, Home and End to the first and last (once per page)
 *   keepPlace(target)  a screen or question changed under a focused button: the
 *                    focus goes to target() instead of nowhere (once per page)
 *   pressFinish(actions)  Enter there: the bright button, or the last one (Back)
 */
export const lessonOpenIn = (lessons, stars, i) => i === 0 || (stars[i - 1] || 0) > 0 || (stars[i] || 0) > 0 || lessons[i].type === 'check';

export function nextLessonIn(lessons, stars) {
  for (let i = 0; i < lessons.length; i++) if (!stars[i] && (i === 0 || stars[i - 1] > 0)) return i;
  const i = stars.findIndex((s) => !s);
  return i === -1 ? lessons.length - 1 : i;
}

export function skipSection(lessons, stars, i, got) {
  const out = stars.slice();
  const sec = lessons[i].section;
  lessons.forEach((l, j) => { if (l.section === sec && !out[j]) out[j] = got; });
  out[i] = Math.max(out[i] || 0, got);
  return out;
}

export function pathHtml({ lessons, sectionCount, sections = null, stars, next, starsHtml, names }) {
  const { t, tf } = names;
  const shown = lessons.filter((l) => !sections || sections.includes(l.section)).map((l) => l.index);
  const stop = shown.includes(next) ? next : shown.find((i) => lessonOpenIn(lessons, stars, i)) ?? shown[0];   // Tab lands here
  const note = (l, h) => {
    const i = l.index, open = lessonOpenIn(lessons, stars, i), isNext = i === next && !stars[i];
    const cls = ['note', stars[i] ? 'done' : '', open ? '' : 'locked', isNext ? 'next' : '', l.type === 'check' ? 'whole' : ''].join(' ');
    const full = names.label(l);
    const label = !open ? tf('nodeLocked', { name: full }) : stars[i] ? tf('nodeStars', { name: full, s: stars[i] }) : full;
    return `<button type="button" class="${cls}" data-i="${i}" tabindex="${i === stop ? 0 : -1}" style="--h:${h}" aria-label="${label}"${open ? '' : ' aria-disabled="true"'}>`
      + `<span class="note-stars">${stars[i] ? starsHtml(stars[i]) : ''}</span><span class="note-head"></span>`
      + `<span class="lyric">${l.type === 'check' ? '' : names.lyric(l)}</span></button>`;
  };
  const html = [];
  for (const si of sections || Array.from({ length: sectionCount }, (_, i) => i)) {
    html.push(`<section class="sec"><h2 class="sec-head"><span class="sec-mark" aria-hidden="true">${String.fromCharCode(65 + si)}</span>`
      + `<span class="sec-name"><span class="visually-hidden">${tf('sectionN', { n: si + 1 })}: </span>${names.section(si)}</span></h2>`);
    const units = [...new Set(lessons.filter((l) => l.section === si && l.type !== 'check').map((l) => l.unit))];
    for (const ui of units) {
      const ls = lessons.filter((l) => l.section === si && l.unit === ui && l.type !== 'check');
      html.push(`<div class="unit"><p class="unit-name">${names.unit(si, ui)}</p><div class="staff">${ls.map((l, k) => note(l, k)).join('')}</div></div>`);
    }
    const ck = lessons.find((l) => l.section === si && l.type === 'check');
    if (ck) html.push(`<div class="unit check"><p class="unit-name">${t('checkpoint')}</p><div class="staff end">${note(ck, 1)}</div></div>`);
    html.push('</section>');
  }
  return html.join('');
}

export function goalTicks(done, size) {
  return Array.from({ length: size }, (_, i) => `<span class="tick${i < done ? ' on' : ''}"></span>`).join('');
}

export function showDays(el, { count, cold, done, size }, { t, tf }) {
  el.num.textContent = tf('streakShort', { n: count });   // words, not a bare number: a beginner can't guess what 0 means
  el.streak.setAttribute('aria-label', tf('streakAria', { n: count }));
  el.streak.classList.toggle('cold', cold);
  el.text.textContent = done >= size ? t('goalDone') : tf('goalShort', { n: done, g: size });
  el.ticks.innerHTML = goalTicks(done, size);
  el.goal.setAttribute('aria-label', tf('goalAria', { n: done, g: size }));
}

// --- A course that is done, the Review button, a locked note ---
export const allDone = (stars) => stars.every((s) => s > 0);

export function showFinished(nextBtn, done, text) {
  const bar = nextBtn.parentElement;
  let line = bar.parentElement.querySelector('.course-finished');
  if (!line) {
    line = document.createElement('p');
    line.className = 'course-finished';
    bar.after(line);
  }
  nextBtn.hidden = done;
  line.hidden = !done;
  line.textContent = text;
}

export function reviewUnderStart(btn) {
  const bar = btn.parentElement, after = btn.nextSibling, side = btn.closest('.course-side'), wide = matchMedia('(min-width: 1000px)');
  const place = () => { if (wide.matches) side.appendChild(btn); else bar.insertBefore(btn, after); };
  wide.addEventListener('change', place);
  place();
}

export function firstOpenBefore(lessons, stars, i) {
  let j = i - 1;
  while (j > 0 && !lessonOpenIn(lessons, stars, j)) j--;
  return lessons[Math.max(0, j)];
}

let tip = null, tipTimer = 0, tipSpoken = null;
function hideTip() {
  if (!tip) return;
  tip.remove();
  tip = null;
  clearTimeout(tipTimer);
  document.removeEventListener('click', hideTip, true);
  document.removeEventListener('keydown', tipKey, true);
  window.removeEventListener('scroll', hideTip);
}
function tipKey(e) { if (e.key === 'Escape') hideTip(); }
export function lockTip(note, text) {
  hideTip();
  const staff = note.closest('.staff'), path = note.closest('.course-path');
  tip = document.createElement('div');
  tip.className = 'lock-tip';
  tip.setAttribute('aria-hidden', 'true');
  tip.textContent = text;
  staff.appendChild(tip);
  // Over the middle of the note, but never past the edges of the path.
  const s = staff.getBoundingClientRect(), n = note.getBoundingClientRect(), p = path.getBoundingClientRect(), w = tip.offsetWidth;
  tip.style.left = `${Math.max(p.left, Math.min(p.right - w, n.left + n.width / 2 - w / 2)) - s.left}px`;
  document.addEventListener('click', hideTip, true);
  document.addEventListener('keydown', tipKey, true);
  window.addEventListener('scroll', hideTip, { passive: true });
  tipTimer = setTimeout(hideTip, 4000);
  if (!tipSpoken) {
    tipSpoken = document.createElement('p');
    tipSpoken.className = 'visually-hidden';
    tipSpoken.setAttribute('role', 'status');
    path.after(tipSpoken);
  }
  tipSpoken.textContent = '';
  setTimeout(() => { tipSpoken.textContent = text; }, 60);   // once the line is known, so it is read, also the second time
}

// --- Number keys, and the buttons at the end of a lesson ---
export const plainNumbers = (names) => names.length > 0 && names.every((n) => /^[1-9]$/.test(n));
export const answerIndex = (names, key, keys) => (plainNumbers(names) ? names.indexOf(key) : keys.indexOf(key));

export function finishButtons(main, again, low) {
  again.classList.toggle('btn-primary', low);
  main.classList.toggle('btn-primary', !low);
  if (low) main.before(again); else main.after(again);
}
export function pressFinish(actions) {
  ([...actions.children].find((b) => !b.hidden && b.classList.contains('btn-primary')) || actions.lastElementChild).click();
}

// --- The keyboard's place ---
export function pathKeys(path) {
  let at = null;   // the note the focus was on, to go back to after a redraw
  const notes = () => [...path.querySelectorAll('.note')];
  path.setAttribute('role', 'group');
  path.addEventListener('focusin', (e) => {
    const n = e.target.closest('.note');
    if (!n) return;
    at = n.dataset.i;
    for (const x of notes()) x.tabIndex = x === n ? 0 : -1;
  });
  path.addEventListener('focusout', (e) => { if (e.relatedTarget && !path.contains(e.relatedTarget)) at = null; });
  path.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const all = notes(), i = all.indexOf(e.target.closest('.note'));
    const to = { ArrowLeft: Math.max(0, i - 1), ArrowRight: Math.min(all.length - 1, i + 1), Home: 0, End: all.length - 1 }[e.key];
    if (i < 0 || to === undefined) return;
    e.preventDefault();
    all[to].focus({ preventScroll: true });
    all[to].scrollIntoView({ block: 'nearest' });
  });
  new MutationObserver(() => {
    if (at === null || document.activeElement !== document.body) return;
    path.querySelector(`.note[data-i="${at}"]`)?.focus({ preventScroll: true });
  }).observe(path, { childList: true });
}

export function keepPlace(target) {
  let inside = false;
  const note = () => { inside = !!document.activeElement?.closest('.screen'); };
  const mend = () => {
    if (!inside) return;
    const el = document.activeElement;
    if (el && el !== document.body && (el.checkVisibility?.() ?? true)) return;
    target()?.focus({ preventScroll: true });
  };
  // Noted before the page's own listeners, mended after them.
  for (const type of ['click', 'keydown']) { window.addEventListener(type, note, true); window.addEventListener(type, mend); }
}

export function guardStartOver() {
  const [ask, yes, done] = ['reset-btn', 'reset-yes', 'reset-done'].map((id) => document.getElementById(id));
  let at = null, timer = 0;
  ask.addEventListener('click', (e) => { at = e.detail ? { x: e.clientX, y: e.clientY, t: performance.now() } : null; });
  // Before the tool's own listener: this must be called first.
  yes.addEventListener('click', (e) => {
    if (e.detail && at && performance.now() - at.t < 2000 && Math.hypot(e.clientX - at.x, e.clientY - at.y) < 8) { e.stopImmediatePropagation(); return; }
    clearTimeout(timer);
    timer = setTimeout(() => { done.hidden = true; }, 4000);
  });
}
