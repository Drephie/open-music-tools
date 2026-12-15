/* shared/ui/bug-report.js: "Report a bug", the small bug beside the × of every page's Settings.
 *
 * Made for Drephie's own bug reports (2026-12-15): it fills a text field with
 * what was being done, where and on what device, to copy and paste to Claude.
 * Nothing is ever sent anywhere by this file.
 *
 * A plain (not module) script, loaded right after look-early.js at the top of
 * <body>, so it also catches errors that happen while the page starts:
 *   <script src="../shared/ui/bug-report.js"></script>
 * It needs no setup. It adds itself to #settings-modal (or Choordination's
 * #controls-panel) before the page's module runs, so the page's own i18n
 * translates it (bug… in strings.js). The report's text stays in English.
 *
 * It keeps a trail of the last TRAIL_MAX taps, drags, keys, changed controls,
 * page visits and errors. The trail is in sessionStorage, for this tab only: it
 * follows you from page to page, survives a crash and reload, and is gone when
 * the tab is closed. So a page too broken to open its Settings can be reported
 * from the home page. What is typed in a text field is never noted, only that
 * something was typed.
 */
(function () {
  var KEY = 'open-music-tools.trail', TRAIL_MAX = 60, MARK = '-- Gathered by the page --';
  var opened = Date.now(), trail = [], saving = 0;
  try { trail = JSON.parse(sessionStorage.getItem(KEY)) || []; } catch (e) { /* storage unavailable: this page only */ }

  function save() {
    saving = 0;
    try { sessionStorage.setItem(KEY, JSON.stringify(trail)); } catch (e) { /* storage unavailable */ }
  }
  // Each entry: { t: time, p: page, x: text, n: times in a row, e: 1 for an error }
  function note(text, isError) {
    var last = trail[trail.length - 1], page = location.pathname;
    text = String(text).slice(0, 300);
    if (last && last.x === text && last.p === page) { last.n = (last.n || 1) + 1; last.t = Date.now(); }
    else trail.push({ t: Date.now(), p: page, x: text, e: isError ? 1 : 0 });
    // Errors that repeat endlessly don't push the actions out, nor the other way round.
    var same = trail.filter(function (a) { return !!a.e === !!isError; });
    if (same.length > (isError ? 20 : TRAIL_MAX)) trail.splice(trail.indexOf(same[0]), 1);
    if (isError) { clearTimeout(saving); save(); } else if (!saving) saving = setTimeout(save, 400);
  }

  // ---- What is happening on the page
  var CONTROLS = 'button, a, input, select, textarea, summary, canvas, video, [role="button"], [role="tab"], [role="option"], [role="radio"], [role="slider"], [role="switch"], [tabindex="0"]';
  var isText = function (el) { return el.matches('textarea, [contenteditable], input:not([type]), input[type="text"], input[type="search"], input[type="url"], input[type="number"], input[type="email"]'); };
  var own = function (el) { return !!(el && el.closest && el.closest('.bug-report')); };
  var tidy = function (s, max) { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > max ? s.slice(0, max) + '…' : s; };
  function nameOf(el) {
    var where = el.id ? '#' + el.id : el.classList && el.classList[0] ? '.' + el.classList[0] : '';
    var label = el.getAttribute('aria-label') || (el.labels && el.labels[0] && el.labels[0].innerText) || (el.matches(CONTROLS) && !el.matches('input, select, textarea') && el.innerText) || '';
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
    if (isText(el) && el.type !== 'number') return el.value ? '(text, ' + el.value.length + ' characters)' : '(empty)';
    if (el.tagName === 'SELECT') return tidy(el.selectedOptions[0] ? el.selectedOptions[0].textContent : '', 40);
    return el.value;
  }
  listen('change', function (e) { if (e.target.matches && !own(e.target)) note('set ' + nameOf(e.target) + ' to ' + valueOf(e.target)); });
  listen('online', function () { note('back online'); });
  listen('offline', function () { note('went offline'); });
  document.addEventListener('visibilitychange', function () { note(document.hidden ? 'left the tab or locked the screen' : 'came back to the tab'); if (document.hidden) save(); });
  window.addEventListener('pagehide', save);
  window.addEventListener('resize', function () {
    var turned = innerWidth > innerHeight ? 'sideways' : 'upright';
    if (turned !== way) note('screen now ' + turned + ' (' + innerWidth + ' × ' + innerHeight + ')');
    way = turned;
  });
  var way = innerWidth > innerHeight ? 'sideways' : 'upright';

  // ---- What went wrong
  listen('error', function (e) {
    var el = e.target;
    if (el && el !== window && el.tagName) note('could not load ' + (el.src || el.href || nameOf(el)), true);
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
  var nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
  note('opened the page' + (nav && nav.type !== 'navigate' ? ' (' + nav.type.replace('_', ' ') + ')' : ''));

  // ---- The report
  var pad = function (n) { return String(n).padStart(2, '0'); };
  var clock = function (ms) { var d = new Date(ms); return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); };
  var lines = function (list) {
    return list.map(function (a) { return clock(a.t) + '  ' + a.p + '  ' + a.x + (a.n > 1 ? ' (×' + a.n + ')' : ''); }).join('\n') || 'none';
  };
  function permission(name) {
    try { return navigator.permissions.query({ name: name }).then(function (p) { return p.state; }, function () { return 'unknown'; }); } catch (e) { return Promise.resolve('unknown'); }
  }
  function version() {
    try { return caches.keys().then(function (k) { return k.filter(function (n) { return /^open-music-tools-v\d/.test(n); }).join(', ') || 'not saved for offline yet'; }, function () { return 'unknown'; }); } catch (e) { return Promise.resolve('unknown'); }
  }
  function gather() {
    var d = new Date(), all = function (sel) { return [].slice.call(document.querySelectorAll(sel)).filter(function (el) { return !own(el); }); };
    var controls = all('input, select, textarea').filter(function (el) { return el.id || el.labels && el.labels.length; }).map(function (el) { return (el.id || tidy(el.labels[0].innerText, 30)) + ' = ' + valueOf(el); });
    var pressed = all('[aria-pressed="true"], [aria-checked="true"], [aria-selected="true"], [aria-current]').filter(function (el) { return el.offsetParent && el.getAttribute('role') !== 'option'; }).map(nameOf);
    var screenText = tidy((document.querySelector('main') || document.body).innerText, 600);
    return Promise.all([version(), permission('microphone'), permission('camera')]).then(function (r) {
      return [
        MARK,
        'Page: ' + document.title + ' | ' + location.origin + location.pathname,
        'When: ' + d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + clock(d) + ', page open for ' + Math.round((d - opened) / 1000) + ' s',
        'Version: ' + r[0],
        'Look: ' + document.body.getAttribute('data-theme') + ', ' + document.documentElement.lang,
        'Screen: ' + innerWidth + ' × ' + innerHeight + ' at ' + devicePixelRatio + 'x, ' + (navigator.maxTouchPoints ? 'touch' : 'no touch') + (matchMedia('(display-mode: standalone)').matches ? ', installed app' : ''),
        'Browser: ' + navigator.userAgent,
        'Online: ' + (navigator.onLine ? 'yes' : 'no') + ' | Microphone: ' + r[1] + ' | Camera: ' + r[2] + (window.Tone && window.Tone.context ? ' | Sound: ' + window.Tone.context.state : ''),
        '', 'Errors and warnings:', lines(trail.filter(function (a) { return a.e; })),
        '', 'What I did, newest last:', lines(trail.filter(function (a) { return !a.e; })),
        '', 'Controls: ' + (controls.slice(0, 80).join('; ') || 'none'),
        'Switched on: ' + (pressed.slice(0, 30).join('; ') || 'none'),
        '', 'On screen: ' + screenText,
      ].join('\n');
    });
  }

  // ---- The button and the text field in Settings
  var CSS = '.bug-report[hidden], .bug-report [hidden], .bug-open > :not(.modal-header, .bug-report) { display: none !important; }'
    + '.bug-panel { display: flex; flex-direction: column; gap: 10px; }'
    + '.bug-panel p { margin: 0; font-size: 14px; line-height: 1.45; text-align: left; }'
    + '.bug-panel textarea { box-sizing: border-box; width: 100%; height: clamp(110px, 42dvh, 420px); resize: vertical; padding: 10px 12px; border: 1px solid var(--border-panel); border-radius: min(var(--radius-control), 14px); background: var(--bg-page); color: inherit; font: 13px/1.5 ui-monospace, Menlo, monospace; text-align: left; overscroll-behavior: contain; user-select: text; -webkit-user-select: text; touch-action: auto; }'
    + '.bug-panel textarea:focus-visible { outline: 2px solid var(--color-right); outline-offset: 2px; }'
    + '@media (pointer: coarse) { .bug-panel textarea { font-size: 16px; } }'   // smaller, and an iPhone zooms in
    + '.bug-start { display: flex; margin: 0 0 0 auto; } .bug-start[hidden] { display: none; }'
    + '.bug-start button { display: grid; place-items: center; width: 44px; height: 44px; padding: 0; border: 0; background: none; color: inherit; opacity: 0.75; cursor: pointer; }'
    + '.bug-start svg { width: 20px; height: 20px; }'
    + '.bug-start button:focus-visible { opacity: 1; outline: 2px solid var(--color-right); outline-offset: -2px; }'
    + '@media (hover: hover) { .bug-start button:hover { opacity: 1; } }'
    + '.bug-actions { display: flex; gap: 10px; } .bug-actions button { flex: 1; margin: 0; }'
    // No dropdown lists while the report is open, so the window itself can scroll.
    + '.bug-open.bug-open { overflow-x: hidden; overflow-y: auto; }'
    + '@media (max-height: 480px) { .bug-panel p { display: none; } }';
  // In a <p> because modal.js puts the focus on a window's first control that isn't in one.
  var START = '<button type="button" data-i18n-aria="bugReport" aria-label="Report a bug"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 8a4 4 0 0 1 8 0M7 8h10v6a5 5 0 0 1-10 0zM12 8v11M3 12h4M17 12h4M4 5l3 3.5M20 5l-3 3.5M4 20l3.6-3.5M20 20l-3.6-3.5"/></svg></button>';
  var HTML = '<p data-i18n="bugNote">Write what went wrong on the first line, then copy it all. Nothing is sent: it stays on your device until you paste it somewhere.</p>'
    + '<textarea tabindex="0" spellcheck="false" autocapitalize="sentences" data-i18n-aria="bugReport" aria-label="Report a bug"></textarea>'
    + '<div class="bug-actions"><button type="button" class="btn settings-action-btn bug-back" data-i18n="bugBack">Back</button>'
    + '<button type="button" class="btn btn-primary settings-action-btn bug-copy"><span data-i18n="bugCopy">Copy</span><span role="status"><span class="bug-done" data-i18n="bugCopied" hidden>Copied</span></span></button></div>';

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
    modal.appendChild(panel);
    var $ = function (sel) { return panel.querySelector(sel); };
    var field = $('textarea'), copyLabel = $('.bug-copy > span'), done = $('.bug-done'), timer;

    function copied(yes) { clearTimeout(timer); copyLabel.hidden = yes; done.hidden = !yes; if (yes) timer = setTimeout(copied, 2500, false); }
    function show(on) {
      modal.classList.toggle('bug-open', on);
      panel.hidden = !on;
      start.hidden = on;
      copied(false);
    }
    start.addEventListener('click', function () {
      // What was already written above the line stays; the rest is gathered again.
      var written = field.value.indexOf(MARK) > 0 ? field.value.split(MARK)[0] : 'What went wrong: \n\n';
      gather().then(function (text) {
        field.value = written + text;
        show(true);
        modal.scrollTop = field.scrollTop = 0;
        var end = written.replace(/\s+$/, '').length;
        if (written.charAt(end) === ' ') end++;
        // On a phone the keyboard would cover the report: it opens with a tap.
        if (matchMedia('(pointer: coarse)').matches) $('.bug-back').focus({ preventScroll: true });
        else { field.focus({ preventScroll: true }); field.setSelectionRange(end, end); }
      });
    });
    $('.bug-back').addEventListener('click', function () { show(false); start.firstChild.focus({ preventScroll: true }); });
    $('.bug-copy').addEventListener('click', function () {
      var byHand = function () { field.focus(); field.select(); if (document.execCommand('copy')) copied(true); };
      if (navigator.clipboard) navigator.clipboard.writeText(field.value).then(function () { copied(true); }, byHand);
      else byHand();
    });
    // Letters typed here are not the tool's keys (piano keys, Space to start).
    panel.addEventListener('keydown', function (e) { if (e.key !== 'Escape' && e.key !== 'Tab') e.stopPropagation(); });
    // Settings closed: next time they open as Settings again.
    new MutationObserver(function () { if (!panel.hidden && getComputedStyle(modal).display === 'none') show(false); }).observe(modal, { attributes: true, attributeFilter: ['style', 'class'] });
  }
  // "interactive" comes after the page's HTML and before its module runs.
  if (document.readyState === 'loading') document.addEventListener('readystatechange', build, { once: true });
  else build();
})();
