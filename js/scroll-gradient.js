/**
 * scroll-gradient.js
 * Lightweight passive scroll progress driver for the subtle background gradient.
 * Sets --scroll-progress (0..1) via requestAnimationFrame when CSS scroll-driven
 * animations are unsupported. Pauses on hidden tab and stays static under prefers-reduced-motion.
 */
(function () {
  "use strict";

  if (typeof window === "undefined" || typeof document === "undefined") return;

  var root = document.documentElement;
  if (!root) return;

  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced) {
    root.style.setProperty("--scroll-progress", "0");
    return;
  }

  // Prefer native CSS scroll-driven animations when supported
  var supportsScrollTimeline =
    typeof CSS !== "undefined" &&
    typeof CSS.supports === "function" &&
    CSS.supports("animation-timeline", "scroll()");

  function setPausedState() {
    root.dataset.tabHidden = document.hidden ? "true" : "false";
  }

  document.addEventListener("visibilitychange", setPausedState);
  setPausedState();

  if (supportsScrollTimeline) {
    return;
  }

  var ticking = false;
  function update() {
    ticking = false;
    if (document.hidden) return;
    var maxScroll = Math.max(1, (root.scrollHeight || document.body.scrollHeight) - window.innerHeight);
    var progress = Math.min(1, Math.max(0, (window.scrollY || window.pageYOffset || 0) / maxScroll));
    root.style.setProperty("--scroll-progress", progress.toFixed(4));
  }

  function onScroll() {
    if (!ticking && !document.hidden) {
      ticking = true;
      window.requestAnimationFrame(update);
    }
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });
  update();
})();
