/**
 * Graphics budget shared by the WebGL effects (ambient backgrounds, cube,
 * sand, tile backgrounds). Rendering is the main battery cost on phones, so:
 *
 *  - While someone scrolls, touches, moves the mouse or types, effects run at
 *    full rate. After 4 s without input they drop to 30 fps: the slow drifts
 *    still move, the GPU does half the work while the page is just being read.
 *  - Low-power devices (<= 2 GB RAM reported, or Save-Data on) always run at
 *    30 fps and render at device pixel ratio 1.
 *
 * Effects call it optionally, so a page without this file behaves as before:
 *   if (window.cosgralGfx && !cosgralGfx.allow("cube", now)) return;
 *   renderer.setPixelRatio(window.cosgralGfx ? cosgralGfx.dpr(1.5) : ...);
 */
(function () {
  "use strict";
  if (window.cosgralGfx) return;

  var nav = navigator;
  var conn = nav.connection || {};
  var low = !!conn.saveData || (typeof nav.deviceMemory === "number" && nav.deviceMemory <= 2);
  var IDLE_AFTER = 4000;
  var lastInput = performance.now() + 2000; // let intro animations play at full rate
  var last = Object.create(null);

  function touch() { lastInput = performance.now(); }
  ["scroll", "wheel", "pointerdown", "pointermove", "touchstart", "touchmove", "keydown"].forEach(function (type) {
    window.addEventListener(type, touch, { passive: true, capture: true });
  });
  document.addEventListener("visibilitychange", touch);

  function idle() { return performance.now() - lastInput > IDLE_AFTER; }
  function fps() { return low || idle() ? 30 : 0; } // 0 = uncapped (display rate)

  window.cosgralGfx = {
    low: low,
    idle: idle,
    fps: fps,
    /** True when the effect `key` may draw a frame at time `now` (ms). */
    allow: function (key, now) {
      var cap = fps();
      if (!cap) { last[key] = now; return true; }
      var prev = last[key] || 0;
      // -2 ms tolerance so a 60 Hz display lands exactly on every 2nd frame.
      if (now - prev < 1000 / cap - 2) return false;
      last[key] = now;
      return true;
    },
    /** Pixel ratio for a renderer, capped at `max` (and at 1 on low-power devices). */
    dpr: function (max) {
      var d = window.devicePixelRatio || 1;
      return Math.min(d, low ? 1 : max);
    },
  };
  if (low) document.documentElement.classList.add("gfx-low");
})();
