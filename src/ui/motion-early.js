(function () {
  var root = document.documentElement, choice = null;
  root.setAttribute('data-js', '');
  try { choice = localStorage.getItem('motion'); } catch (e) {}
  function webgl2() {
    try {
      var g = document.createElement('canvas').getContext('webgl2');
      if (!g) return false;
      var x = g.getExtension('WEBGL_lose_context');
      if (x) x.loseContext();
      return true;
    } catch (e) { return false; }
  }
  var wanted = choice === 'on' || (choice !== 'off' && !matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (wanted && webgl2()) root.setAttribute('data-motion', 'on');
  // where the visitor is, until the page's own script says so: the small map belongs to the stops after the landing page
  if (!location.hash) root.setAttribute('data-now', 'landing');
  window.canMove = webgl2;
  window.lapPictures = function (picture) {
    var on = root.getAttribute('data-motion') === 'on';
    picture.querySelectorAll('source').forEach(function (s) {
      var media = s.getAttribute('data-lap-media'), sizes = s.getAttribute('data-lap-sizes');
      if (media) s.media = on ? media : 'not all';
      if (sizes) {
        if (!s.stillSizes) s.stillSizes = s.sizes;
        s.sizes = on ? sizes : s.stillSizes;
      }
    });
  };
})();
