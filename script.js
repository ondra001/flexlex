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

  toggle.addEventListener('click', function () {
    var open = links.classList.toggle('open');
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  // Any navigation closes the sheet — including the theme button.
  links.querySelectorAll('a, button').forEach(function (el) {
    el.addEventListener('click', function () {
      links.classList.remove('open');
      toggle.setAttribute('aria-expanded', 'false');
    });
  });
})();

// ── Active section in the nav ──
(function () {
  var ids = ['modes', 'story', 'features', 'pricing'];
  var sections = ids.map(function (id) { return document.getElementById(id); }).filter(Boolean);
  var links = document.querySelectorAll('.nav__links a[href^="#"]');
  if (!sections.length || !links.length) return;

  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      links.forEach(function (a) {
        a.classList.toggle('active', a.getAttribute('href') === '#' + entry.target.id);
      });
    });
  }, { rootMargin: '-40% 0px -55% 0px', threshold: 0 });

  sections.forEach(function (s) { observer.observe(s); });
})();

// ── Back to top ──
(function () {
  var btn = document.getElementById('backToTop');
  if (!btn) return;
  window.addEventListener('scroll', function () {
    btn.classList.toggle('visible', window.scrollY > 600);
  }, { passive: true });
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
    var ticking = false;
    function paint() {
      ticking = false;
      var doc = document.documentElement;
      var max = doc.scrollHeight - window.innerHeight;
      if (bar) bar.style.width = (max > 0 ? (window.scrollY / max) * 100 : 0) + '%';
      nav.classList.toggle('is-stuck', window.scrollY > 8);
    }
    window.addEventListener('scroll', function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(paint);
    }, { passive: true });
    paint();
  })();

  // ── Scroll reveal ──
  // Nothing carries [data-reveal] in the HTML: it is applied here, so a
  // visitor without JS or without IntersectionObserver simply sees the
  // finished page rather than a blank one.
  (function () {
    if (reduced || !('IntersectionObserver' in window)) return;

    // Containers whose CHILDREN stagger in, instead of the block as a whole.
    var STAGGERED = '.modes, .features__grid, .srs__steps, .pricing__grid,' +
                    '.faq__list, .footer__columns, .story__opts';

    var pending = [];

    function show(node) {
      node.classList.add('in');
      io.unobserve(node);
    }

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) show(e.target);
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.06 });

    function tag(node, delay) {
      node.setAttribute('data-reveal', '');
      node.style.setProperty('--rd', delay + 'ms');
      pending.push(node);
      io.observe(node);
    }

    // Belt and braces. Hidden-until-observed content is the one failure here
    // that a visitor cannot work around, and a deep link (/#pricing) lands
    // mid-page before the observer has said anything about that section. So
    // anything actually on screen is shown whether or not the observer spoke.
    var sweeping = false;
    function sweep() {
      sweeping = false;
      if (!pending.length) return;
      var h = window.innerHeight;
      pending = pending.filter(function (n) {
        if (n.classList.contains('in')) return false;
        var r = n.getBoundingClientRect();
        if (r.top < h && r.bottom > 0) { show(n); return false; }
        return true;
      });
      if (!pending.length) {
        window.removeEventListener('scroll', queueSweep);
        window.removeEventListener('resize', queueSweep);
      }
    }
    function queueSweep() {
      if (sweeping) return;
      sweeping = true;
      requestAnimationFrame(sweep);
    }
    window.addEventListener('scroll', queueSweep, { passive: true });
    window.addEventListener('resize', queueSweep);
    window.addEventListener('hashchange', queueSweep);
    window.addEventListener('load', queueSweep);

    document.querySelectorAll('.section .wrap, .footer__inner').forEach(function (wrap) {
      var i = 0;
      Array.prototype.forEach.call(wrap.children, function (child) {
        if (child.matches && child.matches(STAGGERED)) {
          Array.prototype.forEach.call(child.children, function (kid, n) {
            tag(kid, n * 70);
          });
        } else {
          tag(child, i * 80);
          i++;
        }
      });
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
 * The finished value is in the HTML, so a visitor with no JS, no
 * IntersectionObserver or reduced motion simply reads 9 / 27 / 50+ / 0.
 * This only ever animates from 0 to what is already written.
 */
(function () {
  var nums = document.querySelectorAll('.stat__n[data-count]');
  if (!nums.length) return;

  var reduced = window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced || !('IntersectionObserver' in window)) return;

  function run(el) {
    var raw = el.dataset.count;
    var end = parseFloat(raw);
    var suffix = el.dataset.suffix || '';
    if (!(end > 0)) return;
    // Count a rating the way it is written: "4.8" ticks through one decimal
    // and lands on 4.8, where parseInt/Math.round would have landed on 4.
    var dp = (raw.split('.')[1] || '').length;
    var dur = 1100;
    var t0 = null;

    function frame(t) {
      if (t0 === null) t0 = t;
      var p = Math.min((t - t0) / dur, 1);
      // easeOutCubic — fast off the mark, settles onto the final value.
      var e = 1 - Math.pow(1 - p, 3);
      el.textContent = (end * e).toFixed(dp) + (p === 1 ? suffix : '');
      if (p < 1) requestAnimationFrame(frame);
    }
    el.textContent = (0).toFixed(dp);
    requestAnimationFrame(frame);
  }

  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      run(e.target);
    });
  }, { threshold: 0.6 });

  nums.forEach(function (n) { io.observe(n); });
})();
