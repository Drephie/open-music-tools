/* shared/ui/bug-report.js: "Report a bug", the small bug beside the × of every page's Settings.
 *
 * People write what went wrong and press Send. What was being done, where and
 * on what device goes with it: they can read and change that part first. It
 * lands in a private inbox (INBOX, see inbox/worker.js), and inbox/pull.py
 * brings the reports into bug-reports.txt to go through (Drephie, 2026-12-15).
 * Nothing leaves the device before Send is pressed. While INBOX is empty, or
 * when sending fails, the report can be copied instead.
 *
 * A plain (not module) script, loaded right after look-early.js at the top of
 * <body>, so it also catches errors that happen while the page starts:
 *   <script src="../shared/ui/bug-report.js"></script>
 * It needs no setup. It adds itself to #settings-modal (or Choordination's
 * #controls-panel) before the page's module runs, so the page's own i18n
 * translates it (bug… in strings.js). What goes with a report stays in English.
 *
 * It keeps a trail of the last TRAIL_MAX taps, drags, keys, changed controls,
 * page visits and errors. The trail is in sessionStorage, for this tab only: it
 * follows you from page to page, survives a crash and reload, and is gone when
 * the tab is closed. So a page too broken to open its Settings can be reported
 * from the home page. What is typed in a text field is never noted, only that
 * something was typed.
 */
(function () {
  var INBOX = 'https://bugs.openmusictools.workers.dev/';   // the Worker's address, ending in /
  var KEY = 'open-music-tools.trail', TRAIL_MAX = 60;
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
    + '.bug-panel p { margin: 0; font-size: 14px; line-height: 1.45; text-align: justify; text-wrap: wrap; -webkit-hyphens: auto; hyphens: auto; }'
    + '.bug-panel label { font-size: 16px; font-weight: 600; }'
    + '.bug-panel textarea { box-sizing: border-box; width: 100%; height: clamp(84px, 20dvh, 180px); resize: vertical; padding: 10px 12px; border: 1px solid var(--border-panel); border-radius: min(var(--radius-control), 14px); background: var(--bg-page); color: inherit; font: inherit; font-size: 16px; line-height: 1.45; text-align: left; overscroll-behavior: contain; user-select: text; -webkit-user-select: text; touch-action: auto; }'
    + '.bug-panel textarea:focus-visible, .bug-panel summary:focus-visible { outline: 2px solid var(--color-right); outline-offset: 2px; }'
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
    + '<p data-i18n="bugNote">Drephie reads every report. Please leave out names and contact details: there is no way to reply.</p>'
    + '<details><summary tabindex="0" data-i18n="bugWith">See what goes with it</summary>'
    + '<p data-i18n="bugWithNote">The page, your device, any errors and the last things you tapped. Delete anything you don’t want to share.</p>'
    + '<textarea class="bug-details" tabindex="0" spellcheck="false" data-i18n-aria="bugWith" aria-label="See what goes with it"></textarea></details>'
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
      // No content type of its own: a plain text request, so no extra question to the server first.
      fetch(INBOX, { method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', body: JSON.stringify({ text: field.value, details: details.value.slice(0, 16000) }) })
        .then(function (res) {
          if (!res.ok) throw new Error(res.status);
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
  if (document.readyState === 'loading') document.addEventListener('readystatechange', build, { once: true });
  else build();
})();
