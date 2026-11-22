/* FlexLex — theme switching.
 *
 * Load this in <head>, BEFORE any stylesheet paints, so a dark-mode visitor
 * never gets a white flash. It is deliberately tiny and synchronous.
 *
 * Order of precedence: the visitor's saved choice, then their OS setting.
 * "system" is a real, resettable state — not just "whatever we guessed".
 */
(function () {
  var KEY = 'flexlex-theme';

  /* DARK ONLY: the public site shows the dark theme only and hides every
     theme switch (fx.css §60). The light theme and the switch stay fully
     built: set this to false to bring both back. */
  var DARK_ONLY = true;
  if (DARK_ONLY) {
    document.documentElement.setAttribute('data-theme', 'dark');
    document.documentElement.classList.add('dark-only');
  }

  /* Dark form controls and scrollbars from the very first frame. */
  if (DARK_ONLY && !document.querySelector('meta[name="color-scheme"]')) {
    var cs = document.createElement('meta');
    cs.name = 'color-scheme';
    cs.content = 'dark';
    document.head.appendChild(cs);
  }

  /* Same home-screen / tab icons on every page (the /create and /s heads
     only list favicon.ico). Static copies in each <head> are better for
     crawlers; this keeps saved shortcuts consistent meanwhile. */
  (function () {
    function add(rel, sizes, type) {
      var l = document.createElement('link');
      l.rel = rel; l.sizes = sizes; l.href = '/flx-logo.png';
      if (type) l.type = type;
      document.head.appendChild(l);
    }
    if (!document.querySelector('link[rel="apple-touch-icon"]')) add('apple-touch-icon', '180x180');
    if (!document.querySelector('link[rel="icon"][type="image/png"]')) add('icon', '192x192', 'image/png');
    if (!document.querySelector('meta[name="theme-color"]')) {
      var tc = document.createElement('meta');
      tc.name = 'theme-color';
      tc.content = '#0F1218';
      document.head.appendChild(tc);
    }
  })();

  /* The nav paints in its final glass-island form on the first frame.
     fx.js (end of <body>) used to add .is-island late, so the bar first
     drew as the old flat strip, then grew and pushed <main> down: a
     layout shift on every page. The same choice fx.js makes (navMode(),
     default "top") is stamped here, and the island class goes onto #nav
     the moment the parser creates it — before any paint. fx.js paint()
     then re-applies the same classes, harmlessly. */
  (function () {
    var root = document.documentElement;
    var q = /[?&]nav=(rail|top)\b/.exec(location.search);
    var mode = q ? q[1] : (root.getAttribute('data-nav') === 'rail' ? 'rail' : 'top');
    root.setAttribute('data-nav', mode);
    if (mode !== 'top' || !window.MutationObserver) return;
    var mo;
    function hit() {
      var nav = document.getElementById('nav');
      if (!nav) return false;
      nav.classList.add('is-island');
      return true;
    }
    if (hit()) return;
    mo = new MutationObserver(function () { if (hit()) mo.disconnect(); });
    mo.observe(root, { childList: true, subtree: true });
    document.addEventListener('DOMContentLoaded', function () { hit(); mo.disconnect(); });
  })();

  function saved() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }

  /* Page-to-page view transitions: the nav carries its view-transition-name
     (fx.css §50) only while one runs, so the rest of the time its glass can
     blur what is behind it. Registered here, in <head>, so pagereveal is
     never missed. */
  (function () {
    var root = document.documentElement;
    function off() { root.classList.remove('fx-vt'); }
    /* Back / forward through history plays the page change in reverse
       (system.css reads the "back" type), so the motion matches the
       direction the visitor is travelling. */
    function direction(e) {
      try {
        var act = e.activation || (window.navigation && navigation.activation);
        if (!act || act.navigationType !== 'traverse' || !act.from || !act.entry) return 'forward';
        return act.entry.index < act.from.index ? 'back' : 'forward';
      } catch (x) { return 'forward'; }
    }
    function on(e) {
      if (!e.viewTransition) return;
      root.classList.add('fx-vt');
      try { if (e.viewTransition.types) e.viewTransition.types.add(direction(e)); } catch (x) { /* older Chromium */ }
      e.viewTransition.finished.then(off, off);
    }
    window.addEventListener('pageswap', on);
    window.addEventListener('pagereveal', on);
    window.addEventListener('pageshow', function (e) { if (e.persisted) off(); });
  })();

  /* Applied immediately, before first paint. */
  var pref = DARK_ONLY ? null : saved();
  if (pref === 'dark' || pref === 'light') {
    document.documentElement.setAttribute('data-theme', pref);
  }

  function systemIsDark() {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  }

  /* What the visitor is actually looking at right now. */
  function active() {
    var set = document.documentElement.getAttribute('data-theme');
    if (set) return set;
    return systemIsDark() ? 'dark' : 'light';
  }

  function apply(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem(KEY, theme); } catch (e) { /* private mode — fine */ }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0F1218' : '#F4F6FA');
  }

  window.FlexLexTheme = {
    active: active,
    toggle: function () {
      if (DARK_ONLY) return;
      apply(active() === 'dark' ? 'light' : 'dark');
    },
    /* Wire up every .theme-btn / [data-theme-toggle] on the page (the nav
       one and the footer one). Safe to call more than once. */
    mount: function () {
      var meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', active() === 'dark' ? '#0F1218' : '#F4F6FA');

      if (DARK_ONLY) return;
      document.querySelectorAll('.theme-btn, [data-theme-toggle]').forEach(function (btn) {
        if (btn.dataset.mounted) return;
        btn.dataset.mounted = '1';
        btn.setAttribute('aria-label', 'Switch theme');
        btn.addEventListener('click', function () {
          window.FlexLexTheme.toggle();
          btn.setAttribute('aria-label', 'Switch theme');
        });
      });
    }
  };

  /* Follow the OS while the visitor hasn't expressed a preference. */
  if (window.matchMedia && !DARK_ONLY) {
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    var onChange = function () {
      if (!saved()) {
        document.documentElement.removeAttribute('data-theme');
        var meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute('content', systemIsDark() ? '#0F1218' : '#F4F6FA');
      }
    };
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else if (mq.addListener) mq.addListener(onChange);
  }

  /* Icons stay invisible (theme.css) until the Material Symbols subset has
     loaded, then fade in — never a flash of ligature words. The stylesheet
     that declares the font may not be parsed yet when this runs, so an
     empty answer is retried briefly; 2.5s is the safety net. */
  (function () {
    var html = document.documentElement, done = false;
    function ready() { if (!done) { done = true; html.classList.add('fx-icons'); } }
    setTimeout(ready, 2500);
    if (!document.fonts || !document.fonts.load) { ready(); return; }
    function tryLoad(n) {
      document.fonts.load('20px "Material Symbols Rounded"').then(function (faces) {
        if (faces && faces.length) ready();
        else if (n < 60) setTimeout(function () { tryLoad(n + 1); }, 50);
      }, function () { /* the timer shows them anyway */ });
    }
    tryLoad(0);
  })();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { window.FlexLexTheme.mount(); });
  } else {
    window.FlexLexTheme.mount();
  }
})();
