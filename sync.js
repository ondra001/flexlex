/* FlexLex — #sync stage (2026-11-28). Pairs with sync.css.
 *
 * First view: the phone shows a one-time code and you "type" its six digits
 * into the tablet's boxes (they hop over the relay, never through it) — the
 * two are linked. Then the loop: one device changes a set (you studied it,
 * added words), a dot leaves that row carrying a readable tag ("Voyage +2")
 * that is scrambled into bytes while it is still on the device, locked the
 * moment it crosses the bezel, sinks into the relay (which only ever shows
 * its bytes), comes back out, and is unscrambled only once inside the other
 * device, where it drops into the set's tile and the row shows the change.
 * The activity log under the stage tells the same story in words.
 *
 * Every moment is computed from the time since it started, so pausing,
 * resuming and resizing never drift. Layout is read only when the stage
 * resizes (lanes are sampled then and cached), and one-shot effects restart
 * without forcing a reflow. Only transform/opacity are written per frame.
 * The loop stops off-screen and in a hidden tab. prefers-reduced-motion
 * gets one still, fully explained frame.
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
  var hideSyms = function (el) { if (window.FlexLexHideSyms) window.FlexLexHideSyms(el); };

  function rb() { return HEX[(Math.random() * 16) | 0] + HEX[(Math.random() * 16) | 0]; }
  function bytes(n) { var s = []; for (var i = 0; i < n; i++) s.push(rb()); return s; }
  // Centre a string in n characters (the tag keeps one width throughout).
  function padC(t, n) {
    var l = Math.floor((n - t.length) / 2);
    return new Array(l + 1).join(' ') + t + new Array(n - t.length - l + 1).join(' ');
  }
  // A wipe from one text to another, left to right: what has been passed is
  // the target, a short band of hex noise is the scrambling edge, the rest
  // is still the source. q runs 0 → 1; both texts are the same width.
  var BAND = 3;
  function morph(from, to, q) {
    var n = to.length, k = Math.floor(q * (n + BAND)), out = '';
    for (var i = 0; i < n; i++) {
      if (i < k - BAND) out += to[i];
      else if (i < k) out += from[i] === ' ' && to[i] === ' ' ? ' ' : HEX[(Math.random() * 16) | 0];
      else out += from[i];
    }
    return out;
  }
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
      key: k, el: el, rows: rows,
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
    rows.forEach(paintRow);
  });

  function paintRow(r) {
    var p = r.known / r.total;
    r.pct.textContent = Math.round(p * 100) + '%';
    r.words.textContent = r.known + ' of ' + r.total + ' known';
    r.fill.style.setProperty('--p', p.toFixed(3));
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
    d.stateText.textContent = mode === 'link' ? 'Linking…' :
      mode === 'both' ? 'Sending ' + d.sending + ' · Receiving ' + d.receiving :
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

  // ── The activity log: always newest first, clipped to three rows ──
  var feedEl = stage.querySelector('.sync__feed');
  var linkedEl = stage.querySelector('[data-linked]');
  var feed = [];
  var ST = {
    link:  { ico: 'link',         txt: 'Linking' },
    enc:   { ico: 'lock',         txt: 'Encrypted' },
    relay: { ico: 'sync',         txt: 'Relaying' },
    done:  { ico: 'check_circle', txt: 'Synced' }
  };
  function evHtml(e) {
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
      // On phones only the direction shows (the "what" is in the tag).
      sub = '<em class="sync__ev-what">' + e.text + ' <i>·</i> </em>' + NAME[e.from] + ' → ' + NAME[to].toLowerCase();
    }
    // The relay column is only ever bytes: the relay never sees a name.
    // It runs to the column's edge and fades out there.
    var relay = e.hex ? '<span class="sym">lock</span><code>' + e.hex + '</code>' : '<code class="is-none">nothing to relay</code>';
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
  // The new row slides down from above, inside the list's clip (so it never
  // crosses the header rule); the oldest slides out of the bottom of the
  // clip and is only removed once it has gone.
  function pushFeed(e) {
    var li = makeRow(e);
    feedEl.insertBefore(li, feedEl.firstChild);
    feed.unshift(e);
    var kids = feedEl.children;
    if (li.animate) {
      for (var i = 0; i < kids.length; i++) {
        kids[i].animate(i === 0 ?
          [{ transform: 'translateY(-100%)', opacity: 0 }, { transform: 'none', opacity: 1 }] :
          [{ transform: 'translateY(-100%)' }, { transform: 'none' }],
          { duration: 560, easing: 'cubic-bezier(.2,.8,.2,1)' });
      }
    }
    while (feed.length > 3) {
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
  var probe = document.createElementNS(NS, 'path');

  function measure() {
    var sr = stage.getBoundingClientRect();
    // The reveal scales the stage a hair; undo it so positions are layout px.
    var k = stage.offsetWidth ? sr.width / stage.offsetWidth : 1;
    function rel(r) {
      return { l: (r.left - sr.left) / k, t: (r.top - sr.top) / k, r: (r.right - sr.left) / k, b: (r.bottom - sr.top) / k };
    }
    var g = { w: stage.offsetWidth, h: stage.offsetHeight, rows: {}, tiles: {}, streak: {}, rel: rel, lanes: {} };
    var nr = rel(relayNode.getBoundingClientRect());
    g.R = { x: (nr.l + nr.r) / 2, y: (nr.t + nr.b) / 2 };
    g.nodeR = (nr.r - nr.l) / 2;
    g.coreR = core.offsetWidth / 2;
    ['phone', 'tablet'].forEach(function (k2) {
      g[k2] = rel(devs[k2].el.getBoundingClientRect());
      g.rows[k2] = devs[k2].rows.map(function (r) { return rel(r.li.getBoundingClientRect()); });
      g.tiles[k2] = devs[k2].rows.map(function (r) { return rel(r.tile.getBoundingClientRect()); });
      var boxes = devs[k2].streakBoxes, box = boxes[0];
      for (var b = 0; b < boxes.length; b++) if (boxes[b].offsetWidth) { box = boxes[b]; break; }
      g.streak[k2] = rel(box.getBoundingClientRect());
    });
    // Narrow screens: the relay sits on top and the devices side by side
    // under it, so the lanes arch up out of one and down into the other.
    g.arch = g.R.y < g.phone.t;
    return g;
  }

  // Where a lane starts/ends on a device, and the direction it leaves in.
  // Set lanes start just inside the row card, so the dot emerges from it.
  function anchor(g, dev, i, outgoing, streak) {
    if (g.arch) {
      var d = g[dev], cx = (d.l + d.r) / 2;
      // The outgoing lane leaves right of centre, the incoming one lands left.
      var side = (dev === 'phone') === outgoing ? 1 : -1;
      return { x: cx + side * 10, y: d.t + 3, dx: 0, dy: -1 };
    }
    if (streak) {
      var s = g.streak[dev];
      // Both flame chips sit by the bezel that faces the relay (the phone's
      // at the end of its app bar, the tablet's at the top of its rail), so
      // the streak docks sideways like a set does, just clear of the number
      // (never on top of the chip it is about to bump).
      return dev === 'phone' ? { x: s.r + 12, y: (s.t + s.b) / 2, dx: 1, dy: 0 } :
        { x: s.l - 8, y: (s.t + s.b) / 2, dx: -1, dy: 0 };
    }
    var r = g.rows[dev][i], y = (r.t + r.b) / 2;
    // Docked at the row's outer edge, clear of its percentage (phone) or
    // its language tile (tablet).
    return dev === 'phone' ? { x: r.r + 4, y: y, dx: 1, dy: 0 } : { x: r.l - 4, y: y, dx: -1, dy: 0 };
  }
  // Narrow screens: where a packet really starts and ends, inside the
  // screen (its row, or the flame chip). The dot hops between this and the
  // lane's end on the device's top edge.
  function home(g, dev, i, streak) {
    var r = streak ? g.streak[dev] : g.rows[dev][i];
    return [(r.l + r.r) / 2, (r.t + r.b) / 2];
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
    return 'M' + f(S.x) + ' ' + f(S.y) +
      'C' + f(S.x + S.dx * k1) + ' ' + f(S.y + S.dy * k1) + ' ' + f(M.x - T.x * k2) + ' ' + f(M.y) + ' ' + f(M.x) + ' ' + f(M.y) +
      'C' + f(M.x + T.x * k3) + ' ' + f(M.y) + ' ' + f(E.x + E.dx * k4) + ' ' + f(E.y + E.dy * k4) + ' ' + f(E.x) + ' ' + f(E.y);
  }

  // ── Path sampling (only when the geometry changes) ──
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
  // One lane, sampled once per layout: its path, its points, where it
  // crosses each bezel and where it passes the relay's centre.
  function lane(g, from, i, streak) {
    var key = from + (g.arch ? '' : streak ? 's' : i);
    if (g.lanes[key]) return g.lanes[key];
    var to = from === 'phone' ? 'tablet' : 'phone';
    var d = lanePath(g, from, i, streak), lut = sample(d);
    var best = 0, bd = 1e9, ringIn = -1, ringOut = -1, rr = g.nodeR * g.nodeR;
    // The tag folds away at the core's edge, so it never covers it; the
    // dot itself sinks a hair later, at the rim, and never draws inside.
    var cIn = -1, cOut = -1, cr = g.coreR + (g.arch ? 8 : 10);
    var kIn = -1, kOut = -1, kr = g.coreR + 4;
    cr *= cr; kr *= kr;
    for (var n = 0; n <= lut.N; n++) {
      var dx = lut.pts[n * 2] - g.R.x, dy = lut.pts[n * 2 + 1] - g.R.y, dd = dx * dx + dy * dy;
      if (dd < bd) { bd = dd; best = n; }
      if (dd < rr) { if (ringIn < 0) ringIn = n; ringOut = n; }
      if (dd < cr) { if (cIn < 0) cIn = n; cOut = n; }
      if (dd < kr) { if (kIn < 0) kIn = n; kOut = n; }
    }
    var tR = best / lut.N;
    var ln = {
      d: d, lut: lut, tRelay: tR,
      eOut: edgeT(lut, g[from], false), eIn: edgeT(lut, g[to], true),
      ringIn: ringIn / lut.N, ringOut: ringOut / lut.N,
      cIn: cIn < 0 ? tR - .02 : cIn / lut.N, cOut: cOut < 0 ? tR + .02 : cOut / lut.N,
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
  // Timeline, ms: a beat on the row (where the tag is scrambled into
  // bytes), the flight to the relay, a rest inside it, the flight out, and
  // the landing (the tag is read back, then the dot drops into the set's
  // tile). Narrow screens hold a little longer on the row, because the dot
  // first hops up to the lane.
  var HOLD = 900, HOLD_ARCH = 1000, F1 = 1700, REST = 640, F2 = 1700;
  var MORPH = 600, UNMORPH = 450, READ = 160, DROP = 340;
  var NTRAIL = 4;
  var packets = [];
  var uid = 0;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  // When (ms since launch) the dot reaches lane position tt: posT inverted.
  function timeAt(p, tt) {
    if (tt <= p.tRelay) return p.hold + Math.acos(clamp(1 - 2 * tt / p.tRelay, -1, 1)) / Math.PI * F1;
    return p.hold + F1 + REST + Math.acos(clamp(1 - 2 * (tt - p.tRelay) / (1 - p.tRelay), -1, 1)) / Math.PI * F2;
  }
  function tileC(g, dev, i) { var r = g.tiles[dev][i]; return [(r.l + r.r) / 2, (r.t + r.b) / 2]; }

  function launch(ev, now) {
    var g = geo || ensureGeo();
    var from = devs[ev.from], to = devs[ev.from === 'phone' ? 'tablet' : 'phone'];
    var i = ev.set;
    var ln = lane(g, ev.from, i, !!ev.streak);
    var lut = ln.lut;
    var s = SETS[i];
    var color = ev.streak ? 'var(--streak, #FF8A00)' : 'var(--cat-' + s.c + ')';
    // The tag says the change in plain words while it is on a device, and
    // is the same width of bytes in the air.
    var label = ev.streak ? 'Streak ' + ev.streak : s.name + ' +' + ev.n;
    var hx = bytes(24);
    var hexL = 3 * Math.ceil(label.length / 3) - 1;
    var wTag = Math.max(label.length, hexL);
    var plain = padC(label, wTag), sealTxt = padC(hx.join(' ').slice(0, hexL), wTag);

    // The lit lane, in its own composited layer so it fades without
    // repainting the base lanes: a soft wide underlay plus the bright
    // dotted lane, coloured set → cipher teal → set (the streak stays teal).
    var id = 'syg' + (++uid);
    var S0 = at(lut, 0), E0 = at(lut, 1);
    // On the arch the lane's ends sit on the devices' tops, so the whole
    // visible lane is ciphertext: all teal.
    var c0 = g.arch || ev.streak ? TEAL : resolve(color);
    var grad = 'url(#' + id + ')';
    var lit = document.createElementNS(NS, 'svg');
    lit.setAttribute('class', 'sync__lit');
    lit.setAttribute('aria-hidden', 'true');
    lit.setAttribute('focusable', 'false');
    lit.setAttribute('viewBox', '0 0 ' + g.w + ' ' + g.h);
    lit.innerHTML = '<defs><linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="' + f(S0[0]) + '" y1="' + f(S0[1]) +
      '" x2="' + f(E0[0] + .01) + '" y2="' + f(E0[1] + .01) + '"><stop offset="0" stop-color="' + c0 +
      '"/><stop offset=".12" stop-color="' + TEAL + '"/><stop offset=".88" stop-color="' + TEAL + '"/><stop offset="1" stop-color="' + c0 + '"/></linearGradient></defs>' +
      '<path class="glow" d="' + ln.d + '" stroke="' + grad + '"/><path class="lit" d="' + ln.d + '" stroke="' + grad + '"/>';
    svg.parentNode.insertBefore(lit, ports);

    var el = document.createElement('div');
    el.className = 'sp' + (ev.streak ? ' sp--streak' : '');
    el.style.setProperty('--c', color);
    // Plaintext is readable: the set's language (or the flame); only while
    // it is locked does the dot show a lock instead.
    el.innerHTML = '<span class="sp__in"><span class="sp__ring"></span><span class="sp__dot"><span class="sym sp__lock">lock</span>' +
      '<b class="sp__lbl">' + (ev.streak ? '<span class="sym">local_fire_department</span>' : s.lang) + '</b></span>' +
      '<span class="sp__seal"><span class="sp__txt"></span></span></span>';
    var txt = el.querySelector('.sp__txt');
    txt.style.width = wTag + 'ch';
    txt.textContent = plain;
    var trails = [];
    for (var k = 0; k < NTRAIL; k++) {
      var tr = document.createElement('i');
      tr.className = 'sp__trail';
      tr.style.setProperty('--c', ev.streak ? TEAL : color);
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
      text: ev.streak ? 'Now ' + ev.streak + ' days' : ev.kind === 'add' ? ev.n + ' words added' : ev.n + ' words learned'
    };
    // On a device the tag leans over its screen (wide layout); in the air,
    // and on the narrow arch, it centres on the dot.
    var lean = function (dev) { return g.arch ? '' : dev === 'phone' ? 'is-tl' : 'is-tr'; };
    var p = {
      ev: ev, el: el, trails: trails, trailVis: [], txt: txt, lane: lit,
      ring: el.querySelector('.sp__ring'),
      from: from, to: to, i: i, plain: plain, sealTxt: sealTxt, lut: lut, color: color, entry: entry,
      leanA: lean(ev.from), leanB: lean(to.key),
      tRelay: ln.tRelay, t0: now,
      cIn: ln.cIn, cOut: ln.cOut, tCore: ln.tCore, tCoreOut: ln.tCoreOut,
      hold: g.arch ? HOLD_ARCH : HOLD,
      // Where the dot starts and ends inside the screen: narrow screens hop
      // between the row and the lane on the device's top edge; on wide
      // ones the tablet's dot leaves from, and lands in, the set's tile
      // (the phone's tile is at the far end of its row, so its dot docks
      // at the row's edge and sinks in there).
      hopA: g.arch ? home(g, ev.from, i, !!ev.streak) : ev.from === 'tablet' && !ev.streak ? tileC(g, 'tablet', i) : null,
      hopB: g.arch ? home(g, to.key, i, !!ev.streak) : to.key === 'tablet' && !ev.streak ? tileC(g, 'tablet', i) : null,
      // Locked the instant it crosses the sender's bezel, unlocked on the
      // receiver's bezel and never before.
      eOut: ln.eOut,
      eIn: Math.max(ln.eIn, ln.tRelay + .06),
      stage: 0, lastScr: 0, lastT: 0,
      // On the narrow arch the lane ends on the device's top edge, outside
      // the screen, so there the tag folds before it reaches the glass and
      // is never read back in the open air.
      arch: g.arch,
      tTagOff: g.arch ? Math.max(Math.max(ln.eIn, ln.tRelay + .06) - 18 / lut.L, ln.cOut) : 2
    };
    p.end = p.hold + F1 + REST + F2;
    // The tag is scrambled while the dot is still on the row, and the last
    // character turns to bytes exactly as it reaches the bezel.
    p.mB = timeAt(p, p.eOut);
    p.mA = Math.max(p.hold * .42, p.mB - MORPH);
    packets.push(p);
    return p;
  }
  function applyChange(r, ev) {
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
  function lerp(a, b, u) { return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; }

  function place(p, t, e) {
    var pt = at(p.lut, t), sc = 1;
    // Out of the tile (or up from the row) onto the lane...
    if (p.hopA && e < p.hold) pt = lerp(p.hopA, pt, ease(clamp01((e - p.hold * .3) / (p.hold * .7))));
    // ...and, at the far end, down into the row it changes.
    else if (p.tFold && e > p.tFold) {
      var u = ease(clamp01((e - p.tFold) / DROP));
      if (p.hopB) pt = lerp(pt, p.hopB, u);
      sc = 1 - .6 * u;
    }
    p.el.style.transform = 'translate3d(' + pt[0].toFixed(1) + 'px,' + pt[1].toFixed(1) + 'px,0)' + (sc < 1 ? ' scale(' + sc.toFixed(3) + ')' : '');
    var moving = e > p.hold && e < p.end && !(e > p.hold + F1 && e < p.hold + F1 + REST) && !p.inCore;
    for (var k = 0; k < p.trails.length; k++) {
      var tt = posT(p, e - (k + 1) * 40);
      var vis = moving && tt > .005 ? (1 - k / p.trails.length) * .6 : 0;
      // An invisible trail that already is invisible costs nothing.
      if (vis === 0 && p.trailVis[k] === 0) continue;
      var q = at(p.lut, tt);
      p.trails[k].style.transform = 'translate3d(' + q[0].toFixed(1) + 'px,' + q[1].toFixed(1) + 'px,0) scale(' + (1 - k * .15).toFixed(2) + ')';
      p.trails[k].style.opacity = vis.toFixed(2);
      p.trailVis[k] = vis;
      if (p.trailTeal !== p.sealed) p.trails[k].classList.toggle('is-ciph', !!p.sealed);
    }
    p.trailTeal = p.sealed;
  }

  function step(p, now) {
    var e = now - p.t0;
    var t = posT(p, e);
    p.lastT = t;
    // 1 · the dot on the row, with the change in plain words above it
    if (p.stage === 0) {
      p.stage = 1;
      p.el.classList.add('is-dot', 'is-seal', 'is-plain');
      if (p.leanA) p.el.classList.add(p.leanA);
    }
    // ...scrambled into bytes, character by character, on the device
    if (p.stage === 1 && e >= p.mA && now - p.lastScr > 40) {
      p.lastScr = now;
      p.txt.textContent = morph(p.plain, p.sealTxt, clamp01((e - p.mA) / (p.mB - p.mA)));
    }
    // 2 · locked on the bezel: from here on it is ciphertext
    if (p.stage === 1 && e >= p.hold && t >= p.eOut - .003) {
      p.stage = 2;
      p.sealed = true;
      p.txt.textContent = p.sealTxt;
      p.el.classList.remove('is-plain');
      if (p.leanA) p.el.classList.remove(p.leanA);
      p.el.classList.add('is-lock');
      snap(p.ring, TEAL);
      p.lane.classList.add('on');
      pushFeed(p.entry);
    }
    // 4 · sinks into the relay at the core's rim (never drawn inside it);
    // the core shows its bytes and nothing else. From here the change is
    // the receiver's to fetch.
    if (p.stage === 2 && e >= p.hold && t >= p.tCore - .003) {
      p.stage = 4;
      p.el.classList.add('is-rest');
      bump();
      setHex([bytes(4).join(' '), p.entry.hex.split(' ').slice(0, 4).join(' '), bytes(4).join(' ')]);
      retrigger(hexEl, 'is-new');
      setStatus(p.entry, 'relay');
      p.from.sending = Math.max(0, p.from.sending - 1); paintState(p.from);
      p.to.receiving++; paintState(p.to);
    }
    // 5 · back out, still locked, on its way to the other device; it only
    // shows again once it is past the core's rim
    if (p.stage === 4 && e >= p.hold + F1 + REST) p.stage = 5;
    if (p.stage === 5 && p.el.classList.contains('is-rest') && t > p.tCoreOut) p.el.classList.remove('is-rest');
    if (p.stage === 5 && t >= p.tTagOff && !p.tagOff) { p.tagOff = true; p.el.classList.remove('is-seal'); }
    // 6 · only on the receiver's bezel is it unlocked, and its tag is read
    // back into words inside the glass
    if (p.stage === 5 && t >= p.eIn - .003) {
      p.stage = 6;
      p.sealed = false;
      p.el.classList.remove('is-lock', 'is-rest');
      p.el.classList.add('is-open');
      snap(p.ring, resolve(p.color));
      p.uA = e;
      if (p.arch) p.tFold = p.end;               // straight down into the row
      else {
        p.el.classList.add('is-plain');
        if (p.leanB) p.el.classList.add(p.leanB);
        p.tFold = Math.max(p.end, e + UNMORPH + READ);
      }
    }
    if (p.stage === 6 && !p.arch && now - p.lastScr > 40) {
      p.lastScr = now;
      p.txt.textContent = morph(p.sealTxt, p.plain, clamp01((e - p.uA) / UNMORPH));
    }
    var inCore = p.stage >= 2 && p.stage < 6 && t > p.cIn && t < p.cOut;
    if (inCore !== !!p.inCore) { p.inCore = inCore; p.el.classList.toggle('is-in', inCore); }
    // 7 · the tag folds and the dot drops into the set's tile (or sinks
    // in by the flame), which takes the change as it is absorbed
    if (p.stage === 6 && e >= p.tFold) {
      p.stage = 7;
      p.txt.textContent = p.plain;
      p.el.classList.remove('is-seal');
    }
    place(p, t, e);
    if (p.stage === 7) {
      var u = clamp01((e - p.tFold) / DROP);
      // A set fades only in the last stretch, as it reaches the tile; the
      // streak is gone before its number bumps.
      var o = p.ev.streak ? 1 - u : 1 - clamp01((u - .6) / .4);
      p.el.style.opacity = o.toFixed(2);
      if (u >= 1) {
        if (!p.arrived) arrive(p, now);
        return false;
      }
    }
    return true;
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
    p.lane.classList.remove('on');
  }
  function retire(p) {
    p.el.remove();
    p.trails.forEach(function (t) { t.remove(); });
    var lit = p.lane;
    lit.classList.remove('on');
    setTimeout(function () { lit.remove(); }, 700);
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
      if (ev.kind === 'add' && r.total + ev.n > SETS[ev.set].total + 12) rebase[ev.set] = 1;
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

  // ── Reduced motion: one still frame that tells the whole story ──
  // One journey, tablet → phone, in three moments: a set just sealed on the
  // way out, one held inside the relay (only its bytes show), one being
  // read back in the phone's doorway.
  if (calm) {
    var still = function () {
      packets.forEach(retire);
      packets = [];
      ensureGeo(true);
      // still() runs again on resize: start every row from its own numbers
      // so no change is counted twice.
      ['phone', 'tablet'].forEach(function (k) {
        devs[k].rows.forEach(function (r, i) {
          r.known = SETS[i].known; r.total = SETS[i].total;
          r.li.classList.remove('is-from', 'is-send', 'is-hit');
          paintRow(r);
        });
      });
      // The same three changes the log lists; launch() applies each one to
      // the tablet (the sender) first.
      var c = launch({ from: 'tablet', set: 0, kind: 'study', n: 3 }, 0);
      var a = launch({ from: 'tablet', set: 3, kind: 'add', n: 6 }, 0);
      var b = launch({ from: 'tablet', set: 2, kind: 'study', n: 2 }, 0);
      // Only Voyage has arrived, so only it matches on the phone.
      applyChange(devs.phone.rows[2], b.ev);
      paintRow(devs.phone.rows[2]);
      [c, a].forEach(function (p) {
        p.sealed = true;
        p.txt.textContent = p.sealTxt;
        p.el.classList.add('is-dot', 'is-lock', 'is-seal');
      });
      [c, a, b].forEach(function (p) { p.lane.classList.add('on'); });
      a.el.classList.add('is-in', 'is-rest');
      // b has just crossed the phone's bezel: unlocked and readable again
      // (its language, FR, and its tag back in words), in its own colour.
      // (On the arch it sits on the phone's top edge, outside the glass, so
      // it shows no tag there.)
      b.el.classList.add('is-dot', 'is-open');
      if (!b.arch) b.el.classList.add('is-seal', 'is-plain', b.leanB);
      place(c, c.eOut + (c.cIn - c.eOut) * .55, c.hold + F1 / 2);
      place(a, a.tRelay, a.hold + F1 + REST / 2);
      place(b, b.eIn + (1 - b.eIn) * .4, b.end - 1);
      [c, a, b].forEach(function (p) { p.trails.forEach(function (tr) { tr.style.opacity = 0; }); });
      setHex([bytes(4).join(' '), a.entry.hex.split(' ').slice(0, 4).join(' '), bytes(4).join(' ')]);
      hexEl.classList.add('is-held');
      feed = [
        { set: 0, text: '3 words learned', from: 'tablet', hex: c.entry.hex, st: 'enc' },
        { set: 3, text: '6 words added', from: 'tablet', hex: a.entry.hex, st: 'relay' },
        { set: 2, text: '2 words learned', from: 'tablet', hex: b.entry.hex, st: 'done' }
      ];
      renderFeed();
      // DE is still the tablet's (outbound); EN, in the relay, is now the
      // phone's to fetch; Voyage has arrived.
      devs.phone.sending = 0; devs.phone.receiving = 1;
      devs.tablet.sending = 1; devs.tablet.receiving = 0;
      devs.phone.mode = devs.tablet.mode = null;
      paintState(devs.phone); paintState(devs.tablet);
      devs.phone.rows[2].li.classList.add('is-from');
      // Nothing moves here, so the caption doesn't say "sped up".
      var capB = stage.querySelector('.sync__cap b');
      if (capB) capB.textContent = 'How fast it really is.';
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
  setLinked(1);
  var waiting = { sys: 1, ico: 'link', name: 'Waiting for a device…', sub: 'Phone <i>·</i> Sync is on', st: 'link' };
  feed = [waiting];
  renderFeed();

  var codeDigits = stage.querySelectorAll('[data-code] b');
  var boxes = stage.querySelectorAll('[data-boxes] i');
  var CODE = '482913';
  var intro = null;           // { t0, digs: [{el, A, B, C, t0}] }
  var typeArc = null;
  var DIG0 = 420, DIGGAP = 230, DIGFLY = 860;
  var LINKED = DIG0 + 5 * DIGGAP + DIGFLY;          // last digit lands
  var OPEN = LINKED + 1250, INTRO_END = OPEN + 650;
  var fontsReady = !(document.fonts && document.fonts.ready);

  // You type the code: the digits hop over the relay (wide) or in a low arc
  // under it (narrow), never through it.
  function digitArc(g, i) {
    var a = g.rel(codeDigits[i].getBoundingClientRect());
    var b = g.rel(boxes[i].getBoundingClientRect());
    var A = { x: (a.l + a.r) / 2, y: (a.t + a.b) / 2 }, B = { x: (b.l + b.r) / 2, y: (b.t + b.b) / 2 };
    var midY = (A.y + B.y) / 2;
    var peak;
    if (g.arch) {
      // Under the relay, but always clear of both screens' top edges (tall
      // devices on a tablet-sized viewport would otherwise cut through the
      // tablet's bezel and its heading).
      var devTop = Math.min(g.phone.t, g.tablet.t);
      peak = Math.min(Math.max(g.R.y + g.nodeR + 14, Math.min(A.y, B.y) - 60), devTop - 16);
    } else {
      peak = Math.max(24, Math.min(g.R.y - g.nodeR - 34, Math.min(A.y, B.y) - 70));
    }
    return { A: A, B: B, C: { x: (A.x + B.x) / 2, y: 2 * peak - midY } };
  }
  function arcPath(g) {
    var p = digitArc(g, 2), q = digitArc(g, 3);
    return 'M' + f(p.A.x) + ' ' + f(p.A.y) + 'Q' + f((p.C.x + q.C.x) / 2) + ' ' + f(p.C.y) + ' ' + f(q.B.x) + ' ' + f(q.B.y);
  }
  function startIntro(now) {
    var g = ensureGeo(true);
    var digs = [];
    for (var i = 0; i < 6; i++) {
      var el = document.createElement('span');
      el.className = 'sd';
      el.textContent = CODE[i];
      el.style.opacity = 0;
      layer.appendChild(el);
      var arc = digitArc(g, i);
      digs.push({ el: el, A: arc.A, B: arc.B, C: arc.C, t0: DIG0 + i * DIGGAP, phase: 0 });
    }
    typeArc = document.createElementNS(NS, 'path');
    typeArc.setAttribute('class', 'type');
    typeArc.setAttribute('d', arcPath(g));
    svg.appendChild(typeArc);
    requestAnimationFrame(function () { typeArc.classList.add('on'); });
    intro = { t0: now, digs: digs, phase: 0 };
  }
  // The layout moved mid-prelude: re-aim the digits, keep their timing.
  function reaimIntro(g) {
    intro.digs.forEach(function (d, i) {
      var arc = digitArc(g, i);
      d.A = arc.A; d.B = arc.B; d.C = arc.C;
    });
    if (typeArc) typeArc.setAttribute('d', arcPath(g));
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
      var s = 1 + Math.sin(q * Math.PI) * .35;
      d.el.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) translate(-50%,-50%) scale(' + s.toFixed(2) + ')';
      d.el.style.opacity = Math.min(1, q * 6, (1 - q) * 8).toFixed(2);
    });
    // The sixth digit is in: now the encrypted link is set up.
    if (intro.phase === 0 && e >= LINKED) {
      intro.phase = 1;
      stage.classList.add('is-linked');
      devs.phone.pairS.textContent = 'Linked to your tablet';
      devs.tablet.pairS.innerHTML = '<span class="sym" aria-hidden="true" translate="no">check_circle</span>Linked · 2 of 5 devices';
      bump();
      svg.classList.add('is-link');
      if (typeArc) typeArc.classList.remove('on');
      // The waiting row becomes what it was, and the link goes on top.
      waiting.name = 'Sync turned on'; waiting.ico = 'sync'; waiting.sub = 'Phone <i>·</i> 1 of 5 devices'; waiting.st = 'done';
      var old = waiting.el;
      feedEl.replaceChild(makeRow(waiting), old);
      pushFeed({ sys: 1, ico: 'link', name: 'Tablet linked', sub: '2 of 5 devices <i>·</i> one-time code', hex: bytes(24).join(' '), st: 'done' });
      setLinked(2);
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
      if (typeArc) { typeArc.remove(); typeArc = null; }
    }
  }

  // ── The loop ──
  var running = false, raf = 0;
  var nextAt = 0, pausedAt = 0, lastSheen = 0, idleSince = 0;
  // Wide: a set leaves every 1.5–2.3 s, so two or three are in the air at
  // once (a dot lives about 5.6 s); both gaps are well over the relay's
  // rest plus the tag's fold, so two tags never share the core.
  var GAPS = [1500, 2300], gapI = 0, burst = 0, REST_ALL = 1600;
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
      var free = geo && geo.arch ? packets.every(function (p) { return p.stage >= 5; }) && packets.length < 2 : packets.length < 3;
      if (now >= nextAt && free) {
        var ev = nextEvent();
        if (ev) {
          launch(ev, now);
          // Phrased in fours: after every fourth change the stage waits for
          // everything to land, then rests briefly with both devices in step.
          nextAt = ++burst % 4 === 0 ? Infinity : now + GAPS[gapI++ % GAPS.length];
        } else nextAt = now + 300;
      }
    }
    packets = packets.filter(function (p) {
      var keep = step(p, now);
      if (!keep) retire(p);
      return keep;
    });
    // The tablet's rail squares dim while a dot crosses the rail, so a tag
    // never sits on a coloured square.
    var dock = !!geo && !geo.arch && packets.some(function (p) {
      return p.from.key === 'tablet' ? p.stage <= 2 && p.lastT < p.eOut + .04 : p.stage >= 6 || (p.stage === 5 && p.lastT > p.eIn - .04);
    });
    if (dock !== devs.tablet.docked) { devs.tablet.docked = dock; devs.tablet.el.classList.toggle('is-dock', dock); }
    if (intro.done && nextAt === Infinity && !packets.length) {
      nextAt = now + REST_ALL;
      pushFeed({ sys: 1, ico: 'check_circle', name: 'All devices in step', sub: '2 of 5 devices', st: 'done' });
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
  document.addEventListener('visibilitychange', update);
  if ('ResizeObserver' in window) new ResizeObserver(function () { resized = true; }).observe(stage);
  else window.addEventListener('resize', function () { resized = true; });
  if (!fontsReady) document.fonts.ready.then(function () { fontsReady = true; resized = true; });
  stage.classList.add('is-paused');
  update();
})();
