/* shared/ui/save-take.js: gives a finished recording to the person who made it.
 *
 *   saveTake({ t, file })
 *     t      the tool's, with HUB_STRINGS (strings.js) merged in
 *     file   the File from shared/recorder.js
 *
 * On a computer it is downloaded at once. On a phone or tablet a download hides in the
 * Files app, and only the share window can put a video among the photos: a small card
 * offers it (the phone opens that window only in a tap, so it can't come by itself).
 * Closing the card downloads the file: a take is never lost.
 */

const STYLE = `#take-card { position: fixed; z-index: 75; top: calc(16px + env(safe-area-inset-top)); left: 50%; transform: translateX(-50%); box-sizing: border-box; width: max-content; min-width: min(300px, calc(100vw - 32px)); max-width: min(420px, calc(100vw - 32px)); padding: 20px; border: 1px solid var(--border-panel); border-radius: min(var(--radius-panel), 24px); background: linear-gradient(var(--bg-select), var(--bg-select)), var(--bg-page); color: var(--color-select-text); box-shadow: 0 12px 40px -12px rgba(0, 0, 0, 0.6); font: 500 16px/1.4 var(--font-main); }
#take-card p { margin: 0; padding-right: 28px; }
#take-card div { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px; }
#take-card button { min-width: 44px; min-height: 48px; padding: 10px 20px; border: 1px solid var(--border-panel); border-radius: var(--radius-control); font: inherit; font-weight: 600; color: inherit; background: none; cursor: pointer; }
#take-card div button { flex: 1 1 120px; }
#take-card .share { border-color: transparent; background: var(--color-primary); color: var(--color-primary-text); }
#take-card .close { position: absolute; top: 4px; right: 4px; min-height: 44px; padding: 0; border: 0; font-size: 26px; line-height: 1; }
#take-card button:focus-visible { outline: 2px solid var(--color-right); outline-offset: 2px; }`;

function download(file) {
  const url = URL.createObjectURL(file), a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 300000);   // an iPhone asks first, and someone may take their time
}

export function saveTake({ t, file }) {
  let canShare = false;
  try { canShare = matchMedia('(pointer: coarse)').matches && !!navigator.canShare?.({ files: [file] }); } catch { /* an old browser */ }
  if (!canShare) { download(file); return; }
  if (!document.getElementById('take-card-style')) {
    const style = document.createElement('style');
    style.id = 'take-card-style';
    style.textContent = STYLE;
    document.head.append(style);
  }
  document.querySelector('#take-card .close')?.click();   // the take before this one
  const card = document.createElement('div'), row = document.createElement('div'), text = document.createElement('p');
  card.id = 'take-card';
  card.setAttribute('role', 'alertdialog');
  text.dataset.i18n = 'takeReady';
  text.textContent = t('takeReady');
  const button = (className, key, press) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = className;
    if (key) { b.dataset.i18n = key; b.textContent = t(key); }
    b.addEventListener('click', press);
    return b;
  };
  const save = () => { card.remove(); download(file); };
  const share = button('share', 'takeShare', async () => {
    try { await navigator.share({ files: [file] }); card.remove(); }
    catch (err) { if (err.name !== 'AbortError') save(); }   // changed their mind: the card stays
  });
  const close = button('close', '', save);
  close.dataset.i18nAria = 'closeAria';
  close.setAttribute('aria-label', t('closeAria'));
  close.textContent = '×';
  row.append(button('', 'takeDownload', save), share);
  card.append(text, row, close);
  document.body.append(card);
  share.focus({ preventScroll: true });
}
