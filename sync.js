/* FlexLex — #sync section (2026-11-28). Pairs with sync.css.
 *
 * An 11-second story, looped, told in four captioned steps:
 *   01  the phone shows a six-digit code
 *   02  the digits fly across into the tablet's boxes; the link draws
 *   03  sets cross as packets, sealed the moment they leave a device,
 *       resting in the relay (which only ever sees ciphertext), and opened
 *       again only on arrival; progress flows back the other way
 *   04  both devices "Up to date"
 * Every frame is a pure function of the loop time, so pausing, resuming
 * and resizing never drift. Only transform and opacity are written, and
 * only when they change. Off screen or in a hidden tab the clock stops.
 * Under prefers-reduced-motion one calm frame is drawn instead.
 */
(function () {
  'use strict';
  var root = document.querySelector('#sync .sx');
  if (!root) return;
  var stage = root.querySelector('.sx__stage');
  var flyBox = root.querySelector('.sx__fly');
  var stepEls = document.querySelectorAll('#sync .sx-step');
  var stepBars = document.querySelectorAll('#sync .sx-step__bar i');
  var stepList = document.querySelector('#sync .sx-steps');
  var calm = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function $(el, s) { return el.querySelector(s); }
  function $$(el, s) { return Array.prototype.slice.call(el.querySelectorAll(s)); }

  var phone = $(stage, '.sx__phone'), tab = $(stage, '.sx__tab'), core = $(stage, '.sx__core');
  var P = {
    pair: $(phone, '.sx__pair'), sets: $(phone, '.sx__sets'),
    hint: $(phone, '.sx__hint'), linked: $(phone, '.sx__linked'),
    busy: $(phone, '.sx__busy'), done: $(phone, '.sx__done'),
    digits: $$(phone, '.sx__code i'),
    tgOn: $(phone, '.sx__tg i'), knob: $(phone, '.sx__tg b'),
    rows: $$(phone, '.sx__row'),
    streak: $(phone, '.sx__streak'), nums: $$(phone, '.sx__n i'),
    prog: $(phone, '.sx__row .sx__prog i'),
    goal: $(phone, '.sx__goal .sx__prog i')
  };
  P.ics = P.rows.map(function (r) { return $(r, '.sx__ic'); });
  P.oks = P.rows.map(function (r) { return $(r, '.sx__ok'); });
  var T = {
    pair: $(tab, '.sx__pair'), sets: $(tab, '.sx__sets'),
    hint: $(tab, '.sx__hint'), linked: $(tab, '.sx__linked'),
    busy: $(tab, '.sx__busy'), done: $(tab, '.sx__done'),
    boxWrap: $(tab, '.sx__boxes'), boxes: $$(tab, '.sx__boxes i'), boxDigits: $$(tab, '.sx__boxes b'),
    tiles: $$(tab, '.sx__tile'), streak: $(tab, '.sx__streak')
  };
  T.ics = T.tiles.map(function (r) { return $(r, '.sx__ic'); });
  T.bursts = T.tiles.map(function (r) { return $(r, '.sx__burst'); });
  var lnA = $(stage, '.sx__ln--a'), lnB = $(stage, '.sx__ln--b');
  var litA = $(lnA, 'b'), litB = $(lnB, 'b');
  var lit = $(core, '.sx__lit'), pulse = $(core, '.sx__pulse');
  var logs = $$(stage, '.sx__log li');
  var sheens = $$(stage, '.sx__sheen');

  // ── The script ──
  var L = 11200;                                   // loop length, ms
  var STEPS = [0, 1900, 3850, 8700, L];            // caption boundaries
  var CODE = ['4', '8', '2', '9', '1', '3'];
  var FLY0 = 1950, FLY_GAP = 170, FLY_DUR = 640;   // digits crossing
  var D = 2300;                                    // one packet's journey
  // dir 1: phone → tablet (a set); dir -1: tablet → phone (progress back)
  var PK = [
    { s: 4000, dir: 1, c: 'var(--cat-green)', from: P.ics[0], to: T.ics[1], tile: 1, row: 0 },
    { s: 4500, dir: 1, c: 'var(--cat-blue)', from: P.ics[1], to: T.ics[2], tile: 2, row: 1 },
    { s: 5050, dir: -1, c: 'var(--streak, #FF8A00)', from: T.streak, to: P.streak, kind: 'streak' },
    { s: 5500, dir: 1, c: 'var(--cat-purple)', from: P.ics[2], to: T.ics[3], tile: 3, row: 2 },
    { s: 6450, dir: -1, c: 'var(--cat-teal)', from: T.ics[0], to: P.ics[3], kind: 'prog', row: 3 }
  ];
  PK.forEach(function (k) { k.arr = k.s + D * .96; });

  // ── Build what flies ──
  var flyDigits = CODE.map(function (d) {
    var s = document.createElement('span');
    s.className = 'sx__fd';
    s.textContent = d;
    flyBox.appendChild(s);
    return s;
  });
  PK.forEach(function (k) {
    k.trails = [0, 1, 2].map(function () {
      var tr = document.createElement('i');
      tr.className = 'sx__tr';
      flyBox.appendChild(tr);
      return tr;
    });
    var el = document.createElement('div');
    el.className = 'sx__pk';
    el.style.setProperty('--c', k.c);
    el.innerHTML = '<span class="sx__flash"></span><span class="sx__dot"></span>' +
      '<span class="sx__seal"><span class="sym" aria-hidden="true">lock</span><code>0000·00</code></span>';
    flyBox.appendChild(el);
    k.el = el;
    k.dot = $(el, '.sx__dot');
    k.seal = $(el, '.sx__seal');
    k.flash = $(el, '.sx__flash');
    k.code = $(el, 'code');
  });

  // ── Maths ──
  function clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function seg(t, a, b) { return clamp((t - a) / (b - a)); }
  function smooth(x) { return x * x * (3 - 2 * x); }
  function inOut(x) { return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function sine(x) { return -(Math.cos(Math.PI * x) - 1) / 2; }
  function outCubic(x) { return 1 - Math.pow(1 - x, 3); }
  function back(x) { var c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); }
  function bump(x) { return x <= 0 || x >= 1 ? 0 : Math.sin(Math.PI * x); }
  function quad(a, b, c, u) {
    var v = 1 - u;
    return { x: v * v * a.x + 2 * v * u * b.x + u * u * c.x, y: v * v * a.y + 2 * v * u * b.y + u * u * c.y };
  }
  function px(n) { return n.toFixed(1) + 'px'; }

  // Write only what changed.
  function put(el, tf, op) {
    if (tf !== null && tf !== el._tf) { el._tf = tf; el.style.transform = tf; }
    if (op !== null) {
      op = Math.round(op * 1000) / 1000;
      if (op !== el._op) { el._op = op; el.style.opacity = op; }
    }
  }
  function vis(el, op) { put(el, null, op); }

  // ── Geometry (layout positions, immune to the transforms we write) ──
  var G = null;
  function off(el) {
    var x = 0, y = 0;
    while (el && el !== stage) { x += el.offsetLeft; y += el.offsetTop; el = el.offsetParent; }
    return { x: x, y: y };
  }
  function mid(el) {
    var o = off(el);
    return { x: o.x + el.offsetWidth / 2, y: o.y + el.offsetHeight / 2 };
  }
  function placeLine(el, a, b) {
    var dx = b.x - a.x, dy = b.y - a.y;
    el.style.width = px(Math.sqrt(dx * dx + dy * dy));
    el.style.transform = 'translate(' + px(a.x) + ',' + px(a.y) + ') rotate(' + Math.atan2(dy, dx).toFixed(4) + 'rad)';
  }
  function measure() {
    if (!stage.offsetWidth) return;
    var em = parseFloat(getComputedStyle(stage).fontSize) || 16;
    var wide = stage.offsetWidth > 600;
    var po = off(phone), to = off(tab);
    var R = mid(core), rr = core.offsetWidth / 2;
    var exit = wide ? { x: po.x + phone.offsetWidth, y: R.y } : { x: po.x + phone.offsetWidth * .5, y: po.y };
    var entry = wide ? { x: to.x, y: R.y } : { x: to.x + tab.offsetWidth * .5, y: to.y };
    function rim(from) {                         // where a line meets the relay's edge
      var dx = from.x - R.x, dy = from.y - R.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
      return { x: R.x + dx / d * (rr + em * .5), y: R.y + dy / d * (rr + em * .5) };
    }
    placeLine(lnA, exit, rim(exit));
    placeLine(lnB, rim(entry), entry);
    G = {
      em: em, wide: wide, R: R, exit: exit, entry: entry,
      digits: P.digits.map(mid), boxes: T.boxes.map(mid),
      arc: em * (wide ? 6 : 4.2),
      lane: wide ? { x: 0, y: em * 2.6 } : { x: em * .4, y: em * 2.4 },
      logPitch: logs.length ? logs[0].offsetHeight + em * .3 : 0
    };
    PK.forEach(function (k) { k.a = mid(k.from); k.b = mid(k.to); });
    root.classList.add('sx--measured');
  }

  // Where a packet is at journey fraction p.
  function where(k, p) {
    var near = k.dir > 0 ? G.exit : G.entry, far = k.dir > 0 ? G.entry : G.exit;
    // Two-way traffic: out a little above the link, back below it.
    var ln = k.dir > 0 ? -.5 : 1;
    near = { x: near.x + G.lane.x * ln, y: near.y + G.lane.y * ln };
    far = { x: far.x + G.lane.x * ln, y: far.y + G.lane.y * ln };
    var R = { x: G.R.x + G.lane.x * ln * .45, y: G.R.y + G.lane.y * ln * .45 };
    if (p < .42) return quad(k.a, near, R, sine(clamp(p / .42)));
    if (p < .56) return R;
    return quad(R, far, k.b, sine(clamp((p - .56) / .44)));
  }

  // Scrambled bytes for the sealed face: a cheap hash of packet + tick.
  var HEX = '0123456789abcdef';
  function hex(n, seed) {
    var s = "", h = Math.imul(seed + 7, 2654435761) >>> 0;
    for (var i = 0; i < n; i++) { h = Math.imul(h ^ (h >>> 15), 1274126177) >>> 0; s += HEX[(h >>> 7) & 15]; }
    return s;
  }
  function setCode(k, seed) {
    if (k._seed === seed) return;
    k._seed = seed;
    var h = hex(6, seed + 1);
    k.code.textContent = h.slice(0, 4) + '·' + h.slice(4);
  }

  // ── One frame ──
  var curStep = -1;
  function render(t, still) {
    if (!G) return;
    var fo = 1 - smooth(seg(t, 10750, 11150));      // the loop's fade-out

    // Views
    var pairIn = smooth(seg(t, 0, 350)), pairOut = smooth(seg(t, 3850, 4150));
    var setsIn = smooth(seg(t, 3950, 4320));
    [P, T].forEach(function (V) {
      put(V.pair, 'translateY(' + px((1 - pairIn) * 8 - pairOut * 12) + ') scale(' + (1 - pairOut * .05).toFixed(3) + ')',
        pairIn * (1 - pairOut));
      put(V.sets, 'translateY(' + px((1 - setsIn) * 14) + ')', setsIn * fo);
      vis(V.busy, seg(t, 4050, 4300) * (1 - seg(t, 8650, 8850)));
      vis(V.done, seg(t, 8700, 8950));
    });

    // 01 · Sync is switched on, then the code appears, digit by digit
    var sw = smooth(seg(t, 300, 560));
    put(P.knob, 'translateX(' + px(sw * .85 * G.em) + ')', null);
    vis(P.tgOn, sw);
    P.digits.forEach(function (el, i) {
      var a = 720 + i * 130, e = seg(t, a, a + 320);
      var fs = FLY0 + i * FLY_GAP;
      put(el, 'translateY(' + px((1 - outCubic(e)) * 7) + ') scale(' + (.55 + .45 * back(e)).toFixed(3) + ')',
        seg(t, a, a + 160) * (1 - .6 * seg(t, fs, fs + 160)));
    });
    vis(P.hint, seg(t, 1450, 1700) * (1 - seg(t, 3250, 3400)));
    vis(T.hint, seg(t, 300, 600) * (1 - seg(t, 3250, 3400)));
    vis(P.linked, seg(t, 3300, 3520));
    vis(T.linked, seg(t, 3300, 3520));
    var lk = seg(t, 3250, 3450);
    if (lk !== T.boxWrap._lk) { T.boxWrap._lk = lk; T.boxWrap.style.setProperty('--lk', lk.toFixed(3)); }

    // 02 · Digits fly across and land in the tablet's boxes
    flyDigits.forEach(function (el, i) {
      var fs = FLY0 + i * FLY_GAP, p = seg(t, fs, fs + FLY_DUR);
      var land = fs + FLY_DUR;
      if (p <= 0 || p >= 1 || still) { vis(el, 0); }
      else {
        var a = G.digits[i], b = G.boxes[i];
        var c = { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - G.arc };
        var q = quad(a, c, b, inOut(p)), lift = bump(p);
        put(el, 'translate(' + px(q.x) + ',' + px(q.y) + ') translate(-50%,-50%) rotate(' + (-12 * lift).toFixed(1) +
          'deg) scale(' + (1 + .5 * lift).toFixed(3) + ')', Math.min(1, p * 7));
      }
      var e = seg(t, land, land + 280);
      put(T.boxDigits[i], 'scale(' + (e > 0 ? 1.45 - .45 * outCubic(e) : 1).toFixed(3) + ')', seg(t, land - 30, land + 40));
      put(T.boxes[i], 'translateY(' + px(-bump(seg(t, land, land + 260)) * 3) + ')', null);
    });

    // The link draws, phone → relay → tablet
    put(litA, 'scaleX(' + smooth(seg(t, 3350, 3650)).toFixed(3) + ')', fo);
    put(litB, 'scaleX(' + smooth(seg(t, 3600, 3900)).toFixed(3) + ')', fo);
    vis(lit, seg(t, 3550, 3850) * fo);

    // 03 · Packets
    var ring = 0, ringOp = 0;
    var pressP = [0, 0, 0, 0], pressT = [0, 0, 0, 0], streakP = 0, streakT = 0;
    PK.forEach(function (k, n) {
      var p = still ? [.3, .49, -1, .74, -1][n] : (t - k.s) / D;
      var hidden = p <= 0 || p >= 1;
      if (hidden) { vis(k.el, 0); k.trails.forEach(function (tr) { vis(tr, 0); }); }
      else {
        var pos = where(k, p);
        var on = smooth(seg(p, 0, .05)) * (1 - seg(p, .965, 1));
        var sealed = smooth(seg(p, .07, .15)) * (1 - smooth(seg(p, .84, .93)));
        var grow = .35 + .65 * outCubic(seg(p, 0, .06));
        var shrink = 1 - .65 * seg(p, .94, 1);
        put(k.el, 'translate(' + px(pos.x) + ',' + px(pos.y) + ')', on);
        put(k.dot, 'translate(-50%,-50%) scale(' + (grow * shrink * (1 - .55 * sealed)).toFixed(3) + ')', 1 - sealed);
        put(k.seal, 'translate(-50%,-50%) scale(' + (.55 + .45 * sealed).toFixed(3) + ')', sealed);
        if (sealed > 0) setCode(k, n * 97 + (still ? 0 : Math.floor(t / 75)));
        // A flash where it is sealed (still inside the sender) and opened.
        var f = seg(p, .07, .22), f2 = seg(p, .84, .97);
        if (f2 > 0) f = f2;
        put(k.flash, 'translate(-50%,-50%) scale(' + (.4 + 1.1 * outCubic(f)).toFixed(3) + ')',
          f > 0 && f < 1 && !still ? .75 * (1 - f) : 0);
        k.trails.forEach(function (tr, j) {
          var tp = p - (j + 1) * .022;
          if (tp <= .06 || tp >= .94 || still) { vis(tr, 0); return; }
          var q = where(k, tp);
          var moving = 1 - bump(seg(tp, .41, .57));
          put(tr, 'translate(' + px(q.x) + ',' + px(q.y) + ') translate(-50%,-50%) scale(' + (1 - j * .22).toFixed(2) + ')',
            (.55 - j * .15) * on * moving);
        });
        // The relay catches it: a ring goes out as the packet settles in.
        var r = seg(p, .42, .66);
        if (r > 0 && r < 1 && (1 - r) > ringOp) { ring = r; ringOp = 1 - r; }
      }
      if (still) return;
      // Departure press on the source, arrival effects on the destination
      var press = bump(seg(t, k.s - 60, k.s + 260));
      if (k.dir > 0) pressP[k.row] += press;
      else if (k.kind === 'streak') streakT += press;
      else pressT[0] += press;
      var land = bump(seg(t, k.arr, k.arr + 320));
      if (k.tile) {
        var a = seg(t, k.arr, k.arr + 420);
        put(T.tiles[k.tile], 'scale(' + (a > 0 ? .7 + .3 * back(a) : .7).toFixed(3) + ')', seg(t, k.arr, k.arr + 140) * fo);
        var b = seg(t, k.arr, k.arr + 650);
        put(T.bursts[k.tile], 'scale(' + (1 + .1 * outCubic(b)).toFixed(3) + ')', b > 0 && b < 1 ? .9 * (1 - b) : 0);
      }
      if (k.kind === 'streak') {
        var f = smooth(seg(t, k.arr, k.arr + 380));
        put(P.nums[0], 'translateY(' + (-110 * f).toFixed(1) + '%)', 1 - f);
        put(P.nums[1], 'translateY(' + (110 * (1 - f)).toFixed(1) + '%)', f);
        streakP += land;
        put(P.goal, 'scaleX(' + (.5 + .4 * smooth(seg(t, k.arr, k.arr + 700))).toFixed(3) + ')', null);
      }
      if (k.kind === 'prog') {
        put(P.prog, 'scaleX(' + (.35 + .47 * smooth(seg(t, k.arr, k.arr + 700))).toFixed(3) + ')', null);
        pressP[3] += land;
      }
      if (k.row !== undefined) {
        var okAt = k.dir > 0 ? k.arr : k.arr + 120;
        var o = seg(t, okAt, okAt + 360);
        put(P.oks[k.row], 'scale(' + (o > 0 ? .4 + .6 * back(o) : .4).toFixed(3) + ')', seg(t, okAt, okAt + 120));
      }
    });
    // The relay files each packet away: a rolling log of bytes it cannot
    // read. The newest line drops in on top and pushes the others down;
    // the fourth fades out.
    var lgs = PK.map(function (k, n) {
      return still ? (n < 3 ? 1 : 0) : outCubic(seg(t, k.s + D * .45, k.s + D * .45 + 380));
    });
    logs.forEach(function (el, n) {
      var rank = 0;
      for (var m = n + 1; m < lgs.length; m++) rank += lgs[m];
      if (still) rank = 2 - n;
      var op = lgs[n] * clamp(3 - rank) * fo;
      put(el, 'translateY(' + px((rank - (1 - lgs[n]) * .6) * G.logPitch) + ')', op);
    });

    // 04 · In step: one sheen sweeps both screens at once.
    var sh = still ? 0 : seg(t, 8750, 9750);
    sheens.forEach(function (el) {
      put(el, 'translateX(' + (-120 + 260 * sine(sh)).toFixed(1) + '%) skewX(-18deg)', sh > 0 && sh < 1 ? bump(sh) : 0);
    });

    if (still) {
      put(pulse, null, 0);
    } else {
      put(pulse, 'scale(' + (1 + .55 * outCubic(ring)).toFixed(3) + ')', ringOp * .85);
      P.ics.forEach(function (el, i) { put(el, 'scale(' + (1 - .12 * Math.min(1, pressP[i])).toFixed(3) + ')', null); });
      put(T.ics[0], 'scale(' + (1 - .12 * Math.min(1, pressT[0])).toFixed(3) + ')', null);
      put(T.streak, 'scale(' + (1 - .1 * streakT).toFixed(3) + ')', null);
      put(P.streak, 'scale(' + (1 + .16 * streakP).toFixed(3) + ')', null);
    }

    // Captions
    if (still) return;
    var s = 0;
    while (s < 3 && t >= STEPS[s + 1]) s++;
    if (s !== curStep) {
      for (var i = 0; i < stepEls.length; i++) stepEls[i].classList.toggle('is-on', i === s);
      curStep = s;
    }
    for (var j = 0; j < stepBars.length; j++) {
      var v = j < s ? 1 : j > s ? 0 : seg(t, STEPS[j], STEPS[j + 1]);
      put(stepBars[j], 'scaleX(' + v.toFixed(3) + ')', j <= s ? fo : 1);
    }
  }

  // ── The still frame (reduced motion): everything in step, three
  //    sealed packets caught mid-journey so the picture still explains. ──
  function drawStill() {
    measure();
    render(9200, true);
  }
  if (calm) {
    drawStill();
    window.addEventListener('resize', drawStill);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(drawStill);
    root.classList.add('is-paused');
    return;
  }

  // ── The clock ──
  stepList.classList.add('sx-steps--live');
  var acc = 0, last = 0, raf = 0, running = false, inView = false;
  function frame(now) {
    if (!running) return;
    if (last) acc += Math.min(now - last, 64);       // a stalled frame never jumps the story
    last = now;
    render(acc % L, false);
    raf = requestAnimationFrame(frame);
  }
  function play() {
    if (running) return;
    running = true; last = 0;
    root.classList.remove('is-paused');
    raf = requestAnimationFrame(frame);
  }
  function stop() {
    running = false;
    cancelAnimationFrame(raf);
    root.classList.add('is-paused');
  }
  function update() { if (inView && !document.hidden && G) play(); else stop(); }

  measure();
  render(0, false);
  root.classList.add('is-paused');

  var remeasure = function () { measure(); render(acc % L, false); };
  if ('ResizeObserver' in window) new ResizeObserver(remeasure).observe(stage);
  else window.addEventListener('resize', remeasure);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(remeasure);
  window.addEventListener('load', remeasure);

  document.addEventListener('visibilitychange', update);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) {
      inView = es[es.length - 1].isIntersecting;
      update();
    }, { threshold: .2 }).observe(root);
  } else { inView = true; update(); }
})();
