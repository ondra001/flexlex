/* FlexLex — in-browser study overlay.
 *
 * A taster, not the app: Flashcards + Write over a word list that is already
 * in memory on the calling page. Deliberately has no storage, no scoring
 * history, and no SRS — those live in the app, and the results screen points
 * there.
 *
 * Used by:
 *   /create — study the set you're building, before you've shared it.
 *   /s      — study a set someone shared with you, before installing.
 *
 * Both callers already hold the pairs, so this module never decodes a link,
 * never touches the network, and never persists anything.
 *
 * Usage:  FlexLexStudy.open({ name, src, tgt, pairs: [{word, translation}] })
 *
 * Word data can come from a stranger's URL fragment, so every user string is
 * written with textContent — never innerHTML.
 */
(function () {
  'use strict';

  var PLAY_URL =
    'https://play.google.com/store/apps/details?id=com.flexlex.app';

  // iOS only runs :active presses once the page has a touchstart listener;
  // the overlay's buttons rely on them (passive, so scrolling never waits).
  if (window.matchMedia && window.matchMedia('(hover: none)').matches) {
    document.addEventListener('touchstart', function () {}, { passive: true });
  }

  var CSS = [
    '.flx-study{position:fixed;inset:0;z-index:9999;background:var(--scaffold);',
    'color:var(--ink);display:flex;flex-direction:column;overflow-y:auto;',
    'font-family:\'Inter\',system-ui,-apple-system,sans-serif;',
    'line-height:1.5;-webkit-tap-highlight-color:transparent;overscroll-behavior:contain}',
    'html.flx-study-open,html.flx-study-open body{overscroll-behavior-x:none}',
    '.flx-study *{box-sizing:border-box;margin:0;padding:0}',
    '.flx-study__bar{display:flex;align-items:center;gap:12px;padding:16px 20px;',
    'border-bottom:1px solid var(--hairline);position:sticky;top:0;',
    'background:var(--scaffold);z-index:2}',
    '.flx-study__title{font-family:\'Nunito\',system-ui,sans-serif;font-weight:900;',
    'letter-spacing:-0.03em;font-size:1rem;',
    'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1}',
    '.flx-study__sub{color:var(--muted);font-size:0.85rem;white-space:nowrap}',
    '.flx-study__x{flex:none;width:36px;height:36px;border-radius:var(--r-sm);',
    'background:var(--card);border:1px solid var(--card-border);color:var(--muted);',
    'cursor:pointer;font-family:inherit;display:flex;align-items:center;',
    'justify-content:center;transition:background var(--t-fast),color var(--t-fast)}',
    '.flx-study__x:hover{color:var(--ink);background:var(--card-2)}',
    '.flx-study__body{flex:1;width:100%;max-width:640px;margin:0 auto;',
    'padding:24px 20px 40px;display:flex;flex-direction:column}',

    /* mode picker */
    '.flx-pick{display:flex;flex-direction:column;gap:14px;margin:auto 0}',
    '.flx-pick h2{font-family:\'Nunito\',system-ui,sans-serif;font-weight:900;',
    'font-size:1.5rem;letter-spacing:-0.03em;line-height:1.06;margin-bottom:2px}',
    '.flx-pick p.lead{color:var(--muted);margin-bottom:10px}',
    '.flx-mode{display:flex;align-items:center;gap:16px;text-align:left;',
    'padding:18px;border-radius:var(--r-lg);background:var(--card);cursor:pointer;',
    'border:1px solid var(--card-border);color:inherit;font-family:inherit;',
    'width:100%;box-shadow:var(--card-shadow);',
    'transition:border-color var(--t-fast),transform var(--t-fast)}',
    '.flx-mode:hover:not(:disabled){border-color:var(--accent);transform:translateY(-1px)}',
    '.flx-mode:disabled{opacity:0.45;cursor:not-allowed}',
    '.flx-mode__ic{flex:none;width:48px;height:48px;border-radius:14px;',
    'display:flex;align-items:center;justify-content:center;font-size:1.4rem}',
    '.flx-mode__t{font-family:\'Nunito\',system-ui,sans-serif;font-weight:800;',
    'font-size:1.05rem;letter-spacing:-0.01em}',
    '.flx-mode__d{color:var(--muted);font-size:0.88rem}',
    '.flx-opt{display:flex;align-items:center;justify-content:space-between;',
    'gap:12px;padding:14px 18px;border-radius:var(--r-md);background:var(--card);',
    'border:1px solid var(--card-border);margin-top:4px}',
    '.flx-opt__l{font-size:0.9rem}',
    '.flx-opt__h{color:var(--muted);font-size:0.8rem;margin-top:2px}',
    '.flx-swap{flex:none;padding:9px 14px;border-radius:var(--r-sm);',
    'background:var(--btn-face);box-shadow:0 3px 0 var(--btn-depth);',
    'border:0;color:var(--ink);cursor:pointer;',
    'font-family:\'Nunito\',system-ui,sans-serif;font-weight:800;font-size:0.85rem;',
    'white-space:nowrap;display:inline-flex;align-items:center;gap:7px;',
    'transition:transform var(--t-fast) ease-out,box-shadow var(--t-fast) ease-out}',
    '.flx-swap:active{transform:translateY(3px);box-shadow:none}',
    '.flx-swap[aria-pressed="true"]{background:var(--accent-soft);',
    'box-shadow:0 3px 0 var(--accent-depth);color:var(--accent)}',

    /* progress */
    '.flx-prog{height:6px;border-radius:var(--r-pill);background:var(--track);',
    'overflow:hidden;margin-bottom:20px;flex:none}',
    '.flx-prog__f{height:100%;border-radius:var(--r-pill);',
    'background:linear-gradient(180deg,var(--accent-lite),var(--accent));',
    'width:0;transition:width .25s ease}',

    /* flashcard */
    '.flx-card{perspective:1400px;flex:1;min-height:260px;margin-bottom:20px;',
    'cursor:pointer;border:none;background:none;padding:0;width:100%;',
    'font-family:inherit;color:inherit;display:block}',
    '.flx-card__in{position:relative;width:100%;height:100%;min-height:260px;',
    'transition:transform .45s cubic-bezier(.2,.8,.2,1);transform-style:preserve-3d}',
    '.flx-card.is-flipped .flx-card__in{transform:rotateY(180deg)}',
    '.flx-card__f,.flx-card__b{position:absolute;inset:0;display:flex;',
    'flex-direction:column;align-items:center;justify-content:center;gap:10px;',
    'padding:28px;border-radius:var(--r-lg);backface-visibility:hidden;',
    '-webkit-backface-visibility:hidden;border:1px solid var(--card-border);',
    'background:var(--card);box-shadow:var(--card-shadow);',
    'text-align:center;overflow-y:auto}',
    '.flx-card__b{transform:rotateY(180deg);',
    'background:var(--card-2);border-color:var(--accent)}',
    '.flx-card__txt{font-family:\'Nunito\',system-ui,sans-serif;',
    'font-size:clamp(1.4rem,5vw,2rem);font-weight:900;',
    'letter-spacing:-0.03em;overflow-wrap:anywhere}',
    '.flx-card__hint{color:var(--muted);font-size:0.8rem}',
    '.flx-card__side{color:var(--muted);font-size:0.72rem;text-transform:uppercase;',
    'letter-spacing:1px;font-weight:700}',
    '.flx-nav{display:flex;gap:12px;align-items:center;flex:none}',
    '.flx-nav__b{flex:1;padding:14px;border-radius:var(--r-md);',
    'background:var(--btn-face);box-shadow:0 4px 0 var(--btn-depth);',
    'border:0;color:var(--ink);cursor:pointer;',
    'font-family:\'Nunito\',system-ui,sans-serif;font-weight:800;font-size:0.95rem;',
    'transition:transform var(--t-fast) ease-out,box-shadow var(--t-fast) ease-out}',
    '.flx-nav__b:active:not(:disabled){transform:translateY(4px);box-shadow:none}',
    '.flx-nav__b:disabled{opacity:0.35;cursor:not-allowed}',

    /* write */
    '.flx-w{display:flex;flex-direction:column;flex:1}',
    '.flx-w__card{background:var(--card);border:1px solid var(--card-border);',
    'box-shadow:var(--card-shadow);',
    'border-radius:var(--r-lg);padding:28px;text-align:center;margin-bottom:16px}',
    '.flx-w__ask{color:var(--muted);font-size:0.78rem;text-transform:uppercase;',
    'letter-spacing:1px;font-weight:700;margin-bottom:10px}',
    '.flx-w__word{font-family:\'Nunito\',system-ui,sans-serif;',
    'font-size:clamp(1.4rem,5vw,2rem);font-weight:900;',
    'letter-spacing:-0.03em;overflow-wrap:anywhere}',
    '.flx-w__in{width:100%;padding:15px;border-radius:var(--r-md);',
    'background:var(--card);',
    'border:1px solid var(--card-border);color:var(--ink);font-size:1.05rem;',
    'font-family:inherit;text-align:center}',
    '.flx-w__in:focus{outline:none;border-color:var(--accent);',
    'box-shadow:0 0 0 3px var(--accent-soft)}',
    '.flx-w__in:disabled{opacity:0.7}',
    '.flx-w__in.is-ok{border-color:var(--accent)}',
    '.flx-w__in.is-no{border-color:var(--danger)}',
    '.flx-fb{min-height:52px;margin-top:12px;font-size:0.92rem;',
    'display:flex;flex-direction:column;gap:2px;justify-content:center}',
    '.flx-fb__ok{color:var(--accent);font-weight:700}',
    '.flx-fb__no{color:var(--danger);font-weight:700}',
    '.flx-fb__near{color:var(--story-ink);font-weight:700}',
    '.flx-fb__ans{color:var(--muted)}',
    '.flx-fb__ans b{color:var(--ink)}',

    /* results */
    '.flx-res{margin:auto 0;text-align:center}',
    '.flx-res__pc{font-family:\'Nunito\',system-ui,sans-serif;font-size:3.4rem;',
    'font-weight:900;letter-spacing:-0.05em;line-height:1.06;color:var(--accent)}',
    '.flx-res__s{color:var(--muted);margin-bottom:24px}',
    '.flx-res__ic{color:var(--accent);display:flex;justify-content:center;',
    'margin-bottom:10px}',
    '.flx-res__cta{background:var(--card);border:1px solid var(--card-border);',
    'box-shadow:var(--card-shadow);',
    'border-radius:var(--r-lg);padding:22px;margin-bottom:16px;text-align:left}',
    '.flx-res__cta h3{font-family:\'Nunito\',system-ui,sans-serif;font-weight:900;',
    'letter-spacing:-0.03em;font-size:1.05rem;margin-bottom:6px}',
    '.flx-res__cta p{color:var(--muted);font-size:0.9rem;margin-bottom:14px}',
    '.flx-btn{display:block;width:100%;padding:14px 20px;border-radius:var(--r-md);',
    'font-family:\'Nunito\',system-ui,sans-serif;font-weight:800;font-size:1rem;',
    'letter-spacing:-0.01em;border:0;cursor:pointer;',
    'text-align:center;text-decoration:none;margin-bottom:10px;',
    'transition:transform var(--t-fast) ease-out,box-shadow var(--t-fast) ease-out}',
    '.flx-btn:active{transform:translateY(4px);box-shadow:none}',
    '.flx-btn--p{background:linear-gradient(180deg,var(--accent-lite),var(--accent));',
    'color:var(--on-accent);box-shadow:0 4px 0 var(--accent-depth)}',
    '.flx-btn--g{background:var(--btn-face);color:var(--ink);',
    'box-shadow:0 4px 0 var(--btn-depth)}',
    '.flx-miss{text-align:left;margin-top:8px}',
    '.flx-miss h4{font-size:0.78rem;text-transform:uppercase;letter-spacing:1px;',
    'color:var(--muted);margin-bottom:8px}',
    '.flx-miss__r{display:flex;justify-content:space-between;gap:16px;',
    'padding:11px 0;border-bottom:1px solid var(--hairline);font-size:0.92rem}',
    '.flx-miss__r:last-child{border-bottom:none}',
    '.flx-miss__t{color:var(--muted);text-align:right}',
    ''
  ].join('');

  /* ── Setup screen: the app's setup_kit, rebuilt (setup_kit.dart) ──────
   * Section labels Nunito 900 12px caps; pill toggle pad 5 r16 with the
   * selected segment filled in the mode colour; stepper r16 with a 24px
   * Nunito number; toggle rows with a 36px tinted icon square and a
   * switch; a chunky Start in the mode colour with a summary line.
   * --mc is the mode colour (green Flashcards, blue Write). */
  var SETUP_CSS = `
.flx-su{max-width:560px;margin:0 auto;padding:6px 2px 24px}
.flx-su>*{animation:flx-up 520ms cubic-bezier(.2,1.25,.4,1) both}
.flx-su>*:nth-child(2){animation-delay:40ms}.flx-su>*:nth-child(3){animation-delay:80ms}
.flx-su>*:nth-child(4){animation-delay:120ms}.flx-su>*:nth-child(5){animation-delay:160ms}
.flx-su>*:nth-child(6){animation-delay:200ms}.flx-su>*:nth-child(7){animation-delay:240ms}
.flx-su>*:nth-child(n+8){animation-delay:280ms}
@keyframes flx-up{from{opacity:0;transform:translateY(14px) scale(.98)}to{opacity:1;transform:none}}
.flx-su__head{display:flex;align-items:center;gap:14px;margin-bottom:6px}
.flx-su__ic{width:56px;height:56px;flex:none;border-radius:17px;display:grid;place-items:center;
  animation:flx-up 520ms cubic-bezier(.2,1.25,.4,1) both,flx-hop 3.4s ease-in-out 1s infinite!important}
.flx-su__ic .ic-chip{width:56px;height:56px;border-radius:17px}
.flx-su__ic.is-plain{background:var(--mc);color:#fff}
@keyframes flx-hop{0%,70%,100%{transform:none}78%{transform:translateY(-6px) rotate(-6deg)}86%{transform:translateY(0) scale(1.05,.95)}92%{transform:rotate(2deg)}}
.flx-su__head h2{font-family:'Nunito',system-ui,sans-serif;font-weight:900;font-size:1.6rem;line-height:1.05;letter-spacing:-.02em}
.flx-su__head p{color:var(--muted);font-size:.88rem;margin-top:3px}
.flx-su__lbl{font-family:'Nunito',system-ui,sans-serif;font-weight:900;font-size:12px;letter-spacing:.8px;
  text-transform:uppercase;color:var(--muted);padding:18px 2px 9px}
.flx-su__pill{position:relative;display:flex;padding:5px;border-radius:16px;background:var(--card);
  border:1.5px solid var(--card-border)}
.flx-su__knob{position:absolute;top:5px;bottom:5px;left:5px;width:calc(50% - 5px);border-radius:12px;
  background:var(--mc);box-shadow:0 3px 0 color-mix(in srgb,var(--mc) 60%,#000);
  transition:transform 420ms cubic-bezier(.2,1.4,.4,1)}
.flx-su__pill.is-b .flx-su__knob{transform:translateX(100%)}
.flx-su__pill button{position:relative;flex:1;min-width:0;padding:11px 6px;border:0;background:none;cursor:pointer;
  font:800 13px 'Nunito',system-ui,sans-serif;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
  transition:color 200ms}
.flx-su__pill button[aria-checked="true"]{color:#fff}
.flx-su__step{display:flex;align-items:center;gap:8px;padding:7px 9px;border-radius:16px;background:var(--card);
  border:1.5px solid var(--card-border)}
.flx-su__sb{width:44px;height:44px;flex:none;border-radius:13px;border:0;cursor:pointer;
  background:color-mix(in srgb,var(--mc) 14%,transparent);color:var(--mc);font:900 24px/1 'Nunito',system-ui,sans-serif;
  transition:transform 160ms,background 160ms;touch-action:manipulation;user-select:none}
.flx-su__sb:hover:not(:disabled){background:color-mix(in srgb,var(--mc) 22%,transparent)}
.flx-su__sb:active:not(:disabled){transform:scale(.9)}
.flx-su__sb:disabled{opacity:.35;cursor:default}
.flx-su__num{flex:1;text-align:center;line-height:1.1}
.flx-su__num input{width:100%;max-width:120px;border:0;background:none;text-align:center;color:var(--ink);
  font:900 24px 'Nunito',system-ui,sans-serif;-moz-appearance:textfield;appearance:textfield}
.flx-su__num input::-webkit-inner-spin-button,.flx-su__num input::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}
.flx-su__num input:focus{outline:none}
.flx-su__num small{display:block;color:var(--muted);font-size:.74rem;font-weight:600}
.flx-su__num.is-bump input{animation:flx-bump 260ms cubic-bezier(.2,1.6,.4,1)}
@keyframes flx-bump{40%{transform:scale(1.22)}}
.flx-su__chips{display:flex;gap:7px;margin-top:9px;flex-wrap:wrap}
.flx-su__chips button{padding:7px 14px;border-radius:99px;border:1.5px solid var(--card-border);background:var(--card);
  font:800 12.5px 'Nunito',system-ui,sans-serif;color:var(--muted);cursor:pointer;transition:all 200ms}
.flx-su__chips button.is-on{background:color-mix(in srgb,var(--mc) 14%,var(--card));border-color:var(--mc);color:var(--mc)}
.flx-su__row{display:flex;align-items:center;gap:12px;width:100%;margin-bottom:9px;padding:10px 13px 10px 11px;
  border-radius:16px;background:var(--card);border:1.5px solid var(--card-border);cursor:pointer;text-align:left;
  font:inherit;color:inherit;transition:border-color 200ms,transform 200ms}
.flx-su__row:hover{border-color:color-mix(in srgb,var(--mc) 45%,var(--card-border))}
.flx-su__row:active{transform:scale(.985)}
.flx-su__ri{width:36px;height:36px;flex:none;border-radius:11px;display:grid;place-items:center;
  background:color-mix(in srgb,var(--mc) 13%,transparent);color:var(--mc)}
.flx-su__rt{flex:1;min-width:0}
.flx-su__rt b{display:block;font:800 14px 'Nunito',system-ui,sans-serif}
.flx-su__rt small{display:block;color:var(--muted);font-size:12px;margin-top:1px}
.flx-su__sw{position:relative;width:46px;height:28px;flex:none;border-radius:99px;background:var(--hairline,#ddd);
  transition:background 220ms}
.flx-su__sw::after{content:'';position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:#fff;
  box-shadow:0 1px 3px rgba(0,0,0,.25);transition:transform 380ms cubic-bezier(.2,1.5,.4,1)}
.flx-su__row[aria-checked="true"] .flx-su__sw{background:var(--mc)}
.flx-su__row[aria-checked="true"] .flx-su__sw::after{transform:translateX(18px)}
.flx-su__go{display:flex;align-items:center;gap:16px;margin-top:22px}
.flx-su__sum{flex:1;min-width:0;color:var(--muted);font-weight:600;font-size:13.5px}
.flx-su__ssum{display:none}
.flx-su__start{position:relative;overflow:hidden;display:inline-flex;align-items:center;justify-content:center;gap:8px;
  min-width:220px;height:56px;padding:0 26px;border:0;border-radius:18px;cursor:pointer;color:#fff;
  font:900 1.1rem 'Nunito',system-ui,sans-serif;
  background:linear-gradient(180deg,color-mix(in srgb,var(--mc) 82%,#fff),var(--mc));
  box-shadow:0 5px 0 color-mix(in srgb,var(--mc) 60%,#000);transition:transform 120ms,box-shadow 120ms}
.flx-su__start:hover{transform:translateY(-2px);box-shadow:0 7px 0 color-mix(in srgb,var(--mc) 60%,#000)}
.flx-su__start:active{transform:translateY(5px);box-shadow:0 0 0 color-mix(in srgb,var(--mc) 60%,#000)}
.flx-su__start::after{content:'';position:absolute;inset:0;background:linear-gradient(105deg,transparent 35%,rgba(255,255,255,.45) 50%,transparent 65%);
  transform:translateX(-120%);animation:flx-shine 3.2s ease-in-out 1.2s infinite}
@keyframes flx-shine{0%,55%{transform:translateX(-120%)}85%,100%{transform:translateX(120%)}}
@media (max-width:600px){
  .flx-su__go{flex-direction:column;align-items:stretch;gap:10px;position:sticky;bottom:0;margin:22px -16px 0;
    padding:12px 16px calc(14px + env(safe-area-inset-bottom));background:linear-gradient(transparent,var(--scaffold) 30%)}
  .flx-su__sum{text-align:center}
  .flx-su__start{width:100%}
}
/* Phones + tablets: the setup fills the column (it was shrink-wrapped to
   its widest row by the auto margins in a flex column). On phones it runs
   on the page's 16px gutter, and the Start bar rides the bottom edge over
   a backdrop that turns solid before the button, so rows never show
   through it. */
@media (max-width:1099px){
  .flx-su{width:100%}
}
@media (max-width:600px){
  .flx-study__body:has(>.flx-su){padding:20px 0 0}
  .flx-su{flex:1;display:flex;flex-direction:column;padding:6px 16px 0}
  .flx-su__lbl{font-size:12.5px;padding:22px 2px 10px}
  .flx-su__sum{display:none}
  .flx-su__start{flex-wrap:wrap;row-gap:1px;height:auto;min-height:62px;padding:9px 20px 10px;align-content:center}
  .flx-su__ssum{display:block;flex-basis:100%;font:700 12.5px 'Nunito',system-ui,sans-serif;opacity:.88;
    white-space:nowrap;overflow:hidden;text-overflow:ellipsis;letter-spacing:.01em}
  .flx-su__go{margin-top:auto;padding-top:34px;
    background:linear-gradient(to bottom,color-mix(in srgb,var(--scaffold) 0%,transparent),var(--scaffold) 30px)}
  .flx-study__bar{padding:10px 12px 10px 18px}
}
@media (pointer:coarse){
  .flx-study__x{width:44px;height:44px}
  .flx-su__chips button{position:relative}
  .flx-su__lbl{pointer-events:none}
  .flx-su__chips button::before{content:'';position:absolute;left:50%;top:50%;width:max(100%,44px);height:max(100%,44px);translate:-50% -50%}
}
/* ── card juice: stack, flip, swipe ── */
.flx-deck{position:relative;flex:1;display:flex;flex-direction:column;margin-bottom:38px;touch-action:pan-y}
.flx-deck .flx-card{position:relative;z-index:2;margin-bottom:0;touch-action:pan-y;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
/* The faces live in a 3D (preserve-3d) layer, and Chrome does not carry the
   card's pan-y into it: a sideways drag on the text was taken as a pan and
   cancelled (pointercancel) after ~15px. Every layer states it itself. */
.flx-deck .flx-card *{touch-action:pan-y}
.flx-ghost{position:absolute;left:0;right:0;top:0;bottom:0;border-radius:var(--r-lg);background:var(--card);
  border:1px solid var(--card-border);box-shadow:0 4px 0 var(--btn-depth),var(--card-shadow);transform-origin:50% 100%;transition:transform 420ms cubic-bezier(.2,1.3,.4,1),opacity 300ms}
.flx-ghost:nth-child(1){transform:translateY(24px) scale(.9) rotate(-1.3deg);opacity:.6;z-index:0}
.flx-ghost:nth-child(2){transform:translateY(12px) scale(.95) rotate(.8deg);opacity:.85;z-index:1}
.flx-deck[data-left="1"] .flx-ghost:nth-child(1),.flx-deck[data-left="0"] .flx-ghost{opacity:0;transform:scale(.9)}
.flx-deck.is-riffle .flx-ghost:nth-child(1){transform:translateX(46px) translateY(10px) rotate(12deg)}
.flx-deck.is-riffle .flx-ghost:nth-child(2){transform:translateX(-46px) translateY(6px) rotate(-10deg)}
.flx-card__in{transition:transform 640ms cubic-bezier(.3,1.45,.45,1)!important}
.flx-card.no-anim .flx-card__in{transition:none!important}
.flx-card__f,.flx-card__b{box-shadow:0 5px 0 var(--btn-depth),var(--card-shadow)!important}
.flx-card__b{background:linear-gradient(160deg,color-mix(in srgb,var(--accent) 10%,var(--card)),var(--card))!important;border:2px solid var(--accent)!important}
.flx-card__shine{position:absolute;inset:0;z-index:3;border-radius:var(--r-lg);pointer-events:none;overflow:hidden;
  background:linear-gradient(105deg,transparent 35%,rgba(255,255,255,.55) 50%,transparent 65%) no-repeat;background-size:260% 100%;
  background-position:130% 0;opacity:0}
.flx-card__shine.is-on{animation:flx-cshine 700ms ease-out}
@keyframes flx-cshine{0%{opacity:1;background-position:130% 0}100%{opacity:1;background-position:-30% 0}}
.flx-card{transition:box-shadow 200ms}
.flx-card.is-going-next .flx-card__f,.flx-card.is-going-next .flx-card__b{border-color:var(--cat-blue)!important}
.flx-card.is-going-back .flx-card__f,.flx-card.is-going-back .flx-card__b{border-color:var(--cat-orange)!important}
.flx-prog__f{transition:width 520ms cubic-bezier(.2,1.4,.4,1)!important;position:relative;overflow:hidden}
.flx-prog__f::after{content:'';position:absolute;inset:0;background:linear-gradient(90deg,transparent,rgba(255,255,255,.6),transparent);
  transform:translateX(-100%);animation:flx-pshine 2.2s ease-in-out infinite}
@keyframes flx-pshine{60%,100%{transform:translateX(100%)}}
.flx-w__card{position:relative}
.flx-combo{position:absolute;top:10px;right:10px;padding:4px 11px;border-radius:99px;color:#fff;opacity:0;
  font:900 .78rem 'Nunito',system-ui,sans-serif;background:linear-gradient(135deg,#FFC23D,#FF4D2E);box-shadow:0 3px 0 #C2361E}
.flx-combo.is-on{animation:flx-combo 1600ms cubic-bezier(.2,1.5,.4,1) forwards}
@keyframes flx-combo{0%{opacity:0;transform:scale(.4) rotate(-12deg)}18%{opacity:1;transform:scale(1.2) rotate(4deg)}30%{transform:scale(1) rotate(0)}80%{opacity:1}100%{opacity:.0;transform:translateY(-8px)}}
@media (prefers-reduced-motion:reduce){.flx-prog__f::after{animation:none}}
/* juice */
.flx-pt{position:fixed;z-index:10001;pointer-events:none;border-radius:3px}
.flx-res__pc{background:linear-gradient(135deg,#43A047,#12B6F3);-webkit-background-clip:text;background-clip:text;color:transparent!important}
.flx-res__cta{position:relative;overflow:hidden;border:0!important;color:#fff;text-align:center;
  background:radial-gradient(ellipse 80% 90% at 50% -20%,rgba(255,255,255,.3),transparent 60%),
    linear-gradient(168deg,#86A4E2 0%,#5E76BE 45%,#3F4C93 100%)!important;
  box-shadow:0 5px 0 #232A5E,0 18px 36px -16px rgba(20,30,90,.6)}
.flx-res__cta h3{color:#fff}
.flx-res__cta p{color:rgba(255,255,255,.88)!important}
.flx-res__cta .flx-btn--p{background:linear-gradient(180deg,#66BB6A,#43A047);box-shadow:0 4px 0 #2E7D32;color:#fff}
.flx-res__logo{display:block;width:58px;height:58px;margin:0 auto 10px;border-radius:16px;
  box-shadow:0 0 0 3px rgba(255,255,255,.9),0 6px 14px rgba(10,16,60,.4);animation:flx-hop 3.2s ease-in-out .8s infinite}
@media (prefers-reduced-motion:reduce){.flx-res__logo,.flx-su__start::after{animation:none!important}}
`;

  /* ── r8: the study overlay as an app screen ─────────────────────────
   * Direction is one rule everywhere: NEXT = right (card thrown right,
   * swipe right, screens leave right), BACK = left. Sizes come from the
   * deck box (a container), so the card is a real card on every screen. */
  var R8_CSS = `
.flx-study{--mc:var(--cat-green);--flx-go-depth:color-mix(in srgb,var(--mc) 58%,#000)}
.flx-study:focus,.flx-study :focus:not(:focus-visible){outline:none}
.flx-study__x:focus-visible,.flx-nav__b:focus-visible,.flx-btn:focus-visible,.flx-grade__b:focus-visible,.flx-card:focus-visible{outline:2.5px solid var(--mc);outline-offset:3px}
.flx-study__body{position:relative}
.flx-study:has(.flx-progrow) .flx-study__sub{display:none}
.flx-study__x{touch-action:manipulation;transition:background 160ms,color 160ms,transform 120ms}
.flx-study__x:active{transform:scale(.9)}
@media (hover:none){.flx-study__x:hover{color:var(--muted);background:var(--card)}}

/* progress row */
.flx-progrow{display:flex;align-items:center;gap:12px;margin:0 0 16px;flex:none}
.flx-progrow .flx-prog{flex:1;height:10px;margin:0;overflow:visible;background:var(--track);
  box-shadow:inset 0 1px 2px rgba(0,0,0,.35)}
.flx-progrow .flx-prog__f{position:relative;min-width:10px;overflow:visible;transform-origin:0 50%;
  background-image:linear-gradient(90deg,transparent,rgba(255,255,255,.5),transparent),
    linear-gradient(180deg,color-mix(in srgb,var(--mc) 78%,#fff),var(--mc));
  background-size:38% 100%,100% 100%;background-repeat:no-repeat;background-position:-60% 0,0 0;
  animation:flx-pbar 2.4s ease-in-out infinite;
  transition:width 520ms cubic-bezier(.2,1.3,.4,1)!important}
.flx-progrow .flx-prog__f::after{content:none}
.flx-progrow .flx-prog__f::before{content:'';position:absolute;right:-1px;top:50%;width:10px;height:10px;margin-top:-5px;
  border-radius:50%;background:rgba(255,255,255,.92);box-shadow:0 0 8px 1px var(--mc)}
@keyframes flx-pbar{0%,30%{background-position:-60% 0,0 0}100%{background-position:160% 0,0 0}}
.flx-progrow.is-hot .flx-prog__f{background-image:linear-gradient(90deg,transparent,rgba(255,255,255,.65),transparent),
  linear-gradient(90deg,#FFC23D,#FF8A2E);animation-duration:1.2s}
.flx-progrow.is-hot .flx-prog__f::before{box-shadow:0 0 10px 2px #FF8A2E}
.flx-prog__n{flex:none;min-width:48px;text-align:right;font:900 13px/1 'Nunito',system-ui,sans-serif;
  font-variant-numeric:tabular-nums;color:var(--muted)}
.flx-prog__n b{color:var(--ink);font-size:16px}

/* the deck: a sized card box inside whatever room is left */
.flx-deck{flex:1 1 auto;display:grid;place-items:center;container-type:size;min-height:300px;
  margin:0 0 18px;padding:4px 0 28px;touch-action:pan-y}
.flx-deck__box{position:relative;width:min(100cqw,460px,80cqh);aspect-ratio:4/5;container-type:inline-size}
.flx-deck__box .flx-card{position:absolute;inset:0;margin:0;min-height:0;z-index:2;flex:none;display:block;
  border-radius:var(--r-lg);-webkit-tap-highlight-color:transparent}
.flx-deck__box .flx-card.is-dragging{cursor:grabbing}
.flx-deck__box .flx-card__in{min-height:0;height:100%}
.flx-deck__box .flx-ghost{position:absolute;inset:0;transition:opacity 260ms!important}
.flx-deck[data-left="1"] .flx-ghost:nth-child(1),.flx-deck[data-left="0"] .flx-ghost{opacity:0!important}
.flx-ghost--peek{display:flex;flex-direction:column;align-items:center;justify-content:center;padding:56px 22px;
  text-align:center;overflow:hidden}
.flx-ghost--peek .flx-card__txt{color:var(--ink)}
/* faces */
.flx-deck__box .flx-card__f,.flx-deck__box .flx-card__b{padding:56px 22px 56px;gap:8px}
.flx-deck__box .flx-card__f{transform:translateZ(.1px)}
.flx-deck__box .flx-card__b{transform:rotateY(180deg) translateZ(.1px);padding-bottom:84px;
  background:linear-gradient(165deg,color-mix(in srgb,var(--cat-green) 12%,var(--card)),var(--card) 70%)!important;
  border:2px solid color-mix(in srgb,var(--cat-green) 70%,transparent)!important}
.flx-deck__box .flx-card__txt{font-size:clamp(1.6rem,10.5cqi,3.15rem);line-height:1.08;letter-spacing:-.035em;
  text-wrap:balance;max-width:100%}
.flx-deck__box .flx-card__txt.is-long{font-size:clamp(1.3rem,7.4cqi,2.25rem);line-height:1.12}
.flx-deck__box .flx-card__txt.is-xlong{font-size:clamp(1.05rem,5cqi,1.45rem);line-height:1.32;letter-spacing:-.01em}
.flx-deck__box .flx-card__side{position:absolute;top:16px;left:16px;padding:6px 11px 5px;border-radius:99px;
  background:color-mix(in srgb,var(--ink) 8%,transparent);color:var(--muted);
  font:900 11px/1.1 'Nunito',system-ui,sans-serif;letter-spacing:.9px;text-transform:uppercase;max-width:calc(100% - 32px);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.flx-deck__box .flx-card__b .flx-card__side{background:color-mix(in srgb,var(--cat-green) 18%,transparent);color:var(--cat-green)}
.flx-card__q{font:800 .95rem/1.3 'Nunito',system-ui,sans-serif;color:var(--muted);max-width:100%;overflow-wrap:anywhere}
.flx-deck__box .flx-card__hint{position:absolute;left:12px;right:12px;bottom:18px;display:flex;align-items:center;
  justify-content:center;gap:4px;font-size:.78rem;font-weight:600;color:var(--muted)}
.flx-card__hint svg{flex:none;animation:flx-hintgo 2.6s ease-in-out 1.2s infinite}
@keyframes flx-hintgo{0%,62%,100%{transform:none}72%{transform:translateX(4px)}82%{transform:translateX(-1px)}}
/* flip: a tamer glare, a floor shadow that breathes with the turn */
.flx-deck__box .flx-card__shine{background:linear-gradient(105deg,transparent 40%,rgba(255,255,255,.16) 50%,transparent 60%) no-repeat;
  background-size:260% 100%}
.flx-deck__box .flx-card__shine.is-on{animation:flx-cshine 560ms ease-out}
.flx-deck__box::after{content:'';position:absolute;left:8%;right:8%;bottom:-34px;height:26px;border-radius:50%;z-index:0;
  background:radial-gradient(closest-side,rgba(0,0,0,.45),transparent);pointer-events:none}
.flx-deck__box.is-turning::after{animation:flx-floor 600ms ease-out}
@keyframes flx-floor{40%{opacity:.45;transform:scaleX(.86)}}
/* drag tint + stamps: green = next (right), orange = back (left) */
.flx-card.is-going-next .flx-card__f,.flx-card.is-going-next .flx-card__b{border-color:var(--cat-green)!important}
.flx-card.is-going-back .flx-card__f,.flx-card.is-going-back .flx-card__b{border-color:var(--cat-orange)!important}
.flx-stamp{position:absolute;top:18px;z-index:5;display:flex;align-items:center;gap:3px;padding:6px 10px 5px;
  border-radius:11px;border:2.5px solid;font:900 15px/1 'Nunito',system-ui,sans-serif;letter-spacing:1.4px;font-style:normal;
  background:color-mix(in srgb,var(--card) 88%,transparent);opacity:0;pointer-events:none;
  transition:opacity 140ms,scale 140ms}
.flx-card.is-dragging .flx-stamp{transition:none}
.flx-stamp--next{left:16px;color:var(--cat-green);border-color:var(--cat-green);transform:rotate(-12deg)}
.flx-stamp--back{right:16px;color:var(--cat-orange);border-color:var(--cat-orange);transform:rotate(12deg)}
/* self-grading chips on the back */
.flx-grade{position:absolute;left:14px;right:14px;bottom:14px;display:flex;gap:10px}
.flx-card:not(.is-flipped) .flx-grade{pointer-events:none}
.flx-grade__b{flex:1;min-width:0;height:50px;border:0;border-radius:15px;cursor:pointer;display:inline-flex;align-items:center;
  justify-content:center;gap:7px;font:900 14.5px 'Nunito',system-ui,sans-serif;touch-action:manipulation;
  white-space:nowrap;transition:transform 110ms ease-out,box-shadow 110ms ease-out}
.flx-grade__b--no{background:color-mix(in srgb,var(--cat-orange) 16%,var(--card));color:var(--cat-orange);
  box-shadow:0 4px 0 color-mix(in srgb,var(--cat-orange) 34%,#000)}
.flx-grade__b--ok{background:linear-gradient(180deg,color-mix(in srgb,var(--cat-green) 82%,#fff),var(--cat-green));color:#fff;
  box-shadow:0 4px 0 color-mix(in srgb,var(--cat-green) 55%,#000);text-shadow:0 1px 0 rgba(0,0,0,.18)}
.flx-grade__b:active{transform:translateY(4px);box-shadow:none;transition-duration:50ms}
.flx-grade__b kbd{display:none;font:800 10px/1 'Inter',system-ui,sans-serif;padding:3px 5px;border-radius:5px;
  background:rgba(0,0,0,.18);opacity:.8}
@media (hover:hover) and (pointer:fine){.flx-grade__b kbd{display:inline-block}
  .flx-grade__b:hover{filter:brightness(1.08)}}
.flx-card[data-grade="ok"] .flx-grade__b--ok,.flx-card[data-grade="no"] .flx-grade__b--no{outline:2.5px solid currentColor;outline-offset:2px}
.flx-card[data-grade="ok"] .flx-grade__b--ok{outline-color:var(--cat-green)}
@container (max-width:300px){.flx-grade__b{font-size:13px;gap:5px}.flx-grade__b svg{display:none}}

/* the nav: Back + Shuffle as icon keys, Next as the big thumb button */
.flx-nav{gap:10px;padding-bottom:env(safe-area-inset-bottom)}
.flx-nav__b{height:58px;padding:0 18px;border-radius:18px;display:inline-flex;align-items:center;justify-content:center;
  gap:6px;touch-action:manipulation;user-select:none;-webkit-user-select:none;
  transition:transform 120ms ease-out,box-shadow 120ms ease-out,opacity 200ms,filter 160ms}
.flx-nav__ic{flex:none;width:58px;padding:0;color:var(--ink)}
.flx-nav__go{flex:1;color:#fff;font:900 1.1rem 'Nunito',system-ui,sans-serif;letter-spacing:-.01em;
  background:linear-gradient(180deg,color-mix(in srgb,var(--mc) 80%,#fff),var(--mc));
  box-shadow:0 5px 0 var(--flx-go-depth);text-shadow:0 1px 0 rgba(0,0,0,.18)}
.flx-nav__goic{display:inline-flex;transition:transform 260ms cubic-bezier(.2,1.5,.4,1)}
.flx-nav__b:active:not(:disabled){transform:translateY(4px);box-shadow:none;transition-duration:50ms}
.flx-nav__go:active:not(:disabled){transform:translateY(5px)}
.flx-nav__go:active .flx-nav__goic{transform:translateX(5px)}
.flx-nav__b:disabled{opacity:.3}
@media (hover:hover) and (pointer:fine){
  .flx-nav__b:hover:not(:disabled){filter:brightness(1.1)}
  .flx-nav__go:hover .flx-nav__goic{transform:translateX(3px)}
}

/* write */
.flx-w{flex:1}
@media (hover:hover) and (pointer:fine) and (min-height:700px){.flx-w{padding-top:5vh}}
.flx-w__card{margin-top:14px;padding:36px 22px 32px;border-radius:24px;
  box-shadow:0 5px 0 var(--btn-depth),var(--card-shadow);overflow:visible}
.flx-w__ask{font:900 11.5px/1.2 'Nunito',system-ui,sans-serif;letter-spacing:.9px;margin-bottom:12px}
.flx-w__word{font-size:clamp(1.8rem,7.5vw,2.7rem);line-height:1.08;letter-spacing:-.035em;text-wrap:balance}
.flx-w__word.is-long{font-size:clamp(1.35rem,5.4vw,1.9rem)}
.flx-w__word.is-xlong{font-size:1.15rem;line-height:1.35;letter-spacing:-.01em}
.flx-w__field{position:relative}
.flx-study .flx-w__in{height:58px;padding:0 50px;border-radius:16px;border:2px solid var(--card-border);
  font-size:max(16px,1.12rem);font-weight:600;background:var(--card);
  transition:border-color 160ms,box-shadow 160ms,background-color 160ms}
.flx-study .flx-w__in::placeholder{color:color-mix(in srgb,var(--muted) 70%,transparent);font-weight:500}
.flx-study .flx-w__in:focus{border-color:var(--mc);box-shadow:0 0 0 4px color-mix(in srgb,var(--mc) 20%,transparent)}
.flx-study .flx-w__field.is-ok .flx-w__in{border-color:var(--cat-green);background:color-mix(in srgb,var(--cat-green) 9%,var(--card));
  box-shadow:0 0 0 4px color-mix(in srgb,var(--cat-green) 20%,transparent)}
.flx-study .flx-w__field.is-no .flx-w__in{border-color:var(--danger);background:color-mix(in srgb,var(--danger) 7%,var(--card));
  box-shadow:0 0 0 4px color-mix(in srgb,var(--danger) 16%,transparent)}
.flx-w__mark{position:absolute;right:14px;top:50%;width:28px;height:28px;margin-top:-14px;border-radius:50%;
  display:grid;place-items:center;color:#fff;background:var(--cat-green);transform:scale(0);pointer-events:none;
  transition:transform 340ms cubic-bezier(.2,1.6,.4,1)}
.flx-w__field.is-ok .flx-w__mark,.flx-w__field.is-no .flx-w__mark{transform:scale(1)}
.flx-w__field.is-no .flx-w__mark{background:var(--danger)}
.flx-w__badge{position:absolute;left:50%;top:0;transform:translate(-50%,-50%);display:none;align-items:center;gap:6px;
  padding:7px 14px 7px 11px;border-radius:99px;white-space:nowrap;color:#fff;
  font:900 13.5px/1 'Nunito',system-ui,sans-serif;box-shadow:0 3px 0 rgba(0,0,0,.3)}
.flx-w__badge.is-ok{display:inline-flex;background:linear-gradient(180deg,color-mix(in srgb,var(--cat-green) 82%,#fff),var(--cat-green))}
.flx-w__badge.is-no{display:inline-flex;background:var(--danger)}
.flx-w__badge.is-near{display:inline-flex;background:linear-gradient(180deg,#FFC23D,#F0A818);color:#3A2600}
.flx-fb{min-height:0;margin:12px 0 0;align-items:stretch;text-align:center}
.flx-fb:empty{margin:0}
.flx-fb__sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.flx-fb__card{display:flex;flex-direction:column;align-items:center;gap:2px;padding:12px 16px 13px;border-radius:16px;
  background:color-mix(in srgb,var(--danger) 6%,var(--card));border:1.5px dashed color-mix(in srgb,var(--danger) 45%,var(--card-border))}
.flx-fb__card.is-near{background:color-mix(in srgb,#F0A818 7%,var(--card));border-color:color-mix(in srgb,#F0A818 50%,var(--card-border))}
.flx-fb__card small{color:var(--muted);font:900 10.5px/1.3 'Nunito',system-ui,sans-serif;letter-spacing:.9px;text-transform:uppercase}
.flx-fb__card b{font:900 1.35rem/1.2 'Nunito',system-ui,sans-serif;letter-spacing:-.02em;color:var(--ink);overflow-wrap:anywhere}
.flx-w .flx-w__go{margin-top:14px;display:flex;align-items:center;justify-content:center;gap:6px}
.flx-w .flx-w__go svg{margin-right:-4px}
.flx-w .flx-btn{height:56px;padding:0 20px;border-radius:18px;display:flex;align-items:center;justify-content:center;touch-action:manipulation}
.flx-w .flx-btn--p{background:linear-gradient(180deg,color-mix(in srgb,var(--mc) 80%,#fff),var(--mc));color:#fff;
  box-shadow:0 5px 0 var(--flx-go-depth);font-weight:900;text-shadow:0 1px 0 rgba(0,0,0,.18)}
.flx-w .flx-btn--p:active{transform:translateY(5px);box-shadow:none}
.flx-combo{display:inline-flex;align-items:center;gap:3px;top:0;right:16px;translate:0 -50%;padding:6px 12px 6px 9px;
  animation:none!important;opacity:0;white-space:nowrap}
@media (max-width:600px){.flx-combo span{display:none}}
.flx-combo.is-on{opacity:1}
.flx-combo__n{display:inline-block;font-variant-numeric:tabular-nums}
.flx-combo span{font-weight:800}

/* buttons shared by results */
.flx-btn{touch-action:manipulation}
.flx-btn--mc{display:flex;align-items:center;justify-content:center;gap:8px;height:56px;padding:0 20px;border-radius:18px;
  background:linear-gradient(180deg,color-mix(in srgb,var(--mc) 80%,#fff),var(--mc));color:#fff;font-weight:900;
  box-shadow:0 5px 0 var(--flx-go-depth);text-shadow:0 1px 0 rgba(0,0,0,.18)}
.flx-btn--mc:active{transform:translateY(5px)}
.flx-res .flx-btn--g{height:54px;border-radius:18px;display:flex;align-items:center;justify-content:center}
.flx-btn--quiet{background:none;color:var(--muted);box-shadow:none;font-weight:800;margin:10px auto 0;width:auto;padding:12px 22px}
.flx-btn--quiet:active{transform:scale(.96)}
@media (hover:hover) and (pointer:fine){.flx-btn--quiet:hover{color:var(--ink)}.flx-btn--mc:hover,.flx-res .flx-btn--g:hover{filter:brightness(1.08)}}

/* results */
.flx-res{width:100%;max-width:480px;margin:auto;padding:4px 0 20px}
.flx-res__ring{position:relative;width:156px;height:156px;margin:4px auto 14px}
.flx-res__ring>svg{position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg);overflow:visible}
.flx-res__ring>svg.flx-res__tick{transform:none}
.flx-res__ring .flx-res__pc{position:absolute;inset:0;display:grid;place-items:center;font-size:2.3rem;
  font-variant-numeric:tabular-nums;letter-spacing:-.05em;background:linear-gradient(135deg,#7BE33A,#12B6F3);
  -webkit-background-clip:text;background-clip:text}
.flx-res__h{font:900 1.75rem/1.1 'Nunito',system-ui,sans-serif;letter-spacing:-.03em;margin-bottom:4px;
  display:flex;align-items:center;justify-content:center;gap:10px;flex-wrap:wrap}
.flx-res__perfect{display:inline-flex;align-items:center;gap:4px;padding:5px 11px 5px 8px;border-radius:99px;color:#3A2600;
  background:linear-gradient(135deg,#FFE07A,#FFB020);font:900 12px/1 'Nunito',system-ui,sans-serif;letter-spacing:.4px;
  box-shadow:0 3px 0 #B87400}
.flx-res .flx-res__s{margin-bottom:18px;font-weight:600}
.flx-res__tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:18px}
.flx-res__tile{padding:13px 6px 11px;border-radius:16px;background:var(--card);border:1.5px solid var(--card-border);
  box-shadow:0 3px 0 var(--btn-depth)}
.flx-res__tile b{display:block;font:900 1.6rem/1.1 'Nunito',system-ui,sans-serif;font-variant-numeric:tabular-nums;color:var(--ink)}
.flx-res__tile:first-child b{color:var(--cat-green)}
.flx-res__tile.is-miss b{color:var(--cat-orange)}
.flx-res__tile small{display:block;margin-top:3px;color:var(--muted);font:800 10.5px/1.2 'Nunito',system-ui,sans-serif;
  letter-spacing:.6px;text-transform:uppercase}
.flx-res__acts{margin-bottom:8px}
.flx-res__cta{margin-top:10px}
:root[data-theme="dark"] .flx-res__cta{background:radial-gradient(ellipse 80% 90% at 50% -20%,rgba(140,160,255,.16),transparent 60%),
  linear-gradient(168deg,#262C44,#1B2035)!important;border:1px solid rgba(140,160,255,.18)!important;
  box-shadow:0 5px 0 #0E1124,0 20px 40px -14px rgba(0,0,0,.6)}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .flx-res__cta{background:radial-gradient(ellipse 80% 90% at 50% -20%,rgba(140,160,255,.16),transparent 60%),
  linear-gradient(168deg,#262C44,#1B2035)!important;border:1px solid rgba(140,160,255,.18)!important;
  box-shadow:0 5px 0 #0E1124,0 20px 40px -14px rgba(0,0,0,.6)}}
.flx-study__body:has(>.flx-deck){max-width:540px}
.flx-study__body:has(>.flx-deck)>.flx-progrow,.flx-study__body:has(>.flx-deck)>.flx-nav{width:100%;max-width:var(--cw,100%);margin-left:auto;margin-right:auto}
.flx-su__sb:disabled{opacity:.3;background:transparent;box-shadow:inset 0 0 0 1.5px var(--card-border)}
@media (max-width:600px){
  .flx-study__body:has(>.flx-deck),.flx-study__body:has(>.flx-w),.flx-study__body:has(>.flx-res){padding:16px 16px calc(18px + env(safe-area-inset-bottom))}
  .flx-deck__box{width:100cqw;height:min(100cqh,150cqw,600px);aspect-ratio:auto}
}
@media (prefers-reduced-motion:reduce){.flx-progrow .flx-prog__f,.flx-card__hint svg{animation:none!important}}
`;

  // A burst of little squares from an element's centre: a correct answer,
  // a finished round. Pure DOM + WAAPI, cleans up after itself.
  var BURST = ['#43A047', '#12B6F3', '#FFC23D', '#FF6B9A', '#7C3AED', '#2EE6C5'];
  function burst(from, n, big) {
    if (!from || !from.getBoundingClientRect || !Element.prototype.animate) return;
    var r = from.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    for (var i = 0; i < n; i++) {
      var p = document.createElement('i');
      p.className = 'flx-pt';
      var s = 5 + Math.random() * (big ? 9 : 6);
      p.style.cssText = 'left:' + cx + 'px;top:' + cy + 'px;width:' + s + 'px;height:' + (s * (Math.random() < .5 ? 1 : .45)) +
        'px;background:' + BURST[i % BURST.length];
      document.body.appendChild(p);
      var a = Math.random() * Math.PI * 2, d = (big ? 160 : 70) + Math.random() * (big ? 260 : 90);
      var dx = Math.cos(a) * d, dy = Math.sin(a) * d - (big ? 120 : 30);
      p.animate([
        { transform: 'translate(-50%,-50%) rotate(0)', opacity: 1 },
        { transform: 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px)) rotate(' + (Math.random() * 540 - 270) + 'deg)', opacity: 1, offset: .55 },
        { transform: 'translate(calc(-50% + ' + dx * 1.15 + 'px), calc(-50% + ' + (dy + (big ? 380 : 90)) + 'px)) rotate(' + (Math.random() * 900) + 'deg)', opacity: 0 }
      ], { duration: (big ? 1500 : 750) + Math.random() * 500, easing: 'cubic-bezier(.15,.7,.4,1)' }).onfinish =
        (function (q) { return function () { q.remove(); }; })(p);
    }
  }

  // Two side cannons for a perfect round: from the screen's lower edges,
  // aimed up and inward.
  function cannon(side) {
    if (!Element.prototype.animate) return;
    var W = window.innerWidth, H = window.innerHeight;
    var x0 = side < 0 ? -4 : W + 4, y0 = H * .72;
    for (var i = 0; i < 34; i++) {
      var p = document.createElement('i');
      p.className = 'flx-pt';
      var s = 6 + Math.random() * 7;
      p.style.cssText = 'left:' + x0 + 'px;top:' + y0 + 'px;width:' + s + 'px;height:' + (s * (Math.random() < .5 ? 1 : .45)) +
        'px;background:' + BURST[i % BURST.length];
      document.body.appendChild(p);
      var ang = (side < 0 ? -58 : -122) + (Math.random() * 30 - 15);
      var v = Math.min(W, 900) * (.45 + Math.random() * .4);
      var dx = Math.cos(ang * Math.PI / 180) * v, dy = Math.sin(ang * Math.PI / 180) * v;
      p.animate([
        { transform: 'translate(-50%,-50%) rotate(0)', opacity: 1 },
        { transform: 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px)) rotate(' + (Math.random() * 540 - 270) + 'deg)', opacity: 1, offset: .5 },
        { transform: 'translate(calc(-50% + ' + dx * 1.25 + 'px), calc(-50% + ' + (dy + H * .5) + 'px)) rotate(' + (Math.random() * 900) + 'deg)', opacity: 0 }
      ], { duration: 1500 + Math.random() * 600, delay: Math.random() * 120, easing: 'cubic-bezier(.15,.7,.4,1)', fill: 'backwards' }).onfinish =
        (function (q) { return function () { q.remove(); }; })(p);
    }
  }

  function injectCss() {
    if (document.getElementById('flx-study-css')) return;
    var s = document.createElement('style');
    s.id = 'flx-study-css';
    s.textContent = CSS + SETUP_CSS + R8_CSS;
    document.head.appendChild(s);
  }

  /* Inline stroke icons — no icon font, no network, inherit currentColor.
   * 24×24 grid, 1.6 stroke, round caps. */
  var ICONS = {
    cards:
      '<rect x="2.75" y="7.25" width="12.5" height="14" rx="2.5"/>' +
      '<path d="M7.5 4.25h9.25a2.5 2.5 0 0 1 2.5 2.5v10"/>',
    pen:
      '<path d="M4 20.25h3.9L18.6 9.55a2.76 2.76 0 0 0-3.9-3.9L4 16.35v3.9z"/>' +
      '<path d="M13.9 6.45l3.9 3.9"/>',
    check:
      '<circle cx="12" cy="12" r="9.25"/><path d="M7.75 12.4l2.9 2.9 5.6-5.6"/>',
    close: '<path d="M6.25 6.25l11.5 11.5M17.75 6.25L6.25 17.75"/>',
    shuffle: '<path d="M4 7h3.5c2 0 3.2 1 4.3 2.8l1.4 2.4c1.1 1.8 2.3 2.8 4.3 2.8H20M17 12l3 3-3 3"/>' +
      '<path d="M4 17h3.5c1.2 0 2.1-.4 2.9-1.1M13.6 8.1c.8-.7 1.7-1.1 2.9-1.1H20M17 4l3 3-3 3"/>',
    textcase: '<path d="M3 18l4.5-12L12 18M4.7 13.6h5.6"/><path d="M14.5 12.2c.6-1 1.6-1.5 2.8-1.5 1.8 0 2.9 1 2.9 2.8V18M20.2 15c-.8-.4-1.7-.6-2.6-.6-1.6 0-2.9.8-2.9 2 0 1.1.9 1.8 2.2 1.8 1.4 0 2.6-.7 3.3-1.8"/>',
    bolt: '<path d="M13.5 3L5.5 13.5h6l-1 7.5 8-10.5h-6z"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
    chevR: '<path d="M9.5 5.5L16 12l-6.5 6.5"/>',
    chevL: '<path d="M14.5 5.5L8 12l6.5 6.5"/>',
    tick: '<path d="M5 12.6l4.6 4.6L19.2 7.6"/>',
    loop: '<path d="M19.4 9.5A8 8 0 0 0 5.2 7.6M4.6 14.5a8 8 0 0 0 14.2 1.9"/>' +
      '<path d="M19.6 4.6v5h-5M4.4 19.4v-5h5"/>',
    swap:
      '<path d="M4 8.5h13M13.5 5l3.5 3.5-3.5 3.5"/>' +
      '<path d="M20 15.5H7M10.5 12L7 15.5l3.5 3.5"/>'
  };

  function icon(name, size) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('width', size || 22);
    s.setAttribute('height', size || 22);
    s.setAttribute('fill', 'none');
    s.setAttribute('stroke', 'currentColor');
    s.setAttribute('stroke-width', /^(chevR|chevL|tick|loop|close)$/.test(name) ? '2.2' : '1.6');
    s.setAttribute('stroke-linecap', 'round');
    s.setAttribute('stroke-linejoin', 'round');
    s.setAttribute('aria-hidden', 'true');
    // Static author-written markup only — never user data.
    s.innerHTML = ICONS[name] || '';
    return s;
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text; // never innerHTML — untrusted words
    return n;
  }

  // A long single word (German compounds) must never break mid-word: when
  // its longest word is wider than the room it has, the font shrinks just
  // enough to fit (down to 15px; only past that may it wrap). Inside the
  // card the size is written in cqi so it keeps scaling with the card.
  function fitWords(node) {
    if (!node) return;
    node.style.fontSize = '';
    var par = node.parentNode;
    if (!node.isConnected || !par || !par.clientWidth) return;
    var longest = (node.textContent || '').split(/\s+/).reduce(function (a, b) { return b.length > a.length ? b : a; }, '');
    if (longest.length < 9) return;
    var ps = getComputedStyle(par);
    var room = par.clientWidth - parseFloat(ps.paddingLeft) - parseFloat(ps.paddingRight);
    var probe = document.createElement('span');
    probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;left:0;top:0';
    probe.textContent = longest;
    node.appendChild(probe);
    var w = probe.offsetWidth;   // layout width: unaffected by the card's transforms
    node.removeChild(probe);
    if (!(w > room) || room <= 0) return;
    var fs = parseFloat(getComputedStyle(node).fontSize);
    var px = Math.max(15, Math.floor(fs * (room / w) * 0.97 * 10) / 10);
    var box = node.closest('.flx-deck__box');
    node.style.fontSize = box && box.clientWidth ? (px / box.clientWidth * 100).toFixed(2) + 'cqi' : px + 'px';
  }
  var fitRaf = 0;
  window.addEventListener('resize', function () {
    if (fitRaf) return;
    fitRaf = requestAnimationFrame(function () {
      fitRaf = 0;
      Array.prototype.forEach.call(document.querySelectorAll('.flx-study [data-fit]'), fitWords);
    });
  });

  function shuffled(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* ── answer checking ───────────────────────────────────────────────────
   * Lenient on the things that aren't the point (case, spacing, an article
   * the set didn't ask for), strict on the thing that is (the word). Accents
   * are graded as "nearly" rather than wrong: marking `cafe` a failure
   * teaches nothing, but silently accepting it hides a real spelling.
   */
  function norm(s) {
    return (s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function bare(s) {
    // NFD splits é into e + U+0301, which the range below then strips.
    return norm(s).normalize('NFD').replace(/[̀-ͯ]/g, '');
  }

  // "the cat / a cat" and "der Hund, das Tier" both offer several answers.
  function alternatives(expected) {
    return expected
      .split(/[\/,;]|\bor\b/)
      .map(function (s) { return s.trim(); })
      .filter(Boolean);
  }

  // → 'ok' | 'near' (right word, wrong accents) | 'no'
  function grade(input, expected) {
    var alts = alternatives(expected);
    if (!alts.length) alts = [expected];
    var i;
    for (i = 0; i < alts.length; i++) {
      if (norm(input) === norm(alts[i])) return 'ok';
    }
    for (i = 0; i < alts.length; i++) {
      if (bare(input) && bare(input) === bare(alts[i])) return 'near';
    }
    return 'no';
  }

  // Exact letters including case, against any of the accepted alternatives.
  function sameCase(input, expected) {
    var a = alternatives(expected); if (!a.length) a = [expected];
    var v = (input || '').trim().replace(/\s+/g, ' ');
    for (var i = 0; i < a.length; i++) {
      var e = a[i].trim().replace(/\s+/g, ' ');
      if (v === e || v.normalize('NFD').replace(/[̀-ͯ]/g, '') === e.normalize('NFD').replace(/[̀-ͯ]/g, '')) return true;
    }
    return false;
  }

  function isAndroid() {
    return /Android/i.test(navigator.userAgent || '');
  }

  var FlexLexStudy = {
    open: function (set) {
      injectCss();

      var all = (set.pairs || [])
        .map(function (p) {
          return {
            word: (p.word || '').trim(),
            translation: (p.translation || '').trim()
          };
        })
        .filter(function (p) { return p.word || p.translation; });

      if (!all.length) return;

      // Reversed so the prompt is the language you're recalling *into*.
      var flipped = false;
      var overlay = el('div', 'flx-study');
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('aria-label', 'Study ' + (set.name || 'set'));

      var lastFocus = document.activeElement;
      var scrollY = window.scrollY;
      document.body.style.overflow = 'hidden';
      // No sideways overscroll while studying: a swipe on a card must never
      // turn into the browser's back/forward gesture (fx.css §61).
      document.documentElement.classList.add('flx-study-open');

      // ── chrome ──────────────────────────────────────────────────────────
      var bar = el('div', 'flx-study__bar');
      var title = el('div', 'flx-study__title', set.name || 'Study');
      var sub = el('div', 'flx-study__sub');
      var x = el('button', 'flx-study__x');
      x.appendChild(icon('close', 18));
      x.type = 'button';
      x.setAttribute('aria-label', 'Close study');
      bar.appendChild(title);
      bar.appendChild(sub);
      bar.appendChild(x);

      var body = el('div', 'flx-study__body');
      overlay.appendChild(bar);
      overlay.appendChild(body);

      var onKey = null;

      var closing = false;
      function close() {
        if (closing) return;
        closing = true;
        if (onKey) document.removeEventListener('keydown', onKey);
        onKey = null;
        var fin = function () {
          document.body.style.overflow = '';
          document.documentElement.classList.remove('flx-study-open');
          overlay.remove();
          window.scrollTo(0, scrollY);
          if (lastFocus && lastFocus.focus) {
            try { lastFocus.focus({ preventScroll: true }); } catch (e) { lastFocus.focus(); }
          }
        };
        if (!Element.prototype.animate) { fin(); return; }
        // A quick drop-and-fade back to the page.
        overlay.style.pointerEvents = 'none';
        overlay.animate([
          { opacity: 1, transform: 'none' },
          { opacity: 0, transform: 'translateY(14px) scale(.99)' }
        ], { duration: 190, easing: 'cubic-bezier(.4,0,.9,.6)', fill: 'forwards' }).onfinish = fin;
      }
      x.addEventListener('click', close);

      function setKeys(handler) {
        if (onKey) document.removeEventListener('keydown', onKey);
        onKey = null;
        if (closing) return;
        onKey = function (e) {
          if (e.key === 'Escape') { close(); return; }
          if (handler) handler(e);
        };
        document.addEventListener('keydown', onKey);
      }

      // The mode colour (--mc): green Flashcards, blue Write.
      function mc(c) { overlay.style.setProperty('--mc', c); }

      // Screen changes travel the same way as the cards: the old screen
      // slides off to the right, the new one comes in from the left.
      function clear(kind) {
        sub.textContent = '';
        if (!body.firstChild || !overlay.isConnected || !Element.prototype.animate) {
          body.innerHTML = '';
          return;
        }
        var g = el('div', 'flx-study__body flx-leave');
        g.setAttribute('aria-hidden', 'true');
        g.style.cssText = 'position:absolute;margin:0;pointer-events:none;z-index:1;left:' + body.offsetLeft +
          'px;top:' + body.offsetTop + 'px;width:' + body.offsetWidth + 'px;height:' + body.offsetHeight + 'px';
        while (body.firstChild) g.appendChild(body.firstChild);
        overlay.appendChild(g);
        g.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(44px)' }],
          { duration: 200, easing: 'cubic-bezier(.4,0,.8,.5)', fill: 'forwards' }).onfinish = function () { g.remove(); };
        body.animate(kind === 'results'
          ? [{ opacity: 0 }, { opacity: 1 }]
          : [{ opacity: 0, transform: 'translateX(-26px)' }, { opacity: 1, transform: 'none' }],
          { duration: 340, delay: 60, easing: 'cubic-bezier(.2,1,.35,1)', fill: 'backwards' });
      }

      // Progress: a weighty bar with a spark at its leading edge, and the
      // count right beside it (one place to read where you are).
      function progRow() {
        var r = el('div', 'flx-progrow');
        var p = el('div', 'flx-prog');
        var f = el('div', 'flx-prog__f');
        p.appendChild(f);
        var n = el('span', 'flx-prog__n');
        var a = el('b'), b = el('span');
        n.appendChild(a); n.appendChild(b);
        r.appendChild(p); r.appendChild(n);
        var last = -1;
        return {
          el: r,
          set: function (i, len, done) {
            f.style.width = (len ? (i / len) * 100 : 0) + '%';
            a.textContent = done ? len : Math.min(i + 1, len);
            b.textContent = ' / ' + len;
            if (f.animate && last >= 0 && i !== last) {
              f.animate([{ transform: 'scaleY(1)' }, { transform: 'scaleY(1.5)', offset: .35 }, { transform: 'scaleY(1)' }],
                { duration: 280, easing: 'ease-out' });
            }
            if (done && f.animate) {
              f.animate([{ boxShadow: '0 0 0 0 transparent' }, { boxShadow: '0 0 16px 3px var(--mc)', offset: .4 },
                { boxShadow: '0 0 0 0 transparent' }], { duration: 650, easing: 'ease-out' });
            }
            last = i;
          },
          hot: function (on) { r.classList.toggle('is-hot', !!on); }
        };
      }

      function promptOf(p) { return flipped ? p.translation : p.word; }
      function answerOf(p) { return flipped ? p.word : p.translation; }

      // ── mode picker ─────────────────────────────────────────────────────
      function pick() {
        clear();
        setKeys(null);

        var wrap = el('div', 'flx-pick');
        wrap.appendChild(el('h2', null, 'Study this set'));

        var langs = [set.src, set.tgt].filter(Boolean).join(' → ');
        wrap.appendChild(el('p', 'lead',
          all.length + (all.length === 1 ? ' word' : ' words') +
          (langs ? ' · ' + langs : '')));

        // Write needs both sides; the builder allows a word with no
        // translation, so a half-filled set can flashcard but not type.
        var typeable = all.filter(function (p) {
          return p.word && p.translation;
        });

        var fc = el('button', 'flx-mode');
        fc.type = 'button';
        var fcIc = el('div', 'flx-mode__ic');
        fcIc.appendChild(icon('cards'));
        fcIc.style.background = 'var(--cat-green-soft)';
        fcIc.style.color = 'var(--cat-green)';
        var fcTx = el('div');
        fcTx.appendChild(el('div', 'flx-mode__t', 'Flashcards'));
        fcTx.appendChild(el('div', 'flx-mode__d', 'Flip through every word at your own pace'));
        fc.appendChild(fcIc); fc.appendChild(fcTx);
        fc.addEventListener('click', function () { setup('flashcards'); });
        wrap.appendChild(fc);

        var wr = el('button', 'flx-mode');
        wr.type = 'button';
        var wrIc = el('div', 'flx-mode__ic');
        wrIc.appendChild(icon('pen'));
        wrIc.style.background = 'var(--cat-purple-soft)';
        wrIc.style.color = 'var(--cat-purple)';
        var wrTx = el('div');
        wrTx.appendChild(el('div', 'flx-mode__t', 'Write'));
        wrTx.appendChild(el('div', 'flx-mode__d',
          typeable.length
            ? 'Type each translation and get it checked'
            : 'Needs both sides filled in'));
        wr.appendChild(wrIc); wr.appendChild(wrTx);
        wr.disabled = typeable.length === 0;
        wr.addEventListener('click', function () { setup('write'); });
        wrap.appendChild(wr);

        var opt = el('div', 'flx-opt');
        var optL = el('div');
        optL.appendChild(el('div', 'flx-opt__l', 'Ask me in'));
        var dir = el('div', 'flx-opt__h');
        optL.appendChild(dir);
        var swap = el('button', 'flx-swap');
        swap.type = 'button';
        swap.appendChild(icon('swap', 16));
        swap.appendChild(el('span', null, 'Swap'));
        function paintDir() {
          var a = flipped ? (set.tgt || 'translation') : (set.src || 'word');
          var b = flipped ? (set.src || 'word') : (set.tgt || 'translation');
          dir.textContent = a + ' → ' + b;
          swap.setAttribute('aria-pressed', flipped ? 'true' : 'false');
        }
        paintDir();
        swap.addEventListener('click', function () {
          flipped = !flipped;
          paintDir();
        });
        opt.appendChild(optL); opt.appendChild(swap);
        wrap.appendChild(opt);

        body.appendChild(wrap);
      }

      // ── flashcards ──────────────────────────────────────────────────────
      // Direction, everywhere: NEXT = the top card is thrown off to the
      // RIGHT and the next card is already waiting underneath (its word is
      // printed on the stack's top card, so nothing pops in). BACK = the
      // card you threw comes back in from the right and lands on top, while
      // the current one sinks into the stack. Swipe right = next, swipe
      // left = back; buttons, keys and drags all run the same two flights.
      var nudged = false;   // the first-card "you can swipe me" nudge, once per open
      function flashcards(cfg) {
        cfg = cfg || {};
        clear();
        mc('var(--cat-green)');
        var deck = (cfg.pool || all).slice();
        if (cfg.shuffle) deck = shuffled(deck);
        if (cfg.count) deck = deck.slice(0, cfg.count);
        var i = 0;
        var isFlipped = false;
        var busy = false, pending = 0, finished = false;
        var grades = new Map();   // pair -> 'ok' | 'no' (Got it / Still learning)
        var coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

        var row = progRow();

        // The stack: a sized box (a real card's proportions), two cards
        // under the top one. The upper of the two carries the NEXT card's
        // word, so a throw uncovers the card you are about to read.
        var stack = el('div', 'flx-deck');
        var box = el('div', 'flx-deck__box');
        stack.appendChild(box);
        // The progress row and the nav line up with the card's edges, whatever
        // size the card ends up (it is sized by the room left on screen).
        if (window.ResizeObserver) {
          var cwRO = new ResizeObserver(function () {
            if (!box.isConnected) { cwRO.disconnect(); return; }
            var cw = box.offsetWidth;
            if (cw) body.style.setProperty('--cw', cw + 'px');
          });
          cwRO.observe(box);
        }
        var g1 = el('div', 'flx-ghost');
        var g2 = el('div', 'flx-ghost flx-ghost--peek');
        var gSide = el('div', 'flx-card__side');
        var gTxt = el('div', 'flx-card__txt');
        var gHint = el('div', 'flx-card__hint');
        g2.appendChild(gSide); g2.appendChild(gTxt); g2.appendChild(gHint);
        g2.setAttribute('aria-hidden', 'true');
        g1.setAttribute('aria-hidden', 'true');
        box.appendChild(g1); box.appendChild(g2);

        var card = el('div', 'flx-card');
        card.setAttribute('role', 'button');
        card.tabIndex = 0;
        card.setAttribute('aria-label', 'Flip card');
        var inner = el('div', 'flx-card__in');
        var front = el('div', 'flx-card__f');
        var back = el('div', 'flx-card__b');
        inner.appendChild(front); inner.appendChild(back);
        card.appendChild(inner);
        box.appendChild(card);

        var fSide = el('div', 'flx-card__side');
        var fTxt = el('div', 'flx-card__txt');
        var fHint = el('div', 'flx-card__hint');
        front.appendChild(fSide); front.appendChild(fTxt); front.appendChild(fHint);

        var bSide = el('div', 'flx-card__side');
        var bQ = el('div', 'flx-card__q');
        var bTxt = el('div', 'flx-card__txt');
        back.appendChild(bSide); back.appendChild(bQ); back.appendChild(bTxt);

        // Self-grading, on the back only: both chips also deal the next card.
        var gradeRow = el('div', 'flx-grade');
        var gNo = el('button', 'flx-grade__b flx-grade__b--no');
        gNo.type = 'button';
        gNo.appendChild(icon('loop', 17));
        gNo.appendChild(el('span', null, 'Still learning'));
        gNo.appendChild(el('kbd', null, '1'));
        var gOk = el('button', 'flx-grade__b flx-grade__b--ok');
        gOk.type = 'button';
        gOk.appendChild(icon('tick', 17));
        gOk.appendChild(el('span', null, 'Got it'));
        gOk.appendChild(el('kbd', null, '2'));
        gradeRow.appendChild(gNo); gradeRow.appendChild(gOk);
        back.appendChild(gradeRow);

        var shine = el('i', 'flx-card__shine');
        inner.appendChild(shine);

        // Drag stamps: NEXT (green, top-left) when the card is pulled right,
        // BACK (orange, top-right) when pulled left. Not part of the flip.
        var sNext = el('i', 'flx-stamp flx-stamp--next');
        sNext.appendChild(el('span', null, 'NEXT'));
        sNext.appendChild(icon('chevR', 16));
        var sBack = el('i', 'flx-stamp flx-stamp--back');
        sBack.appendChild(icon('chevL', 16));
        sBack.appendChild(el('span', null, 'BACK'));
        sNext.setAttribute('aria-hidden', 'true');
        sBack.setAttribute('aria-hidden', 'true');
        card.appendChild(sNext); card.appendChild(sBack);

        function hint(node) {
          node.textContent = '';
          node.appendChild(el('span', null, coarse
            ? 'Tap to flip · swipe right for the next'
            : 'Click to flip · press → for the next'));
          if (coarse) node.appendChild(icon('chevR', 14));
        }
        hint(fHint); hint(gHint);

        var nav = el('div', 'flx-nav');
        var prev = el('button', 'flx-nav__b flx-nav__ic');
        prev.type = 'button';
        prev.setAttribute('aria-label', 'Previous card');
        prev.title = 'Previous card (←)';
        prev.appendChild(icon('chevL', 26));
        var sh = el('button', 'flx-nav__b flx-nav__ic');
        sh.type = 'button';
        sh.setAttribute('aria-label', 'Shuffle');
        sh.title = 'Shuffle';
        sh.appendChild(icon('shuffle', 22));
        var next = el('button', 'flx-nav__b flx-nav__go');
        next.type = 'button';
        var nextT = el('span', null, 'Next');
        var nextIc = el('span', 'flx-nav__goic');
        next.appendChild(nextT); next.appendChild(nextIc);
        nav.appendChild(prev); nav.appendChild(sh); nav.appendChild(next);

        var motion = !!Element.prototype.animate;
        var SPRING = 'cubic-bezier(.2,1.25,.4,1)';
        var G1 = 'translateY(24px) scale(.9) rotate(-1.3deg)';
        var G2 = 'translateY(12px) scale(.95) rotate(.8deg)';

        function T(x, y, r, s) {
          return 'translateX(' + x + 'px) translateY(' + (y || 0) + 'px) rotate(' + (r || 0) + 'deg)' +
            (s != null ? ' scale(' + s + ')' : '');
        }
        function sized(node, s) {
          s = s || '—';
          node.textContent = s;
          node.classList.toggle('is-long', s.length > 14 && s.length <= 32);
          node.classList.toggle('is-xlong', s.length > 32);
          node.setAttribute('data-fit', '');
          fitWords(node);
        }
        function sideA() { return flipped ? (set.tgt || 'Translation') : (set.src || 'Word'); }
        function sideB() { return flipped ? (set.src || 'Word') : (set.tgt || 'Translation'); }
        function left() { return deck.length - 1 - i; }

        function paintUnder() {
          var q = deck[i + 1];
          gSide.textContent = sideA();
          sized(gTxt, q ? promptOf(q) : '');
        }
        function paint() {
          var p = deck[i];
          fSide.textContent = sideA();
          bSide.textContent = sideB();
          sized(fTxt, promptOf(p));
          sized(bTxt, answerOf(p));
          bQ.textContent = promptOf(p) || '';
          paintUnder();
          sub.textContent = (i + 1) + ' / ' + deck.length;
          row.set(i, deck.length);
          prev.disabled = i === 0;
          var last = i === deck.length - 1;
          nextT.textContent = last ? 'Finish' : 'Next';
          nextIc.textContent = '';
          nextIc.appendChild(icon(last ? 'tick' : 'chevR', 22));
          if (last && !next.classList.contains('is-last')) {
            next.classList.add('is-last');
            if (motion) next.animate([
              { boxShadow: '0 5px 0 var(--flx-go-depth), 0 0 0 0 rgba(88,204,2,.6)' },
              { boxShadow: '0 5px 0 var(--flx-go-depth), 0 0 0 14px rgba(88,204,2,0)' }
            ], { duration: 900, easing: 'ease-out' });
          } else if (!last) next.classList.remove('is-last');
          var l = left();
          stack.setAttribute('data-left', l > 1 ? '2' : String(l));
          card.setAttribute('data-grade', grades.get(p) || '');
          // New card face-up on its front, with no flip animation back.
          isFlipped = false;
          card.classList.add('no-anim');
          card.classList.remove('is-flipped');
          void card.offsetWidth;
          card.classList.remove('no-anim');
        }

        function flip() {
          if (busy || finished) return;
          cancelNudge();
          isFlipped = !isFlipped;
          card.classList.toggle('is-flipped', isFlipped);
          card.setAttribute('aria-label', isFlipped ? 'Show the front' : 'Flip card');
          if (!motion) return;
          // Lift off the table while it turns, land with a little bounce.
          card.animate([
            { transform: 'translateY(0) scale(1)' },
            { transform: 'translateY(-8px) scale(1.025)', offset: .42 },
            { transform: 'translateY(1px) scale(.997)', offset: .8 },
            { transform: 'translateY(0) scale(1)' }
          ], { duration: 600, easing: 'ease-out' });
          box.classList.remove('is-turning'); void box.offsetWidth; box.classList.add('is-turning');
          shine.classList.remove('is-on'); void shine.offsetWidth; shine.classList.add('is-on');
        }

        // One queued press at most: a fast thumb on Next is never dropped,
        // and never piles up a backlog either.
        function flush() {
          if (!pending || busy || finished) return;
          var p = pending; pending = 0; go(p);
        }

        function go(delta, fromX, fromR, v) {
          cancelNudge();
          if (finished) return;
          if (busy) { pending = delta; return; }
          var to = i + delta;
          if (to < 0) { snapBack(fromX || 0, fromR || 0, true); return; }
          if (to > deck.length - 1) { finish(fromX, fromR, v); return; }
          if (delta > 0) {
            // The count moves on the press, not when the throw lands.
            row.set(to, deck.length);
            sub.textContent = (to + 1) + ' / ' + deck.length;
            throwNext(fromX, fromR, v, function () { i = to; });
          }
          else bringBack(fromX, fromR);
        }

        // Read the under-card's live transform (a drag may have lifted it).
        function g2Now() {
          var t = g2.style.transform;
          g2.style.transform = '';
          return t || G2;
        }

        function throwNext(fromX, fromR, v, commit) {
          fromX = fromX || 0; fromR = fromR || 0;
          if (!motion) { commit(); paint(); return; }
          busy = true;
          var w = box.offsetWidth;
          var endX = w * 1.18 + 30;
          // Speed follows the finger: a hard flick leaves fast, a button
          // press starts already moving (no dead ease-in).
          var speed = Math.max(Math.abs(v || 0), 1.55);
          var dur = Math.round(Math.max(190, Math.min(330, (endX - fromX) / speed)));
          var endR = fromR + 13;
          var lerp = function (a, b, k) { return a + (b - a) * k; };
          card.style.transform = '';
          var a = card.animate([
            { transform: T(fromX, 0, fromR), opacity: 1 },
            { transform: T(lerp(fromX, endX, .72), -12, lerp(fromR, endR, .72)), opacity: 1, offset: .72 },
            { transform: T(endX, -18, endR), opacity: 0 }
          ], { duration: dur, easing: 'cubic-bezier(.3,.62,.45,1)', fill: 'forwards' });
          // The card underneath rises into place while the top one leaves.
          var ga = null, g1a = null;
          var from2 = g2Now();
          if (left() >= 1) {
            ga = g2.animate([{ transform: from2, opacity: .85 }, { transform: 'none', opacity: 1 }],
              { duration: Math.round(dur * .95), easing: 'cubic-bezier(.2,.9,.3,1)', fill: 'forwards' });
            if (left() >= 2) g1a = g1.animate([{ transform: G1, opacity: .6 }, { transform: G2, opacity: .85 }],
              { duration: dur, easing: 'cubic-bezier(.2,.9,.3,1)', fill: 'forwards' });
          }
          a.onfinish = function () {
            // The swap, all in one frame: the top card takes the word the
            // under-card shows and drops in exactly where it is.
            commit();
            paint();
            a.cancel();
            if (ga) ga.cancel();
            if (g1a) g1a.cancel();
            settleStack();
            busy = false;
            flush();
          };
        }

        // The stack shuffles one place up after a card is dealt.
        function settleStack() {
          var l = left();
          if (l >= 1) g2.animate([{ transform: G1, opacity: .6 }, { transform: G2, opacity: .85 }],
            { duration: 380, easing: SPRING });
          if (l >= 2) g1.animate([{ transform: 'translateY(36px) scale(.84) rotate(-3deg)', opacity: 0 }, { transform: G1, opacity: .6 }],
            { duration: 420, easing: SPRING });
        }

        function bringBack(fromX, fromR) {
          fromX = fromX || 0; fromR = fromR || 0;
          g2Now();   // drop any drag lift on the under-card
          i -= 1;
          paint();
          if (!motion) return;
          busy = true;
          var w = box.offsetWidth;
          // The card you're leaving sinks into the stack from where it was…
          g2.animate([{ transform: T(fromX, 0, fromR, 1), opacity: 1 }, { transform: G2, opacity: .85 }],
            { duration: 420, easing: 'cubic-bezier(.2,.9,.3,1)' });
          if (left() >= 2) g1.animate([{ transform: G2, opacity: .85 }, { transform: G1, opacity: .6 }],
            { duration: 420, easing: 'cubic-bezier(.2,.9,.3,1)' });
          // …and the previous card comes back in from the right, on top.
          var a = card.animate([
            { transform: T(w * 1.12 + 30, -18, 13), opacity: 0 },
            { transform: T(w * .62, -12, 8), opacity: 1, offset: .22 },
            { transform: T(-7, 0, -.9), opacity: 1, offset: .72 },
            { transform: 'none', opacity: 1 }
          ], { duration: 480, easing: 'cubic-bezier(.25,.8,.35,1)' });
          a.onfinish = function () { busy = false; flush(); };
        }

        function finish(fromX, fromR, v) {
          finished = true;
          pending = 0;
          row.set(deck.length, deck.length, true);
          var stats = gradeStats();
          var done = function () { results(stats, 'flashcards'); };
          if (!motion) { done(); return; }
          busy = true;
          var w = box.offsetWidth;
          var speed = Math.max(Math.abs(v || 0), 1.55);
          fromX = fromX || 0; fromR = fromR || 0;
          card.style.transform = '';
          card.animate([
            { transform: T(fromX, 0, fromR), opacity: 1 },
            { transform: T(w * 1.18 + 30, -18, fromR + 13), opacity: 0 }
          ], { duration: Math.round(Math.max(200, Math.min(330, (w * 1.18 + 30 - fromX) / speed))),
            easing: 'cubic-bezier(.3,.62,.45,1)', fill: 'forwards' }).onfinish = function () {
            setTimeout(done, 160);
          };
        }

        function gradeStats() {
          var known = 0, learning = [];
          deck.forEach(function (p) {
            var g = grades.get(p);
            if (g === 'ok') known++;
            else if (g === 'no') learning.push(p);
          });
          var graded = known + learning.length;
          if (!graded) return { viewed: deck.length };
          return {
            score: known, total: graded, viewed: deck.length,
            missed: learning.map(function (p) { return { q: promptOf(p), a: answerOf(p) }; }),
            missedPairs: learning
          };
        }

        function gradeIt(g, btn) {
          if (busy || finished || !isFlipped) return;
          grades.set(deck[i], g);
          card.setAttribute('data-grade', g);
          if (motion && btn) btn.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.08)', offset: .4 }, { transform: 'scale(1)' }],
            { duration: 260, easing: SPRING });
          if (g === 'ok' && btn) burst(btn, 10);
          go(1);
        }
        [[gNo, 'no'], [gOk, 'ok']].forEach(function (o) {
          o[0].addEventListener('pointerdown', function (e) { e.stopPropagation(); });
          o[0].addEventListener('click', function (e) { e.stopPropagation(); gradeIt(o[1], o[0]); });
        });

        function snapBack(fromX, fromR, nope) {
          var from2 = g2Now();
          if (!motion) return;
          if (from2 !== G2 && left() >= 1) g2.animate([{ transform: from2 }, { transform: G2 }], { duration: 380, easing: SPRING });
          if (!fromX && !fromR) {
            // Back on the first card: a small "nothing there" shake.
            if (nope) card.animate([{ transform: 'none' }, { transform: 'translateX(-10px) rotate(-1deg)' },
              { transform: 'translateX(7px) rotate(.6deg)' }, { transform: 'translateX(-3px)' }, { transform: 'none' }],
              { duration: 360, easing: 'ease-out' });
            return;
          }
          card.animate([
            { transform: T(fromX, 0, fromR) },
            { transform: T(-fromX * .07, 0, -fromR * .1), offset: .6 },
            { transform: 'none' }
          ], { duration: 440, easing: 'cubic-bezier(.2,.9,.3,1)' });
        }

        // ── Swipe ──
        // Drag the card and it tilts from where you hold it (grab the top
        // half and the top leans with you). Let go past a quarter of the
        // card, or flick faster than ~.35px/ms: right = next, left = back.
        // A pointercancel (the browser took it as a vertical scroll, a
        // second finger, a system swipe) always springs the card home.
        var drag = null, dragged = false;
        function stamps(dx, lim) {
          var kn = dx > 0 ? Math.max(0, Math.min(1, (dx - 18) / lim)) : 0;
          var kb = dx < 0 && i > 0 ? Math.max(0, Math.min(1, (-dx - 18) / lim)) : 0;
          sNext.style.opacity = kn; sNext.style.scale = String(.8 + .2 * kn);
          sBack.style.opacity = kb; sBack.style.scale = String(.8 + .2 * kb);
        }
        function clearStamps() {
          sNext.style.opacity = ''; sNext.style.scale = '';
          sBack.style.opacity = ''; sBack.style.scale = '';
        }
        card.addEventListener('pointerdown', function (e) {
          if (busy || finished || (e.pointerType === 'mouse' && e.button !== 0)) return;
          if (e.target.closest && e.target.closest('.flx-grade')) return;
          cancelNudge();
          var r = card.getBoundingClientRect();
          drag = {
            x: e.clientX, y: e.clientY, id: e.pointerId, lastDx: 0, rot: 0, v: 0, s: [[e.timeStamp, 0]],
            sign: (e.clientY - r.top) < r.height / 2 ? 1 : -1,
            lim: Math.min(110, r.width * .25), over: false
          };
          dragged = false;
        });
        card.addEventListener('pointermove', function (e) {
          if (!drag || e.pointerId !== drag.id) return;
          var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
          drag.lastDx = dx;
          drag.s.push([e.timeStamp, dx]);
          if (drag.s.length > 5) drag.s.shift();
          var a = drag.s[0], b = drag.s[drag.s.length - 1];
          drag.v = b[0] > a[0] ? (b[1] - a[1]) / (b[0] - a[0]) : 0;
          if (!dragged && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
            dragged = true;
            card.classList.add('is-dragging');
            try { card.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
          }
          if (!dragged) return;
          // Resistance when there is nothing to go back to.
          var x = dx < 0 && i === 0 ? dx * .35 : dx;
          drag.rot = Math.max(-16, Math.min(16, drag.sign * x / 20));
          card.style.transform = T(x, -Math.min(Math.abs(x) * .04, 8), drag.rot);
          stamps(x, drag.lim);
          var over = (x > drag.lim) || (x < -drag.lim && i > 0);
          if (over !== drag.over) {
            drag.over = over;
            if (over) {
              try { if (navigator.vibrate) navigator.vibrate(8); } catch (err) { /* ignore */ }
              var st = x > 0 ? sNext : sBack;
              if (motion) st.animate([{ transform: st === sNext ? 'rotate(-12deg) scale(1)' : 'rotate(12deg) scale(1)' },
                { transform: st === sNext ? 'rotate(-12deg) scale(1.18)' : 'rotate(12deg) scale(1.18)' },
                { transform: st === sNext ? 'rotate(-12deg) scale(1)' : 'rotate(12deg) scale(1)' }], { duration: 200, easing: SPRING });
            }
          }
          card.classList.toggle('is-going-next', x > drag.lim * .6);
          card.classList.toggle('is-going-back', x < -drag.lim * .6 && i > 0);
          // The next card rises a little to meet a rightward pull.
          if (left() >= 1) {
            var k = x > 0 ? Math.min(1, x / (drag.lim * 2)) : 0;
            g2.style.transform = 'translateY(' + (12 * (1 - k * .7)) + 'px) scale(' + (.95 + .035 * k) + ') rotate(' + (.8 * (1 - k)) + 'deg)';
          }
        });
        function endDrag(e) {
          if (!drag || e.pointerId !== drag.id) return;
          var d = drag;
          drag = null;
          card.classList.remove('is-going-next', 'is-going-back', 'is-dragging');
          clearStamps();
          if (!dragged) return;
          var dx = e.type === 'pointerup' ? e.clientX - d.x : d.lastDx;
          var x = dx < 0 && i === 0 ? dx * .35 : dx;
          // A stale sample (finger paused before lifting) is no flick.
          var v = e.timeStamp - d.s[d.s.length - 1][0] > 90 ? 0 : d.v;
          card.style.transform = '';
          if (e.type !== 'pointerup') { snapBack(x, d.rot); return; }
          if (x > d.lim || (v > .35 && x > 30)) go(1, x, d.rot, v);
          else if ((x < -d.lim || (v < -.35 && x < -30)) && i > 0) go(-1, x, d.rot, v);
          else snapBack(x, d.rot);
        }
        card.addEventListener('pointerup', endDrag);
        card.addEventListener('pointercancel', endDrag);
        card.addEventListener('click', function (e) {
          if (dragged) { dragged = false; e.preventDefault(); return; }
          if (e.target.closest && e.target.closest('.flx-grade')) return;
          flip();
        });

        prev.addEventListener('click', function () { go(-1); });
        next.addEventListener('click', function () { go(1); });
        sh.addEventListener('click', function () {
          if (busy || finished) return;
          cancelNudge();
          deck = shuffled(deck); i = 0;
          if (!motion) { paint(); return; }
          // Riffle: the stack fans out, the deck changes while it's open,
          // and it snaps back together.
          busy = true;
          var E = { duration: 620, easing: 'ease-in-out' };
          card.animate([
            { transform: 'none' },
            { transform: 'translateX(40px) rotate(9deg)', offset: .3 },
            { transform: 'translateX(-34px) rotate(-8deg)', offset: .62 },
            { transform: 'none' }
          ], E).onfinish = function () { busy = false; flush(); };
          if (deck.length > 1) {
            g2.animate([{ transform: G2 }, { transform: 'translateX(-46px) translateY(6px) rotate(-10deg)', offset: .35 },
              { transform: 'translateX(40px) translateY(8px) rotate(9deg)', offset: .68 }, { transform: G2 }], E);
            g1.animate([{ transform: G1 }, { transform: 'translateX(50px) translateY(12px) rotate(12deg)', offset: .4 },
              { transform: 'translateX(-40px) translateY(14px) rotate(-10deg)', offset: .72 }, { transform: G1 }], E);
          }
          setTimeout(paint, 300);
        });

        setKeys(function (e) {
          var t = e.target;
          // A focused button keeps its own Space/Enter.
          if ((e.key === ' ' || e.key === 'Enter') && t && t.closest && t.closest('button')) return;
          if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); }
          else if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
          else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
          else if (isFlipped && (e.key === '1' || e.key === '2')) gradeIt(e.key === '2' ? 'ok' : 'no', e.key === '2' ? gOk : gNo);
        });

        // First card, first time: if nothing happens for a moment, the card
        // nudges right twice and shows a faint NEXT, so swiping is discovered.
        var nudgeT = 0, nudgeA = null;
        function cancelNudge() {
          clearTimeout(nudgeT); nudgeT = 0;
          if (nudgeA) { nudgeA.forEach(function (a) { a.cancel(); }); nudgeA = null; }
        }
        if (!nudged && motion) {
          nudgeT = setTimeout(function () {
            nudged = true;
            if (busy || finished || i !== 0 || isFlipped || drag) return;
            nudgeA = [
              card.animate([
                { transform: 'none' }, { transform: T(24, -2, 2.2), offset: .22 }, { transform: 'none', offset: .45 },
                { transform: T(13, -1, 1.2), offset: .64 }, { transform: 'none' }
              ], { duration: 1100, easing: 'ease-in-out' }),
              sNext.animate([{ opacity: 0 }, { opacity: .55, offset: .22 }, { opacity: .1, offset: .45 },
                { opacity: .35, offset: .64 }, { opacity: 0 }], { duration: 1100, easing: 'ease-in-out' })
            ];
            nudgeA[0].onfinish = function () { nudgeA = null; };
          }, 1700);
        }

        body.appendChild(row.el);
        body.appendChild(stack);
        body.appendChild(nav);
        paint();
        // Dealt off the stack: the first card rises into place.
        if (motion) {
          card.animate([
            { transform: 'translateY(30px) scale(.9) rotate(-2deg)', opacity: 0 },
            { transform: 'translateY(-6px) scale(1.01)', opacity: 1, offset: .6 },
            { transform: 'none', opacity: 1 }
          ], { duration: 520, easing: 'cubic-bezier(.2,1.1,.4,1)', delay: 60, fill: 'backwards' });
          nav.animate([{ transform: 'translateY(16px)', opacity: 0 }, { transform: 'none', opacity: 1 }],
            { duration: 420, easing: SPRING, delay: 140, fill: 'backwards' });
        }
      }

      // ── write ───────────────────────────────────────────────────────────
      // Same direction as the cards: an answered word leaves to the RIGHT,
      // the next one comes in from the left. The input is never disabled
      // (read-only while the verdict shows), so a phone keyboard stays up
      // for the whole round instead of closing and reopening on every word.
      function write(pool, cfg) {
        clear();
        mc('var(--cat-blue)');
        cfg = cfg || { ignoreCase: true, immediate: true };
        var deck = shuffled(pool); // a test, so order shouldn't be learnable
        if (cfg.count) deck = deck.slice(0, cfg.count);
        var i = 0;
        var score = 0;
        var missed = [], missedPairs = [];
        var answered = false;
        var combo = 0, best = 0;
        var busy = false, autoT = 0;
        var wMotion = !!Element.prototype.animate;
        var SPRING = 'cubic-bezier(.2,1.5,.4,1)';

        var row = progRow();

        var wrap = el('div', 'flx-w');
        var qCard = el('div', 'flx-w__card');
        var ask = el('div', 'flx-w__ask');
        var word = el('div', 'flx-w__word');
        qCard.appendChild(ask); qCard.appendChild(word);
        var comboEl = el('div', 'flx-combo');
        comboEl.setAttribute('aria-hidden', 'true');
        comboEl.appendChild(icon('bolt', 14));
        var comboN = el('b', 'flx-combo__n');
        comboEl.appendChild(comboN);
        comboEl.appendChild(el('span', null, ' in a row'));
        qCard.appendChild(comboEl);
        var badge = el('div', 'flx-w__badge');
        badge.setAttribute('aria-hidden', 'true');
        qCard.appendChild(badge);

        var field = el('div', 'flx-w__field');
        var input = el('input', 'flx-w__in');
        input.type = 'text';
        input.autocomplete = 'off';
        input.autocapitalize = 'off';
        input.spellcheck = false;
        input.setAttribute('autocorrect', 'off');
        input.setAttribute('enterkeyhint', 'done');
        input.setAttribute('aria-label', 'Your answer');
        input.placeholder = 'Type the answer';
        var mark = el('span', 'flx-w__mark');
        mark.setAttribute('aria-hidden', 'true');
        field.appendChild(input); field.appendChild(mark);

        var fb = el('div', 'flx-fb');
        fb.setAttribute('role', 'status');
        fb.setAttribute('aria-live', 'polite');

        var go = el('button', 'flx-btn flx-btn--p flx-w__go', 'Check');
        go.type = 'button';
        var skip = el('button', 'flx-btn flx-btn--g', "I don't know");
        skip.type = 'button';

        wrap.appendChild(qCard);
        wrap.appendChild(field);
        wrap.appendChild(fb);
        wrap.appendChild(go);
        wrap.appendChild(skip);

        function resetInput() {
          input.value = '';
          input.readOnly = false;
          field.className = 'flx-w__field';
          mark.textContent = '';
        }
        function paint(keep) {
          var p = deck[i];
          ask.textContent = 'Write this in ' +
            (flipped ? (set.src || 'the other language')
                     : (set.tgt || 'the other language'));
          var w = promptOf(p) || '—';
          word.textContent = w;
          word.classList.toggle('is-long', w.length > 18 && w.length <= 40);
          word.classList.toggle('is-xlong', w.length > 40);
          word.setAttribute('data-fit', '');
          fitWords(word);
          if (!keep) resetInput();
          badge.className = 'flx-w__badge';
          badge.textContent = '';
          fb.textContent = '';
          go.textContent = 'Check';
          skip.style.display = '';
          answered = false;
          sub.textContent = (i + 1) + ' / ' + deck.length;
          row.set(i, deck.length);
          if (wMotion) qCard.animate([
            { transform: 'translateX(-56px) rotate(-3deg) scale(.96)', opacity: 0 },
            { transform: 'translateX(5px) rotate(.5deg)', opacity: 1, offset: .62 },
            { transform: 'none', opacity: 1 }
          ], { duration: 420, easing: 'cubic-bezier(.2,1.1,.4,1)' });
          if (document.activeElement !== input) {
            try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); }
          }
        }

        function showAnswer(kind, expected, typed) {
          fb.textContent = '';
          // The verdict pops on the card's top edge (no layout shift)…
          var good = kind === 'ok' || kind === 'near';
          badge.className = 'flx-w__badge is-' + (kind === 'ok' ? 'ok' : kind === 'no' ? 'no' : 'near');
          badge.textContent = '';
          badge.appendChild(icon(kind === 'ok' ? 'tick' : kind === 'no' ? 'close' : 'bolt', 15));
          badge.appendChild(el('span', null,
            kind === 'ok' ? 'Correct'
              : kind === 'near' ? 'Nearly — mind the accents'
              : kind === 'case' ? 'Mind the capitals'
              : typed ? 'Not quite' : 'Here’s the answer'));
          if (wMotion) badge.animate([
            { transform: 'translate(-50%,-50%) scale(.5)', opacity: 0 },
            { transform: 'translate(-50%,-50%) scale(1.12)', opacity: 1, offset: .55 },
            { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }
          ], { duration: 340, easing: SPRING, fill: 'backwards' });
          // …and the right answer sits where "I don't know" was.
          var line = el('div', 'flx-fb__card' + (good ? ' is-near' : ''));
          if (kind === 'ok') {
            line = el('div', 'flx-fb__sr', 'Correct');
          } else {
            line.appendChild(el('small', null, 'Answer'));
            line.appendChild(el('b', null, expected));
          }
          fb.appendChild(line);
          if (wMotion && kind !== 'ok') line.animate([
            { transform: 'translateY(-8px) scale(.97)', opacity: 0 }, { transform: 'none', opacity: 1 }
          ], { duration: 300, easing: 'cubic-bezier(.2,1.2,.4,1)' });
        }

        function advance() {
          clearTimeout(autoT); autoT = 0;
          if (busy) return;
          if (i < deck.length - 1) {
            if (!wMotion) { i++; paint(); return; }
            busy = true;
            // The field is free at once: letters typed while the old word
            // leaves are kept for the new one.
            resetInput();
            answered = false;
            var a = qCard.animate([
              { transform: 'none', opacity: 1 },
              { transform: 'translateX(70px) rotate(5deg) scale(.97)', opacity: 0 }
            ], { duration: 190, easing: 'cubic-bezier(.45,0,.8,.5)', fill: 'forwards' });
            var b = fb.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, fill: 'forwards' });
            a.onfinish = function () { a.cancel(); b.cancel(); i++; paint(true); busy = false; };
          } else {
            busy = true;
            row.set(deck.length, deck.length, true);
            setTimeout(function () {
              results({ score: score, total: deck.length, missed: missed, missedPairs: missedPairs, best: best }, 'write');
            }, wMotion ? 380 : 0);
          }
        }

        function setCombo() {
          row.hot(combo >= 5);
          if (combo < 2) {
            if (comboEl.classList.contains('is-on')) {
              comboEl.classList.remove('is-on');
              if (wMotion) comboEl.animate([
                { transform: 'none', opacity: 1 },
                { transform: 'translateY(12px) rotate(8deg) scale(.9)', opacity: 0 }
              ], { duration: 320, easing: 'cubic-bezier(.5,0,.8,.4)' });
            }
            return;
          }
          comboN.textContent = combo;
          var was = comboEl.classList.contains('is-on');
          comboEl.classList.add('is-on');
          if (!wMotion) return;
          if (!was) comboEl.animate([
            { transform: 'scale(.4) rotate(-12deg)', opacity: 0 },
            { transform: 'scale(1.2) rotate(4deg)', opacity: 1, offset: .55 },
            { transform: 'none', opacity: 1 }
          ], { duration: 420, easing: SPRING });
          else {
            comboEl.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.25)', offset: .4 }, { transform: 'scale(1)' }],
              { duration: 280, easing: SPRING });
            comboN.animate([{ transform: 'translateY(70%)', opacity: 0 }, { transform: 'none', opacity: 1 }],
              { duration: 220, easing: 'cubic-bezier(.2,1,.4,1)' });
          }
        }

        function check(gaveUp) {
          if (busy) return;
          var p = deck[i];
          var expected = answerOf(p);

          if (answered) { advance(); return; }

          var typed = input.value.trim();
          var kind = gaveUp ? 'no' : grade(input.value, expected);
          if (!gaveUp && !typed) {           // empty ≠ a guess
            if (wMotion) field.animate([{ transform: 'none' }, { transform: 'translateX(-5px)' },
              { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 240 });
            return;
          }
          // Capitals count when the learner asked them to (the app's
          // "Ignore capitalization" off): right letters, wrong case = wrong.
          if (!cfg.ignoreCase && kind !== 'no' && !sameCase(input.value, expected)) kind = 'case';

          // "Nearly" counts — the word was recalled; the accent is a note.
          if (kind === 'ok' || kind === 'near') score++;
          else { missed.push({ q: promptOf(p), a: expected }); missedPairs.push(p); }
          answered = true;
          // "Immediate correction" off: no verdict now, straight on; the
          // results screen lists what was missed.
          if (!cfg.immediate) {
            if (kind === 'ok' || kind === 'near') { combo++; best = Math.max(best, combo); } else combo = 0;
            advance(); return;
          }

          input.readOnly = true;
          var good = kind === 'ok' || kind === 'near';
          field.classList.add(good ? 'is-ok' : 'is-no');
          mark.textContent = '';
          mark.appendChild(icon(good ? 'tick' : 'close', 16));
          if (good) {
            combo++;
            best = Math.max(best, combo);
            burst(field, 14 + Math.min(combo, 6) * 4);
            if (wMotion) {
              qCard.animate([
                { boxShadow: '0 0 0 0 rgba(88,204,2,.55)', transform: 'scale(1)' },
                { boxShadow: '0 0 0 14px rgba(88,204,2,0)', transform: 'scale(1.03)', offset: .4 },
                { boxShadow: '0 0 0 0 rgba(88,204,2,0)', transform: 'scale(1)' }
              ], { duration: 520, easing: 'ease-out' });
              input.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.025)', offset: .4 }, { transform: 'scale(1)' }],
                { duration: 300, easing: SPRING });
            }
          } else {
            combo = 0;
            if (wMotion) {
              var shake = [{ transform: 'none' }, { transform: 'translateX(-7px) rotate(-.6deg)' },
                { transform: 'translateX(6px) rotate(.5deg)' }, { transform: 'translateX(-3px)' }, { transform: 'none' }];
              qCard.animate(shake, { duration: 360, easing: 'ease-out' });
              field.animate(shake, { duration: 360, easing: 'ease-out' });
            }
          }
          setCombo();
          showAnswer(kind, expected, gaveUp ? '' : typed);
          go.textContent = i === deck.length - 1 ? 'See results' : 'Next';
          go.appendChild(icon('chevR', 20));
          skip.style.display = 'none';
          // A clean hit moves on by itself; anything to learn from waits.
          if (kind === 'ok') autoT = setTimeout(advance, 950);
        }

        go.addEventListener('click', function () { check(false); });
        skip.addEventListener('click', function () { check(true); });
        input.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); check(false); }
        });

        setKeys(function (e) {
          if (e.key !== 'Enter' || !answered || e.target === input) return;
          if (e.target && e.target.closest && e.target.closest('button')) return;
          e.preventDefault(); advance();
        });

        body.appendChild(row.el);
        body.appendChild(wrap);
        paint();
      }

      // ── results ─────────────────────────────────────────────────────────
      // ── setup: the app's Flashcards / Write setup screens ───────────────
      // Remembered for the life of the overlay, so "Try again" comes back
      // to the choices the learner just made.
      var prefs = {
        flashcards: { flipped: false, count: 0, shuffle: true },
        write: { flipped: false, count: 0, ignoreCase: true, immediate: true }
      };
      function setup(mode) {
        clear();
        var isW = mode === 'write';
        var pool = isW ? all.filter(function (p) { return p.word && p.translation; }) : all;
        if (!pool.length) { pick(); return; }
        var pr = prefs[mode];
        var max = pool.length;
        var count = pr.count && pr.count <= max ? pr.count : max;
        var dir = pr.count ? pr.flipped : flipped;   // first visit: keep the picker's Swap

        var su = el('div', 'flx-su');
        su.style.setProperty('--mc', isW ? 'var(--cat-blue)' : 'var(--cat-green)');

        var head = el('div', 'flx-su__head');
        var ic = el('div', 'flx-su__ic');
        var chip = window.FlexLexIconChip && window.FlexLexIconChip(isW ? 'stylus_note' : 'style');
        if (chip) ic.innerHTML = chip;            // author-written SVG, no user data
        else { ic.classList.add('is-plain'); ic.appendChild(icon(isW ? 'pen' : 'cards', 28)); }
        var ht = el('div');
        ht.appendChild(el('h2', null, isW ? 'Write' : 'Flashcards'));
        ht.appendChild(el('p', null, isW ? 'Type each answer and get it checked' : 'Flip through at your own pace'));
        head.appendChild(ic); head.appendChild(ht);
        su.appendChild(head);

        // Direction
        su.appendChild(el('div', 'flx-su__lbl', 'Direction'));
        var A = set.src || 'Word', B = set.tgt || 'Translation';
        var pill = el('div', 'flx-su__pill');
        pill.setAttribute('role', 'radiogroup');
        pill.setAttribute('aria-label', 'Direction');
        pill.appendChild(el('i', 'flx-su__knob'));
        var segs = [[false, A + ' → ' + B], [true, B + ' → ' + A]].map(function (o) {
          var b = el('button', null, o[1]);
          b.type = 'button';
          b.setAttribute('role', 'radio');
          b.addEventListener('click', function () { dir = o[0]; paint(); });
          pill.appendChild(b);
          return [o[0], b];
        });
        su.appendChild(pill);

        // How many
        su.appendChild(el('div', 'flx-su__lbl', 'How many'));
        var step = el('div', 'flx-su__step');
        var minus = el('button', 'flx-su__sb', '−');
        var plus = el('button', 'flx-su__sb', '+');
        minus.type = plus.type = 'button';
        minus.setAttribute('aria-label', 'Fewer words');
        plus.setAttribute('aria-label', 'More words');
        var mid = el('div', 'flx-su__num');
        var num = el('input');
        num.type = 'number'; num.min = 1; num.max = max;
        num.setAttribute('inputmode', 'numeric');
        num.setAttribute('aria-label', 'Number of words');
        mid.appendChild(num);
        mid.appendChild(el('small', null, 'of ' + max + (max === 1 ? ' word' : ' words')));
        step.appendChild(minus); step.appendChild(mid); step.appendChild(plus);
        su.appendChild(step);
        var chips = el('div', 'flx-su__chips');
        var quick = [5, 10, 20].filter(function (v) { return v < max; }).concat([max]);
        var chipEls = quick.map(function (v) {
          var b = el('button', null, v === max ? 'All ' + max : String(v));
          b.type = 'button';
          b.addEventListener('click', function () { setCount(v); });
          chips.appendChild(b);
          return [v, b];
        });
        if (max > 1) su.appendChild(chips);

        function setCount(v) {
          v = Math.max(1, Math.min(max, v | 0 || 1));
          if (v !== count) {
            count = v;
            mid.classList.remove('is-bump'); void mid.offsetWidth; mid.classList.add('is-bump');
          }
          paint();
        }
        // Press and hold keeps stepping, faster the longer it's held (as in the app).
        function holdable(btn, delta) {
          var t = null, n = 0;
          function stop() { clearTimeout(t); t = null; }
          function tick() { setCount(count + delta); n++; t = setTimeout(tick, n < 4 ? 260 : n < 12 ? 110 : 45); }
          btn.addEventListener('pointerdown', function (e) { e.preventDefault(); n = 0; tick(); });
          ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { btn.addEventListener(ev, stop); });
          btn.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setCount(count + delta); }
          });
        }
        holdable(minus, -1); holdable(plus, 1);
        num.addEventListener('input', function () {
          var v = parseInt(num.value, 10);
          if (v > max) setCount(max); else if (v >= 1) { count = v; paint(true); }
        });
        num.addEventListener('blur', function () { setCount(parseInt(num.value, 10)); });
        num.addEventListener('keydown', function (e) {
          if (e.key === 'ArrowUp') { e.preventDefault(); setCount(count + 1); }
          if (e.key === 'ArrowDown') { e.preventDefault(); setCount(count - 1); }
        });

        // Options
        su.appendChild(el('div', 'flx-su__lbl', 'Options'));
        var rows = (isW
          ? [['ignoreCase', 'Ignore capitalization', null, 'textcase'],
             ['immediate', 'Immediate correction', 'Show feedback after each answer', 'bolt']]
          : [['shuffle', 'Shuffle cards', null, 'shuffle']]
        ).map(function (o) {
          var r = el('button', 'flx-su__row');
          r.type = 'button';
          r.setAttribute('role', 'switch');
          var ri = el('span', 'flx-su__ri');
          ri.appendChild(icon(o[3], 19));
          var rt = el('span', 'flx-su__rt');
          rt.appendChild(el('b', null, o[1]));
          if (o[2]) rt.appendChild(el('small', null, o[2]));
          r.appendChild(ri); r.appendChild(rt); r.appendChild(el('span', 'flx-su__sw'));
          r.addEventListener('click', function () { pr[o[0]] = !pr[o[0]]; paint(); });
          su.appendChild(r);
          return [o[0], r];
        });

        // Start
        var go = el('div', 'flx-su__go');
        var sum = el('div', 'flx-su__sum');
        var start = el('button', 'flx-su__start');
        start.type = 'button';
        start.appendChild(icon('play', 22));
        start.appendChild(el('span', null, 'Start'));
        // Phones: the summary rides inside the Start button (second line).
        var sum2 = el('small', 'flx-su__ssum');
        sum2.setAttribute('aria-hidden', 'true');
        start.appendChild(sum2);
        go.appendChild(sum); go.appendChild(start);
        su.appendChild(go);

        function paint(typing) {
          segs.forEach(function (s) { s[1].setAttribute('aria-checked', String(s[0] === dir)); });
          pill.classList.toggle('is-b', dir);
          if (!typing) num.value = count;
          minus.disabled = count <= 1;
          plus.disabled = count >= max;
          chipEls.forEach(function (c) { c[1].classList.toggle('is-on', c[0] === count); });
          rows.forEach(function (r) { r[1].setAttribute('aria-checked', String(!!pr[r[0]])); });
          sum.textContent = count + (count === 1 ? ' word' : ' words') + ' · ' + (dir ? B + ' → ' + A : A + ' → ' + B);
          sum2.textContent = sum.textContent;
        }
        function begin() {
          flipped = dir;
          pr.flipped = dir;
          pr.count = count;
          burst(start, 18);
          if (isW) write(pool, { count: count, ignoreCase: pr.ignoreCase, immediate: pr.immediate });
          else flashcards({ count: count, shuffle: pr.shuffle });
        }
        start.addEventListener('click', begin);
        setKeys(function (e) {
          if (e.key === 'Enter' && !(e.target && e.target.closest && e.target.closest('.flx-su__row, .flx-su__pill, .flx-su__chips, .flx-su__sb'))) {
            e.preventDefault(); if (document.activeElement === num) num.blur(); begin();
          }
        });

        paint();
        body.appendChild(su);
        body.scrollTop = 0;
      }

      // stats: { score, total, missed:[{q,a}], missedPairs, best } from Write
      // or graded Flashcards; { viewed } from Flashcards nobody graded.
      function results(stats, mode) {
        if (closing) return;   // closed mid-flight: no results, no confetti
        clear('results');
        setKeys(null);
        var isW = mode === 'write';
        mc(isW ? 'var(--cat-blue)' : 'var(--cat-green)');
        var motionR = !!Element.prototype.animate;
        var scored = !!(stats && stats.total);
        var pc = scored ? Math.round((stats.score / stats.total) * 100) : 100;
        var nMiss = scored ? stats.missed.length : 0;

        var wrap = el('div', 'flx-res');

        // Ring: fills to the score while the number counts up on the same
        // clock; a deck with no grades gets a check that draws itself.
        var ring = el('div', 'flx-res__ring');
        var NS = 'http://www.w3.org/2000/svg';
        var svg = document.createElementNS(NS, 'svg');
        svg.setAttribute('viewBox', '0 0 148 148');
        svg.setAttribute('aria-hidden', 'true');
        var gid = 'flxg' + Math.random().toString(36).slice(2, 8);
        // Static author-written markup only — never user data.
        svg.innerHTML = '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="1" y2="1">' +
          '<stop offset="0" stop-color="#58CC02"/><stop offset="1" stop-color="#12B6F3"/></linearGradient></defs>' +
          '<circle cx="74" cy="74" r="62" fill="none" stroke="var(--track)" stroke-width="12"/>' +
          '<circle class="flx-res__arc" cx="74" cy="74" r="62" fill="none" stroke="url(#' + gid + ')" stroke-width="12" stroke-linecap="round"/>';
        ring.appendChild(svg);
        var arc = svg.querySelector('.flx-res__arc');
        var LEN = 2 * Math.PI * 62;
        arc.style.strokeDasharray = LEN;
        arc.style.strokeDashoffset = LEN;
        var pcEl = null, tick = null;
        if (scored) {
          pcEl = el('div', 'flx-res__pc', '0%');
          ring.appendChild(pcEl);
        } else {
          tick = document.createElementNS(NS, 'svg');
          tick.setAttribute('viewBox', '0 0 148 148');
          tick.setAttribute('class', 'flx-res__tick');
          tick.setAttribute('aria-hidden', 'true');
          tick.innerHTML = '<path d="M50 76l16 16 33-34" fill="none" stroke="var(--cat-green)" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>';
          ring.appendChild(tick);
        }
        wrap.appendChild(ring);

        var title = !scored ? 'Deck done!'
          : pc === 100 ? 'Flawless!'
          : pc >= 80 ? 'Great work'
          : pc >= 60 ? 'Nice going'
          : 'Keep at it';
        var h = el('h2', 'flx-res__h', title);
        wrap.appendChild(h);
        var perfect = null;
        if (scored && pc === 100) {
          perfect = el('span', 'flx-res__perfect');
          perfect.appendChild(icon('bolt', 13));
          perfect.appendChild(el('span', null, 'Perfect'));
          h.appendChild(perfect);
          if (motionR) perfect.style.opacity = '0';
        }
        wrap.appendChild(el('p', 'flx-res__s', scored
          ? stats.score + ' of ' + stats.total + (isW ? ' correct' : ' known')
          : 'You went through all ' + stats.viewed + (stats.viewed === 1 ? ' card' : ' cards') + '.'));

        // Tiles: only numbers this round actually produced.
        var tiles = [];
        if (scored && isW) tiles = [['Correct', stats.score], ['Missed', nMiss], ['Best streak', stats.best || 0]];
        else if (scored) tiles = [['Got it', stats.score], ['Still learning', nMiss], ['Cards', stats.viewed]];
        var tileEls = [];
        if (tiles.length) {
          var tw = el('div', 'flx-res__tiles');
          tiles.forEach(function (t, k) {
            var d = el('div', 'flx-res__tile' + (k === 1 && t[1] ? ' is-miss' : ''));
            var b = el('b', null, '0');
            d.appendChild(b);
            d.appendChild(el('small', null, t[0]));
            tw.appendChild(d);
            tileEls.push([b, t[1]]);
          });
          wrap.appendChild(tw);
        }

        // The learner's own next step first, the app after it.
        var acts = el('div', 'flx-res__acts');
        if (nMiss && stats.missedPairs && stats.missedPairs.length) {
          var redo = el('button', 'flx-btn flx-btn--mc');
          redo.type = 'button';
          redo.appendChild(icon('loop', 19));
          redo.appendChild(el('span', null, 'Practise the ' + (nMiss === 1 ? 'one' : nMiss) + ' you missed'));
          redo.addEventListener('click', function () {
            if (isW) write(stats.missedPairs, { ignoreCase: prefs.write.ignoreCase, immediate: prefs.write.immediate });
            else flashcards({ pool: stats.missedPairs });
          });
          acts.appendChild(redo);
        }
        var again = el('button', 'flx-btn ' + (nMiss ? 'flx-btn--g' : 'flx-btn--mc'), isW ? 'Try again' : 'Study again');
        again.type = 'button';
        again.addEventListener('click', function () { setup(mode); });
        acts.appendChild(again);
        wrap.appendChild(acts);

        var cta = el('div', 'flx-res__cta');
        var logo = el('img', 'flx-res__logo');
        logo.src = '/flx-logo-216.png'; logo.alt = ''; logo.width = 58; logo.height = 58;
        cta.appendChild(logo);
        cta.appendChild(el('h3', null, nMiss
          ? 'Don’t let ' + (nMiss === 1 ? 'that word' : 'those ' + nMiss + ' words') + ' slip'
          : 'Keep it — in the app'));
        cta.appendChild(el('p', null, nMiss
          ? 'In FlexLex, the words you missed come back tomorrow, then less and less ' +
            'often as they stick. Plus 7 more study modes, streaks, and progress ' +
            'that’s saved. Free.'
          : 'This page forgets everything when you close it. FlexLex brings each word ' +
            'back right before you’d forget it, with 7 more study modes and streaks. Free.'));
        var get = el('a', 'flx-btn flx-btn--p', 'Get FlexLex — free');
        get.href = PLAY_URL;
        get.target = '_blank';
        get.rel = 'noopener';
        get.setAttribute('data-get', '');   // /s opens the app on Android
        cta.appendChild(get);
        wrap.appendChild(cta);

        if (nMiss) {
          var m = el('div', 'flx-miss');
          m.appendChild(el('h4', null, 'Worth another look'));
          stats.missed.forEach(function (r) {
            var rw = el('div', 'flx-miss__r');
            rw.appendChild(el('span', null, r.q));
            rw.appendChild(el('span', 'flx-miss__t', r.a));
            m.appendChild(rw);
          });
          wrap.appendChild(m);
        }

        var done = el('button', 'flx-btn flx-btn--quiet', 'Close');
        done.type = 'button';
        done.addEventListener('click', close);
        wrap.appendChild(done);

        body.appendChild(wrap);
        overlay.scrollTop = 0;
        body.scrollTop = 0;

        setKeys(function (e) {
          if (e.key === 'Enter' && !(e.target && e.target.closest && e.target.closest('button, a'))) {
            e.preventDefault(); (acts.firstChild).click();
          }
        });

        // Entrance: everything rises in, the ring first.
        if (motionR) {
          Array.prototype.forEach.call(wrap.children, function (c, k) {
            c.animate([{ transform: 'translateY(18px) scale(.97)', opacity: 0 }, { transform: 'none', opacity: 1 }],
              { duration: 520, delay: 60 + k * 55, easing: 'cubic-bezier(.2,1.2,.4,1)', fill: 'backwards' });
          });
        }

        // Ring + count-up on one clock, then the celebration as it lands.
        var DUR = 1000, DELAY = motionR ? 260 : 0;
        var target = LEN * (1 - pc / 100);
        var t0 = performance.now() + DELAY;
        var ease = function (k) { return 1 - Math.pow(1 - k, 3); };
        (function step(now) {
          var k = Math.max(0, Math.min(1, (now - t0) / DUR));
          var e = ease(k);
          arc.style.strokeDashoffset = LEN - (LEN - target) * e;
          if (pcEl) pcEl.textContent = Math.round(pc * e) + '%';
          tileEls.forEach(function (t, j) {
            var kj = Math.max(0, Math.min(1, (now - t0 - j * 80) / (DUR * .8)));
            t[0].textContent = Math.round(t[1] * ease(kj));
          });
          if (k < 1 || tileEls.some(function (t) { return +t[0].textContent !== t[1]; })) requestAnimationFrame(step);
          else land();
        })(performance.now());
        if (tick) {
          var path = tick.querySelector('path');
          var pl = 100;
          path.style.strokeDasharray = pl;
          path.style.strokeDashoffset = pl;
          if (motionR) path.animate([{ strokeDashoffset: pl }, { strokeDashoffset: 0 }],
            { duration: 520, delay: DELAY + DUR * .55, easing: 'cubic-bezier(.3,.8,.3,1)', fill: 'forwards' });
          else path.style.strokeDashoffset = 0;
        }
        var landed = false;
        function land() {
          if (landed || closing || !overlay.isConnected) return;
          landed = true;
          if (motionR) ring.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.06)', offset: .35 }, { transform: 'scale(1)' }],
            { duration: 420, easing: 'cubic-bezier(.2,1.5,.4,1)' });
          if (perfect) perfect.style.opacity = '';
          if (perfect && motionR) perfect.animate([{ transform: 'scale(0) rotate(-20deg)', opacity: 0 },
            { transform: 'scale(1.2) rotate(6deg)', opacity: 1, offset: .6 }, { transform: 'none', opacity: 1 }],
            { duration: 480, easing: 'cubic-bezier(.2,1.5,.4,1)', fill: 'backwards' });
          if (pc >= 60) burst(ring, pc === 100 ? 70 : 46, true);
          if (pc === 100) { cannon(-1); cannon(1); }
        }
      }

      document.body.appendChild(overlay);
      // set.mode skips the picker and opens that mode's setup screen
      // (/s has its own Flashcards / Write buttons).
      if (set.mode === 'flashcards' || set.mode === 'write') setup(set.mode);
      else pick();
      if (Element.prototype.animate) overlay.animate([
        { opacity: 0, transform: 'translateY(18px) scale(.985)' },
        { opacity: 1, transform: 'none' }
      ], { duration: 300, easing: 'cubic-bezier(.2,.9,.3,1)' });
      // Keyboard users land on Close; a tap or click doesn't paint a focus
      // ring on it (the overlay itself takes focus instead).
      var byKey = false;
      try { byKey = !!(lastFocus && lastFocus.matches && lastFocus.matches(':focus-visible')); } catch (e) { /* old engines */ }
      if (byKey) x.focus();
      else {
        overlay.tabIndex = -1;
        try { overlay.focus({ preventScroll: true }); } catch (e) { overlay.focus(); }
      }
    }
  };

  window.FlexLexStudy = FlexLexStudy;
  window.FlexLexStudyIsAndroid = isAndroid;
})();
