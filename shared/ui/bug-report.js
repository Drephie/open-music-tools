/* shared/ui/bug-report.js: "Report a bug", the small bug beside the × of every page's Settings.
 *
 * People write what went wrong and press Send. What was being done, where and
 * on what device goes with it: they can read and change that part first. It
 * lands in a private inbox (INBOX, see inbox/worker.js), and inbox/pull.py
 * brings the reports into bug-reports.txt to go through (Drephie, 2026-12-15).
 * Nothing leaves the device before Send is pressed. While INBOX is empty, or
 * when sending fails, the report can be copied instead.
 *
 * It also adds the small "!" square of every tool in DEVELOPING (Drephie, 2026-12-28, instead
 * of "Beta"): in the corner of its card on the home page, and in its own Settings. Pointed at,
 * tapped or reached with Tab, it says the tool is still being worked on. A tool that is
 * finished only leaves the list.
 *
 * A plain (not module) script, loaded right after look-early.js at the top of
 * <body>, so it also catches errors that happen while the page starts:
 *   <script src="../shared/ui/bug-report.js"></script>
 * It needs no setup. It adds itself to #settings-modal (or Choordination's
 * #controls-panel) before the page's module runs, so the page's own i18n
 * translates it (bug… in strings.js). What goes with a report stays in English.
 *
 * What goes with a report is only what is needed to find the mistake (Drephie, 2026-12-30; the
 * promise is in legal/strings.js, pBug): the page and its version, the theme and language, the
 * browser's name and version, the screen, the page's settings, the errors, and the last TRAIL_MAX
 * taps, drags, keys and changed controls ON THIS PAGE. Controls go by their id and by the site's own
 * words (data-i18n) only, so the name of someone's song never gets in; nor does the text on the
 * screen, what is typed in a text field, or the time of day. The trail is in the page's memory:
 * it is never saved on the device and is gone when the page is left. The words above Send
 * (bugNote) say all this openly: change them, and the Privacy page, with anything added here.
 */
(function () {
  var INBOX = 'https://bugs.openmusictools.workers.dev/';   // the Worker's address, ending in /
  var TRAIL_MAX = 20, ERRORS_MAX = 10;
  var PRIVACY = new URL('../../' + (location.pathname.match(/\/((?:es|it)\/)/) || ['', ''])[1] + 'privacy/', document.currentScript.src).href;   // in the page's language
  var trail = [];

  // Each entry: { t: time, x: text, n: times in a row, e: 1 for an error }
  function note(text, isError) {
    var last = trail[trail.length - 1];
    text = String(text).slice(0, 300);
    if (last && last.x === text) { last.n = (last.n || 1) + 1; last.t = Date.now(); return; }
    trail.push({ t: Date.now(), x: text, e: isError ? 1 : 0 });
    // Errors that repeat endlessly don't push the actions out, nor the other way round.
    var same = trail.filter(function (a) { return !!a.e === !!isError; });
    if (same.length > (isError ? ERRORS_MAX : TRAIL_MAX)) trail.splice(trail.indexOf(same[0]), 1);
  }

  // ---- What is happening on the page
  var CONTROLS = 'button, a, input, select, textarea, summary, canvas, video, [role="button"], [role="tab"], [role="option"], [role="radio"], [role="slider"], [role="switch"], [tabindex="0"]';
  var isText = function (el) { return el.matches('textarea, [contenteditable], input:not([type]), input[type="text"], input[type="search"], input[type="url"], input[type="number"], input[type="email"]'); };
  var own = function (el) { return !!(el && el.closest && el.closest('.bug-report')); };
  var tidy = function (s, max) { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > max ? s.slice(0, max) + '…' : s; };
  // The site's own words on a control; words that aren't ours (a song, a file) are left out.
  function labelOf(el) {
    if (el.hasAttribute('data-i18n-aria')) return el.getAttribute('aria-label');
    var own = el.hasAttribute('data-i18n') ? el : el.querySelector('[data-i18n]');
    return own ? own.textContent : '';
  }
  function nameOf(el) {
    var where = el.id ? '#' + el.id : el.classList && el.classList[0] ? '.' + el.classList[0] : '', label = labelOf(el);
    return tidy(el.tagName.toLowerCase() + where + (label ? ' "' + tidy(label, 40) + '"' : ''), 90);
  }
  function describe(target) {
    if (!target || !target.closest) return 'the page';
    return nameOf(target.closest(CONTROLS) || target);
  }
  var presses = {};
  var listen = function (type, fn) {
    window.addEventListener(type, function (e) { try { fn(e); } catch (err) { /* never get in the page's way */ } }, { capture: true, passive: true });
  };
  // The name is read when the finger goes down: the press may change it (Start, Stop).
  listen('pointerdown', function (e) { if (!own(e.target)) presses[e.pointerId] = { x: e.clientX, y: e.clientY, what: describe(e.target) }; });
  listen('pointerup', function (e) {
    var p = presses[e.pointerId];
    delete presses[e.pointerId];
    if (p) note((Math.hypot(e.clientX - p.x, e.clientY - p.y) > 12 ? 'dragged ' : 'tapped ') + p.what);
  });
  listen('pointercancel', function (e) { delete presses[e.pointerId]; });   // it was a scroll
  listen('keydown', function (e) {
    if (e.repeat || own(e.target)) return;
    var on = e.target && e.target.matches && e.target !== document.body ? e.target : null;
    if (on && isText(on) && e.key !== 'Enter' && e.key !== 'Escape') note('typed in ' + nameOf(on));
    else note('key ' + (e.key === ' ' ? 'Space' : e.key) + (on ? ' on ' + nameOf(on) : ''));
  });
  function valueOf(el) {
    if (el.type === 'checkbox' || el.type === 'radio') return el.checked ? 'on' : 'off';
    if (el.type === 'file') return el.files.length + ' file(s)';
    if (isText(el) && el.type !== 'number') return el.value ? '(text)' : '(empty)';
    if (el.tagName === 'SELECT') return tidy(el.selectedOptions[0] ? el.selectedOptions[0].textContent : '', 40);
    return el.value;
  }
  listen('change', function (e) { if (e.target.matches && !own(e.target)) note('set ' + nameOf(e.target) + ' to ' + valueOf(e.target)); });
  listen('online', function () { note('back online'); });
  listen('offline', function () { note('went offline'); });
  document.addEventListener('visibilitychange', function () { note(document.hidden ? 'left the tab or locked the screen' : 'came back to the tab'); });
  window.addEventListener('resize', function () {
    var turned = innerWidth > innerHeight ? 'sideways' : 'upright';
    if (turned !== way) note('screen now ' + turned + ' (' + innerWidth + ' × ' + innerHeight + ')');
    way = turned;
  });
  var way = innerWidth > innerHeight ? 'sideways' : 'upright';

  // ---- What went wrong
  listen('error', function (e) {
    var el = e.target;
    if (el && el !== window && el.tagName) note('could not load ' + (String(el.src || el.href || '').split(/[?#]/)[0].slice(0, 200) || nameOf(el)), true);
    else note('error: ' + e.message + ' (' + String(e.filename || '').replace(location.origin, '') + ':' + e.lineno + ':' + e.colno + ')', true);
  });
  listen('unhandledrejection', function (e) { note('error (promise): ' + (e.reason && (e.reason.stack || e.reason.message) || e.reason), true); });
  ['error', 'warn'].forEach(function (level) {
    var was = console[level];
    console[level] = function () {
      try { note('console ' + level + ': ' + [].map.call(arguments, function (a) { return a && a.message || String(a); }).join(' '), true); } catch (e) { /* not worth noting */ }
      return was.apply(console, arguments);
    };
  });
  // ---- The report
  var ago = function (ms) { return Math.round((Date.now() - ms) / 1000) + ' s before'; };
  var lines = function (list) {
    return list.map(function (a) { return ago(a.t) + '  ' + a.x + (a.n > 1 ? ' (×' + a.n + ')' : ''); }).join('\n') || 'none';
  };
  // "Chrome 143 on Mac", not the whole description a browser gives of itself.
  function browser() {
    var ua = navigator.userAgent, find = function (list) { for (var i = 0; i < list.length; i++) { var m = ua.match(list[i][1]); if (m) return list[i][0] + (m[1] ? ' ' + m[1].replace('_', '.') : ''); } return 'unknown'; };
    return find([['Edge', /Edg\w*\/(\d+)/], ['Opera', /OPR\/(\d+)/], ['Samsung Internet', /SamsungBrowser\/(\d+)/], ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/], ['Chrome', /(?:Chrome|CriOS)\/(\d+)/], ['Safari', /Version\/(\d+(?:\.\d+)?)/]])
      + ' on ' + (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1 ? 'iPad' : find([['iPhone', /iPhone OS (\d+(?:_\d+)?)/], ['iPad', /iPad/], ['Android', /Android (\d+)/], ['Windows', /Windows/], ['Mac', /Macintosh/], ['ChromeOS', /CrOS/], ['Linux', /Linux/]]));
  }
  function permission(name) {
    try { return navigator.permissions.query({ name: name }).then(function (p) { return p.state; }, function () { return 'unknown'; }); } catch (e) { return Promise.resolve('unknown'); }
  }
  function version() {
    try { return caches.keys().then(function (k) { return k.filter(function (n) { return /^open-music-tools-v\d/.test(n); }).join(', ') || 'not saved for offline yet'; }, function () { return 'unknown'; }); } catch (e) { return Promise.resolve('unknown'); }
  }
  function gather() {
    var all = function (sel) { return [].slice.call(document.querySelectorAll(sel)).filter(function (el) { return !own(el); }); };
    var controls = all('input[id], select[id], textarea[id]').map(function (el) { return el.id + ' = ' + valueOf(el); });
    var pressed = all('[aria-pressed="true"], [aria-checked="true"], [aria-selected="true"], [aria-current]').filter(function (el) { return el.offsetParent && el.getAttribute('role') !== 'option'; }).map(nameOf);
    return Promise.all([version(), permission('microphone'), permission('camera')]).then(function (r) {
      return [
        'Page: ' + location.pathname,
        'Version: ' + r[0],
        'Look: ' + document.body.getAttribute('data-theme') + ', ' + document.documentElement.lang,
        'Screen: ' + innerWidth + ' × ' + innerHeight + ', ' + (navigator.maxTouchPoints ? 'touch' : 'no touch') + (matchMedia('(display-mode: standalone)').matches ? ', installed app' : ''),
        'Browser: ' + browser(),
        'Online: ' + (navigator.onLine ? 'yes' : 'no') + ' | Allowed: microphone ' + r[1] + ', camera ' + r[2] + (window.Tone && window.Tone.context ? ' | Sound: ' + window.Tone.context.state : ''),
        '', 'Errors and warnings:', lines(trail.filter(function (a) { return a.e; })),
        '', 'What I did on this page, newest last:', lines(trail.filter(function (a) { return !a.e; })),
        '', 'Settings: ' + (controls.slice(0, 80).join('; ') || 'none'),
        'Switched on: ' + (pressed.slice(0, 30).join('; ') || 'none'),
      ].join('\n');
    });
  }

  // ---- The "!" of what is still being worked on
  var DEVELOPING = {   // folder: its words in strings.js
    choordination: 'devInstrument', chordigits: 'devInstrument',
    'music-theory': 'devCourse', 'ear-trainer': 'devCourse', 'harmony-trainer': 'devCourse', 'pitch-training': 'devCourse',
    'bpm-key-finder': 'devTool', 'key-speed-changer': 'devTool', 'chord-finder': 'devTool', 'vocal-splitter': 'devTool', 'karaoke-maker': 'devTool', 'learn-a-song': 'devTool',
  };
  var DEV_CSS = '.dev-mark { position: relative; display: grid; place-items: center; box-sizing: border-box; width: 24px; height: 24px; margin: 0; padding: 0; border: 1.5px solid color-mix(in srgb, currentColor 55%, transparent); border-radius: min(var(--radius-control, 6px), 6px); background: none; color: var(--color-text); cursor: help; -webkit-tap-highlight-color: transparent; touch-action: manipulation; }'
    + '.dev-mark::after { content: ""; position: absolute; inset: -9px; }'   // easier to hit than it looks
    + '.dev-mark svg { width: 14px; height: 14px; }'
    + '.dev-mark[aria-expanded="true"] { border-color: var(--color-right); color: var(--color-right); }'
    + '@media (hover: hover) { .dev-mark:hover { border-color: var(--color-right); color: var(--color-right); } }'
    + '.dev-mark:focus-visible { outline: 2px solid var(--color-right); outline-offset: 3px; }'
    + '.dev-start { display: flex; margin: 0 0 0 auto; } .dev-start .dev-mark::after { right: 0; } .dev-start + .bug-start { margin-left: 0; } .bug-open .dev-start { display: none; }'
    + '.dev-tip { position: fixed; inset: auto; z-index: 9999; box-sizing: border-box; width: max-content; max-width: min(280px, calc(100vw - 24px)); margin: 0; padding: 12px 14px; border: 1px solid var(--border-panel); border-radius: min(var(--radius-panel, 14px), 14px); background: var(--bg-select); color: var(--color-text); box-shadow: 0 12px 30px -8px rgba(0, 0, 0, 0.55); font: 500 14px/1.45 var(--font-main); letter-spacing: 0; text-transform: none; text-align: left; text-wrap: pretty; }'
    + '.dev-tip[hidden] { display: none; }';
  var showing = null, hiding = 0;   // the mark whose words are open
  function hideTip() {
    clearTimeout(hiding);
    if (!showing) return;
    var m = showing;
    showing = null;
    m.button.setAttribute('aria-expanded', 'false');
    if (m.tip.hidePopover) m.tip.hidePopover();
    m.tip.hidden = true;
  }
  function showTip(m) {
    clearTimeout(hiding);
    if (showing === m) return;
    hideTip();
    showing = m;
    m.button.setAttribute('aria-expanded', 'true');
    m.tip.hidden = false;
    if (m.tip.showPopover) m.tip.showPopover();   // above everything, also a window that scrolls
    var b = m.button.getBoundingClientRect(), w = m.tip.offsetWidth, h = m.tip.offsetHeight, body = document.body.classList;
    // Choordination on an upright phone draws its page on its side: so do its words, "under" the mark as it is seen.
    var side = body.contains('turned') ? (body.contains('flipped') ? -1 : 1) : 0;
    m.tip.style.transform = side ? 'rotate(' + side * 90 + 'deg)' : '';
    if (side) {
      var x = side > 0 ? b.left - 10 - h : b.right + 10, y = side > 0 ? b.bottom - w + 8 : b.top - 8;   // the corner of the turned box
      y = Math.max(12, Math.min(y, innerHeight - w - 12));
      m.tip.style.left = Math.max(8, Math.min(x, innerWidth - h - 8)) + (h - w) / 2 + 'px';
      m.tip.style.top = y + (w - h) / 2 + 'px';
      return;
    }
    m.tip.style.left = Math.max(12, Math.min(b.right - w + 8, innerWidth - w - 12)) + 'px';
    m.tip.style.top = (b.bottom + 10 + h > innerHeight - 8 && b.top - 10 - h > 8 ? b.top - 10 - h : b.bottom + 10) + 'px';
  }
  function devMark(tool) {
    var box = document.createElement('div'), id = 'dev-' + tool, m;
    box.innerHTML = '<button type="button" class="dev-mark" data-i18n-aria="devLabel" aria-label="Under development" aria-expanded="false" aria-describedby="' + id + '"><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M7 2v5.6M7 11.4v.1" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>'
      + '<div class="dev-tip" id="' + id + '" role="tooltip" popover="manual" data-i18n="' + DEVELOPING[tool] + '" hidden></div>';
    m = { button: box.firstChild, tip: box.lastChild };
    document.body.appendChild(m.tip);
    // A mouse opens it by pointing, and can move onto the words; a finger taps; Tab reaches it.
    var later = function (e) { if (e.pointerType === 'mouse') { clearTimeout(hiding); hiding = setTimeout(hideTip, 160); } };
    var byFinger = false, wasOpen = false;
    m.button.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') showTip(m); });
    m.button.addEventListener('pointerleave', later);
    m.tip.addEventListener('pointerenter', function () { clearTimeout(hiding); });
    m.tip.addEventListener('pointerleave', later);
    m.button.addEventListener('pointerdown', function (e) { byFinger = e.pointerType !== 'mouse'; wasOpen = showing === m; });
    m.button.addEventListener('click', function () { if (byFinger && wasOpen) hideTip(); else showTip(m); byFinger = wasOpen = false; });
    m.button.addEventListener('focus', function () { if (m.button.matches(':focus-visible')) showTip(m); });
    m.button.addEventListener('blur', hideTip);
    return m.button;
  }
  function addMarks() {
    var here = location.pathname.replace(/index\.html$/, '').split('/').filter(Boolean).pop(), done = false;
    var modal = document.getElementById('settings-modal') || document.getElementById('controls-panel');
    if (Object.prototype.hasOwnProperty.call(DEVELOPING, here) && modal) {
      var p = document.createElement('p');   // in a <p>: see START below
      p.className = 'bug-report dev-start';
      p.appendChild(devMark(here));
      var start = modal.querySelector('.bug-start');
      start.parentNode.insertBefore(p, start);
      done = true;
    }
    Object.keys(DEVELOPING).forEach(function (tool) {
      var card = document.querySelector('a.tool-card[href="' + tool + '/"]');
      if (!card) return;
      card.parentNode.classList.add('developing');
      card.parentNode.appendChild(devMark(tool));
      done = true;
    });
    if (!done) return;
    var style = document.createElement('style');
    style.textContent = DEV_CSS;
    document.head.insertBefore(style, document.head.firstChild);   // first, so a page's own rules win
    document.addEventListener('pointerdown', function (e) { if (showing && !showing.button.contains(e.target) && !showing.tip.contains(e.target)) hideTip(); }, true);
    window.addEventListener('scroll', hideTip, { capture: true, passive: true });
    window.addEventListener('resize', hideTip);
    // Escape closes the words first, then the window behind them.
    window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && showing) { hideTip(); e.stopPropagation(); } }, true);
  }

  // ---- Sending (also the home page's contact form)
  window.sendToInbox = function (text, details) {
    // No content type of its own: a plain text request, so no extra question to the server first.
    return fetch(INBOX, { method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', body: JSON.stringify({ text: text, details: String(details).slice(0, 16000) }) })
      .then(function (res) { if (!res.ok) throw new Error(res.status); });
  };

  // ---- The button and the text field in Settings
  var CSS = '.bug-report[hidden], .bug-report [hidden], .bug-open > :not(.modal-header, .bug-report) { display: none !important; }'
    + '.bug-panel { display: flex; flex-direction: column; gap: 10px; }'
    + '.bug-panel p { margin: 0; font-size: 14px; line-height: 1.45; text-align: justify; text-wrap: wrap; -webkit-hyphens: auto; hyphens: auto; }'
    + '.bug-panel label { font-size: 16px; font-weight: 600; }'
    + '.bug-panel textarea { box-sizing: border-box; width: 100%; height: clamp(84px, 20dvh, 180px); resize: vertical; padding: 10px 12px; border: 1px solid var(--border-panel); border-radius: min(var(--radius-control), 14px); background: var(--bg-page); color: inherit; font: inherit; font-size: 16px; line-height: 1.45; text-align: left; overscroll-behavior: contain; user-select: text; -webkit-user-select: text; touch-action: auto; }'
    + '.bug-panel textarea:focus-visible, .bug-panel summary:focus-visible { outline: 2px solid var(--color-right); outline-offset: 2px; }'
    + '.bug-privacy { color: inherit; font-weight: 700; text-underline-offset: 3px; }'
    + '.bug-panel summary { padding: 10px 0; font-size: 14px; cursor: pointer; }'
    + '.bug-panel details textarea { height: clamp(110px, 30dvh, 300px); margin-top: 8px; font: 13px/1.5 ui-monospace, Menlo, monospace; }'
    + '@media (min-width: 900px) { .bug-panel details textarea { height: clamp(110px, 18dvh, 300px); } }'   // Send stays in view
    + '@media (pointer: coarse) { .bug-panel details textarea { font-size: 16px; } }'   // smaller, and an iPhone zooms in
    + '.bug-panel .bug-status { min-height: 1.45em; font-weight: 600; }'
    + '.bug-start { display: flex; margin: 0 0 0 auto; } .bug-start[hidden] { display: none; }'
    + '.bug-start button { display: grid; place-items: center; width: 44px; height: 44px; padding: 0; border: 0; background: none; color: inherit; opacity: 0.75; cursor: pointer; }'
    + '.bug-start svg { width: 20px; height: 20px; }'
    + '.bug-start button:focus-visible { opacity: 1; outline: 2px solid var(--color-right); outline-offset: -2px; }'
    + '@media (hover: hover) { .bug-start button:hover { opacity: 1; } }'
    + '.bug-start button:active { opacity: 1; border-radius: 50%; background: color-mix(in srgb, currentColor 16%, transparent); }'
    + '.bug-actions { display: flex; gap: 10px; } .bug-actions button { flex: 1; margin: 0; }'
    // No dropdown lists while the report is open, so the window itself can scroll.
    + '.bug-open.bug-open { overflow-x: hidden; overflow-y: auto; }';
  // In a <p> because modal.js puts the focus on a window's first control that isn't in one.
  var START = '<button type="button" data-i18n-aria="bugReport" aria-label="Report a bug"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 8a4 4 0 0 1 8 0M7 8h10v6a5 5 0 0 1-10 0zM12 8v11M3 12h4M17 12h4M4 5l3 3.5M20 5l-3 3.5M4 20l3.6-3.5M20 20l-3.6-3.5"/></svg></button>';
  var HTML = '<label for="bug-text" data-i18n="bugAsk">What went wrong?</label>'
    + '<textarea id="bug-text" tabindex="0" maxlength="4000" autocapitalize="sentences"></textarea>'
    + '<p data-i18n="bugNote">With your words we send the page you are on, your browser and screen size, this page’s settings, any errors, and the last 20 things you tapped, pressed or changed here. Never your sound, your pictures, your songs or other text you typed.</p>'
    + '<details><summary tabindex="0" data-i18n="bugWith">See and change what is sent</summary>'
    + '<p data-i18n="bugWithNote">This is all of it. Delete anything you don’t want to share, or everything.</p>'
    + '<textarea class="bug-details" tabindex="0" spellcheck="false" data-i18n-aria="bugWith" aria-label="See and change what is sent"></textarea></details>'
    + '<p><span data-i18n="bugAnon">Drephie can’t reply, so please leave out names and contact details.</span> <a class="bug-privacy" target="_blank" rel="noopener" data-i18n="privacyLink">Privacy</a></p>'
    + '<p class="bug-status" role="status"><span data-say="sending" data-i18n="bugSending" hidden>Sending…</span><span data-say="sent" data-i18n="bugSent" hidden>Sent. Thank you!</span><span data-say="fail" data-i18n="bugFail" hidden>It couldn’t be sent. Check your connection and try again, or copy it.</span><span data-say="copied" data-i18n="bugCopied" hidden>Copied</span></p>'
    + '<div class="bug-actions"><button type="button" class="btn settings-action-btn bug-back" data-i18n="bugBack">Back</button>'
    + '<button type="button" class="btn settings-action-btn bug-copy" data-i18n="bugCopy">Copy</button>'
    + '<button type="button" class="btn btn-primary settings-action-btn bug-send" data-i18n="bugSend">Send</button></div>';

  function build() {
    var modal = document.getElementById('settings-modal') || document.getElementById('controls-panel');
    if (!modal || modal.querySelector('.bug-report')) return;
    var style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    var start = document.createElement('p');
    start.className = 'bug-report bug-start';
    start.innerHTML = START;
    var close = modal.querySelector('.modal-header .close-btn');
    close.parentNode.insertBefore(start, close);
    var panel = document.createElement('div');
    panel.className = 'bug-report bug-panel';
    panel.hidden = true;
    panel.innerHTML = HTML;
    panel.querySelector('.bug-privacy').href = PRIVACY;
    modal.appendChild(panel);
    // The window's title says what is open: Settings, or Report a bug.
    var title = document.getElementById('settings-title'), names = null;
    if (title) {
      names = [document.createElement('span'), document.createElement('span')];
      names[0].textContent = title.textContent;
      names[0].setAttribute('data-i18n', title.getAttribute('data-i18n'));
      names[1].textContent = 'Report a bug';
      names[1].setAttribute('data-i18n', 'bugReport');
      names[1].hidden = true;
      title.removeAttribute('data-i18n');
      title.replaceChildren(names[0], names[1]);
    }
    var $ = function (sel) { return panel.querySelector(sel); };
    var field = $('#bug-text'), details = $('.bug-details'), send = $('.bug-send'), copy = $('.bug-copy');

    function say(what) {   // 'sending', 'sent', 'fail', 'copied' or nothing
      panel.querySelectorAll('[data-say]').forEach(function (el) { el.hidden = el.getAttribute('data-say') !== what; });
      send.disabled = what === 'sending';
    }
    function show(on) {
      modal.classList.toggle('bug-open', on);
      panel.hidden = !on;
      start.hidden = on;
      if (names) { names[0].hidden = on; names[1].hidden = !on; }
    }
    start.addEventListener('click', function () {
      // What was already written stays; what goes with it is gathered again.
      gather().then(function (text) {
        details.value = text;
        say('');
        send.hidden = !INBOX;
        copy.hidden = !!INBOX;
        $('details').open = false;
        show(true);
        modal.scrollTop = details.scrollTop = 0;
        // On a phone the keyboard would jump up over the window: it opens with a tap.
        (matchMedia('(pointer: coarse)').matches ? $('.bug-back') : field).focus({ preventScroll: true });
      });
    });
    $('.bug-back').addEventListener('click', function () { show(false); start.firstChild.focus({ preventScroll: true }); });
    send.addEventListener('click', function () {
      if (!field.value.trim()) { field.focus(); return; }
      say('sending');
      window.sendToInbox(field.value, details.value)
        .then(function () {
          field.value = '';
          copy.hidden = true;
          say('sent');
        })
        .catch(function () { copy.hidden = false; say('fail'); });
    });
    copy.addEventListener('click', function () {
      var text = field.value + '\n\n' + details.value;
      var byHand = function () {
        var all = document.createElement('textarea');
        all.value = text;
        panel.appendChild(all);
        all.select();
        if (document.execCommand('copy')) say('copied');
        all.remove();
        copy.focus({ preventScroll: true });
      };
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { say('copied'); }, byHand);
      else byHand();
    });
    field.addEventListener('input', function () { say(''); });
    // Letters typed here are not the tool's keys (piano keys, Space to start).
    panel.addEventListener('keydown', function (e) { if (e.key !== 'Escape' && e.key !== 'Tab') e.stopPropagation(); });
    // Settings closed: next time they open as Settings again.
    new MutationObserver(function () { if (!panel.hidden && getComputedStyle(modal).display === 'none') show(false); }).observe(modal, { attributes: true, attributeFilter: ['style', 'class'] });
  }
  // "interactive" comes after the page's HTML and before its module runs.
  function begin() { build(); addMarks(); }
  if (document.readyState === 'loading') document.addEventListener('readystatechange', begin, { once: true });
  else begin();
})();
