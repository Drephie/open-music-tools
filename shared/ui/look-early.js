/* shared/ui/look-early.js: the saved theme and language before the first paint,
 * and the page shown only when it is ready.
 *
 * A plain (not module) script, loaded as the first thing inside <body>:
 *   <body data-theme="liquid">
 *   <script src="../shared/ui/look-early.js"></script>
 * It runs before the page is drawn (the browser waits for the stylesheets above
 * it first), so the page never shows the default theme and then switches.
 * page.js's loadLook() decides the theme again once the page's module runs;
 * this file makes the same choice so nothing changes then:
 *   - a theme in THEMES is used as saved;
 *   - a seasonal theme only in its season (every page offers it then);
 *   - anything else stays the page's default, Liquid Glass.
 * It also colours the phone's top bar (meta theme-color) with the theme's page
 * colour at once, instead of when the module runs.
 * Keep THEMES and SEASONAL in step with page.js (tests/tools/run-theory-test.js
 * checks it).
 *
 * Then it keeps the page covered (its own background, nothing on it) until
 *   - the page's module has run (DOMContentLoaded waits for it), so the texts are
 *     in the right language and the buttons work, and
 *   - the theme's fonts are there (at most FONT_MS after the module), as well as
 *     anything a module adds to window.pageWaitsFor (a list of promises).
 * After WAIT_MS without a page, moving bars (each theme's own) and "Opening" show that it is coming. After LIMIT_MS
 * the page is shown as it is, with "Still loading…" at the bottom until its module
 * has run: nothing can keep a page covered for longer.
 * When the page's code or styles didn't load (or stopped with an error while
 * starting), or it hasn't run after GIVE_UP_MS, a card says so and offers Reload.
 * These few texts are here and not in strings.js, because they must show when
 * no module does.
 * tests/tools/loading-test.py checks all of this.
 */
(function () {
  var THEMES = ['liquid', 'rouge', 'bw', 'retro', 'snap', 'pink', 'y2k'];
  var SEASONAL = [['christmas', 1201, 1227]]; // [value, from MMDD, to MMDD], both days included
  var body = document.body;
  // The old language addresses (/metronome/?lang=es, until 2026-12-27) go to that language's page.
  // /es/metronome/ is the Spanish page (tests/tools/site-lists.py writes it).
  var pathLang = /^\/(es|it)\//.exec(location.pathname);
  pathLang = pathLang && pathLang[1];
  try {
    var query = new URLSearchParams(location.search), asked = query.get('lang');
    if (!pathLang && (asked === 'es' || asked === 'it')) {
      query.delete('lang');
      document.documentElement.style.visibility = 'hidden';
      location.replace('/' + asked + location.pathname + (String(query) ? '?' + query : '') + location.hash);
      return;
    }
  } catch (e) { /* shown at this address, in that language */ }
  try {
    var look = JSON.parse(localStorage.getItem('open-music-tools.look.v1')) || {};
    var theme = look.theme;
    var ok = THEMES.indexOf(theme) >= 0;
    if (!ok) {
      var d = new Date(), day = (d.getMonth() + 1) * 100 + d.getDate();
      for (var i = 0; i < SEASONAL.length; i++) {
        var s = SEASONAL[i];
        if (s[0] === theme && (s[1] <= s[2] ? day >= s[1] && day <= s[2] : day >= s[1] || day <= s[2])) ok = true;
      }
    }
    if (ok) body.setAttribute('data-theme', theme);
  } catch (e) { /* storage unavailable: keep the default */ }
  try {
    var bar = document.querySelector('meta[name="theme-color"]');
    var page = getComputedStyle(body).getPropertyValue('--bg-page').trim();
    if (bar && page) bar.setAttribute('content', page);
  } catch (e) { /* keep the colour in the page */ }

  // ---- The language, by the same rules as page.js's loadLook
  var WORDS = {
    en: { opening: 'Opening', still: 'Still loading…', failed: 'This page didn’t load properly', hint: 'Check your connection, then reload it.', reload: 'Reload', close: 'Close' },
    es: { opening: 'Abriendo', still: 'Todavía cargando…', failed: 'Esta página no se ha cargado bien', hint: 'Comprueba tu conexión y vuelve a cargarla.', reload: 'Recargar', close: 'Cerrar' },
    it: { opening: 'Apro la pagina', still: 'Ancora un momento…', failed: 'Questa pagina non si è caricata bene', hint: 'Controlla la connessione e ricaricala.', reload: 'Ricarica', close: 'Chiudi' },
  };
  var root = document.documentElement, wanted = [pathLang];
  try { wanted.push(new URLSearchParams(location.search).get('lang')); } catch (e) { /* the saved one */ }
  try { wanted.push((JSON.parse(localStorage.getItem('open-music-tools.look.v1')) || {}).lang); } catch (e) { /* the browser's */ }
  wanted = wanted.concat([].slice.call(navigator.languages || [navigator.language]).map(function (l) { return String(l).slice(0, 2).toLowerCase(); }));
  var lang = wanted.filter(function (l) { return WORDS.hasOwnProperty(l); })[0] || 'en', words = WORDS[lang];
  root.lang = lang;

  // ---- The page opens when it is ready
  var WAIT_MS = 400, FONT_MS = 1000, LIMIT_MS = 4000, GIVE_UP_MS = 20000;
  // The bars as each theme draws them. Only what is being opened costs anything: these are styles.
  var is = function (theme, rule) { return ' body[data-theme="' + theme + '"] #page-opening ' + rule; };
  var BARS = is('liquid', 'i { border-radius: 9px; background: linear-gradient(#e9f7ff, #6fc4f7); }')
    + is('pink', 'i { width: 12px; border-radius: 9px; }')
    + is('bw', 'i { width: 6px; }')
    + is('rouge', 'i { width: 10px; clip-path: polygon(0 12px, 100% 0, 100% calc(100% - 12px), 0 100%); }')
    + is('snap', 'i { width: 12px; background: linear-gradient(#004777 0 17%, #a30000 0 34%, #ff7700 0 66%, #a30000 0 83%, #004777 0); }')
    // Screens: blocks that light up in turn, not stretched. Christmas: candles, lit one after the other.
    + is('retro', 'i') + ',' + is('y2k', 'i { width: 12px; transform: none; background: repeating-linear-gradient(currentColor 0 5px, transparent 5px 8px); animation: page-block 0.6s steps(3) infinite alternate; }')
    + is('retro', 'i') + ',' + is('y2k', 'i { color: var(--color-left); }') + is('y2k', 'i:nth-child(even) { color: var(--color-right); }')
    + ['retro', 'y2k'].map(function (screen) {
      return [[24, 0.1], [40, 0.5], [48, 0.9], [16, 0.3], [32, 0.7]].map(function (b, n) { return is(screen, 'i:nth-child(' + (n + 1) + ') { height: ' + (b[0] - 3) + 'px; animation-delay: -' + b[1] + 's; }'); }).join('');
    }).join('')
    + is('christmas', 'i { width: 9px; height: 34px; transform: none; animation: none; border-radius: 3px 3px 0 0; background: #f6e9d6; }')
    + is('christmas', 'i:nth-child(even) { height: 44px; margin-top: -10px; }')
    + is('christmas', 'i::before { content: ""; position: absolute; left: 0; top: -15px; width: 9px; height: 13px; border-radius: 50% 50% 50% 50% / 68% 68% 32% 32%; background: #ffcf5c; box-shadow: 0 0 12px 2px rgba(255, 176, 58, 0.75); animation: page-block 0.7s ease-in-out infinite alternate; animation-delay: inherit; }')
    + is('christmas', 'i:nth-child(1)::before { animation-delay: -0.1s; }') + is('christmas', 'i:nth-child(2)::before { animation-delay: -0.8s; }') + is('christmas', 'i:nth-child(4)::before { animation-delay: -1.2s; }') + is('christmas', 'i:nth-child(5)::before { animation-delay: -0.5s; }')
    + '@keyframes page-block { from { opacity: 0.2; } }';
  var style = document.createElement('style');
  style.textContent = 'html.opening body > :not(#page-opening) { opacity: 0 !important; pointer-events: none !important; }'
    + '#page-opening { position: fixed; z-index: 1000; color: var(--color-text); font: 600 16px/1.4 var(--font-main); text-align: center; }'
    + '#page-opening.bars { inset: 0; display: flex; align-items: center; justify-content: center; gap: 7px; }'
    + '#page-opening i { position: relative; width: 8px; height: 48px; background: var(--color-left); transform: scaleY(0.25); animation: page-opening 1s ease-in-out infinite alternate; }'
    + '#page-opening i:nth-child(2) { animation-delay: -0.7s; background: var(--color-right); } #page-opening i:nth-child(3) { animation-delay: -0.3s; } #page-opening i:nth-child(4) { animation-delay: -1.2s; background: var(--color-right); } #page-opening i:nth-child(5) { animation-delay: -0.5s; }'
    + '@keyframes page-opening { to { transform: scaleY(1); } }'
    + BARS
    + '@media (prefers-reduced-motion: reduce) { #page-opening i { animation: none !important; transform: scaleY(0.6); } }'
    // The word, under the bars, once the theme's font is there: it never changes its letters.
    + '#page-opening b { position: absolute; left: 0; right: 0; top: calc(50% + 48px); font: var(--title-weight) 19px/1.2 var(--font-display); letter-spacing: var(--title-spacing); text-transform: var(--title-transform); color: var(--color-title); animation: page-word 0.25s ease-out; }'
    + '@keyframes page-word { from { opacity: 0; } }'
    + '#page-opening.bars span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }'
    + '#page-opening.still, #page-opening.failed, #page-opening.left { box-sizing: border-box; left: 50%; transform: translateX(-50%); width: max-content; max-width: calc(100vw - 32px); border: 1px solid var(--border-panel); background: var(--bg-select); color: var(--color-select-text); box-shadow: 0 12px 40px -12px rgba(0, 0, 0, 0.6); }'
    + '#page-opening.still { bottom: calc(24px + env(safe-area-inset-bottom)); padding: 10px 18px; border-radius: var(--radius-control); pointer-events: none; }'
    + '#page-opening.failed { top: calc(24px + env(safe-area-inset-top)); width: 360px; padding: 24px; border-radius: var(--radius-panel); }'
    // After ×: a still line in the corner, with the way back.
    + '#page-opening.left { display: flex; align-items: center; gap: 4px; bottom: calc(24px + env(safe-area-inset-bottom)); padding: 4px 4px 4px 18px; border-radius: var(--radius-control); text-align: left; }'
    + '#page-opening.left .reload { padding: 0 10px; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; }'
    + '#page-opening.left .close { position: static; }'
    + '@media (min-width: 1000px) { #page-opening.left { left: auto; right: 24px; bottom: 64px; transform: none; } }'
    + 'body:has(> #page-opening.failed) > :not(#page-opening) { opacity: 0.4; pointer-events: none; }'
    + '#page-opening strong { text-wrap: balance; display: block; padding: 0 28px; font: var(--title-weight) 19px/1.25 var(--font-display); }'
    + '#page-opening p { margin: 8px 0 18px; font-weight: 400; }'
    + '#page-opening button { min-width: 44px; min-height: 44px; border: 0; font: inherit; color: inherit; background: none; cursor: pointer; }'
    + '#page-opening .again { min-height: 48px; padding: 10px 28px; border-radius: var(--radius-control); background: var(--color-primary); color: var(--color-primary-text); }'
    + '#page-opening .close { position: absolute; top: 4px; right: 4px; font-size: 26px; line-height: 1; }'
    + '#page-opening button:focus-visible { outline: 2px solid var(--color-right); outline-offset: 2px; }';
  document.head.appendChild(style);
  root.classList.add('opening');
  window.pageWaitsFor = [];

  var sign = null, ran = false, failed = false, shown = false;
  function say(kind, html, role) {   // the bars, "Still loading…" or the card: one at a time
    if (sign) sign.remove();
    sign = null;
    if (!kind) return;
    sign = document.createElement('div');
    sign.id = 'page-opening';
    sign.className = kind;
    sign.setAttribute('role', role);
    sign.innerHTML = html;
    body.appendChild(sign);
  }
  function show() {
    if (shown) return;
    shown = true;
    root.classList.remove('opening');
    if (!failed) say(ran ? '' : 'still', words.still, 'status');
  }
  function fail() {
    if (failed) return;
    failed = true;
    show();
    say('failed', '<strong>' + words.failed + '</strong><p>' + words.hint + '</p><button type="button" class="again">' + words.reload + '</button><button type="button" class="close" aria-label="' + words.close + '">×</button>', 'alert');
    sign.querySelector('.again').addEventListener('click', function () { location.reload(); });
    sign.querySelector('.close').addEventListener('click', function () {
      say('left', '<span class="says">' + words.failed + '</span><button type="button" class="reload">' + words.reload + '</button><button type="button" class="close" aria-label="' + words.close + '">×</button>', 'status');
      sign.querySelector('.reload').addEventListener('click', function () { location.reload(); });
      sign.querySelector('.close').addEventListener('click', function () { say(''); });
    });
  }
  var wait = function (ms) { return new Promise(function (done) { setTimeout(done, ms); }); };

  var fonts = Promise.resolve();
  try {
    var css = getComputedStyle(body);
    fonts = Promise.all(['--font-main', '--font-display', '--font-num'].map(function (name) {
      return document.fonts.load('16px ' + css.getPropertyValue(name).split(',')[0]);
    })).catch(function () { /* shown in the system's font */ });
  } catch (e) { /* no font list: shown as soon as the module has run */ }

  // What goes wrong while the page starts. A module that stops reports it here too.
  var broken = false;
  function wrong(e) {
    var el = e.target;
    if (el && el.tagName) { if (el.tagName === 'SCRIPT' || el.rel === 'stylesheet') broken = true; }
    else if (e.error && String(e.filename).indexOf(location.origin) === 0) broken = true;
  }
  window.addEventListener('error', wrong, true);

  setTimeout(function () { if (shown) return;
    say('bars', '<i></i><i></i><i></i><i></i><i></i><span>' + words.opening + '</span>', 'status');
    fonts.then(function () { if (sign && sign.className === 'bars') { var b = document.createElement('b'); b.setAttribute('aria-hidden', 'true'); b.textContent = words.opening; sign.appendChild(b); } });
  }, WAIT_MS);
  setTimeout(show, LIMIT_MS);
  setTimeout(function () { if (!ran) fail(); }, GIVE_UP_MS);
  document.addEventListener('DOMContentLoaded', function () {
    ran = true;
    window.removeEventListener('error', wrong, true);
    // Files in <head> may have failed before this script ran.
    [].forEach.call(document.querySelectorAll('link[rel="stylesheet"]'), function (link) {
      try { if (!link.sheet.cssRules.length) broken = true; } catch (e) { broken = true; }
    });
    if (document.querySelector('script[src*="/Tone.js"]') && !window.Tone) broken = true;
    if (broken) { fail(); return; }
    if (shown) { say(''); return; }
    Promise.race([Promise.all([fonts].concat(window.pageWaitsFor)), wait(FONT_MS)]).then(function () {
      // Two frames later the page has measured itself in its own font (the home page's cards).
      Promise.race([new Promise(function (done) { requestAnimationFrame(function () { requestAnimationFrame(done); }); }), wait(100)]).then(show);
    });
  });
})();
