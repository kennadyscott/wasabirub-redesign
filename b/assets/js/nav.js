/* WasabiRub 2027 nav — mobile menu toggle (dropdown is pure CSS hover/focus). */
(function () {
  "use strict";
  function init() {
    var btn = document.querySelector(".mnav-btn");
    var m = document.getElementById("mnav");
    if (!btn || !m) return;
    var x = m.querySelector(".mnav-x");
    function open() { m.removeAttribute("hidden"); document.documentElement.classList.add("mnav-open"); btn.setAttribute("aria-expanded", "true"); }
    function close() { m.setAttribute("hidden", ""); document.documentElement.classList.remove("mnav-open"); btn.setAttribute("aria-expanded", "false"); }
    btn.addEventListener("click", function () { m.hasAttribute("hidden") ? open() : close(); });
    if (x) x.addEventListener("click", close);
    m.addEventListener("click", function (e) { if (e.target.tagName === "A") close(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });
  }
  /* Holiday promo bar — SANTA20, 20% off. Injected site-wide (nav.js loads on
     every page). Auto-expires after Dec 31, 2026 local; dismissal is sticky. */
  function promo() {
    if (Date.now() >= new Date(2027, 0, 1).getTime()) return; // gone Jan 1, 2027
    try { if (localStorage.getItem("wr_promo_santa20") === "closed") return; } catch (e) {}
    if (!document.body || document.querySelector(".promo-bar")) return;
    var bar = document.createElement("div");
    bar.className = "promo-bar";
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "Holiday promotion");
    bar.innerHTML =
      '<span class="promo-spark s1" aria-hidden="true">\u2744</span>' +
      '<span class="promo-spark s2" aria-hidden="true">\u2744</span>' +
      '<span class="promo-spark s3" aria-hidden="true">\u2744</span>' +
      '<span class="promo-spark s4" aria-hidden="true">\u2744</span>' +
      '<a class="promo-link" href="/wasabirub-shop.html">' +
        '<span class="promo-emoji" aria-hidden="true">\uD83C\uDF84</span>' +
        '<span>Holiday sale \u2014 <b>20% off</b> sitewide with code <span class="promo-code">SANTA20</span> at checkout</span>' +
        '<span class="promo-arrow" aria-hidden="true">\u2192</span>' +
      '</a>' +
      '<button class="promo-x" type="button" aria-label="Dismiss holiday banner">\u00d7</button>';
    document.body.insertBefore(bar, document.body.firstChild);
    var x = bar.querySelector(".promo-x");
    if (x) x.addEventListener("click", function () {
      bar.remove();
      try { localStorage.setItem("wr_promo_santa20", "closed"); } catch (e) {}
    });
  }
  function boot() { init(); promo(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
