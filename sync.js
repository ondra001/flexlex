/* FlexLex — #sync "orbit network" (2026-11-28). Pairs with sync.css.
 *
 * Five of your devices circle an encrypted relay. Every couple of seconds
 * one of them makes a change: a dot in that set's colour leaves it, locks
 * into ciphertext on the way in, and the relay sends it back out along the
 * other four spokes, where it unlocks just before it lands. The activity
 * log on the right follows each change through: Encrypted → Relaying →
 * On 5 devices.
 *
 * Decoration only (the stage and the log are aria-hidden; the section's
 * text says everything). Packets move by transform, fade by opacity, and
 * the loop only runs while the stage is on screen and the tab is visible.
 * Under prefers-reduced-motion one still frame is drawn instead.
 */
(function () {
  'use strict';
  var section = document.getElementById('sync');
  if (!section) return;
  var stage = section.querySelector('.sync__stage');
  var devHost = section.querySelector('.sync__devices');
  var spokeHost = section.querySelector('.sync__spokes');
  var fx = section.querySelector('.sync__fx');
  var feed = section.querySelector('.sync__feed');
  var pulse = section.querySelector('.sync__pulse');
  var hex = section.querySelectorAll('.sync__hex b');
  var core = section.querySelector('.sync__core');
  var crumbs = section.querySelectorAll('.sync__store b');
  if (!stage || !devHost || !fx || !feed) return;

  var calm = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var canAnimate = typeof Element !== 'undefined' && !!Element.prototype.animate;

  function sym(n) { return '<span class="sym" aria-hidden="true" translate="no">' + n + '</span>'; }

  // ── The library every device holds (the same four sets: that's the point) ──
  var SETS = [
    { name: 'Spanish verbs', c: '#FF9600', n: 24, l: '62%' },
    { name: 'German A2',     c: '#12B6F3', n: 58, l: '48%' },
    { name: 'Japanese kana', c: '#FF4B6E', n: 46, l: '70%' },
    { name: 'French food',   c: '#58CC02', n: 31, l: '54%' }
  ];
  // ── Five devices round the ring (angles in degrees, 0 = right) ──
  var R = 39;  // orbit radius, in cqw of the square stage
  var DEVICES = [
    { name: 'Phone',       a: -90, tab: false },
    { name: 'Tablet',      a: -18, tab: true  },
    { name: 'Work phone',  a: 54,  tab: false },
    { name: 'Old phone',   a: 126, tab: false },
    { name: 'Home tablet', a: 198, tab: true  }
  ];
  var PHONE = { w: 11.6, h: 20.2 }, TAB = { w: 20.6, h: 14.6 };
  // ── What happens, in order (row: which set's row lights; -1 = the app bar) ──
  var EVENTS = [
    { d: 0, row: 0, add: 3, t: 'Spanish verbs', s: '3 words added', badge: '+3' },
    { d: 1, row: 1, add: 0, t: 'German A2',     s: '12 cards reviewed', badge: sym('check') + '12' },
    { d: 3, row: -1, add: 0, t: 'Streak',       s: 'Day 43 kept', badge: sym('local_fire_department') + '43', c: '#FF8A00' },
    { d: 4, row: 3, add: 5, t: 'French food',   s: '5 words added', badge: '+5' },
    { d: 2, row: 2, add: 0, t: 'Japanese kana', s: 'Progress saved', badge: sym('trending_up') },
    { d: 0, row: -1, add: 0, t: 'Folder',       s: '“Exam week” created', badge: sym('folder'), c: '#A868F0' },
    { d: 1, row: 0, add: 2, t: 'Spanish verbs', s: '2 words edited', badge: sym('stylus_note') },
    { d: 3, row: -1, add: 0, t: 'Settings',     s: 'Daily goal: 30 words', badge: sym('tune'), c: '#14B8A6' }
  ];
  var B64 = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz0123456789+/';
  var HEXC = '0123456789abcdef';
  function rnd(s, n) { var o = ''; for (var i = 0; i < n; i++) o += s.charAt((Math.random() * s.length) | 0); return o; }
  function cipher() { return rnd(B64, 5); }

  // ── Build: spokes + devices ──
  var devs = [];
  DEVICES.forEach(function (d, i) {
    var rad = d.a * Math.PI / 180;
    var sz = d.tab ? TAB : PHONE;
    var cx = 50 + R * Math.cos(rad), cy = 50 + R * Math.sin(rad);
    // Where the ray from the centre leaves the device's box, measured from the centre.
    var c = Math.abs(Math.cos(rad)), s = Math.abs(Math.sin(rad));
    var edge = Math.min(c ? (sz.w / 2) / c : 1e9, s ? (sz.h / 2) / s : 1e9);
    var rIn = 9, rOut = R - edge - 1.2;

    var sp = document.createElement('div');
    sp.className = 'sync__spoke';
    sp.style.transform = 'rotate(' + d.a + 'deg) translateX(' + rIn + 'cqw)';
    sp.style.width = (rOut - rIn) + 'cqw';
    sp.innerHTML = '<b></b><i></i>';
    spokeHost.appendChild(sp);

    var el = document.createElement('div');
    el.className = 'sd ' + (d.tab ? 'sd--tab' : 'sd--phone') + (d.a === -90 ? ' sd--top' : '');
    el.style.cssText = '--x:' + cx.toFixed(2) + ';--y:' + cy.toFixed(2) + ';--w:' + sz.w + ';--h:' + sz.h + ';--i:' + i;
    var rows = SETS.map(function (st) {
      return '<span class="sd__row" style="--c:' + st.c + ';--l:' + st.l + '"><b></b><u></u><em>' + st.n + '</em><i class="sd__glow"></i></span>';
    }).join('');
    el.innerHTML = '<div class="sd__float"><span class="sd__aura"></span><div class="sd__body"><div class="sd__screen">' +
      '<span class="sd__top"><i></i><u></u><s></s><i class="sd__glow"></i></span>' + rows +
      '</div></div><span class="sd__badge"></span><span class="sd__name">' + d.name + '</span></div>';
    devHost.appendChild(el);
    devs.push({
      el: el, a: rad, rIn: rIn, rOut: rOut, spoke: sp, hot: 0,
      aura: el.querySelector('.sd__aura'),
      badge: el.querySelector('.sd__badge'),
      top: el.querySelector('.sd__top .sd__glow'),
      rows: Array.prototype.map.call(el.querySelectorAll('.sd__row'), function (r) {
        return { glow: r.querySelector('.sd__glow'), num: r.querySelector('em') };
      }),
      counts: SETS.map(function (st) { return st.n; })
    });
  });

  // ── Packet pool ──
  var pool = [];
  function makePacket() {
    var p = document.createElement('span');
    p.className = 'sp';
    p.innerHTML = '<i class="sp__tail"></i><i class="sp__ring"></i><i class="sp__dot"></i><i class="sp__ct">' + sym('lock') + '<span></span></i>';
    fx.appendChild(p);
    var o = { el: p, tail: p.children[0], ring: p.children[1], dot: p.children[2], ct: p.children[3], txt: p.children[3].lastChild, busy: false };
    pool.push(o);
    return o;
  }
  for (var k = 0; k < 14; k++) makePacket();
  function getPacket() {
    for (var i = 0; i < pool.length; i++) if (!pool[i].busy) return pool[i];
    return makePacket();
  }

  // ── Geometry (px), refreshed on resize ──
  var size = 0;
  function measure() { size = stage.clientWidth; }
  measure();
  if ('ResizeObserver' in window) new ResizeObserver(measure).observe(stage);
  else window.addEventListener('resize', measure);

  // ── Time: our own clock, which only ticks while we are running ──
  var now = 0, last = 0, running = false, raf = 0;
  var timers = [];   // { t, fn }
  var live = [];     // packets in flight
  function at(delay, fn) { timers.push({ t: now + delay, fn: fn }); }

  function ease(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function smooth(a, b, t) { var x = clamp((t - a) / (b - a)); return x * x * (3 - 2 * x); }

  // One leg: out (device → relay, unlocked → locked) or in (relay → device, locked → unlocked).
  function launch(dev, dir, color, dur, done) {
    var p = getPacket();
    p.busy = true;
    p.dir = dir; p.dev = dev; p.t0 = now; p.dur = dur; p.done = done; p.lastTxt = -1; p.snapped = false; p.c = color;
    p.el.style.setProperty('--c', color);
    p.tail.style.setProperty('--tc', color);
    // The tail points back along the direction of travel.
    var ang = dev.a * 180 / Math.PI + (dir === 'out' ? 180 : 0);
    p.tailRot = 'rotate(' + ang.toFixed(1) + 'deg)';
    p.txt.textContent = cipher();
    place(p, 0);
    live.push(p);
    heat(dev, 1);
    if (dir === 'in') dev.spoke.style.setProperty('--sp-c', color);
    else dev.spoke.style.setProperty('--sp-c', 'rgba(127, 216, 255, .3)');
    return p;
  }
  function heat(dev, d) {
    dev.hot += d;
    dev.spoke.classList.toggle('is-hot', dev.hot > 0);
  }

  function place(p, t) {
    var dev = p.dev;
    var k = ease(t);
    var r = p.dir === 'out' ? dev.rOut + (dev.rIn - dev.rOut) * k : dev.rIn + (dev.rOut - dev.rIn) * k;
    var x = (50 + r * Math.cos(dev.a)) * size / 100;
    var y = (50 + r * Math.sin(dev.a)) * size / 100;
    // Locked-ness: 0 = a readable dot, 1 = a ciphertext chip.
    // Locked on the device before it leaves; unlocked only once it lands.
    var lock = p.dir === 'out' ? smooth(.04, .24, t) : 1 - smooth(.76, .94, t);
    var fadeIn = smooth(0, .08, t), fadeOut = 1 - smooth(.94, 1, t);
    var speed = Math.sin(Math.PI * t);
    p.el.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
    p.el.style.opacity = (fadeIn * fadeOut).toFixed(3);
    p.dot.style.opacity = (1 - lock).toFixed(3);
    p.dot.style.transform = 'scale(' + (1 - .7 * lock).toFixed(3) + ')';
    p.ct.style.opacity = lock.toFixed(3);
    p.ct.style.transform = 'translateX(-50%) scale(' + (.5 + .5 * lock).toFixed(3) + ')';
    p.tail.style.opacity = (speed * .9).toFixed(3);
    p.tail.style.transform = p.tailRot + ' scaleX(' + (.25 + .75 * speed).toFixed(3) + ')';
    // The moment it locks (or unlocks): a quick ring snaps out from it.
    if (!p.snapped && p.t0 != null && (p.dir === 'out' ? lock > .5 : lock < .5)) {
      p.snapped = true;
      p.ring.style.setProperty('--rc', p.dir === 'out' ? 'rgba(127, 216, 255, .9)' : p.c);
      anim(p.ring, [{ opacity: .95, transform: 'scale(.4)' }, { opacity: 0, transform: 'scale(2.4)' }], { duration: 560, easing: 'cubic-bezier(.2,.7,.2,1)' });
    }
    // The ciphertext churns while it travels (a few times a second, not every frame).
    var step = (t * 9) | 0;
    if (lock > .05 && step !== p.lastTxt) { p.lastTxt = step; p.txt.textContent = cipher(); }
  }

  function anim(el, frames, opts) {
    if (!el || !canAnimate) return;
    el.animate(frames, opts);
  }
  function flash(glow, dur) {
    anim(glow, [{ opacity: 0 }, { opacity: 1, offset: .18 }, { opacity: 0 }], { duration: dur || 1300, easing: 'ease-out' });
  }
  function badge(dev, html, color) {
    dev.badge.innerHTML = html;
    dev.badge.style.setProperty('--b', color);
    anim(dev.badge, [
      { opacity: 0, transform: 'translate(-50%, -20%) scale(.4)' },
      { opacity: 1, transform: 'translate(-50%, -78%) scale(1.08)', offset: .16 },
      { opacity: 1, transform: 'translate(-50%, -70%) scale(1)', offset: .26 },
      { opacity: 1, transform: 'translate(-50%, -74%) scale(1)', offset: .8 },
      { opacity: 0, transform: 'translate(-50%, -110%) scale(.9)' }
    ], { duration: 1700, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
  function aura(dev, color, dur) {
    dev.el.style.setProperty('--a', color);
    anim(dev.aura, [{ opacity: 0, transform: 'scale(.7)' }, { opacity: 1, transform: 'scale(1)', offset: .25 }, { opacity: 0, transform: 'scale(1.15)' }], { duration: dur || 1400, easing: 'ease-out' });
  }
  function touch(dev, ev, color) {
    var g = ev.row < 0 ? dev.top : dev.rows[ev.row].glow;
    flash(g, 1400);
    if (ev.add && ev.row >= 0) {
      dev.counts[ev.row] += ev.add;
      dev.rows[ev.row].num.textContent = dev.counts[ev.row];
    }
  }
  function relayHit() {
    anim(pulse, [{ opacity: .9, transform: 'scale(.9)' }, { opacity: 0, transform: 'scale(1.9)' }], { duration: 900, easing: 'cubic-bezier(.2,.7,.2,1)' });
    anim(core, [{ transform: 'scale(1)' }, { transform: 'scale(1.07)', offset: .3 }, { transform: 'scale(1)' }], { duration: 520, easing: 'cubic-bezier(.2,.8,.2,1)' });
    if (crumbs.length) crumbs[(Math.random() * crumbs.length) | 0].textContent = rnd(B64, 4);
    for (var i = 0; i < hex.length; i++) hex[i].textContent = rnd(HEXC, 2) + ' ' + rnd(HEXC, 2) + ' ' + rnd(HEXC, 2) + ' ' + rnd(HEXC, 2);
  }

  // ── The activity log ──
  var rows = [];
  var MAXROWS = 4;
  var STATUS = {
    lock: sym('lock') + 'Encrypted',
    relay: sym('sync') + 'Relaying',
    done: sym('check_circle') + 'On 5 devices'
  };
  function setStatus(li, s) {
    var st = li.querySelector('.sf__st');
    st.setAttribute('data-s', s);
    st.innerHTML = STATUS[s];
    anim(st, [{ transform: 'scale(.82)', opacity: .4 }, { transform: 'scale(1.06)', opacity: 1, offset: .55 }, { transform: 'scale(1)', opacity: 1 }], { duration: 380, easing: 'ease-out' });
  }
  function logRow(ev, color, from, state) {
    var li = document.createElement('li');
    li.className = 'sf is-new';
    li.style.setProperty('--c', color);
    li.innerHTML = '<span class="sf__dot"></span><span class="sf__t"><b>' + ev.t + '</b><span>' + ev.s + ' · ' + from + '</span></span><span class="sf__st"></span>';
    li.style.setProperty('--k', -1);
    li.style.opacity = '0';
    feed.insertBefore(li, feed.firstChild);
    rows.unshift(li);
    setStatus(li, state || 'lock');
    void li.offsetWidth;   // start from the slot above the list
    layoutRows();
    return li;
  }
  function layoutRows() {
    var max = window.matchMedia && window.matchMedia('(max-width: 600px)').matches ? 3 : MAXROWS;
    rows.forEach(function (li, i) {
      li.style.setProperty('--k', i);
      li.style.opacity = i < max ? (i === 0 ? '1' : String(1 - i * .14)) : '0';
      if (i > 0) li.classList.remove('is-new');
    });
    while (rows.length > max + 1) { var old = rows.pop(); if (old.parentNode) old.parentNode.removeChild(old); }
  }

  // ── One sync, start to finish ──
  var evIndex = 0;
  function syncOnce(from) {
    var ev = EVENTS[evIndex++ % EVENTS.length];
    if (from != null && from !== ev.d) ev = { d: from, row: ev.row, add: ev.add, t: ev.t, s: ev.s, badge: ev.badge, c: ev.c };
    var src = devs[ev.d];
    var color = ev.c || (ev.row >= 0 ? SETS[ev.row].c : '#7FD8FF');
    touch(src, ev, color);
    aura(src, color, 1500);
    badge(src, ev.badge, color);
    var li = logRow(ev, color, DEVICES[ev.d].name);
    at(260, function () {
      launch(src, 'out', color, 1150, function () {
        heat(src, -1);
        relayHit();
        setStatus(li, 'relay');
        var left = devs.length - 1, j = 0;
        devs.forEach(function (dv) {
          if (dv === src) return;
          var delay = 140 + j++ * 170;
          at(delay, function () {
            launch(dv, 'in', color, 1250 + Math.random() * 200, function () {
              heat(dv, -1);
              touch(dv, ev, color);
              aura(dv, color, 1000);
              if (--left === 0) setStatus(li, 'done');
            });
          });
        });
      });
    });
  }

  function tick(ts) {
    raf = 0;
    if (!running) return;
    var dt = last ? Math.min(ts - last, 50) : 16;
    last = ts;
    now += dt;
    // Timers due.
    if (timers.length) {
      var due = timers.filter(function (x) { return x.t <= now; });
      if (due.length) {
        timers = timers.filter(function (x) { return x.t > now; });
        due.forEach(function (x) { x.fn(); });
      }
    }
    // Packets.
    for (var i = live.length - 1; i >= 0; i--) {
      var p = live[i];
      var t = (now - p.t0) / p.dur;
      if (t >= 1) {
        place(p, 1);
        p.el.style.opacity = '0';
        p.busy = false;
        live.splice(i, 1);
        if (p.done) p.done();
      } else {
        place(p, t);
      }
    }
    raf = requestAnimationFrame(tick);
  }

  // The log never starts empty: a few changes that already went through.
  function seed() {
    logRow({ t: 'Settings', s: 'Daily goal: 30 words' }, '#14B8A6', 'Home tablet', 'done');
    logRow({ t: 'Japanese kana', s: 'Progress saved' }, SETS[2].c, 'Work phone', 'done');
    logRow({ t: 'Folder', s: '“Exam week” created' }, '#A868F0', 'Tablet', 'done');
    rows.forEach(function (li) { li.classList.remove('is-new'); });
  }

  var nextSync = 0;
  var holdUntil = 0;
  function loop() {
    if (now >= holdUntil) syncOnce();
    nextSync = setTimeoutish(now >= holdUntil ? 2500 : holdUntil - now, loop);
  }
  // Tap a device: it makes the next change, and the autopilot waits a beat.
  devs.forEach(function (dv, i) {
    dv.el.addEventListener('click', function () {
      if (!running) return;
      syncOnce(i);
      holdUntil = now + 2600;
    });
  });
  // A timer on our own clock, so a paused section does not pile up syncs.
  function setTimeoutish(ms, fn) { at(ms, fn); return 1; }

  function start() {
    if (running || calm) return;
    running = true;
    section.classList.remove('is-paused');
    last = 0;
    if (!nextSync) { nextSync = 1; at(450, loop); }
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function stop() {
    running = false;
    section.classList.add('is-paused');
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }

  // ── Reduced motion: one still frame that still tells the story ──
  function still() {
    // Phone has just added three Spanish words: one copy is leaving it as
    // a dot, one is ciphertext on its way in, three are on their way out
    // to the others, and Work phone has just unlocked its copy.
    var c0 = SETS[0].c;
    var pairs = [
      { d: 0, dir: 'out', t: .02, c: c0 },
      { d: 0, dir: 'out', t: .62, c: c0 },
      { d: 1, dir: 'in', t: .36, c: c0 },
      { d: 3, dir: 'in', t: .58, c: c0 },
      { d: 4, dir: 'in', t: .46, c: c0 },
      { d: 2, dir: 'in', t: .96, c: c0 }
    ];
    [0, 2].forEach(function (i) { devs[i].rows[0].num.textContent = SETS[0].n + 3; });
    devs[2].rows[0].glow.style.opacity = '1';
    devs[0].rows[0].glow.style.opacity = '.7';
    pairs.forEach(function (q) {
      var p = getPacket();
      p.dir = q.dir; p.dev = devs[q.d]; p.lastTxt = -1;
      p.el.style.setProperty('--c', q.c);
      p.tail.style.setProperty('--tc', q.c);
      p.tailRot = 'rotate(' + (devs[q.d].a * 180 / Math.PI + (q.dir === 'out' ? 180 : 0)).toFixed(1) + 'deg)';
      p.busy = true;
      place(p, q.t);
      p.el.style.opacity = '1';
      p.tail.style.opacity = '0';
      p.txt.textContent = cipher();
      devs[q.d].spoke.classList.add('is-hot');
    });
    logRow(EVENTS[3], SETS[3].c, 'Old phone', 'done');
    logRow(EVENTS[1], SETS[1].c, 'Tablet', 'done');
    logRow(EVENTS[2], '#FF8A00', 'Old phone', 'relay');
    logRow(EVENTS[0], SETS[0].c, 'Phone', 'lock');
  }

  if (calm) {
    if (size) still();
    else requestAnimationFrame(function () { measure(); still(); });
    return;
  }

  seed();
  section.classList.add('is-live');
  var onScreen = false;
  function update() { if (onScreen && !document.hidden) start(); else stop(); }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) {
      onScreen = es[0].isIntersecting;
      update();
    }, { rootMargin: '80px 0px' }).observe(stage);
  } else {
    onScreen = true;
  }
  document.addEventListener('visibilitychange', update);
  section.classList.add('is-paused');
  update();
})();
