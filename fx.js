/* FlexLex — FX layer (2026-11-19). Pairs with fx.css.
 *
 * Every block is additive and guarded: if an element it needs is missing
 * (e.g. on /features/), it returns. Nothing here is needed to read or use
 * the page; under prefers-reduced-motion most of it never starts.
 */
(function () {
  'use strict';
  var mq = function (q) { return window.matchMedia && window.matchMedia(q).matches; };
  // Motion policy: entrances, reveals and tap feedback always run. `calm`
  // (OS "reduce motion") only stops ambient loops, tilt and the magnet.
  var calm = mq('(prefers-reduced-motion: reduce)');
  var reduced = false;
  var fine = mq('(hover: hover) and (pointer: fine)');
  var PLAY = 'https://play.google.com/store/apps/details?id=com.flexlex.app';
  var COLORS = ['#58CC02', '#1CB0F6', '#A560E8', '#12B6A0', '#FF9600', '#FF4B4B', '#4F6BED', '#FFC800'];

  function sym(name, cls) {
    return '<span class="sym' + (cls ? ' ' + cls : '') + '" aria-hidden="true">' + name + '</span>';
  }

  // ═══ §51 · Icon ligatures stay out of accessible names (batch 3/3) ═══
  // A Material glyph is a word ("play_arrow") drawn by the font, so a
  // screen reader read it out as part of every button and link name. Each
  // .sym is decoration: hidden from the accessibility tree and never
  // machine-translated. The mode modal is drawn later by modes.js and keeps
  // redrawing its demo, so it is re-run there: on open, then by an observer
  // on the modal root only.
  (function () {
    function hide(root) {
      var list = (root || document).querySelectorAll('.sym:not([aria-hidden])');
      for (var i = 0; i < list.length; i++) {
        list[i].setAttribute('aria-hidden', 'true');
        list[i].setAttribute('translate', 'no');
      }
    }
    hide(document);
    // Late markup (the modal shell, the store dock, /s after decoding).
    window.addEventListener('load', function () { hide(document); });
    setTimeout(function () { hide(document); }, 1500);
    window.FlexLexHideSyms = hide;
    var watched = null, queued = false;
    function watch() {
      var mx = document.querySelector('.mx');
      if (!mx) return;
      hide(mx);
      if (watched === mx || !window.MutationObserver) return;
      watched = mx;
      new MutationObserver(function () {
        if (queued) return;
        queued = true;
        requestAnimationFrame(function () { queued = false; hide(mx); });
      }).observe(mx, { childList: true, subtree: true });
    }
    document.addEventListener('click', function (e) {
      if (e.target && e.target.closest && e.target.closest('[data-mode]')) {
        requestAnimationFrame(watch);
        setTimeout(watch, 120);
      }
    });
  })();

  // ── Split a heading's text nodes into .wd spans (elements stay whole) ──
  // A .nb ("no break") span is a nowrap phrase: its words still rise one
  // by one, but the span itself stays whole so the phrase never wraps.
  function splitWords(el) {
    if (!el || el.classList.contains('fx-words')) return;
    var n = 0;
    (function walk(host) {
    Array.prototype.slice.call(host.childNodes).forEach(function (node) {
      if (node.nodeType === 3) {
        var parts = node.textContent.split(/(\s+)/);
        var frag = document.createDocumentFragment();
        parts.forEach(function (p) {
          if (!p) return;
          if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(p)); return; }
          var s = document.createElement('span');
          s.className = 'wd';
          s.style.setProperty('--w', n++);
          s.textContent = p;
          frag.appendChild(s);
        });
        node.parentNode.replaceChild(frag, node);
      } else if (node.nodeType === 1 && node.classList.contains('nb')) {
        walk(node);
      } else if (node.nodeType === 1 && node.tagName !== 'BR') {
        if (!node.classList.contains('wd')) {
          node.classList.add('wd');
          node.style.setProperty('--w', n);
        }
        n++;
      }
    });
    })(el);
    el.classList.add('fx-words');
  }

  // Section headings rise word by word when their reveal fires.
  if (!reduced) {
    document.querySelectorAll('.section h2').forEach(splitWords);
  }
  var h1 = document.querySelector('.hero h1');
  if (h1 && h1.querySelector('.wd')) h1.classList.add('fx-words');

  // Once a staggered child has arrived, drop its delay so hover is instant.
  document.addEventListener('transitionend', function (e) {
    var t = e.target;
    if (t.hasAttribute && t.hasAttribute('data-reveal') && t.classList.contains('in') &&
        e.propertyName === 'opacity') {
      t.classList.add('fx-settled');
    }
  });

  // ── Nav: flat bar → glass island (phones, narrow screens), or → a
  //    vertical glass rail on the left (wide screens) that expands on hover
  //    to show labels and a few extra shortcuts. ──
  (function () {
    var nav = document.getElementById('nav');
    var inner = nav && nav.querySelector('.nav__inner');
    var links = document.getElementById('navLinks');
    if (!nav || !inner || !links) return;

    // The nav has ONE layout per screen size and never changes shape on
    // scroll (the old top-bar → rail morph read as strange):
    //   data-nav="rail" — a glass rail on the left (≥900px), a bottom tab
    //                     bar on phones, where a side rail would eat the page.
    //   data-nav="top"  — a floating glass bar with coloured icons, always.
    //                     The DEFAULT, picked by the owner on 2026-11-20.
    // The choice is the attribute on <html>; ?nav=rail|top overrides it.
    var wideMq = window.matchMedia ? window.matchMedia('(min-width: 900px)') : null;
    function wide() { return !!wideMq && wideMq.matches; }
    function navMode() {
      var q = /[?&]nav=(rail|top)\b/.exec(location.search);
      if (q) return q[1];
      return document.documentElement.getAttribute('data-nav') === 'rail' ? 'rail' : 'top';
    }

    // Every link gets an icon + a label span, so the same links can live
    // in a bar (labels only) or a rail (icons, labels on hover).
    // [href fragment, icon, drop colour] — the drop colours are the app's
    // own category hues, so the rail reads like the mode grid.
    var ICONS = [['modes', 'style', 'var(--cat-green)'], ['features', 'apps', 'var(--cat-blue)'], ['pricing', 'sell', 'var(--cat-purple)'],
                 ['create', 'add_circle', 'var(--cat-teal)'], ['faq', 'help', 'var(--cat-orange)'],
                 ['feedback', 'chat', 'var(--cat-pink)'], ['#top', 'arrow_upward', 'var(--cat-indigo)']];
    function find(href) {
      for (var i = 0; i < ICONS.length; i++) if (href.indexOf(ICONS[i][0]) !== -1) return ICONS[i];
      return [null, 'circle', 'var(--accent)'];
    }
    function iconFor(href) { return find(href)[1]; }
    // The Android robot, in Android green — the same one as the hero button.
    var DROID = '<svg class="nav__ico nav__droid" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      '<path d="M7.3 9.4 5.2 5.8M16.7 9.4l2.1-3.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path fill="currentColor" fill-rule="evenodd" d="M1.6 19.2a10.4 10.4 0 0 1 20.8 0zM6.6 14.6a1.35 1.35 0 1 0 2.7 0a1.35 1.35 0 1 0-2.7 0zM14.7 14.6a1.35 1.35 0 1 0 2.7 0a1.35 1.35 0 1 0-2.7 0z"/></svg>';
    function decorate(a, icon) {
      var label = document.createElement('span');
      label.className = 'nav__lbl';
      while (a.firstChild) label.appendChild(a.firstChild);
      a.innerHTML = icon === 'droid' ? DROID : sym(icon, 'nav__ico');
      a.appendChild(label);
    }
    var logo = inner.querySelector('.nav__logo');
    if (logo) {
      Array.prototype.slice.call(logo.childNodes).forEach(function (n) {
        if (n.nodeType === 3 && n.textContent.trim()) {
          var s = document.createElement('span');
          s.className = 'nav__lbl';
          s.textContent = n.textContent.trim();
          logo.replaceChild(s, n);
        }
      });
    }
    links.querySelectorAll('a').forEach(function (a) {
      if (!a.getAttribute('aria-label')) a.setAttribute('aria-label', a.textContent.trim());
      decorate(a, a.classList.contains('btn') ? 'droid' : iconFor(a.getAttribute('href') || ''));
    });
    var tb = links.querySelector('.theme-btn');
    if (tb) {
      var tl = document.createElement('span');
      tl.className = 'nav__lbl';
      tl.textContent = 'Theme';
      tb.appendChild(tl);
    }

    // Extra shortcuts that only the rail shows.
    var home = document.getElementById('faq') ? '' : '/';
    var goBtn = links.querySelector('a.btn');
    var goLi = goBtn ? goBtn.closest('li') : null;
    [['FAQ', home + '#faq', 'help'], ['Feedback', home + '#feedback', 'chat'], ['Back to top', '#top', 'arrow_upward']]
      .forEach(function (x) {
        var li = document.createElement('li');
        li.className = 'nav__extra';
        var a = document.createElement('a');
        a.href = x[1];
        a.setAttribute('aria-label', x[0]);
        a.innerHTML = sym(x[2], 'nav__ico') + '<span class="nav__lbl"></span>';
        a.lastChild.textContent = x[0];
        if (x[1] === '#top') {
          a.addEventListener('click', function (e) {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
          });
        }
        li.appendChild(a);
        links.insertBefore(li, goLi);
      });
    Array.prototype.forEach.call(links.children, function (li, i) { li.style.setProperty('--li', i); });
    links.querySelectorAll('a:not(.btn)').forEach(function (a) {
      a.style.setProperty('--dc', find(a.getAttribute('href') || '')[2]);
    });
    if (tb) tb.style.setProperty('--dc', 'var(--cat-indigo)');

    // Sliding hover pill: sideways in the bar, up and down in the rail.
    var pill = document.createElement('span');
    pill.className = 'nav__pill';
    pill.setAttribute('aria-hidden', 'true');
    links.appendChild(pill);
    // In the rail it is a water drop: it takes the colour of the item it is
    // on, stretches along its path when it travels, squashes as it lands,
    // and drips in from nothing when the pointer first arrives.
    var lastY = null, onItem = null;
    function wobble(dy) {
      if (reduced || !pill.animate) return;
      var k = Math.min(Math.abs(dy) / 150, 0.42);
      if (k < 0.04) return;
      pill.animate([
        { scale: '1 1' },
        { scale: (1 - k * 0.45).toFixed(3) + ' ' + (1 + k).toFixed(3), offset: 0.28 },
        { scale: (1 + k * 0.28).toFixed(3) + ' ' + (1 - k * 0.38).toFixed(3), offset: 0.62 },
        { scale: (1 - k * 0.08).toFixed(3) + ' ' + (1 + k * 0.1).toFixed(3), offset: 0.82 },
        { scale: '1 1' }
      ], { duration: 560, easing: 'ease-out' });
    }
    function drip() {
      if (reduced || !pill.animate) return;
      pill.animate([
        { scale: '.2 .2', opacity: 0 },
        { scale: '1.12 .9', opacity: 1, offset: 0.55 },
        { scale: '.96 1.06', offset: 0.8 },
        { scale: '1 1', opacity: 1 }
      ], { duration: 460, easing: 'cubic-bezier(.2,.9,.3,1)' });
    }
    if (fine) {
      links.querySelectorAll('a:not(.btn), .theme-btn').forEach(function (a) {
        a.addEventListener('mouseenter', function () {
          var lr = links.getBoundingClientRect(), r = a.getBoundingClientRect();
          var y = r.top - lr.top;
          var rail = nav.classList.contains('is-rail');
          var fresh = !links.classList.contains('has-pill');
          links.style.setProperty('--px', (r.left - lr.left) + 'px');
          links.style.setProperty('--py', y + 'px');
          links.style.setProperty('--pw', r.width + 'px');
          links.style.setProperty('--ph', r.height + 'px');
          links.style.setProperty('--dc', a.style.getPropertyValue('--dc') || 'var(--accent)');
          if (onItem) onItem.classList.remove('is-drop');
          a.classList.add('is-drop');
          onItem = a;
          if (fresh) {
            // Jump straight to the item, then drip in there.
            pill.style.transition = 'none';
            void pill.offsetWidth;
            pill.style.transition = '';
          }
          links.classList.add('has-pill');
          if (rail) {
            if (fresh || lastY === null) drip(); else wobble(y - lastY);
          }
          lastY = y;
        });
      });
      links.addEventListener('mouseleave', function () {
        links.classList.remove('has-pill');
        if (onItem) { onItem.classList.remove('is-drop'); onItem = null; }
        lastY = null;
      });
    }

    // Short labels for the phone tab bar, and a theme button for the top of
    // the page there (the tab bar has no room for it).
    links.querySelectorAll('a').forEach(function (a) {
      var h = a.getAttribute('href') || '';
      var s = a.classList.contains('btn') ? 'Get app' : /modes/.test(h) ? 'Modes' : /create/.test(h) ? 'Create' : null;
      if (s) {
        a.setAttribute('data-short', s);
        var sh = document.createElement('span');
        sh.className = 'nav__short';
        sh.textContent = s;
        a.appendChild(sh);
      }
      if (/pricing/.test(h)) a.closest('li').classList.add('nav__no-tab');
    });
    if (tb) {
      tb.closest('li').classList.add('nav__no-tab');
      var tb2 = tb.cloneNode(true);
      tb2.removeAttribute('data-mounted');
      tb2.classList.add('nav__theme-top');
      var tl2 = tb2.querySelector('.nav__lbl');
      if (tl2) tl2.remove();
      inner.insertBefore(tb2, links);
      if (window.FlexLexTheme) window.FlexLexTheme.mount();
    }

    // ── One layout per mode + screen size; nothing switches on scroll ──
    var state = null;
    function paint() {
      var mode = navMode();
      document.documentElement.setAttribute('data-nav', mode);
      var next = mode === 'top' ? 'island' : (wide() ? 'rail' : 'tabs');
      if (next === state) return;
      nav.classList.toggle('is-island', next !== 'tabs');
      nav.classList.toggle('is-rail', next === 'rail');
      nav.classList.toggle('is-tabs', next === 'tabs');
      document.body.classList.toggle('fx-rail', next === 'rail');
      document.body.classList.toggle('fx-tabs', next === 'tabs');
      links.classList.remove('has-pill', 'open');
      var t = document.getElementById('navToggle');
      if (t) t.setAttribute('aria-expanded', 'false');
      state = next;
    }
    if (wideMq && wideMq.addEventListener) wideMq.addEventListener('change', paint);
    // For the preview page: FlexLexNav.set('rail' | 'top').
    window.FlexLexNav = {
      set: function (m) { document.documentElement.setAttribute('data-nav', m); state = null; paint(); }
    };
    paint();
  })();

  // ── Icons: hand-drawn duotone set for the mode tiles + feature cards ──
  // Replaces the Material glyph inside .modes .tile-ico and .fcard__ico.
  // Every icon is a 24×24 drawing in three inks: .w solid white, .w2 white
  // at 55%, and .c / .cs cut-outs in the chip's own deep colour (--g2), so
  // the icon reads as carved out of the gradient rather than pasted on.
  // [svg body, gradient from, gradient to] keyed by the old glyph name.
  var ICONS = {
    // Flashcards — two cards, the back one tilted
    style: ['<rect class="w2" x="7.6" y="2.6" width="12" height="15.5" rx="2.6" transform="rotate(14 13.6 10.3)"/>' +
            '<rect class="w" x="3.6" y="5.6" width="12" height="15.6" rx="2.6"/>' +
            '<rect class="c" x="6.4" y="10.6" width="6.4" height="1.9" rx=".95"/>' +
            '<rect class="c" x="6.4" y="14.2" width="4.2" height="1.9" rx=".95" opacity=".55"/>',
            '#5EE04A', '#14A957'],
    // Write — a pencil over a written line
    stylus_note: ['<rect class="w2" x="3" y="19.2" width="18" height="2.2" rx="1.1"/>' +
            '<path class="w" d="M15.9 2.9a2.1 2.1 0 0 1 3 0l1.6 1.6a2.1 2.1 0 0 1 0 3L9.3 18.7l-5 1.3 1.3-5z"/>' +
            '<path class="c" d="M5.6 15l3.7 3.7-5 1.3z"/>' +
            '<path class="cs" d="M14.2 4.7l4.5 4.5"/>',
            '#38C8FF', '#2563EB'],
    // Multi Choice — three answers, the first ticked
    checklist: ['<circle class="w" cx="6.2" cy="6" r="3.3"/>' +
            '<path class="cs" d="M4.7 6.1l1.1 1.1 2-2.2"/>' +
            '<rect class="w" x="11.4" y="4.7" width="9.6" height="2.6" rx="1.3"/>' +
            '<circle class="w2" cx="6.2" cy="12" r="3.3"/><rect class="w2" x="11.4" y="10.7" width="7.6" height="2.6" rx="1.3"/>' +
            '<circle class="w2" cx="6.2" cy="18" r="3.3"/><rect class="w2" x="11.4" y="16.7" width="8.6" height="2.6" rx="1.3"/>',
            '#C27BFF', '#7C3AED'],
    // Test — clipboard with a check
    assignment: ['<rect class="w" x="4.5" y="3.8" width="15" height="17.7" rx="2.8"/>' +
            '<rect class="c" x="8.5" y="2.2" width="7" height="4" rx="1.6"/>' +
            '<rect class="w2" x="9.6" y="3.2" width="4.8" height="2" rx="1"/>' +
            '<path class="cs" d="M8.6 13.4l2.3 2.3 4.6-4.8"/>',
            '#2EE6C5', '#0E9F94'],
    // Match — a 2×2 grid with one pair joined
    extension: ['<rect class="w2" x="13" y="3" width="8" height="8" rx="2.2"/>' +
            '<rect class="w2" x="3" y="13" width="8" height="8" rx="2.2"/>' +
            '<path class="ws2" d="M11 7h1.8a3 3 0 0 1 3 3v3"/>' +
            '<rect class="w" x="3" y="3" width="8" height="8" rx="2.2"/>' +
            '<rect class="w" x="13" y="13" width="8" height="8" rx="2.2"/>',
            '#FFB52E', '#FF6A13'],
    // Rush — a bolt with speed lines
    bolt: ['<rect class="w2" x="1.8" y="7" width="4.4" height="2" rx="1"/>' +
            '<rect class="w2" x="1" y="11" width="3.6" height="2" rx="1"/>' +
            '<rect class="w2" x="2.4" y="15" width="3" height="2" rx="1"/>' +
            '<path class="w" d="M14.6 1.8 6.9 13a.8.8 0 0 0 .7 1.3h4.6l-1.5 7.2c-.2.8.8 1.2 1.3.6l7.8-11.3a.8.8 0 0 0-.7-1.3h-4.5l1.4-7c.2-.8-.9-1.3-1.4-.7z"/>',
            '#FF6B9A', '#E5245E'],
    // Spell — letter tiles, the first one showing "A"
    graphic_eq: ['<rect class="w2" x="13.2" y="6" width="8.6" height="12" rx="2.4"/>' +
            '<rect class="w" x="2.2" y="5" width="9.6" height="14" rx="2.6"/>' +
            '<path class="cs" d="M4.7 15.6 7 8.6l2.3 7M5.6 13.1h2.8"/>' +
            '<rect class="c" x="15.3" y="14.4" width="4.4" height="1.6" rx=".8" opacity=".9"/>',
            '#7E8BFF', '#4338CA'],
    // Learn — mortarboard with tassel
    school: ['<path class="w2" d="M6 11.6v4.2c0 1.8 2.7 3.4 6 3.4s6-1.6 6-3.4v-4.2l-6 2.9z"/>' +
            '<path class="w" d="M12 3.6 1.8 8.5 12 13.4l10.2-4.9z"/>' +
            '<path class="ws2" d="M20.8 9.4v5.2"/><circle class="w" cx="20.8" cy="15.4" r="1.3"/>',
            '#B6EE3F', '#3DAE2B'],
    // Story — an open book with a spark
    auto_stories: ['<path class="w" d="M11.4 7.6C9.2 6 6.2 5.5 2.6 5.9v13.4c3.6-.4 6.6.1 8.8 1.7z"/>' +
            '<path class="w" d="M12.6 7.6c2.2-1.6 5.2-2.1 8.8-1.7v13.4c-3.6-.4-6.6.1-8.8 1.7z"/>' +
            '<path class="cs" opacity=".45" d="M5 10.1c1.6-.1 2.9.2 4 .7M5 13c1.6-.1 2.9.2 4 .7M5 15.9c1.2-.1 2.2.1 3 .4"/>' +
            '<rect class="c" x="14.6" y="9.6" width="4.8" height="2.5" rx="1.25"/>' +
            '<path class="cs" opacity=".45" d="M15 15.1c1.3-.4 2.5-.5 3.8-.4M15 18c1-.3 2-.4 3-.3"/>' +
            '<path class="w" d="M18.8.4l.8 2.1 2.1.8-2.1.8-.8 2.1-.8-2.1-2.1-.8 2.1-.8z"/>' +
            '<circle class="w2" cx="15" cy="2.2" r="1"/>',
            '#FFD23F', '#FF8A00'],
    // Scan a page — camera with a lens
    photo_camera: ['<path class="w" d="M8.2 6.4 9.5 4.3c.3-.5.8-.8 1.4-.8h2.2c.6 0 1.1.3 1.4.8l1.3 2.1h2.7A2.5 2.5 0 0 1 21 8.9v9.1a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 18V8.9a2.5 2.5 0 0 1 2.5-2.5z"/>' +
            '<circle class="c" cx="12" cy="13.3" r="4.2"/><circle class="w2" cx="12" cy="13.3" r="2.1"/>' +
            '<circle class="c" cx="17.8" cy="9.4" r=".9"/>',
            '#38C8FF', '#2563EB'],
    // Import a spreadsheet — a sheet with a header row
    table_view: ['<rect class="w" x="3" y="3.8" width="18" height="16.4" rx="2.6"/>' +
            '<path class="c" opacity=".35" d="M5.6 3.8h12.8A2.6 2.6 0 0 1 21 6.4v2.8H3V6.4a2.6 2.6 0 0 1 2.6-2.6z"/>' +
            '<path class="cs" d="M3.8 9.2h16.4M3.8 14.7h16.4M9.4 9.2v10.2"/>',
            '#5EE04A', '#14A957'],
    // Share a set as a link — a chain link
    ios_share: ['<path class="ws2" d="M13.4 10.6a4 4 0 0 0-5.6 0l-3 3a4 4 0 0 0 5.6 5.7l1.3-1.3"/>' +
            '<path class="ws" d="M10.6 13.4a4 4 0 0 0 5.6 0l3-3a4 4 0 0 0-5.6-5.7l-1.3 1.3"/>',
            '#C27BFF', '#7C3AED'],
    // Folders — a folder with its tab
    folder: ['<path class="w2" d="M3 7.4A2.6 2.6 0 0 1 5.6 4.8h3.6c.6 0 1.2.3 1.6.7l1.5 1.5h6.1A2.6 2.6 0 0 1 21 9.6v8a2.6 2.6 0 0 1-2.6 2.6H5.6A2.6 2.6 0 0 1 3 17.6z"/>' +
            '<path class="w" d="M3 11.2a2.4 2.4 0 0 1 2.4-2.4h13.2a2.4 2.4 0 0 1 2.4 2.4v6.4a2.6 2.6 0 0 1-2.6 2.6H5.6A2.6 2.6 0 0 1 3 17.6z"/>' +
            '<rect class="c" x="6" y="12" width="5" height="1.9" rx=".95" opacity=".6"/>',
            '#FFB52E', '#FF6A13'],
    // Streaks, levels, gems — a flame
    trending_up: ['<path class="w" d="M12.4 2.2c.4 2.9 3.2 4.4 4.6 7.2 1.5 3 .6 7.1-2.4 9a6.6 6.6 0 0 1-9.9-5.4c0-2.7 1.4-4.1 2.5-5.4.3 1.6 1 2.6 2 3.2-.3-3.6.9-6.6 3.2-8.6z"/>' +
            '<path class="c" d="M12 11.6c1.7 1.4 3 3 2.6 4.9a2.7 2.7 0 0 1-5.3-.4c0-1.5.9-2.4 1.7-3 .2.6.5 1 .9 1.3-.2-.9-.2-1.8.1-2.8z"/>',
            '#FFC23D', '#FF4D2E'],
    // Yours, on your device — a phone with a lock
    cloud_off: ['<rect class="w" x="5.6" y="1.8" width="12.8" height="20.4" rx="3.2"/>' +
            '<rect class="c" opacity=".4" x="10.2" y="3.8" width="3.6" height="1.2" rx=".6"/>' +
            '<path class="cs" d="M10.3 11.6v-1.4a1.7 1.7 0 0 1 3.4 0v1.4"/>' +
            '<rect class="c" x="9.2" y="11.4" width="5.6" height="5" rx="1.3"/>',
            '#2EE6C5', '#0E9F94']
  };
  // The flame was first drawn for "Streaks, levels, gems" under the
  // trending_up glyph; it lives under its real name now so trending_up can
  // be the rising chart it says it is.
  ICONS.local_fire_department = ICONS.trending_up;

  // Gradient pairs for the second batch. A chip that already names a colour
  // in the HTML (style="background:var(--cat-blue)") keeps that hue; the
  // palette listed with each icon is only the fallback for inline icons.
  var PAL = {
    green: ['#5EE04A', '#14A957'], blue: ['#38C8FF', '#2563EB'], purple: ['#C27BFF', '#7C3AED'],
    teal: ['#2EE6C5', '#0E9F94'], orange: ['#FFB52E', '#FF6A13'], pink: ['#FF6B9A', '#E5245E'],
    indigo: ['#7E8BFF', '#4338CA'], lime: ['#B6EE3F', '#3DAE2B'], amber: ['#FFD23F', '#FF8A00'],
    fire: ['#FFC23D', '#FF4D2E'], gold: ['#FFE36B', '#F59E0B'], gem: ['#6EE7F9', '#0891B2'],
    heart: ['#FF8FA8', '#E11D48'], xp: ['#C084FC', '#8B3BE0'], red: ['#FF8A80', '#D92D20']
  };
  var VARPAL = {
    '--cat-green': 'green', '--cat-blue': 'blue', '--cat-purple': 'purple', '--cat-teal': 'teal',
    '--cat-orange': 'orange', '--cat-pink': 'pink', '--cat-indigo': 'indigo', '--cat-lime': 'lime',
    '--cat-amber': 'amber', '--streak': 'fire', '--xp': 'xp', '--gold': 'gold', '--gem': 'gem',
    '--heart': 'heart', '--danger': 'red'
  };
  var SLASH = '<path class="cs" style="stroke-width:4.4" d="M3.6 3.6l16.8 16.8"/><path class="ws" d="M3.6 3.6l16.8 16.8"/>';
  var MORE = {
    // Sliders — "shared across every mode", "you set the brief"
    tune: ['<rect class="w2" x="3" y="5" width="18" height="2.4" rx="1.2"/><rect class="w2" x="3" y="10.8" width="18" height="2.4" rx="1.2"/><rect class="w2" x="3" y="16.6" width="18" height="2.4" rx="1.2"/>' +
           '<circle class="w" cx="15.5" cy="6.2" r="3.1"/><circle class="w" cx="8" cy="12" r="3.1"/><circle class="w" cx="13.4" cy="17.8" r="3.1"/>' +
           '<circle class="c" cx="15.5" cy="6.2" r="1.1"/><circle class="c" cx="8" cy="12" r="1.1"/><circle class="c" cx="13.4" cy="17.8" r="1.1"/>', 'indigo'],
    // Table reconstruction — a grid the loose words snap into
    table_chart: ['<rect class="w" x="3" y="3.5" width="18" height="17" rx="2.6"/><path class="cs" d="M12 4.3v15.4M3.8 9.4h16.4M3.8 14.8h16.4"/>' +
           '<rect class="c" opacity=".45" x="5.3" y="5.6" width="4.6" height="1.8" rx=".9"/><rect class="c" opacity=".45" x="14.1" y="5.6" width="4" height="1.8" rx=".9"/>' +
           '<rect class="c" opacity=".45" x="5.3" y="11.2" width="3.6" height="1.8" rx=".9"/><rect class="c" opacity=".45" x="14.1" y="11.2" width="4.6" height="1.8" rx=".9"/>' +
           '<rect class="c" opacity=".45" x="5.3" y="16.6" width="4.2" height="1.8" rx=".9"/><rect class="c" opacity=".45" x="14.1" y="16.6" width="3.4" height="1.8" rx=".9"/>', 'teal'],
    // Handwriting — a pen and the squiggle it left
    draw: ['<path class="ws2" d="M2.8 19c1.6-2.6 3-3.6 4-2.6s-.6 3 .8 3.2 2.4-2.6 3.6-2.4.4 2.4 1.6 2.4"/>' +
           '<path class="w" d="M17.3 2.6a2 2 0 0 1 2.8 0l1.3 1.3a2 2 0 0 1 0 2.8l-7.9 7.9-4.4 1.2 1.2-4.4z"/><path class="c" d="M10.3 11.4l2.3 2.3-3.5 1z"/>', 'purple'],
    // Multi-page merge — pages stacked, the front one checked
    burst_mode: ['<rect class="w2" x="9" y="2.5" width="12" height="14.5" rx="2.4"/><rect class="w" x="3" y="7" width="12" height="14.5" rx="2.4"/>' +
           '<rect class="c" opacity=".5" x="5.6" y="10" width="6.8" height="1.8" rx=".9"/><rect class="c" opacity=".5" x="5.6" y="13.4" width="5" height="1.8" rx=".9"/>' +
           '<path class="cs" d="M5.9 17.6l1.5 1.4 2.9-3"/>', 'amber'],
    // Build in your browser — a window with a plus
    language: ['<rect class="w" x="2.5" y="4" width="19" height="16" rx="2.8"/><path class="c" opacity=".35" d="M5.3 4h13.4a2.8 2.8 0 0 1 2.8 2.8V9h-19V6.8A2.8 2.8 0 0 1 5.3 4z"/>' +
           '<circle class="c" cx="5.6" cy="6.5" r=".9"/><circle class="c" cx="8.4" cy="6.5" r=".9"/><path class="cs" d="M12 11.6v5.6M9.2 14.4h5.6"/>', 'orange'],
    // Save while browsing — a bookmark with a plus badge
    bookmark_add: ['<path class="w" d="M5.6 4h8.6a2 2 0 0 1 2 2v14.8l-6.3-3.9-6.3 3.9V6a2 2 0 0 1 2-2z"/>' +
           '<circle class="c" cx="17.6" cy="6.4" r="5.2"/><circle class="w" cx="17.6" cy="6.4" r="4"/><path class="cs" d="M17.6 4.6v3.6M15.8 6.4h3.6"/>', 'pink'],
    // What each word carries — a word card with its fields
    function: ['<rect class="w" x="3" y="3" width="18" height="18" rx="3"/><rect class="c" x="5.8" y="6" width="8" height="2.3" rx="1.15"/>' +
           '<rect class="c" opacity=".45" x="5.8" y="10.4" width="12.4" height="1.8" rx=".9"/><rect class="c" opacity=".45" x="5.8" y="13.8" width="9" height="1.8" rx=".9"/>' +
           '<rect class="c" opacity=".25" x="5.8" y="17" width="5" height="1.6" rx=".8"/><rect class="c" opacity=".25" x="12" y="17" width="4" height="1.6" rx=".8"/>', 'xp'],
    // How the interval grows — rising bars and an arrow
    trending_up: ['<rect class="w2" x="3" y="16" width="4.2" height="5" rx="1.3"/><rect class="w2" x="9.2" y="13" width="4.2" height="8" rx="1.3"/><rect class="w" x="15.4" y="10" width="4.2" height="11" rx="1.3"/>' +
           '<path class="ws" d="M3.4 11 8.6 6.6l3.4 2.6 6.8-5.8"/><path class="ws" d="M15.2 3.3h3.8v3.8"/>', 'green'],
    // XP and levels — a star with an up chevron
    xp: ['<path class="w" d="M12 2.4l2.8 5.7 6.3.9-4.6 4.4 1.1 6.3L12 16.7l-5.6 3 1.1-6.3L2.9 9l6.3-.9z"/><path class="cs" d="M9.5 12.8 12 10.3l2.5 2.5"/>', 'xp'],
    // The Review queue — a tray with a card waiting in it
    inbox: ['<path class="w2" d="M6.6 2.8h10.8a1.5 1.5 0 0 1 1.5 1.5V11H5.1V4.3a1.5 1.5 0 0 1 1.5-1.5z"/>' +
           '<path class="w" d="M2.5 12.6 5 8.4h14l2.5 4.2V19a2.5 2.5 0 0 1-2.5 2.5H5A2.5 2.5 0 0 1 2.5 19z"/><path class="cs" d="M3.2 12.8h4.6a4.2 4.2 0 0 0 8.4 0h4.6"/>', 'blue'],
    // Tap a word — a fingertip with a glow
    touch_app: ['<circle class="w2" cx="11.8" cy="8.4" r="4.6"/>' +
           '<path class="w" d="M10 21.6 6.2 17a1.7 1.7 0 0 1 2.4-2.4l1.4 1.2V8.8a1.8 1.8 0 0 1 3.6 0v4.4l4.5 1a2.4 2.4 0 0 1 1.9 2.6l-.5 4.8z"/>', 'teal'],
    // Your own AI key
    key: ['<circle class="w" cx="8" cy="15.6" r="5.6"/><circle class="c" cx="8" cy="15.6" r="2"/><path class="ws" d="M11.8 11.8 19.8 3.8M17.2 6.4l2.6 2.6M14.6 9l1.9 1.9"/>', 'purple'],
    // On-device translation — two cards, two scripts
    translate: ['<rect class="w2" x="10.5" y="10.5" width="11" height="11" rx="2.6"/><rect class="w" x="2.5" y="2.5" width="11" height="11" rx="2.6"/>' +
           '<path class="cs" d="M5.3 10.8 8 4.8l2.7 6M6.3 8.8h3.4"/><path class="cs" d="M13.4 14.4h6M16.4 13v1.4M18.4 14.4c-.5 2.3-2 3.9-4.2 4.8M14.6 16.4c.9 1.4 2.2 2.4 3.9 2.8"/>', 'blue'],
    // Spell check — a letter tile and a tick
    spellcheck: ['<rect class="w" x="2.5" y="2.8" width="13" height="11.2" rx="2.6"/>' +
           '<path class="cs" d="M5.3 11.2 7.3 5.6l2 5.6M5.9 9.5h2.8M11.2 5.6v5.6M11.2 8.6c0-.8.6-1.4 1.3-1.4s1.3.6 1.3 1.7-.6 1.6-1.3 1.6-1.3-.6-1.3-1.2"/>' +
           '<path class="ws" d="M9.6 17.4l3.2 3.2 7.8-8"/>', 'indigo'],
    // Pronunciation
    volume_up: ['<path class="w" d="M3 9.2a1.5 1.5 0 0 1 1.5-1.5h3l4.6-3.9c.7-.6 1.7-.1 1.7.8v14.8c0 .9-1 1.4-1.7.8l-4.6-3.9h-3A1.5 1.5 0 0 1 3 14.8z"/>' +
           '<path class="ws" d="M16.8 9a4.2 4.2 0 0 1 0 6"/><path class="ws2" d="M19.4 6.2a8 8 0 0 1 0 11.6"/>', 'pink'],
    // Article colour-coding — a painter's palette, three wells
    palette: ['<path class="w" d="M12 2.8c5.3 0 9.4 3.8 9.4 8.4 0 3-2.2 4.6-4.6 4.6h-1.6c-.9 0-1.5.7-1.5 1.5 0 .4.2.8.4 1.1.3.4.5.8.5 1.3 0 1.2-1 1.9-2.6 1.9-5.2 0-9.4-4.2-9.4-9.4S6.8 2.8 12 2.8z"/>' +
           '<circle class="c" cx="7.2" cy="11.2" r="1.7"/><circle class="c" opacity=".6" cx="9.6" cy="6.9" r="1.7"/><circle class="c" opacity=".35" cx="14.6" cy="6.8" r="1.7"/>', 'orange'],
    // Any language pair — a globe
    public: ['<circle class="w" cx="12" cy="12" r="9.3"/>' +
           '<path class="cs" d="M2.9 12h18.2M12 2.9c2.6 2.6 3.8 5.8 3.8 9.1s-1.2 6.5-3.8 9.1M12 2.9C9.4 5.5 8.2 8.7 8.2 12s1.2 6.5 3.8 9.1"/>', 'lime'],
    // Achievements — a medal on ribbons
    workspace_premium: ['<path class="w2" d="M6.4 2.5h4.2l3 7-4.2 1.6z"/><path class="w2" d="M17.6 2.5h-4.2l-3 7 4.2 1.6z"/><circle class="w" cx="12" cy="15" r="6.6"/>' +
           '<path class="c" d="M12 11.3l1.1 2.3 2.5.4-1.8 1.7.4 2.5-2.2-1.2-2.2 1.2.4-2.5-1.8-1.7 2.5-.4z"/>', 'gold'],
    // Gems
    diamond: ['<path class="w" d="M7 3.5h10l4.5 5.6L12 21 2.5 9.1z"/><path class="c" opacity=".22" d="M7.9 9.1h8.2L12 20.4z"/>' +
           '<path class="cs" opacity=".7" d="M3.2 9.1h17.6M9.2 3.9 7.9 9.1M14.8 3.9l1.3 5.2"/>', 'gem'],
    // Hearts
    favorite: ['<path class="w" d="M12 20.6s-8.8-5.2-8.8-11.2A4.8 4.8 0 0 1 12 6.6a4.8 4.8 0 0 1 8.8 2.8c0 6-8.8 11.2-8.8 11.2z"/>' +
           '<path class="cs" opacity=".45" d="M7.8 8.6a2.2 2.2 0 0 0-2 2.2"/><path class="ws2" d="M12 1.6v2M4.4 3.8l1.2 1.4M19.6 3.8l-1.2 1.4"/>', 'heart'],
    // Haptics — a phone that buzzes
    vibration: ['<rect class="w" x="7.5" y="3" width="9" height="18" rx="2.4"/><rect class="c" opacity=".4" x="10.4" y="4.7" width="3.2" height="1.1" rx=".55"/>' +
           '<path class="ws2" d="M4.4 8v8M1.6 10v4M19.6 8v8M22.4 10v4"/>', 'purple'],
    // The reminder — a bell
    notifications_active: ['<path class="w" d="M12 2.8a6 6 0 0 1 6 6v4.2l1.7 2.9a1 1 0 0 1-.9 1.5H5.2a1 1 0 0 1-.9-1.5L6 13V8.8a6 6 0 0 1 6-6z"/>' +
           '<path class="w2" d="M9.4 18.8h5.2a2.6 2.6 0 0 1-5.2 0z"/><path class="ws2" d="M2.6 6.6A9.4 9.4 0 0 1 5 3M21.4 6.6A9.4 9.4 0 0 0 19 3"/>', 'teal'],
    // Statistics — a chart card
    insights: ['<rect class="w" x="3" y="3" width="18" height="18" rx="3"/><path class="cs" d="M6.4 16.6l3.6-4.2 3 2.6 4.4-5.8"/><circle class="c" cx="17.4" cy="9.2" r="1.6"/>', 'indigo'],
    // Bulk editing — rows, two of them selected
    checklist_rtl: ['<rect class="w" x="2.5" y="2.8" width="19" height="5.2" rx="1.8"/><rect class="w" x="2.5" y="9.4" width="19" height="5.2" rx="1.8"/><rect class="w2" x="2.5" y="16" width="19" height="5.2" rx="1.8"/>' +
           '<path class="cs" d="M5 5.5l1.2 1.1 2-2.2M5 12.1l1.2 1.1 2-2.2"/>' +
           '<rect class="c" opacity=".4" x="10.4" y="4.5" width="8.4" height="1.8" rx=".9"/><rect class="c" opacity=".4" x="10.4" y="11.1" width="6.4" height="1.8" rx=".9"/>', 'green'],
    // Search
    search: ['<circle class="w" cx="10.2" cy="10.2" r="7.4"/><circle class="c" cx="10.2" cy="10.2" r="4.6"/><circle class="w2" cx="10.2" cy="10.2" r="4.6"/>' +
           '<path class="ws" d="M15.8 15.8 21 21"/>', 'blue'],
    // Accents & themes — a fan of swatches
    format_paint: ['<rect class="w2" x="9" y="3" width="6" height="16" rx="3" transform="rotate(-30 12 19)"/><rect class="w2" x="9" y="3" width="6" height="16" rx="3" transform="rotate(30 12 19)"/>' +
           '<rect class="w" x="9" y="3" width="6" height="16" rx="3"/><circle class="c" cx="12" cy="15.6" r="1.5"/>', 'purple'],
    // Images on cards
    image: ['<rect class="w" x="2.5" y="4" width="19" height="16" rx="2.8"/>' +
           '<path class="c" opacity=".55" d="M2.5 16.6l5.2-5.2a1.4 1.4 0 0 1 2 0l4.3 4.3 2-2a1.4 1.4 0 0 1 2 0l3.5 3.5v.1A2.8 2.8 0 0 1 18.7 20H5.3a2.8 2.8 0 0 1-2.8-2.8z"/><circle class="c" cx="16.4" cy="8.6" r="1.7"/>', 'pink'],
    // Onboarding & tips — a bulb
    help: ['<path class="w" d="M12 2.6a6.8 6.8 0 0 1 4.2 12.1c-.7.6-1.2 1.4-1.2 2.3v.5H9v-.5c0-.9-.5-1.7-1.2-2.3A6.8 6.8 0 0 1 12 2.6z"/>' +
           '<rect class="w2" x="9" y="18.7" width="6" height="2.8" rx="1.2"/><path class="cs" d="M10.2 11.6 12 13.4l1.8-1.8M12 13.4v3.8"/>', 'teal'],
    // Backup and restore — a file with a restore arrow (no cloud: there isn't one)
    backup: ['<path class="w" d="M6 2.8h8l4.6 4.6v12.2a1.6 1.6 0 0 1-1.6 1.6H6a1.6 1.6 0 0 1-1.6-1.6V4.4A1.6 1.6 0 0 1 6 2.8z"/><path class="c" opacity=".35" d="M14 2.8v3.6a1 1 0 0 0 1 1h3.6z"/>' +
           '<path class="cs" d="M8.6 15a3.4 3.4 0 1 0 1.1-2.6M8.6 10.9v2.3h2.3"/>', 'green'],
    // Automatic backups — a shield with a tick
    shield: ['<path class="w" d="M12 2.5 19.5 5.2v5.9c0 4.8-3.2 8.6-7.5 10.4-4.3-1.8-7.5-5.6-7.5-10.4V5.2z"/><path class="cs" d="M8.6 12l2.4 2.4 4.6-4.8"/>', 'blue'],
    // Deleting means deleting
    delete_forever: ['<rect class="w2" x="3.5" y="4.6" width="17" height="2.6" rx="1.3"/><rect class="w2" x="9.2" y="2.4" width="5.6" height="2.4" rx="1.1"/>' +
           '<path class="w" d="M5.6 8.4h12.8l-1 11.2a2 2 0 0 1-2 1.8H8.6a2 2 0 0 1-2-1.8z"/><path class="cs" d="M9.8 12.4l4.4 4.4M14.2 12.4l-4.4 4.4"/>', 'red'],
    // Spaced repetition — a calendar that comes back round
    event_repeat: ['<rect class="w" x="3" y="4.5" width="18" height="16.5" rx="2.8"/><path class="c" opacity=".35" d="M5.8 4.5h12.4A2.8 2.8 0 0 1 21 7.3v2.2H3V7.3a2.8 2.8 0 0 1 2.8-2.8z"/>' +
           '<rect class="w" x="7" y="2.4" width="2.2" height="4.4" rx="1.1"/><rect class="w" x="14.8" y="2.4" width="2.2" height="4.4" rx="1.1"/>' +
           '<path class="cs" d="M15.4 15.3a3.4 3.4 0 1 1-1-2.5M14.8 11.2v1.9h-1.9"/>', 'blue'],
    // Study modes — the tile grid
    grid_view: ['<rect class="w" x="3" y="3" width="8" height="8" rx="2.2"/><rect class="w2" x="13" y="3" width="8" height="8" rx="2.2"/><rect class="w2" x="3" y="13" width="8" height="8" rx="2.2"/><rect class="w" x="13" y="13" width="8" height="8" rx="2.2"/>', 'purple'],
    lock: ['<path class="ws" d="M7.8 10.4V7.6a4.2 4.2 0 0 1 8.4 0v2.8"/><rect class="w" x="4.5" y="10" width="15" height="11.5" rx="3"/>' +
           '<circle class="c" cx="12" cy="14.9" r="1.6"/><rect class="c" x="11.2" y="15.2" width="1.6" height="3.2" rx=".8"/>', 'teal'],
    // The full list
    list_alt: ['<rect class="w" x="3.5" y="2.8" width="17" height="18.4" rx="2.8"/>' +
           '<circle class="c" cx="7.4" cy="8" r="1.2"/><circle class="c" cx="7.4" cy="12" r="1.2"/><circle class="c" cx="7.4" cy="16" r="1.2"/>' +
           '<rect class="c" opacity=".45" x="10" y="7.1" width="7.4" height="1.8" rx=".9"/><rect class="c" opacity=".45" x="10" y="11.1" width="6" height="1.8" rx=".9"/><rect class="c" opacity=".45" x="10" y="15.1" width="6.8" height="1.8" rx=".9"/>', 'indigo'],
    // Linked devices — two chain links
    link: ['<path class="ws" d="M10 7.6H7.4a4.4 4.4 0 0 0 0 8.8H10"/><path class="ws" d="M14 7.6h2.6a4.4 4.4 0 0 1 0 8.8H14"/><path class="ws2" d="M8.6 12h6.8"/>', 'blue'],
    person_off: ['<circle class="w" cx="12" cy="7.6" r="4.2"/><path class="w" d="M4 19.6c0-3.6 3.6-6.2 8-6.2s8 2.6 8 6.2c0 .9-.7 1.4-1.5 1.4h-13C4.7 21 4 20.5 4 19.6z"/>' + SLASH, 'pink'],
    wifi_off: ['<path class="ws2" d="M2.6 9a14 14 0 0 1 18.8 0"/><path class="ws" d="M5.8 12.6a9.4 9.4 0 0 1 12.4 0M9 16.2a4.8 4.8 0 0 1 6 0"/><circle class="w" cx="12" cy="19.6" r="1.6"/>' + SLASH, 'amber'],
    // Machine-readable versions — a friendly robot
    smart_toy: ['<rect class="w" x="3.5" y="7" width="17" height="13" rx="3.6"/><rect class="w" x="11" y="2.8" width="2" height="5" rx="1"/><circle class="w" cx="12" cy="2.8" r="1.6"/>' +
           '<circle class="c" cx="8.8" cy="12.6" r="1.6"/><circle class="c" cx="15.2" cy="12.6" r="1.6"/><rect class="c" opacity=".5" x="9" y="16" width="6" height="1.6" rx=".8"/>' +
           '<rect class="w2" x="1" y="11" width="2" height="4" rx="1"/><rect class="w2" x="21" y="11" width="2" height="4" rx="1"/>', 'indigo']
  };
  Object.keys(MORE).forEach(function (k) {
    var p = PAL[MORE[k][1]];
    ICONS[k] = [MORE[k][0], p[0], p[1], true];   // true = may take the chip's own hue
  });

  function svgIcon(key, cls) {
    var d = ICONS[key];
    return '<svg class="ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + d[0] + '</svg>';
  }
  // [from, to] for this icon at this spot: the hue the HTML gave the chip
  // wins for the second batch, so a section keeps the colours it was
  // written with; the first fifteen were tuned one by one and keep theirs.
  function inks(d, el) {
    if (d[3] && el) {
      var m = /var\((--[a-z-]+)\)/.exec(el.getAttribute('style') || '');
      if (m && VARPAL[m[1]]) return PAL[VARPAL[m[1]]];
    }
    return [d[1], d[2]];
  }
  // Also exposed as window.FlexLexIcons(root) for markup drawn later (/s
  // renders its set only after decoding the link).
  function chipify(scope) {
  (scope || document).querySelectorAll('.modes .tile-ico > .sym, .pa__tile .tile-ico > .sym, .fcard__ico > .sym, .fitem__ico > .sym, .fw__ico > .sym, .ss-ico > .sym').forEach(function (s) {
    var chip = s.parentNode;
    var key = chip.getAttribute('data-ic') || s.textContent.trim(), d = ICONS[key];
    if (!d) return;
    var host = chip.closest('.tile, .fcard, .fitem') || chip, g = inks(d, chip);
    host.style.setProperty('--g1', g[0]);
    host.style.setProperty('--g2', g[1]);
    host.classList.add('has-ic');
    host.setAttribute('data-ic', key);
    chip.classList.add('ic-chip');
    chip.style.removeProperty('background');
    s.outerHTML = svgIcon(key);
  });
  }
  chipify();
  window.FlexLexIcons = chipify;
  // One glossy chip as HTML, for study.js's setup screen header.
  window.FlexLexIconChip = function (key) {
    var d = ICONS[key];
    return d ? '<span class="ic-chip" style="--g1:' + d[1] + ';--g2:' + d[2] + '">' + svgIcon(key) + '</span>' : '';
  };
  // Text-sized icons (trust row, section jump links, eyebrows, notes,
  // hints, the Story card head) become small glossy chips of the same set.
  // Buttons, toggles, chevrons and the phone mocks keep Material: they are
  // controls, or mirror the app's own screens.
  [['.hero__trust > span > .sym', ''], ['.toc a > .sym', ''], ['.eyebrow > .sym', 'amber'],
   ['.note > .sym', ''], ['.story__hint > .sym', 'amber'], ['.try > .sym', 'green'],
   ['.story__why > .sym', 'amber'], ['.story__head > .sym', 'amber'],
   ['.cta__trust > span > .sym', ''], ['.faq__stuck > .sym', 'blue'],
   ['.mode-story-link__ico > .sym', 'amber']].forEach(function (p) {
    document.querySelectorAll(p[0]).forEach(function (s) {
      var key = s.textContent.trim(), d = ICONS[key];
      if (!d) return;
      var g = p[1] ? PAL[p[1]] : [d[1], d[2]];
      var chip = document.createElement('i');   // not a span: .hero__trust span restyles every span
      chip.className = 'ic-chip ic-mini' + (p[0].indexOf('story__head') !== -1 ? ' ic-mini--lg' : '');
      chip.setAttribute('aria-hidden', 'true');
      chip.style.setProperty('--g1', g[0]);
      chip.style.setProperty('--g2', g[1]);
      chip.innerHTML = svgIcon(key);
      s.replaceWith(chip);
    });
  });
  // /features/ fact tiles: the chip's hue comes from data-pal, so each tile
  // keeps its own category colour whatever the icon's default inks are.
  document.querySelectorAll('.fact__ico[data-ic]').forEach(function (chip) {
    var key = chip.getAttribute('data-ic'), d = ICONS[key];
    if (!d) return;
    var g = PAL[chip.getAttribute('data-pal')] || [d[1], d[2]];
    chip.classList.add('ic-chip');
    chip.style.setProperty('--g1', g[0]);
    chip.style.setProperty('--g2', g[1]);
    chip.innerHTML = svgIcon(key);
  });

  // ── Phones: swipe decks ──
  // Study modes, feature cards and plans stop stacking under 600px and
  // become horizontal decks (CSS, keyed on .fx-deck). Mode cards flip: the
  // first tap turns the card over to say what the mode does, a tap on the
  // back opens the playable preview. Desktop layout is untouched: the
  // wrappers added here are display: contents above 600px.
  (function () {
    var phone = window.matchMedia ? window.matchMedia('(max-width: 600px)') : { matches: false };
    // What each mode does — from llms-full.txt §2, which is read off the app.
    var BACK = {
      flashcards: 'Classic flip cards. Swipe one way for “knew it”, the other for “didn’t”, and shuffle any time.',
      write: 'Type the translation from memory. Any synonym on the card counts, so “big; large” accepts both.',
      choice: 'Four options, one answer. The wrong ones come from your own set, so they’re never obvious.',
      test: 'A graded exam that mixes every question type, with your score at the end.',
      match: 'A full-screen grid of words and translations. Pair them all before the clock runs out.',
      rush: 'A fast timed drill with three lives. Every wrong answer costs one. Built for short bursts.',
      spell: 'Rebuild the word letter by letter, with the pronunciation read out to you.',
      learn: 'Adapts as you go: recognise a word, then recall it, then produce it. Miss one and it steps back.'
    };

    // Decks snap each card's START to the 18px text gutter (fx.css §37),
    // so the next card peeks in from the right. A card's resting scroll is
    // its distance from the first card, clamped to the deck's scroll range
    // (the last card can't reach the gutter; it rests at the end instead).
    function rest(deck, items, c) {
      var max = Math.max(0, deck.scrollWidth - deck.clientWidth);
      return Math.min(max, Math.max(0, c.offsetLeft - items[0].offsetLeft));
    }
    function step(items) {
      return items.length > 1 ? (items[1].offsetLeft - items[0].offsetLeft) || 1 : 1;
    }
    // Index of the card resting nearest the current scroll: round(scrollLeft
    // / cardStep), measured against the clamped resting spots.
    function nearestIdx(deck, items) {
      var x = deck.scrollLeft, i = 0, best = Infinity;
      items.forEach(function (c, k) {
        var d = Math.abs(rest(deck, items, c) - x);
        if (d < best) { best = d; i = k; }
      });
      return i;
    }

    // Focus: --k on each card = its distance from its resting spot in cards
    // (0 = the card in front, 1 = one card away), so the front card stands
    // out and the peeking neighbour shrinks and dims live under the finger.
    function focus(deck, items) {
      var queued = false;
      function paint() {
        queued = false;
        if (!phone.matches) { items.forEach(function (c) { c.style.removeProperty('--k'); }); return; }
        var x = deck.scrollLeft, w = step(items);
        items.forEach(function (c) {
          var k = Math.min(1, Math.abs(rest(deck, items, c) - x) / w);
          c.style.setProperty('--k', k.toFixed(3));
          if (k > .6) c.classList.remove('is-flipped');
        });
      }
      deck.addEventListener('scroll', function () {
        if (!queued) { queued = true; requestAnimationFrame(paint); }
      }, { passive: true });
      window.addEventListener('resize', paint);
      paint();

      // Swipe (touch). The deck owns its sideways gesture (touch-action:
      // pan-y, fx.css §61), so the browser never runs a snap animation of
      // its own that a scripted move would have to fight; the page's
      // vertical scroll stays native. The first ~6px pick the axis:
      // vertical → hands off, the page scrolls; sideways → the deck follows
      // the finger 1:1 (snap parked) and the page holds still. On lift a
      // mostly sideways drag (|dx| > 1.4 |dy|) of 12% of a card, or a flick
      // faster than .35px/ms, moves exactly one card that way; anything
      // else springs back. Both are one ease-out tween (300-360ms by
      // distance): a cubic that leaves at the finger's own speed and lands
      // at rest — at its fastest it IS easeOutCubic, so it never overshoots
      // or turns back — then snap comes back the next frame. A new touch stops the tween, so a fast thumb can chain
      // swipes. Same tween under reduce motion (motion policy).
      var g = null, tw = 0, dragEnd = 0;
      function stopTween() {
        if (!tw) return;
        cancelAnimationFrame(tw);
        tw = 0;
      }
      function tween(to, v) {
        stopTween();
        var from = deck.scrollLeft, dist = to - from, ad = Math.abs(dist);
        if (ad < 1) { deck.style.scrollSnapType = ''; return; }
        var dur = 300 + 60 * Math.min(1, ad / step(items));
        // opening slope in units of the average speed: the finger's speed,
        // kept between 1.5 (decisive) and 3 (= easeOutCubic, still monotonic)
        var s0 = Math.max(1.5, Math.min(3, v * dur / ad));
        var t0 = performance.now();
        deck.style.scrollSnapType = 'none';
        tw = requestAnimationFrame(function frame(now) {
          var k = Math.min(1, Math.max(0, now - t0) / dur);
          var e = s0 * k * (1 - k) * (1 - k) + k * k * (3 - 2 * k);
          deck.scrollLeft = from + dist * e;
          if (k < 1) { tw = requestAnimationFrame(frame); return; }
          tw = requestAnimationFrame(function () { tw = 0; deck.style.scrollSnapType = ''; });
        });
      }
      function maxLeft() { return Math.max(0, deck.scrollWidth - deck.clientWidth); }
      deck.addEventListener('touchstart', function (e) {
        if (!phone.matches) return;
        stopTween();
        var p = e.touches[0];
        g = e.touches.length > 1 ? null : { x0: p.clientX, y0: p.clientY, sl0: deck.scrollLeft, from: nearestIdx(deck, items),
              x: p.clientX, y: p.clientY, axis: 0, s: [[e.timeStamp, p.clientX]] };
        if (!g) deck.style.scrollSnapType = '';
      }, { passive: true });
      // Not passive: once the gesture is locked sideways, its moves are
      // cancelled so the page does not drift vertically under the swipe.
      deck.addEventListener('touchmove', function (e) {
        if (!g) return;
        if (e.touches.length > 1) { springHome(); return; }
        var p = e.touches[0], dx = p.clientX - g.x0, dy = p.clientY - g.y0;
        g.x = p.clientX; g.y = p.clientY;
        if (!g.axis) {
          if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
          g.axis = Math.abs(dx) > Math.abs(dy) ? 1 : 2;
          if (g.axis === 2) { g = null; deck.style.scrollSnapType = ''; return; }
          deck.style.scrollSnapType = 'none';
        }
        if (e.cancelable) e.preventDefault();
        g.s.push([e.timeStamp, p.clientX]);
        if (g.s.length > 3) g.s.shift();
        deck.scrollLeft = Math.max(0, Math.min(maxLeft(), g.sl0 - dx));
      }, { passive: false });
      function springHome() {
        var d = g;
        g = null;
        if (d && d.axis === 1) tween(rest(deck, items, items[d.from]), 0);
      }
      deck.addEventListener('touchcancel', springHome, { passive: true });
      deck.addEventListener('touchend', function (e) {
        var d = g;
        g = null;
        if (!d || d.axis !== 1) return;
        dragEnd = performance.now();
        var dx = d.x - d.x0, dy = d.y - d.y0;
        var a = d.s[0], b = d.s[d.s.length - 1];
        // release speed from the last few moves; none if the finger rested
        var v = b[0] > a[0] && e.timeStamp - b[0] < 80 ? (b[1] - a[1]) / (b[0] - a[0]) : 0;
        var go = Math.abs(dx) > Math.abs(dy) * 1.4 &&
          (Math.abs(dx) >= items[0].offsetWidth * .12 || Math.abs(v) >= .35);
        var to = go ? Math.max(0, Math.min(items.length - 1, d.from + (dx < 0 ? 1 : -1))) : d.from;
        // the tween's opening speed: the finger's, if it was heading there
        var toward = (rest(deck, items, items[to]) - deck.scrollLeft) * -v > 0 ? Math.abs(v) : 0;
        tween(rest(deck, items, items[to]), toward);
      }, { passive: true });
      // A drag is not a tap: no flip / centre on the click that may follow.
      window.addEventListener('click', function (e) {
        if (performance.now() - dragEnd < 350 && deck.contains(e.target)) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      }, true);
    }
    // Brings a card to the front (its start on the gutter). Name kept from
    // when the decks centred.
    function centre(deck, items, card) {
      deck.scrollTo({ left: rest(deck, items, card), behavior: reduced ? 'auto' : 'smooth' });
    }

    function dots(deck, items) {
      var row = document.createElement('div');
      row.className = 'fx-dots';
      row.setAttribute('aria-hidden', 'true');
      items.forEach(function () { row.appendChild(document.createElement('i')); });
      deck.parentNode.insertBefore(row, deck.nextSibling);
      var on = -1;
      function sync() {
        var i = nearestIdx(deck, items);
        if (i === on) return;
        on = i;
        Array.prototype.forEach.call(row.children, function (d, k) { d.classList.toggle('on', k === i); });
      }
      deck.addEventListener('scroll', function () { requestAnimationFrame(sync); }, { passive: true });
      sync();
    }

    document.querySelectorAll('.modes').forEach(function (deck) {
      var tiles = Array.prototype.slice.call(deck.querySelectorAll('.tile[data-mode]'));
      if (!tiles.length) return;
      deck.classList.add('fx-deck', 'fx-deck--modes');
      tiles.forEach(function (t) {
        var front = document.createElement('span');
        front.className = 'tile-f';
        while (t.firstChild) front.appendChild(t.firstChild);
        var key = t.getAttribute('data-ic'), ico = front.querySelector('.tile-ico .sym');
        if (key) front.insertAdjacentHTML('afterbegin', svgIcon(key, 'tile-wm'));
        else if (ico) front.insertAdjacentHTML('afterbegin', sym(ico.textContent, 'tile-wm'));
        front.insertAdjacentHTML('beforeend', '<span class="tile-flip">' + sym('sync') + '</span>');
        var back = document.createElement('span');
        back.className = 'tile-b';
        back.innerHTML = '<span class="tile-bt"></span><span class="tile-bd"></span>' +
          '<span class="tile-bp">' + sym('play_arrow') + 'Watch it play</span>';
        var label = front.querySelector('.tile-l');
        back.querySelector('.tile-bt').textContent = label ? label.textContent : '';
        back.querySelector('.tile-bd').textContent = BACK[t.getAttribute('data-mode')] || '';
        t.appendChild(front);
        t.appendChild(back);
      });
      dots(deck, tiles);
      focus(deck, tiles);

      // Capture phase, so the first tap never reaches the preview opener.
      // A tap on a side card brings it to the centre; a tap on the centred
      // card flips it; a tap on a flipped card opens the preview.
      document.addEventListener('click', function (e) {
        if (!phone.matches) return;
        var t = e.target.closest && e.target.closest('.tile[data-mode]');
        if (!t || !deck.contains(t)) return;
        var off = Math.abs(rest(deck, tiles, t) - deck.scrollLeft) > step(tiles) * .25;
        if (!off && t.classList.contains('is-flipped')) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (off) { centre(deck, tiles, t); return; }
        tiles.forEach(function (x) { x.classList.toggle('is-flipped', x === t); });
      }, true);
    });

    // Plans are NOT a deck any more (2026-11-21): two cards stacked read
    // better than a swipe that hides the price you are comparing against.
    [['.features__grid', '.fcard']].forEach(function (p) {
      document.querySelectorAll(p[0]).forEach(function (deck) {
        var items = Array.prototype.slice.call(deck.querySelectorAll(p[1]));
        if (items.length < 2) return;
        deck.classList.add('fx-deck');
        items.forEach(function (c) {
          var i = c.querySelector('.fcard__ico');
          if (c.classList.contains('has-ic')) c.style.setProperty('--fc', 'var(--g1)');
          else if (i && i.style.background) c.style.setProperty('--fc', i.style.background);
        });
        dots(deck, items);
        focus(deck, items);
        deck.addEventListener('click', function (e) {
          if (!phone.matches) return;
          var c = items.filter(function (x) { return x.contains(e.target); })[0];
          if (!c || e.target.closest('a, button')) return;
          centre(deck, items, c);
        });
      });
    });
  })();

  // ── Language marquee: paused while off screen (fx.css §35) ──
  (function () {
    var t = document.querySelector('.ticker');
    if (!t || !('IntersectionObserver' in window)) return;
    new IntersectionObserver(function (es) {
      t.classList.toggle('is-off', !es[0].isIntersecting);
    }).observe(t);
  })();

  // ── Hero: blob, notification pops, scroll-away ──
  (function () {
    var stage = document.querySelector('.hero__stage');
    if (!stage) return;
    var blob = document.createElement('div');
    blob.className = 'hero__blob';
    stage.insertBefore(blob, stage.firstChild);

    var hero = document.querySelector('.hero');
    var copy = document.querySelector('.hero__inner > div:first-child');

    // Pops loop forever and the scroll-away is parallax: both ambient, so
    // OS "reduce motion" (calm) skips them.
    if (reduced || calm) return;

    // Notifications the app really sends: XP per answer, streaks, levels,
    // achievements, and the SM-2 interval after a correct review (1d → 6d).
    var POPS = [
      { i: 'check_circle', c: '#58CC02', b: 'Correct!', s: '+10 XP' },
      { i: 'local_fire_department', c: '#FF9600', b: 'Streak saved', s: 'Day 43' },
      { i: 'event_repeat', c: '#1CB0F6', b: 'die Wolke', s: 'back in 6 days' },
      { i: 'trending_up', c: '#A560E8', b: 'Level up!', s: 'Level 12' },
      { i: 'emoji_events', c: '#FFB020', b: 'Achievement', s: 'unlocked' }
    ];
    // The pops dock OUTSIDE the phone, off its lower-right edge, so they
    // never sit on the app's own screen. They ride on the phone (they are
    // its child), so they bob with it. Only from 1100px, where the
    // floating cards show too; below that there is no clean spot.
    var phone = stage.querySelector('.phone');
    if (!phone) return;
    var box = document.createElement('div');
    box.className = 'pops';
    box.setAttribute('aria-hidden', 'true');
    phone.appendChild(box);
    var wide = window.matchMedia('(min-width: 1100px)');

    // One pop alive at a time: each lives 2400ms and plays to its end
    // before the next (every 2800ms) starts.
    var LIFE = 2400, EVERY = 2800;
    var k = 0, timer = null, visible = true;
    // A pop that would leave the window, or whose path would touch the
    // hero copy or a floating card, is not shown (checked on its natural
    // box, before it animates).
    var copyBits = Array.prototype.slice.call(copy ? copy.querySelectorAll(':scope > *') : [])
      .concat(Array.prototype.slice.call(stage.querySelectorAll('.fw')));
    function clash(r) {
      if (r.right > document.documentElement.clientWidth - 40) return true;
      for (var i = 0; i < copyBits.length; i++) {
        var c = copyBits[i].getBoundingClientRect();
        if (!c.width || !c.height) continue;
        if (r.left < c.right + 12 && r.right > c.left - 12 && r.top - 30 < c.bottom + 8 && r.bottom + 32 > c.top - 8) return true;
      }
      return false;
    }
    function make(p) {
      var el = document.createElement('div');
      el.className = 'pop';
      el.style.setProperty('--pc', p.c);
      el.innerHTML = '<span class="pop__i">' + sym(p.i) + '</span><b></b><span></span>';
      el.querySelector('b').textContent = p.b;
      el.lastChild.textContent = p.s;
      return el;
    }
    // All or nothing per window size: if the widest pop does not fit
    // cleanly, none show (so a width never gets a stray few). Measured once,
    // again after a resize.
    var fits = null;
    window.addEventListener('resize', function () { fits = null; });
    function measureFit() {
      fits = POPS.every(function (p) {
        var el = make(p);
        el.style.animation = 'none';
        box.appendChild(el);
        var ok = !clash(el.getBoundingClientRect());
        el.remove();
        return ok;
      });
    }
    function fire() {
      if (!visible || document.hidden || !wide.matches) return;
      if (fits === null) measureFit();
      if (!fits) return;
      var el = make(POPS[k++ % POPS.length]);
      box.appendChild(el);
      setTimeout(function () { el.remove(); }, LIFE + 60);
    }
    setTimeout(function () { fire(); timer = setInterval(fire, EVERY); }, 1900);

    if ('IntersectionObserver' in window && hero) {
      new IntersectionObserver(function (es) { visible = es[0].isIntersecting; })
        .observe(hero);
    }

    // Scroll-away: stage sinks + shrinks, copy lifts and fades.
    // The hero's height is measured on resize (never in paint). Once the
    // hero is well past, the final values are written once and the frame
    // is skipped; back at the top everything returns to exactly 0.
    var ticking = false, h = hero.offsetHeight || 1, wideCopy = window.innerWidth > 880, lastP = -1;
    function measure() {
      h = hero.offsetHeight || 1;
      wideCopy = window.innerWidth > 880;
      lastP = -1;
    }
    function paint() {
      ticking = false;
      var y = window.scrollY;
      var p = y > h + 100 ? 1 : Math.min(Math.max(y / h, 0), 1);
      if (p === lastP) return;
      lastP = p;
      stage.style.translate = p ? '0 ' + (p * 60).toFixed(1) + 'px' : '';
      stage.style.scale = p ? (1 - p * 0.08).toFixed(3) : '';
      if (copy) {
        if (wideCopy && p) copy.style.setProperty('--hy', p.toFixed(3));
        else copy.style.removeProperty('--hy');
      }
    }
    function queue() { if (!ticking) { ticking = true; requestAnimationFrame(paint); } }
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', function () { measure(); queue(); });
    if ('ResizeObserver' in window) new ResizeObserver(function () { measure(); queue(); }).observe(hero);
  })();

  // ── Buttons: ripple everywhere, a confetti burst on the Play CTAs ──
  (function () {
    if (reduced) return;
    document.addEventListener('pointerdown', function (e) {
      var b = e.target.closest && e.target.closest('.btn');
      if (!b) return;
      var r = b.getBoundingClientRect();
      var d = Math.max(r.width, r.height) * 2.2;
      var s = document.createElement('span');
      s.className = 'fx-ripple';
      s.style.width = s.style.height = d + 'px';
      s.style.left = (e.clientX - r.left) + 'px';
      s.style.top = (e.clientY - r.top) + 'px';
      b.appendChild(s);
      setTimeout(function () { s.remove(); }, 700);
    });

    function burst(x, y) {
      if (!document.body.animate) return;
      for (var i = 0; i < 22; i++) {
        var p = document.createElement('i');
        p.className = 'fx-spark';
        p.style.left = x + 'px';
        p.style.top = y + 'px';
        p.style.background = COLORS[i % COLORS.length];
        if (i % 3 === 0) p.style.borderRadius = '50%';
        document.body.appendChild(p);
        var a = Math.random() * Math.PI * 2;
        var v = 70 + Math.random() * 120;
        var dx = Math.cos(a) * v, dy = Math.sin(a) * v - 60;
        var rot = (Math.random() * 720 - 360) + 'deg';
        p.animate([
          { transform: 'translate(-50%,-50%) scale(1) rotate(0)', opacity: 1 },
          { transform: 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px)) scale(1) rotate(' + rot + ')', opacity: 1, offset: .55 },
          { transform: 'translate(calc(-50% + ' + dx * 1.15 + 'px), calc(-50% + ' + (dy + 90) + 'px)) scale(.4) rotate(' + rot + ')', opacity: 0 }
        ], { duration: 900 + Math.random() * 300, easing: 'cubic-bezier(.2,.8,.3,1)' })
          .onfinish = (function (el) { return function () { el.remove(); }; })(p);
      }
    }
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href*="play.google.com"]');
      if (!a) return;
      var r = a.getBoundingClientRect();
      burst(e.clientX || r.left + r.width / 2, e.clientY || r.top + r.height / 2);
    });
  })();

  // ── Feature cards tilt toward a fine pointer ──
  (function () {
    if (calm || !fine) return;
    document.querySelectorAll('.fcard').forEach(function (c) {
      c.addEventListener('pointermove', function (e) {
        var r = c.getBoundingClientRect();
        var x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        // A big card (the home bento's 4x2 Scan card) leans less: 8deg on
        // something that wide reads as a wobble, not a tilt.
        var a = c.offsetWidth > 520 ? 3 : 8;
        c.classList.add('fx-tilt');
        c.style.transform = 'perspective(800px) rotateY(' + (x * a).toFixed(2) + 'deg) rotateX(' +
          (-y * a).toFixed(2) + 'deg) translateY(-5px)';
      });
      c.addEventListener('pointerleave', function () {
        c.style.transform = '';
        setTimeout(function () { c.classList.remove('fx-tilt'); }, 200);
      });
    });
  })();

  // ── Mode modal grows out of the tapped tile, and folds back into it ──
  (function () {
    var from = null, lastTile = null, back = null;
    document.addEventListener('click', function (e) {
      var t = e.target.closest && e.target.closest('[data-mode]');
      from = t ? t.getBoundingClientRect() : null;
      if (t) lastTile = t;
    }, true);

    function inView(r) {
      return r.width > 0 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
    }
    // The tile to fold back into: the one for the mode now showing (the
    // arrows may have moved on), if it is on screen, else the one tapped.
    function target(overlay) {
      var dot = overlay.querySelector('.mx__dot.on');
      var key = dot && dot.getAttribute('data-key');
      var list = key ? document.querySelectorAll('[data-mode="' + key + '"]') : [];
      for (var i = 0; i < list.length; i++) {
        if (list[i].closest('.mx') || list[i].closest('[aria-hidden="true"]')) continue;
        var r = list[i].getBoundingClientRect();
        if (inView(r)) return r;
      }
      if (lastTile && document.contains(lastTile)) {
        var lr = lastTile.getBoundingClientRect();
        if (inView(lr)) return lr;
      }
      return null;
    }
    // Phones: the sheet waits parked below the screen (modes.css), so its
    // rect is read from layout (offsets in the fixed, inset-0 overlay), not
    // from the transformed box. Desktop keeps reading the box as before.
    var sheetMq = window.matchMedia ? window.matchMedia('(max-width: 600px)') : { matches: false };
    function boxOf(panel) {
      if (!sheetMq.matches) return panel.getBoundingClientRect();
      var l = panel.offsetLeft, t = panel.offsetTop, w = panel.offsetWidth, h = panel.offsetHeight;
      return { left: l, top: t, right: l + w, bottom: t + h, width: w, height: h };
    }
    function insetTo(p, t) {
      var top = Math.max(0, t.top - p.top), left = Math.max(0, t.left - p.left);
      var right = Math.max(0, p.right - t.right), bottom = Math.max(0, p.bottom - t.bottom);
      if (top >= p.height || left >= p.width || right >= p.width || bottom >= p.height) return null;
      return 'inset(' + top + 'px ' + right + 'px ' + bottom + 'px ' + left + 'px round 18px)';
    }

    function hook() {
      var overlay = document.querySelector('.mx');
      if (!overlay) return false;
      var panel = overlay.querySelector('.mx__panel');
      var wasOpen = overlay.classList.contains('is-open');

      // Close: the reverse of the open — the sheet folds back into its tile
      // and fades, then modes.js hides the overlay (detail.done).
      overlay.addEventListener('mx:closing', function (e) {
        if (!panel || !panel.animate) return;
        // Thrown down by the finger (phone sheet): it slides off, it does
        // not fold back into a tile (modes.css .mx--fling).
        if (overlay.classList.contains('mx--fling')) return;
        var t = target(overlay);
        var clip = t && insetTo(boxOf(panel), t);
        if (!clip) return;                      // no tile on screen: the default fall-away
        e.preventDefault();
        var done = e.detail && e.detail.done;
        if (back) back.cancel();
        panel.classList.remove('fx-morph', 'fx-morph-from');
        panel.style.clipPath = '';
        panel.classList.add('fx-closing');
        back = panel.animate(
          // Opacity holds while most of the fold happens, so the eye follows
          // the sheet into the tile; it only fades as it lands.
          [{ clipPath: 'inset(0px 0px 0px 0px round 28px)', opacity: 1 },
           { opacity: 1, offset: .5 },
           { clipPath: clip, opacity: 0 }],
          { duration: 380, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'forwards' });
        var mine = back;
        back.onfinish = function () { if (back === mine && done) done(); };
      });

      new MutationObserver(function () {
        var open = overlay.classList.contains('is-open');
        if (open && !wasOpen) {
          // Reopened (possibly mid-close): drop the fold-back entirely.
          if (back) { back.cancel(); back = null; }
          panel.classList.remove('fx-closing');
        }
        if (open && !wasOpen && from && panel) {
          var clip = insetTo(boxOf(panel), from);
          // Tile wholly outside the panel → fall back to the default enter.
          if (clip) {
            panel.classList.remove('fx-morph');
            panel.classList.add('fx-morph-from');
            panel.style.clipPath = clip;
            void panel.offsetWidth;
            panel.classList.remove('fx-morph-from');
            panel.classList.add('fx-morph');
            panel.style.clipPath = 'inset(0px 0px 0px 0px round 28px)';
            setTimeout(function () {
              panel.classList.remove('fx-morph');
              panel.style.clipPath = '';
            }, 700);
          }
        }
        if (!open) { panel.classList.remove('fx-morph', 'fx-morph-from'); panel.style.clipPath = ''; }
        wasOpen = open;
        from = null;
      }).observe(overlay, { attributes: true, attributeFilter: ['class'] });

      // Once the overlay is hidden, clear the finished fold-back so the next
      // open starts from a clean panel.
      new MutationObserver(function () {
        if (overlay.hidden && back) { back.cancel(); back = null; panel.classList.remove('fx-closing'); }
      }).observe(overlay, { attributes: true, attributeFilter: ['hidden'] });
      return true;
    }
    if (!hook()) window.addEventListener('load', hook);
  })();

  // ── Theme switch: a circular wipe from the button ──
  (function () {
    if (reduced || !document.startViewTransition) return;
    document.addEventListener('click', function (e) {
      var btn = e.target.closest && e.target.closest('.theme-btn, [data-theme-toggle]');
      if (!btn || !window.FlexLexTheme) return;
      e.stopPropagation();
      e.preventDefault();
      var links = document.getElementById('navLinks');
      var toggle = document.getElementById('navToggle');
      if (links) links.classList.remove('open');
      if (toggle) toggle.setAttribute('aria-expanded', 'false');
      var r = btn.getBoundingClientRect();
      var x = r.left + r.width / 2, y = r.top + r.height / 2;
      var end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      document.documentElement.classList.add('fx-wipe');
      var vt = document.startViewTransition(function () { window.FlexLexTheme.toggle(); });
      var unwipe = function () { document.documentElement.classList.remove('fx-wipe'); };
      vt.finished.then(unwipe, unwipe);
      setTimeout(unwipe, 1200);
      vt.ready.then(function () {
        document.documentElement.animate(
          { clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + end + 'px at ' + x + 'px ' + y + 'px)'] },
          { duration: 650, easing: 'cubic-bezier(.65,0,.25,1)', pseudoElement: '::view-transition-new(root)' });
      });
      var meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', window.FlexLexTheme.active() === 'dark' ? '#0F1218' : '#F4F6FA');
    }, true);
  })();

  // ── Stats: a pop when the count lands ──
  (function () {
    if (reduced || !('MutationObserver' in window)) return;
    document.querySelectorAll('.stat__n[data-count]').forEach(function (n) {
      var target = n.textContent;
      var mo = new MutationObserver(function () {
        if (n.textContent === target && !n.classList.contains('fx-landed')) {
          n.classList.add('fx-landed');
          mo.disconnect();
        }
      });
      mo.observe(n, { childList: true, characterData: true, subtree: true });
    });
  })();

  // ── Download panel: the logo (the drifting bubbles were removed 2026-12-23) ──
  (function () {
    var cta = document.querySelector('.cta .wrap');
    if (!cta) return;
    var logo = document.createElement('img');
    logo.className = 'cta__logo';
    logo.src = '/flx-logo-216.png';
    logo.srcset = '/flx-logo-216.png 1x, /flx-logo.png 3x';
    logo.alt = '';
    logo.width = logo.height = 84;
    // Home finale: the logo is the hub of the mode orbit (fx.css §43).
    var core = cta.querySelector('.cta__orbit-core');
    if (core) core.appendChild(logo);
    else cta.insertBefore(logo, cta.firstChild);
  })();

  // ── Finale: the eight modes orbit the logo (fx.css §43) ──
  // Fills each .orb__ic with its duotone chip, then runs the two rings only
  // while the finale is on screen (.is-live). Transform only.
  (function () {
    var orbit = document.querySelector('.cta__orbit');
    if (!orbit || !window.FlexLexIconChip) return;
    orbit.querySelectorAll('.orb__ic[data-ic]').forEach(function (slot) {
      var html = window.FlexLexIconChip(slot.getAttribute('data-ic'));
      if (!html) return;
      var t = document.createElement('div');
      t.innerHTML = html;
      var chip = t.firstChild;
      chip.classList.add('orb__chip');
      slot.appendChild(chip);
    });
    if (!('IntersectionObserver' in window)) return;
    // The nav's top fade paints page colour; over the ink finale it takes
    // the ink instead (html.fx-nav-ink), so no pale band sits under the bar.
    var inks = document.querySelectorAll('.sec--finale, .sec--finale ~ #feedback, .sec--finale ~ .footer');
    var under = new Set();
    var nio = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) under.add(e.target); else under.delete(e.target); });
      document.documentElement.classList.toggle('fx-nav-ink', under.size > 0);
    }, { rootMargin: '0px 0px -88% 0px' });
    inks.forEach(function (el) { nio.observe(el); });
    // Like the globe, the orbit keeps turning under reduce motion: it is a
    // slow, deliberate flourish (owner's call), still paused off-screen.
    var sec = orbit.closest('.cta') || orbit;
    new IntersectionObserver(function (es) {
      sec.classList.toggle('is-live', es[0].isIntersecting);
    }, { rootMargin: '120px 0px' }).observe(orbit);
  })();

  // ── The store dock ──
  (function () {
    // Pages where a floating store pill would sit on top of a form opt out.
    if (document.body.hasAttribute('data-no-dock')) return;
    var KEY = 'flexlex-dock-dismissed';
    try { if (sessionStorage.getItem(KEY)) return; } catch (e) {}

    var dock = document.createElement('aside');
    dock.className = 'dock';
    dock.setAttribute('aria-label', 'Get FlexLex on Google Play');
    dock.innerHTML =
      '<img class="dock__logo" src="/flx-logo-144.png" alt="" width="44" height="44">' +
      '<div class="dock__txt"><b>FlexLex</b><span class="dock__sub">' +
        '<svg class="sym-bot" viewBox="0 0 24 24" aria-hidden="true" focusable="false" style="width:1.25em;height:1.25em;flex:none;vertical-align:-.25em;margin-right:.35em"><path d="M7.3 9.4 5.2 5.8M16.7 9.4l2.1-3.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path fill="currentColor" fill-rule="evenodd" d="M1.6 19.2a10.4 10.4 0 0 1 20.8 0zM6.6 14.6a1.35 1.35 0 1 0 2.7 0a1.35 1.35 0 1 0-2.7 0zM14.7 14.6a1.35 1.35 0 1 0 2.7 0a1.35 1.35 0 1 0-2.7 0z"/></svg>' + 'Free on Google Play</span></div>' +
      '<a class="btn btn--go btn--sm dock__btn" href="' + PLAY + '" target="_blank" rel="noopener">Get it</a>' +
      '<button class="dock__x" type="button" aria-label="Dismiss">' + sym('close') + '</button>';
    document.body.appendChild(dock);

    // One fixed subtitle: the pill never changes width while it is up.
    // Up once the hero's own CTA has gone; down whenever something that
    // already has its own call to action, or wants the bottom of the
    // screen, is in view: the scroll tour (its step text sits there),
    // pricing, the feedback form, the download panel, the footer.
    // Phones only: on a wide screen the nav always carries the store
    // button, so the pill would only cover content (fx.css hides it ≥900px).
    var heroCta = document.querySelector('.hero__actions, .phead__actions') || document.querySelector('.hero, .phead');
    var past = false, gone = false, covered = new Set();
    function sync() {
      var up = !gone && past && covered.size === 0;
      dock.classList.toggle('is-up', up);
      document.body.classList.toggle('fx-dock-up', up);
    }
    if ('IntersectionObserver' in window) {
      if (heroCta) new IntersectionObserver(function (es) {
        var e = es[0];
        past = !e.isIntersecting && e.boundingClientRect.top < 0;
        sync();
      }).observe(heroCta);
      else { past = true; }
      var cover = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (e.isIntersecting) covered.add(e.target); else covered.delete(e.target);
        });
        sync();
      }, { rootMargin: '0px 0px -15% 0px' });
      Array.prototype.forEach.call(
        document.querySelectorAll('#tour, #pricing, #feedback, #download, .footer, footer, form'),
        function (t) { cover.observe(t); });
    } else {
      past = true;
    }
    sync();

    dock.querySelector('.dock__x').addEventListener('click', function () {
      try { sessionStorage.setItem(KEY, '1'); } catch (e) {}
      gone = true; sync();
      setTimeout(function () { dock.hidden = true; }, 700);
    });
  })();
  // ── Hero fits the first screen ──
  // On a laptop the text column + phone were taller than the window below
  // the nav, so the phone opened sliced off at the bottom. Where the hero is
  // two columns (≥900px), zoom it down just enough that the whole phone and
  // every hero line are in view on load; never up, never below 0.62.
  (function () {
    var hero = document.querySelector('.hero'), inner = hero && hero.querySelector('.hero__inner');
    if (!inner) return;
    var wide = window.matchMedia('(min-width: 900px)');
    function fit() {
      inner.style.zoom = '';
      hero.classList.remove('fx-fit');
      if (!wide.matches) return;
      hero.classList.add('fx-fit');
      var top = hero.getBoundingClientRect().top + window.scrollY;
      var pad = parseFloat(getComputedStyle(hero).paddingTop) || 0;
      var avail = window.innerHeight - top - pad - 22;
      var need = inner.getBoundingClientRect().height;
      var k = Math.max(.62, Math.min(1, avail / need));
      if (k < 1) inner.style.zoom = k.toFixed(3);
    }
    fit();
    var t;
    window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(fit, 120); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
  })();
  // ═══ §21 · Modern-site effects (2026-11-20) ═══════════════════════════

  // ── Grain: a fixed film of noise over everything, for depth ──
  (function () {
    var g = document.createElement('div');
    g.className = 'fx-grain';
    g.setAttribute('aria-hidden', 'true');
    document.body.appendChild(g);
  })();

  // ── Spotlight: a soft light under the cursor on cards and tiles, with a
  //    brighter rim where the border is nearest. One listener for the page. ──
  (function () {
    if (!fine) return;
    var SEL = '.fcard, .modes .tile, .plan, .srs__step, .faq details, .story__card, .card';
    document.querySelectorAll(SEL).forEach(function (c) {
      if (c.querySelector(':scope > .fx-spot')) return;
      c.classList.add('fx-spot-host');
      if (getComputedStyle(c).position === 'static') c.classList.add('fx-spot-pos');
      var i = document.createElement('i');
      i.className = 'fx-spot';
      i.setAttribute('aria-hidden', 'true');
      c.appendChild(i);
    });
    var raf = 0, lx = 0, ly = 0;
    document.addEventListener('pointermove', function (e) {
      lx = e.clientX; ly = e.clientY;
      if (raf) return;
      raf = requestAnimationFrame(function () {
        raf = 0;
        var t = document.elementFromPoint(lx, ly);
        var c = t && t.closest && t.closest('.fx-spot-host');
        document.querySelectorAll('.fx-lit').forEach(function (o) { if (o !== c) o.classList.remove('fx-lit'); });
        if (!c || !c.querySelector(':scope > .fx-spot')) return;
        var r = c.getBoundingClientRect();
        c.style.setProperty('--sx', (lx - r.left) + 'px');
        c.style.setProperty('--sy', (ly - r.top) + 'px');
        c.classList.add('fx-lit');
      });
    }, { passive: true });
    document.addEventListener('pointerleave', function () {
      document.querySelectorAll('.fx-lit').forEach(function (o) { o.classList.remove('fx-lit'); });
    });
  })();

  // ── 3D tilt with a glare, for the pricing plans and the tour phone ──
  (function () {
    if (calm || !fine) return;
    document.querySelectorAll('.plan, .tour__phone, .story__card').forEach(function (c) {
      var max = c.classList.contains('tour__phone') ? 9 : 6;
      // A plan already lifts 3px on `translate` (fx.css 71.2): the tilt adds 2.
      var lift = c.classList.contains('plan') ? 2 : 4;
      // Inline, and only while hovered, so it never fights the reveal's transform.
      var t;
      c.addEventListener('pointermove', function (e) {
        var r = c.getBoundingClientRect();
        var x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
        clearTimeout(t);
        c.style.transition = 'transform 140ms ease-out, translate 420ms var(--spring-soft), box-shadow 320ms ease';
        c.style.transform = 'perspective(900px) rotateX(' + (-y * max).toFixed(2) + 'deg) rotateY(' +
          (x * max).toFixed(2) + 'deg) translateY(-' + lift + 'px)';
      });
      c.addEventListener('pointerleave', function () {
        c.style.transition = 'transform 650ms cubic-bezier(.2, 1.3, .4, 1), translate 420ms var(--spring-soft), box-shadow 320ms ease';
        c.style.transform = '';
        t = setTimeout(function () { c.style.transition = ''; }, 700);
      });
    });
  })();

  // ── Magnetic buttons: the main calls to action lean toward the cursor ──
  (function () {
    if (calm || !fine) return;
    var SEL = '.btn--play, .btn--go, .store-badge, .hero .btn, .cta .btn, .plan .btn, .nav .btn, .ss-bar .btn, .ss-go';
    document.querySelectorAll(SEL).forEach(function (b) {
      b.classList.add('fx-mag');
      b.addEventListener('pointermove', function (e) {
        var r = b.getBoundingClientRect();
        var x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2);
        b.style.setProperty('--mx', (x * .22).toFixed(1) + 'px');
        b.style.setProperty('--my', (y * .32).toFixed(1) + 'px');
      });
      b.addEventListener('pointerleave', function () {
        b.style.setProperty('--mx', '0px'); b.style.setProperty('--my', '0px');
      });
    });
  })();

  // ── FAQ accordion fallback ──
  // fx.css §22 animates <details> in CSS where ::details-content exists.
  // Elsewhere, animate the height here — open AND close, interruptible.
  (function () {
    var items = document.querySelectorAll('.faq__item');
    if (!items.length) return;
    var native = false;
    try { native = CSS.supports('selector(::details-content)'); } catch (e) {}
    if (native || !document.body.animate) return;
    Array.prototype.forEach.call(items, function (d) {
      var sum = d.querySelector('summary');
      if (!sum) return;
      var anim = null, closing = false;
      sum.addEventListener('click', function (e) {
        e.preventDefault();
        var start = d.getBoundingClientRect().height;
        var wantOpen = closing ? true : !d.open;
        if (anim) { anim.cancel(); anim = null; }
        closing = !wantOpen;
        d.open = true;
        var end = wantOpen ? d.getBoundingClientRect().height
                           : sum.getBoundingClientRect().height + (d.offsetHeight - d.clientHeight);
        d.style.overflow = 'hidden';
        anim = d.animate({ height: [start + 'px', end + 'px'] },
          { duration: 380, easing: 'cubic-bezier(.16, 1, .3, 1)' });
        anim.onfinish = function () {
          anim = null;
          if (closing) d.open = false;
          closing = false;
          d.style.overflow = '';
        };
      });
    });
  })();

  // ── Scroll tour ──
  // The stage is pinned for the length of .tour__track. Scroll position
  // picks the step; when a scroll gesture ends, the page settles on a step
  // in the direction you were going — one gesture, one step — so a step
  // never sits half-way. Past either end the page scrolls freely again.
  // Each change morphs the phone: the new screen opens as a circle from the
  // app-bar icon while the old one sinks back.
  (function () {
    var tour = document.querySelector('.tour');
    if (!tour) return;
    var track = tour.querySelector('.tour__track');
    var screen = tour.querySelector('.tour__screen');
    var phone = tour.querySelector('.tour__phone');
    var bar = tour.querySelector('.tour__bar i');
    var steps = Array.prototype.slice.call(tour.querySelectorAll('.tour__step'));
    var dots = Array.prototype.slice.call(tour.querySelectorAll('.tour__dots i'));
    var pin = tour.querySelector('.tour__pin');
    var stick = tour.querySelector('.tour__stick');
    var texts = tour.querySelector('.tour__texts');
    var num = tour.querySelector('.tour__num');
    var N = steps.length, cur = -1, seen = false, layer = null, stop = null;
    var entries = 0, busyUntil = 0, haltTimer = null;

    // The whole phone (614px tall at zoom 1) must fit the pinned stage —
    // measured, not guessed: the stage's real height (100svh, or the
    // visual viewport if that is smaller), minus the nav island above it,
    // minus the step text under it on phones. Top bezel AND bottom edge in
    // view, on any screen and with the mobile URL bar in or out.
    var PHONE_H = 614;
    function navBottom() {
      var n = document.querySelector('.nav__inner') || document.querySelector('.nav');
      if (!n) return 84;
      var r = n.getBoundingClientRect();
      if (r.height > 200) return 12;             // a side rail, not a top bar
      return Math.max(0, Math.min(140, r.bottom));
    }
    function stageH() {
      var vv = window.visualViewport;
      var h = (pin && pin.clientHeight) || window.innerHeight;
      if (vv && vv.scale < 1.01 && vv.height) h = Math.min(h, vv.height);
      return Math.min(h, window.innerHeight);
    }
    var textH = 0, textW = -1;
    // Portrait tablets (fx.css §62.4): the phone may grow past its 320px
    // body (to 400px) when the stage has the height for it.
    var tabMq = window.matchMedia ? window.matchMedia('(min-width: 601px) and (max-width: 899px) and (orientation: portrait)') : null;
    function fitPhone() {
      var wide = window.innerWidth >= 900, h = stageH(), nb = navBottom(), room;
      var tab = !!(tabMq && tabMq.matches);
      // The dots under the phone (zoom-proof: rects, not offsetHeight).
      var extra = stick ? Math.max(0, stick.getBoundingClientRect().height - phone.getBoundingClientRect().height) : 0;
      if (wide) {
        if (pin) pin.style.paddingTop = '';
        var pad = pin ? parseFloat(getComputedStyle(pin).paddingTop) || 0 : 70;
        room = h - Math.max(nb + 40, pad + 28) - extra;
      } else {
        // The text block is the tallest step (they share one grid cell);
        // measured once per width.
        if (texts && textW !== window.innerWidth) { textW = window.innerWidth; textH = texts.offsetHeight; }
        var top = Math.round(nb + 10);
        if (pin) pin.style.paddingTop = top + 'px';
        room = tab
          ? h - top - textH - 22 /* grid gap */ - 32 /* air at the bottom */ - extra
          : h - top - textH - 18 /* grid gap */ - 14 /* air at the bottom */ - extra;
      }
      var pz = Math.max(.42, Math.min(tab ? 1.25 : 1, room / PHONE_H));
      phone.style.setProperty('--pz', pz.toFixed(3));
      if (pin) {
        if (tab) {
          // Capped at 400px wide on a tall tablet: share the spare height
          // above and below instead of leaving it all under the copy.
          var spare = Math.max(0, room - pz * PHONE_H);
          if (spare > 8) { top = Math.round(top + spare * .4); pin.style.paddingTop = top + 'px'; }
          pin.style.setProperty('--tpz', pz.toFixed(3)); pin.style.setProperty('--tn-top', top + 'px');
        }
        else { pin.style.removeProperty('--tpz'); pin.style.removeProperty('--tn-top'); }
      }
    }
    var fitQ = 0;
    function queueFit() {
      if (fitQ) return;
      fitQ = requestAnimationFrame(function () { fitQ = 0; fitPhone(); });
    }
    fitPhone();
    window.addEventListener('resize', function () { textW = -1; queueFit(); });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', queueFit);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { textW = -1; fitPhone(); });
    var EASE = 'cubic-bezier(.65, 0, .25, 1)';

    function geo() {
      var top = track.getBoundingClientRect().top + window.scrollY;
      return { top: top, len: Math.max(1, (track.offsetHeight - window.innerHeight) / N) };
    }
    function pos() { var g = geo(); return (window.scrollY - g.top) / g.len; }
    function clamp(n) { return Math.max(0, Math.min(N - 1, n)); }

    // how: 'pop' (first sight: just appear), 'enter' (coming back to the
    // tour: a soft fade-scale in), or null for a step change (the morph).
    function morph(n, how) {
      if (!seen || !window.FlexLexDemo) return;
      var next = document.createElement('div');
      next.className = 'tour__layer';
      screen.appendChild(next);
      var old = layer, oldStop = stop;
      Array.prototype.forEach.call(screen.querySelectorAll('.tour__layer.is-out'), function (l) { l.remove(); });
      if (old) old.classList.add('is-out');
      layer = next;
      stop = window.FlexLexDemo(steps[n].getAttribute('data-demo'), next);
      if (how || !old || !next.animate) {
        if (old) { if (oldStop) oldStop(); old.remove(); }
        if (how === 'enter' && next.animate) {
          busyUntil = Date.now() + 440;
          next.animate([{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }],
            { duration: 420, easing: 'cubic-bezier(.16, 1, .3, 1)' });
        }
        return;
      }
      busyUntil = Date.now() + 470;
      var o = { duration: 420, easing: EASE };
      next.animate([{ clipPath: 'circle(0% at 12% 6%)' }, { clipPath: 'circle(145% at 12% 6%)' }], o);
      if (next.firstChild) next.firstChild.animate(
        [{ transform: 'scale(1.06)', opacity: .6 }, { transform: 'none', opacity: 1 }], o);
      var out = old.animate(
        [{ transform: 'none', opacity: 1 },
         { transform: 'scale(.88) translateY(14px)', opacity: .35 }],
        { duration: 420, easing: EASE, fill: 'forwards' });
      out.onfinish = function () { if (oldStop) oldStop(); old.remove(); };
      phone.animate([
        { transform: 'none' },
        { transform: 'perspective(900px) rotateY(-7deg) scale(.965)', offset: .42 },
        { transform: 'none' }
      ], { duration: 460, easing: 'cubic-bezier(.3, 1.25, .5, 1)' });
    }

    function set(n, force, how) {
      n = clamp(n);
      if (n === cur && !force) return;
      var first = cur < 0 || force;
      cur = n;
      last = Date.now();   // every change, including entering, starts a full hold
      steps.forEach(function (s, k) {
        s.classList.toggle('is-on', k === n);
        s.classList.toggle('is-past', k < n);
        s.setAttribute('aria-hidden', k === n ? 'false' : 'true');
      });
      dots.forEach(function (d, k) { d.classList.toggle('on', k === n); });
      if (bar) bar.style.transform = 'scaleX(' + ((n + 1) / N) + ')';
      var col = getComputedStyle(steps[n]).getPropertyValue('--tile-c');
      tour.style.setProperty('--tc', (col && col.trim()) || 'var(--accent)');
      // The stage numeral + bleed follow the queued step (this is the apply
      // point, so it works the same in both scroll directions).
      if (num) {
        if (pin) pin.style.setProperty('--tc', (col && col.trim()) || 'var(--accent)');
        num.textContent = '0' + (n + 1);
        num.classList.remove('is-swap'); void num.offsetWidth; num.classList.add('is-swap');
      }
      morph(n, first ? (how || 'pop') : null);
    }

    // Leaving the tour: never cut a morph off half-way. Wait for it to
    // land, then stop the demo (and only if we are really still away).
    function halt() {
      clearTimeout(haltTimer); haltTimer = null;
      var w = busyUntil - Date.now();
      if (w > 0) { haltTimer = setTimeout(halt, w); return; }
      if (seen) return;
      if (stop) stop();
      stop = null;
      screen.innerHTML = '';
      layer = null;
    }

    // The scroll is never touched. The stage is pinned, so it holds still on
    // its own; scroll position only decides WHICH step shows, and each change
    // plays as a full timed animation. Every step stays up for at least HOLD
    // ms, so even a fast continuous scroll pauses on each one in turn
    // (changes queue, one step at a time) instead of flickering past.
    var HOLD = 480, last = 0, timer = null;   // ≥ the full step animation (~460ms)
    function want() { return clamp(Math.floor(pos())); }
    function pump() {
      timer = null;
      var w = want();
      if (w === cur) return;
      var wait = last + HOLD - Date.now();
      if (wait > 0) { timer = setTimeout(pump, wait); return; }
      set(cur < 0 ? w : cur + (w > cur ? 1 : -1));   // one step at a time
      if (want() !== cur) timer = setTimeout(pump, HOLD);
    }
    // The gate: a fast scroll must not carry the pinned stage away while
    // steps are still queued. When the page tries to leave the pinned
    // stretch (either end) it is held right at the edge, the phone fully in
    // view, until the queue has played through to the last step (going
    // down) or the first (going up) AND that step has been on screen for
    // SHOW ms; then it lets go. The smooth-wheel glide asks the same wall
    // (window.FlexLexScrollWall) for its target, so a fast wheel eases into
    // the edge instead of overshooting and snapping back. Touch and keys
    // are held by the scroll handler. In-page link jumps (nav, "Pricing",
    // back-to-top), the Home and End keys and a scrollbar drag (one scroll
    // event that moves more than 1.5 screens) pass straight through: the
    // reader asked for the top, the bottom or a far place, not the next step.
    var SHOW = 700, lastY = window.scrollY, gateOffUntil = 0;
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href*="#"], .back-to-top, [data-scroll-top]');
      if (a) gateOffUntil = Date.now() + 2500;
    }, true);
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Home' && e.key !== 'End') return;
      var t = e.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      gateOffUntil = Date.now() + 2500;
    }, true);
    function holding(down) {
      if (cur < 0 || Date.now() < gateOffUntil) return false;
      var fresh = Date.now() - last < SHOW;
      return down ? (cur < N - 1 || fresh) : (cur > 0 || fresh);
    }
    function wall(t, from) {
      var g = geo(), end = g.top + N * g.len;
      if (from < g.top - 2 || from > end + 2) return t;
      if (t > end && holding(true)) { kick(); return end; }
      if (t < g.top && holding(false)) { kick(); return g.top; }
      return t;
    }
    // while held, keep the queue moving even if no more scroll events come
    function kick() { if (!timer) timer = setTimeout(pump, Math.max(16, last + HOLD - Date.now())); }
    window.FlexLexScrollWall = function (t) { return wall(t, window.scrollY); };
    function gate() {
      var y = window.scrollY;
      if (Math.abs(y - lastY) > window.innerHeight * 1.5) { lastY = y; return; }
      var w = wall(y, lastY);
      if (w !== y) { window.scrollTo({ top: w, behavior: 'instant' }); y = w; }
      lastY = y;
    }
    window.addEventListener('scroll', function () { gate(); if (!timer) pump(); }, { passive: true });

    dots.forEach(function (d, k) {
      d.addEventListener('click', function () {
        var g = geo();
        window.scrollTo({ top: Math.round(g.top + (k + .35) * g.len), behavior: 'smooth' });
      });
    });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        var was = seen, e = es[0];
        seen = e.isIntersecting;
        document.body.classList.toggle('fx-tour-on', seen);   // phones: back-to-top steps aside
        if (seen && !was) {
          clearTimeout(haltTimer); haltTimer = null;
          fitPhone();                     // the nav is in its scrolled shape now
          if (layer) {                    // left and came back before the halt ran
            set(clamp(Math.floor(pos())));
          } else if (!entries) {
            set(clamp(Math.floor(pos())), true, 'pop');
          } else {
            set(clamp(Math.floor(pos())), true, 'enter');
            // The phone arrives from the side the page is moving in from.
            var dir = e.boundingClientRect.top > 0 ? 1 : -1;
            if (phone.animate) phone.animate(
              [{ transform: 'translateY(' + (dir * 24) + 'px)', opacity: 0 }, { transform: 'none', opacity: 1 }],
              { duration: 520, easing: 'cubic-bezier(.16, 1, .3, 1)' });
          }
          entries++;
        }
        else if (!seen && was) halt();
      }, { rootMargin: '0px 0px -5% 0px' }).observe(track);
    } else { seen = true; }
    set(clamp(Math.floor(pos())));
  })();

  // ── QR full screen: the small QR buttons open a big, scannable code ──
  // The card grows out of the button that was pressed (a FLIP from its
  // box) and shrinks back into it on close: Esc, the ×, or a click on the
  // dimmed page. Focus moves into the card and comes back to the button.
  (function () {
    var btns = document.querySelectorAll('[data-qr]');
    if (!btns.length) return;
    var PLAY = 'https://play.google.com/store/apps/details?id=com.flexlex.app';
    var ov = document.createElement('div');
    ov.className = 'qr-full'; ov.hidden = true;
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
    ov.setAttribute('aria-labelledby', 'qrFullT');
    ov.innerHTML = '<div class="qr-full__card">' +
      '<button type="button" class="qr-full__x" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" fill="none"/></svg></button>' +
      '<svg class="qr-full__code" viewBox="-1 -1 35 35" aria-hidden="true" focusable="false"><use href="#qr-play"/></svg>' +
      '<p class="qr-full__t" id="qrFullT">Scan to install FlexLex</p>' +
      '<p class="qr-full__s">Point your phone’s camera at the code. Free · Android 8 and up.</p>' +
      '<a class="qr-full__link" href="' + PLAY + '" target="_blank" rel="noopener">Or open Google Play</a></div>';
    document.body.appendChild(ov);
    var card = ov.firstChild, from = null, anim = null, open = false;
    var EASE = 'cubic-bezier(.16, 1, .3, 1)';

    function delta() {   // transform that puts the card on the button's box
      var a = from.getBoundingClientRect(), b = card.getBoundingClientRect();
      return 'translate(' + (a.left - b.left) + 'px,' + (a.top - b.top) + 'px) scale(' +
        (a.width / b.width) + ',' + (a.height / b.height) + ')';
    }
    function show(btn) {
      if (open) return;
      open = true; from = btn;
      if (anim) anim.cancel();
      ov.hidden = false;
      if (card.animate) {
        anim = card.animate([{ transform: delta(), borderRadius: '60px', opacity: .6 }, { transform: 'none', borderRadius: '30px', opacity: 1 }],
          { duration: 560, easing: EASE });
        ov.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' });
        card.querySelectorAll('.qr-full__t, .qr-full__s, .qr-full__link, .qr-full__x').forEach(function (el, i) {
          el.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }],
            { duration: 380, delay: 220 + i * 50, easing: EASE, fill: 'backwards' });
        });
      }
      card.querySelector('.qr-full__x').focus({ preventScroll: true });
    }
    function hide() {
      if (!open) return;
      open = false;
      var done = function () { ov.hidden = true; anim = null; if (from) from.focus({ preventScroll: true }); };
      if (!card.animate) return done();
      if (anim) anim.cancel();
      anim = card.animate([{ transform: 'none', opacity: 1 }, { transform: delta(), opacity: .4 }],
        { duration: 380, easing: 'cubic-bezier(.5, 0, .2, 1)', fill: 'forwards' });
      var fade = ov.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, easing: 'ease-in', fill: 'forwards' });
      anim.onfinish = function () { anim.cancel(); fade.cancel(); done(); };
    }
    btns.forEach(function (b) { b.addEventListener('click', function () { show(b); }); });
    ov.addEventListener('click', function (e) { if (e.target === ov || e.target.closest('.qr-full__x')) hide(); });
    ov.addEventListener('wheel', function (e) { e.preventDefault(); }, { passive: false });
    document.addEventListener('keydown', function (e) {
      if (!open) return;
      if (e.key === 'Escape') { e.preventDefault(); hide(); }
      else if (e.key === 'Tab') {   // keep focus inside the card
        var f = card.querySelectorAll('button, a'), first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
  })();

  // ── Smooth wheel scrolling (desktop mice) ──
  // A notchy wheel moves the page in uneven jumps. Each notch now only moves
  // a target; the page glides toward it every frame and the glide carries on
  // through the gaps between notches, so it never stutters or stops dead.
  // Left native: trackpad pinch/zoom (ctrl), sideways scrolls, anything over
  // a scrollable box or a fixed layer (modals, menus), touch and keyboard.
  (function () {
    if (!window.requestAnimationFrame || !mq('(pointer: fine)')) return;
    var root = document.scrollingElement || document.documentElement;
    var target = 0, y = 0, setY = 0, raf = 0, prev = 0;
    function maxY() { return root.scrollHeight - window.innerHeight; }
    function native(el, dy) {
      for (; el && el !== document.body && el !== root; el = el.parentElement) {
        var cs = getComputedStyle(el);
        if (cs.position === 'fixed') return true;
        if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1 &&
            (dy > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0)) return true;
      }
      return getComputedStyle(document.body).overflow === 'hidden' ||
             getComputedStyle(root).overflow === 'hidden';
    }
    function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }
    function tick(t) {
      // something else moved the page (scrollbar drag, anchor, key): let go
      if (Math.abs(window.scrollY - setY) > 3) { stop(); return; }
      var dt = Math.min(64, t - (prev || t - 16.7)); prev = t;
      target = Math.max(0, Math.min(maxY(), target));
      if (window.FlexLexScrollWall) target = window.FlexLexScrollWall(target);
      y += (target - y) * (1 - Math.pow(1 - 0.13, dt / 16.7));
      if (Math.abs(target - y) < 0.4) y = target;
      root.style.scrollBehavior = 'auto';
      window.scrollTo(0, y); setY = window.scrollY;
      if (y !== target) raf = requestAnimationFrame(tick);
      else { raf = 0; root.style.scrollBehavior = ''; }
    }
    window.addEventListener('wheel', function (e) {
      if (e.ctrlKey || e.defaultPrevented || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if (native(e.target, e.deltaY)) { stop(); return; }
      var d = e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? window.innerHeight : 1);
      e.preventDefault();
      if (!raf) { y = setY = target = window.scrollY; prev = 0; }
      target = Math.max(0, Math.min(maxY(), target + d));
      if (window.FlexLexScrollWall) target = window.FlexLexScrollWall(target);
      if (!raf) raf = requestAnimationFrame(tick);
    }, { passive: false });
    ['mousedown', 'keydown', 'touchstart'].forEach(function (n) {
      window.addEventListener(n, function () { if (raf) { stop(); root.style.scrollBehavior = ''; } }, { passive: true });
    });
  })();

  // ── /features/: the eight modes as a glass constellation in the head ──
  // Duotone chips from ICONS (via FlexLexIconChip). Each one bobs on its
  // own phase; the loop stops under reduce motion (CSS) and pauses while
  // the panel is off screen. The pop-in entrance always plays.
  (function () {
    var box = document.querySelector('.fx-constellation');
    if (!box || !window.FlexLexIconChip) return;
    var MODES = [['style', 'Flashcards'], ['stylus_note', 'Write'], ['checklist', 'Multi Choice'],
                 ['assignment', 'Test'], ['extension', 'Match'], ['bolt', 'Rush'],
                 ['graphic_eq', 'Spell'], ['school', 'Learn']];
    var TILT = [-4, 3, -2, 2, -3, 4, 3, -4];
    box.innerHTML = MODES.map(function (m, i) {
      var chip = window.FlexLexIconChip(m[0]).replace('class="ic-chip"', 'class="ic-chip cst__chip"');
      return '<div class="cst__cell" style="--i:' + i + ';--r:' + TILT[i] + 'deg">' + chip +
             '<span class="cst__l">' + m[1] + '</span></div>';
    }).join('');
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        box.classList.toggle('is-off', !es[0].isIntersecting);
      }).observe(box);
    }
  })();

  // ── /features/: sticky jump bar — scroll-spy, stuck shadow, edge fades ──
  // The strip scrolls itself (scrollTo on the strip, never the page) so the
  // active chip stays in view on phones.
  (function () {
    var bar = document.getElementById('subnav');
    var strip = bar && bar.querySelector('.toc');
    if (!strip || !('IntersectionObserver' in window)) return;
    var links = Array.prototype.slice.call(strip.querySelectorAll('a[href^="#"]'));
    var secs = links.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
    var active = null;

    // One accent underline slides between the chips: transform only
    // (translateX + scaleX of a 100px bar), placed from the chip's offsets
    // inside the strip, so on phones it scrolls along with the strip.
    var ink = document.createElement('i');
    ink.className = 'toc__ink';
    ink.setAttribute('aria-hidden', 'true');
    strip.appendChild(ink);
    var inkPlaced = false;
    function inkTo(a) {
      if (!a) { ink.classList.remove('is-on'); return; }
      var x = a.offsetLeft + 12, w = Math.max(8, a.offsetWidth - 24);
      if (!inkPlaced) ink.style.transition = 'none';
      ink.style.transform = 'translateX(' + x + 'px) scaleX(' + (w / 100) + ')';
      ink.classList.add('is-on');
      if (!inkPlaced) { void ink.offsetWidth; ink.style.transition = ''; inkPlaced = true; }
    }
    window.addEventListener('resize', function () { if (active) { inkPlaced = false; inkTo(active); } });

    function edges() {
      var max = strip.scrollWidth - strip.clientWidth;
      strip.classList.toggle('can-l', max > 2 && strip.scrollLeft > 2);
      strip.classList.toggle('can-r', max > 2 && strip.scrollLeft < max - 2);
    }
    strip.addEventListener('scroll', edges, { passive: true });
    window.addEventListener('resize', edges);
    edges();

    function setActive(i) {
      var a = i < 0 ? null : links[i];
      if (a === active) return;
      // Read the strip geometry before touching classes (no forced restyle).
      var sw = strip.scrollWidth, cw = strip.clientWidth;
      var x = a ? a.offsetLeft - (cw - a.offsetWidth) / 2 : 0;
      if (active) { active.classList.remove('is-active', 'is-on'); active.removeAttribute('aria-current'); }
      active = a;
      inkTo(a);
      if (!a) return;
      a.classList.add('is-active', 'is-on');
      a.setAttribute('aria-current', 'true');
      if (sw > cw + 2) {
        strip.scrollTo({ left: Math.max(0, x), behavior: calm ? 'auto' : 'smooth' });
      }
    }

    // A section counts as "in view" while it crosses a line just under the
    // bar; the lowest such section wins (scrolling down hands over early).
    var inView = secs.map(function () { return false; });
    // §53: the line is the middle band of the screen (-45% / -50%), so the
    // chip changes as a section crosses the centre, in both directions.
    // Above the first section nothing is current.
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { var k = secs.indexOf(e.target); if (k >= 0) inView[k] = e.isIntersecting; });
      var pick = -1;
      for (var k = 0; k < inView.length; k++) if (inView[k]) pick = k;
      if (pick >= 0) setActive(pick);
      else {
        var e0 = es[0], rb = e0 && e0.rootBounds;
        if (rb && e0.target === secs[0] && e0.boundingClientRect.top >= rb.bottom) setActive(-1);
      }
    }, { rootMargin: '-45% 0px -50% 0px', threshold: 0 });
    secs.forEach(function (s) { if (s) io.observe(s); });

    // Stuck: the head has scrolled away under the bar.
    var head = document.querySelector('.phead');
    if (head) {
      new IntersectionObserver(function (es) {
        bar.classList.toggle('is-stuck', !es[0].isIntersecting);
      }, { rootMargin: '-140px 0px 0px 0px', threshold: 0 }).observe(head);
    }
    // Done: the closing download panel is on screen.
    var end = document.getElementById('download');
    if (end) {
      new IntersectionObserver(function (es) {
        bar.classList.toggle('is-done', es[0].isIntersecting);
      }, { rootMargin: '0px 0px -35% 0px', threshold: 0 }).observe(end);
    }
  })();

  // ── Home bento: the micro-visuals play on the way in, un-play on the way up ──
  // .bento-on drives CSS transitions (fx.css §26), so each visual plays
  // forward when 40% of it is in view and backward once it has dropped back
  // out under the bottom edge (scrolling up) — never cut off, never snapped.
  // Leaving through the TOP keeps it played, like every other reveal.
  // Runs under reduce motion too: these are entrances, not ambient loops.
  (function () {
    var vis = document.querySelectorAll('.bento-vis');
    if (!vis.length) return;
    if (!('IntersectionObserver' in window)) {
      vis.forEach(function (v) { v.classList.add('bento-on'); });
      return;
    }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        var v = e.target;
        if (e.isIntersecting && e.intersectionRatio >= .4) v.classList.add('bento-on');
        else if (!e.isIntersecting && e.rootBounds && e.boundingClientRect.top >= e.rootBounds.bottom) v.classList.remove('bento-on');
      });
    }, { rootMargin: '0px 0px -10% 0px', threshold: [0, .2, .4, .6, .8, 1] });
    vis.forEach(function (v) { io.observe(v); });
  })();

  // ═══ §29 · SRS curve (2026-11-21, batch 2/2) ═══════════════════════════
  // A forgetting curve over the four review cards: each review is a dot at
  // the top, each decay a line that falls away until the next review lifts
  // it back up; the dashed tail is what you would forget without that
  // review. The markup is a <template id="srs-curve"> on each page (a wide
  // and a narrow drawing; CSS shows one). It draws segment by segment once
  // 45% of it is in view, and un-draws when it drops back out under the
  // bottom edge (scrolling up), so it replays next time. CSS transitions do
  // all of it (fx.css §29), so a reversal mid-way carries on from where it
  // is, never a snap. Runs under reduce motion too: an entrance, not a loop.
  (function () {
    var tpl = document.getElementById('srs-curve');
    var sec = document.getElementById('srs');
    if (!tpl || !sec || !tpl.content) return;
    var fig = tpl.content.firstElementChild;
    if (!fig) return;
    fig = fig.cloneNode(true);
    var steps = sec.querySelector('.srs__steps');
    var home = sec.querySelector('.srs__grid');
    if (home && steps && steps.parentNode === home) {
      // Home: a right-hand column of curve + cards (the cards keep their reveal)
      var col = document.createElement('div');
      col.className = 'srs__col';
      home.insertBefore(col, steps);
      col.appendChild(fig);
      col.appendChild(steps);
    } else {
      // /features/: above the "How the interval grows" card, if it is there
      var card = null;
      Array.prototype.some.call(sec.querySelectorAll('.fitem h3'), function (h) {
        if (/how the interval grows/i.test(h.textContent)) { card = h.closest('.fitem'); return true; }
        return false;
      });
      if (!card) return;
      fig.classList.add('srs-curve--in-list');
      card.parentNode.insertBefore(fig, card);
    }
    // Lengths once, here: never in a scroll handler.
    Array.prototype.forEach.call(fig.querySelectorAll('.srs-curve__seg'), function (p) {
      var len = 0;
      try { len = p.getTotalLength(); } catch (e) {}
      p.style.setProperty('--len', (Math.ceil(len) + 2) + 'px');
    });
    var cards = steps ? steps.querySelectorAll('.srs__step') : [];
    var GAP = 460, LAND = 140, timers = [];      // keep in step with fx.css §29
    function clear() { timers.forEach(clearTimeout); timers = []; }
    function hit(i) {
      var c = cards[i];
      if (!c) return;
      c.classList.remove('is-hit');
      void c.offsetWidth;                // restart the flash if it is still on
      c.classList.add('is-hit');
      timers.push(setTimeout(function () { c.classList.remove('is-hit'); }, 600));
    }
    var on = false;
    function play() {
      if (on) return;
      on = true;
      clear();
      fig.classList.add('is-on');
      for (var i = 0; i < 4; i++) timers.push(setTimeout(hit.bind(null, i), i * GAP + LAND));
    }
    function unplay() {
      if (!on) return;
      on = false;
      clear();
      fig.classList.remove('is-on');
    }
    if (!('IntersectionObserver' in window)) { play(); return; }
    new IntersectionObserver(function (es) {
      var e = es[0];
      if (e.isIntersecting && e.intersectionRatio >= .45) play();
      else if (!e.isIntersecting && e.rootBounds && e.boundingClientRect.top >= e.rootBounds.bottom) unplay();
    }, { threshold: [0, .45, .7, 1] }).observe(fig);
  })();

  // ═══ §30 · Back-to-top tuck (2026-11-21, batch 2/2) ════════════════════
  // The floating arrow fades aside whenever it would sit on a button, a FAQ
  // chevron or a footer link, and comes back in the gaps between them.
  // Rects are measured in document space on load, resize, font load, FAQ
  // toggles and deck scrolls (debounced); the scroll tick is maths only.
  (function () {
    var btn = document.getElementById('backToTop');
    if (!btn || !window.requestAnimationFrame) return;
    var SEL = '#pricing .btn, #faq summary, .cta .btn, .cta a[href*=play], ' +
              '.footer .btn, .footer a, .qr-btn, .feedback__form .btn, ' +
              '.feedback__form input, .feedback__form textarea, #srs .btn, .story .btn';
    var rects = [], vw = 0, vh = 0, bR = 0, bB = 0, bW = 0, bH = 0, M = 8;
    var tucked = false, queued = false, recQ = 0;
    // Document-space box from the offset chain: immune to reveal transforms
    // (cards still sliding in), corrected for scrolled boxes (phone decks).
    function docBox(el) {
      var x = 0, y = 0, n = el;
      if (!el.offsetParent) return null;                  // display: none, or fixed
      while (n) {
        x += n.offsetLeft; y += n.offsetTop;
        var op = n.offsetParent;
        for (var a = n.parentElement; a && a !== document.body && a !== document.documentElement; a = a.parentElement) {
          x -= a.scrollLeft; y -= a.scrollTop;
          if (a === op) break;
        }
        if (op && op !== document.body && getComputedStyle(op).position === 'fixed') return null;
        n = op;
      }
      var w = el.offsetWidth, h = el.offsetHeight;
      if (!w || !h) return null;
      return [x, y, x + w, y + h];
    }
    function measure() {
      recQ = 0;
      vw = document.documentElement.clientWidth || window.innerWidth;
      vh = window.innerHeight;
      var cs = getComputedStyle(btn);
      bR = parseFloat(cs.right) || 0; bB = parseFloat(cs.bottom) || 0;
      bW = btn.offsetWidth; bH = btn.offsetHeight;
      rects = [];
      Array.prototype.forEach.call(document.querySelectorAll(SEL), function (el) {
        if (el === btn || btn.contains(el)) return;
        var b = docBox(el);
        if (b) rects.push(b);
      });
      check();
    }
    function recache(ms) {
      clearTimeout(recQ);
      recQ = setTimeout(measure, ms == null ? 150 : ms);
    }
    function check() {
      queued = false;
      var y = window.scrollY;
      var l = vw - bR - bW - M, r = vw - bR + M;
      var t = y + vh - bB - bH - M, b = y + vh - bB + M;
      var hit = false;
      for (var i = 0; i < rects.length; i++) {
        var q = rects[i];
        if (q[0] < r && q[2] > l && q[1] < b && q[3] > t) { hit = true; break; }
      }
      if (hit !== tucked) { tucked = hit; btn.classList.toggle('is-tucked', hit); }
    }
    window.addEventListener('scroll', function () {
      if (!queued) { queued = true; requestAnimationFrame(check); }
    }, { passive: true });
    window.addEventListener('resize', function () { recache(); }, { passive: true });
    window.addEventListener('load', function () { recache(0); setTimeout(function () { recache(0); }, 1200); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { recache(); });
    // FAQ heights change while an answer opens or closes: measure once it settles.
    document.addEventListener('toggle', function (e) {
      if (e.target && e.target.tagName === 'DETAILS') recache(460);
    }, true);
    // Phone decks scroll sideways; the plans' buttons move with them.
    document.addEventListener('scroll', function (e) {
      if (e.target && e.target.nodeType === 1) recache(200);
    }, { passive: true, capture: true });
    // The dock lifts the button when it is out (fx-dock-up): re-read its offsets.
    if (window.MutationObserver) {
      var last = document.body.className;
      new MutationObserver(function () {
        if (document.body.className === last) return;
        last = document.body.className;
        recache(60);
      }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    }
    measure();
  })();
  // ═══ §44/§45 · Hero: trust glyphs + phone power-on (2026-11-21, batch 2/3)
  // The trust line's three glyphs are the duotone set drawn without a chip
  // (fx.css 44.5). The phone's power-on cascade is CSS keyframes (§45);
  // from 900px it runs from page load. Below, the phone sits under the
  // fold, so it is held paused (.fx-pw-io) until a fifth of it is in view.
  (function () {
    document.querySelectorAll('.hero__assure > span > .sym').forEach(function (s) {
      var key = s.textContent.trim(), d = ICONS[key];
      if (!d) return;
      var g = document.createElement('i');
      g.className = 'ha-g';
      g.setAttribute('aria-hidden', 'true');
      g.style.setProperty('--g1', d[1]);
      g.style.setProperty('--g2', d[2]);
      g.innerHTML = svgIcon(key);
      s.replaceWith(g);
    });
    var phone = document.querySelector('.hero .phone');
    if (!phone || !window.matchMedia) return;
    if (!window.matchMedia('(max-width: 899px)').matches || !('IntersectionObserver' in window)) {
      phone.classList.add('is-on');
      return;
    }
    document.documentElement.classList.add('fx-pw-io');
    var io = new IntersectionObserver(function (es) {
      var e = es[es.length - 1];
      if (e.isIntersecting && e.intersectionRatio >= .2) {
        phone.classList.add('is-on');
        io.disconnect();
      }
    }, { threshold: [0, .2, .4] });
    io.observe(phone);
  })();

  // ═══ §46 · Quiet nav: current page + compact island ═══════════════════
  // aria-current="page" on the link to the page we are on (fx.css draws the
  // dot). A 1px sentinel 40px down the page flips .nav--compact through an
  // observer: nothing runs on scroll.
  (function () {
    var nav = document.getElementById('nav');
    if (!nav) return;
    function norm(p) {
      p = p.replace(/index\.html$/, '');
      return p.slice(-1) === '/' ? p : p + '/';
    }
    var here = norm(location.pathname);
    nav.querySelectorAll('.nav__links a[href]').forEach(function (a) {
      var h = a.getAttribute('href') || '';
      if (h.charAt(0) !== '/' || h.indexOf('#') !== -1) return;
      if (norm(h) === here && here !== '/') a.setAttribute('aria-current', 'page');
    });
    if (!('IntersectionObserver' in window)) return;
    var mark = document.createElement('div');
    mark.setAttribute('aria-hidden', 'true');
    mark.style.cssText = 'position:absolute;top:40px;left:0;width:1px;height:1px;pointer-events:none;visibility:hidden';
    document.body.appendChild(mark);
    new IntersectionObserver(function (es) {
      var e = es[es.length - 1];
      nav.classList.toggle('nav--compact', !e.isIntersecting && e.boundingClientRect.top < 0);
    }).observe(mark);
  })();

  // ═══ §47 · Deal the deck (#modes) ══════════════════════════════════════
  // The first time the grid reaches the reveal line, its eight tiles appear
  // as one pile at the grid's centre (40px higher when it came in from the
  // top, scrolling up) and are dealt to their places one after another.
  // Rects are read in one pass, then only classes and vars are written.
  // Until then the tiles wait hidden (.deal-wait) — but only while the grid
  // has not been seen: the observer deals on whatever frame it first
  // shows, so a deep link to #modes lands on a deal that ends dealt.
  // Afterwards every class, var and z-index is removed, so hover, the
  // spotlight and the modal's grow-from-tile read the settled boxes.
  // Phones (the swipe deck, under 600px) fan the visible cards in instead.
  (function () {
    var grid = document.querySelector('#modes .modes');
    if (!grid || !('IntersectionObserver' in window) || !window.matchMedia) return;
    var tiles = Array.prototype.slice.call(grid.children).filter(function (t) { return t.classList.contains('tile'); });
    if (tiles.length < 2) return;
    var phone = window.matchMedia('(max-width: 600px)');
    var VARS = ['--dx', '--dy', '--rot', '--di'];
    grid.classList.add('deal-wait');

    function clean() {
      grid.classList.remove('is-dealing', 'deal-up');
      tiles.forEach(function (t) {
        t.classList.remove('deal-start', 'deal-go');
        VARS.forEach(function (v) { t.style.removeProperty(v); });
        t.style.zIndex = '';
      });
    }
    function deal(up) {
      var g = grid.getBoundingClientRect();
      var cx = g.left + g.width / 2, cy = g.top + g.height / 2 - (up ? 40 : 0);
      var rects = tiles.map(function (t) { return t.getBoundingClientRect(); });   // the one read pass
      var n = tiles.length;
      tiles.forEach(function (t, i) {
        var r = rects[i];
        t.style.setProperty('--dx', (cx - (r.left + r.width / 2) + i * 2).toFixed(1) + 'px');
        t.style.setProperty('--dy', (cy - (r.top + r.height / 2) + i * 2).toFixed(1) + 'px');
        t.style.setProperty('--rot', (((i * 37) % 13) - 6) + 'deg');
        t.style.setProperty('--di', i);
        t.style.zIndex = String(n - i + 1);
        t.classList.add('deal-start', 'in');
      });
      grid.classList.add('is-dealing');
      grid.classList.toggle('deal-up', !!up);
      grid.classList.remove('deal-wait');
      void grid.offsetWidth;                       // paint the pile's start state
      var went = false, ended = false;
      function end() {
        if (ended) return;
        ended = true;
        grid.removeEventListener('pointerdown', end, true);
        clean();
      }
      // A press mid-deal settles the deck at once; the click that follows
      // lands on the settled tile and reaches modes.js's [data-mode] handler.
      grid.addEventListener('pointerdown', end, { once: true, capture: true });
      function go() {
        if (went) return;
        went = true;
        tiles.forEach(function (t) { t.classList.add('deal-go'); });
        var last = tiles[n - 1];
        last.addEventListener('transitionend', function f(e) {
          if (e.target !== last || e.propertyName !== 'transform') return;
          last.removeEventListener('transitionend', f);
          end();
        });
        setTimeout(end, 180 + (n - 1) * 40 + 560 + 400);   // floor, should transitionend never come
      }
      requestAnimationFrame(go);
      setTimeout(go, 50);
    }
    function fan() {
      grid.classList.remove('deal-wait');
      var vw = window.innerWidth;
      var ease = (getComputedStyle(document.documentElement).getPropertyValue('--spring-soft') || '').trim();
      var vis = tiles.filter(function (t) {
        var r = t.getBoundingClientRect();
        return r.right > 0 && r.left < vw;
      });
      vis.forEach(function (t, i) {
        if (!t.animate) return;
        var k = parseFloat(t.style.getPropertyValue('--k')) || 0;
        var to = { transform: 'none', opacity: Math.max(0, 1 - k * .4) };
        var from = { transform: 'rotate(-8deg) translateX(-40px)', opacity: 0 };
        var opt = { duration: 520, delay: i * 70, easing: ease || 'cubic-bezier(.16, 1, .3, 1)', fill: 'backwards' };
        try { t.animate([from, to], opt); }
        catch (err) { opt.easing = 'cubic-bezier(.16, 1, .3, 1)'; t.animate([from, to], opt); }
      });
    }
    var io = new IntersectionObserver(function (es) {
      var e = es[es.length - 1];
      if (!e.isIntersecting || e.intersectionRatio < .06) return;
      io.disconnect();
      if (phone.matches) fan();
      else deal(e.boundingClientRect.top < 0);
    }, { rootMargin: '0px 0px -12% 0px', threshold: [0, .06] });
    io.observe(grid);
  })();

  // ═══ §48 · The story writes itself (#story card) ═══════════════════════
  // Numbers the highlighted words (--i) and wraps the plain prose between
  // them in .st-ink (a walk over the text's own nodes; inline only, so the
  // line breaks stay exactly where they were). .story-on is added at 35% in
  // view and removed only once the card is fully out; the CSS (§48) does
  // the rest. The tap-to-translate handlers on .w are untouched.
  (function () {
    var text = document.querySelector('.story__text');
    var card = text && text.closest('.story__card');
    if (!card || !('IntersectionObserver' in window)) return;
    var i = 0;
    Array.prototype.slice.call(text.childNodes).forEach(function (node) {
      if (node.nodeType === 3) {
        if (!node.textContent.trim()) return;
        var s = document.createElement('span');
        s.className = 'st-ink';
        s.textContent = node.textContent;
        text.replaceChild(s, node);
      } else if (node.nodeType === 1 && node.classList.contains('w')) {
        node.style.setProperty('--i', i++);
      }
    });
    document.documentElement.classList.add('js-story');
    new IntersectionObserver(function (es) {
      var e = es[es.length - 1];
      if (e.isIntersecting && e.intersectionRatio >= .35) card.classList.add('story-on');
      else if (!e.isIntersecting) card.classList.remove('story-on');
    }, { threshold: [0, .35] }).observe(card);
  })();

  // ═══ §54 · iPhone visitors get a straight answer (batch 3/3) ══════════
  // html.is-ios swaps the hero's platform line for an Android-only pill
  // with a link to the in-browser builder (fx.css §54). iPadOS reports as
  // a Mac, so a Mac with a touch screen counts too.
  (function () {
    var ua = navigator.userAgent || '';
    var ios = /iPhone|iPad|iPod/.test(ua) ||
              (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (ios) document.documentElement.classList.add('is-ios');
  })();

  // ═══ §55 · /features showcase: duotone chips in the lead visuals ═══════
  // [data-chip] spots in the lead cards take a glossy chip of the duotone
  // set. Their entrances are CSS keyed on .bento-on (the home bento
  // observer above drives every .bento-vis, forward and back).
  (function () {
    if (!window.FlexLexIconChip) return;
    document.querySelectorAll('.flead [data-chip]').forEach(function (el) {
      el.innerHTML = window.FlexLexIconChip(el.getAttribute('data-chip'));
    });
  })();

  // ═══ §56 · /create: live preview, sample ghost, step rail (batch 3/3) ══
  // Everything here READS the builder (its inputs and #result) and never
  // writes a value, so the rows, the encoder and the import are untouched.
  //  · The front card mirrors the first word and its translation with a
  //    160ms cross-fade; a newer change finishes the running one first.
  //  · While every row is empty the card plays the page's own sample words,
  //    turning over every 2.4s. The turn is a transition; the loop is
  //    ambient, so under reduce motion the first sample just sits there.
  //    The first input anywhere in the form, or "Try a sample set", ends
  //    the loop for good.
  //  · The rail: 1→2 fills once two words have both sides; 2→3 fills and
  //    step 3 lights once a share link exists.
  (function () {
    var rowsEl = document.getElementById('rows');
    var card = document.querySelector('.cr-prev__card');
    var face = document.getElementById('crPrevFace');
    if (!rowsEl || !card || !face) return;
    var $ = function (id) { return document.getElementById(id); };
    var wordEl = $('crPrevWord'), trEl = $('crPrevTr'), side = $('crPrevSide');
    var nameEl = $('crPrevName'), metaEl = $('crPrevMeta');
    var result = $('result');
    var steps = document.querySelectorAll('.cr-steps li');
    // The page's own sample set (create/index.html SAMPLE), else a copy.
    var SAMPLES = [['die Wolke', 'the cloud'], ['der Regen', 'the rain'], ['der Hund', 'the dog'], ['das Wetter', 'the weather']];
    try { if (typeof SAMPLE !== 'undefined' && SAMPLE.words && SAMPLE.words.length) SAMPLES = SAMPLE.words; } catch (e) { /* keep the copy */ }

    function read() {
      var first = null, n = 0, full = 0;
      rowsEl.querySelectorAll('.word-row').forEach(function (row) {
        var f = row.querySelectorAll('input');
        var w = (f[0] && f[0].value || '').trim(), t = (f[1] && f[1].value || '').trim();
        if (w || t) { n++; if (!first) first = [w, t]; }
        if (w && t) full++;
      });
      return { first: first, n: n, full: full };
    }

    // Cross-fade: a copy of the old face sits on top and fades out while
    // the face underneath, already holding the new text, fades in.
    var running = [];
    function settle() { running.forEach(function (a) { a.finish(); }); running = []; }
    function show(w, t, sideTxt, how) {
      if (wordEl.textContent === w && trEl.textContent === t && side.textContent === sideTxt) return;
      settle();
      if (how === 'fade' && face.animate) {
        var old = face.cloneNode(true);
        old.removeAttribute('id');
        old.querySelectorAll('[id]').forEach(function (n) { n.removeAttribute('id'); });
        old.classList.add('cr-prev__face--old');
        old.setAttribute('aria-hidden', 'true');
        card.appendChild(old);
        wordEl.textContent = w; trEl.textContent = t; side.textContent = sideTxt;
        var a1 = old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'ease-out', fill: 'forwards' });
        var a2 = face.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
        a1.onfinish = function () { old.remove(); };
        running.push(a1, a2);
        return;
      }
      wordEl.textContent = w; trEl.textContent = t; side.textContent = sideTxt;
    }

    // The sample ghost.
    var ghost = true, loop = !calm, gi = 0, gBack = false, gTimer = 0, inView = true, turn = null;
    function ghostPaint() {
      var p = SAMPLES[gi % SAMPLES.length];
      card.classList.add('is-ghost');
      card.classList.remove('is-empty');
      if (!loop) show(p[0], p[1], 'Front', 'set');
      else show(gBack ? p[1] : p[0], '', gBack ? 'Back' : 'Front', 'set');
    }
    function advance() { gBack = !gBack; if (!gBack) gi++; }
    // A turn: edge-on (190ms), new side painted, back in (260ms). The edge-on
    // pose is held inline between the two, so no frame shows the old side.
    function flip() {
      if (!ghost || !loop) return;
      if (!card.animate) { advance(); ghostPaint(); schedule(); return; }
      var out = card.animate([{ transform: 'perspective(700px) rotateY(0deg)' }, { transform: 'perspective(700px) rotateY(90deg)' }],
                             { duration: 190, easing: 'cubic-bezier(.5, 0, .9, .5)' });
      turn = out;
      out.onfinish = function () {
        if (turn !== out) return;
        if (!ghost) { turn = null; card.style.transform = ''; return; }
        advance();
        ghostPaint();
        card.style.transform = 'perspective(700px) rotateY(-90deg)';
        var back = card.animate([{ transform: 'perspective(700px) rotateY(-90deg)' }, { transform: 'perspective(700px) rotateY(0deg)' }],
                                { duration: 260, easing: 'cubic-bezier(.2, .9, .3, 1.15)' });
        turn = back;
        back.onfinish = function () {
          if (turn !== back) return;
          turn = null;
          card.style.transform = '';
          schedule();
        };
      };
    }
    function schedule() {
      clearTimeout(gTimer);
      if (!ghost || !loop || !inView || turn) return;
      gTimer = setTimeout(flip, 2400);
    }
    function kill() {
      if (!ghost) return;
      ghost = false;
      clearTimeout(gTimer);
      var t = turn;
      turn = null;
      if (t) t.finish();
      card.style.transform = '';
      card.classList.remove('is-ghost');
    }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        inView = es[es.length - 1].isIntersecting;
        if (inView) schedule(); else clearTimeout(gTimer);
      }).observe(card);
    }

    // The rail reads the rows and whether #result is showing a link.
    function rail(st) {
      var linked = !!(result && result.classList.contains('show'));
      if (steps[1]) steps[1].classList.toggle('is-lit', st.full >= 2 || linked);
      if (steps[2]) steps[2].classList.toggle('is-lit', linked);
    }

    function paint(how) {
      var st = read();
      var src = ($('srcLang').value || '').trim(), tgt = ($('tgtLang').value || '').trim();
      if (nameEl) nameEl.textContent = ($('setName').value || '').trim() || 'My Set';
      if (metaEl) metaEl.textContent = (src || 'From') + ' → ' + (tgt || 'To') + ' · ' + st.n + (st.n === 1 ? ' word' : ' words');
      if (st.n) kill();
      if (ghost) ghostPaint();
      else if (st.first) {
        card.classList.remove('is-empty');
        show(st.first[0] || st.first[1], (st.first[0] ? st.first[1] : '') || '…', 'Front', how);
      } else {
        card.classList.add('is-empty');
        show('your first word', 'its translation', 'Front', how);
      }
      rail(st);
    }

    document.addEventListener('input', function () { kill(); paint('fade'); });
    var sb = $('sampleBtn');
    if (sb) sb.addEventListener('click', kill, true);
    if (window.MutationObserver) {
      new MutationObserver(function () { paint('fade'); }).observe(rowsEl, { childList: true });
      if (result) new MutationObserver(function () { rail(read()); }).observe(result, { attributes: true, attributeFilter: ['class'] });
    }
    paint('set');
    schedule();
  })();

  // ═══ §49.1 · The "Pick a mode" hint bows out after the first preview ════
  (function () {
    var hint = document.querySelector('#modes .try');
    if (!hint) return;
    function check() {
      setTimeout(function () {
        if (!document.querySelector('.mx.is-open')) return;
        hint.classList.add('try--done');
        document.removeEventListener('click', check);
      }, 80);
    }
    document.addEventListener('click', check);
  })();
  // ═══ §61 · Touch: an instant press on everything tappable (fx.css §61) ═══
  // Touch browsers hold :active back while they wait to see if a touch is
  // a scroll, so a tap felt dead. Under (hover: none) the nearest tappable
  // gets .is-press on pointerdown (shadow collapses, fx.css §61) and a WAAPI
  // squeeze on the independent `scale` property (60ms in, a spring out), so
  // no transform or transition the element already owns is touched. The
  // press lets go on lift, cancel, 10px of travel, any scroll, or 600ms.
  // The empty passive touchstart is the iOS switch that enables :active.
  (function () {
    if (!mq('(hover: none)')) return;
    document.addEventListener('touchstart', function () {}, { passive: true });
    var SEL = 'a[href], button, summary, label, [role="button"], [data-mode], [data-qr], .tile, .fcard, .plan, ' +
      '.srs__step, .story__card, .faq__q, .fact, .fitem, .proof__panel .stat, .social__link, .hero__trust span, .cst__cell';
    var SPRING = 'cubic-bezier(.34, 1.56, .64, 1)';
    var on = null, x0 = 0, y0 = 0, timer = 0, anim = null;
    function scaleOf(el) { var v = getComputedStyle(el).scale; return v && v !== 'none' && v !== '1' ? v : null; }
    function release() {
      if (!on) return;
      var el = on;
      on = null;
      clearTimeout(timer);
      el.classList.remove('is-press');
      if (!anim) return;
      var cur = scaleOf(el) || '1';
      anim.cancel();
      anim = null;
      if (el.animate) el.animate([{ scale: cur }, { scale: '1' }], { duration: 320, easing: SPRING });
    }
    document.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'touch' || !e.isPrimary) return;
      release();
      var t = e.target;
      if (!t || !t.closest || t.closest('input, textarea, select, [contenteditable="true"]')) return;
      var el = t.closest(SEL);
      if (!el || el.disabled || el.closest('[aria-hidden="true"]')) return;
      on = el; x0 = e.clientX; y0 = e.clientY;
      el.classList.add('is-press');
      // Deck cards and chips already own `scale` (focus, float): class only.
      if (el.animate && !scaleOf(el) && !el.closest('.fx-deck')) {
        anim = el.animate([{ scale: '1' }, { scale: '.97' }], { duration: 60, easing: 'ease-out', fill: 'forwards' });
      }
      timer = setTimeout(release, 600);
    }, { passive: true, capture: true });
    document.addEventListener('pointermove', function (e) {
      if (on && e.isPrimary && Math.abs(e.clientX - x0) + Math.abs(e.clientY - y0) > 10) release();
    }, { passive: true, capture: true });
    ['pointerup', 'pointercancel'].forEach(function (n) { document.addEventListener(n, release, { passive: true, capture: true }); });
    window.addEventListener('scroll', release, { passive: true, capture: true });
  })();
  // ═══ §63 · Phone + tablet: nav sheet mechanics (r7 batch 3) ═══════════
  // While the sheet is open (≤880px) the page behind it holds still:
  // html.fx-sheet-open (fx.css §63) — mirrored from the sheet's own `open`
  // class, so every close path (Esc, the scrim, a link, the theme button,
  // paint() on a resize) clears it too. iOS ignores overflow on <html>
  // for touch, so a touchmove outside the sheet is cancelled as well.
  // Every link in the sheet closes it (the rail-only FAQ / Feedback links
  // are added after script.js wired its closers). On touch, an in-page
  // jump is a dip: the page fades out in 120ms, jumps instantly, and fades
  // back in over 220ms — no smooth scroll through the whole page, no
  // one-frame snap. Desktop (the smooth-wheel block) never comes here.
  (function () {
    var links = document.getElementById('navLinks');
    var toggle = document.getElementById('navToggle');
    if (!links || !toggle || !window.matchMedia) return;
    var sheetMq = window.matchMedia('(max-width: 880px)');
    var root = document.documentElement;
    function isOpen() { return links.classList.contains('open'); }
    // The touchmove guard is only attached while the sheet is open: a
    // non-passive listener on the document would otherwise make every
    // touch scroll on the page wait for the main thread.
    function guard(e) {
      if (!e.cancelable) return;
      var t = e.target;
      var inside = t && t.closest && t.closest('#navLinks');
      if (!inside || links.scrollHeight <= links.clientHeight + 1) e.preventDefault();
    }
    var guarded = false;
    function sync() {
      var on = isOpen() && sheetMq.matches;
      root.classList.toggle('fx-sheet-open', on);
      if (on !== guarded) {
        guarded = on;
        if (on) document.addEventListener('touchmove', guard, { passive: false });
        else document.removeEventListener('touchmove', guard, { passive: false });
      }
    }
    function shut() {
      if (!isOpen()) return;
      links.classList.remove('open');
      toggle.setAttribute('aria-expanded', 'false');
    }
    if (window.MutationObserver) {
      new MutationObserver(sync).observe(links, { attributes: true, attributeFilter: ['class'] });
    }
    var onMq = function () { if (!sheetMq.matches) shut(); sync(); };
    if (sheetMq.addEventListener) sheetMq.addEventListener('change', onMq);
    else if (sheetMq.addListener) sheetMq.addListener(onMq);
    window.addEventListener('resize', onMq);

    var touch = mq('(pointer: coarse)') || mq('(hover: none)');
    var main = document.getElementById('main');
    var foot = document.querySelector('.footer');
    var dipping = false;
    links.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href]');
      if (!a) return;
      var url;
      try { url = new URL(a.href, location.href); } catch (x) { url = null; }
      var id = url && url.hash ? decodeURIComponent(url.hash.slice(1)) : '';
      var dest = id && url.pathname === location.pathname && url.origin === location.origin
        ? document.getElementById(id) : null;
      if (!touch || !sheetMq.matches || !dest || !main || !main.animate) { shut(); return; }
      e.preventDefault();
      shut();
      if (dipping) return;
      dipping = true;
      var layers = [main, foot].filter(Boolean);
      var outs = layers.map(function (el) {
        return el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'forwards' });
      });
      outs[0].onfinish = function () {
        // `instant` beats html { scroll-behavior: smooth }; scroll-padding
        // (the floating bar) is honoured.
        try { dest.scrollIntoView({ block: 'start', behavior: 'instant' }); }
        catch (x) { dest.scrollIntoView(true); }
        if (history.pushState) history.pushState(null, '', '#' + id);
        // One frame for the reveals at the landing spot to arm, then in.
        requestAnimationFrame(function () {
          layers.forEach(function (el, i) {
            var inA = el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'cubic-bezier(0, 0, .2, 1)' });
            outs[i].cancel();
            if (i === 0) inA.onfinish = inA.oncancel = function () { dipping = false; };
          });
        });
      };
    });
  })();

  // ═══ §63 · Phone + tablet: off-screen loops pause (r7 batch 3) ════════
  // On a phone every infinite loop costs battery even far off screen —
  // the proof globe's SVG rings re-ran layout every frame, the gold "free."
  // restyled every frame, from anywhere on the page. One observer (200px
  // margin) sets .fx-off on each looping region while it is away; fx.css
  // §63 pauses only that region's infinite loops (never an entrance), so
  // everything is exactly as it was the moment it scrolls back in.
  (function () {
    if (!('IntersectionObserver' in window)) return;
    // r9: every width — desktop ran 13-40 loops off screen too.
    var list = document.querySelectorAll('.hero, .proof, .section, .ticker, .cta, .footer');
    if (!list.length) return;
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { e.target.classList.toggle('fx-off', !e.isIntersecting); });
    }, { rootMargin: '200px 0px' });
    Array.prototype.forEach.call(list, function (el) { io.observe(el); });
    // r2: two loopers sit at one end of a very tall region, so the region
    // stays "on" long after they leave: the tour phone (Rush lane, typing
    // caret) once the next section is up, and the finale orbit and logo
    // while the footer is read. Each gets its own observer, no margin.
    var near = document.querySelectorAll('.tour__stick, .cta__orbit');
    if (!near.length) return;
    var io2 = new IntersectionObserver(function (es) {
      es.forEach(function (e) { e.target.classList.toggle('fx-off', !e.isIntersecting); });
    });
    Array.prototype.forEach.call(near, function (el) { io2.observe(el); });
  })();
  // ═══ §67 · Proof + pricing loops run only while seen (2026-12-23) ══════
  // The globe, the 4.8 star and the gold "free." are the paint-heavy loops
  // the owner keeps (they even run under reduced motion). Each region gets
  // .is-live while its animated part is actually on screen; fx.css §67
  // pauses them otherwise, at every width.
  (function () {
    if (!('IntersectionObserver' in window)) return;
    var pairs = [['proof', '.proof__panel'], ['pricing', null]];
    var on = false;
    pairs.forEach(function (p) {
      var sec = document.getElementById(p[0]);
      if (!sec) return;
      var watch = (p[1] && sec.querySelector(p[1])) || sec;
      on = true;
      new IntersectionObserver(function (es) {
        sec.classList.toggle('is-live', es[0].isIntersecting);
      }).observe(watch);
    });
    if (on) document.documentElement.classList.add('fx-live-io');
  })();

  // ═══ §63 · Phones: the air after the pinned tour (r7 batch 3) ═════════
  // The tour's stage ends with a little air of its own, more on tall phones
  // (the phone stops growing at full size). Its depth is measured on
  // resize only — inside the pin, so the scroll position never matters —
  // and handed to fx.css §63 as --tour-tail on #features, the section after it.
  (function () {
    var pin = document.querySelector('.tour__pin');
    var texts = pin && pin.querySelector('.tour__texts');
    var next = document.getElementById('features');
    if (!pin || !texts || !next || !window.matchMedia) return;
    var phoneMq = window.matchMedia('(max-width: 600px)');
    var q = 0;
    function measure() {
      q = 0;
      if (!phoneMq.matches) { next.style.removeProperty('--tour-tail'); return; }
      var t = pin.getBoundingClientRect().bottom - texts.getBoundingClientRect().bottom;
      next.style.setProperty('--tour-tail', Math.max(0, Math.round(t)) + 'px');
    }
    // Two frames: after the tour's own fit (fx.js, one rAF on resize).
    function queue() {
      if (q) return;
      q = requestAnimationFrame(function () { q = requestAnimationFrame(measure); });
    }
    queue();
    window.addEventListener('resize', queue);
    window.addEventListener('load', queue);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(queue);
  })();

  // ═══ §64 · System (r8): menu bars, progress line, prefetch, logo home ══
  // Styles in system.css §S4–§S6.
  //  · #navToggle draws three bars that fold into an X (springy) instead of
  //    a one-frame glyph swap. The .sym glyph stays (script.js still writes
  //    it) and is only hidden visually.
  //  · The reading-progress hairline shows inside the island's bottom edge
  //    once the page has moved (.has-progress, from the same sentinel idea
  //    as script.js: an observer, no scroll reads).
  //  · Internal links prefetch on intent (hover 200ms / pointerdown) via
  //    speculation rules: prefetch only, so every entrance still plays.
  //  · On touch, the home logo far down the page dips home (fade out,
  //    instant jump, fade in) instead of a long smooth scroll.
  (function () {
    var nav = document.getElementById('nav');
    var toggle = document.getElementById('navToggle');
    if (toggle && !toggle.querySelector('.nt-bars')) {
      var bars = document.createElement('span');
      bars.className = 'nt-bars';
      bars.setAttribute('aria-hidden', 'true');
      bars.innerHTML = '<i></i><i></i><i></i>';
      toggle.appendChild(bars);
      toggle.classList.add('has-bars');
    }

    var prog = nav && nav.querySelector(':scope > .nav__progress');
    var pin = nav && nav.querySelector('.nav__inner');
    if (prog && pin) pin.appendChild(prog);
    if (nav && 'IntersectionObserver' in window) {
      var s = document.createElement('div');
      s.setAttribute('aria-hidden', 'true');
      s.style.cssText = 'position:absolute;top:0;left:0;width:1px;height:140px;pointer-events:none;visibility:hidden';
      document.body.appendChild(s);
      new IntersectionObserver(function (es) {
        nav.classList.toggle('has-progress', !es[0].isIntersecting);
      }).observe(s);
    }

    try {
      if (window.HTMLScriptElement && HTMLScriptElement.supports && HTMLScriptElement.supports('speculationrules')) {
        var sr = document.createElement('script');
        sr.type = 'speculationrules';
        sr.textContent = JSON.stringify({
          prefetch: [{
            source: 'document',
            where: { and: [
              { href_matches: '/*' },
              { not: { href_matches: '/s/*' } },
              { not: { selector_matches: '[target=_blank], [download], [href^="#"]' } }
            ] },
            eagerness: 'moderate'
          }]
        });
        document.head.appendChild(sr);
      }
    } catch (x) { /* never needed to navigate */ }

    var logo = nav && nav.querySelector('.nav__logo');
    var main = document.getElementById('main');
    var touch = mq('(pointer: coarse)') || mq('(hover: none)');
    if (logo && main && main.animate && touch && logo.getAttribute('href') === '#') {
      var going = false;
      logo.addEventListener('click', function (e) {
        if (window.scrollY < window.innerHeight * 2) return;   // short trip: native smooth scroll
        e.preventDefault();
        if (going) return;
        going = true;
        var layers = [main, document.querySelector('.footer')].filter(Boolean);
        var outs = layers.map(function (el) {
          return el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'forwards' });
        });
        outs[0].onfinish = function () {
          try { window.scrollTo({ top: 0, behavior: 'instant' }); } catch (x) { window.scrollTo(0, 0); }
          if (history.replaceState && location.hash) history.replaceState(null, '', location.pathname + location.search);
          requestAnimationFrame(function () {
            layers.forEach(function (el, i) {
              var a = el.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }],
                { duration: 260, easing: 'cubic-bezier(0, 0, .2, 1)' });
              outs[i].cancel();
              if (i === 0) a.onfinish = a.oncancel = function () { going = false; };
            });
          });
        };
      });
    }
  })();
})();
