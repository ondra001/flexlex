/* FlexLex — #sync stage (2026-11-28). Pairs with sync.css.
 *
 * First view: the phone shows a one-time code; it hops over to the tablet
 * (over the relay, never through it) and fills the tablet's boxes — the two
 * are linked. Then the loop: one device changes a set (you studied it,
 * added words), the row flashes, and a locked dot leaves the device's edge
 * for the relay (which only ever shows bytes), comes back out and fades
 * before the other device's edge, where the row flashes and takes the
 * change. Nothing that travels is ever drawn on a device's screen: dots,
 * the code and the one ciphertext tag (at most one in the air at a time)
 * live only in the open air between the devices. The activity log under
 * the stage tells the same story in words.
 *
 * Every moment is computed from the time since it started, so pausing,
 * resuming and resizing never drift. Layout is read only when the stage
 * resizes (lanes are sampled then and cached), and one-shot effects restart
 * without forcing a reflow. Only transform/opacity are written per frame.
 * The loop stops off-screen and in a hidden tab. It plays under
 * prefers-reduced-motion too (the pause button stops it).
 */
(function () {
  'use strict';
  var stage = document.querySelector('[data-sync-stage]');
  if (!stage) return;
  // The moving demo IS the explanation, so it plays even when the system
  // asks for reduced motion (Windows "Animation effects" off is common);
  // the pause button (WCAG 2.2.2) stops all of it with one click.
  var calm = false;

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
  var hideSyms = function (el) { if (window.FlexLexHideSyms) window.FlexLexHideSyms(el); };

  function rb() { return HEX[(Math.random() * 16) | 0] + HEX[(Math.random() * 16) | 0]; }
  function bytes(n) { var s = []; for (var i = 0; i < n; i++) s.push(rb()); return s; }
  // Restart a one-shot CSS animation without a forced reflow: drop the class
  // now, add it back next frame (the style recalc in between restarts it).
  function retrigger(el, cls) {
    if (calm) return;                     // the still frame has no one-shots
    el.classList.remove(cls);
    requestAnimationFrame(function () { el.classList.add(cls); });
  }
  function f(n) { return Math.round(n * 10) / 10; }
  // Sine in-out: gentle enough at mid-flight (peak 1.57x the mean speed)
  // for the ciphertext tag to be read.
  function ease(t) { return .5 - .5 * Math.cos(Math.PI * t); }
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
        '<span class="sync__ringw"><svg viewBox="0 0 34 34"><circle class="t" cx="17" cy="17" r="14"/><circle class="v" cx="17" cy="17" r="14"/></svg></span>' +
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
        tile: li.querySelector('.sync__tile'),
        known: s.known, total: s.total,
        fromT: 0
      };
    });
    devs[k] = {
      key: k, el: el, rows: rows, screen: el.querySelector('.sync__screen'), list: list,
      state: el.querySelector('[data-state]'),
      stateText: el.querySelector('[data-state-text]'),
      stateIco: el.querySelector('[data-state] .sym'),
      // The tablet has two flame chips (the rail on wide screens, the app
      // bar on narrow ones); both always show the same number.
      streaks: el.querySelectorAll('[data-streak]'),
      streakBoxes: el.querySelectorAll('.sync__streak'),
      pairS: el.querySelector('[data-pair-s]'),
      sending: 0, receiving: 0
    };
    var det = el.querySelector('[data-detail]');
    if (det) rows[0].detail = {
      ring: det.querySelector('[data-dring]'), pct: det.querySelector('[data-dpct]'),
      meta: det.querySelector('[data-dmeta]'), know: det.querySelector('[data-dknow]'),
      learn: det.querySelector('[data-dlearn]'), nw: det.querySelector('[data-dnew]')
    };
    rows.forEach(paintRow);
  });

  function paintRow(r) {
    var p = r.known / r.total;
    r.pct.textContent = Math.round(p * 100) + '%';
    r.words.textContent = r.known + ' of ' + r.total + ' known';
    r.fill.style.setProperty('--p', p.toFixed(3));
    r.li.style.setProperty('--p', p.toFixed(3));
    // The tablet's open set (its second pane) is the first set.
    if (r.detail) {
      var d = r.detail, kn = r.known, tot = r.total, lr = Math.min(tot - kn, Math.round((tot - kn) * .6));
      d.ring.style.setProperty('--p', p.toFixed(3));
      d.pct.textContent = Math.round(p * 100) + '%';
      d.meta.textContent = tot + ' terms · ' + kn + ' known · DE → EN';
      d.know.textContent = 'Know ' + kn;
      d.learn.textContent = 'Learning ' + lr;
      d.nw.textContent = 'New ' + (tot - kn - lr);
    }
  }
  // The chip only says Sending/Receiving while a packet really is on its
  // way out of, or in to, that device. A change counts as the sender's
  // until it reaches the relay, then as the receiver's, so every dot in
  // the air is on exactly one chip.
  function changes(n) { return n + (n === 1 ? ' change' : ' changes'); }
  function paintState(d) {
    var mode = d.linking ? 'link' : d.sending && d.receiving ? 'both' : d.sending ? 'send' : d.receiving ? 'recv' : 'idle';
    var key = mode + (d.sending + d.receiving);
    if (key === d.mode) return;
    d.mode = key;
    var busy = mode !== 'idle';
    d.stateText.innerHTML = mode === 'link' ? 'Linking…' :
      mode === 'both' ? 'Sending<span class="sync__k"> ' + d.sending + '</span> · Receiving<span class="sync__k"> ' + d.receiving + '</span>' :
      mode === 'send' ? 'Sending ' + changes(d.sending) :
      mode === 'recv' ? 'Receiving ' + changes(d.receiving) : 'Up to date';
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

  // ── The relay core's hex: a dim layer plus a bright one that flashes ──
  var hexEl = stage.querySelector('[data-hex]');
  function setHex(lines) {
    var h = lines.join('<br>');
    hexEl.innerHTML = '<span class="h0">' + h + '</span><span class="h1">' + h + '</span>';
  }
  setHex(['9f c2 7a e1', '04 b8 3d a9', 'f0 5c e6 21']);

  // ── The activity log: always newest first, clipped to three rows (two
  // on phones, where sync.css makes the log two rows tall) ──
  var feedEl = stage.querySelector('.sync__feed');
  var linkedEl = stage.querySelector('[data-linked]');
  var feed = [];
  var narrowLog = window.matchMedia ? window.matchMedia('(max-width: 600px)') : { matches: false };
  function slots() { return narrowLog.matches ? 2 : 3; }
  var ST = {
    link:  { ico: 'link',         txt: 'Linking' },
    enc:   { ico: 'lock',         txt: 'Encrypted' },
    relay: { ico: 'sync',         txt: 'Relaying' },
    done:  { ico: 'check_circle', txt: 'Synced' },        // a change has arrived
    on:    { ico: 'check_circle', txt: 'On' },            // Sync itself, not a change
    linked:{ ico: 'link',         txt: 'Linked' },
    step:  { ico: 'check_circle', txt: 'In step' }
  };
  // An empty slot keeps a row's height but shows nothing (sync.css).
  var SKEL = '<li class="sync__ev is-skel"><span class="sync__ev-tile"></span><span class="sync__ev-main"><b></b><span></span></span>' +
    '<span class="sync__ev-relay"></span><span class="sync__ev-st"></span></li>';
  function evHtml(e) {
    if (e.skel) return SKEL;
    var st = ST[e.st], tile, name, sub, c, cs;
    if (e.sys) {
      c = 'var(--sy-cipher)'; cs = 'rgba(94,234,212,.12)';
      tile = '<span class="sym">' + e.ico + '</span>';
      name = e.name; sub = e.sub;
    } else {
      var s = e.streak ? null : SETS[e.set];
      var to = e.from === 'phone' ? 'tablet' : 'phone';
      c = e.streak ? 'var(--streak)' : 'var(--cat-' + s.c + ')';
      cs = e.streak ? 'rgba(255,138,0,.16)' : 'var(--cat-' + s.c + '-soft)';
      tile = e.streak ? '<span class="sym">local_fire_department</span>' : s.lang;
      name = e.streak ? 'Daily streak' : s.name;
      // Narrow logs show only the "what" (the stage shows the direction).
      sub = '<em class="sync__ev-what">' + e.text + '</em><em class="sync__ev-dir"> <i>·</i> ' + NAME[e.from] + ' → ' + NAME[to].toLowerCase() + '</em>';
    }
    // The relay column is only ever bytes: the relay never sees a name.
    // It runs to the column's edge and fades out there.
    var relay = e.hex ? '<span class="sym">lock</span><code>' + e.hex + '</code>' : '<code class="is-none">' + (e.none || 'nothing to relay') + '</code>';
    return '<li class="sync__ev" style="--c:' + c + ';--cs:' + cs + '">' +
      '<span class="sync__ev-tile">' + tile + '</span>' +
      '<span class="sync__ev-main"><b>' + name + '</b><span>' + sub + '</span></span>' +
      '<span class="sync__ev-relay">' + relay + '</span>' +
      '<span class="sync__ev-st" data-st="' + e.st + '"><span class="sym">' + st.ico + '</span><span>' + st.txt + '</span></span>' +
      '</li>';
  }
  function makeRow(e) {
    var tmp = document.createElement('ol');
    tmp.innerHTML = evHtml(e);
    e.el = tmp.firstChild;
    hideSyms(e.el);
    return e.el;
  }
  function renderFeed() {
    feedEl.textContent = '';
    feed.forEach(function (e) { feedEl.appendChild(makeRow(e)); });
  }
  function setStatus(e, st) {
    e.st = st;
    if (!e.el) return;
    var pill = e.el.querySelector('.sync__ev-st');
    pill.setAttribute('data-st', st);
    pill.innerHTML = '<span class="sym" aria-hidden="true" translate="no">' + ST[st].ico + '</span><span>' + ST[st].txt + '</span>';
    retrigger(pill, 'is-new');
  }
  // The rows already there slide down one slot, inside the list's clip
  // (so nothing crosses the header rule); the new row then fades in on top
  // (8px drop, 250ms) once the slot is clear. The oldest slides out of the
  // bottom of the clip and is only removed once it has gone. An empty slot
  // (.is-skel) keeps its 52px but shows nothing, so the log never jumps.
  function pushFeed(e) {
    var li = makeRow(e);
    feedEl.insertBefore(li, feedEl.firstChild);
    feed.unshift(e);
    var kids = feedEl.children;
    if (li.animate) {
      li.animate([{ transform: 'translateY(-8px)', opacity: 0 }, { transform: 'none', opacity: 1 }],
        { duration: 250, delay: 170, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
      for (var i = 1; i < kids.length; i++) {
        kids[i].animate([{ transform: 'translateY(-100%)' }, { transform: 'none' }],
          { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' });
      }
    }
    while (feed.length > slots()) {
      var old = feed.pop();
      (function (el) { setTimeout(function () { el.remove(); }, 620); })(old.el);
    }
  }

  // ── Geometry ──
  var svg = stage.querySelector('.sync__lines');
  var ports = document.createElementNS(NS, 'svg');
  ports.setAttribute('class', 'sync__ports');
  ports.setAttribute('aria-hidden', 'true');
  ports.setAttribute('focusable', 'false');
  svg.parentNode.insertBefore(ports, svg.nextSibling);
  var layer = stage.querySelector('.sync__packets');
  var relayNode = stage.querySelector('.sync__node');
  var core = stage.querySelector('.sync__core');
  var pulse = stage.querySelector('.sync__pulse');
  var geo = null, geoKey = '';

  function measure() {
    var sr = stage.getBoundingClientRect();
    // The reveal scales the stage a hair; undo it so positions are layout px.
    var k = stage.offsetWidth ? sr.width / stage.offsetWidth : 1;
    function rel(r) {
      return { l: (r.left - sr.left) / k, t: (r.top - sr.top) / k, r: (r.right - sr.left) / k, b: (r.bottom - sr.top) / k };
    }
    var g = { w: stage.offsetWidth, h: stage.offsetHeight, rows: {}, tiles: {}, streak: {}, scr: {}, rel: rel, lanes: {} };
    var nr = rel(relayNode.getBoundingClientRect());
    g.R = { x: (nr.l + nr.r) / 2, y: (nr.t + nr.b) / 2 };
    g.nodeR = (nr.r - nr.l) / 2;
    g.coreR = core.offsetWidth / 2;
    // The outer dashed ring (inset 17% of the node).
    g.ringR = g.nodeR * .66;
    ['phone', 'tablet'].forEach(function (k2) {
      g[k2] = rel(devs[k2].el.getBoundingClientRect());
      g.scr[k2] = rel(devs[k2].screen.getBoundingClientRect());
      g.rows[k2] = devs[k2].rows.map(function (r) { return rel(r.li.getBoundingClientRect()); });
      g.tiles[k2] = devs[k2].rows.map(function (r) { return rel(r.tile.getBoundingClientRect()); });
      var boxes = devs[k2].streakBoxes, box = boxes[0];
      for (var b = 0; b < boxes.length; b++) if (boxes[b].offsetWidth) { box = boxes[b]; break; }
      g.streak[k2] = rel(box.getBoundingClientRect());
    });
    // Narrow screens: the relay sits on top and the devices side by side
    // under it, so the lanes arch up out of one and down into the other.
    g.arch = g.R.y < g.phone.t;
    // The link sheet sits right under each device's state chip, over the
    // sets (written after every read above).
    var lt = [devs.phone.list.offsetTop, devs.tablet.list.offsetTop];
    devs.phone.screen.style.setProperty('--list-top', lt[0] + 'px');
    devs.tablet.screen.style.setProperty('--list-top', lt[1] + 'px');
    return g;
  }

  // Where a lane starts/ends on a device, and the direction it leaves in.
  // Set lanes start just inside the row card, so the dot emerges from it;
  // they end in the receiver's bezel (outside its glass), level with the
  // row or flame chip they change, so a docking dot never paints over the
  // screen's own UI. The row itself shows the arrival.
  function bezel(g, dev) {
    var d = g[dev], sc = g.scr[dev];
    return dev === 'phone' ? (sc.r + d.r) / 2 : (d.l + sc.l) / 2;
  }
  function anchor(g, dev, i, outgoing, streak) {
    if (g.arch) {
      var d = g[dev], cx = (d.l + d.r) / 2;
      // The outgoing lane leaves right of centre, the incoming one lands left.
      var side = (dev === 'phone') === outgoing ? 1 : -1;
      return { x: cx + side * 10, y: d.t + 3, dx: 0, dy: -1 };
    }
    // The streak leaves from, and docks at, the bezel beside its flame chip
    // (never on the chip, which bumps its own +1).
    if (!outgoing || streak) {
      var rr = streak ? g.streak[dev] : g.rows[dev][i];
      return { x: bezel(g, dev), y: (rr.t + rr.b) / 2, dx: dev === 'phone' ? 1 : -1, dy: 0 };
    }
    var r = g.rows[dev][i], y = (r.t + r.b) / 2;
    // Docked at the row's outer edge, clear of its percentage (phone) or
    // its language tile (tablet).
    return dev === 'phone' ? { x: r.r + 4, y: y, dx: 1, dy: 0 } : { x: r.l - 4, y: y, dx: -1, dy: 0 };
  }
  function lanePath(g, from, i, streak) {
    var to = from === 'phone' ? 'tablet' : 'phone';
    var tt = from === 'phone';
    var S = anchor(g, from, i, true, streak), E = anchor(g, to, i, false, streak);
    var M = { x: g.R.x, y: g.R.y + (g.arch ? (tt ? -7 : 7) : (tt ? -9 : 9)) };
    var T = { x: tt ? 1 : -1, y: 0 };
    var d1 = Math.hypot(M.x - S.x, M.y - S.y), d2 = Math.hypot(E.x - M.x, E.y - M.y);
    var k1 = d1 * (g.arch ? .62 : .5), k2 = d1 * (g.arch ? .5 : .42);
    var k3 = d2 * (g.arch ? .5 : .42), k4 = d2 * (g.arch ? .62 : .5);
    var mid = f(M.x) + ' ' + f(M.y);
    var a = 'M' + f(S.x) + ' ' + f(S.y) +
      'C' + f(S.x + S.dx * k1) + ' ' + f(S.y + S.dy * k1) + ' ' + f(M.x - T.x * k2) + ' ' + f(M.y) + ' ' + mid;
    var b = 'C' + f(M.x + T.x * k3) + ' ' + f(M.y) + ' ' + f(E.x + E.dx * k4) + ' ' + f(E.y + E.dy * k4) + ' ' + f(E.x) + ' ' + f(E.y);
    // The whole lane, plus its two halves (sender → relay, relay → receiver),
    // and its two cubic segments for sampling without the DOM.
    var segs = [
      [S, { x: S.x + S.dx * k1, y: S.y + S.dy * k1 }, { x: M.x - T.x * k2, y: M.y }, M],
      [M, { x: M.x + T.x * k3, y: M.y }, { x: E.x + E.dx * k4, y: E.y + E.dy * k4 }, E]
    ];
    return { d: a + b, a: a, b: 'M' + mid + b, segs: segs };
  }

  // ── Path sampling (only when the geometry changes) ──
  // Pure math, no DOM: each cubic is walked densely, then the lane is
  // resampled into 48 points evenly spaced along its length (so a dot
  // moves at an even speed). Cheap enough to build every lane in an idle
  // moment before the stage scrolls in.
  function sample(segs) {
    var P = [], K = 32;
    segs.forEach(function (q, si) {
      for (var j = si ? 1 : 0; j <= K; j++) {
        var u = j / K, v = 1 - u, a = v * v * v, b = 3 * v * v * u, c = 3 * v * u * u, d = u * u * u;
        P.push(a * q[0].x + b * q[1].x + c * q[2].x + d * q[3].x, a * q[0].y + b * q[1].y + c * q[2].y + d * q[3].y);
      }
    });
    var m = P.length / 2, cum = [0];
    for (var i = 1; i < m; i++) cum.push(cum[i - 1] + Math.hypot(P[i * 2] - P[i * 2 - 2], P[i * 2 + 1] - P[i * 2 - 1]));
    var L = cum[m - 1], N = 48, pts = [], k = 0;
    for (var n = 0; n <= N; n++) {
      var at0 = L * n / N;
      while (k < m - 2 && cum[k + 1] < at0) k++;
      var seg = cum[k + 1] - cum[k], fr = seg > 0 ? Math.min(1, (at0 - cum[k]) / seg) : 0;
      pts.push(P[k * 2] + (P[k * 2 + 2] - P[k * 2]) * fr, P[k * 2 + 1] + (P[k * 2 + 3] - P[k * 2 + 1]) * fr);
    }
    return { pts: pts, N: N, L: L };
  }
  // A device's box grown by m px: a dot or the code chip is only ever drawn
  // where its whole body clears the device.
  function grow(r, m) { return { l: r.l - m, t: r.t - m, r: r.r + m, b: r.b + m }; }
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
  // One lane, sampled once per layout: its path, its points, where it
  // crosses each bezel and where it passes the relay's centre.
  function lane(g, from, i, streak) {
    var key = from + (g.arch ? '' : streak ? 's' : i);
    if (g.lanes[key]) return g.lanes[key];
    var to = from === 'phone' ? 'tablet' : 'phone';
    var lp = lanePath(g, from, i, streak), d = lp.d, lut = sample(lp.segs);
    var best = 0, bd = 1e9, ringIn = -1, ringOut = -1, rr = g.nodeR * g.nodeR;
    // Near the relay the hand-off stays clean: the tag fades out within
    // core + 28px on the way in (the dot shrinks there too) and only comes
    // back 40px past the outer dashed ring on the way out, so the centre
    // only ever shows the core's own lock and bytes. The dot itself sinks
    // at the core's rim and never draws inside it.
    var cIn = -1, cOut = -1, cr = g.coreR + 28, co = g.ringR + 40;
    var kIn = -1, kOut = -1, kr = g.coreR + 4;
    cr *= cr; kr *= kr; co *= co;
    var nIn = -1, nOut = -1;
    for (var n = 0; n <= lut.N; n++) {
      var dx = lut.pts[n * 2] - g.R.x, dy = lut.pts[n * 2 + 1] - g.R.y, dd = dx * dx + dy * dy;
      if (dd < bd) { bd = dd; best = n; }
      if (dd < rr) { if (ringIn < 0) ringIn = n; ringOut = n; }
      if (dd < cr) { if (nIn < 0) nIn = n; nOut = n; }
      if (dd < co) cOut = n;
      if (dd < kr) { if (kIn < 0) kIn = n; kOut = n; }
    }
    cIn = nIn;
    var tR = best / lut.N;
    var eIn = edgeT(lut, g[to], true);
    // Where the dot is fully clear of each device (its body included): it
    // fades in after the first and is gone before the second.
    var vOut = edgeT(lut, grow(g[from], 16), false), vIn = edgeT(lut, grow(g[to], 16), true);
    var ln = {
      d: d, dA: lp.a, dB: lp.b, lut: lut, tRelay: tR, vOut: vOut, vIn: vIn,
      eOut: edgeT(lut, g[from], false), eIn: eIn,
      ringIn: ringIn / lut.N, ringOut: ringOut / lut.N,
      nIn: nIn < 0 ? tR - .02 : nIn / lut.N, nOut: nOut < 0 ? tR + .02 : nOut / lut.N,
      cIn: cIn < 0 ? tR - .02 : cIn / lut.N,
      // never later than just before the receiver's edge
      cOut: Math.min(cOut < 0 ? tR + .02 : cOut / lut.N, Math.max(tR + .02, eIn - .04)),
      tCore: kIn < 0 ? tR - .01 : Math.min(tR, kIn / lut.N), tCoreOut: kOut < 0 ? tR + .01 : Math.max(tR, kOut / lut.N)
    };
    g.lanes[key] = ln;
    return ln;
  }

  function drawGuides(g) {
    svg.setAttribute('viewBox', '0 0 ' + g.w + ' ' + g.h);
    ports.setAttribute('viewBox', '0 0 ' + g.w + ' ' + g.h);
    var html = '', dots = '', seen = {}, seenDot = {};
    function port(pt) {
      var k = Math.round(pt[0] / 4) + ',' + Math.round(pt[1] / 4);
      if (seenDot[k]) return;
      seenDot[k] = 1;
      dots += '<circle cx="' + f(pt[0]) + '" cy="' + f(pt[1]) + '" r="3"/>';
    }
    ['phone', 'tablet'].forEach(function (from) {
      for (var i = 0; i < SETS.length; i++) {
        var ln = lane(g, from, i, false);
        if (seen[ln.d]) continue;            // the arch has one lane per direction
        seen[ln.d] = 1;
        html += '<path class="g" d="' + ln.d + '"/><path class="gf" d="' + ln.d + '"/>';
        port(at(ln.lut, ln.eOut)); port(at(ln.lut, ln.eIn));
        if (ln.ringIn >= 0) { port(at(ln.lut, ln.ringIn)); port(at(ln.lut, ln.ringOut)); }
      }
    });
    var keep = svg.querySelectorAll('.lit, .glow, .type, defs');
    svg.innerHTML = html;
    for (var n = 0; n < keep.length; n++) svg.appendChild(keep[n]);
    ports.innerHTML = dots;
  }

  // Layout is read only on the first call and after the stage resized.
  function ensureGeo(force) {
    if (geo && !force) return geo;
    var g = measure();
    // Keyed on layout offsets, which ignore the reveal's transforms.
    var rl = relayNode.parentNode;
    var key = [g.w, g.h, rl.offsetLeft, rl.offsetTop, devs.phone.el.offsetLeft, devs.phone.el.offsetTop,
      devs.phone.el.offsetHeight, devs.tablet.el.offsetLeft, devs.tablet.el.offsetTop, devs.tablet.el.offsetHeight].join(',');
    if (key !== geoKey || !geo) {
      geoKey = key; geo = g; drawGuides(g);
      stage.classList.toggle('is-arch', g.arch);
    }
    return geo;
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
  function bump() {
    if (!pulse.animate) return;
    pulse.animate([{ opacity: .9, transform: 'scale(.92)' }, { opacity: 0, transform: 'scale(2.2)' }],
      { duration: 1100, easing: 'cubic-bezier(.2,.8,.2,1)' });
    core.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.09)' }, { transform: 'scale(1)' }],
      { duration: 520, easing: 'cubic-bezier(.3,1.5,.5,1)' });
  }

  // ── Packets ──
  // Timeline, ms: a beat on the row (it flashes: the change happened
  // there), the flight to the relay, a rest inside it, the flight out. The
  // dot is only drawn in the open air: it fades in once it is clear of the
  // sender and is gone over the last stretch before the receiver, whose
  // row (or streak chip) then flashes and takes the change.
  var HOLD = 300, HOLD_ARCH = 300, F1 = 1700, REST = 640, F2 = 1700;
  var FADE = .15;                 // the last 15% of the lane before the receiver
  var NTRAIL = 4;
  var packets = [];
  var uid = 0;
  // One ciphertext tag in the air at a time: the first dot to leave a
  // device while no other tag is showing carries it for its whole flight.
  var tagOwner = null;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  // When (ms since launch) the dot reaches lane position tt: posT inverted.
  function timeAt(p, tt) {
    if (tt <= p.tRelay) return p.hold + Math.acos(clamp(1 - 2 * tt / p.tRelay, -1, 1)) / Math.PI * F1;
    return p.hold + F1 + REST + Math.acos(clamp(1 - 2 * (tt - p.tRelay) / (1 - p.tRelay), -1, 1)) / Math.PI * F2;
  }

  function launch(ev, now) {
    var g = geo || ensureGeo();
    var from = devs[ev.from], to = devs[ev.from === 'phone' ? 'tablet' : 'phone'];
    var i = ev.set;
    var ln = lane(g, ev.from, i, !!ev.streak);
    var lut = ln.lut;
    var s = SETS[i];
    var color = ev.streak ? 'var(--streak, #FF8A00)' : 'var(--cat-' + s.c + ')';
    var hx = bytes(24);
    // The tag in the air: three bytes of the ciphertext, never words.
    var tagTxt = hx.slice(0, 3).join(' ');

    // The lit lane, in two halves (sender → relay, relay → receiver), each
    // its own small composited svg so it fades without repainting the base
    // lanes: a soft wide underlay plus the bright dotted lane, coloured
    // set → cipher teal → set (the streak stays teal). A half is only lit
    // while the dot is on it.
    var id = 'syg' + (++uid);
    var S0 = at(lut, 0), E0 = at(lut, 1);
    // On the arch the lane's ends sit on the devices' tops, so the whole
    // visible lane is ciphertext: all teal.
    var c0 = g.arch || ev.streak ? TEAL : resolve(color);
    var defs = '<defs><linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="' + f(S0[0]) + '" y1="' + f(S0[1]) +
      '" x2="' + f(E0[0] + .01) + '" y2="' + f(E0[1] + .01) + '"><stop offset="0" stop-color="' + c0 +
      '"/><stop offset=".12" stop-color="' + TEAL + '"/><stop offset=".88" stop-color="' + TEAL + '"/><stop offset="1" stop-color="' + c0 + '"/></linearGradient></defs>';
    var halves = [ln.dA, ln.dB].map(function (d, h) {
      var lit = document.createElementNS(NS, 'svg');
      lit.setAttribute('class', 'sync__lit');
      lit.setAttribute('aria-hidden', 'true');
      lit.setAttribute('focusable', 'false');
      lit.setAttribute('viewBox', '0 0 ' + g.w + ' ' + g.h);
      // Each svg has its own copy of the gradient (ids stay unique).
      lit.innerHTML = defs.replace('id="' + id + '"', 'id="' + id + h + '"') +
        '<path class="glow" d="' + d + '" stroke="url(#' + id + h + ')"/><path class="lit" d="' + d + '" stroke="url(#' + id + h + ')"/>';
      svg.parentNode.insertBefore(lit, ports);
      return lit;
    });

    // Outside the devices the change is already locked: a teal dot with a
    // lock, and (for one dot at a time) a tag of its bytes.
    var el = document.createElement('div');
    el.className = 'sp is-dot is-lock' + (ev.streak ? ' sp--streak' : '');
    el.style.setProperty('--c', color);
    el.style.opacity = '0';
    el.innerHTML = '<span class="sp__in"><span class="sp__ring"></span><span class="sp__dot"><span class="sym sp__lock">lock</span>' +
      '<b class="sp__lbl"></b></span>' +
      '<span class="sp__seal"><span class="sp__txt"></span></span></span>';
    var txt = el.querySelector('.sp__txt');
    txt.style.width = tagTxt.length + 'ch';
    txt.textContent = tagTxt;
    var trails = [];
    for (var k = 0; k < NTRAIL; k++) {
      var tr = document.createElement('i');
      tr.className = 'sp__trail is-ciph';
      layer.appendChild(tr);
      trails.push(tr);
    }
    layer.appendChild(el);
    hideSyms(el);

    // The change happens on the sending device first.
    if (ev.streak) {
      setStreak(from, ev.streak);
    } else {
      var row = from.rows[i];
      applyChange(row, ev);
      paintRow(row);
      row.li.classList.remove('is-from');
      row.fromT = 0;
      retrigger(row.li, 'is-send');
    }
    from.sending++; paintState(from);

    var entry = {
      set: i, streak: ev.streak, from: ev.from, hex: hx.join(' '), st: 'enc',
      text: ev.streak ? 'Now ' + ev.streak + ' days' : ev.kind === 'add' ? ev.n + ' words added' :
        ev.kind === 'review' ? ev.n + ' words reviewed' : ev.n + ' words learned'
    };
    var p = {
      ev: ev, el: el, trails: trails, trailVis: [], laneA: halves[0], laneB: halves[1],
      from: from, to: to, i: i, lut: lut, color: color, entry: entry,
      tRelay: ln.tRelay, t0: now,
      cIn: ln.cIn, cOut: ln.cOut, nIn: ln.nIn, nOut: ln.nOut, tCore: ln.tCore, tCoreOut: ln.tCoreOut,
      hold: g.arch ? HOLD_ARCH : HOLD,
      eOut: ln.eOut,
      // Drawn only between these: fully clear of the sender (fading in over
      // 4% of the lane), and gone a sample before the receiver's margin.
      vOut: ln.vOut,
      tF1: Math.max(ln.vIn - 1 / lut.N, ln.tCoreOut + .06),
      // The tag's box (it sits centred above the dot), for the clearance test.
      tagW: tagTxt.length * (g.arch ? 5.4 : 6.3) + (g.arch ? 10 : 14), tagH: g.arch ? 15 : 19, tagUp: g.arch ? 12 : 14,
      stage: 0, lastT: 0, vis: 0, tag: false,
      arch: g.arch
    };
    p.tF0 = Math.min(p.tF1 - .03, Math.max(p.tF1 - FADE, p.tCoreOut + .02));
    p.end = timeAt(p, p.tF1);
    packets.push(p);
    return p;
  }
  function applyChange(r, ev) {
    if (ev.kind === 'review') return;          // progress synced, no new numbers
    if (ev.kind === 'add') r.total += ev.n;
    else r.known = Math.min(r.total, r.known + ev.n);
  }
  function setStreak(d, n) {
    for (var k = 0; k < d.streaks.length; k++) d.streaks[k].textContent = n;
    for (k = 0; k < d.streakBoxes.length; k++) retrigger(d.streakBoxes[k], 'is-hit');
  }

  // Path position at time e since launch.
  function posT(p, e) {
    if (e < p.hold) return 0;
    e -= p.hold;
    if (e < F1) return p.tRelay * ease(e / F1);
    e -= F1;
    if (e < REST) return p.tRelay;
    e -= REST;
    if (e < F2) return p.tRelay + (1 - p.tRelay) * ease(e / F2);
    return 1;
  }
  // How much of a dot at lane position t may show: nothing on or near a
  // device, full in the open air.
  function visAt(p, t) {
    return Math.min(clamp01((t - p.vOut) / .04), clamp01((p.tF1 - t) / (p.tF1 - p.tF0)));
  }
  // Is a tag centred above (x, y) clear of both devices?
  function tagClear(p, x, y) {
    var g = geo, m = 6;
    var l = x - p.tagW / 2, r = x + p.tagW / 2, b = y - p.tagUp, t = b - p.tagH;
    return ['phone', 'tablet'].every(function (k) {
      var d = g[k];
      return r < d.l - m || l > d.r + m || b < d.t - m || t > d.b + m;
    });
  }

  function place(p, t, e) {
    var pt = at(p.lut, t);
    p.el.style.transform = 'translate3d(' + pt[0].toFixed(1) + 'px,' + pt[1].toFixed(1) + 'px,0)';
    var v = visAt(p, t);
    if (Math.abs(v - p.vis) > .01 || (v === 0) !== (p.vis === 0)) { p.vis = v; p.el.style.opacity = v.toFixed(2); }
    var moving = e > p.hold && !(e > p.hold + F1 && e < p.hold + F1 + REST) && !p.inCore;
    for (var k = 0; k < p.trails.length; k++) {
      var tt = posT(p, e - (k + 1) * 40);
      var vis = moving && tt > .005 ? (1 - k / p.trails.length) * .6 * visAt(p, tt) : 0;
      // An invisible trail that already is invisible costs nothing.
      if (vis === 0 && p.trailVis[k] === 0) continue;
      var q = at(p.lut, tt);
      p.trails[k].style.transform = 'translate3d(' + q[0].toFixed(1) + 'px,' + q[1].toFixed(1) + 'px,0) scale(' + (1 - k * .15).toFixed(2) + ')';
      p.trails[k].style.opacity = vis.toFixed(2);
      p.trailVis[k] = vis;
    }
    return pt;
  }

  function step(p, now) {
    var e = now - p.t0;
    var t = posT(p, e);
    p.lastT = t;
    if (p.stage === 0) p.stage = 1;
    // 2 · off the sender's edge: locked, the sender's half of the lane
    // lights up, and the log says so
    if (p.stage === 1 && e >= p.hold && t >= p.eOut - .003) {
      p.stage = 2;
      p.laneA.classList.add('on');
      pushFeed(p.entry);
      if (!tagOwner) tagOwner = p;
    }
    // 4 · sinks into the relay at the core's rim (never drawn inside it);
    // the core shows its bytes and nothing else. From here the change is
    // the receiver's to fetch.
    if (p.stage === 2 && e >= p.hold && t >= p.tCore - .003) {
      p.stage = 4;
      p.el.classList.add('is-rest');
      p.laneA.classList.remove('on');
      bump();
      setHex([bytes(4).join(' '), p.entry.hex.split(' ').slice(0, 4).join(' '), bytes(4).join(' ')]);
      retrigger(hexEl, 'is-new');
      setStatus(p.entry, 'relay');
      p.from.sending = Math.max(0, p.from.sending - 1); paintState(p.from);
      p.to.receiving++; paintState(p.to);
    }
    // 5 · back out, still locked, on its way to the other device; the
    // receiver's half of the lane lights up.
    if (p.stage === 4 && e >= p.hold + F1 + REST) { p.stage = 5; p.laneB.classList.add('on'); }
    if (p.stage === 5 && p.el.classList.contains('is-rest') && t > p.tCoreOut) p.el.classList.remove('is-rest');
    // Near the core the dot shrinks a little and the tag is folded away.
    var inCore = p.stage >= 2 && p.stage < 6 && t > p.cIn && t < p.cOut;
    if (inCore !== !!p.inCore) { p.inCore = inCore; p.el.classList.toggle('is-in', inCore); }
    var near = p.stage >= 2 && p.stage < 6 && t > p.nIn && t < p.nOut;
    if (near !== !!p.near) { p.near = near; p.el.classList.toggle('is-near', near); }
    var pt = place(p, t, e);
    // The tag shows only while its dot is fully drawn, out of the core and
    // with the whole tag clear of both devices (it hides instantly).
    var tag = tagOwner === p && p.stage >= 2 && p.stage < 6 && !inCore && p.vis > .98 && tagClear(p, pt[0], pt[1]);
    if (tag !== p.tag) { p.tag = tag; p.el.classList.toggle('is-seal', tag); }
    // 6 · gone before the receiver's edge: the row (or the streak chip)
    // flashes and takes the change. The trail catches up, then it retires.
    if (p.stage === 5 && t >= p.tF1 - .001) {
      p.stage = 6;
      if (tagOwner === p) tagOwner = null;
      if (!p.arrived) arrive(p, now);
      p.gone = e + (NTRAIL + 1) * 40;
    }
    return !(p.stage === 6 && e >= p.gone);
  }

  // The log, the device chip and the row all change in this one frame. The
  // receiver applies the same change (never a copy of the sender's row), so
  // each device only ever moves forward and both end on the same numbers.
  function arrive(p, now) {
    p.arrived = true;
    if (p.ev.streak) {
      setStreak(p.to, p.ev.streak);
    } else {
      var row = p.to.rows[p.i];
      applyChange(row, p.ev);
      paintRow(row);
      row.li.classList.add('is-from');
      row.fromT = now;
      retrigger(row.li, 'is-hit');
      if (row.tile.animate && !calm) {
        row.tile.animate([{ transform: 'scale(1.12)' }, { transform: 'scale(1)' }],
          { duration: 300, easing: 'cubic-bezier(.3,1.5,.5,1)' });
      }
    }
    p.to.receiving = Math.max(0, p.to.receiving - 1); paintState(p.to);
    if (p.entry.st !== 'done') setStatus(p.entry, 'done');
    p.laneB.classList.remove('on');
  }
  function retire(p) {
    if (tagOwner === p) tagOwner = null;
    p.el.remove();
    p.trails.forEach(function (t) { t.remove(); });
    [p.laneA, p.laneB].forEach(function (lit) {
      lit.classList.remove('on');
      setTimeout(function () { lit.remove(); }, 700);
    });
  }

  // ── The script: alternating devices, every set in turn ──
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
  var rebase = {};             // sets that have grown enough to quietly reset
  // A set with a change already in the air waits its turn: its next change
  // goes once the last one has landed, so no device is ever overwritten.
  function busy(ev) { return !ev.streak && packets.some(function (p) { return p.i === ev.set && !p.ev.streak; }); }
  function nextEvent() {
    var ev = null, n;
    for (n = 0; n < queued.length && !ev; n++) if (!busy(queued[n])) ev = queued.splice(n, 1)[0];
    for (n = 0; n < SCRIPT.length && !ev; n++) {
      var c = SCRIPT[cursor++ % SCRIPT.length];
      if (c.streak && cursor > SCRIPT.length) c = { from: c.from, set: c.set, kind: 'study', n: 2 };   // the streak goes up once
      if (!busy(c)) ev = c;
    }
    if (!ev) return null;
    if (!ev.streak) {
      var r = devs[ev.from].rows[ev.set];
      // Keep every set in a band (about 45–90 % known): a set that is
      // nearly done gets new words instead of more study.
      if (r.known / r.total > .85) ev = { from: ev.from, set: ev.set, kind: 'add', n: 4 + ((Math.random() * 3) | 0) };
      // A set that has already grown by a dozen words gets no more: it is
      // reviewed instead (its numbers hold; only the row shows the sync).
      if (ev.kind === 'add' && r.total + ev.n > SETS[ev.set].total + 12) {
        ev = { from: ev.from, set: ev.set, kind: 'review', n: 6 + ((Math.random() * 5) | 0) };
        rebase[ev.set] = 1;
      }
    }
    return ev;
  }
  // Once both devices agree on a grown set and nothing for it is in flight,
  // it slips back to where it started. This only ever happens while the
  // stage is off screen (or the tab hidden), and without the bar's
  // transition, so nobody sees progress go backwards.
  function tryRebase() {
    for (var i in rebase) {
      var a = devs.phone.rows[i], b = devs.tablet.rows[i];
      if (a.known !== b.known || a.total !== b.total) continue;
      if (packets.some(function (p) { return p.i == i && !p.ev.streak; })) continue;
      delete rebase[i];
      [a, b].forEach(function (r) {
        r.known = SETS[i].known; r.total = SETS[i].total;
        paintRow(r);
      });
      return true;
    }
    return false;
  }
  function rebaseAll() {
    var any = false;
    while (tryRebase()) any = true;
    if (!any) return;
    stage.classList.add('no-tx');
    void stage.offsetWidth;          // off screen: apply the reset with no transition
    stage.classList.remove('no-tx');
  }

  var countEl = linkedEl;
  function setLinked(n) { countEl.textContent = n + ' of 5 devices linked'; }

  // ── The pairing prelude (first view only) ──
  stage.classList.add('is-pairing');
  devs.phone.linking = devs.tablet.linking = true;
  paintState(devs.phone); paintState(devs.tablet);
  setLinked(1);
  var waiting = { sys: 1, ico: 'link', name: 'Waiting for a device…', sub: 'Phone <i>·</i> Sync is on', st: 'link' };
  // The log always keeps its rows' height: empty slots show nothing.
  feed = [waiting, { skel: 1 }, { skel: 1 }].slice(0, slots());
  renderFeed();

  var codeEl = stage.querySelector('[data-code]');
  var codeDigits = codeEl.querySelectorAll('b');
  var boxesEl = stage.querySelector('[data-boxes]');
  var boxes = boxesEl.querySelectorAll('i');
  var CODE = '482913';
  var intro = null;           // { t0, chip, A, B, C, qOut, qIn, phase }
  var typeArc = null;
  // The code leaves the phone as one chip, hops over (wide) or under
  // (narrow) the relay, and is gone before the tablet's edge; the six
  // boxes then fill in one after another, each with a small bump.
  var DIG0 = 420, FLY = 1150, BOXGAP = 80;
  var LINKED = DIG0 + FLY + 5 * BOXGAP + 260;         // the sixth box is in (at the latest)
  var OPEN = LINKED + 1250, INTRO_END = OPEN + 650;
  var fontsReady = !(document.fonts && document.fonts.ready);

  function qpt(a, u) {
    var v = 1 - u;
    return [v * v * a.A.x + 2 * v * u * a.C.x + u * u * a.B.x, v * v * a.A.y + 2 * v * u * a.C.y + u * u * a.B.y];
  }
  // The code's hop: from the phone's code to the tablet's boxes, over the
  // relay (wide) or in a low arc under it (narrow), never through it.
  function codeArc(g, size) {
    var a = g.rel(codeEl.getBoundingClientRect());
    var b = g.rel(boxesEl.getBoundingClientRect());
    var A = { x: (a.l + a.r) / 2, y: (a.t + a.b) / 2 }, B = { x: (b.l + b.r) / 2, y: (b.t + b.b) / 2 };
    var midY = (A.y + B.y) / 2;
    var peak;
    if (g.arch) {
      var devTop = Math.min(g.phone.t, g.tablet.t);
      peak = Math.min(Math.max(g.R.y + g.nodeR + 14, Math.min(A.y, B.y) - 60), devTop - 22);
    } else {
      peak = Math.max(24, Math.min(g.R.y - g.nodeR - 34, Math.min(A.y, B.y) - 70));
    }
    var arc = { A: A, B: B, C: { x: (A.x + B.x) / 2, y: 2 * peak - midY } };
    // Where the chip (its whole body) is clear of the phone, and where it
    // would first touch the tablet: it is only drawn in between.
    // (size: the chip's own half width and height, plus 4px of air)
    var hw = size[0] / 2 + 4, hh = size[1] / 2 + 4;
    function hits(pt) {
      return ['phone', 'tablet'].some(function (k) {
        var r = g[k];
        return pt[0] + hw > r.l && pt[0] - hw < r.r && pt[1] + hh > r.t && pt[1] - hh < r.b;
      });
    }
    var N = 80, qOut = -1, qIn = -1, n;
    for (n = 0; n <= N; n++) {
      var hit = hits(qpt(arc, n / N));
      if (qOut < 0) { if (!hit) qOut = n / N; }
      else if (hit) { qIn = (n - 1) / N; break; }
    }
    // No real stretch of open air (narrow screens, where the devices sit
    // side by side under the relay): the chip is not drawn at all and the
    // boxes simply fill in, as if typed.
    arc.none = qOut < 0 || qIn < 0 || qIn - qOut < .08;
    if (arc.none) { qOut = .4; qIn = .6; }
    arc.qOut = qOut; arc.qIn = qIn;
    // The chip only travels that open-air stretch, at about the same speed
    // whatever its length.
    var len = 0, prev = qpt(arc, qOut);
    for (n = 1; n <= 20; n++) {
      var cur = qpt(arc, qOut + (arc.qIn - qOut) * n / 20);
      len += Math.hypot(cur[0] - prev[0], cur[1] - prev[1]); prev = cur;
    }
    arc.dur = clamp(len * 2.4, 520, 1150);
    return arc;
  }
  function arcPath(a) {
    return 'M' + f(a.A.x) + ' ' + f(a.A.y) + 'Q' + f(a.C.x) + ' ' + f(a.C.y) + ' ' + f(a.B.x) + ' ' + f(a.B.y);
  }
  function startIntro(now) {
    var g = ensureGeo();
    var chip = document.createElement('span');
    chip.className = 'sd';
    chip.textContent = CODE.slice(0, 3) + ' ' + CODE.slice(3);
    chip.style.opacity = 0;
    layer.appendChild(chip);
    var size = [chip.offsetWidth, chip.offsetHeight];
    intro = { t0: now, chip: chip, size: size, arc: codeArc(g, size), phase: 0, fill: 0 };
    typeArc = document.createElementNS(NS, 'path');
    typeArc.setAttribute('class', 'type');
    typeArc.setAttribute('d', arcPath(intro.arc));
    svg.appendChild(typeArc);
    requestAnimationFrame(function () { typeArc.classList.add('on'); });
  }
  // The layout moved mid-prelude: re-aim the chip, keep its timing.
  function reaimIntro(g) {
    intro.arc = codeArc(g, intro.size);
    if (typeArc) typeArc.setAttribute('d', arcPath(intro.arc));
  }
  function stepIntro(now) {
    var e = now - intro.t0;
    var a = intro.arc;
    if (intro.chip) {
      var q = e - DIG0;
      if (q >= 0 && !intro.sent) {
        intro.sent = true;
        for (var c = 0; c < codeDigits.length; c++) codeDigits[c].classList.add('is-sent');
      }
      // It fades in clear of the phone and is gone before the tablet: from
      // there the boxes take over.
      if (q >= 0) {
        var u = clamp01(q / a.dur);
        var pt = qpt(a, a.qOut + (a.qIn - a.qOut) * ease(u));
        var o = a.none ? 0 : Math.min(clamp01(u / .15), clamp01((1 - u) / FADE));
        intro.chip.style.transform = 'translate3d(' + pt[0].toFixed(1) + 'px,' + pt[1].toFixed(1) + 'px,0) translate(-50%,-50%)';
        intro.chip.style.opacity = o.toFixed(2);
        if (u >= 1) { intro.chip.remove(); intro.chip = null; intro.landed = e; }
      }
    }
    // The boxes fill in one by one, each with a bump.
    if (intro.landed !== undefined) {
      while (intro.fill < 6 && e >= intro.landed + intro.fill * BOXGAP) {
        boxes[intro.fill].textContent = CODE[intro.fill];
        boxes[intro.fill].classList.add('on');
        intro.fill++;
      }
    }
    // The sixth box is in: now the encrypted link is set up.
    if (intro.phase === 0 && intro.fill === 6 && e >= intro.landed + 5 * BOXGAP + 260) {
      intro.phase = 1;
      intro.linkedAt = e;
      stage.classList.add('is-linked');
      devs.phone.pairS.textContent = 'Linked to your tablet';
      devs.tablet.pairS.innerHTML = '<span class="sym" aria-hidden="true" translate="no">check_circle</span>Linked · 2 of 5 devices';
      bump();
      svg.classList.add('is-link');
      if (typeArc) typeArc.classList.remove('on');
      // The waiting row becomes what it was, and the link goes on top.
      waiting.name = 'Sync turned on'; waiting.ico = 'sync'; waiting.sub = 'Phone <i>·</i> 1 of 5 devices'; waiting.st = 'on';
      var old = waiting.el;
      feedEl.replaceChild(makeRow(waiting), old);
      pushFeed({ sys: 1, ico: 'link', name: 'Tablet linked', sub: '2 of 5 devices <i>·</i> one-time code', hex: bytes(24).join(' '), st: 'linked' });
      setLinked(2);
    }
    if (intro.phase === 1 && e >= intro.linkedAt + (OPEN - LINKED)) {
      intro.phase = 2;
      stage.classList.remove('is-pairing');
      devs.phone.linking = devs.tablet.linking = false;
      paintState(devs.phone); paintState(devs.tablet);
    }
    if (intro.phase === 2 && e >= intro.linkedAt + (INTRO_END - LINKED)) {
      intro.phase = 3;
      intro.done = true;
      nextAt = now + 200;
      if (typeArc) { typeArc.remove(); typeArc = null; }
    }
  }

  // ── The loop ──
  var running = false, raf = 0;
  var nextAt = 0, pausedAt = 0, lastSheen = 0, idleSince = 0;
  // Wide: a set leaves every 1.5–2.3 s, so two or three are in the air at
  // once (a dot lives about 5.6 s); both gaps are well over the relay's
  // rest plus the tag's fold, so two tags never share the core.
  var GAPS = [850, 1250, 1000], gapI = 0, burst = 0, REST_ALL = 1600;
  var heldAnims = [];
  var resized = false;

  function tick(now) {
    raf = 0;
    if (!running) return;
    // All layout reads happen here, before anything is written this frame.
    if (resized) {
      resized = false;
      var before = geoKey;
      ensureGeo(true);
      if (before && before !== geoKey) {
        if (intro && !intro.done) reaimIntro(geo);
        // Paths in flight are stale: land them and carry on.
        if (packets.length) {
          packets.forEach(function (p) {
            if (!p.arrived) arrive(p, now);
            retire(p);
          });
          packets = [];
          devs.phone.sending = devs.tablet.sending = devs.phone.receiving = devs.tablet.receiving = 0;
          paintState(devs.phone); paintState(devs.tablet);
        }
      }
    }
    if (!intro) {
      if (!fontsReady) { raf = requestAnimationFrame(tick); return; }
      startIntro(now);
    }
    if (!intro.done) stepIntro(now);
    else {
      if (!nextAt) nextAt = now + 300;
      // Narrow screens: the two arch lanes only meet at the relay, so the
      // next set may leave once the last one is on its way out of it.
      var free = geo && geo.arch ? packets.every(function (p) { return p.stage >= 5; }) && packets.length < 2 : packets.length < 5;
      if (now >= nextAt && free) {
        var ev = nextEvent();
        // On the arch both lanes end either side of a device's top centre,
        // so a device never sends while a change is still coming down
        // onto it (the two tags would stack there).
        if (ev && geo && geo.arch && packets.some(function (p) { return p.to.key === ev.from && !p.arrived; })) {
          queued.unshift(ev);
          ev = null;
          nextAt = now + 200;
        } else if (ev) {
          launch(ev, now);
          // Phrased in fours: after every fourth change the stage waits for
          // everything to land, then rests briefly with both devices in step.
          nextAt = ++burst % 6 === 0 ? Infinity : now + GAPS[gapI++ % GAPS.length];
        } else if (nextAt <= now) nextAt = now + 300;
      }
    }
    packets = packets.filter(function (p) {
      var keep = step(p, now);
      if (!keep) retire(p);
      return keep;
    });
    if (intro.done && nextAt === Infinity && !packets.length) {
      nextAt = now + REST_ALL;
      pushFeed({ sys: 1, ico: 'check_circle', name: 'All devices in step', sub: '2 of 5 devices', st: 'step' });
    }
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
        packets.forEach(function (p) { p.t0 += dt; });
        devs.phone.rows.concat(devs.tablet.rows).forEach(function (r) { if (r.fromT) r.fromT += dt; });
        if (nextAt) nextAt += dt;
        if (intro && intro.t0) intro.t0 += dt;
        if (idleSince) idleSince += dt;
        if (lastSheen) lastSheen += dt;
      }
      heldAnims.forEach(function (a) { if (a.playState === 'paused') a.play(); });
      heldAnims = [];
      if (!raf) raf = requestAnimationFrame(tick);
    } else {
      pausedAt = now;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      // The WAAPI one-shots (snap rings, relay bump, log slides) hold too;
      // CSS animations are already held by .is-paused.
      if (stage.getAnimations) {
        heldAnims = stage.getAnimations({ subtree: true }).filter(function (a) {
          return a.playState === 'running' && !(window.CSSAnimation && a instanceof window.CSSAnimation);
        });
        heldAnims.forEach(function (a) { a.pause(); });
      }
      // Grown sets slip back to their starting numbers only now, unseen
      // (never under a reader who just pressed pause).
      if (intro && intro.done && (!onScreen || document.hidden)) rebaseAll();
    }
  }
  var onScreen = false, seenEnough = false, userPaused = false;
  function update() { setRunning(onScreen && seenEnough && !document.hidden && !userPaused); }

  // A real pause control (WCAG 2.2.2): the stage would otherwise move for
  // as long as it is on screen. It holds everything, CSS loops included.
  // The label stays "Pause animation" and aria-pressed says whether it is
  // held, the usual toggle-button pattern.
  var pp = document.createElement('button');
  pp.type = 'button';
  pp.className = 'sync__pp';
  pp.setAttribute('aria-pressed', 'false');
  pp.setAttribute('aria-label', 'Pause animation');
  pp.title = 'Pause animation';
  pp.innerHTML = '<span class="sync__pp-c"><span class="sym" aria-hidden="true" translate="no">pause</span></span>';
  stage.appendChild(pp);
  var ppIco = pp.querySelector('.sym');
  pp.addEventListener('click', function () {
    userPaused = !userPaused;
    pp.setAttribute('aria-pressed', String(userPaused));
    pp.title = userPaused ? 'Play animation' : 'Pause animation';
    ppIco.textContent = userPaused ? 'play_arrow' : 'pause';
    stage.classList.toggle('is-held', userPaused);
    update();
  });

  // Tap a set on either device and it goes next (a pointer nicety; the
  // devices are decoration, so this is not in the tab order).
  stage.addEventListener('click', function (e) {
    var li = e.target.closest && e.target.closest('.sync__row');
    if (!li || !running || !intro || !intro.done) return;
    var dev = li.closest('[data-dev]').getAttribute('data-dev');
    var i = Array.prototype.indexOf.call(li.parentNode.children, li);
    queued.push({ from: dev, set: i, kind: 'study', n: 2 });
    if (queued.length > 2) queued.shift();
    nextAt = Math.min(nextAt, performance.now());
  });

  // The loop runs whenever any of the stage is on screen. The prelude waits
  // until the phone (which shows the code) or the log is properly in view,
  // clear of the sticky install dock at the bottom of a phone screen.
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) {
      onScreen = es[es.length - 1].isIntersecting;
      update();
    }, { threshold: [0] }).observe(stage);
    new IntersectionObserver(function (es) {
      var en = es[es.length - 1];
      if (en.intersectionRatio >= .8 ||
          (en.isIntersecting && en.intersectionRect.height >= (window.innerHeight - 110) * .8)) seenEnough = true;
      update();
    }, { rootMargin: '0px 0px -110px 0px', threshold: [0, .5, .8] }).observe(devs.phone.el);
    // A reader who lands lower down, on the log, starts it too.
    new IntersectionObserver(function (es) {
      if (es[es.length - 1].intersectionRatio >= .5) { seenEnough = true; update(); }
    }, { rootMargin: '0px 0px -110px 0px', threshold: [0, .5] }).observe(stage.querySelector('.sync__log'));
  } else { onScreen = seenEnough = true; }
  // Build the geometry (measure once, sample every lane) in an idle moment
  // while the stage is still a screen or so away, so the first visible
  // frame only has to draw. The animation itself starts on the real
  // intersection above.
  if ('IntersectionObserver' in window) {
    var pre = new IntersectionObserver(function (es) {
      if (!es[es.length - 1].isIntersecting) return;
      pre.disconnect();
      var idle = window.requestIdleCallback || function (cb) { return setTimeout(cb, 1); };
      idle(function () {
        if (running) return;
        var g = ensureGeo(true);
        ['phone', 'tablet'].forEach(function (k) { lane(g, k, 0, true); });
      }, { timeout: 800 });
    }, { rootMargin: '100% 0px' });
    pre.observe(stage);
  }
  document.addEventListener('visibilitychange', update);
  if ('ResizeObserver' in window) new ResizeObserver(function () { resized = true; }).observe(stage);
  else window.addEventListener('resize', function () { resized = true; });
  if (!fontsReady) document.fonts.ready.then(function () { fontsReady = true; resized = true; });
  stage.classList.add('is-paused');
  update();
})();
