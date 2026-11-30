/**
 * Touch feel — what makes taps feel physical on phones and tablets.
 *
 * - Press: buttons and cards sink slightly under the finger and spring back on
 *   release (Web Animations on the independent `scale` property, so it composes
 *   with any transform GSAP or CSS already drives). Moving the finger to scroll
 *   cancels the press, so scrolling over cards never looks like tapping them.
 * - Haptics: a light tick on button-like controls. Android uses
 *   navigator.vibrate; iOS 18+ Safari gets the system tick by toggling a hidden
 *   switch control. Anything else silently does nothing.
 * - Touch hygiene: no grey tap flash, no double-tap zoom delay on controls, and
 *   overlays (menu, lightboxes, chat) never scroll the page underneath.
 *
 * Only active on coarse pointers; mouse and keyboard behaviour is untouched.
 * Exposes window.cosgralHaptic(kind) for other scripts ("light" | "medium").
 */
(function () {
  "use strict";

  var root = document.documentElement;
  var coarse = window.matchMedia && window.matchMedia("(hover: none) and (pointer: coarse)").matches;
  var reduced =
    root.classList.contains("reduce-motion") ||
    (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  /* ---------- touch hygiene (CSS) ---------- */
  var css =
    "html{-webkit-tap-highlight-color:transparent}" +
    "a,button,[role=button],summary,label,input[type=checkbox],input[type=radio],select{touch-action:manipulation}" +
    ".nav-overlay,.graphics-lightbox,.reels-lightbox,.cg-chat-msgs,.cg-chat-panel,.portfolio-tile-expand{overscroll-behavior:contain}" +
    "@media (hover:none) and (pointer:coarse){" +
    /* text links get a quick dim instead of a scale */
    "a.tf-dim:active{opacity:.62;transition:opacity 0s}" +
    "}";
  var style = document.createElement("style");
  style.setAttribute("data-touch-feel", "");
  style.textContent = css;
  (document.head || root).appendChild(style);

  /* ---------- haptics ---------- */
  var iosSwitch = null;
  // iOS 18+ Safari renders <input type=checkbox switch> as a native switch;
  // toggling it inside a user gesture plays the system haptic. Older iOS just
  // toggles an invisible checkbox, which is harmless.
  var ua = navigator.userAgent || "";
  var supportsSwitch = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);

  function iosTick() {
    if (!iosSwitch) {
      var label = document.createElement("label");
      label.setAttribute("aria-hidden", "true");
      label.style.cssText = "position:fixed;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;left:-9px;top:-9px";
      var input = document.createElement("input");
      input.type = "checkbox";
      input.setAttribute("switch", "");
      input.tabIndex = -1;
      label.appendChild(input);
      // The synthetic clicks must never reach page handlers (outside-click closers).
      var stop = function (e) { e.stopPropagation(); };
      label.addEventListener("click", stop);
      input.addEventListener("click", stop);
      (document.body || root).appendChild(label);
      iosSwitch = label;
    }
    try { iosSwitch.click(); } catch (_) {}
  }

  var lastTick = 0;
  function haptic(kind) {
    var now = Date.now();
    if (now - lastTick < 60) return;
    lastTick = now;
    if (navigator.vibrate) {
      try { navigator.vibrate(kind === "medium" ? 14 : 8); } catch (_) {}
      return;
    }
    if (supportsSwitch) iosTick();
  }
  window.cosgralHaptic = coarse ? haptic : function () {};

  if (!coarse) return;

  /* ---------- press feedback ---------- */
  // iOS only applies :active when the page listens to touchstart.
  document.addEventListener("touchstart", function () {}, { passive: true });

  var PRESSABLE =
    "button,[role=button],summary,input[type=submit],input[type=button]," +
    ".btn,.glass-btn,[class*='__btn'],[class*='-btn'],.cg-chat-launcher,.site-nav__toggle," +
    ".project-card,.art-tile,.graphics-masonry__item,.reels-masonry__item,.portfolio-chapter__hit," +
    ".pf-wall__tile,.service-card,[class*='-card'],[data-lightbox-src],[data-press],a";
  var HAPTIC =
    "button,[role=button],summary,input[type=submit],.btn,.glass-btn,[class*='__btn']," +
    ".cg-chat-launcher,.site-nav__toggle,[data-lightbox-src],[data-press-haptic],[data-i18n-lang-btn]";
  var SKIP = "input:not([type=submit]):not([type=button]),textarea,select,[data-no-press],.cg-chat-msgs";

  var MOVE_CANCEL = 10;
  var current = null;

  function pressTarget(el) {
    if (!el || !el.closest) return null;
    if (el.closest(SKIP)) return null;
    var t = el.closest(PRESSABLE);
    if (!t || t === document.body || t === root) return null;
    if (t.disabled || t.getAttribute("aria-disabled") === "true") return null;
    return t;
  }

  function depthFor(el) {
    var r = el.getBoundingClientRect();
    var area = (r.width * r.height) / Math.max(1, window.innerWidth * window.innerHeight);
    if (area > 0.6 || r.width < 1) return 0;          // full-screen hit areas: no scale
    var inline = getComputedStyle(el).display === "inline";
    if (el.tagName === "A" && inline) return -1;        // plain text link: dim
    if (area > 0.18) return 0.985;                      // big cards
    if (area > 0.04) return 0.97;                       // cards / tiles
    return 0.94;                                        // buttons, chips, icons
  }

  function release(p, cancelled) {
    if (!p) return;
    if (p.anim) {
      var from = p.depth;
      try { p.anim.cancel(); } catch (_) {}
      if (!cancelled && !reduced) {
        p.el.animate(
          [{ scale: String(from) }, { scale: "1.012" }, { scale: "1" }],
          { duration: 360, easing: "cubic-bezier(.2,.9,.25,1)" }
        );
      }
    }
    if (p.dim) p.el.classList.remove("tf-dim");
  }

  document.addEventListener(
    "pointerdown",
    function (e) {
      if (e.pointerType === "mouse" || !e.isPrimary) return;
      release(current, true);
      current = null;
      var el = pressTarget(e.target);
      if (!el) return;
      var depth = depthFor(el);
      var p = { el: el, x: e.clientX, y: e.clientY, depth: depth, anim: null, dim: false };
      if (depth === -1) {
        el.classList.add("tf-dim");
        p.dim = true;
      } else if (depth > 0 && !reduced && el.animate) {
        var cs = getComputedStyle(el);
        // Elements that already use the `scale` property keep their own motion.
        if (cs.scale && cs.scale !== "none" && cs.scale !== "1") depth = 0;
        else {
          p.anim = el.animate([{ scale: "1" }, { scale: String(depth) }], {
            duration: 140,
            easing: "cubic-bezier(.3,.7,.4,1)",
            fill: "forwards",
          });
        }
      }
      current = p;
    },
    { passive: true, capture: true }
  );

  document.addEventListener(
    "pointermove",
    function (e) {
      if (!current || e.pointerType === "mouse") return;
      if (Math.abs(e.clientX - current.x) > MOVE_CANCEL || Math.abs(e.clientY - current.y) > MOVE_CANCEL) {
        release(current, true);
        current = null;
      }
    },
    { passive: true, capture: true }
  );

  ["pointerup", "pointercancel"].forEach(function (type) {
    document.addEventListener(
      type,
      function () {
        if (!current) return;
        release(current, type === "pointercancel");
        current = null;
      },
      { passive: true, capture: true }
    );
  });
  // iOS fires pointercancel as soon as native scrolling takes over.
  window.addEventListener(
    "scroll",
    function () {
      if (current) { release(current, true); current = null; }
    },
    { passive: true, capture: true }
  );

  /* Tick on activation (click is inside the user gesture, as iOS requires). */
  document.addEventListener(
    "click",
    function (e) {
      if (!e.isTrusted) return;
      var t = e.target && e.target.closest && e.target.closest(HAPTIC);
      if (!t || t.closest(SKIP)) return;
      haptic(t.matches("[type=submit],.btn--primary") ? "medium" : "light");
    },
    true
  );
})();
