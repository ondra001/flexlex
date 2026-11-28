/* ══════════════════════════════════════════════════════════════════════
   FlexLex — playable study-mode mockups
   ----------------------------------------------------------------------
   Every tile in the "Study modes" grid opens a phone-framed, self-playing
   recreation of that mode's real session screen. The layouts, colours,
   copy and timings are read off the Flutter source, so what a visitor
   sees here is what they get on the phone:

     Flashcards  flashcard_session_screen.dart   #58CC02 → #43A047
     Write       write_mode_session_screen.dart  #12B6F3
     Multi       multiple_choice_session_screen  #A868F0
     Test        test_mode_session_screen.dart   #14B8A6  (+ hearts)
     Match       match_game_session_screen.dart  #FF9600
     Rush        rush_game_session_screen.dart   #FF4B6E  (+ combo rail)
     Spell       spell_mode_session_screen.dart  #3B82F6
     Learn       learn_mode_session_screen.dart  #4AD66D  (3 phases)
     Story       story_screen.dart               #F0A818

   The chrome every mode shares — gradient icon chip, Nunito title, the
   "n / total" pill, the green→teal→blue GradientProgressBar — comes from
   session_kit.dart / fx_widgets.dart and is built once in `shell()`.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  // Always play: a still frame reads as broken (motion policy, theme.css).
  var reduced = false;

  /* ── The demo set. Same German B1 words as the Story section, so the
        whole page reads as one learner's account. ── */
  var WORDS = [
    { de: 'die Wolke',   en: 'cloud'     },
    { de: 'der Hund',    en: 'dog'       },
    { de: 'laufen',      en: 'to run'    },
    { de: 'der Regen',   en: 'rain'      },
    { de: 'die Straße',  en: 'street'    },
    { de: 'der Baum',    en: 'tree'      },
    { de: 'das Wetter',  en: 'weather'   },
    { de: 'ruhig',       en: 'quiet'     },
    { de: 'plötzlich',   en: 'suddenly'  },
    { de: 'die Erde',    en: 'earth'     }
  ];

  // ─────────────────────────────────────────────────────────────────────
  // A tiny cancellable scheduler. Every demo is an async loop; closing the
  // modal kills the runner, each pending wait resolves once, and the loop
  // exits at its next `if (r.dead) return`. No stray timers, no leaks.
  // ─────────────────────────────────────────────────────────────────────
  function Runner() {
    this.dead = false;
    this._timers = new Set();
    this._pending = new Set();
  }
  Runner.prototype.wait = function (ms) {
    var self = this;
    return new Promise(function (resolve) {
      if (self.dead) { resolve(); return; }
      var id = setTimeout(function () {
        self._timers.delete(id);
        self._pending.delete(resolve);
        resolve();
      }, ms);
      self._timers.add(id);
      self._pending.add(resolve);
    });
  };
  Runner.prototype.kill = function () {
    this.dead = true;
    this._timers.forEach(clearTimeout);
    this._timers.clear();
    // Release every awaiting loop so its frame can be collected.
    this._pending.forEach(function (resolve) { resolve(); });
    this._pending.clear();
  };

  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }
  function sym(name, cls) {
    return '<span class="sym' + (cls ? ' ' + cls : '') + '">' + name + '</span>';
  }
  function shuffled(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  /** Three plausible wrong answers — never the right one. */
  function distractors(correct, n) {
    return shuffled(WORDS.filter(function (w) { return w.en !== correct; }))
      .slice(0, n).map(function (w) { return w.en; });
  }

  /* Shared session chrome: app bar + progress rail + an empty body.
     Returns the parts a demo needs to drive. */
  function shell(mode, opts) {
    opts = opts || {};
    var root = el('div', 'dm');
    root.style.setProperty('--m', mode.color);
    root.style.setProperty('--md', mode.dark);

    var bar = el('div', 'dm__bar');
    bar.innerHTML =
      '<span class="dm__chip">' + sym(mode.icon) + '</span>' +
      '<span class="dm__name">' + mode.name + '</span>' +
      '<span class="dm__grow"></span>' +
      (opts.rightHTML != null ? opts.rightHTML : '<span class="dm__pill">1 / 10</span>');
    root.appendChild(bar);

    if (opts.progress !== false) {
      var prog = el('div', 'dm__prog', '<i></i>');
      root.appendChild(prog);
      root._fill = prog.firstChild;
    }

    var body = el('div', 'dm__body');
    root.appendChild(body);

    root._pill = bar.querySelector('.dm__pill');
    root._body = body;
    return root;
  }

  function setProgress(root, v) {
    if (root._fill) root._fill.style.width = Math.max(1, v * 100) + '%';
  }
  function setPill(root, text) {
    if (!root._pill || root._pill.textContent === text) return;
    root._pill.textContent = text;
  }
  /** A counter that moved gets a small spring, like the app's pill. */
  function bump(node, k) {
    if (!node || !node.animate) return;
    node.animate([{ transform: 'scale(1)' }, { transform: 'scale(' + (k || 1.18) + ')' }, { transform: 'scale(1)' }],
      { duration: 340, easing: 'cubic-bezier(.2, 1.4, .4, 1)' });
  }
  function counter(root, n, total) {
    setPill(root, n + ' / ' + total);
    setProgress(root, n / total);
  }

  /* ── Geometry inside a demo. The phone is zoomed in the sheet (--mpz)
     and scaled mid-morph in the tour, so every rect is divided by the
     root's own on-screen scale: the result is in the root's CSS px. ── */
  function scaleOf(root) {
    var w = root.getBoundingClientRect().width;
    return root.offsetWidth && w ? w / root.offsetWidth : 1;
  }
  function local(root, node) {
    var a = root.getBoundingClientRect(), b = node.getBoundingClientRect(), s = scaleOf(root) || 1;
    return { x: (b.left - a.left) / s, y: (b.top - a.top) / s, w: b.width / s, h: b.height / s };
  }

  var EASE_OUT = 'cubic-bezier(.2, .9, .3, 1)';
  var EASE_SPRING = 'cubic-bezier(.2, 1.35, .4, 1)';

  /* ── The ghost finger: every autoplay press is preceded by a visible
     touch (Android's "show taps" dot), so a press always has a cause. ── */
  function fingerOf(root) {
    var f = root._finger;
    if (!f) {
      f = el('i', 'dm__finger', '<b></b>');
      f.setAttribute('aria-hidden', 'true');
      root.appendChild(f);
      root._finger = f;
    }
    return f;
  }
  function fingerTo(root, x, y, ms, ease) {
    var f = fingerOf(root);
    clearTimeout(f._idle);
    if (!f.classList.contains('on')) {
      // Arrive from below-right, where a right thumb lives.
      f.style.transition = 'none';
      f.style.transform = 'translate(' + (x + 30) + 'px,' + (y + 70) + 'px)';
      void f.offsetWidth;
      f.style.transition = '';
      f.classList.add('on');
    }
    f.style.transitionDuration = ms != null ? ms + 'ms, 180ms' : '';
    f.style.transitionTimingFunction = ease ? ease + ', ease' : '';
    f.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
  }
  function fingerRest(root, after) {
    var f = root._finger;
    if (!f) return;
    clearTimeout(f._idle);
    f._idle = setTimeout(function () { f.classList.remove('on', 'down'); }, after == null ? 620 : after);
  }
  function ripple(root, x, y) {
    var p = el('span', 'dm__ripple');
    p.style.left = x + 'px';
    p.style.top = y + 'px';
    root.appendChild(p);
    setTimeout(function () { p.remove(); }, 560);
  }
  /** Finger travels to `target`, presses it (is-press + ripple), lifts. */
  async function tapAt(r, root, target, o) {
    o = o || {};
    if (r.dead || !target || !target.isConnected) return;
    var tiny = root.offsetWidth < 200;
    var x = 0, y = 0;
    if (!tiny) {
      var p = local(root, target);
      x = p.x + p.w * (o.fx == null ? .5 : o.fx);
      y = p.y + p.h * (o.fy == null ? .56 : o.fy);
      fingerTo(root, x, y);
      await r.wait(o.travel || 400);
      if (r.dead || !target.isConnected) return;
      root._finger.classList.add('down');
      ripple(root, x, y);
    }
    if (!o.noPress) target.classList.add('is-press');
    await r.wait(o.hold || 110);
    if (!o.noPress) target.classList.remove('is-press');
    if (root._finger) root._finger.classList.remove('down');
    if (!o.stay) fingerRest(root);
  }

  /* ── Next question: the old item leaves to the RIGHT, the new one comes
     in from the LEFT (the same direction as /s and the app's Next). Only
     transform + opacity; the update runs while the old item is gone. ── */
  async function advance(r, nodes, update, o) {
    o = o || {};
    var dx = o.dx || 28, tOut = o.out || 180, tIn = o.in || 320;
    nodes = nodes.filter(function (n) { return n && n.animate; });
    var outs = nodes.map(function (n) {
      return n.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateX(' + dx + 'px)', opacity: 0 }],
        { duration: tOut, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'forwards' });
    });
    await r.wait(tOut);
    if (r.dead) return;
    update();
    outs.forEach(function (a) { a.cancel(); });
    var fresh = o.nodes ? o.nodes() : nodes;
    fresh.forEach(function (n) {
      if (n && n.animate && n.isConnected) {
        n.animate([{ transform: 'translateX(-' + dx + 'px)', opacity: 0 }, { transform: 'none', opacity: 1 }],
          { duration: tIn, easing: EASE_OUT, fill: 'backwards' });
      }
    });
    await r.wait(Math.round(tIn * .6));
  }

  /* ── A phone keyboard under the typing modes: on a real phone that is
     what fills the bottom half, and the demo types on it key by key.
     QWERTZ, because the set is German. Hidden where the screen is too
     short for it (container query on .dm__body). ── */
  var KB_ROWS = ['qwertzuiop', 'asdfghjkl', 'yxcvbnm'];
  var KB_BACK = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M9 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6-7z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 9.5l5 5m0-5l-5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  var KB_RET = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M19 6v5a3 3 0 0 1-3 3H6m4-4l-4 4 4 4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function kbHTML() {
    return '<div class="kb" aria-hidden="true">' + KB_ROWS.map(function (row, n) {
      return '<div class="kb__row">' +
        (n === 2 ? '<i class="kb__k kb__k--fn">' + sym('arrow_upward') + '</i>' : '') +
        row.split('').map(function (c) { return '<i class="kb__k" data-k="' + c + '">' + c + '</i>'; }).join('') +
        (n === 2 ? '<i class="kb__k kb__k--fn">' + KB_BACK + '</i>' : '') +
        '</div>';
    }).join('') +
      '<div class="kb__row"><i class="kb__k kb__k--fn kb__k--sm">?123</i>' +
      '<i class="kb__k kb__k--space" data-k=" "></i>' +
      '<i class="kb__k kb__k--fn kb__k--go">' + KB_RET + '</i></div></div>';
  }
  var KB_MAP = { 'ä': 'a', 'ö': 'o', 'ü': 'u', 'ß': 's' };
  function kbFlash(kb, ch) {
    if (!kb || !kb.offsetHeight) return;
    var c = ch.toLowerCase();
    c = KB_MAP[c] || c;
    var key = kb.querySelector('[data-k="' + (c === '"' ? '' : c) + '"]');
    if (!key) return;
    key.classList.remove('on');
    void key.offsetWidth;
    key.classList.add('on');
    clearTimeout(key._t);
    key._t = setTimeout(function () { key.classList.remove('on'); }, 130);
  }

  /** Types `text` into `node` like a person: uneven, with a beat before
      the last letters now and then. Lights the keyboard key per letter. */
  async function typeInto(r, node, text, speed, kb) {
    node.textContent = '';
    var base = speed || 60;
    var pause = text.length > 4 && Math.random() < .45 ? text.length - 2 : -1;
    for (var i = 0; i < text.length; i++) {
      if (r.dead) return;
      if (i === pause) await r.wait(170);
      node.textContent += text[i];
      kbFlash(kb, text[i]);
      await r.wait(base * .8 + Math.random() * base * .7);
    }
  }

  /** The app's "correct answer" chip under a missed field. */
  function correction(node, label, word) {
    node.innerHTML = '<s>' + label + '</s><b>' + word + '</b>';
    node.classList.add('show');
  }

  function sparkle() {
    var s = el('span', 'spark');
    s.innerHTML = '<i></i><i></i><i></i><i></i><i></i><i></i><i></i>';
    return s;
  }

  // ═════════════════════════════════════════════════════════════════════
  // 1 · FLASHCARDS — a real two-card deck. Know flings the card off to
  //     the RIGHT and the next card is dealt up from the stack beneath it;
  //     nothing ever slides back. A visitor can flip, press the buttons or
  //     drag the card themselves.
  // ═════════════════════════════════════════════════════════════════════
  function cardHTML() {
    return '<div class="fc__card">' +
      '<div class="fc__face fc__front">' +
        '<button class="dm__tts" tabindex="-1">' + sym('volume_up') + '</button>' +
        '<div class="fc__word"></div>' +
        '<div class="fc__hint">Tap to reveal</div>' +
      '</div>' +
      '<div class="fc__face fc__back">' +
        '<span class="fc__stamp fc__stamp--ok">Know</span>' +
        '<span class="fc__stamp fc__stamp--no">Don’t know</span>' +
        '<button class="dm__tts" tabindex="-1">' + sym('volume_up') + '</button>' +
        '<div class="fc__word"></div>' +
        '<div class="fc__hint">Answer</div>' +
      '</div>' +
    '</div>';
  }

  async function demoFlashcards(r, root, mode) {
    var body = root._body;
    body.innerHTML =
      '<div class="fc fc--deck">' + cardHTML() + cardHTML() + '</div>' +
      '<div class="dm__row">' +
        '<button class="chunky chunky--red" tabindex="-1">' + sym('close') + 'Don’t know</button>' +
        '<button class="chunky chunky--green" tabindex="-1">' + sym('check') + 'Know</button>' +
      '</div>';

    var deck = body.querySelector('.fc');
    var both = body.querySelectorAll('.fc__card');
    var top = both[1], under = both[0];
    var no = body.querySelector('.chunky--red');
    var yes = body.querySelector('.chunky--green');
    var N = WORDS.length;
    var i = 0, busy = false, manual = false;

    function fill(card, w) {
      card.querySelector('.fc__front .fc__word').textContent = w.de;
      card.querySelector('.fc__back .fc__word').textContent = w.en;
    }
    function roles() {
      top.className = 'fc__card is-top';
      under.className = 'fc__card is-under';
    }
    fill(top, WORDS[0]); fill(under, WORDS[1]); roles();
    counter(root, 1, N);

    function stamps(card, dir, v) {
      var ok = card.querySelector('.fc__stamp--ok'), bad = card.querySelector('.fc__stamp--no');
      ok.style.opacity = dir > 0 ? v : 0;
      bad.style.opacity = dir < 0 ? v : 0;
    }
    function hot(dir) {
      yes.classList.toggle('is-hot', dir > 0);
      no.classList.toggle('is-hot', dir < 0);
    }
    // One transform shape for every state, so WAAPI interpolates each
    // function on its own and a flipped card stays flipped in flight.
    function pose(x, y, rot, flipped) {
      return 'translateX(' + x + ') translateY(' + y + 'px) rotate(' + rot + 'deg) rotateY(' + (flipped ? 180 : 0) + 'deg)';
    }

    // The top card leaves; the under card is dealt up in the same beat.
    function deal(dir, fromX, fromRot) {
      if (busy) return Promise.resolve();
      busy = true;
      var t = top, u = under, flipped = t.classList.contains('is-flipped');
      var start = pose((fromX || 0) + 'px', 0, fromRot || 0, flipped);
      t.classList.add('is-out');
      t.style.transform = start;
      t.style.transition = 'none';
      var out = t.animate([{ transform: start },
        { transform: pose(dir > 0 ? '135%' : '-135%', -22, dir * 18, flipped) }],
        { duration: 380, easing: 'cubic-bezier(.4, .1, .8, .45)', fill: 'forwards' });
      // Promote the under card with a little settle.
      u.style.transition = 'none';
      u.className = 'fc__card is-top';
      if (u.animate) {
        u.animate([
          { transform: 'translateY(22px) scale(.95)' },
          { transform: 'translateY(-4px) scale(1.012)', offset: .62 },
          { transform: 'none' }
        ], { duration: 460, easing: 'cubic-bezier(.25, .8, .35, 1)' });
        var faces = u.querySelectorAll('.fc__face');
        for (var k = 0; k < faces.length; k++) {
          faces[k].animate([{ opacity: .7 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' });
        }
      }
      i++;
      counter(root, (i % N) + 1, N);
      bump(root._pill);
      return new Promise(function (res) {
        setTimeout(function () {
          // Recycle the old top as the new under card, with no transition:
          // it never animates back across the screen.
          out.cancel();
          t.style.transform = '';
          t.className = 'fc__card is-under';
          stamps(t, 0, 0);
          fill(t, WORDS[(i + 1) % N]);
          void t.offsetWidth;
          t.style.transition = '';
          u.style.transition = '';
          top = u; under = t;
          // The new under card rises out of the stack.
          if (t.animate) {
            t.animate([{ transform: 'translateY(42px) scale(.9)', opacity: 0 },
              { transform: 'translateY(22px) scale(.95)', opacity: 1 }],
              { duration: 320, easing: EASE_OUT });
          }
          hot(0);
          busy = false;
          res();
        }, 380);
      });
    }

    // ── Visitor input: tap to flip, buttons, or drag the card itself.
    function flip() { if (!busy) top.classList.toggle('is-flipped'); }
    deck.addEventListener('click', function (e) {
      if (drag && drag.moved) return;
      if (!e.target.closest('.is-top')) return;
      manual = true; flip();
    });
    no.addEventListener('click', function () { manual = true; deal(-1); });
    yes.addEventListener('click', function () { manual = true; deal(1); });

    var drag = null;
    deck.addEventListener('pointerdown', function (e) {
      if (busy || !e.target.closest('.is-top')) return;
      manual = true;
      drag = { x0: e.clientX, y0: e.clientY, dx: 0, moved: false, id: e.pointerId, s: scaleOf(root) || 1 };
    });
    deck.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = (e.clientX - drag.x0) / drag.s;
      if (!drag.moved && Math.abs(dx) < 6) return;
      if (!drag.moved) { drag.moved = true; manual = true; try { deck.setPointerCapture(e.pointerId); } catch (x) {} }
      drag.dx = dx;
      top.style.transition = 'none';
      top.style.transform = pose(dx + 'px', 0, dx / 16, top.classList.contains('is-flipped'));
      var dir = dx > 0 ? 1 : -1;
      stamps(top, dir, Math.min(1, Math.abs(dx) / 70));
      hot(Math.abs(dx) > 50 ? dir : 0);
    });
    function endDrag() {
      if (!drag) return;
      var d = drag;
      setTimeout(function () { if (drag === d) drag = null; }, 0);
      if (!d.moved) return;
      if (Math.abs(d.dx) > 70) { deal(d.dx > 0 ? 1 : -1, d.dx, d.dx / 16); return; }
      // Not far enough: spring home.
      var flipped = top.classList.contains('is-flipped');
      var from = top.style.transform;
      top.style.transform = '';
      top.style.transition = '';
      if (top.animate) top.animate([{ transform: from }, { transform: pose('0px', 0, 0, flipped) }],
        { duration: 380, easing: EASE_SPRING });
      stamps(top, 0, 0); hot(0);
    }
    deck.addEventListener('pointerup', endDrag);
    deck.addEventListener('pointercancel', endDrag);

    // ── Self-play: tap to flip, a beat to read, then a thumb swipe.
    var n = 0;
    await r.wait(700);
    while (!r.dead) {
      if (manual) { manual = false; await r.wait(4500); continue; }
      if (busy) { await r.wait(200); continue; }
      await tapAt(r, root, top, { fy: .78, noPress: true, stay: true, travel: 420 });
      if (r.dead) return;
      if (manual) continue;
      top.classList.add('is-flipped');
      fingerRest(root, 200);
      await r.wait(1250);
      if (r.dead) return;
      if (manual) continue;

      // Every fifth card is a "Don't know": the mirror swipe, to the left.
      var dir = n % 5 === 3 ? -1 : 1;
      n++;
      var p = local(root, top), cx = p.x + p.w * .5, cy = p.y + p.h * .78;
      var reach = p.w * .42 * dir;
      fingerTo(root, cx, cy, 300);
      await r.wait(300);
      if (r.dead) return;
      root._finger.classList.add('down');
      await r.wait(90);
      // The drag: the card follows the thumb, tilts, and the stamp inks in.
      var path = pose(reach + 'px', 0, reach / 16, true);
      top.style.transition = 'none';
      top.style.transform = pose('0px', 0, 0, true);
      void top.offsetWidth;
      var dragA = top.animate([{ transform: pose('0px', 0, 0, true) }, { transform: path }],
        { duration: 520, easing: 'cubic-bezier(.45, 0, .3, 1)', fill: 'forwards' });
      var st = top.querySelector(dir > 0 ? '.fc__stamp--ok' : '.fc__stamp--no');
      st.animate([{ opacity: 0, transform: 'scale(1.4) rotate(' + (dir > 0 ? -12 : 12) + 'deg)' },
        { opacity: 1, transform: 'scale(1) rotate(' + (dir > 0 ? -12 : 12) + 'deg)' }],
        { duration: 300, delay: 200, easing: EASE_SPRING, fill: 'both' });
      fingerTo(root, cx + reach, cy + 6, 520, 'cubic-bezier(.45, 0, .3, 1)');
      setTimeout(function () { hot(dir); }, 260);
      await r.wait(540);
      if (r.dead) return;
      root._finger.classList.remove('down');
      fingerRest(root, 120);
      top.style.transform = path;
      dragA.cancel();
      st.getAnimations().forEach(function (a) { a.cancel(); });
      stamps(top, dir, 1);
      await deal(dir, reach, reach / 16);
      if (r.dead) return;
      await r.wait(650);
    }
  }

  // ═════════════════════════════════════════════════════════════════════
  // 2 · WRITE — prompt card, free-text answer, Check, the keyboard.
  // ═════════════════════════════════════════════════════════════════════
  function fieldHTML(ph) {
    return '<div class="dm__field" data-ph="' + ph + '"><span class="dm__typed"></span><i class="dm__caret"></i>' +
      '<span class="dm__fb"></span></div>';
  }

  async function demoWrite(r, root, mode) {
    var body = root._body;
    body.innerHTML =
      '<div class="pc pc--fill">' +
        '<button class="dm__tts" tabindex="-1">' + sym('volume_up') + '</button>' +
        '<div class="pc__word"></div>' +
      '</div>' +
      '<div class="dm__ans">' + fieldHTML('Type the answer') +
      '<div class="dm__correction"></div></div>' +
      '<button class="chunky chunky--mode" tabindex="-1">' + sym('check') + 'Check</button>' +
      kbHTML();

    var card = body.querySelector('.pc');
    var prompt = body.querySelector('.pc__word');
    var field = body.querySelector('.dm__field');
    var typed = body.querySelector('.dm__typed');
    var fb = body.querySelector('.dm__fb');
    var corr = body.querySelector('.dm__correction');
    var btn = body.querySelector('.chunky');
    var kb = body.querySelector('.kb');
    var N = WORDS.length, i = 0;

    function load() {
      var w = WORDS[i % N];
      prompt.textContent = w.de;
      counter(root, (i % N) + 1, N);
      field.className = 'dm__field is-focus';
      typed.textContent = '';
      fb.innerHTML = '';
      corr.classList.remove('show');
    }
    load();

    await r.wait(600);
    while (!r.dead) {
      var w = WORDS[i % N];
      // Every 4th answer is a near-miss, so the correction state gets shown.
      var wrong = i % 4 === 3;
      await typeInto(r, typed, wrong ? w.en.slice(0, Math.max(2, w.en.length - 2)) + 'n' : w.en, 70, kb);
      if (r.dead) return;
      await r.wait(260);
      await tapAt(r, root, btn);
      if (r.dead) return;

      if (wrong) {
        field.className = 'dm__field is-bad shake';
        fb.innerHTML = sym('cancel');
        correction(corr, 'Correct answer', w.en);
        await r.wait(2000);
      } else {
        field.className = 'dm__field is-ok';
        fb.innerHTML = sym('check_circle');
        await r.wait(1000);
      }
      if (r.dead) return;
      i++;
      await advance(r, [card, typed, fb, corr], load);
      if (r.dead) return;
      await r.wait(380);
    }
  }

  // ═════════════════════════════════════════════════════════════════════
  // 3 · MULTIPLE CHOICE — four ChoiceTiles in the thumb zone, green/red
  //     feedback + sparkle.
  // ═════════════════════════════════════════════════════════════════════
  function optsHTML(choices, right) {
    return choices.map(function (c, n) {
      return '<button class="opt" tabindex="-1" style="--d:' + (n * 55) + 'ms" data-right="' +
        (c === right) + '"><span class="opt__t">' + c + '</span><span class="opt__ico"></span></button>';
    }).join('');
  }
  /** Marks a choice; on a miss the truth lights up a beat later. */
  async function grade(r, opts, picked) {
    var right = picked.dataset.right === 'true';
    opts.classList.add('locked');
    picked.classList.add(right ? 'is-ok' : 'is-bad');
    picked.querySelector('.opt__ico').innerHTML = sym(right ? 'check_circle' : 'cancel');
    if (right) picked.appendChild(sparkle());
    else if (picked.animate) {
      picked.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(7px)' },
        { transform: 'translateX(-5px)' }, { transform: 'translateX(3px)' }, { transform: 'none' }],
        { duration: 380, easing: 'cubic-bezier(.36, .07, .19, .97)' });
    }
    var rest = opts.querySelectorAll('.opt:not(.is-ok):not(.is-bad)');
    if (!right) {
      await r.wait(260);
      var truth = opts.querySelector('[data-right="true"]');
      if (truth) {
        truth.classList.add('is-ok', 'is-truth');
        truth.querySelector('.opt__ico').innerHTML = sym('check_circle');
      }
    }
    for (var k = 0; k < rest.length; k++) {
      if (rest[k].dataset.right !== 'true' || right) rest[k].classList.add('is-dim');
    }
    return right;
  }

  async function demoChoice(r, root, mode) {
    var body = root._body;
    body.innerHTML =
      '<div class="pc pc--fill">' +
        '<button class="dm__tts" tabindex="-1">' + sym('volume_up') + '</button>' +
        '<div class="pc__word"></div>' +
      '</div>' +
      '<div class="opts opts--bottom"></div>';

    var card = body.querySelector('.pc');
    var prompt = body.querySelector('.pc__word');
    var opts = body.querySelector('.opts');
    var N = WORDS.length, i = 0, n = 0, manualHold = false;

    function deal() {
      var w = WORDS[i % N];
      prompt.textContent = w.de;
      counter(root, (i % N) + 1, N);
      opts.className = 'opts opts--bottom';
      opts.innerHTML = optsHTML(shuffled(distractors(w.en, 3).concat([w.en])), w.en);
    }
    opts.addEventListener('click', function (e) {
      var b = e.target.closest('.opt');
      if (!b || opts.classList.contains('locked')) return;
      manualHold = true;
      grade(r, opts, b);
    });

    deal();
    await r.wait(600);
    while (!r.dead) {
      await r.wait(800);
      if (r.dead) return;
      if (!opts.classList.contains('locked')) {
        var tiles = Array.prototype.slice.call(opts.children);
        // Mostly right, now and then wrong: a demo that never misses never
        // shows the red state.
        var pick = n++ % 4 === 2
          ? shuffled(tiles.filter(function (t) { return t.dataset.right !== 'true'; }))[0]
          : opts.querySelector('[data-right="true"]');
        await tapAt(r, root, pick, { fx: .35 });
        if (r.dead) return;
        if (!opts.classList.contains('locked')) {
          var ok = await grade(r, opts, pick);
          await r.wait(ok ? 900 : 1400);
        } else await r.wait(1400);
      } else {
        await r.wait(manualHold ? 1800 : 600);
      }
      manualHold = false;
      if (r.dead) return;
      i++;
      await advance(r, [card, opts], deal);
    }
  }

  // ═════════════════════════════════════════════════════════════════════
  // 4 · TEST — the mixed exam: True/False → Multiple choice → Write →
  //     Connect, graded at the end, with hearts in the app bar.
  // ═════════════════════════════════════════════════════════════════════
  async function demoTest(r, root, mode) {
    var body = root._body;
    var hearts = root.querySelector('.dm__hearts');
    var q = 0, round = 0, lives = 5;
    var TOTAL = 4;   // one demo test = one of each question type

    function head(label) { return '<div class="tq">' + label + '</div>'; }
    function setHearts(n) {
      lives = n;
      if (hearts) hearts.innerHTML = sym('favorite') + n;
    }

    async function trueFalse() {
      var w = WORDS[q % WORDS.length];
      var lie = Math.random() > 0.5;
      var shown = lie ? distractors(w.en, 1)[0] : w.en;
      // One run in three is a deliberate slip, which costs a heart.
      var slip = round % 3 === 1;
      body.innerHTML =
        head('True or False?') +
        '<div class="pc pc--fill"><div class="pc__word">' + w.de + '</div>' +
          '<div class="pc__arrow">' + sym('arrow_downward') + '</div>' +
          '<div class="pc__word pc__word--alt">' + shown + '</div></div>' +
        '<div class="dm__row dm__row--tf">' +
          '<button class="tf tf--t" tabindex="-1">' + sym('check') + 'True</button>' +
          '<button class="tf tf--f" tabindex="-1">' + sym('close') + 'False</button>' +
        '</div>' +
        '<div class="tq__verdict"></div>';
      await r.wait(1100);
      if (r.dead) return;
      var truthSel = lie ? '.tf--f' : '.tf--t';
      var hit = body.querySelector(slip ? (lie ? '.tf--t' : '.tf--f') : truthSel);
      await tapAt(r, root, hit);
      if (r.dead) return;
      var v = body.querySelector('.tq__verdict');
      if (!slip) {
        hit.classList.add('is-on', 'is-right');
        v.innerHTML = sym('check_circle') + 'Correct!';
        v.className = 'tq__verdict show ok';
      } else {
        hit.classList.add('is-on', 'is-wrong');
        hit.animate && hit.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' },
          { transform: 'translateX(6px)' }, { transform: 'translateX(-3px)' }, { transform: 'none' }],
          { duration: 360, easing: 'cubic-bezier(.36, .07, .19, .97)' });
        v.innerHTML = sym('cancel') + 'Not quite — it was ' + (lie ? 'False' : 'True');
        v.className = 'tq__verdict show bad';
        setHearts(Math.max(1, lives - 1));
        if (hearts && hearts.animate) {
          hearts.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.35)', color: '#FF8A8A' }, { transform: 'scale(1)' }],
            { duration: 460, easing: EASE_SPRING });
        }
      }
      await r.wait(slip ? 1600 : 1200);
    }

    async function multi() {
      var w = WORDS[(q + 3) % WORDS.length];
      body.innerHTML =
        head('Choose the translation') +
        '<div class="pc pc--fill"><div class="pc__word">' + w.de + '</div></div>' +
        '<div class="opts opts--bottom">' + optsHTML(shuffled(distractors(w.en, 3).concat([w.en])), w.en) + '</div>';
      await r.wait(1200);
      if (r.dead) return;
      var right = body.querySelector('[data-right="true"]');
      await tapAt(r, root, right, { fx: .35 });
      if (r.dead) return;
      await grade(r, body.querySelector('.opts'), right);
      await r.wait(1100);
    }

    async function write() {
      var w = WORDS[(q + 6) % WORDS.length];
      body.innerHTML =
        head('Write the translation') +
        '<div class="pc pc--fill"><div class="pc__word">' + w.de + '</div></div>' +
        fieldHTML('Type the answer').replace('dm__field"', 'dm__field is-focus"') +
        '<button class="chunky chunky--mode" tabindex="-1">' + sym('check') + 'Check</button>' +
        kbHTML();
      await r.wait(550);
      await typeInto(r, body.querySelector('.dm__typed'), w.en, 70, body.querySelector('.kb'));
      if (r.dead) return;
      await r.wait(240);
      await tapAt(r, root, body.querySelector('.chunky'));
      if (r.dead) return;
      body.querySelector('.dm__field').className = 'dm__field is-ok';
      body.querySelector('.dm__fb').innerHTML = sym('check_circle');
      await r.wait(1100);
    }

    async function connect() {
      var picks = shuffled(WORDS).slice(0, 4);
      var right = shuffled(picks);
      body.innerHTML =
        head('Match the pairs') +
        '<div class="cn">' +
          '<svg class="cn__wires" aria-hidden="true"></svg>' +
          '<div class="cn__col">' + picks.map(function (w, n) {
            return '<div class="cn__item" data-l="' + n + '">' + w.de + '</div>';
          }).join('') + '</div>' +
          '<div class="cn__col">' + right.map(function (w, n) {
            return '<div class="cn__item" data-r="' + n + '">' + w.en + '</div>';
          }).join('') + '</div>' +
        '</div>' +
        '<button class="chunky chunky--mode is-dim" tabindex="-1">Submit</button>';

      var wires = body.querySelector('.cn__wires');
      var lefts = body.querySelectorAll('[data-l]');
      var rights = body.querySelectorAll('[data-r]');
      await r.wait(500);
      for (var n = 0; n < picks.length; n++) {
        if (r.dead) return;
        var L = lefts[n];
        var R = rights[right.indexOf(picks[n])];
        await tapAt(r, root, L, { travel: 340, noPress: true, stay: true });
        if (r.dead) return;
        L.classList.add('is-on');
        await tapAt(r, root, R, { travel: 360, noPress: true, stay: n < picks.length - 1 });
        if (r.dead) return;
        R.classList.add('is-on');
        L.classList.replace('is-on', 'is-tied');
        R.classList.replace('is-on', 'is-tied');
        drawWire(wires, L, R);
        await r.wait(160);
      }
      var sub = body.querySelector('.chunky');
      sub.classList.remove('is-dim');
      await r.wait(500);
      await tapAt(r, root, sub);
      await r.wait(260);
    }

    /* A soft S-curve per pair, in the wire layer's own coordinate space,
       with a dot at each end; drawn on like a pen stroke. */
    function drawWire(svg, a, b) {
      var root2 = svg.parentNode;
      var A = local(root2, a), B = local(root2, b);
      var x1 = A.x + A.w, y1 = A.y + A.h / 2, x2 = B.x, y2 = B.y + B.h / 2;
      var ns = 'http://www.w3.org/2000/svg';
      var path = document.createElementNS(ns, 'path');
      var k = Math.max(14, (x2 - x1) * .55);
      path.setAttribute('d', 'M' + x1 + ' ' + y1 + ' C' + (x1 + k) + ' ' + y1 + ' ' + (x2 - k) + ' ' + y2 + ' ' + x2 + ' ' + y2);
      path.setAttribute('class', 'cn__wire');
      svg.appendChild(path);
      var len = path.getTotalLength ? path.getTotalLength() : 200;
      path.style.strokeDasharray = len;
      path.style.strokeDashoffset = len;
      [[x1, y1], [x2, y2]].forEach(function (p) {
        var c = document.createElementNS(ns, 'circle');
        c.setAttribute('cx', p[0]); c.setAttribute('cy', p[1]); c.setAttribute('r', 4);
        c.setAttribute('class', 'cn__end');
        svg.appendChild(c);
      });
    }

    /* The end of the test: a graded result, as the app shows it. */
    async function results() {
      var score = TOTAL - (5 - lives);
      body.innerHTML =
        '<div class="tr">' +
          '<div class="tr__ring"><svg viewBox="0 0 100 100" aria-hidden="true">' +
            '<circle cx="50" cy="50" r="42" class="tr__track"/>' +
            '<circle cx="50" cy="50" r="42" class="tr__arc" pathLength="100"/></svg>' +
            '<b class="tr__pct">0%</b></div>' +
          '<div class="tr__title">Test complete</div>' +
          '<div class="tr__score">Score <b>' + score + '</b> / ' + TOTAL + '</div>' +
        '</div>' +
        '<button class="chunky chunky--mode" tabindex="-1">' + sym('checklist') + 'Review answers</button>';
      setPill(root, TOTAL + ' / ' + TOTAL);
      setProgress(root, 1);
      var arc = body.querySelector('.tr__arc'), pct = body.querySelector('.tr__pct');
      var target = Math.round(score / TOTAL * 100);
      if (arc.animate) {
        arc.animate([{ strokeDashoffset: 100 }, { strokeDashoffset: 100 - target }],
          { duration: 900, easing: 'cubic-bezier(.3, .8, .3, 1)', fill: 'forwards' });
      } else arc.style.strokeDashoffset = 100 - target;
      var t0 = Date.now();
      while (!r.dead) {
        var p = Math.min(1, (Date.now() - t0) / 900);
        pct.textContent = Math.round(target * (1 - Math.pow(1 - p, 3))) + '%';
        if (p >= 1) break;
        await r.wait(40);
      }
      await r.wait(900);
      await tapAt(r, root, body.querySelector('.chunky'));
      await r.wait(700);
    }

    var steps = [trueFalse, multi, write, connect];
    var first = true;
    while (!r.dead) {
      var k = q % steps.length;
      var task = steps[k];
      var go = function () { counter(root, k + 1, TOTAL); };
      if (first) { go(); first = false; await task(); }
      else {
        // The whole question slides: out right, the next one in from the left.
        var pending = null;
        await advance(r, [body], function () { go(); pending = task(); }, { dx: 26, out: 200, in: 340 });
        await pending;
      }
      if (r.dead) return;
      q++;
      if (q % steps.length === 0) {
        round++;
        await advance(r, [body], function () { pending = results(); }, { dx: 26, out: 200, in: 360 });
        await pending;
        if (r.dead) return;
        setHearts(5);
      }
      await r.wait(300);
    }
  }

  // ═════════════════════════════════════════════════════════════════════
  // 5 · MATCH — the fixed full-screen mixed grid. Tiles never move; a
  //     matched pair pops and vanishes in place.
  // ═════════════════════════════════════════════════════════════════════
  async function demoMatch(r, root, mode) {
    var body = root._body;
    body.classList.add('dm__body--flush');

    var picks, grid, sel, lock, matched, t0, timer, done = false, best = 0, userAt = 0;
    // A visitor playing the board owns it: the autoplay stands down while
    // they tap (and drops any half-made pick of its own).
    function userBusy() { return Date.now() - userAt < 4000; }

    function fmt(s) {
      return s < 60 ? s.toFixed(1) + 's' : Math.floor(s / 60) + ':' + ('0' + Math.floor(s % 60)).slice(-2);
    }
    function deal() {
      picks = shuffled(WORDS).slice(0, 6);
      var tiles = shuffled(picks.reduce(function (acc, w, n) {
        return acc.concat([{ i: n, t: w.de }, { i: n, t: w.en }]);
      }, []));
      matched = 0; sel = null; lock = false; done = false;
      body.innerHTML = '<div class="mg"></div>';
      grid = body.querySelector('.mg');
      tiles.forEach(function (tile, n) {
        var b = el('button', 'mg__t', '<span>' + tile.t + '</span>');
        b.tabIndex = -1;
        b.dataset.i = tile.i;
        b.style.setProperty('--d', (n * 26) + 'ms');
        b.addEventListener('click', function () {
          userAt = Date.now();
          // A half-made autoplay pick never captures the visitor's tap.
          if (sel && sel._auto) { sel.classList.remove('is-sel'); sel._auto = false; sel = null; }
          tap(b);
        });
        grid.appendChild(b);
      });
      // Once dealt, the entrance animation is dropped: a class change can
      // never replay it (a miss used to blink both tiles out and back).
      var g = grid;
      setTimeout(function () { g.classList.add('is-dealt'); }, 340 + tiles.length * 26);
      setProgress(root, 0);
      t0 = Date.now();
    }

    function shake(b) {
      if (!b.animate) return;
      b.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' },
        { transform: 'translateX(-4px)' }, { transform: 'translateX(3px)' }, { transform: 'none' }],
        { duration: 360, easing: 'cubic-bezier(.36, .07, .19, .97)' });
    }
    function vanish(b) {
      b.classList.add('gone');
      if (!b.animate) return;
      b.appendChild(sparkle());
      b.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(1.08)', opacity: 1, offset: .35 },
        { transform: 'scale(.3)', opacity: 0 }],
        { duration: 380, easing: 'cubic-bezier(.5, 0, .75, 0)', fill: 'forwards' });
    }

    function tap(b) {
      if (lock || done || b.classList.contains('gone') || b === sel) return;
      if (!sel) { sel = b; b.classList.add('is-sel'); return; }
      lock = true;
      var hit = sel.dataset.i === b.dataset.i;
      var a = sel; sel = null;
      a.classList.remove('is-sel');
      a.classList.add(hit ? 'is-ok' : 'is-bad');
      b.classList.add(hit ? 'is-ok' : 'is-bad');
      if (!hit) { shake(a); shake(b); }
      setTimeout(function () {
        if (hit) {
          vanish(a); vanish(b);
          matched++;
          setProgress(root, matched / picks.length);
          if (matched >= picks.length) finish();
        }
        a.classList.remove('is-bad');
        b.classList.remove('is-bad');
        lock = false;
      }, hit ? 200 : 460);
    }

    function finish() {
      done = true;
      var s = (Date.now() - t0) / 1000;
      setPill(root, fmt(s));
      var beat = best && s < best;
      best = best ? Math.min(best, s) : s;
      var chip = el('div', 'mg__done',
        sym('emoji_events') + '<span>Cleared in ' + fmt(s) + (beat ? '<em>New best</em>' : '') + '</span>');
      body.appendChild(chip);
    }

    deal();
    setPill(root, '0.0s');

    // The app bar shows a live stopwatch instead of a question counter.
    timer = setInterval(function () {
      if (r.dead) { clearInterval(timer); return; }
      if (!done) setPill(root, fmt((Date.now() - t0) / 1000));
    }, 100);

    await r.wait(700);
    while (!r.dead) {
      await r.wait(380);
      if (r.dead) break;
      if (done) {
        await r.wait(1700);
        if (r.dead) break;
        var c = body.querySelector('.mg__done');
        if (c && c.animate) {
          c.animate([{ opacity: 1, transform: 'translate(-50%, -50%)' }, { opacity: 0, transform: 'translate(-50%, -50%) scale(.9)' }],
            { duration: 200, easing: 'ease-in', fill: 'forwards' });
          grid.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' });
          await r.wait(210);
        }
        deal();
        await r.wait(500);
        continue;
      }
      if (lock || sel || userBusy()) continue;
      // Pick a live pair and tap both halves, with a stumble now and then.
      var live = Array.prototype.slice.call(grid.children)
        .filter(function (n) { return n.classList.contains('mg__t') && !n.classList.contains('gone'); });
      if (live.length < 2) continue;
      var first = shuffled(live)[0];
      await tapAt(r, root, first, { stay: true, noPress: true, travel: 360 });
      if (r.dead) break;
      if (userBusy() || sel || lock) { fingerRest(root, 0); continue; }
      tap(first);
      first._auto = true;
      await r.wait(220);
      var partner = live.filter(function (n) {
        return n !== first && n.dataset.i === first.dataset.i;
      })[0];
      var miss = live.length > 4 && Math.random() < 0.22;
      var second = (miss
        ? shuffled(live.filter(function (n) { return n !== first && n !== partner; }))[0]
        : partner) || partner;
      await tapAt(r, root, second, { noPress: true, travel: 380 });
      if (r.dead) break;
      if (userBusy()) {
        // The visitor stepped in mid-pair: let go of the autoplay's pick.
        if (sel === first) { first.classList.remove('is-sel'); sel = null; }
        first._auto = false;
        continue;
      }
      first._auto = false;
      if (sel !== first) continue;
      tap(second);
      await r.wait(miss ? 520 : 260);
    }
    clearInterval(timer);
  }

  // ═════════════════════════════════════════════════════════════════════
  // 6 · RUSH — the word slides toward a dashed miss gate; answer before it
  //     crosses. Score, three shields, and a combo rail feeding the
  //     multiplier.
  // ═════════════════════════════════════════════════════════════════════
  async function demoRush(r, root, mode) {
    var body = root._body;
    body.innerHTML =
      '<div class="rush__rail"><i></i></div>' +
      '<div class="rush__combo"></div>' +
      '<div class="rush__track">' +
        '<div class="rush__zone"></div>' +
        '<div class="rush__gate"></div>' +
        '<div class="rush__card"><span></span></div>' +
        '<div class="rush__pop"></div>' +
      '</div>' +
      '<div class="rush__missed"></div>' +
      fieldHTML('Type fast!').replace('dm__field"', 'dm__field is-focus"') +
      kbHTML();

    var railFill = body.querySelector('.rush__rail i');
    var comboLbl = body.querySelector('.rush__combo');
    var track = body.querySelector('.rush__track');
    var zone = body.querySelector('.rush__zone');
    var gate = body.querySelector('.rush__gate');
    var card = body.querySelector('.rush__card');
    var word = card.querySelector('span');
    var pop = body.querySelector('.rush__pop');
    var missed = body.querySelector('.rush__missed');
    var field = body.querySelector('.dm__field');
    var typed = body.querySelector('.dm__typed');
    var kb = body.querySelector('.kb');

    var score = 0, combo = 0, lives = 3, i = 0, runs = 0;
    var X0 = -4, X1 = 78;

    function chrome() {
      var sc = root.querySelector('.rush__score');
      if (sc._v !== score) { var up = score > (sc._v || 0); sc._v = score; sc.textContent = score.toLocaleString('en-US'); if (up) bump(sc, 1.25); }
      var shields = root.querySelectorAll('.rush__shield');
      for (var n = 0; n < shields.length; n++) {
        shields[n].classList.toggle('off', n >= lives);
      }
    }
    function mult() { return combo >= 15 ? 3 : combo >= 10 ? 2 : combo >= 5 ? 1.5 : 1; }
    function railUpdate() {
      var m = mult();
      railFill.style.width = Math.min(1, combo / 15) * 100 + '%';
      railFill.classList.toggle('hot', m > 1);
      comboLbl.textContent = combo === 0 ? ''
        : (m > 1 ? '×' + m + '  ·  ' : '') + combo + ' in a row';
      comboLbl.classList.toggle('hot', m > 1);
    }
    function floatPop(text, bad) {
      var t = local(track, word);
      pop.style.left = (t.x + t.w / 2) + 'px';
      pop.style.top = (t.y - 6) + 'px';
      pop.textContent = text;
      pop.className = 'rush__pop';
      void pop.offsetWidth;
      pop.className = 'rush__pop show' + (bad ? ' bad' : '');
    }
    // Where the card is now, as the --x fraction (the carrier trick needs
    // a fraction, never a pixel transform).
    function freeze(t0, run) {
      var f = Math.min(1, (performance.now() - t0) / run);
      card.style.transition = 'none';
      card.style.setProperty('--x', (X0 + (X1 - X0) * f).toFixed(2) + '%');
    }

    chrome(); railUpdate();

    while (!r.dead) {
      var w = WORDS[i % WORDS.length];
      word.textContent = w.de;
      missed.classList.remove('show');
      field.className = 'dm__field is-focus';
      typed.textContent = '';
      card.classList.remove('hit', 'gone');
      card.style.transition = 'none';
      card.style.setProperty('--x', X0 + '%');
      // Force a reflow so the reset position lands before the run starts.
      void card.offsetWidth;
      if (word.animate) {
        word.animate([{ opacity: 0, scale: '.86' }, { opacity: 1, scale: '1.04', offset: .7 }, { opacity: 1, scale: '1' }],
          { duration: 260, easing: 'ease-out' });
      }

      var lost = runs++ % 5 === 3;
      var run = 3400;
      var t0 = performance.now();
      card.style.transition = 'transform ' + run + 'ms linear';
      card.style.setProperty('--x', X1 + '%');

      // Type the answer partway down the track.
      await r.wait(lost ? 700 : 950);
      if (r.dead) return;
      await typeInto(r, typed, lost ? w.en.slice(0, 2) : w.en, 72, kb);
      if (r.dead) return;

      if (lost) {
        // Hesitate, and the card reaches the gate: the miss lands only when
        // its front edge actually crosses the dashed line.
        while (!r.dead && performance.now() - t0 < run + 200) {
          var c = word.getBoundingClientRect(), g = gate.getBoundingClientRect();
          if (c.right >= g.left + 2) break;
          await r.wait(40);
        }
        if (r.dead) return;
        freeze(t0, run);
        gate.classList.add('is-hit');
        zone.classList.add('is-hit');
        setTimeout(function () { gate.classList.remove('is-hit'); zone.classList.remove('is-hit'); }, 420);
        combo = 0; lives = Math.max(0, lives - 1);
        floatPop('miss', true);
        card.classList.add('gone');
        field.className = 'dm__field is-bad shake';
        missed.innerHTML = 'Missed — the answer was <b>' + w.en + '</b>';
        missed.classList.add('show');
        chrome(); railUpdate();
        await r.wait(1500);
        if (r.dead) return;
        if (lives === 0) {
          missed.innerHTML = 'Run over · <b>' + score.toLocaleString('en-US') + '</b> points';
          await r.wait(1300);
          score = 0; lives = 3; combo = 0;
          chrome(); railUpdate();
        }
      } else {
        await r.wait(200);
        if (r.dead) return;
        freeze(t0, run);
        combo++;
        var pts = Math.round(100 * mult());
        score += pts;
        card.classList.add('hit');
        field.className = 'dm__field is-ok';
        floatPop('+' + pts + (mult() > 1 ? '  ×' + mult() : ''), false);
        chrome(); railUpdate();
        await r.wait(620);
      }
      if (r.dead) return;
      i++;
    }
  }

  // ═════════════════════════════════════════════════════════════════════
  // 7 · SPELL — hear it, spell it. No text prompt unless you ask for one.
  // ═════════════════════════════════════════════════════════════════════
  async function demoSpell(r, root, mode) {
    var body = root._body;
    body.innerHTML =
      '<div class="pc pc--spell pc--fill">' +
        '<button class="sp__speak" tabindex="-1">' + sym('volume_up') + '<i></i><i></i>' +
          '<span class="sp__eq"><b></b><b></b><b></b><b></b></span></button>' +
        '<div class="sp__label">Listen and spell</div>' +
        '<button class="sp__hint" tabindex="-1">' + sym('lightbulb') + 'Show hint</button>' +
        '<div class="sp__hinttext"></div>' +
      '</div>' +
      '<div class="dm__ans">' + fieldHTML('Spell the word') +
      '<div class="dm__correction"></div></div>' +
      '<button class="chunky chunky--mode" tabindex="-1">' + sym('check') + 'Check</button>' +
      kbHTML();

    var card = body.querySelector('.pc');
    var speak = body.querySelector('.sp__speak');
    var hintBtn = body.querySelector('.sp__hint');
    var hintTxt = body.querySelector('.sp__hinttext');
    var field = body.querySelector('.dm__field');
    var typed = body.querySelector('.dm__typed');
    var fb = body.querySelector('.dm__fb');
    var corr = body.querySelector('.dm__correction');
    var btn = body.querySelector('.chunky');
    var kb = body.querySelector('.kb');
    var N = WORDS.length, i = 0;

    function showHint() {
      hintBtn.classList.add('is-used');
      hintTxt.textContent = WORDS[i % N].en;
      hintTxt.classList.add('show');
    }
    hintBtn.addEventListener('click', showHint);

    function load() {
      counter(root, (i % N) + 1, N);
      field.className = 'dm__field';
      typed.textContent = ''; fb.innerHTML = '';
      corr.classList.remove('show');
      hintBtn.classList.remove('is-used');
      hintTxt.classList.remove('show');
    }
    load();
    await r.wait(500);

    while (!r.dead) {
      var w = WORDS[i % N];
      speak.classList.add('ring');
      await r.wait(1100);
      speak.classList.remove('ring');
      if (r.dead) return;

      // Every third word, the learner asks for the hint first.
      if (i % 3 === 1) {
        await tapAt(r, root, hintBtn);
        if (r.dead) return;
        showHint();
        await r.wait(700);
      }

      field.classList.add('is-focus');
      var slip = i % 5 === 4;
      await typeInto(r, typed, slip ? w.de.replace('ß', 'ss').slice(0, -1) : w.de, 88, kb);
      if (r.dead) return;
      await r.wait(260);
      await tapAt(r, root, btn);
      if (r.dead) return;

      if (slip) {
        field.className = 'dm__field is-bad shake';
        fb.innerHTML = sym('cancel');
        correction(corr, 'Correct spelling', w.de);
        await r.wait(2000);
      } else {
        field.className = 'dm__field is-ok';
        fb.innerHTML = sym('check_circle');
        await r.wait(1000);
      }
      if (r.dead) return;
      i++;
      await advance(r, [card, typed, fb, corr], load);
      if (r.dead) return;
      await r.wait(260);
    }
  }

  // ═════════════════════════════════════════════════════════════════════
  // 8 · LEARN — every word walks the same three steps before it counts as
  //     mastered: see it, choose it, write it.
  // ═════════════════════════════════════════════════════════════════════
  async function demoLearn(r, root, mode) {
    var body = root._body;
    var phases = [
      { icon: 'style', label: 'Flashcard' },
      { icon: 'quiz', label: 'Choose' },
      { icon: 'stylus_note', label: 'Write' }
    ];
    var phase = 0, round = 1, mastered = 0, streak = 0;
    var N = WORDS.length;

    // The stepper is built once; phases only move classes, so the link
    // fills and the dot pops instead of being re-rendered.
    body.innerHTML =
      '<div class="ph">' + phases.map(function (p, n) {
        return (n ? '<div class="ph__link"><i></i></div>' : '') +
          '<div class="ph__step"><span class="ph__dot">' + sym(p.icon) + '</span>' +
          '<span class="ph__lbl">' + p.label + '</span></div>';
      }).join('') + '</div>' +
      '<div class="ph__round">ROUND 1</div>' +
      '<div class="ph__streak">' + sym('local_fire_department') + '<b>0</b></div>' +
      '<div class="ln"></div>';
    var stage = body.querySelector('.ln');
    var steps = body.querySelectorAll('.ph__step');
    var links = body.querySelectorAll('.ph__link');
    var roundLbl = body.querySelector('.ph__round');
    var streakChip = body.querySelector('.ph__streak');

    function stepper() {
      for (var n = 0; n < steps.length; n++) {
        var was = steps[n].classList.contains('done');
        steps[n].classList.toggle('now', n === phase);
        steps[n].classList.toggle('done', n < phase);
        var dot = steps[n].querySelector('.ph__dot');
        var want = n < phase ? 'check' : phases[n].icon;
        if (dot.textContent !== want) dot.innerHTML = sym(want);
        if (n < phase && !was && dot.animate) {
          dot.animate([{ transform: 'scale(.6)' }, { transform: 'scale(1.15)' }, { transform: 'scale(1)' }],
            { duration: 420, easing: EASE_SPRING });
        }
      }
      for (var k = 0; k < links.length; k++) links[k].classList.toggle('on', k + 1 <= phase);
      roundLbl.textContent = 'ROUND ' + round;
      streakChip.classList.toggle('show', streak >= 3);
      streakChip.querySelector('b').textContent = streak;
    }

    function build() {
      var w = WORDS[mastered % N];
      if (phase === 0) {
        stage.innerHTML = '<div class="fc">' + cardHTML() + '</div>' +
          '<button class="chunky chunky--mode" tabindex="-1">Got it</button>';
        var c = stage.querySelector('.fc__card');
        c.querySelector('.fc__front .fc__word').textContent = w.de;
        c.querySelector('.fc__back .fc__word').textContent = w.en;
        c.addEventListener('click', function () { c.classList.toggle('is-flipped'); });
      } else if (phase === 1) {
        stage.innerHTML = '<div class="pc pc--fill"><div class="pc__word">' + w.de + '</div></div>' +
          '<div class="opts opts--bottom">' + optsHTML(shuffled(distractors(w.en, 3).concat([w.en])), w.en) + '</div>';
      } else {
        stage.innerHTML = '<div class="pc pc--fill"><div class="pc__word">' + w.de + '</div></div>' +
          fieldHTML('Type the answer').replace('dm__field"', 'dm__field is-focus"') +
          '<button class="chunky chunky--mode" tabindex="-1">' + sym('check') + 'Check</button>' +
          kbHTML();
      }
      stepper();
    }

    counter(root, 0, N);
    build();
    await r.wait(600);

    while (!r.dead) {
      var w = WORDS[mastered % N];
      if (phase === 0) {
        var fcard = stage.querySelector('.fc__card');
        await r.wait(500);
        await tapAt(r, root, fcard, { fy: .78, noPress: true });
        if (r.dead) return;
        fcard.classList.add('is-flipped');
        await r.wait(1200);
        await tapAt(r, root, stage.querySelector('.chunky'));
        if (r.dead) return;
        await r.wait(160);
      } else if (phase === 1) {
        await r.wait(900);
        if (r.dead) return;
        var right = stage.querySelector('[data-right="true"]');
        await tapAt(r, root, right, { fx: .35 });
        if (r.dead) return;
        await grade(r, stage.querySelector('.opts'), right);
        await r.wait(900);
      } else {
        await r.wait(450);
        await typeInto(r, stage.querySelector('.dm__typed'), w.en, 70, stage.querySelector('.kb'));
        if (r.dead) return;
        await r.wait(240);
        await tapAt(r, root, stage.querySelector('.chunky'));
        if (r.dead) return;
        stage.querySelector('.dm__field').className = 'dm__field is-ok';
        stage.querySelector('.dm__fb').innerHTML = sym('check_circle');
        await r.wait(700);
        if (r.dead) return;
        // Survived all three: mastered.
        mastered++; streak++;
        phase = 3; stepper();
        counter(root, mastered, N);
        bump(root._pill, 1.25);
        var toast = el('div', 'ln__toast', sym('workspace_premium') + '<span>Mastered · ' + w.de + '</span>');
        // The toast takes the prompt card's place (the word it names was
        // just there), instead of sitting across the card's edge.
        var pcard = stage.querySelector('.pc');
        if (pcard) {
          var pq = local(stage, pcard);
          toast.style.top = (pq.y + pq.h / 2).toFixed(1) + 'px';
          var pw = pcard.querySelector('.pc__word');
          if (pw && pw.animate) pw.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.92)' }],
            { duration: 220, easing: 'ease-in', fill: 'forwards' });
        }
        stage.appendChild(toast);
        await r.wait(1300);
        if (r.dead) return;
      }

      phase++;
      if (phase > 2) {
        phase = 0;
        if (mastered >= N) { mastered = 0; round++; streak = 0; counter(root, 0, N); }
      }
      await advance(r, [stage], build, { dx: 26, out: 190, in: 340 });
    }
  }

  // ═════════════════════════════════════════════════════════════════════
  // 9 · STORY — the ninth mode. Your words, written into one short story
  //     at your level, tappable for an on-device translation.
  // ═════════════════════════════════════════════════════════════════════
  async function demoStory(r, root, mode) {
    var body = root._body;
    var parts = [
      { t: 'Am Morgen war der Himmel grau und eine schwere ' },
      { t: 'Wolke', w: 'cloud' },
      { t: ' hing über der Stadt. Mein ' },
      { t: 'Hund', w: 'dog' },
      { t: ' wollte trotzdem nach draußen. Wir mussten schnell ' },
      { t: 'laufen', w: 'to run' },
      { t: ', denn ' },
      { t: 'plötzlich', w: 'suddenly' },
      { t: ' begann der ' },
      { t: 'Regen', w: 'rain' },
      { t: '. Die ' },
      { t: 'Straße', w: 'street' },
      { t: ' wurde in einer Minute nass. Wir versteckten uns unter einem ' },
      { t: 'Baum', w: 'tree' },
      { t: ' und warteten, bis das ' },
      { t: 'Wetter', w: 'weather' },
      { t: ' wieder ' },
      { t: 'ruhig', w: 'quiet' },
      { t: ' war.' }
    ];

    body.innerHTML =
      '<div class="st__meta"><span class="st__badge">B1</span>' +
        '<span class="st__chips">' + WORDS.slice(0, 6).map(function (w) {
          return '<span class="st__chip">' + w.de.replace(/^(der|die|das) /, '') + '</span>';
        }).join('') + '</span></div>' +
      '<div class="st__hint">' + sym('touch_app') + 'Tap a word to translate</div>' +
      '<div class="st__card"><p class="st__text"></p>' +
        '<div class="st__tip" aria-hidden="true"><s>On device</s><b></b></div></div>';

    var text = body.querySelector('.st__text');
    var cardEl = body.querySelector('.st__card');
    var tip = body.querySelector('.st__tip');
    var tipWord = tip.querySelector('b');

    function paint(upto) {
      text.innerHTML = '';
      var used = 0;
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        var slice = upto == null ? p.t : p.t.slice(0, Math.max(0, upto - used));
        used += p.t.length;
        if (!slice) { if (upto != null && used > upto) break; continue; }
        if (p.w) {
          var b = el('b', 'st__w', slice);
          b.dataset.t = p.w;
          b.tabIndex = 0;
          text.appendChild(b);
        } else {
          text.appendChild(document.createTextNode(slice));
        }
        if (upto != null && used > upto) break;
      }
    }

    // The translation bubble, inside the phone, pointing at the word.
    var openW = null;
    function showTip(w) {
      if (openW && openW !== w) openW.classList.remove('on');
      openW = w;
      w.classList.add('on');
      tipWord.textContent = w.dataset.t;
      tip.classList.remove('show');
      tip.style.visibility = 'hidden';
      tip.style.display = 'block';
      var c = local(cardEl, w), tw = tip.offsetWidth, th = tip.offsetHeight;
      var cw = cardEl.clientWidth;
      var cx = c.x + c.w / 2;
      var left = Math.max(8, Math.min(cw - tw - 8, cx - tw / 2));
      var above = c.y - th - 10;
      var below = above < -30;   // may rise past the card edge a little, like a real tooltip
      tip.classList.toggle('is-below', below);
      tip.style.left = left + 'px';
      tip.style.top = (below ? c.y + c.h + 10 : above) + 'px';
      tip.style.setProperty('--ax', Math.max(14, Math.min(tw - 14, cx - left)) + 'px');
      tip.style.visibility = '';
      tip.style.display = '';
      void tip.offsetWidth;
      tip.classList.add('show');
    }
    function hideTip() {
      tip.classList.remove('show');
      if (openW) openW.classList.remove('on');
      openW = null;
    }

    // Tap-to-translate — the on-device ML Kit lookup, faked with the pair.
    var manual = 0;
    text.addEventListener('click', function (e) {
      var w = e.target.closest && e.target.closest('.st__w');
      if (!w) return;
      e.stopPropagation();
      manual = Date.now();
      if (openW === w) { hideTip(); return; }
      showTip(w);
    });

    var full = parts.reduce(function (n, p) { return n + p.t.length; }, 0);
    var loop = 0;

    while (!r.dead) {
      // The generation stream, at roughly the pace the model returns it.
      for (var n = 0; n <= full; n += 3) {
        if (r.dead) return;
        paint(n);
        await r.wait(18);
      }
      paint(null);
      if (r.dead) return;
      await r.wait(900);

      // Then tap four of the highlights, showing what a tap gives you.
      var marks = Array.prototype.slice.call(body.querySelectorAll('.st__w'));
      var off = (loop++ * 4) % marks.length;
      for (var k = 0; k < 4; k++) {
        if (r.dead) return;
        if (Date.now() - manual < 5000) { await r.wait(1000); k--; continue; }
        var m = marks[(off + k * 2) % marks.length];
        await tapAt(r, root, m, { noPress: true, stay: k < 3, travel: 460 });
        if (r.dead) return;
        if (Date.now() - manual < 5000) { fingerRest(root, 0); k--; continue; }
        showTip(m);
        await r.wait(1350);
        if (r.dead) return;
        if (openW === m && Date.now() - manual >= 1350) hideTip();
        await r.wait(220);
      }
      await r.wait(700);
      if (r.dead) return;
      // Fade the story out before the next one streams in.
      if (text.animate) {
        text.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: 'ease-in', fill: 'forwards' });
        await r.wait(270);
        text.getAnimations().forEach(function (a) { a.cancel(); });
      }
      text.innerHTML = '';
    }
  }

  // ─────────────────────────────────────────────────────────────────────
  // The catalogue. `note` lines are the honest mechanics, not marketing —
  // hearts really are Test/Rush only, Story really does need your own key.
  // ─────────────────────────────────────────────────────────────────────
  var MODES = [
    {
      key: 'flashcards', name: 'Flashcards', tone: 'green',
      color: '#58CC02', dark: '#43A047', icon: 'style',
      tag: 'Flip, swipe, shuffle',
      lede: 'The classic, done properly. See the word, decide whether you actually know it, and swipe. What you swipe left comes back sooner.',
      bullets: [
        'Tap the card to flip; swipe right for <b>Know</b>, left for <b>Don’t know</b>',
        'Every verdict feeds the SM-2 scheduler, so the deck reorders itself',
        'Undo the last card, hear either side read aloud, colour-code articles',
        'Study either direction — German → English or back'
      ],
      build: demoFlashcards
    },
    {
      key: 'write', name: 'Write', tone: 'blue',
      color: '#12B6F3', dark: '#0E93C6', icon: 'stylus_note',
      tag: 'Type it from memory',
      lede: 'No options to choose between and nothing to recognise — you either produce the word or you don’t. It’s the mode that exposes what you only half-know.',
      bullets: [
        'Free recall: the answer has to come out of your head, not off a list',
        'Forgiving marking — accents, articles and a listed synonym all pass',
        'Miss one and the correct answer is shown before it moves on',
        'Hit enter to submit; the next prompt is already focused'
      ],
      build: demoWrite
    },
    {
      key: 'choice', name: 'Multiple Choice', tone: 'purple',
      color: '#A868F0', dark: '#8B3FE0', icon: 'checklist',
      tag: 'Four options, one answer',
      lede: 'Fast, low-friction recognition. Good for a first pass through a new set, or for a queue you want to clear on the bus.',
      bullets: [
        'Three distractors pulled from the same set, so they’re plausible',
        'Answer lands instantly — green with a pop, red with a shake',
        'Get it wrong and the right tile lights up before it advances',
        'Still fully graded: every tap moves the word’s review date'
      ],
      build: demoChoice
    },
    {
      key: 'test', name: 'Test', tone: 'teal',
      color: '#14B8A6', dark: '#0E9384', icon: 'assignment',
      tag: 'Mixed questions, graded',
      lede: 'The exam. Four question types shuffled together and a score at the end — the closest thing to being asked cold.',
      bullets: [
        'True/false, multiple choice, written answers and pair-matching',
        'You pick which types are in and how many questions',
        'Scored at the end, with every question reviewable',
        'One of only two modes that spends a heart — 5 a day, free'
      ],
      build: demoTest
    },
    {
      key: 'match', name: 'Match', tone: 'orange',
      color: '#FF9600', dark: '#E07A00', icon: 'extension',
      tag: 'Pair against the clock',
      lede: 'A whole grid of words and translations, jumbled. Clear it as fast as you can. The tile positions never move, so the board you learn is the board you finish.',
      bullets: [
        'One fixed full-screen grid — no scrolling, no reshuffling mid-round',
        'Choose 2, 3 or 4 columns; the choice is remembered per set',
        'A matched pair vanishes in place; a miss flashes red and stays',
        'Timed to the tenth of a second, with your best time kept'
      ],
      build: demoMatch
    },
    {
      key: 'rush', name: 'Rush', tone: 'pink',
      color: '#FF4B6E', dark: '#D93A57', icon: 'bolt',
      tag: 'Fast drill, three lives',
      lede: 'The word slides across the screen toward a gate. Type the translation before it gets there. Chain answers and the multiplier climbs.',
      bullets: [
        'A visible danger zone and dashed gate — you can see the deadline',
        'Combo rail builds to ×1.5, ×2 and ×3; one miss resets it',
        'Three shields per run; miss and you’re told the answer you missed',
        'The second heart mode — 5 free runs a day, unlimited on Pro'
      ],
      build: demoRush
    },
    {
      key: 'spell', name: 'Spell', tone: 'indigo',
      color: '#3B82F6', dark: '#2563EB', icon: 'graphic_eq',
      tag: 'Letter for letter',
      lede: 'You hear the word and nothing else. Spell it. It’s the only mode that trains the sound-to-spelling jump both ways at once.',
      bullets: [
        'Text to speech in around 27 languages, replayable as often as you like',
        'Nothing is written on screen until you ask for the hint',
        'Marked letter for letter, with the correct spelling shown on a miss',
        'Brutal on words you’ve only ever read — which is the point'
      ],
      build: demoSpell
    },
    {
      key: 'learn', name: 'Learn', tone: 'lime',
      color: '#4AD66D', dark: '#2FB851', icon: 'school',
      tag: 'Adapts as you go',
      lede: 'The guided path. Each word climbs three steps — see it, choose it, write it — and only counts as mastered once it survives all three.',
      bullets: [
        'Flashcard → Choose → Write, per word, in rounds',
        'Words you fumble drop back a step and come round again',
        'Round summaries with correct, incorrect, mastered and best streak',
        'The right mode for a set you’ve never opened before'
      ],
      build: demoLearn
    },
    {
      key: 'story', name: 'Story', tone: 'amber',
      color: '#F0A818', dark: '#C9880A', icon: 'auto_stories',
      tag: 'See your words in context',
      badge: 'AI',
      lede: 'The ninth mode, and the one nobody else has. FlexLex writes a short story using the words you picked, at the CEFR level you picked, then highlights them in the text.',
      bullets: [
        'Pick the words (all, hard, starred…), the level A1–C2, and how many',
        'Highlighting is inflection-aware — “der Hund” also catches “Hunde”',
        'Tap any word for a translation, computed on your phone',
        'Runs on your own free Google AI key, so the bill and the data stay yours'
      ],
      build: demoStory
    }
  ];

  var byKey = {};
  MODES.forEach(function (m) { byKey[m.key] = m; });

  // ═════════════════════════════════════════════════════════════════════
  // The modal
  // ═════════════════════════════════════════════════════════════════════
  var overlay, stage, runner = null, current = null, lastFocus = null,
      closing = null;   // { fin, timer, onEnd } while the close animation runs

  function buildOverlay() {
    overlay = el('div', 'mx');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Study mode preview');
    overlay.hidden = true;
    overlay.innerHTML =
      '<div class="mx__scrim"></div>' +
      '<div class="mx__panel" role="document">' +
        '<button class="mx__close" aria-label="Close">' + sym('close') + '</button>' +
        '<div class="mx__grid">' +
          '<div class="mx__phone"><div class="mx__screen"></div></div>' +
          '<div class="mx__copy">' +
            '<div class="mx__eyebrow"></div>' +
            '<h3 class="mx__title"></h3>' +
            '<p class="mx__lede"></p>' +
            '<ul class="mx__list"></ul>' +
            '<div class="mx__foot">' +
              '<a class="btn btn--go btn--sm" target="_blank" rel="noopener" ' +
                'href="https://play.google.com/store/apps/details?id=com.flexlex.app">' +
                '<svg class="sym-bot" viewBox="0 0 24 24" aria-hidden="true" focusable="false" style="width:1.25em;height:1.25em;flex:none;vertical-align:-.25em;margin-right:.35em"><path d="M7.6 6.4 6.2 4.2M16.4 6.4l1.4-2.2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><path fill="currentColor" fill-rule="evenodd" d="M3.4 15.2a8.6 8.6 0 0 1 17.2 0v1.6a2.6 2.6 0 0 1-2.6 2.6H6a2.6 2.6 0 0 1-2.6-2.6zM7.05 13a1.55 1.55 0 1 0 3.1 0a1.55 1.55 0 1 0-3.1 0zM13.85 13a1.55 1.55 0 1 0 3.1 0a1.55 1.55 0 1 0-3.1 0zM9.9 15.7Q12 17.9 14.1 15.7Q12 16.9 9.9 15.7z"/></svg>' + 'Get the app</a>' +
              '<div class="mx__nav">' +
                '<button class="mx__arrow" data-dir="-1" aria-label="Previous mode">' +
                  sym('chevron_left') + '</button>' +
                '<span class="mx__count"></span>' +
                '<button class="mx__arrow" data-dir="1" aria-label="Next mode">' +
                  sym('chevron_right') + '</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="mx__rail"></div>' +
      '</div>';
    document.body.appendChild(overlay);

    stage = overlay.querySelector('.mx__screen');

    overlay.querySelector('.mx__scrim').addEventListener('click', close);
    overlay.querySelector('.mx__close').addEventListener('click', close);
    overlay.querySelectorAll('.mx__arrow').forEach(function (b) {
      b.addEventListener('click', function () {
        step(parseInt(b.dataset.dir, 10));
      });
    });

    // The rail doubles as the mode switcher inside the modal.
    var rail = overlay.querySelector('.mx__rail');
    MODES.forEach(function (m) {
      var b = el('button', 'mx__dot', sym(m.icon));
      b.style.setProperty('--m', m.color);
      b.title = m.name;
      b.setAttribute('aria-label', m.name);
      b.dataset.key = m.key;
      b.addEventListener('click', function () { open(m.key); });
      rail.appendChild(b);
    });

    sheet();

    document.addEventListener('keydown', function (e) {
      if (overlay.hidden || !overlay.classList.contains('is-open')) return;
      if (e.key === 'Escape') { close(); }
      else if (e.key === 'ArrowRight') { step(1); }
      else if (e.key === 'ArrowLeft') { step(-1); }
      else if (e.key === 'Tab') { trapFocus(e); }
    });
  }

  /* Keep tabbing inside the panel while it's open. */
  function trapFocus(e) {
    var f = overlay.querySelectorAll(
      'button:not([tabindex="-1"]), a[href], [tabindex]:not([tabindex="-1"])');
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault(); last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault(); first.focus();
    }
  }

  function step(dir) {
    var i = MODES.indexOf(byKey[current]);
    open(MODES[(i + dir + MODES.length) % MODES.length].key);
    slideIn(dir);
  }

  // ── Phones: the modal is a bottom sheet (modes.css, max-width 600px) ──
  var sheetMq = window.matchMedia ? window.matchMedia('(max-width: 600px)') : { matches: false };
  var PHONE_H = 614;          // the demo phone at zoom 1: 596 screen + 2 × 9 rim

  // The demo phone takes the room the header and the pinned footer leave
  // (the tour's fit: room / phone height, clamped), keeping ~58px so the
  // copy under it peeks out and says there is more.
  function fitSheet() {
    if (!overlay) return;
    var panel = overlay.querySelector('.mx__panel');
    if (!sheetMq.matches) { panel.style.removeProperty('--mpz'); return; }
    var vv = window.visualViewport;
    var h = window.innerHeight;
    if (vv && vv.scale < 1.01 && vv.height) h = Math.min(h, vv.height);
    var rail = overlay.querySelector('.mx__rail').getBoundingClientRect().height;
    var foot = overlay.querySelector('.mx__foot').getBoundingClientRect().height;
    var room = (h - 10) - 60 /* header */ - rail - foot - 14 /* phone's top margin (clear of the close, even mid-bob) */ - 4 - 58 /* peek: the eyebrow shows whole, clear of the footer fade */;
    var pz = Math.max(.5, Math.min(1, room / PHONE_H));
    panel.style.setProperty('--mpz', pz.toFixed(3));
  }

  // A short slide in from the side the next mode came from (phones only;
  // `translate`, so the phone's own float on `transform` is untouched).
  function slideIn(dir) {
    if (!sheetMq.matches || !overlay) return;
    var off = (dir > 0 ? 36 : -36) + 'px';
    ['.mx__title', '.mx__phone', '.mx__eyebrow', '.mx__lede', '.mx__list'].forEach(function (s, n) {
      var el = overlay.querySelector(s);
      if (!el || !el.animate) return;
      el.animate([{ translate: off + ' 0', opacity: 0 }, { translate: '0 0', opacity: 1 }],
        { duration: 300, delay: Math.min(n, 3) * 24, easing: 'cubic-bezier(.2, .9, .3, 1)', fill: 'backwards' });
    });
  }

  // Touch: drag the sheet down to dismiss it, swipe the copy to change mode.
  // The first 8px pick the gesture. Down from the header, or down anywhere
  // while the sheet is scrolled to its top → the sheet follows the finger
  // (rubber-banded upward) and on lift either closes through the normal
  // close path (mx:closing still fires) — past 110px or flicked faster
  // than .6px/ms — or springs back. Sideways (|dx| > 1.5 |dy|) outside the
  // demo phone → the copy leans with the finger, and past 60px the next
  // or previous mode slides in. Anything else is the sheet's own scroll.
  function sheet() {
    var panel = overlay.querySelector('.mx__panel');
    var scrim = overlay.querySelector('.mx__scrim');
    var g = null, back = null;
    function lean(px) {
      var copy = overlay.querySelectorAll('.mx__eyebrow, .mx__lede, .mx__list');
      for (var i = 0; i < copy.length; i++) copy[i].style.translate = px ? px + 'px 0' : '';
    }
    panel.addEventListener('touchstart', function (e) {
      g = null;
      if (!sheetMq.matches || e.touches.length !== 1 || !overlay.classList.contains('is-open')) return;
      if (back) { back.cancel(); back = null; }
      var t = e.touches[0], top = panel.getBoundingClientRect().top;
      var on = e.target && e.target.closest ? e.target : panel;
      g = {
        x0: t.clientX, y0: t.clientY, axis: 0, dx: 0, dy: 0,
        head: t.clientY - top < 64,
        atTop: panel.scrollTop <= 0,
        inPhone: !!on.closest('.mx__phone'),
        s: [[e.timeStamp, t.clientY]]
      };
    }, { passive: true });

    panel.addEventListener('touchmove', function (e) {
      if (!g) return;
      if (e.touches.length !== 1) { settle(); return; }
      var t = e.touches[0], dx = t.clientX - g.x0, dy = t.clientY - g.y0;
      var pullable = g.head || (g.atTop && panel.scrollTop <= 0);
      if (!g.axis) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) {
          // Pulling down at the top: hold the (contained) overscroll from
          // the start, so the drag that follows is ours, not the browser's.
          if (pullable && dy > 0 && e.cancelable) e.preventDefault();
          return;
        }
        if (Math.abs(dx) > Math.abs(dy) * 1.5) g.axis = g.inPhone ? -1 : 1;
        else if (dy > 0 && pullable) g.axis = 2;
        else g.axis = -1;
        if (g.axis === 2) { g.y0 = t.clientY; dy = 0; panel.classList.add('mx--drag'); }
        if (g.axis === 1) panel.classList.add('mx--swiping');
      }
      if (g.axis === 2) {
        if (e.cancelable) e.preventDefault();
        g.dy = dy;
        var y = dy > 0 ? dy : dy * .18;                       // up: rubber band
        panel.style.translate = '0 ' + y.toFixed(1) + 'px';
        scrim.style.opacity = String(Math.max(.25, 1 - Math.max(0, y) / (panel.offsetHeight * 1.2)));
        g.s.push([e.timeStamp, t.clientY]);
        if (g.s.length > 5) g.s.shift();
      } else if (g.axis === 1) {
        if (e.cancelable) e.preventDefault();
        g.dx = dx; g.dy = dy;
        lean(dx * .32);
      }
    }, { passive: false });

    function settle() {
      var d = g;
      g = null;
      panel.classList.remove('mx--drag', 'mx--swiping');
      if (!d) return;
      if (d.axis === 1) {
        var copy = overlay.querySelectorAll('.mx__eyebrow, .mx__lede, .mx__list');
        lean(0);
        if (Math.abs(d.dx) <= 60 || Math.abs(d.dx) <= Math.abs(d.dy) * 1.5) {
          for (var i = 0; i < copy.length; i++) {
            if (copy[i].animate) copy[i].animate([{ translate: (d.dx * .32).toFixed(1) + 'px 0' }, { translate: '0 0' }],
              { duration: 340, easing: 'cubic-bezier(.3, 1.4, .5, 1)' });
          }
        }
        return;
      }
      if (d.axis !== 2) return;
      var cur = parseFloat((panel.style.translate || '0 0').split(' ')[1]) || 0;
      panel.style.translate = '';
      scrim.style.opacity = '';
      // A spring home: from where the finger left it, a touch past zero.
      if (panel.animate) {
        back = panel.animate([{ translate: '0 ' + cur + 'px' }, { translate: '0 0' }],
          { duration: 360, easing: 'cubic-bezier(.3, 1.3, .5, 1)' });
        back.onfinish = function () { back = null; };
      }
    }
    function release(e) {
      if (!g) return;
      if (g.axis === 1 && Math.abs(g.dx) > 60 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5) {
        var dir = g.dx < 0 ? 1 : -1;
        settle();
        step(dir);
        return;
      }
      if (g.axis === 2) {
        var a = g.s[0], b = g.s[g.s.length - 1];
        var v = b[0] > a[0] && e.timeStamp - b[0] < 90 ? (b[1] - a[1]) / (b[0] - a[0]) : 0;
        if (g.dy > 110 || (v > .6 && g.dy > 16)) {
          // Thrown: carry on down at the finger's speed, through close().
          var rest = Math.max(120, panel.offsetHeight + 24 - g.dy);
          var ms = Math.round(Math.max(170, Math.min(300, rest / Math.max(v, 1.4))));
          g = null;
          panel.classList.remove('mx--drag');
          overlay.style.setProperty('--mx-fling', ms + 'ms');
          overlay.classList.add('mx--fling');
          scrim.style.opacity = '';
          close();
          return;
        }
      }
      settle();
    }
    panel.addEventListener('touchend', release, { passive: true });
    panel.addEventListener('touchcancel', settle, { passive: true });

    window.addEventListener('resize', function () { if (!overlay.hidden) fitSheet(); });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', function () { if (!overlay.hidden) fitSheet(); });
    if (sheetMq.addEventListener) sheetMq.addEventListener('change', fitSheet);
  }

  // After a fling: the next open starts from a clean sheet.
  function unfling() {
    if (!overlay || !overlay.classList.contains('mx--fling')) return;
    var panel = overlay.querySelector('.mx__panel');
    overlay.classList.remove('mx--fling');
    overlay.style.removeProperty('--mx-fling');
    panel.style.translate = '';
  }

  function open(key) {
    var mode = byKey[key];
    if (!mode) return;
    // A reopen during the close still has hidden === false, so the enter
    // class must be re-applied unconditionally — otherwise the panel stays
    // at opacity 0 and the modal appears not to open at all. The pending
    // close is dropped (fx.js cancels its reverse morph when is-open
    // comes back).
    endClose();
    unfling();
    if (overlay.hidden) {
      lastFocus = document.activeElement;
      overlay.hidden = false;
    }
    document.body.classList.add('mx-open');
    // Force a style flush so the transition has a start value to run from.
    // Deferring to rAF instead makes the enter depend on a frame landing,
    // which it does not always do — and a missed frame leaves the panel at
    // opacity 0: a modal that opened but cannot be seen.
    void overlay.offsetWidth;
    overlay.classList.add('is-open');
    current = key;

    if (runner) runner.kill();
    runner = new Runner();

    overlay.style.setProperty('--m', mode.color);
    overlay.style.setProperty('--md', mode.dark);
    overlay.querySelector('.mx__eyebrow').innerHTML =
      sym(mode.icon) + mode.tag + (mode.badge ? '<b>' + mode.badge + '</b>' : '');
    overlay.querySelector('.mx__title').textContent = mode.name;
    overlay.querySelector('.mx__lede').textContent = mode.lede;
    overlay.querySelector('.mx__list').innerHTML = mode.bullets.map(function (b, n) {
      return '<li style="--d:' + (n * 60) + 'ms">' + sym('check_circle') + '<span>' + b + '</span></li>';
    }).join('');
    overlay.querySelector('.mx__count').textContent =
      (MODES.indexOf(mode) + 1) + ' / ' + MODES.length;
    overlay.querySelectorAll('.mx__dot').forEach(function (d) {
      d.classList.toggle('on', d.dataset.key === key);
    });

    // Rebuild the phone with the new mode's chrome, then start its loop.
    mount(mode, stage, runner);
    fitSheet();

    overlay.querySelector('.mx__close').focus({ preventScroll: true });
    if (history.replaceState) {
      history.replaceState(null, '', '#mode-' + key);
    }
  }

  // Builds one mode's self-playing screen into `host` (emptied first).
  function mount(mode, host, myRunner) {
    host.innerHTML = '';
    // Each mode's app bar carries what that mode actually tracks: a score
    // and shields for Rush, hearts beside the counter for Test, the level
    // and word count for Story — which has no question counter or progress
    // bar at all, because there is nothing to count through.
    var opts = {};
    if (mode.key === 'rush') {
      opts.rightHTML = '<span class="rush__hud"><b class="rush__score">0</b>' +
        '<span class="rush__shields">' + sym('shield', 'rush__shield') +
        sym('shield', 'rush__shield') + sym('shield', 'rush__shield') + '</span></span>';
    } else if (mode.key === 'test') {
      opts.rightHTML = '<span class="dm__pill">1 / 4</span>' +
        '<span class="dm__hearts">' + sym('favorite') + '5</span>';
    } else if (mode.key === 'story') {
      opts.rightHTML = '<span class="dm__pill">B1 · 10 words</span>';
      opts.progress = false;
    }
    var root = shell(mode, opts);
    if (mode.key === 'story') root.classList.add('dm--story');
    host.appendChild(root);
    root.classList.add('dm--enter');
    mode.build(myRunner, root, mode);
    return root;
  }

  // For other parts of the page (the scroll tour): play a mode's demo in any
  // element. Returns a stop function that kills its loop.
  window.FlexLexDemo = function (key, host) {
    var mode = byKey[key];
    if (!mode || !host) return function () {};
    var r = new Runner();
    mount(mode, host, r);
    return function () { r.kill(); };
  };

  function endClose() {
    if (!closing) return;
    clearTimeout(closing.timer);
    overlay.querySelector('.mx__panel').removeEventListener('transitionend', closing.onEnd);
    closing = null;
  }

  // The close plays to the end: the panel shrinks away (or, via fx.js,
  // folds back into the tile it came from) with the demo still running
  // inside it, and only then is the overlay hidden and the demo stopped.
  function close() {
    if (overlay.hidden || !overlay.classList.contains('is-open')) return;
    var panel = overlay.querySelector('.mx__panel');
    overlay.classList.remove('is-open');
    document.body.classList.remove('mx-open');
    var tip = document.getElementById('tip');
    if (tip) tip.classList.remove('show');

    endClose();
    var c = closing = {};
    c.fin = function fin() {
      if (closing !== c) return;
      endClose();
      if (overlay.classList.contains('is-open')) return;
      overlay.hidden = true;
      unfling();
      stage.innerHTML = '';
      if (runner) { runner.kill(); runner = null; }
    };
    c.onEnd = function (e) {
      if (e.target === panel && e.propertyName === 'transform') c.fin();
    };
    window.FlexLexModalDone = c.fin;
    // fx.js may take over the exit (reverse morph into the tile): it
    // cancels this event and calls detail.done when its animation ends.
    var ev;
    try { ev = new CustomEvent('mx:closing', { cancelable: true, detail: { done: c.fin } }); } catch (x) { ev = null; }
    var custom = ev ? !overlay.dispatchEvent(ev) : false;
    if (!custom) panel.addEventListener('transitionend', c.onEnd);
    // Safety net, for a transitionend that never comes. It never cuts the
    // exit short, though: on a device that drops frames the animation can
    // still be running here, so wait for it (up to 1.5s in all).
    var t0 = Date.now();
    var safety = function () {
      if (closing !== c) return;
      var live = panel.getAnimations ? panel.getAnimations().filter(function (a) {
        return a.playState === 'running' || a.playState === 'pending';
      }) : [];
      if (live.length && Date.now() - t0 < 1500) { c.timer = setTimeout(safety, 60); return; }
      c.fin();
    };
    c.timer = setTimeout(safety, custom ? 640 : 460);
    if (history.replaceState) {
      history.replaceState(null, '', location.pathname + location.search);
    }
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }

  // ─────────────────────────────────────────────────────────────────────
  function init() {
    buildOverlay();

    // Every element that names a mode becomes a way in — the tiles in the
    // modes grid, and the ones on the phone in the hero.
    document.querySelectorAll('[data-mode]').forEach(function (node) {
      node.addEventListener('click', function (e) {
        e.preventDefault();
        open(node.dataset.mode);
      });
      // The hero phone is decorative (aria-hidden), so its tiles stay
      // clickable but never become focus stops a screen reader can't see.
      if (node.tagName !== 'BUTTON' && node.tagName !== 'A' &&
          !node.closest('[aria-hidden="true"]')) {
        node.setAttribute('role', 'button');
        node.tabIndex = 0;
        node.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            open(node.dataset.mode);
          }
        });
      }
    });

    // A shared link like /#mode-rush opens straight into that mode.
    var m = /^#mode-([a-z]+)$/.exec(location.hash);
    if (m && byKey[m[1]]) open(m[1]);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
