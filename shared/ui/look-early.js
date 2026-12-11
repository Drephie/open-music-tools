/* shared/ui/look-early.js: the saved theme before the first paint.
 *
 * A plain (not module) script, loaded as the first thing inside <body>:
 *   <body data-theme="liquid">
 *   <script src="../shared/ui/look-early.js"></script>
 * It runs before the page is drawn (the browser waits for the stylesheets above
 * it first), so the page never shows the default theme and then switches.
 * page.js's loadLook() decides the theme again once the page's module runs;
 * this file makes the same choice so nothing changes then:
 *   - a theme in THEMES is used as saved;
 *   - a seasonal theme only in its season and only on pages that offer it
 *     (<body data-seasonal>, as loadLook's { seasonal: true });
 *   - anything else stays the page's default, Liquid Glass.
 * It also colours the phone's top bar (meta theme-color) with the theme's page
 * colour at once, instead of when the module runs.
 * Keep THEMES and SEASONAL in step with page.js (tests/tools/run-theory-test.js
 * checks it).
 */
(function () {
  var THEMES = ['liquid', 'rouge', 'bw', 'retro', 'snap', 'pink', 'y2k'];
  var SEASONAL = [['christmas', 1201, 106]]; // [value, from MMDD, to MMDD], both days included
  var body = document.body;
  try {
    var look = JSON.parse(localStorage.getItem('open-music-tools.look.v1')) || {};
    var theme = look.theme;
    var ok = THEMES.indexOf(theme) >= 0;
    if (!ok && body.hasAttribute('data-seasonal')) {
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
})();
