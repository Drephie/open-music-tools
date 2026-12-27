/* shared/ui/mic-notice.js: the card that says the microphone isn't working, with
 * Try again. For the troubles no setting explains: it is open but silent, the
 * browser never answered, it stopped. (A refused, missing or busy microphone has
 * its own text in each tool, .mic-msg in page.css.)
 *
 *   const notice = createMicNotice({ t, retry })
 *     t      the tool's, with HUB_STRINGS (strings.js) merged in
 *     retry()  starts listening again. It runs inside the tap on Try again, as
 *              iPhones want.
 *   notice.show(reason) -> true when there is a card for it, else false (the tool
 *     says it its own way): 'silent', 'no-answer', 'ended' (shared/pitch.js), or
 *     'voice': a voice isn't getting into a recording, which goes on; 'recording': it
 *     didn't work. The tools that record give no retry: there is no Try again then
 *   notice.hide()   when listening starts, or the person stops it
 *
 * It lies over the top of the page (in the bottom right corner on computers), under the tools' windows, in every theme, and
 * follows the language while it is open (the data-i18n attributes).
 */

import { withMouse } from '../media-errors.js';

const TEXTS = { silent: 'micSilent', 'no-answer': 'micNoAnswer', ended: 'micStopped', voice: 'micNoVoice', recording: 'recFailed' };

const STYLE = `#mic-notice { position: fixed; z-index: 75; top: calc(16px + env(safe-area-inset-top)); left: 50%; transform: translateX(-50%); box-sizing: border-box; width: max-content; max-width: min(420px, calc(100vw - 32px)); padding: 20px; border: 1px solid color-mix(in srgb, var(--color-bad) 60%, transparent); border-radius: min(var(--radius-panel), 24px); background: linear-gradient(var(--bg-select), var(--bg-select)), var(--bg-page); color: var(--color-select-text); box-shadow: 0 12px 40px -12px rgba(0, 0, 0, 0.6); font: 500 16px/1.4 var(--font-main); text-align: left; }
#mic-notice p { margin: 0; padding-right: 28px; }
#mic-notice button { min-width: 44px; min-height: 44px; border: 0; font: inherit; color: inherit; background: none; cursor: pointer; }
#mic-notice .again { display: block; width: 100%; min-height: 48px; margin-top: 16px; padding: 10px 28px; border-radius: var(--radius-control); background: var(--color-primary); color: var(--color-primary-text); font-weight: 600; }
#mic-notice .close { position: absolute; top: 4px; right: 4px; font-size: 26px; line-height: 1; }
#mic-notice button:focus-visible { outline: 2px solid var(--color-right); outline-offset: 2px; }

@media (min-width: 1000px) { #mic-notice { top: auto; left: auto; right: 24px; bottom: 64px; transform: none; max-width: 360px; } }`;

// The text for a microphone that didn't start (err.reason of shared/pitch.js), to be used as
// tf(micErrorKey(err), { button }): button is the name of the button that starts listening.
const ERROR_KEYS = { insecure: 'errInsecure', unsupported: 'errUnsupported', 'no-mic': 'errNoMic', busy: 'errBusy' };
export function micErrorKey(err) {
  if (err.reason !== 'denied') return ERROR_KEYS[err.reason] || 'errFailed';
  return !withMouse() ? 'errDeniedTouch' : err.system ? 'errDeniedSystem' : 'errDenied';
}

export function createMicNotice({ t, retry }) {
  let card = null;
  function hide() { if (card) { card.remove(); card = null; } }
  function show(reason) {
    const key = TEXTS[reason];
    hide();
    if (!key) return false;
    if (!document.getElementById('mic-notice-style')) {
      const style = document.createElement('style');
      style.id = 'mic-notice-style';
      style.textContent = STYLE;
      document.head.appendChild(style);
    }
    card = document.createElement('div');
    card.id = 'mic-notice';
    card.setAttribute('role', 'alert');
    const text = document.createElement('p');
    text.dataset.i18n = key;
    text.textContent = t(key);
    card.append(text);
    if (retry) {
      const again = document.createElement('button');
      again.type = 'button';
      again.className = 'again';
      again.dataset.i18n = 'micAgain';
      again.textContent = t('micAgain');
      again.addEventListener('click', () => { hide(); retry(); });
      card.append(again);
    }
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'close';
    close.dataset.i18nAria = 'closeAria';
    close.setAttribute('aria-label', t('closeAria'));
    close.textContent = '×';
    close.addEventListener('click', hide);
    card.append(close);
    document.body.append(card);
    return true;
  }
  return { show, hide };
}
