/* vocal-tuner/view-early.js: the view (Tuner or Graph) before the first paint.
 *
 * A plain (not module) script, loaded inside <body> right after look-early.js.
 * It sets body[data-view] so the page never shows the Tuner and then jumps to the
 * Graph: ?view=graph (the old Pitch Detector address) wins, then the view this
 * device used last. vocal-tuner.js makes the same choice again when it starts.
 */
(function () {
  var view = 'tuner';
  try {
    var asked = new URLSearchParams(location.search).get('view');
    var saved = (JSON.parse(localStorage.getItem('vocal-tuner.settings.v1')) || {}).view;
    if (asked === 'graph' || asked === 'tuner') view = asked;
    else if (saved === 'graph') view = 'graph';
  } catch (e) { /* storage unavailable: the Tuner */ }
  document.body.setAttribute('data-view', view);
})();
