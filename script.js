/* FlexLex — landing page behaviour.
 *
 * Deliberately small. The previous version drove a mouse spotlight, magnetic
 * buttons, 3D card tilt and glow tracking; all of that is gone along with the
 * design it belonged to. Theme switching lives in theme.js.
 */

// ── Mobile menu ──
(function () {
  var toggle = document.getElementById('navToggle');
  var links = document.getElementById('navLinks');
  if (!toggle || !links) return;

  // The glyph follows the open state (menu <-> close), whoever closes the sheet.
  var glyph = toggle.querySelector('.sym');
  if (glyph && window.MutationObserver) {
    var paintGlyph = function () {
      var open = toggle.getAttribute('aria-expanded') === 'true';
      glyph.textContent = open ? 'close' : 'menu';
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Menu');
    };
    new MutationObserver(paintGlyph).observe(toggle, { attributes: true, attributeFilter: ['aria-expanded'] });
  }

  toggle.addEventListener('click', function () {
    var open = links.classList.toggle('open');
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  function close() {
    links.classList.remove('open');
    toggle.setAttribute('aria-expanded', 'false');
  }
  // Any navigation closes the sheet — including the theme button.
  links.querySelectorAll('a, button').forEach(function (el) {
    el.addEventListener('click', close);
  });
  // A tap anywhere outside the nav (the scrim, in practice) closes it, and
  // so does Escape.
  document.addEventListener('click', function (e) {
    if (!links.classList.contains('open')) return;
    if (e.target.closest && e.target.closest('.nav')) return;
    close();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && links.classList.contains('open')) { close(); toggle.focus(); }
  });
})();

// ── Active section in the nav ──
// Every top-level part of the home page is watched, so the highlight is
// always truthful: Study modes for #modes and the tour, Pricing for
// #pricing, and nothing at all for the rest (hero, proof, features, sync,
// SRS, FAQ, download, feedback, footer). "Features" is its own page.
(function () {
  var MAP = { modes: '#modes', tour: '#modes', pricing: '#pricing' };
  var ids = ['hero', 'proof', 'modes', 'tour', 'features', 'sync', 'srs', 'pricing', 'faq', 'download', 'feedback'];
  var sections = ids.map(function (id) { return document.getElementById(id); }).filter(Boolean);
  var foot = document.querySelector('footer.footer');
  if (foot) sections.push(foot);
  var links = document.querySelectorAll('.nav__links a[href^="#"]');
  if (!sections.length || !links.length || !('IntersectionObserver' in window)) return;

  var inBand = new Set();
  var current = null;
  function apply() {
    // The band is thin, so one section is in it; if two touch it, the later
    // one in the page wins. An empty band (a gap) keeps the last state.
    var pick = null;
    sections.forEach(function (s) { if (inBand.has(s)) pick = s; });
    if (!pick) return;
    var href = MAP[pick.id] || null;
    if (href === current) return;
    current = href;
    links.forEach(function (a) {
      var on = href !== null && a.getAttribute('href') === href;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'location');
      else if (a.getAttribute('aria-current') === 'location') a.removeAttribute('aria-current');
    });
  }

  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) inBand.add(entry.target);
      else inBand.delete(entry.target);
    });
    apply();
  }, { rootMargin: '-40% 0px -55% 0px', threshold: 0 });

  sections.forEach(function (s) { observer.observe(s); });
})();

// ── Back to top ──
(function () {
  var btn = document.getElementById('backToTop');
  if (!btn) return;
  // Steps aside while the footer is on screen, so it never sits on the
  // footer's headings or links.
  // Shown once the page is 600px down (an observer on a 600px sentinel at
  // the top, so scrolling reads nothing) and the footer is not on screen.
  // The class only flips when the answer changes.
  // Also out of the way over the closing download panel: the page ends on
  // the install button, and a floating arrow beside it only competes.
  var footIn = false, endIn = false, past = false, shown = null;
  function sync() {
    var v = past && !footIn && !endIn;
    if (v === shown) return;
    shown = v;
    btn.classList.toggle('visible', v);
  }
  var foot = document.querySelector('.footer');
  if ('IntersectionObserver' in window) {
    var mark = document.createElement('div');
    mark.setAttribute('aria-hidden', 'true');
    mark.style.cssText = 'position:absolute;top:0;left:0;width:1px;height:600px;pointer-events:none;visibility:hidden';
    document.body.appendChild(mark);
    new IntersectionObserver(function (es) {
      past = !es[0].isIntersecting;
      sync();
    }).observe(mark);
    if (foot) {
      new IntersectionObserver(function (es) {
        footIn = es[0].isIntersecting;
        sync();
      }).observe(foot);
    }
    var end = document.getElementById('download');
    if (end) {
      new IntersectionObserver(function (es) {
        endIn = es[0].isIntersecting;
        sync();
      }, { rootMargin: '0px 0px -20% 0px' }).observe(end);
    }
  } else {
    window.addEventListener('scroll', function () { past = window.scrollY > 600; sync(); }, { passive: true });
  }
  btn.addEventListener('click', function () {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
})();

// ── Story: tap a word to translate ──
// Mirrors what Story mode does on the phone, where the translation is produced
// on-device by ML Kit. Here the pairs are baked into data-t.
(function () {
  var tip = document.getElementById('tip');
  if (!tip) return;
  var open = null;

  function hide() {
    tip.classList.remove('show');
    if (open) { open.classList.remove('on'); open = null; }
  }

  document.querySelectorAll('.story__text .w').forEach(function (w) {
    w.setAttribute('tabindex', '0');
    w.setAttribute('role', 'button');

    function show(e) {
      e.stopPropagation();
      if (open === w) { hide(); return; }
      hide();
      w.classList.add('on');
      open = w;
      var r = w.getBoundingClientRect();
      tip.innerHTML = '<s>ON DEVICE</s>' + w.dataset.t;
      tip.style.left = (r.left + r.width / 2) + 'px';
      tip.style.top = r.top + 'px';
      tip.classList.add('show');
    }

    w.addEventListener('click', show);
    // A squeeze on press, before the click lands (fx.css §64.6).
    w.addEventListener('pointerdown', function () {
      w.classList.remove('is-tap');
      void w.offsetWidth;
      w.classList.add('is-tap');
    });
    w.addEventListener('animationend', function (e) {
      if (e.animationName === 'w-tap') w.classList.remove('is-tap');
    });
    w.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show(e); }
    });
  });

  document.addEventListener('click', hide);
  window.addEventListener('scroll', hide, { passive: true });
  window.addEventListener('resize', hide);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') hide(); });
})();

/* ══════════════════════════════════════════════════════════════════════
   Motion layer.
   Presentation only — every effect here is additive, and the page reads
   and works identically with all of it switched off. Which is exactly what
   happens under prefers-reduced-motion, and if this file never runs.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  var reduced = window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ── Reading progress + a solid nav once the page has moved ──
  (function () {
    var nav = document.getElementById('nav');
    var bar = document.getElementById('navProgress');
    if (!nav) return;
    // No scroll position is read while scrolling, so nothing here can force
    // a layout mid-frame:
    //  · the bar is a full-width strip scaled on X — by a CSS scroll
    //    timeline where supported (style.css), else here, from a page
    //    height measured on resize (never inside paint);
    //  · "stuck" comes from an observer on an 8px sentinel at the top.
    var sentinel = document.createElement('div');
    sentinel.setAttribute('aria-hidden', 'true');
    sentinel.style.cssText = 'position:absolute;top:0;left:0;width:1px;height:8px;pointer-events:none;visibility:hidden';
    document.body.appendChild(sentinel);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        nav.classList.toggle('is-stuck', !es[0].isIntersecting);
      }).observe(sentinel);
    }
    var cssTimeline = window.CSS && CSS.supports && CSS.supports('animation-timeline: scroll()');
    if (bar && !cssTimeline) {
      var ticking = false, max = 0, y = 0, lastR = -1;
      var measure = function () { max = document.documentElement.scrollHeight - window.innerHeight; };
      var paint = function () {
        ticking = false;
        var r = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0;
        if (r !== lastR) { lastR = r; bar.style.transform = 'scaleX(' + r.toFixed(4) + ')'; }
      };
      var queue = function () {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(paint);
      };
      measure();
      y = window.scrollY;
      window.addEventListener('scroll', function () { y = window.scrollY; queue(); }, { passive: true });
      window.addEventListener('resize', function () { measure(); queue(); });
      if ('ResizeObserver' in window) {
        new ResizeObserver(function () { measure(); queue(); }).observe(document.body);
      }
      paint();
    }
  })();

  // ── Scroll reveal ──
  // Nothing carries [data-reveal] in the HTML: it is applied here, so a
  // visitor without JS or without IntersectionObserver simply sees the
  // finished page rather than a blank one.
  //
  // Velocity-proof: every frame the page scrolls, everything the viewport
  // swept over since the last frame is revealed, so a fling that jumps a
  // whole section in one frame still leaves nothing blank behind it. Reads
  // (rects) and writes (classes) happen in separate passes.
  // Scrolling up, things that enter from the top edge really come DOWN into
  // place, nearest-first, instead of rising from below.
  (function () {
    if (!('IntersectionObserver' in window)) return;

    // Containers whose CHILDREN stagger in, instead of the block as a whole.
    var STAGGERED = '.modes, .features__grid, .srs__steps, .pricing__grid, .fshow,' +
                    '.faq__list, .footer__columns, .story__opts';
    // Touch and tablet widths reveal sooner and wait less: a fast thumb
    // should never sit looking at an empty card (r7 batch 3).
    var touchy = !!(window.matchMedia &&
      window.matchMedia('(pointer: coarse), (max-width: 1099px)').matches);
    var MAX_DELAY = touchy ? 160 : 320;

    var pending = [];
    var lastY = -1;          // set by the first sweep: a deep link starts where it lands
    var listening = false;
    var firstSweep = true;

    function delayOf(node) { return node._rd || 0; }

    // One batch: [{ n: node, r: rect }] — rects already read by the caller.
    // goingUp: the sweep's scroll direction (undefined from the observer).
    function reveal(batch, goingUp, fast) {
      var vh = window.innerHeight;
      var down = [], up = [], passed = [];
      batch.forEach(function (it) {
        var n = it.n, r = it.r;
        if (n._rv) return;
        n._rv = true;
        io.unobserve(n);
        if (r.top >= vh) passed.push(n);                       // swept past, below
        else if (r.bottom <= 0) (goingUp ? up : passed).push(goingUp ? it : n);  // just above: about to enter
        else if (r.top < 0) up.push(it);                       // entering from the top
        else down.push(it);
      });

      // Passed during a fling: they still get their full transition (off
      // screen), so a scroll back finds them finished, never blank.
      passed.forEach(function (n) { n.style.setProperty('--rd', '0ms'); n.classList.add('in'); });

      // Downward: keep the authored stagger, but measured from the first
      // node of this batch, so a lone late card does not wait for siblings
      // that arrived earlier. Something already half on screen never waits
      // long (deep links, resizes) — except on the very first paint, where
      // the stagger IS the entrance.
      var base = new Map();
      down.forEach(function (it) {
        var p = it.n.parentNode, d = delayOf(it.n);
        base.set(p, base.has(p) ? Math.min(base.get(p), d) : d);
      });
      down.forEach(function (it) {
        var d = delayOf(it.n) - (base.get(it.n.parentNode) || 0);
        var r = it.r, vis = Math.min(r.bottom, vh) - Math.max(r.top, 0);
        if (!firstSweep && r.height > 0 && vis / r.height > .5) d = Math.min(d, 120);
        if (fast) d = 0;                       // a fling: everything at once
        it.n.style.setProperty('--rd', d + 'ms');
        it.n.classList.add('in');
      });

      if (!up.length) return;
      // Upward: nearest the viewport first (lowest on screen), reversed stagger.
      up.sort(function (a, b) { return b.r.top - a.r.top; });
      up.forEach(function (it, i) {
        it.n.style.setProperty('--rd', fast ? '0ms' : Math.min(i * 60, 240) + 'ms');
        it.n.style.transition = 'none';
        it.n.classList.add('from-top');
      });
      void document.body.offsetWidth;          // paint the from-top start state
      up.forEach(function (it) { it.n.style.transition = ''; });
      // Next frame (with a timer as a floor, should frames stall), so the
      // start state really is painted before the move begins.
      var went = false;
      var go = function () {
        if (went) return;
        went = true;
        up.forEach(function (it) { it.n.classList.add('in'); });
      };
      requestAnimationFrame(go);
      setTimeout(go, 50);
    }

    var io = new IntersectionObserver(function (entries) {
      var batch = [];
      entries.forEach(function (e) {
        if (e.isIntersecting) batch.push({ n: e.target, r: e.boundingClientRect });
      });
      if (batch.length) { reveal(batch); prune(); }
    }, touchy ? { rootMargin: '0px 0px 8% 0px', threshold: 0 }
              : { rootMargin: '0px 0px -12% 0px', threshold: 0.06 });

    function tag(node, delay) {
      node.setAttribute('data-reveal', '');
      node._rd = Math.min(delay, MAX_DELAY);
      node.style.setProperty('--rd', node._rd + 'ms');
      pending.push(node);
      io.observe(node);
    }

    function prune() {
      pending = pending.filter(function (n) { return !n._rv; });
      if (!pending.length && listening) {
        listening = false;
        window.removeEventListener('scroll', queueSweep);
        window.removeEventListener('resize', queueSweep);
      }
    }

    // Belt and braces, and the fling catcher. Everything whose document
    // range overlaps what the viewport covered between the last frame and
    // this one is shown — so a deep link (/#pricing), a fling or a jump
    // never leaves content hidden. Below-the-fold content is never touched.
    var sweeping = false, ticks = 0, seenLo = Infinity, seenHi = -Infinity;
    var lastEvt = 0, fromRest = false;
    function sweep() {
      sweeping = false;
      if (!pending.length) return;
      var y = window.scrollY, h = window.innerHeight;
      // A teleport (deep link, Home/End, a scrollbar drag) passes nothing:
      // what it skipped reveals later, as it actually comes into view.
      // A teleport is a single jump of more than a screen and a half that
      // starts from rest; a fling keeps firing scroll events on its way,
      // however few frames a slow device manages to draw.
      // Every position a scroll event reported since the last sweep counts
      // too: on a device dropping frames, several events land per sweep.
      if (lastY < 0 || (fromRest && ticks <= 1 && Math.abs(y - lastY) > 1.5 * h)) { lastY = y; seenLo = seenHi = y; }
      ticks = 0; fromRest = false;
      var goingUp = y < lastY;
      // Touch: more than 40px since the last frame is a fling, not a read.
      var fast = touchy && Math.abs(y - lastY) > 40;
      var lo = Math.min(lastY, y, seenLo) - 40, hi = Math.max(lastY, y, seenHi) + h;
      seenLo = Infinity; seenHi = -Infinity;
      lastY = y;
      // Read pass.
      var batch = [];
      for (var i = 0; i < pending.length; i++) {
        var n = pending[i];
        if (n._rv) continue;
        var r = n.getBoundingClientRect();
        if (r.bottom + y > lo && r.top + y < hi) batch.push({ n: n, r: r });
      }
      // Write pass.
      if (batch.length) reveal(batch, goingUp, fast);
      firstSweep = false;
      prune();
    }
    function queueSweep(e) {
      if (e && e.type === 'scroll') {
        ticks++;
        var now = Date.now();
        if (now - lastEvt > 1000) fromRest = true;
        lastEvt = now;
        var sy = window.scrollY;
        if (sy < seenLo) seenLo = sy;
        if (sy > seenHi) seenHi = sy;
      }
      if (sweeping) return;
      sweeping = true;
      requestAnimationFrame(sweep);
    }
    listening = true;
    window.addEventListener('scroll', queueSweep, { passive: true });
    window.addEventListener('resize', queueSweep);
    window.addEventListener('hashchange', queueSweep);
    window.addEventListener('load', queueSweep);

    document.querySelectorAll('.section .wrap, .footer__inner').forEach(function (wrap) {
      var i = 0;
      Array.prototype.forEach.call(wrap.children, function (child) {
        if (child.matches && child.matches(STAGGERED)) {
          Array.prototype.forEach.call(child.children, function (kid, n) {
            tag(kid, Math.min(n, 4) * 60);
          });
        } else {
          tag(child, Math.min(i, 4) * 60);
          i++;
        }
      });
    });
    // /features/ head: the fact tiles stagger in under the copy.
    // r3 rhythm: one stagger everywhere, min(i, 4) × 60ms, never stacked
    // on top of a section's own delay, so the slowest item starts by 240ms.
    document.querySelectorAll('.phead .facts').forEach(function (row) {
      Array.prototype.forEach.call(row.children, function (kid, n) { tag(kid, Math.min(n, 4) * 60); });
    });

    queueSweep();
  })();

  // ── The hero phone: stagger its tiles, then tilt toward the pointer ──
  (function () {
    var phone = document.querySelector('.phone');
    if (!phone) return;

    phone.querySelectorAll('.pa__grid .pa__tile').forEach(function (t, i) {
      t.style.setProperty('--i', i);
    });
    if (reduced) return;

    var fine = window.matchMedia &&
      window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (!fine) return;

    phone.addEventListener('pointermove', function (e) {
      var r = phone.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width - 0.5;
      var y = (e.clientY - r.top) / r.height - 0.5;
      phone.classList.add('is-tilting');
      phone.style.transform =
        'perspective(1000px) rotateY(' + (x * 11).toFixed(2) + 'deg)' +
        ' rotateX(' + (-y * 11).toFixed(2) + 'deg) translateY(-6px) scale(1.015)';
    });
    phone.addEventListener('pointerleave', function () {
      phone.style.transform = '';
      // Let the reset transition finish before the idle bob resumes, or the
      // two transforms fight and the phone jumps.
      setTimeout(function () { phone.classList.remove('is-tilting'); }, 420);
    });
  })();
})();

/* ── Proof strip: count the numbers up as they arrive ──
 *
 * The finished value is in the HTML, so a visitor with no JS or no
 * IntersectionObserver simply reads 77 / 8 / 27 / 50+ / 4.8.
 * This only ever animates from 0 to what is already written.
 *
 * - Whole numbers tick up; a rating (anything with a decimal point) does
 *   not: a 4.8 that climbs from 0.0 reads as a fake ticker, so it stays
 *   put and its star pops instead (.stat.is-in, fx.css §8).
 * - The suffix ("+") is in place from the first frame, dimmed, so the
 *   centred numeral never jumps sideways when it arrives; the digits sit
 *   in a box as wide as the final value (tabular figures, 1ch each).
 * - Numbers that arrive together start 90ms apart, so the panel ticks in
 *   sequence rather than as one block. Quicker on touch screens.
 */
(function () {
  var nums = document.querySelectorAll('.stat__n[data-count], .fact__n[data-count]');
  if (!nums.length) return;
  if (!('IntersectionObserver' in window)) return;

  var coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  var DUR = coarse ? 850 : 1100;
  var GAP = 90;
  var nextAt = 0;

  function run(el) {
    var raw = el.dataset.count;
    var end = parseFloat(raw);
    var suffix = el.dataset.suffix || '';
    var stat = el.closest('.stat, .fact');
    if (!(end > 0)) return;
    if (raw.indexOf('.') !== -1) {
      if (stat) stat.classList.add('is-in');
      return;
    }
    var digits = String(Math.round(end)).length;
    var v = document.createElement('span');
    v.className = 'stat__v';
    v.style.minWidth = digits + 'ch';
    v.textContent = '0';
    var sfx = null;
    el.textContent = '';
    el.appendChild(v);
    if (suffix) {
      sfx = document.createElement('span');
      sfx.className = 'stat__sfx';
      sfx.textContent = suffix;
      el.appendChild(sfx);
    }

    var now = performance.now();
    var start = Math.max(now, nextAt);
    nextAt = start + GAP;
    var t0 = null;

    function frame(t) {
      if (t0 === null) t0 = Math.max(t, start);
      if (t < t0) { requestAnimationFrame(frame); return; }
      var p = Math.min((t - t0) / DUR, 1);
      // easeOutExpo: off the mark fast, then a decisive landing.
      var e = p === 1 ? 1 : 1 - Math.pow(2, -10 * p);
      v.textContent = String(Math.round(end * e));
      if (p === 1) {
        if (sfx) sfx.classList.add('is-on');
        if (stat) stat.classList.add('is-in');
        return;
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  var io = new IntersectionObserver(function (entries) {
    entries
      .filter(function (e) { return e.isIntersecting; })
      // left-to-right, top-to-bottom, whatever order the IO reports them in
      .sort(function (a, b) {
        var ra = a.boundingClientRect, rb = b.boundingClientRect;
        return (Math.round(ra.top / 40) - Math.round(rb.top / 40)) || (ra.left - rb.left);
      })
      .forEach(function (e) {
        io.unobserve(e.target);
        run(e.target);
      });
  }, { threshold: 0.6 });

  nums.forEach(function (n) {
    if (n.dataset.count.indexOf('.') !== -1) {
      var st = n.closest('.stat, .fact');
      if (st) st.classList.add('is-pre');
    }
    io.observe(n);
  });
})();

/* ── Spaced repetition: each step card points at its dot on the curve ──
 * Hover, focus or a touch on a card sets data-hot on the curve (fx.js
 * injects it from a <template>, so it is looked up at event time); fx.css
 * §64.5 grows that dot and dims the other segments.
 */
(function () {
  var sec = document.getElementById('srs');
  if (!sec) return;
  var steps = sec.querySelectorAll('.srs__step');
  if (!steps.length) return;
  var hot = null;
  function set(i) {
    var fig = sec.querySelector('.srs-curve');
    if (!fig) return;
    if (hot) hot.classList.remove('is-hot');
    hot = i === null ? null : steps[i];
    if (hot) hot.classList.add('is-hot');
    if (i === null) fig.removeAttribute('data-hot');
    else fig.setAttribute('data-hot', String(i));
  }
  Array.prototype.forEach.call(steps, function (s, i) {
    s.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') set(i); });
    s.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') set(null); });
    // touch: a tap toggles it; tapping anywhere else clears it
    s.addEventListener('click', function (e) {
      if (e.pointerType === 'mouse') return;
      e.stopPropagation();
      set(hot === s ? null : i);
    });
  });
  document.addEventListener('click', function () { if (hot) set(null); });
})();
