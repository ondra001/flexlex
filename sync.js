/* FlexLex — #sync "Constellation" (2026-11-28). Pairs with sync.css.
 *
 * A phone and a tablet show the same four sets. Every couple of seconds one
 * of them changes a set (you studied it, or added words) and sends it: a
 * dot leaves that row, is scrambled into ciphertext as it leaves the
 * device, passes the relay (which only ever sees the scramble), and is
 * read back as it lands on the same row of the other device.
 *
 * Performance: layout is read once per launch at the top of a frame, then
 * only transform/opacity are written. The loop stops off-screen and in a
 * hidden tab. prefers-reduced-motion gets one still, fully explained frame.
 */
(function () {
  'use strict';
  var stage = document.querySelector('[data-sync-stage]');
  if (!stage) return;
  var calm = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  var SETS = [
    { name: 'Das Wetter',    lang: 'DE', c: 'blue',   known: 14, total: 24 },
    { name: 'La cocina',     lang: 'ES', c: 'orange', known: 9,  total: 20 },
    { name: 'Voyage',        lang: 'FR', c: 'purple', known: 21, total: 30 },
    { name: 'Idioms',        lang: 'EN', c: 'green',  known: 31, total: 40 }
  ];
  var CIPH = '0123456789abcdef';
  var GLYPH = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz0123456789+/=#%&';

  var devs = {};
  ['phone', 'tablet'].forEach(function (k) {
    var el = stage.querySelector('[data-dev="' + k + '"]');
    var list = el.querySelector('.sync__list');
    var other = k === 'phone' ? 'tablet' : 'phone';
    var rows = SETS.map(function (s, i) {
      var li = document.createElement('li');
      li.className = 'sync__row';
      li.style.setProperty('--c', 'var(--cat-' + s.c + ')');
      li.style.setProperty('--cs', 'var(--cat-' + s.c + '-soft)');
      li.style.setProperty('--cd', 'var(--cat-' + s.c + '-depth)');
      li.innerHTML =
        '<span class="sync__tile">' + s.lang + '</span>' +
        '<span class="sync__name">' + s.name + '</span>' +
        '<span class="sync__pct"></span>' +
        '<span class="sync__meta"><span class="sync__swap"><span class="sync__words"></span>' +
        '<span class="sync__from">Synced from ' + other + '</span></span></span>' +
        '<span class="sync__bar-t"><i></i></span>';
      list.appendChild(li);
      return {
        li: li,
        pct: li.querySelector('.sync__pct'),
        words: li.querySelector('.sync__words'),
        fill: li.querySelector('.sync__bar-t i'),
        known: s.known, total: s.total,
        fromT: 0
      };
    });
    devs[k] = {
      key: k, el: el, rows: rows,
      state: el.querySelector('[data-state]'),
      stateText: el.querySelector('[data-state-text]'),
      stateIco: el.querySelector('[data-state] .sym'),
      streak: el.querySelector('[data-streak]'),
      streakBox: el.querySelector('.sync__streak'),
      busy: 0
    };
    rows.forEach(function (r) { paintRow(r); });
  });

  function paintRow(r) {
    var p = r.known / r.total;
    r.pct.textContent = Math.round(p * 100) + '%';
    r.words.textContent = r.known + ' of ' + r.total + ' known';
    r.fill.style.setProperty('--p', p.toFixed(3));
  }
  function setState(d, mode) {
    if (mode === 'send') { d.stateText.textContent = 'Sending 1 change'; d.stateIco.textContent = 'sync'; d.state.classList.add('is-busy'); }
    else if (mode === 'recv') { d.stateText.textContent = 'Receiving'; d.stateIco.textContent = 'sync'; d.state.classList.add('is-busy'); }
    else { d.stateText.textContent = 'Up to date'; d.stateIco.textContent = 'check_circle'; d.state.classList.remove('is-busy'); }
  }
  function retrigger(el, cls) {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  // ── Sky: a few stars, placed once ──
  (function () {
    var sky = stage.querySelector('.sync__sky');
    var seed = 7;
    function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    var html = '';
    for (var i = 0; i < 34; i++) {
      html += '<i class="' + (rnd() > .82 ? 'b' : '') + '" style="left:' + (rnd() * 100).toFixed(2) + '%;top:' +
        (rnd() * 100).toFixed(2) + '%;--d:' + (3.5 + rnd() * 5).toFixed(2) + 's;--dl:-' + (rnd() * 8).toFixed(2) + 's"></i>';
    }
    sky.innerHTML = html;
  })();

  // ── Geometry ──
  var svg = stage.querySelector('.sync__lines');
  var NS = 'http://www.w3.org/2000/svg';
  var layer = stage.querySelector('.sync__packets');
  var relayNode = stage.querySelector('.sync__node');
  var pulse = stage.querySelector('.sync__pulse');
  var blobs = stage.querySelectorAll('[data-blob]');
  var geo = null, geoKey = '';

  function measure() {
    var sr = stage.getBoundingClientRect();
    // The reveal scales the stage a hair; undo it so positions are layout px.
    var k = stage.offsetWidth ? sr.width / stage.offsetWidth : 1;
    function rel(r) {
      return { l: (r.left - sr.left) / k, t: (r.top - sr.top) / k, r: (r.right - sr.left) / k, b: (r.bottom - sr.top) / k };
    }
    var g = { w: stage.offsetWidth, h: stage.offsetHeight, rows: {} };
    var nr = rel(relayNode.getBoundingClientRect());
    g.R = { x: (nr.l + nr.r) / 2, y: (nr.t + nr.b) / 2 };
    ['phone', 'tablet'].forEach(function (k2) {
      g[k2] = rel(devs[k2].el.getBoundingClientRect());
      g.rows[k2] = devs[k2].rows.map(function (r) { return rel(r.li.getBoundingClientRect()); });
    });
    // Stacked (phones): the tablet sits below the phone.
    g.stacked = g.tablet.t > g.phone.b - 4;
    return g;
  }

  // Start/end point and outward direction for a row, per direction of travel.
  function anchor(g, dev, i, leaving, towardTablet) {
    var r = g.rows[dev][i], y = (r.t + r.b) / 2;
    var right;
    if (!g.stacked) right = dev === 'phone';               // side by side: face each other
    else right = true;                                    // stacked: both arcs run down the right
    var x = right ? r.r - 8 : r.l + 8;
    var d = right ? 1 : -1;
    return { x: x, y: y, dx: d, dy: 0 };
  }

  function lanePath(g, from, to, i, j) {
    var tt = from === 'phone';
    var S = anchor(g, from, i, true, tt);
    var E = anchor(g, to, j, false, tt);
    var R = g.R;
    var off;
    // The two lanes pass either side of the relay's centre.
    if (!g.stacked) off = { x: 0, y: tt ? -12 : 12 };
    else off = { x: tt ? 9 : -9, y: 0 };
    var M = { x: R.x + off.x, y: R.y + off.y };
    // Tangent at the relay: the overall direction of travel.
    var T;
    if (!g.stacked) T = { x: tt ? 1 : -1, y: 0 };
    else T = { x: 0, y: tt ? 1 : -1 };
    var k1 = !g.stacked ? Math.max(40, Math.abs(M.x - S.x) * .55) : Math.max(34, (g.w - S.x) * .85);
    var k2 = !g.stacked ? Math.abs(M.x - S.x) * .45 : Math.abs(M.y - S.y) * .45;
    var k3 = !g.stacked ? Math.abs(E.x - M.x) * .45 : Math.abs(E.y - M.y) * .45;
    var k4 = !g.stacked ? Math.max(40, Math.abs(E.x - M.x) * .55) : Math.max(34, (g.w - E.x) * .85);
    if (g.stacked && !tt) { k1 *= .6; k4 *= .6; }
    return 'M' + f(S.x) + ' ' + f(S.y) +
      'C' + f(S.x + S.dx * k1) + ' ' + f(S.y) + ' ' + f(M.x - T.x * k2) + ' ' + f(M.y - T.y * k2) + ' ' + f(M.x) + ' ' + f(M.y) +
      'C' + f(M.x + T.x * k3) + ' ' + f(M.y + T.y * k3) + ' ' + f(E.x + E.dx * k4) + ' ' + f(E.y) + ' ' + f(E.x) + ' ' + f(E.y);
  }
  function f(n) { return Math.round(n * 10) / 10; }

  function drawGuides(g) {
    svg.setAttribute('viewBox', '0 0 ' + g.w + ' ' + g.h);
    var html = '';
    for (var i = 0; i < SETS.length; i++) {
      html += '<path class="g" d="' + lanePath(g, 'phone', 'tablet', i, i) + '"/>';
      html += '<path class="g" d="' + lanePath(g, 'tablet', 'phone', i, i) + '"/>';
    }
    // Keep any lit paths that are mid-flight.
    var lit = svg.querySelectorAll('.lit, defs');
    svg.innerHTML = html;
    for (var n = 0; n < lit.length; n++) svg.appendChild(lit[n]);
  }

  function ensureGeo() {
    var g = measure();
    var key = [g.w, g.h, g.R.x | 0, g.R.y | 0, g.phone.l | 0, g.phone.t | 0, g.tablet.l | 0, g.tablet.t | 0].join(',');
    if (key !== geoKey) { geoKey = key; geo = g; drawGuides(g); }
    return geo;
  }

  // ── Packets ──
  var probe = document.createElementNS(NS, 'path');
  var packets = [];
  var uid = 0;

  function sample(d) {
    probe.setAttribute('d', d);
    // getTotalLength needs the path in a rendered svg.
    svg.appendChild(probe);
    var L = probe.getTotalLength(), N = 160, pts = [];
    for (var i = 0; i <= N; i++) { var p = probe.getPointAtLength(L * i / N); pts.push(p.x, p.y); }
    svg.removeChild(probe);
    return { pts: pts, N: N, L: L };
  }
  function at(lut, t) {
    t = Math.max(0, Math.min(1, t));
    var x = t * lut.N, i = Math.floor(x), fr = x - i;
    if (i >= lut.N) { i = lut.N - 1; fr = 1; }
    var a = i * 2, b = a + 2;
    return [lut.pts[a] + (lut.pts[b] - lut.pts[a]) * fr, lut.pts[a + 1] + (lut.pts[b + 1] - lut.pts[a + 1]) * fr];
  }
  function scramble(n) {
    var s = '';
    for (var i = 0; i < n; i++) s += GLYPH[(Math.random() * GLYPH.length) | 0];
    return s;
  }
  function hexLine() {
    var s = [];
    for (var i = 0; i < 6; i++) s.push(CIPH[(Math.random() * 16) | 0] + CIPH[(Math.random() * 16) | 0]);
    return s.join('·');
  }
  function ease(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  // Calmer than a pure cubic: mostly linear, eased only at the ends.
  function glide(t) { return .78 * t + .22 * ease(t); }

  function launch(ev, now) {
    var g = ensureGeo();
    var from = devs[ev.from], to = devs[ev.from === 'phone' ? 'tablet' : 'phone'];
    var i = ev.set;
    var d = lanePath(g, ev.from, to.key, i, i);
    var lut = sample(d);
    // Where on the path the relay is: the sample nearest its centre.
    var best = 0, bd = 1e9;
    for (var n = 0; n <= lut.N; n++) {
      var dx = lut.pts[n * 2] - g.R.x, dy = lut.pts[n * 2 + 1] - g.R.y, dd = dx * dx + dy * dy;
      if (dd < bd) { bd = dd; best = n; }
    }
    var s = SETS[i];
    var color = ev.streak ? 'var(--streak, #FF8A00)' : 'var(--cat-' + s.c + ')';
    var label = ev.streak ? 'Streak · ' + ev.streak : s.name;

    // The lit path, coloured set → cipher → set.
    var id = 'syg' + (++uid);
    var S0 = at(lut, 0), E0 = at(lut, 1);
    var defs = document.createElementNS(NS, 'defs');
    defs.innerHTML = '<linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="' + f(S0[0]) + '" y1="' + f(S0[1]) +
      '" x2="' + f(E0[0]) + '" y2="' + f(E0[1] + .01) + '"><stop offset="0" stop-color="' + resolve(color) +
      '"/><stop offset=".5" stop-color="#5EEAD4"/><stop offset="1" stop-color="' + resolve(color) + '"/></linearGradient>';
    var lit = document.createElementNS(NS, 'path');
    lit.setAttribute('class', 'lit');
    lit.setAttribute('d', d);
    lit.setAttribute('stroke', 'url(#' + id + ')');
    svg.appendChild(defs);
    svg.appendChild(lit);

    var el = document.createElement('div');
    var rev = g.stacked || (lut.pts[lut.N * 2] - lut.pts[0]) < 0;
    el.className = 'sp is-land' + (rev ? ' sp--rev' : '');
    el.style.setProperty('--c', color);
    el.innerHTML = '<span class="sp__in"><span class="sp__dot"></span><span class="sp__lock"><span class="sym" aria-hidden="true">lock</span></span>' +
      '<span class="sp__tag"><span class="sp__word"></span><span class="sp__ciph"></span></span></span>';
    el.querySelector('.sp__word').textContent = label;
    var ciph = el.querySelector('.sp__ciph');
    var lock = el.querySelector('.sp__lock');
    ciph.textContent = scramble(label.length);
    var trails = [];
    for (var tI = 0; tI < 5; tI++) {
      var tr = document.createElement('i');
      tr.className = 'sp__trail';
      tr.style.setProperty('--c', color);
      layer.appendChild(tr);
      trails.push(tr);
    }
    layer.appendChild(el);
    if (window.FlexLexHideSyms) window.FlexLexHideSyms(el);

    // The change happens on the sending device first.
    var row = from.rows[i];
    if (ev.streak) {
      from.streak.textContent = ev.streak;
      retrigger(from.streakBox, 'is-hit');
    } else {
      applyChange(row, ev);
      paintRow(row);
      row.li.classList.remove('is-from');
    }
    retrigger(row.li, 'is-send');
    from.busy++; setState(from, 'send');
    requestAnimationFrame(function () { lit.classList.add('on'); });

    var p = {
      ev: ev, el: el, trails: trails, ciph: ciph, lock: lock, lit: lit, defs: defs,
      from: from, to: to, i: i, label: label, lut: lut,
      tRelay: best / lut.N, t0: now, dur: g.stacked ? 4200 : 4000,
      // Where the dot leaves the sender's body and enters the receiver's:
      // it is locked just before it leaves and read back as it arrives.
      tOut: edgeT(lut, g[from.key], false), tIn: edgeT(lut, g[to.key], true),
      phase: 0, lastScr: 0, rev: rev
    };
    packets.push(p);
    return p;
  }
  function edgeT(lut, r, entering) {
    function inside(n) {
      var x = lut.pts[n * 2], y = lut.pts[n * 2 + 1];
      return x > r.l && x < r.r && y > r.t && y < r.b;
    }
    var n;
    if (!entering) { for (n = 0; n <= lut.N; n++) if (!inside(n)) return n / lut.N; return .2; }
    for (n = lut.N; n >= 0; n--) if (!inside(n)) return (n + 1) / lut.N;
    return .85;
  }
  // SVG stop-color can't read a CSS var; resolve it against the stage.
  var colorCache = {};
  function resolve(v) {
    if (colorCache[v]) return colorCache[v];
    var m = /var\((--[\w-]+)(?:,\s*([^)]+))?\)/.exec(v);
    var out = v;
    if (m) out = getComputedStyle(stage).getPropertyValue(m[1]).trim() || m[2] || '#5EEAD4';
    colorCache[v] = out;
    return out;
  }
  function applyChange(r, ev) {
    if (ev.kind === 'add') r.total += ev.n;
    else r.known = Math.min(r.total, r.known + ev.n);
  }

  // Each packet first rests on its row for a beat — the name shows, then
  // it locks — and only then flies.
  var HOLD = 720;
  function step(p, now) {
    var el = now - p.t0;
    var raw = Math.max(0, el - HOLD) / p.dur;
    var t = glide(Math.min(1, raw));
    var pt = at(p.lut, t);
    p.el.style.transform = 'translate3d(' + pt[0].toFixed(1) + 'px,' + pt[1].toFixed(1) + 'px,0)';
    for (var k = 0; k < p.trails.length; k++) {
      var tt = t - (k + 1) * .022;
      var q = at(p.lut, tt);
      var vis = tt > .01 && raw < 1 ? (1 - k / p.trails.length) * .55 : 0;
      p.trails[k].style.transform = 'translate3d(' + q[0].toFixed(1) + 'px,' + q[1].toFixed(1) + 'px,0) scale(' + (1 - k * .14).toFixed(2) + ')';
      p.trails[k].style.opacity = vis.toFixed(2);
      p.trails[k].style.setProperty('--tc', tt > p.tOut && tt < p.tIn ? '#5EEAD4' : '');
    }
    // Phase 1: show the name, then lock it before it leaves the device.
    if (p.phase === 0 && el > 60 && !p.shown) { p.shown = true; p.el.classList.remove('is-land'); }
    if (p.phase === 0 && (el > HOLD - 200 || t > p.tOut - .02)) { p.phase = 1; p.el.classList.add('is-ciph'); }
    // Phase 2: through the relay.
    if (p.phase === 1 && t >= p.tRelay) {
      p.phase = 2;
      p.from.busy = Math.max(0, p.from.busy - 1);
      if (!p.from.busy) setState(p.from, 'idle');
      p.to.busy++; setState(p.to, 'recv');
      if (pulse.animate) {
        pulse.animate([{ opacity: .9, transform: 'scale(.9)' }, { opacity: 0, transform: 'scale(2.1)' }],
          { duration: 1100, easing: 'cubic-bezier(.2,.8,.2,1)' });
        relayNode.querySelector('.sync__core').animate(
          [{ transform: 'scale(1)' }, { transform: 'scale(1.1)' }, { transform: 'scale(1)' }],
          { duration: 500, easing: 'cubic-bezier(.3,1.5,.5,1)' });
      }
      blobs[1].textContent = blobs[0].textContent;
      blobs[0].textContent = hexLine();
      retrigger(blobs[0], 'is-new');
    }
    // Ciphertext keeps churning in flight; on approach it resolves left to right.
    if (p.phase >= 1 && p.phase < 4 && now - p.lastScr > 70) {
      p.lastScr = now;
      var L = p.label.length;
      var d0 = p.tIn - .13;
      if (t < d0) p.ciph.textContent = scramble(L);
      else {
        var solved = Math.floor(Math.min(1, (t - d0) / .12) * L);
        p.ciph.textContent = p.label.slice(0, solved) + scramble(L - solved);
      }
    }
    if (p.phase >= 1 && p.phase < 4 && t > p.tIn) { p.phase = 4; p.el.classList.remove('is-ciph'); p.ciph.textContent = p.label; }
    if (p.phase === 4 && t > p.tIn + (1 - p.tIn) * .35) { p.phase = 4.5; p.el.classList.add('is-land'); }
    if (raw >= 1 && p.phase < 5) {
      p.phase = 5;
      arrive(p, now);
    }
    // Linger a beat on the row, then fade.
    if (p.phase === 5) {
      var o = 1 - Math.min(1, (el - HOLD - p.dur) / 380);
      p.el.style.opacity = o.toFixed(2);
      if (o <= 0) return false;
    }
    return true;
  }

  function arrive(p, now) {
    var row = p.to.rows[p.i], src = p.from.rows[p.i];
    if (p.ev.streak) {
      p.to.streak.textContent = p.ev.streak;
      retrigger(p.to.streakBox, 'is-hit');
    } else {
      row.known = src.known; row.total = src.total;
      paintRow(row);
      row.li.classList.add('is-from');
      row.fromT = now;
    }
    retrigger(row.li, 'is-hit');
    p.to.busy = Math.max(0, p.to.busy - 1);
    if (!p.to.busy) setState(p.to, 'idle');
    p.lit.classList.remove('on');
  }
  function retire(p) {
    p.el.remove();
    p.trails.forEach(function (t) { t.remove(); });
    setTimeout(function () { p.lit.remove(); p.defs.remove(); }, 700);
  }

  // ── The script of events: alternating devices, every set in turn ──
  var SCRIPT = [
    { from: 'phone',  set: 0, kind: 'study', n: 3 },
    { from: 'tablet', set: 2, kind: 'study', n: 2 },
    { from: 'phone',  set: 1, streak: 13 },
    { from: 'tablet', set: 3, kind: 'add',   n: 6 },
    { from: 'phone',  set: 2, kind: 'study', n: 3 },
    { from: 'tablet', set: 1, kind: 'study', n: 4 },
    { from: 'phone',  set: 3, kind: 'study', n: 4 },
    { from: 'tablet', set: 0, kind: 'add',   n: 5 }
  ];
  var cursor = 0;
  var queued = [];
  function nextEvent() {
    if (queued.length) return queued.shift();
    var ev = SCRIPT[cursor % SCRIPT.length];
    cursor++;
    if (ev.streak && cursor > SCRIPT.length) {     // the streak only goes up once
      ev = { from: ev.from, set: ev.set, kind: 'study', n: 2 };
    }
    var r = devs[ev.from].rows[ev.set];
    if (!ev.streak && ev.kind === 'study' && r.known >= r.total) ev = { from: ev.from, set: ev.set, kind: 'add', n: 5 };
    // Keep the numbers believable on a long visit.
    if (!ev.streak && r.total > 64) {
      ev = { from: ev.from, set: ev.set, kind: 'study', n: 0 };
    }
    return ev;
  }

  // ── Reduced motion: one still frame, both lanes, mid-flight ──
  if (calm) {
    var place = function () {
      packets.forEach(retire);
      packets = [];
      geoKey = '';
      var now = 0;
      var a = launch({ from: 'phone', set: 0, kind: 'study', n: 0 }, now);
      var b = launch({ from: 'tablet', set: 2, kind: 'study', n: 0 }, now);
      setState(devs.phone, 'idle'); setState(devs.tablet, 'idle');
      [[a, .3], [b, .74]].forEach(function (pair) {
        var p = pair[0], t = pair[1];
        var pt = at(p.lut, t);
        p.el.style.transform = 'translate3d(' + pt[0].toFixed(1) + 'px,' + pt[1].toFixed(1) + 'px,0)';
        if (t < .7) { p.el.classList.add('is-ciph'); p.ciph.textContent = scramble(p.label.length); }
        p.lit.classList.add('on');
        p.el.classList.remove('is-land');
        p.trails.forEach(function (tr) { tr.style.opacity = 0; });
      });
      [devs.phone.rows[0].li, devs.tablet.rows[2].li].forEach(function (li) { li.classList.remove('is-send'); });
    };
    var settle = function () { requestAnimationFrame(place); };
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(settle); else settle();
    var rt;
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(settle, 150); });
    return;
  }

  // ── The loop ──
  var running = false, onScreen = false, raf = 0;
  var nextAt = 0, pausedAt = 0;
  var GAP = 2300;
  var resized = false;

  function tick(now) {
    raf = 0;
    if (!running) return;
    if (resized) {
      resized = false;
      var before = geoKey;
      ensureGeo();
      // The layout moved (rotation, a new breakpoint): paths in flight are
      // stale, so let them go and carry on from the new geometry.
      if (before && before !== geoKey && packets.length) {
        packets.forEach(function (p) { if (p.phase < 5) arrive(p, now); retire(p); });
        packets = [];
        devs.phone.busy = devs.tablet.busy = 0;
        setState(devs.phone, 'idle'); setState(devs.tablet, 'idle');
      }
    }
    if (!nextAt) nextAt = now + 300;
    if (now >= nextAt && packets.length < (geo && geo.stacked ? 2 : 3)) {
      launch(nextEvent(), now);
      nextAt = now + (geo && geo.stacked ? GAP * 1.35 : GAP);
    }
    packets = packets.filter(function (p) {
      var keep = step(p, now);
      if (!keep) retire(p);
      return keep;
    });
    // "Synced from …" stays a few seconds, then the row shows its count again.
    ['phone', 'tablet'].forEach(function (k) {
      devs[k].rows.forEach(function (r) {
        if (r.fromT && now - r.fromT > 3200) { r.fromT = 0; r.li.classList.remove('is-from'); }
      });
    });
    raf = requestAnimationFrame(tick);
  }

  function setRunning(on) {
    if (on === running) return;
    running = on;
    stage.classList.toggle('is-paused', !on);
    var now = performance.now();
    if (on) {
      // Shift everything in flight by the time we were away.
      if (pausedAt) {
        var dt = now - pausedAt;
        packets.forEach(function (p) { p.t0 += dt; });
        devs.phone.rows.concat(devs.tablet.rows).forEach(function (r) { if (r.fromT) r.fromT += dt; });
        if (nextAt) nextAt += dt;
      }
      if (!raf) raf = requestAnimationFrame(tick);
    } else {
      pausedAt = now;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
    }
  }
  function update() { setRunning(onScreen && !document.hidden); }

  // Tap a set on either device and it goes now (pointer nicety; the
  // devices are decoration, so this is not in the tab order).
  stage.addEventListener('click', function (e) {
    var li = e.target.closest && e.target.closest('.sync__row');
    if (!li || !running) return;
    var dev = li.closest('[data-dev]').getAttribute('data-dev');
    var i = Array.prototype.indexOf.call(li.parentNode.children, li);
    var r = devs[dev].rows[i];
    queued.push({ from: dev, set: i, kind: r.known >= r.total ? 'add' : 'study', n: r.known >= r.total ? 5 : 2 });
    if (queued.length > 2) queued.shift();
    nextAt = Math.min(nextAt, performance.now());
  });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) {
      onScreen = es[es.length - 1].isIntersecting;
      update();
    }, { rootMargin: '80px 0px' }).observe(stage);
  } else { onScreen = true; }
  document.addEventListener('visibilitychange', update);
  if ('ResizeObserver' in window) new ResizeObserver(function () { resized = true; }).observe(stage);
  else window.addEventListener('resize', function () { resized = true; });
  stage.addEventListener('transitionend', function (e) { if (e.target === stage) resized = true; });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { resized = true; });
  stage.classList.add('is-paused');
  ensureGeo();
  update();
})();
