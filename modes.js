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

  var reduced = window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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
    if (root._pill) root._pill.textContent = text;
  }

  /** Types `text` into `node` one character at a time. */
  async function typeInto(r, node, text, speed) {
    node.textContent = '';
    for (var i = 0; i < text.length; i++) {
      if (r.dead) return;
      node.textContent += text[i];
      await r.wait(speed || 55);
    }
  }

  // ═════════════════════════════════════════════════════════════════════
  // 1 · FLASHCARDS — flip card + the two chunky verdict buttons.
  // ═════════════════════════════════════════════════════════════════════
  async function demoFlashcards(r, root, mode) {
    var body = root._body;
    body.innerHTML =
      '<div class="fc">' +
        '<div class="fc__card">' +
          '<div class="fc__face fc__front">' +
            '<button class="dm__tts" tabindex="-1">' + sym('volume_up') + '</button>' +
            '<div class="fc__word"></div>' +
            '<div class="fc__hint">Tap to reveal</div>' +
          '</div>' +
          '<div class="fc__face fc__back">' +
            '<button class="dm__tts" tabindex="-1">' + sym('volume_up') + '</button>' +
            '<div class="fc__word"></div>' +
            '<div class="fc__hint">Answer</div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="dm__row">' +
        '<button class="chunky chunky--red" tabindex="-1">' + sym('close') + 'Don’t know</button>' +
        '<button class="chunky chunky--green" tabindex="-1">' + sym('check') + 'Know</button>' +
      '</div>';

    var card = body.querySelector('.fc__card');
    var front = body.querySelector('.fc__front .fc__word');
    var back = body.querySelector('.fc__back .fc__word');
    var no = body.querySelector('.chunky--red');
    var yes = body.querySelector('.chunky--green');

    var i = 0;
    function load() {
      var w = WORDS[i % WORDS.length];
      front.textContent = w.de;
      back.textContent = w.en;
      setPill(root, ((i % WORDS.length) + 1) + ' / ' + WORDS.length);
      setProgress(root, ((i % WORDS.length) + 1) / WORDS.length);
    }
    load();

    if (reduced) { card.classList.add('is-flipped'); return; }

    // Clicking the card flips it; clicking a verdict swipes the card away.
    var manual = false;
    card.addEventListener('click', function () {
      manual = true;
      card.classList.toggle('is-flipped');
    });
    function verdict(right) {
      manual = true;
      card.classList.add(right ? 'fly-right' : 'fly-left');
      setTimeout(function () {
        card.classList.remove('fly-right', 'fly-left', 'is-flipped');
        i++; load();
      }, 260);
    }
    no.addEventListener('click', function () { verdict(false); });
    yes.addEventListener('click', function () { verdict(true); });

    // Self-play, but stand down the moment a visitor touches it.
    while (!r.dead) {
      await r.wait(1500);
      if (r.dead) return;
      if (manual) { await r.wait(4000); manual = false; continue; }
      card.classList.add('is-flipped');
      await r.wait(1400);
      if (r.dead || manual) continue;
      var right = Math.random() > 0.28;
      (right ? yes : no).classList.add('is-press');
      await r.wait(150);
      (right ? yes : no).classList.remove('is-press');
      card.classList.add(right ? 'fly-right' : 'fly-left');
      await r.wait(280);
      if (r.dead) return;
      card.classList.remove('fly-right', 'fly-left', 'is-flipped');
      i++; load();
    }
  }

  // ═════════════════════════════════════════════════════════════════════
  // 2 · WRITE — prompt card, free-text answer, Check.
  // ═════════════════════════════════════════════════════════════════════
  async function demoWrite(r, root, mode) {
    var body = root._body;
    body.innerHTML =
      '<div class="pc">' +
        '<button class="dm__tts" tabindex="-1">' + sym('volume_up') + '</button>' +
        '<div class="pc__word"></div>' +
      '</div>' +
      '<div class="dm__field" data-ph="Type the answer"><span class="dm__typed"></span><i class="dm__caret"></i>' +
        '<span class="dm__fb"></span></div>' +
      '<div class="dm__correction"></div>' +
      '<div class="dm__grow"></div>' +
      '<button class="chunky chunky--mode" tabindex="-1">' + sym('check') + 'Check</button>';

    var prompt = body.querySelector('.pc__word');
    var field = body.querySelector('.dm__field');
    var typed = body.querySelector('.dm__typed');
    var fb = body.querySelector('.dm__fb');
    var corr = body.querySelector('.dm__correction');
    var btn = body.querySelector('.chunky');

    var i = 0;
    if (reduced) {
      prompt.textContent = WORDS[0].de;
      typed.textContent = WORDS[0].en;
      field.classList.add('is-ok');
      fb.innerHTML = sym('check_circle');
      return;
    }

    while (!r.dead) {
      var w = WORDS[i % WORDS.length];
      // Every 4th answer is a near-miss, so the correction state gets shown.
      var wrong = i % 4 === 3;
      prompt.textContent = w.de;
      setPill(root, ((i % WORDS.length) + 1) + ' / ' + WORDS.length);
      setProgress(root, ((i % WORDS.length) + 1) / WORDS.length);
      field.className = 'dm__field is-focus';
      typed.textContent = '';
      fb.innerHTML = '';
      corr.textContent = '';
      corr.classList.remove('show');

      await r.wait(650);
      if (r.dead) return;
      await typeInto(r, typed, wrong ? w.en.slice(0, Math.max(2, w.en.length - 2)) + 'n' : w.en, 68);
      if (r.dead) return;
      await r.wait(420);
      if (r.dead) return;

      btn.classList.add('is-press');
      await r.wait(140);
      btn.classList.remove('is-press');

      if (wrong) {
        field.className = 'dm__field is-bad shake';
        fb.innerHTML = sym('cancel');
        corr.textContent = 'Correct answer: ' + w.en;
        corr.classList.add('show');
        await r.wait(1900);
      } else {
        field.className = 'dm__field is-ok';
        fb.innerHTML = sym('check_circle');
        await r.wait(1050);
      }
      i++;
    }
  }

  // ═════════════════════════════════════════════════════════════════════
  // 3 · MULTIPLE CHOICE — four ChoiceTiles, green/red feedback + sparkle.
  // ═════════════════════════════════════════════════════════════════════
  async function demoChoice(r, root, mode) {
    var body = root._body;
    body.innerHTML =
      '<div class="pc pc--sm">' +
        '<button class="dm__tts" tabindex="-1">' + sym('volume_up') + '</button>' +
        '<div class="pc__word"></div>' +
      '</div>' +
      '<div class="opts"></div>';

    var prompt = body.querySelector('.pc__word');
    var opts = body.querySelector('.opts');
    var i = 0;

    function deal() {
      var w = WORDS[i % WORDS.length];
      prompt.textContent = w.de;
      setPill(root, ((i % WORDS.length) + 1) + ' / ' + WORDS.length);
      setProgress(root, ((i % WORDS.length) + 1) / WORDS.length);
      var choices = shuffled(distractors(w.en, 3).concat([w.en]));
      opts.innerHTML = '';
      choices.forEach(function (c, n) {
        var b = el('button', 'opt', c + '<span class="opt__ico"></span>');
        b.tabIndex = -1;
        b.style.setProperty('--d', (n * 55) + 'ms');
        b.dataset.right = String(c === w.en);
        b.addEventListener('click', function () { answer(b); });
        opts.appendChild(b);
      });
      return w;
    }

    function answer(picked) {
      if (opts.classList.contains('locked')) return;
      opts.classList.add('locked');
      var right = picked.dataset.right === 'true';
      picked.classList.add(right ? 'is-ok' : 'is-bad');
      picked.querySelector('.opt__ico').innerHTML =
        sym(right ? 'check_circle' : 'cancel');
      if (right) picked.appendChild(sparkle());
      if (!right) {
        var truth = opts.querySelector('[data-right="true"]');
        truth.classList.add('is-ok');
        truth.querySelector('.opt__ico').innerHTML = sym('check_circle');
      }
    }

    function sparkle() {
      var s = el('span', 'spark');
      s.innerHTML = '<i></i><i></i><i></i><i></i><i></i><i></i><i></i>';
      return s;
    }

    deal();
    if (reduced) { answer(opts.querySelector('[data-right="true"]')); return; }

    while (!r.dead) {
      await r.wait(1500);
      if (r.dead) return;
      if (!opts.classList.contains('locked')) {
        var tiles = Array.prototype.slice.call(opts.children);
        // Mostly right, occasionally wrong — a demo that never misses
        // never shows the red state.
        var pick = Math.random() > 0.25
          ? opts.querySelector('[data-right="true"]')
          : shuffled(tiles.filter(function (t) { return t.dataset.right !== 'true'; }))[0];
        pick.classList.add('is-press');
        await r.wait(120);
        pick.classList.remove('is-press');
        answer(pick);
      }
      await r.wait(1500);
      if (r.dead) return;
      i++;
      deal();
    }
  }

  // ═════════════════════════════════════════════════════════════════════
  // 4 · TEST — the mixed exam: True/False → Multiple choice → Write →
  //     Connect, graded at the end, with hearts in the app bar.
  // ═════════════════════════════════════════════════════════════════════
  async function demoTest(r, root, mode) {
    var body = root._body;
    var q = 0;

    function head(label) {
      return '<div class="tq">' + label + '</div>';
    }

    async function trueFalse() {
      var w = WORDS[q % WORDS.length];
      var lie = Math.random() > 0.5;
      var shown = lie ? distractors(w.en, 1)[0] : w.en;
      body.innerHTML =
        head('True or False?') +
        '<div class="pc pc--sm"><div class="pc__word">' + w.de + '</div>' +
          '<div class="pc__arrow">' + sym('arrow_downward') + '</div>' +
          '<div class="pc__word pc__word--alt">' + shown + '</div></div>' +
        '<div class="dm__row dm__row--tf">' +
          '<button class="tf tf--t" tabindex="-1">True</button>' +
          '<button class="tf tf--f" tabindex="-1">False</button>' +
        '</div>' +
        '<div class="tq__verdict"></div>';
      if (reduced) return;
      await r.wait(1500);
      if (r.dead) return;
      var hit = body.querySelector(lie ? '.tf--f' : '.tf--t');
      hit.classList.add('is-on');
      body.querySelector('.tq__verdict').textContent = 'Correct!';
      body.querySelector('.tq__verdict').className = 'tq__verdict show ok';
      await r.wait(1300);
    }

    async function multi() {
      var w = WORDS[(q + 3) % WORDS.length];
      var choices = shuffled(distractors(w.en, 3).concat([w.en]));
      body.innerHTML =
        head('Choose the translation') +
        '<div class="pc pc--sm"><div class="pc__word">' + w.de + '</div></div>' +
        '<div class="opts">' + choices.map(function (c) {
          return '<button class="opt" tabindex="-1" data-right="' +
            (c === w.en) + '">' + c + '<span class="opt__ico"></span></button>';
        }).join('') + '</div>';
      if (reduced) return;
      await r.wait(1500);
      if (r.dead) return;
      var right = body.querySelector('[data-right="true"]');
      right.classList.add('is-ok');
      right.querySelector('.opt__ico').innerHTML = sym('check_circle');
      await r.wait(1200);
    }

    async function write() {
      var w = WORDS[(q + 6) % WORDS.length];
      body.innerHTML =
        head('Write the translation') +
        '<div class="pc pc--sm"><div class="pc__word">' + w.de + '</div></div>' +
        '<div class="dm__field is-focus" data-ph="Type the answer"><span class="dm__typed"></span>' +
          '<i class="dm__caret"></i><span class="dm__fb"></span></div>' +
        '<div class="dm__grow"></div>' +
        '<button class="chunky chunky--mode" tabindex="-1">' + sym('check') + 'Check</button>';
      if (reduced) { body.querySelector('.dm__typed').textContent = w.en; return; }
      await r.wait(500);
      await typeInto(r, body.querySelector('.dm__typed'), w.en, 70);
      if (r.dead) return;
      await r.wait(400);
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
          '<div class="cn__col">' + picks.map(function (w, n) {
            return '<div class="cn__item" data-l="' + n + '">' + w.de + '</div>';
          }).join('') + '</div>' +
          '<div class="cn__col">' + right.map(function (w, n) {
            return '<div class="cn__item" data-r="' + n + '">' + w.en + '</div>';
          }).join('') + '</div>' +
          '<svg class="cn__wires" preserveAspectRatio="none"></svg>' +
        '</div>' +
        '<button class="chunky chunky--mode is-dim" tabindex="-1">Submit</button>';

      var wires = body.querySelector('.cn__wires');
      var lefts = body.querySelectorAll('[data-l]');
      var rights = body.querySelectorAll('[data-r]');
      if (reduced) return;

      for (var n = 0; n < picks.length; n++) {
        if (r.dead) return;
        await r.wait(620);
        if (r.dead) return;
        var L = lefts[n];
        var R = rights[right.indexOf(picks[n])];
        L.classList.add('is-on');
        await r.wait(220);
        if (r.dead) return;
        R.classList.add('is-on');
        L.classList.replace('is-on', 'is-tied');
        R.classList.replace('is-on', 'is-tied');
        drawWire(wires, L, R);
      }
      body.querySelector('.chunky').classList.remove('is-dim');
      await r.wait(900);
    }

    /* One line per pair, in the wire layer's own coordinate space. */
    function drawWire(svg, a, b) {
      var box = svg.getBoundingClientRect();
      var ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      var line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', ra.right - box.left);
      line.setAttribute('y1', ra.top + ra.height / 2 - box.top);
      line.setAttribute('x2', rb.left - box.left);
      line.setAttribute('y2', rb.top + rb.height / 2 - box.top);
      line.setAttribute('class', 'cn__wire');
      svg.appendChild(line);
    }

    var steps = [trueFalse, multi, write, connect];
    while (!r.dead) {
      setPill(root, (q % 12 + 1) + ' / 12');
      setProgress(root, (q % 12 + 1) / 12);
      await steps[q % steps.length]();
      if (reduced) return;
      if (r.dead) return;
      q++;
      await r.wait(400);
    }
  }

  // ═════════════════════════════════════════════════════════════════════
  // 5 · MATCH — the fixed full-screen mixed grid. Tiles never move; a
  //     matched pair just vanishes in place.
  // ═════════════════════════════════════════════════════════════════════
  async function demoMatch(r, root, mode) {
    var body = root._body;
    body.classList.add('dm__body--flush');

    var picks, tiles, grid, sel, lock, matched, t0, timer;

    function deal() {
      picks = shuffled(WORDS).slice(0, 6);
      tiles = shuffled(picks.reduce(function (acc, w, n) {
        return acc.concat([{ i: n, t: w.de }, { i: n, t: w.en }]);
      }, []));
      matched = 0; sel = null; lock = false;
      body.innerHTML = '<div class="mg"></div>';
      grid = body.querySelector('.mg');
      tiles.forEach(function (tile, n) {
        var b = el('button', 'mg__t', '<span>' + tile.t + '</span>');
        b.tabIndex = -1;
        b.dataset.i = tile.i;
        b.dataset.n = n;
        b.style.setProperty('--d', (n * 26) + 'ms');
        b.addEventListener('click', function () { tap(b); });
        grid.appendChild(b);
      });
      setProgress(root, 0);
      t0 = Date.now();
    }

    function tap(b) {
      if (lock || b.classList.contains('gone') || b === sel) return;
      if (!sel) { sel = b; b.classList.add('is-sel'); return; }
      lock = true;
      var hit = sel.dataset.i === b.dataset.i;
      b.classList.add(hit ? 'is-ok' : 'is-bad');
      sel.classList.remove('is-sel');
      sel.classList.add(hit ? 'is-ok' : 'is-bad');
      var a = sel; sel = null;
      setTimeout(function () {
        if (hit) {
          a.classList.add('gone'); b.classList.add('gone');
          matched++;
          setProgress(root, matched / picks.length);
        }
        a.classList.remove('is-ok', 'is-bad');
        b.classList.remove('is-ok', 'is-bad');
        lock = false;
      }, hit ? 320 : 420);
    }

    deal();
    if (reduced) { setPill(root, '12.4'); return; }

    // The app bar shows a live stopwatch instead of a question counter.
    timer = setInterval(function () {
      if (r.dead) { clearInterval(timer); return; }
      var s = (Date.now() - t0) / 1000;
      setPill(root, s < 60 ? s.toFixed(1)
        : Math.floor(s / 60) + ':' + ('0' + Math.floor(s % 60)).slice(-2));
    }, 100);

    while (!r.dead) {
      await r.wait(900);
      if (r.dead) break;
      if (matched >= picks.length) { await r.wait(900); if (r.dead) break; deal(); continue; }
      if (lock || sel) continue;
      // Pick a live pair and tap both halves, with a stumble now and then.
      var live = Array.prototype.slice.call(grid.children)
        .filter(function (n) { return !n.classList.contains('gone'); });
      var first = shuffled(live)[0];
      tap(first);
      await r.wait(560);
      if (r.dead) break;
      var partner = live.filter(function (n) {
        return n !== first && n.dataset.i === first.dataset.i;
      })[0];
      var miss = Math.random() < 0.22;
      var second = miss
        ? shuffled(live.filter(function (n) { return n !== first && n !== partner; }))[0]
        : partner;
      tap(second || partner);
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
      '<div class="dm__field is-focus" data-ph="Type fast!"><span class="dm__typed"></span><i class="dm__caret"></i></div>';

    var railFill = body.querySelector('.rush__rail i');
    var comboLbl = body.querySelector('.rush__combo');
    var card = body.querySelector('.rush__card');
    var word = card.querySelector('span');
    var pop = body.querySelector('.rush__pop');
    var missed = body.querySelector('.rush__missed');
    var typed = body.querySelector('.dm__typed');

    var score = 0, combo = 0, lives = 3, i = 0;

    function chrome() {
      root.querySelector('.rush__score').textContent = score;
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

    chrome(); railUpdate();
    if (reduced) {
      word.textContent = WORDS[0].de;
      card.style.setProperty('--x', '30%');
      return;
    }

    while (!r.dead) {
      var w = WORDS[i % WORDS.length];
      word.textContent = w.de;
      missed.classList.remove('show');
      typed.textContent = '';
      card.classList.remove('hit', 'gone');
      card.style.transition = 'none';
      card.style.setProperty('--x', '-4%');
      // Force a reflow so the reset position lands before the run starts.
      void card.offsetWidth;

      var lost = Math.random() < 0.18;
      var run = 3400;
      card.style.transition = 'transform ' + run + 'ms linear';
      card.style.setProperty('--x', lost ? '78%' : '78%');

      // Type the answer partway down the track.
      await r.wait(620);
      if (r.dead) return;
      await typeInto(r, typed, lost ? w.en.slice(0, 2) : w.en, 78);
      if (r.dead) return;

      if (lost) {
        await r.wait(1500);
        if (r.dead) return;
        combo = 0; lives = Math.max(0, lives - 1);
        card.classList.add('gone');
        missed.innerHTML = 'Missed — the answer was <b>' + w.en + '</b>';
        missed.classList.add('show');
        floatPop('− miss', true);
        if (lives === 0) lives = 3;
      } else {
        await r.wait(260);
        if (r.dead) return;
        combo++;
        var pts = Math.round(100 * mult());
        score += pts;
        card.classList.add('hit');
        floatPop('+' + pts + (mult() > 1 ? '  ×' + mult() : ''), false);
      }
      chrome(); railUpdate();
      await r.wait(720);
      if (r.dead) return;
      i++;
    }

    function floatPop(text, bad) {
      pop.textContent = text;
      pop.className = 'rush__pop show' + (bad ? ' bad' : '');
      setTimeout(function () { pop.className = 'rush__pop'; }, 800);
    }
  }

  // ═════════════════════════════════════════════════════════════════════
  // 7 · SPELL — hear it, spell it. No text prompt unless you ask for one.
  // ═════════════════════════════════════════════════════════════════════
  async function demoSpell(r, root, mode) {
    var body = root._body;
    body.innerHTML =
      '<div class="pc pc--spell">' +
        '<button class="sp__speak" tabindex="-1">' + sym('volume_up') + '<i></i><i></i></button>' +
        '<div class="sp__label">Listen and spell</div>' +
        '<button class="sp__hint" tabindex="-1">' + sym('lightbulb') + 'Show hint</button>' +
        '<div class="sp__hinttext"></div>' +
      '</div>' +
      '<div class="dm__field" data-ph="Spell the word"><span class="dm__typed"></span><i class="dm__caret"></i>' +
        '<span class="dm__fb"></span></div>' +
      '<div class="dm__correction"></div>' +
      '<div class="dm__grow"></div>' +
      '<button class="chunky chunky--mode" tabindex="-1">' + sym('check') + 'Check</button>';

    var speak = body.querySelector('.sp__speak');
    var hintBtn = body.querySelector('.sp__hint');
    var hintTxt = body.querySelector('.sp__hinttext');
    var field = body.querySelector('.dm__field');
    var typed = body.querySelector('.dm__typed');
    var fb = body.querySelector('.dm__fb');
    var corr = body.querySelector('.dm__correction');
    var btn = body.querySelector('.chunky');
    var i = 0;

    if (reduced) { typed.textContent = WORDS[0].de; field.classList.add('is-ok'); return; }

    hintBtn.addEventListener('click', function () {
      hintBtn.style.display = 'none';
      hintTxt.textContent = WORDS[i % WORDS.length].en;
      hintTxt.classList.add('show');
    });

    while (!r.dead) {
      var w = WORDS[i % WORDS.length];
      setPill(root, ((i % WORDS.length) + 1) + ' / ' + WORDS.length);
      setProgress(root, ((i % WORDS.length) + 1) / WORDS.length);
      field.className = 'dm__field';
      typed.textContent = ''; fb.innerHTML = '';
      corr.textContent = ''; corr.classList.remove('show');
      hintBtn.style.display = '';
      hintTxt.classList.remove('show');

      speak.classList.add('ring');
      await r.wait(900);
      speak.classList.remove('ring');
      if (r.dead) return;

      field.classList.add('is-focus');
      var slip = i % 5 === 4;
      await typeInto(r, typed, slip ? w.de.replace('ß', 'ss').slice(0, -1) : w.de, 92);
      if (r.dead) return;
      await r.wait(380);
      btn.classList.add('is-press');
      await r.wait(130);
      btn.classList.remove('is-press');
      if (r.dead) return;

      if (slip) {
        field.className = 'dm__field is-bad shake';
        fb.innerHTML = sym('cancel');
        corr.textContent = 'Correct spelling: ' + w.de;
        corr.classList.add('show');
        await r.wait(1900);
      } else {
        field.className = 'dm__field is-ok';
        fb.innerHTML = sym('check_circle');
        await r.wait(1050);
      }
      i++;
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

    function frame(inner) {
      body.innerHTML =
        '<div class="ph">' + phases.map(function (p, n) {
          return (n ? '<div class="ph__link' + (n <= phase ? ' on' : '') + '"></div>' : '') +
            '<div class="ph__step' + (n === phase ? ' now' : n < phase ? ' done' : '') + '">' +
              '<span class="ph__dot">' + sym(n < phase ? 'check' : p.icon) + '</span>' +
              '<span class="ph__lbl">' + p.label + '</span>' +
            '</div>';
        }).join('') + '</div>' +
        '<div class="ph__round">ROUND ' + round + '</div>' +
        (streak >= 3 ? '<div class="ph__streak">' + sym('local_fire_department') + streak + '</div>' : '') +
        inner;
    }

    if (reduced) {
      frame('<div class="pc"><div class="pc__word">' + WORDS[0].de + '</div>' +
        '<div class="fc__hint">Tap to reveal</div></div>');
      setPill(root, '0 / 10');
      return;
    }

    while (!r.dead) {
      var w = WORDS[mastered % WORDS.length];
      setPill(root, mastered + ' / ' + WORDS.length);
      setProgress(root, mastered / WORDS.length);

      if (phase === 0) {
        frame('<div class="fc"><div class="fc__card">' +
            '<div class="fc__face fc__front"><div class="fc__word">' + w.de + '</div>' +
              '<div class="fc__hint">Tap to reveal</div></div>' +
            '<div class="fc__face fc__back"><div class="fc__word">' + w.en + '</div>' +
              '<div class="fc__hint">Answer</div></div>' +
          '</div></div>' +
          '<button class="chunky chunky--mode" tabindex="-1">Got it</button>');
        var fcard = body.querySelector('.fc__card');
        fcard.addEventListener('click', function () { fcard.classList.toggle('is-flipped'); });
        await r.wait(1200);
        if (r.dead) return;
        fcard.classList.add('is-flipped');
        await r.wait(1400);
      } else if (phase === 1) {
        var choices = shuffled(distractors(w.en, 3).concat([w.en]));
        frame('<div class="pc pc--sm"><div class="pc__word">' + w.de + '</div></div>' +
          '<div class="opts">' + choices.map(function (c, n) {
            return '<button class="opt" tabindex="-1" style="--d:' + (n * 55) + 'ms" data-right="' +
              (c === w.en) + '">' + c + '<span class="opt__ico"></span></button>';
          }).join('') + '</div>');
        await r.wait(1400);
        if (r.dead) return;
        var right = body.querySelector('[data-right="true"]');
        right.classList.add('is-ok');
        right.querySelector('.opt__ico').innerHTML = sym('check_circle');
        await r.wait(1100);
      } else {
        frame('<div class="pc pc--sm"><div class="pc__word">' + w.de + '</div></div>' +
          '<div class="dm__field is-focus" data-ph="Type the answer"><span class="dm__typed"></span>' +
            '<i class="dm__caret"></i><span class="dm__fb"></span></div>' +
          '<div class="dm__grow"></div>' +
          '<button class="chunky chunky--mode" tabindex="-1">' + sym('check') + 'Check</button>');
        await r.wait(500);
        await typeInto(r, body.querySelector('.dm__typed'), w.en, 72);
        if (r.dead) return;
        await r.wait(360);
        body.querySelector('.dm__field').className = 'dm__field is-ok';
        body.querySelector('.dm__fb').innerHTML = sym('check_circle');
        await r.wait(1000);
      }

      if (r.dead) return;
      phase++;
      if (phase > 2) {
        phase = 0; mastered++; streak++;
        if (mastered >= WORDS.length) { mastered = 0; round++; streak = 0; }
      }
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
        '<span class="st__chips">' + WORDS.slice(0, 5).map(function (w) {
          return '<span class="st__chip">' + w.de.replace(/^(der|die|das) /, '') + '</span>';
        }).join('') + '</span></div>' +
      '<div class="st__hint">' + sym('touch_app') + 'Tap a word to translate</div>' +
      '<div class="st__card"><p class="st__text"></p></div>';

    var text = body.querySelector('.st__text');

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

    // Tap-to-translate — the on-device ML Kit lookup, faked with the pair.
    var openTip = null;
    text.addEventListener('click', function (e) {
      var w = e.target.closest && e.target.closest('.st__w');
      if (!w) return;
      e.stopPropagation();
      if (openTip) openTip.classList.remove('on');
      if (openTip === w) { openTip = null; return; }
      w.classList.add('on');
      openTip = w;
      var tip = document.getElementById('tip');
      if (!tip) return;
      var box = w.getBoundingClientRect();
      tip.innerHTML = '<s>ON DEVICE</s>' + w.dataset.t;
      tip.style.left = (box.left + box.width / 2) + 'px';
      tip.style.top = box.top + 'px';
      tip.classList.add('show');
    });

    var full = parts.reduce(function (n, p) { return n + p.t.length; }, 0);
    if (reduced) { paint(null); return; }

    while (!r.dead) {
      // The generation stream, at roughly the pace the model returns it.
      for (var n = 0; n <= full; n += 3) {
        if (r.dead) return;
        paint(n);
        await r.wait(18);
      }
      paint(null);
      if (r.dead) return;
      await r.wait(1400);

      // Then walk the highlights, showing what a tap gives you.
      var marks = body.querySelectorAll('.st__w');
      for (var k = 0; k < marks.length; k++) {
        if (r.dead) return;
        marks[k].classList.add('on');
        await r.wait(760);
        marks[k].classList.remove('on');
        await r.wait(180);
      }
      await r.wait(900);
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
      hideTimer = null;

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
                sym('android') + 'Get the app</a>' +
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

    document.addEventListener('keydown', function (e) {
      if (overlay.hidden) return;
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
  }

  function open(key) {
    var mode = byKey[key];
    if (!mode) return;
    // A reopen during the 240ms close still has hidden === false, so the
    // enter class must be re-applied unconditionally — otherwise the panel
    // stays at opacity 0 and the modal appears not to open at all.
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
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
    stage.innerHTML = '';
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
      opts.rightHTML = '<span class="dm__pill">1 / 12</span>' +
        '<span class="dm__hearts">' + sym('favorite') + '5</span>';
    } else if (mode.key === 'story') {
      opts.rightHTML = '<span class="dm__pill">B1 · 10 words</span>';
      opts.progress = false;
    }
    var root = shell(mode, opts);
    if (mode.key === 'story') root.classList.add('dm--story');
    stage.appendChild(root);
    root.classList.add('dm--enter');

    var myRunner = runner;
    mode.build(myRunner, root, mode);

    overlay.querySelector('.mx__close').focus({ preventScroll: true });
    if (history.replaceState) {
      history.replaceState(null, '', '#mode-' + key);
    }
  }

  function close() {
    if (overlay.hidden) return;
    if (runner) { runner.kill(); runner = null; }
    overlay.classList.remove('is-open');
    document.body.classList.remove('mx-open');
    var tip = document.getElementById('tip');
    if (tip) tip.classList.remove('show');
    hideTimer = setTimeout(function () {
      hideTimer = null;
      overlay.hidden = true;
      stage.innerHTML = '';
    }, 240);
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
