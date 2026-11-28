/* FlexLex — #sync stage (2026-11-28). Pairs with sync.css.
 *
 * First view: the phone shows a one-time code and its six digits arc into
 * the tablet's code boxes through the relay — the two are linked. Then the
 * loop: one device changes a set (you studied it, added words), a dot
 * leaves that row, is sealed into ciphertext at the device's edge, rests a
 * beat inside the relay (which only ever sees the scramble), and is read
 * back as it reaches the other device, whose row then shows the change.
 * The activity log under the stage tells the same story in words.
 *
 * Every moment is computed from the time since it started, so pausing,
 * resuming and resizing never drift. Layout is read once per launch, then
 * only transform/opacity are written. The loop stops off-screen and in a
 * hidden tab. prefers-reduced-motion gets one still, fully explained frame.
 */
(function () {
  'use strict';
  var stage = document.querySelector('[data-sync-stage]');
  if (!stage) return;
  var calm = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  var SETS = [
    { name: 'Das Wetter', lang: 'DE', c: 'blue',   known: 14, total: 24 },
    { name: 'La cocina',  lang: 'ES', c: 'orange', known: 9,  total: 20 },
    { name: 'Voyage',     lang: 'FR', c: 'purple', known: 21, total: 30 },
    { name: 'Idioms',     lang: 'EN', c: 'green',  known: 31, total: 40 }
  ];
  var HEX = '0123456789abcdef';
  var NAME = { phone: 'Phone', tablet: 'Tablet' };
  var NS = 'http://www.w3.org/2000/svg';
  var TEAL = '#5EEAD4';

  function rb() { return HEX[(Math.random() * 16) | 0] + HEX[(Math.random() * 16) | 0]; }
  function bytes(n) { var s = []; for (var i = 0; i < n; i++) s.push(rb()); return s; }
  function scrambleTo(target, plain, k) {
    // k of the characters are already resolved, the rest still hex noise.
    var out = '';
    for (var i = 0; i < target.length; i++) {
      if (i < k) out += target[i];
      else out += target[i] === ' ' ? ' ' : HEX[(Math.random() * 16) | 0];
    }
    return out;
  }
  function retrigger(el, cls) {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }
  function f(n) { return Math.round(n * 10) / 10; }
  function ease(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function clamp01(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }

  // ── Devices ──
  var devs = {};
  ['phone', 'tablet'].forEach(function (k) {
    var el = stage.querySelector('[data-dev="' + k + '"]');
    var list = el.querySelector('.sync__list');
    var other = k === 'phone' ? 'tablet' : 'phone';
    var rows = SETS.map(function (s) {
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
      screen: el.querySelector('.sync__screen'),
      state: el.querySelector('[data-state]'),
      stateText: el.querySelector('[data-state-text]'),
      stateIco: el.querySelector('[data-state] .sym'),
      streak: el.querySelector('[data-streak]'),
      streakBox: el.querySelector('.sync__streak'),
      pairS: el.querySelector('[data-pair-s]'),
      sending: 0, receiving: 0
    };
    rows.forEach(paintRow);
  });

  function paintRow(r) {
    var p = r.known / r.total;
    r.pct.textContent = Math.round(p * 100) + '%';
    r.words.textContent = r.known + ' of ' + r.total + ' known';
    r.fill.style.setProperty('--p', p.toFixed(3));
  }
  // The chip only says Sending/Receiving while a packet really is on its
  // way out of, or in to, that device.
  function paintState(d) {
    var mode = d.linking ? 'link' : d.sending ? 'send' : d.receiving ? 'recv' : 'idle';
    if (mode === d.mode) return;
    d.mode = mode;
    var busy = mode !== 'idle';
    d.stateText.textContent = mode === 'link' ? 'Linking…' : mode === 'send' ? 'Sending 1 change' :
      mode === 'recv' ? 'Receiving 1 change' : 'Up to date';
    d.stateIco.textContent = mode === 'link' ? 'link' : busy ? 'sync' : 'check_circle';
    d.state.classList.toggle('is-busy', busy);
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

  // ── The activity log ──
  var feedEl = stage.querySelector('.sync__feed');
  var feed = [
    { set: 3, text: '6 words added', from: 'tablet', hex: bytes(6).join(' '), st: 'done' },
    { set: 2, text: '2 words learned', from: 'tablet', hex: bytes(6).join(' '), st: 'done' },
    { streak: 12, text: 'Now 12 days', from: 'phone', hex: bytes(6).join(' '), st: 'done' }
  ];
  var ST = {
    enc:   { ico: 'lock',         txt: 'Encrypted' },
    relay: { ico: 'sync',         txt: 'Relaying' },
    done:  { ico: 'check_circle', txt: 'Synced' }
  };
  function evHtml(e) {
    var s = e.streak ? null : SETS[e.set];
    var name = e.streak ? 'Daily streak' : s.name;
    var to = e.from === 'phone' ? 'tablet' : 'phone';
    var st = ST[e.st];
    return '<li class="sync__ev" style="--c:var(--' + (e.streak ? 'streak' : 'cat-' + s.c) + ');--cs:' +
      (e.streak ? 'rgba(255,138,0,.16)' : 'var(--cat-' + s.c + '-soft)') + '">' +
      '<span class="sync__ev-tile">' + (e.streak ? '<span class="sym">local_fire_department</span>' : s.lang) + '</span>' +
      '<span class="sync__ev-main"><b>' + name + '</b><span>' + e.text + ' <i>·</i> ' + NAME[e.from] + ' → ' + NAME[to].toLowerCase() + '</span></span>' +
      '<span class="sync__ev-relay"><s>' + name + '</s><code>' + e.hex + ' …</code></span>' +
      '<span class="sync__ev-st" data-st="' + e.st + '"><span class="sym">' + st.ico + '</span><span>' + st.txt + '</span></span>' +
      '</li>';
  }
  function renderFeed(push) {
    feedEl.innerHTML = feed.map(evHtml).join('');
    var lis = feedEl.children;
    for (var i = 0; i < feed.length; i++) feed[i].el = lis[i];
    if (push) retrigger(feedEl, 'is-push');
    if (window.FlexLexHideSyms) window.FlexLexHideSyms(feedEl);
  }
  function setStatus(e, st) {
    e.st = st;
    if (!e.el) return;
    var pill = e.el.querySelector('.sync__ev-st');
    pill.setAttribute('data-st', st);
    pill.innerHTML = '<span class="sym" aria-hidden="true" translate="no">' + ST[st].ico + '</span><span>' + ST[st].txt + '</span>';
    retrigger(pill, 'is-new');
  }
  function pushFeed(e) {
    feed.unshift(e);
    if (feed.length > 3) feed.length = 3;
    renderFeed(true);
  }
  renderFeed(false);

  // ── Geometry ──
  var svg = stage.querySelector('.sync__lines');
  var layer = stage.querySelector('.sync__packets');
  var relayNode = stage.querySelector('.sync__node');
  var core = stage.querySelector('.sync__core');
  var pulse = stage.querySelector('.sync__pulse');
  var hexEl = stage.querySelector('[data-hex]');
  var geo = null, geoKey = '';

  function measure() {
    var sr = stage.getBoundingClientRect();
    // The reveal scales the stage a hair; undo it so positions are layout px.
    var k = stage.offsetWidth ? sr.width / stage.offsetWidth : 1;
    function rel(r) {
      return { l: (r.left - sr.left) / k, t: (r.top - sr.top) / k, r: (r.right - sr.left) / k, b: (r.bottom - sr.top) / k };
    }
    var g = { w: stage.offsetWidth, h: stage.offsetHeight, rows: {}, rel: rel };
    var nr = rel(relayNode.getBoundingClientRect());
    g.R = { x: (nr.l + nr.r) / 2, y: (nr.t + nr.b) / 2 };
    ['phone', 'tablet'].forEach(function (k2) {
      g[k2] = rel(devs[k2].el.getBoundingClientRect());
      g.rows[k2] = devs[k2].rows.map(function (r) { return rel(r.li.getBoundingClientRect()); });
    });
    // Narrow screens: the relay sits on top and the devices side by side
    // under it, so the lanes arch up out of one and down into the other.
    g.arch = g.R.y < g.phone.t;
    return g;
  }

  // Where a lane starts/ends on a device, and the direction it leaves in.
  function anchor(g, dev, i, outgoing) {
    if (g.arch) {
      var d = g[dev], cx = (d.l + d.r) / 2;
      // The outgoing lane leaves right of centre, the incoming one lands left.
      var side = (dev === 'phone') === outgoing ? 1 : -1;
      return { x: cx + side * 10, y: d.t + 3, dx: 0, dy: -1 };
    }
    var r = g.rows[dev][i], y = (r.t + r.b) / 2;
    return dev === 'phone' ? { x: r.r + 8, y: y, dx: 1, dy: 0 } : { x: r.l - 8, y: y, dx: -1, dy: 0 };
  }
  function lanePath(g, from, i) {
    var to = from === 'phone' ? 'tablet' : 'phone';
    var tt = from === 'phone';
    var S = anchor(g, from, i, true), E = anchor(g, to, i, false);
    var M = { x: g.R.x, y: g.R.y + (g.arch ? (tt ? -7 : 7) : (tt ? -9 : 9)) };
    var T = { x: tt ? 1 : -1, y: 0 };
    var d1 = Math.hypot(M.x - S.x, M.y - S.y), d2 = Math.hypot(E.x - M.x, E.y - M.y);
    var k1 = d1 * (g.arch ? .62 : .5), k2 = d1 * (g.arch ? .5 : .42);
    var k3 = d2 * (g.arch ? .5 : .42), k4 = d2 * (g.arch ? .62 : .5);
    return 'M' + f(S.x) + ' ' + f(S.y) +
      'C' + f(S.x + S.dx * k1) + ' ' + f(S.y + S.dy * k1) + ' ' + f(M.x - T.x * k2) + ' ' + f(M.y) + ' ' + f(M.x) + ' ' + f(M.y) +
      'C' + f(M.x + T.x * k3) + ' ' + f(M.y) + ' ' + f(E.x + E.dx * k4) + ' ' + f(E.y + E.dy * k4) + ' ' + f(E.x) + ' ' + f(E.y);
  }

  function drawGuides(g) {
    svg.setAttribute('viewBox', '0 0 ' + g.w + ' ' + g.h);
    var html = '', seen = {};
    ['phone', 'tablet'].forEach(function (from) {
      for (var i = 0; i < SETS.length; i++) {
        var d = lanePath(g, from, i);
        if (seen[d]) continue;            // the arch has one lane per direction
        seen[d] = 1;
        html += '<path class="g" d="' + d + '"/>';
      }
    });
    var keep = svg.querySelectorAll('.lit, .glow, defs');
    svg.innerHTML = html;
    for (var n = 0; n < keep.length; n++) svg.appendChild(keep[n]);
  }

  function ensureGeo() {
    var g = measure();
    // Keyed on layout offsets, which ignore the reveal's transforms.
    var rl = relayNode.parentNode;
    var key = [g.w, g.h, rl.offsetLeft, rl.offsetTop, devs.phone.el.offsetLeft, devs.phone.el.offsetTop,
      devs.phone.el.offsetHeight, devs.tablet.el.offsetLeft, devs.tablet.el.offsetTop, devs.tablet.el.offsetHeight].join(',');
    if (key !== geoKey) {
      geoKey = key; geo = g; drawGuides(g);
      stage.classList.toggle('is-arch', g.arch);
    }
    return geo;
  }

  // ── Path sampling ──
  var probe = document.createElementNS(NS, 'path');
  function sample(d) {
    probe.setAttribute('d', d);
    svg.appendChild(probe);               // getTotalLength wants a rendered svg
    var L = probe.getTotalLength(), N = 180, pts = [];
    for (var i = 0; i <= N; i++) { var p = probe.getPointAtLength(L * i / N); pts.push(p.x, p.y); }
    svg.removeChild(probe);
    return { pts: pts, N: N, L: L };
  }
  function at(lut, t) {
    t = clamp01(t);
    var x = t * lut.N, i = Math.floor(x), fr = x - i;
    if (i >= lut.N) { i = lut.N - 1; fr = 1; }
    var a = i * 2, b = a + 2;
    return [lut.pts[a] + (lut.pts[b] - lut.pts[a]) * fr, lut.pts[a + 1] + (lut.pts[b + 1] - lut.pts[a + 1]) * fr];
  }
  function edgeT(lut, r, entering) {
    function inside(n) {
      var x = lut.pts[n * 2], y = lut.pts[n * 2 + 1];
      return x > r.l && x < r.r && y > r.t && y < r.b;
    }
    var n;
    if (!entering) { for (n = 0; n <= lut.N; n++) if (!inside(n)) return n / lut.N; return .15; }
    for (n = lut.N; n >= 0; n--) if (!inside(n)) return Math.min(1, (n + 1) / lut.N);
    return .9;
  }
  // SVG stop-color can't read a CSS var; resolve it against the stage.
  var colorCache = {};
  function resolve(v) {
    if (colorCache[v]) return colorCache[v];
    var m = /var\((--[\w-]+)(?:,\s*([^)]+))?\)/.exec(v);
    var out = v;
    if (m) out = getComputedStyle(stage).getPropertyValue(m[1]).trim() || m[2] || TEAL;
    colorCache[v] = out;
    return out;
  }
  function snap(ring, color) {
    if (!ring.animate) return;
    ring.style.setProperty('--rc', color);
    ring.animate([{ opacity: .95, transform: 'translate(-50%,-50%) scale(.35)' },
                  { opacity: 0, transform: 'translate(-50%,-50%) scale(2.4)' }],
      { duration: 620, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
  function bump() {
    if (!pulse.animate) return;
    pulse.animate([{ opacity: .9, transform: 'scale(.92)' }, { opacity: 0, transform: 'scale(2.2)' }],
      { duration: 1100, easing: 'cubic-bezier(.2,.8,.2,1)' });
    core.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.09)' }, { transform: 'scale(1)' }],
      { duration: 520, easing: 'cubic-bezier(.3,1.5,.5,1)' });
  }

  // ── Packets ──
  // Timeline, ms: a beat on the row, the flight to the relay, a rest inside
  // it, the flight out, a beat on the other row.
  var HOLD = 480, F1 = 1450, REST = 640, F2 = 1450, LAND = 560;
  var packets = [];
  var uid = 0;

  function launch(ev, now) {
    var g = ensureGeo();
    var from = devs[ev.from], to = devs[ev.from === 'phone' ? 'tablet' : 'phone'];
    var i = ev.set;
    var d = lanePath(g, ev.from, i);
    var lut = sample(d);
    var best = 0, bd = 1e9;
    for (var n = 0; n <= lut.N; n++) {
      var dx = lut.pts[n * 2] - g.R.x, dy = lut.pts[n * 2 + 1] - g.R.y, dd = dx * dx + dy * dy;
      if (dd < bd) { bd = dd; best = n; }
    }
    var s = SETS[i];
    var color = ev.streak ? 'var(--streak, #FF8A00)' : 'var(--cat-' + s.c + ')';
    var label = ev.streak ? 'Streak ' + ev.streak : s.name;
    var hx = bytes(6);
    var sealTxt = hx.slice(0, g.arch ? 4 : 5).join(' ');

    // The lit lane: a soft wide underlay plus the bright dotted lane,
    // coloured set → cipher teal → set.
    var id = 'syg' + (++uid);
    var S0 = at(lut, 0), E0 = at(lut, 1);
    var defs = document.createElementNS(NS, 'defs');
    defs.innerHTML = '<linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="' + f(S0[0]) + '" y1="' + f(S0[1]) +
      '" x2="' + f(E0[0] + .01) + '" y2="' + f(E0[1] + .01) + '"><stop offset="0" stop-color="' + resolve(color) +
      '"/><stop offset=".3" stop-color="' + TEAL + '"/><stop offset=".7" stop-color="' + TEAL + '"/><stop offset="1" stop-color="' + resolve(color) + '"/></linearGradient>';
    var glow = document.createElementNS(NS, 'path');
    glow.setAttribute('class', 'glow');
    glow.setAttribute('d', d);
    glow.setAttribute('stroke', 'url(#' + id + ')');
    var lit = document.createElementNS(NS, 'path');
    lit.setAttribute('class', 'lit');
    lit.setAttribute('d', d);
    lit.setAttribute('stroke', 'url(#' + id + ')');
    svg.appendChild(defs);
    svg.appendChild(glow);
    svg.appendChild(lit);

    var el = document.createElement('div');
    el.className = 'sp';
    el.style.setProperty('--c', color);
    el.innerHTML = '<span class="sp__in"><span class="sp__ring"></span><span class="sp__dot"></span>' +
      '<span class="sp__seal"><span class="sp__ico"><span class="sym">lock</span></span><span class="sp__txt"></span></span></span>';
    var txt = el.querySelector('.sp__txt');
    var ico = el.querySelector('.sp__ico .sym');
    txt.style.width = sealTxt.length + 'ch';
    txt.textContent = sealTxt;
    var trails = [];
    for (var k = 0; k < 6; k++) {
      var tr = document.createElement('i');
      tr.className = 'sp__trail';
      tr.style.setProperty('--c', color);
      layer.appendChild(tr);
      trails.push(tr);
    }
    layer.appendChild(el);
    if (window.FlexLexHideSyms) window.FlexLexHideSyms(el);
    // Half the sealed pill's reach along the lane (read once, at launch).
    var sealEl = el.querySelector('.sp__seal');
    var reach = (g.arch ? sealEl.offsetHeight : sealEl.offsetWidth) / 2 + 8;

    // The change happens on the sending device first.
    var row = from.rows[i];
    if (ev.streak) {
      from.streak.textContent = ev.streak;
      retrigger(from.streakBox, 'is-hit');
    } else {
      applyChange(row, ev);
      paintRow(row);
      row.li.classList.remove('is-from');
      row.fromT = 0;
    }
    retrigger(row.li, 'is-send');
    from.sending++; paintState(from);

    var entry = {
      set: i, streak: ev.streak, from: ev.from, hex: hx.join(' '), st: 'enc',
      text: ev.streak ? 'Now ' + ev.streak + ' days' : ev.kind === 'add' ? ev.n + ' words added' : ev.n + ' words learned'
    };
    var p = {
      ev: ev, el: el, trails: trails, txt: txt, ico: ico, lit: lit, glow: glow, defs: defs,
      ring: el.querySelector('.sp__ring'),
      from: from, to: to, i: i, label: label, sealTxt: sealTxt, lut: lut, color: color, entry: entry,
      tRelay: best / lut.N, t0: now,
      // The pill is sealed once it is clear of the sender's glass and opens
      // just before it touches the receiver's, so it never sits on device UI.
      tOut: edgeT(lut, g[from.key], false) + reach / lut.L,
      tIn: edgeT(lut, g[to.key], true) - reach / lut.L,
      stage: 0, lastScr: 0
    };
    p.tIn = Math.max(p.tIn, p.tRelay + .05);
    p.tOut = Math.min(p.tOut, p.tRelay - .05);
    packets.push(p);
    return p;
  }
  function applyChange(r, ev) {
    if (ev.kind === 'add') r.total += ev.n;
    else r.known = Math.min(r.total, r.known + ev.n);
  }

  // Path position at time e since launch.
  function posT(p, e) {
    if (e < HOLD) return 0;
    e -= HOLD;
    if (e < F1) return p.tRelay * ease(e / F1);
    e -= F1;
    if (e < REST) return p.tRelay;
    e -= REST;
    if (e < F2) return p.tRelay + (1 - p.tRelay) * ease(e / F2);
    return 1;
  }

  function place(p, t, e) {
    var pt = at(p.lut, t);
    p.el.style.transform = 'translate3d(' + pt[0].toFixed(1) + 'px,' + pt[1].toFixed(1) + 'px,0)';
    var moving = e > HOLD && e < HOLD + F1 + REST + F2 && !(e > HOLD + F1 && e < HOLD + F1 + REST);
    for (var k = 0; k < p.trails.length; k++) {
      var tt = posT(p, e - (k + 1) * 34);
      var q = at(p.lut, tt);
      var vis = moving && tt > .005 ? (1 - k / p.trails.length) * .6 : 0;
      p.trails[k].style.transform = 'translate3d(' + q[0].toFixed(1) + 'px,' + q[1].toFixed(1) + 'px,0) scale(' + (1 - k * .12).toFixed(2) + ')';
      p.trails[k].style.opacity = vis.toFixed(2);
      if (p.trailTeal !== p.sealed) p.trails[k].classList.toggle('is-ciph', !!p.sealed);
    }
    p.trailTeal = p.sealed;
  }

  function step(p, now) {
    var e = now - p.t0;
    var t = posT(p, e);
    // 1 · show the dot on the row
    if (p.stage === 0) { p.stage = 1; p.el.classList.add('is-dot'); }
    // 2 · sealed at the edge of the sending device
    if (p.stage === 1 && e >= HOLD && t >= p.tOut - .005) {
      p.stage = 2;
      p.sealed = true;
      p.el.classList.add('is-seal');
      snap(p.ring, TEAL);
      p.lit.classList.add('on'); p.glow.classList.add('on');
      pushFeed(p.entry);
      p.sealAt = now;
    }
    // Sealing: the name churns into the hex it becomes.
    if (p.stage === 2 && p.sealAt && now - p.lastScr > 60) {
      p.lastScr = now;
      var q = clamp01((now - p.sealAt) / 420);
      p.txt.textContent = q < 1 ? scrambleTo(p.sealTxt, '', Math.floor(q * p.sealTxt.length)) : p.sealTxt;
      if (q >= 1) p.sealAt = 0;
    }
    // 3 · inside the relay: it can hold it and pass it on, never read it
    if (p.stage === 2 && e >= HOLD + F1) {
      p.stage = 3;
      p.el.classList.add('is-rest');
      bump();
      hexEl.innerHTML = bytes(4).join(' ') + '<br>' + p.entry.hex.split(' ').slice(0, 4).join(' ') + '<br>' + bytes(4).join(' ');
      retrigger(hexEl, 'is-new');
      setStatus(p.entry, 'relay');
      p.from.sending = Math.max(0, p.from.sending - 1); paintState(p.from);
    }
    // 4 · on its way to the other device
    if (p.stage === 3 && e >= HOLD + F1 + REST) {
      p.stage = 4;
      p.el.classList.remove('is-rest');
      p.to.receiving++; paintState(p.to);
    }
    // 5 · read back on arrival: the hex resolves into the set's name just
    // before the edge, then collapses into the dot as it goes in.
    if (p.stage === 4) {
      var d0 = p.tIn - (p.tIn - p.tRelay) * .24;   // readable only at the doorstep
      if (t > d0 && now - p.lastScr > 60) {
        p.lastScr = now;
        var q2 = clamp01((t - d0) / ((p.tIn - d0) * .85));
        var lab = (p.label + '              ').slice(0, p.sealTxt.length);
        p.txt.textContent = q2 < 1 ? scrambleTo(lab, '', Math.floor(q2 * lab.length)) : lab;
        if (q2 > .55 && !p.opened) { p.opened = true; p.ico.textContent = 'lock_open'; p.el.classList.add('is-open'); }
      }
      if (t >= p.tIn - .004) {
        p.stage = 5;
        p.sealed = false;
        p.el.classList.remove('is-seal');
        snap(p.ring, resolve(p.color));
        setStatus(p.entry, 'done');
      }
    }
    if (p.stage === 5 && e >= HOLD + F1 + REST + F2) {
      p.stage = 6;
      arrive(p, now);
    }
    place(p, t, e);
    if (p.stage === 6) {
      var o = 1 - clamp01((e - HOLD - F1 - REST - F2) / LAND);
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
    p.to.receiving = Math.max(0, p.to.receiving - 1); paintState(p.to);
    if (p.entry.st !== 'done') setStatus(p.entry, 'done');
    p.lit.classList.remove('on'); p.glow.classList.remove('on');
  }
  function retire(p) {
    p.el.remove();
    p.trails.forEach(function (t) { t.remove(); });
    setTimeout(function () { p.lit.remove(); p.glow.remove(); p.defs.remove(); }, 700);
  }

  // ── The script: alternating devices, every set in turn, in pairs ──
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
    if (ev.streak && cursor > SCRIPT.length) ev = { from: ev.from, set: ev.set, kind: 'study', n: 2 };   // the streak goes up once
    var r = devs[ev.from].rows[ev.set];
    if (!ev.streak && ev.kind === 'study' && r.known >= r.total) ev = { from: ev.from, set: ev.set, kind: 'add', n: 5 };
    if (!ev.streak && ev.kind === 'add' && r.total > 60) ev = { from: ev.from, set: ev.set, kind: 'study', n: 1 };
    return ev;
  }

  // ── Reduced motion: one still frame that tells the whole story ──
  if (calm) {
    var still = function () {
      packets.forEach(retire);
      packets = [];
      geoKey = '';
      var a = launch({ from: 'phone', set: 0, kind: 'study', n: 0 }, 0);
      var b = launch({ from: 'tablet', set: 2, kind: 'study', n: 0 }, 0);
      feed.length = 0;
      // Newest first: one just sealed on the tablet, one held in the relay,
      // one delivered.
      feed.push({ set: 2, text: '2 words learned', from: 'tablet', hex: b.entry.hex, st: 'enc' },
                { set: 0, text: '3 words learned', from: 'phone', hex: a.entry.hex, st: 'relay' },
                { set: 3, text: '6 words added', from: 'tablet', hex: bytes(6).join(' '), st: 'done' });
      renderFeed(false);
      // The phone's set rests inside the relay; the tablet's has just left.
      [[a, a.tRelay, true], [b, b.tOut + (b.tRelay - b.tOut) * .1, false]].forEach(function (pair) {
        var p = pair[0];
        p.sealed = true;
        p.el.classList.add('is-dot', 'is-seal');
        if (pair[2]) p.el.classList.add('is-rest');
        p.lit.classList.add('on'); p.glow.classList.add('on');
        place(p, pair[1], 0);
        p.trails.forEach(function (tr) { tr.style.opacity = 0; });
      });
      devs.phone.sending = 0; devs.phone.receiving = 0;
      devs.tablet.sending = 1; devs.tablet.receiving = 0;
      paintState(devs.phone); paintState(devs.tablet);
      [devs.phone.rows[0].li, devs.tablet.rows[2].li].forEach(function (li) { li.classList.remove('is-send'); });
      devs.phone.rows[3].li.classList.add('is-from');
    };
    var settle = function () { requestAnimationFrame(still); };
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(settle); else settle();
    var rt;
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(settle, 150); });
    return;
  }

  // ── The pairing prelude (first view only) ──
  stage.classList.add('is-pairing');
  devs.phone.linking = devs.tablet.linking = true;
  paintState(devs.phone); paintState(devs.tablet);
  var codeDigits = stage.querySelectorAll('[data-code] b');
  var boxes = stage.querySelectorAll('[data-boxes] i');
  var CODE = '482913';
  var intro = null;           // { t0, digits: [{el, a, c, b, t0}] }
  var DIG0 = 380, DIGGAP = 230, DIGFLY = 860;
  var LINKED = DIG0 + 5 * DIGGAP + DIGFLY;          // last digit lands
  var OPEN = LINKED + 1100, INTRO_END = OPEN + 650;

  function startIntro(now) {
    var g = ensureGeo();
    var digs = [];
    for (var i = 0; i < 6; i++) {
      var a = g.rel(codeDigits[i].getBoundingClientRect());
      var b = g.rel(boxes[i].getBoundingClientRect());
      var A = { x: (a.l + a.r) / 2, y: (a.t + a.b) / 2 }, B = { x: (b.l + b.r) / 2, y: (b.t + b.b) / 2 };
      // Through the relay: a control point that makes the curve pass its centre.
      var C = { x: 2 * g.R.x - (A.x + B.x) / 2, y: 2 * g.R.y - (A.y + B.y) / 2 };
      var el = document.createElement('span');
      el.className = 'sd';
      el.textContent = CODE[i];
      el.style.opacity = 0;
      layer.appendChild(el);
      digs.push({ el: el, A: A, B: B, C: C, t0: DIG0 + i * DIGGAP, phase: 0 });
    }
    intro = { t0: now, digs: digs, phase: 0 };
  }
  function stepIntro(now) {
    var e = now - intro.t0;
    intro.digs.forEach(function (d, i) {
      var q = (e - d.t0) / DIGFLY;
      if (q < 0) return;
      if (d.phase === 0) { d.phase = 1; codeDigits[i].classList.add('is-sent'); }
      if (q >= 1) {
        if (d.phase === 1) {
          d.phase = 2;
          d.el.remove();
          boxes[i].textContent = CODE[i];
          boxes[i].classList.add('on');
        }
        return;
      }
      var u = ease(q), v = 1 - u;
      var x = v * v * d.A.x + 2 * v * u * d.C.x + u * u * d.B.x;
      var y = v * v * d.A.y + 2 * v * u * d.C.y + u * u * d.B.y;
      var s = 1 + Math.sin(q * Math.PI) * .5;
      d.el.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) translate(-50%,-50%) scale(' + s.toFixed(2) + ')';
      d.el.style.opacity = Math.min(1, q * 6, (1 - q) * 8).toFixed(2);
    });
    if (intro.phase === 0 && e >= LINKED) {
      intro.phase = 1;
      stage.classList.add('is-linked');
      devs.phone.pairS.textContent = 'Linked to your tablet';
      devs.tablet.pairS.innerHTML = '<span class="sym" aria-hidden="true" translate="no">check_circle</span>Linked · 2 of 5 devices';
      bump();
      retrigger(svg, 'is-link');
    }
    if (intro.phase === 1 && e >= OPEN) {
      intro.phase = 2;
      stage.classList.remove('is-pairing');
      devs.phone.linking = devs.tablet.linking = false;
      paintState(devs.phone); paintState(devs.tablet);
    }
    if (intro.phase === 2 && e >= INTRO_END) {
      intro.phase = 3;
      intro.done = true;
      nextAt = now + 200;
    }
  }
  function skipIntro() {
    if (intro && intro.done) return;
    if (intro) intro.digs.forEach(function (d) { d.el.remove(); });
    for (var i = 0; i < 6; i++) { boxes[i].textContent = CODE[i]; boxes[i].classList.add('on'); }
    stage.classList.remove('is-pairing');
    stage.classList.add('is-linked');
    devs.phone.linking = devs.tablet.linking = false;
    paintState(devs.phone); paintState(devs.tablet);
    intro = { done: true };
  }

  // ── The loop ──
  var running = false, onScreen = false, raf = 0;
  var nextAt = 0, pausedAt = 0, lastSheen = 0, idleSince = 0;
  var GAPS = [2700, 6100], gapI = 0;
  var resized = false;

  function tick(now) {
    raf = 0;
    if (!running) return;
    if (resized) {
      resized = false;
      var before = geoKey;
      ensureGeo();
      // The layout moved (rotation, a new breakpoint): paths in flight are
      // stale, so land them and carry on from the new geometry.
      if (before && before !== geoKey) {
        if (intro && !intro.done) skipIntro();
        if (packets.length) {
          packets.forEach(function (p) {
            if (p.stage < 6) {
              if (p.stage < 3) { p.from.sending = Math.max(0, p.from.sending - 1); }
              else if (p.stage >= 4) { p.to.receiving++; }
              arrive(p, now);
            }
            retire(p);
          });
          packets = [];
          devs.phone.sending = devs.tablet.sending = devs.phone.receiving = devs.tablet.receiving = 0;
          paintState(devs.phone); paintState(devs.tablet);
        }
      }
    }
    if (!intro) startIntro(now);
    if (!intro.done) stepIntro(now);
    else {
      if (!nextAt) nextAt = now + 300;
      // Side by side (narrow screens) both lanes meet at the top of each
      // device, so one set travels at a time; wide screens overlap two.
      var free = geo && geo.arch ? packets.every(function (p) { return p.stage >= 5; }) : packets.length < 3;
      if (now >= nextAt && free) {
        launch(nextEvent(), now);
        nextAt = now + GAPS[gapI++ % GAPS.length];
      }
    }
    packets = packets.filter(function (p) {
      var keep = step(p, now);
      if (!keep) retire(p);
      return keep;
    });
    // Both screens show "Up to date": one sheen sweeps across them together.
    var idle = intro.done && !packets.length;
    if (idle && !idleSince) idleSince = now;
    if (!idle) idleSince = 0;
    if (idle && now - idleSince > 260 && now - lastSheen > 4000) {
      lastSheen = now;
      retrigger(stage, 'is-sheen');
    }
    // "Synced from …" stays a few seconds, then the row shows its count again.
    ['phone', 'tablet'].forEach(function (k) {
      devs[k].rows.forEach(function (r) {
        if (r.fromT && now - r.fromT > 3400) { r.fromT = 0; r.li.classList.remove('is-from'); }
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
        packets.forEach(function (p) { p.t0 += dt; if (p.sealAt) p.sealAt += dt; });
        devs.phone.rows.concat(devs.tablet.rows).forEach(function (r) { if (r.fromT) r.fromT += dt; });
        if (nextAt) nextAt += dt;
        if (intro && intro.t0) intro.t0 += dt;
        if (idleSince) idleSince += dt;
      }
      if (!raf) raf = requestAnimationFrame(tick);
    } else {
      pausedAt = now;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
    }
  }
  function update() { setRunning(onScreen && !document.hidden); }

  // Tap a set on either device and it goes next (a pointer nicety; the
  // devices are decoration, so this is not in the tab order).
  stage.addEventListener('click', function (e) {
    var li = e.target.closest && e.target.closest('.sync__row');
    if (!li || !running || !intro || !intro.done) return;
    var dev = li.closest('[data-dev]').getAttribute('data-dev');
    var i = Array.prototype.indexOf.call(li.parentNode.children, li);
    var r = devs[dev].rows[i];
    queued.push({ from: dev, set: i, kind: r.known >= r.total ? 'add' : 'study', n: r.known >= r.total ? 5 : 2 });
    if (queued.length > 2) queued.shift();
    nextAt = Math.min(nextAt, performance.now());
  });

  // The prelude waits until most of the stage is in view; the loop then
  // runs whenever any of it is.
  if ('IntersectionObserver' in window) {
    var seenEnough = false;
    new IntersectionObserver(function (es) {
      var en = es[es.length - 1];
      if (en.intersectionRatio >= .45 || (en.isIntersecting && en.intersectionRect.height > window.innerHeight * .6)) seenEnough = true;
      onScreen = en.isIntersecting && seenEnough;
      update();
    }, { threshold: [0, .15, .3, .45, .6] }).observe(stage);
  } else { onScreen = true; }
  document.addEventListener('visibilitychange', update);
  if ('ResizeObserver' in window) new ResizeObserver(function () { resized = true; }).observe(stage);
  else window.addEventListener('resize', function () { resized = true; });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { resized = true; });
  stage.classList.add('is-paused');
  ensureGeo();
  update();
})();
