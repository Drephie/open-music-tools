/* shared/ui/lesson-card.js: a lesson's Learn card, one tap away while its questions
 * are asked (spec: specs/why-and-card.md). A book button at the end of the lesson's top
 * bar opens the card in a window; closing it leaves the question as it was.
 * Used by Music Theory, the Ear Trainer and the Harmony Trainer; its look is in lesson.css.
 *
 *   const card = createLessonCard({ tops, t, icon, content, stop, place })
 *     tops       the bars (.quiz-top) that get the button
 *     t          the tool's t(); uses cardAria and closeAria (HUB_STRINGS)
 *     content()  the card to show now, or null (no button): { title, text (HTML),
 *                draw(el)? puts a picture in el, demos: [{ label (HTML), play() }] }
 *     stop()     silences the tool: when the card opens, and when it closes
 *     place()    where the focus goes when it closes
 *   card.modal            the window: give it to createModalManager's modals
 *   card.connect(modals)  the manager that opens it
 *   card.closed(wasOpen)  call it from the manager's onHidden
 *   card.refresh()        on every new question or screen, and when the language changes
 *   card.open()           what the button does (also the ? key): false when there is no card
 */
const BOOK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6.6C10 5 7.200 4.400 3.500 4.500v13.200c3.700-.1 6.500.5 8.500 2.100 2-1.600 4.800-2.200 8.500-2.100V4.500C16.800 4.400 14 5 12 6.600zM12 6.600v13.200" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>';

export function createLessonCard({ tops, t, icon, content, stop, place }) {
  const modal = document.createElement('div');
  modal.id = 'lesson-card';
  modal.className = 'centered-modal lesson-card';
  modal.style.display = 'none';
  modal.tabIndex = -1;
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'lesson-card-title');
  modal.setAttribute('aria-describedby', 'lesson-card-text');
  modal.innerHTML = '<div class="modal-header"><h2 id="lesson-card-title"></h2><button type="button" class="close-btn">×</button></div>'
    + '<p id="lesson-card-text" class="learn-text"></p><div class="view"></div><div class="learn-demos"></div>';
  document.body.appendChild(modal);
  const close = modal.querySelector('.close-btn'), view = modal.querySelector('.view'), demos = modal.querySelector('.learn-demos');
  let modals = null;
  const buttons = tops.map((top) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'icon-btn book-btn';
    b.innerHTML = BOOK;
    b.hidden = true;
    b.addEventListener('click', open);
    top.appendChild(b);
    return b;
  });
  function fill(c) {
    modal.querySelector('h2').textContent = c.title;
    modal.querySelector('.learn-text').innerHTML = c.text;
    view.innerHTML = '';
    view.hidden = !c.draw;
    if (c.draw) c.draw(view);
    demos.innerHTML = '';
    c.demos.forEach((d) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn demo-btn';
      b.innerHTML = `${icon('play')}<span>${d.label}</span>`;
      b.addEventListener('click', d.play);
      demos.appendChild(b);
    });
  }
  function open() {
    const c = content();
    if (!c || !modals) return false;
    stop();
    fill(c);
    modals.open(modal, place());
    return true;
  }
  return {
    modal, open,
    connect(m) { modals = m; },
    closed(wasOpen) { if (wasOpen.includes(modal)) stop(); },
    refresh() {
      const c = content();
      close.setAttribute('aria-label', t('closeAria'));
      buttons.forEach((b) => { b.hidden = !c; b.setAttribute('aria-label', t('cardAria')); b.title = t('cardAria'); });
      if (c && modal.style.display === 'flex') fill(c);
    },
  };
}
