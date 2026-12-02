/* Attribution, remembered for 180 days (HQ, 1 Dec 2026: "even if something
   comes 3 months later, we know where it came from"). Runs for every visitor,
   before anything else.
   - ?ref=<handle>  a creator's link (wasabirub.com/?ref=katie)
   - ?l=<code>      an HQ trackable link (Marketing -> Trackable Links). The last
                    and the first link are both kept; the visit is counted in HQ. */
var WR_ATTR_MS = 15552e6; /* 180 days */
(function () {
  try {
    var q = new URLSearchParams(location.search);
    var r = (q.get("ref") || "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 32);
    if (r) localStorage.setItem("wr_ref", JSON.stringify({ r: r, t: Date.now() }));
    var l = (q.get("l") || "").toLowerCase();
    if (/^[a-z0-9]{4,12}$/.test(l)) {
      var now = Date.now(), prev = null;
      try { prev = JSON.parse(localStorage.getItem("wr_link") || "null"); } catch (x) {}
      var first = prev && prev.first && (now - prev.first.t) < WR_ATTR_MS ? prev.first : { c: l, t: now };
      localStorage.setItem("wr_link", JSON.stringify({ last: { c: l, t: now }, first: first }));
      var seen = "";
      try { seen = sessionStorage.getItem("wr_link_seen") || ""; } catch (x) {}
      if (seen !== l) {
        try { sessionStorage.setItem("wr_link_seen", l); } catch (x) {}
        fetch("https://hq.sportpharm.com/api/l", { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify({ code: l }), keepalive: true }).catch(function () {});
      }
    }
  } catch (e) {}
})();
function wrLinks() {
  try {
    var o = JSON.parse(localStorage.getItem("wr_link") || "null"), now = Date.now();
    return {
      link: o && o.last && (now - o.last.t) < WR_ATTR_MS ? o.last.c : "",
      first_link: o && o.first && (now - o.first.t) < WR_ATTR_MS ? o.first.c : ""
    };
  } catch (e) { return { link: "", first_link: "" }; }
}

/* A/B test + first-party analytics beacon. Reads the wr_ab cookie the Edge
   middleware sets, reports the variant to GA4, and — once the test is running —
   sends HQ a per-session signal: the traffic source at landing and the engaged
   time on site. No PII, fire-and-forget, never blocks the cart. */
(function () {
  try {
    var m = (document.cookie.match(/(?:^|;\s*)wr_ab=(a|b)/) || [])[1];
    var v = m === "b" ? "b_2027" : "a_control";
    function tag() {
      try { if (window.gtag) { window.gtag("set", "user_properties", { ab_variant: v }); window.gtag("event", "ab_variant", { ab_variant: v }); } } catch (e) {}
      try { (window.dataLayer = window.dataLayer || []).push({ event: "ab_variant", ab_variant: v }); } catch (e) {}
    }
    tag(); setTimeout(tag, 1500);

    if (!m) return; /* no split cookie → bot / not in the test → nothing to report */

    var HQ = "https://hq.sportpharm.com/api/ab";
    function send(obj) {
      try {
        var payload = JSON.stringify(obj);
        if (navigator.sendBeacon) navigator.sendBeacon(HQ, new Blob([payload], { type: "text/plain" }));
        else fetch(HQ, { method: "POST", body: payload, keepalive: true, mode: "no-cors" });
      } catch (e) {}
    }

    /* Where this visit came from — decided once, at the session's landing page,
       so internal clicks don't later look like same-site referrals. Buckets:
       facebook (Meta ads/social), search, direct, referral. */
    var src = "";
    try { src = sessionStorage.getItem("wr_src") || ""; } catch (e) {}
    if (!src) {
      src = (function () {
        try {
          var qs = new URLSearchParams(location.search);
          var utm = (qs.get("utm_source") || "").toLowerCase();
          var ref = "";
          try { ref = document.referrer ? new URL(document.referrer).hostname.toLowerCase().replace(/^www\./, "") : ""; } catch (e) {}
          if (qs.has("fbclid") || /facebook|fb|instagram|^ig$|meta/.test(utm) || /facebook|instagram|fb\.com|\.facebook/.test(ref)) return "facebook";
          if (qs.has("gclid") || /google|bing|yahoo|duckduckgo/.test(utm) || /google|bing|yahoo|duckduckgo|ecosia/.test(ref)) return "search";
          if (!ref || ref === location.hostname.toLowerCase().replace(/^www\./, "")) return "direct";
          return "referral";
        } catch (e) { return "direct"; }
      })();
      try { sessionStorage.setItem("wr_src", src); } catch (e) {}
    }

    /* One exposure per session: counts the visit and records its source. */
    try {
      if (!sessionStorage.getItem("wr_ab_beacon")) {
        sessionStorage.setItem("wr_ab_beacon", "1");
        send({ variant: v, source: src, new_session: true });
      }
    } catch (e) {}

    /* Engaged time: accumulate while the tab is visible, report each slice when
       it goes to the background or unloads. HQ sums the slices per source, so
       average time per session = total engaged ÷ sessions. */
    var engStart = Date.now();
    function flush(force) {
      try {
        var ms = Date.now() - engStart; engStart = Date.now();
        if (ms < 0) ms = 0;
        if (ms > 1800000) ms = 1800000;            /* a backgrounded tab shouldn't bank hours */
        if (ms < 250 && !force) return;
        send({ variant: v, source: src, engaged_ms: ms });
      } catch (e) {}
    }
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "hidden") flush(false); else engStart = Date.now();
    });
    window.addEventListener("pagehide", function () { flush(true); });
  } catch (e) {}
})();

(function () {
  var KEY = "wr_cart";
  var MAX = 20;
  var CATALOG = {
    original: {
      name: "WasabiRub™",
      price: 34.99,
      thumb: "assets/wr-wasabirub-thumb.png",
      href: "wasabirub.html",
    },
    "super-hot": {
      name: "WasabiRub™ Super Hot",
      price: 39.95,
      thumb: "assets/wr-superhot-thumb.png?v=4",
      href: "wasabirub-super-hot.html",
    },
    "super-cold": {
      name: "WasabiRub™ Super Cold",
      price: 39.95,
      thumb: "assets/wr-supercold-thumb.png",
      href: "wasabirub-super-cold.html",
    },
    "fire-ice-duo": {
      name: "Fire & Ice Duo",
      price: 64.99,
      thumb: "assets/bundle-fire-ice-thumb.webp",
      href: "wasabirub-shop.html#bundles",
    },
    "og-heat-duo": {
      name: "OG Heat Duo",
      price: 59.99,
      thumb: "assets/bundle-og-heat-thumb.webp",
      href: "wasabirub-shop.html#bundles",
    },
    "recovery-duo": {
      name: "Recovery Duo",
      price: 64.99,
      thumb: "assets/bundle-recovery-thumb.webp",
      href: "wasabirub-shop.html#bundles",
    },
    "team-trifecta": {
      name: "Team Trifecta Bundle",
      price: 269.95,
      thumb: "assets/bundle-trifecta-thumb.webp",
      href: "wasabirub-shop.html#bundles",
    },
  };

  /* BF-DEAL:START -- word for word the same in api/_black-friday.js and assets/js/cart.js.
     Jessie's Black Friday deals (Nov 23-30, 2026). The cart gets the ONE deal that
     saves the most; deal orders pay flat shipping; bundles are not part of a deal. */
  var BF_START = Date.UTC(2026, 10, 23, 5); /* Mon Nov 23, midnight Eastern */
  var BF_END = Date.UTC(2026, 11, 1, 5); /* Tue Dec 1, midnight Eastern: the end of Cyber Monday */
  var BF_SHIP = 799;
  var BF_JAR = { original: 3499, "super-hot": 3995, "super-cold": 3995 };
  function bfOn(now) { return now >= BF_START && now < BF_END; }
  function bfUnit(id, pct) { return Math.round(BF_JAR[id] * (100 - pct) / 100); }
  function bfDeal(cart, now) {
    if (!bfOn(now)) return null;
    var o = cart.original || 0, h = cart["super-hot"] || 0, c = cart["super-cold"] || 0;
    var jars = o + h + c;
    var pct = jars >= 3 ? 25 : jars === 2 ? 20 : 0;
    var pctSaved = pct ? o * (BF_JAR.original - bfUnit("original", pct)) + h * (BF_JAR["super-hot"] - bfUnit("super-hot", pct)) + c * (BF_JAR["super-cold"] - bfUnit("super-cold", pct)) : 0;
    var freeSaved = h > 0 && o + c > 0 ? BF_JAR["super-hot"] : 0;
    if (!pctSaved && !freeSaved) return null;
    if (freeSaved >= pctSaved) return { key: "free-super-hot", label: "Black Friday: free Super Hot", saved: freeSaved, pct: 0, freeHot: true };
    return { key: pct + "-off", label: "Black Friday: " + pct + "% off " + jars + " jars", saved: pctSaved, pct: pct, freeHot: false };
  }
  /* BF-DEAL:END */

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      var data = raw ? JSON.parse(raw) : {};
      return data && typeof data === "object" ? data : {};
    } catch (e) {
      return {};
    }
  }

  function save(cart) {
    localStorage.setItem(KEY, JSON.stringify(cart));
    render();
  }

  function count(cart) {
    cart = cart || load();
    var n = 0;
    Object.keys(cart).forEach(function (id) {
      n += cart[id] || 0;
    });
    return n;
  }

  function money(n) {
    return "$" + n.toFixed(2);
  }

  function add(id, qty) {
    if (!CATALOG[id]) return;
    qty = Math.floor(Number(qty) || 1);
    if (qty < 1) qty = 1;
    var cart = load();
    cart[id] = Math.min(MAX, (cart[id] || 0) + qty);
    save(cart);
    openDrawer();
    /* Meta Pixel: the add, valued at what was added. Pixel not loaded = no-op. */
    if (window.fbq) {
      try { fbq("track", "AddToCart", { content_ids: [id], content_name: String(CATALOG[id].name).replace(/\u2122/g, ""), content_type: "product", value: Math.round(CATALOG[id].price * qty * 100) / 100, currency: "USD" }); } catch (e) {}
    }
  }

  function setQty(id, qty) {
    var cart = load();
    qty = Math.floor(Number(qty) || 0);
    if (qty < 1) delete cart[id];
    else cart[id] = Math.min(MAX, qty);
    save(cart);
  }

  function linesHtml(cart) {
    var ids = Object.keys(cart).filter(function (id) {
      return cart[id] > 0 && CATALOG[id];
    });
    if (!ids.length) {
      return (
        '<div class="wr-drawer-empty">Your cart is empty.<br><a href="wasabirub-shop.html">Shop the three rubs</a></div>'
      );
    }
    return ids
      .map(function (id) {
        var p = CATALOG[id];
        var qty = cart[id];
        return (
          '<div class="wr-line" data-id="' +
          id +
          '">' +
          '<a href="' +
          p.href +
          '"><img src="' +
          p.thumb +
          '" alt=""></a>' +
          "<div>" +
          "<b>" +
          p.name +
          "</b>" +
          "<small>" +
          money(p.price) +
          " · 4 oz</small>" +
          '<div class="wr-line-qty">' +
          '<button type="button" data-cart-minus="' +
          id +
          '" aria-label="Decrease">−</button>' +
          "<span>" +
          qty +
          "</span>" +
          '<button type="button" data-cart-plus="' +
          id +
          '" aria-label="Increase">+</button>' +
          "</div></div>" +
          '<div class="wr-line-side"><div class="wr-line-price">' +
          money(p.price * qty) +
          "</div>" +
          '<button class="wr-line-remove" type="button" data-cart-remove="' +
          id +
          '">Remove</button></div></div>'
        );
      })
      .join("");
  }

  function subtotal(cart) {
    var n = 0;
    Object.keys(cart).forEach(function (id) {
      if (CATALOG[id]) n += CATALOG[id].price * cart[id];
    });
    return n;
  }

  /* Free shipping on every order, except a Black Friday deal order. */
  function shipNote(cart) {
    if (bfDealFor(cart)) return "Your deal ships for $7.99.";
    return bfOn(bfNow()) ? "This order ships free." : "Free shipping on every order.";
  }

  /* Black Friday in the cart. The server decides the real price (api/checkout.js);
     this shows the shopper the same numbers. ?bf=1 previews it on localhost only. */
  function bfNow() {
    var local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    return local && /[?&]bf=1\b/.test(location.search) ? BF_START : Date.now();
  }
  function bfDealFor(cart) { return bfDeal(cart, bfNow()); }
  function bfNudge(cart) {
    /* Only for a cart with no deal yet. Once 20% or 25% is on, a "free" jar would
       swap that deal out and the shopper would pay more. */
    if (!bfOn(bfNow()) || bfDealFor(cart)) return "";
    var o = cart.original || 0, h = cart["super-hot"] || 0, c = cart["super-cold"] || 0;
    if (!o && !h && !c) return "";
    if (!h) {
      var withHot = bfDeal({ original: o, "super-hot": 1, "super-cold": c }, bfNow());
      return withHot && withHot.freeHot ? '<button class="wr-bf-nudge" type="button" data-bf-add>+ Add your free Super Hot</button>' : "";
    }
    if (!o && !c) {
      var withRub = bfDeal({ original: 1, "super-hot": h }, bfNow());
      return withRub && withRub.freeHot ? '<p class="wr-bf-tip">Add a WasabiRub or Super Cold and one Super Hot is free.</p>' : "";
    }
    return "";
  }
  function totalsHtml(cart) {
    var d = bfDealFor(cart);
    return bfNudge(cart) +
      (d ? '<div class="wr-bf-row"><span>' + d.label + "</span><span>&minus;" + money(d.saved / 100) + "</span></div>" : "") +
      '<div class="wr-drawer-sub"><span>Subtotal</span><span>' + money(subtotal(cart) - (d ? d.saved / 100 : 0)) + "</span></div>";
  }
  function bfBanner() {
    if (document.getElementById("wr-bf")) return;
    var b = document.createElement("a");
    b.id = "wr-bf";
    b.href = "wasabirub-shop.html";
    b.innerHTML = "<b>Black Friday</b><span>Buy a WasabiRub or Super Cold, get a Super Hot free</span><span>2 jars 20% off</span><span>3 jars 25% off</span><small>Through Nov 30. Deal orders ship for $7.99.</small>";
    document.body.insertBefore(b, document.body.firstChild);
  }
  /* While the sale runs, "free shipping on every order" is not true. These put
     the wording back by themselves the moment the sale ends. */
  function bfCopy() {
    var re = /free shipping (?:on (?:all|every) orders?|in the united states)/gi;
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), n, hits = [];
    while ((n = w.nextNode())) { re.lastIndex = 0; if (re.test(n.nodeValue)) hits.push(n); }
    hits.forEach(function (t) {
      t.nodeValue = t.nodeValue.replace(re, function (m) {
        return m === m.toUpperCase() ? "FREE SHIPPING ON NON-DEAL ORDERS" : "Free shipping on non-deal orders";
      });
    });
    document.querySelectorAll(".sr-strip-in, .shipstrip").forEach(function (el) {
      el.innerHTML = "<b>Black Friday, through Nov 30:</b> <span>deal orders ship for $7.99. All other U.S. orders ship free.</span>";
    });
    document.querySelectorAll("p").forEach(function (p) {
      if (/^Shipping is free on every order/i.test(p.textContent.trim())) {
        p.innerHTML = "Through Nov 30, orders using a Black Friday deal ship for <b>$7.99</b>. All other orders within the United States ship <b>free</b>.";
      }
    });
  }

  function ensureUi() {
    if (!document.querySelector(".wr-cart-btn")) {
      var host = document.querySelector(".nav-right") || document.querySelector("header.nav");
      if (host) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "wr-cart-btn";
        btn.setAttribute("aria-label", "Open cart");
        btn.innerHTML =
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6h15l-1.5 9h-12z"/><circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M6 6L5 3H3"/></svg><span class="wr-cart-count">0</span>';
        var mnav = host.querySelector(".mnav-btn");
        if (mnav) host.insertBefore(btn, mnav);
        else host.appendChild(btn);
      }
    }
    if (!document.getElementById("wr-drawer")) {
      var wrap = document.createElement("div");
      wrap.id = "wr-drawer";
      wrap.className = "wr-drawer";
      wrap.innerHTML =
        '<div class="wr-drawer-scrim" data-cart-close></div>' +
        '<aside class="wr-drawer-panel" role="dialog" aria-modal="true" aria-labelledby="wr-cart-title">' +
        '<div class="wr-drawer-head"><h2 id="wr-cart-title">Your cart</h2>' +
        '<button class="wr-drawer-x" type="button" aria-label="Close cart" data-cart-close>&times;</button></div>' +
        '<div class="wr-drawer-body" id="wr-drawer-body"></div>' +
        '<div class="wr-drawer-foot" id="wr-drawer-foot"></div></aside>';
      document.body.appendChild(wrap);
    }
  }

  /* Email before Stripe (26 Oct 2026). Every shopper who left a checkout so far
     did it on Stripe's page before typing an email, so no reminder could ever
     reach them. Asking here first means a shopper who leaves Stripe's page can
     still get the cart reminders -- only if the box stays ticked -- and Stripe
     opens with the email already filled in. Prefilled from the 10% signup or
     the last checkout on this browser. */
  function savedEmail() {
    try { return localStorage.getItem("wr_co_email") || localStorage.getItem("wr_email") || ""; } catch (e) { return ""; }
  }
  function optedOut() {
    try { return localStorage.getItem("wr_co_optout") === "1"; } catch (e) { return false; }
  }
  /* The cart redraws on every quantity change; keep what was typed and ticked. */
  document.addEventListener("input", function (e) {
    if (e.target && e.target.matches && e.target.matches("[data-co-email]")) {
      try { localStorage.setItem("wr_co_email", String(e.target.value || "").trim().toLowerCase()); } catch (x) {}
    }
  });
  document.addEventListener("change", function (e) {
    if (e.target && e.target.matches && e.target.matches("[data-co-optin]")) {
      try { localStorage.setItem("wr_co_optout", e.target.checked ? "0" : "1"); } catch (x) {}
    }
    if (e.target && e.target.matches && e.target.matches("[data-co-code]")) {
      var raw = String(e.target.value || "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 32);
      if (!raw) return;
      var input = e.target;
      var msg = input.parentNode ? input.parentNode.querySelector("[data-co-code-msg]") : null;
      loadAffiliates(function () {
        var aff = AFFILIATES[raw];
        if (aff) { try { localStorage.setItem("wr_ref", JSON.stringify({ r: aff.ref, t: Date.now() })); } catch (x) {} render(); }
        else if (msg) { msg.textContent = "We don’t recognize that code." + (bfOn(bfNow()) ? " Your Black Friday pricing still applies automatically." : ""); }
      });
    }
  });
  /* Affiliate / creator codes — tracking only, no discount. A typed code OR a
     ?ref= link both credit the order to a creator. The list lives in HQ
     (Marketing -> Content Plan -> Affiliates; only Active creators): add a
     creator there, not here. Fetched once, when a code is typed or shown. */
  var AFFILIATES = {}, affLoaded = false, affWaiting = [];
  function loadAffiliates(cb) {
    if (affLoaded) { cb(); return; }
    affWaiting.push(cb);
    if (affWaiting.length > 1) return;
    var done = function () { affLoaded = true; var w = affWaiting; affWaiting = []; w.forEach(function (f) { f(); }); };
    fetch("https://hq.sportpharm.com/api/affiliates").then(function (r) { return r.json(); })
      .then(function (j) { AFFILIATES = (j && j.codes) || {}; done(); }).catch(done);
  }
  function activeRef() {
    try { var o = JSON.parse(localStorage.getItem("wr_ref") || "null"); if (o && o.r && (Date.now() - o.t) < WR_ATTR_MS) return o.r; } catch (e) {}
    return "";
  }
  function refName(r) { return (AFFILIATES[r] && AFFILIATES[r].name) || (r ? r.charAt(0).toUpperCase() + r.slice(1) : ""); }
  function codeHtml(where) {
    var r = activeRef();
    if (r && !affLoaded) loadAffiliates(render);
    if (r) return '<div class="wr-co-code is-on"><span class="wr-co-code-ok">✓ Code applied — you’re shopping with <b>' + refName(r) + '</b>.' + (bfOn(bfNow()) ? ' Your Black Friday pricing is automatic.' : '') + '</span></div>';
    return '<div class="wr-co-code">' +
      '<label class="wr-co-label" for="wr-co-code-' + where + '">Creator or referral code (optional)</label>' +
      '<input class="wr-co-input" id="wr-co-code-' + where + '" type="text" autocomplete="off" placeholder="e.g. KATIEBF" data-co-code>' +
      '<span class="wr-co-code-msg" data-co-code-msg></span></div>';
  }
  function emailHtml(where) {
    var v = savedEmail().replace(/"/g, "&quot;").replace(/</g, "&lt;");
    return '<div class="wr-co-email">' +
      '<label class="wr-co-label" for="wr-co-email-' + where + '">Email for your order</label>' +
      '<input class="wr-co-input" id="wr-co-email-' + where + '" type="email" autocomplete="email" inputmode="email" placeholder="you@email.com" value="' + v + '" data-co-email>' +
      '<label class="wr-co-optin"><input type="checkbox"' + (optedOut() ? "" : " checked") + ' data-co-optin> Email me about my order and occasional offers. Unsubscribe anytime.</label>' +
      "</div>";
  }

  function render() {
    ensureUi();
    var cart = load();
    var n = count(cart);
    document.querySelectorAll(".wr-cart-count").forEach(function (el) {
      el.textContent = String(n);
      el.classList.toggle("is-on", n > 0);
    });
    var body = document.getElementById("wr-drawer-body");
    var foot = document.getElementById("wr-drawer-foot");
    if (body) body.innerHTML = linesHtml(cart);
    if (foot) {
      if (n) {
        foot.hidden = false;
        foot.innerHTML =
          '<p class="wr-drawer-err" id="wr-cart-err" hidden></p>' +
          totalsHtml(cart) +
          '<p class="wr-drawer-note">' + shipNote(cart) + ' Taxes calculated if applicable.</p>' +
          emailHtml("drawer") +
          codeHtml("drawer") +
          '<button class="wr-drawer-checkout" type="button" data-cart-checkout>Checkout</button>' +
          '<a class="wr-drawer-shop" href="wasabirub-shop.html">Continue shopping</a>';
      } else {
        foot.hidden = true;
        foot.innerHTML = "";
      }
    }
    var page = document.getElementById("wr-cart-page");
    if (page) {
      page.innerHTML = n
        ? linesHtml(cart) +
          '<div class="cart-page-foot">' +
          '<p class="wr-drawer-err" id="wr-cart-page-err" hidden></p>' +
          totalsHtml(cart) +
          '<p class="wr-drawer-note">' + shipNote(cart) + '</p>' +
          emailHtml("page") +
          codeHtml("page") +
          '<button class="wr-drawer-checkout" type="button" data-cart-checkout>Checkout</button></div>'
        : '<div class="cart-page-empty">Your cart is empty. <a href="wasabirub-shop.html">Shop WasabiRub</a></div>';
    }
  }

  function openDrawer() {
    var d = document.getElementById("wr-drawer");
    if (!d) return;
    d.classList.add("open");
    document.body.style.overflow = "hidden";
  }

  function closeDrawer() {
    var d = document.getElementById("wr-drawer");
    if (!d) return;
    d.classList.remove("open");
    document.body.style.overflow = "";
  }

  function payload() {
    var cart = load();
    return {
      items: Object.keys(cart)
        .filter(function (id) {
          return cart[id] > 0 && CATALOG[id];
        })
        .map(function (id) {
          return { id: id, qty: cart[id] };
        }),
    };
  }

  function checkout(btn) {
    var items = payload().items;
    if (!items.length) return;
    /* Meta Pixel: checkout started, valued at the cart. */
    if (window.fbq) {
      try {
        var cartNow = load(), ids = Object.keys(cartNow), sum = 0, count = 0;
        ids.forEach(function (k) { if (CATALOG[k]) { sum += CATALOG[k].price * cartNow[k]; count += cartNow[k]; } });
        fbq("track", "InitiateCheckout", { content_ids: ids, content_type: "product", num_items: count, value: Math.round((sum - ((bfDealFor(cartNow) || { saved: 0 }).saved / 100)) * 100) / 100, currency: "USD" });
      } catch (e) {}
    }
    var err =
      document.getElementById("wr-cart-err") ||
      document.getElementById("wr-cart-page-err");
    if (err) {
      err.hidden = true;
      err.textContent = "";
    }
    /* The email field and box beside the button that was clicked. */
    var box = btn && btn.parentElement ? btn.parentElement.querySelector(".wr-co-email") : null;
    var input = box && box.querySelector("[data-co-email]");
    var optin = box && box.querySelector("[data-co-optin]");
    var email = input ? String(input.value || "").trim().toLowerCase() : "";
    if (input && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      if (err) { err.hidden = false; err.textContent = "Enter your email to continue to checkout."; }
      input.focus();
      return;
    }
    try { if (email) localStorage.setItem("wr_co_email", email); } catch (e) {}
    var signedUp = (function () { try { return !!email && localStorage.getItem("wr_email") === email; } catch (e) { return false; } })();
    if (btn) btn.disabled = true;
    fetch("/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      /* The email from the field above (prefilled from the 10% signup); opted in
         if the box stayed ticked, or if this is the email they signed up with. */
      body: JSON.stringify({ items: items, email: email, marketing_opt_in: optin && optin.checked ? "cart" : "", signed_up: signedUp, ab_variant: (function () { try { var m = (document.cookie.match(/(?:^|;\s*)wr_ab=(a|b)/) || [])[1]; return m === "b" ? "b_2027" : "a_control"; } catch (e) { return "a_control"; } })(), web_source: (function () { try { return sessionStorage.getItem("wr_src") || ""; } catch (e) { return ""; } })(), ref: activeRef(), link: wrLinks().link, first_link: wrLinks().first_link }),
    })
      .then(function (res) {
        return res.json().then(function (data) {
          return { ok: res.ok, data: data };
        });
      })
      .then(function (out) {
        if (out.ok && out.data && out.data.url) {
          window.location.href = out.data.url;
          return;
        }
        var msg = (out.data && out.data.error) || "Could not start checkout.";
        if (err) {
          err.hidden = false;
          err.textContent = msg;
        } else {
          window.alert(msg);
        }
        if (btn) btn.disabled = false;
      })
      .catch(function () {
        if (err) {
          err.hidden = false;
          err.textContent = "Could not reach checkout. Try again.";
        }
        if (btn) btn.disabled = false;
      });
  }

  function qtyFrom(el) {
    var wrap = el.closest("[data-qty]") || el.parentElement;
    var span = wrap && wrap.querySelector("[data-qty-value]");
    var n = span ? parseInt(span.textContent, 10) : 1;
    return Number.isFinite(n) && n > 0 ? n : 1;
  }

  document.addEventListener("click", function (e) {
    if (e.target.closest("[data-bf-add]")) {
      e.preventDefault();
      add("super-hot", 1);
      return;
    }
    var t = e.target.closest("[data-add-to-cart]");
    if (t) {
      e.preventDefault();
      add(t.getAttribute("data-add-to-cart"), qtyFrom(t));
      return;
    }
    if (e.target.closest(".wr-cart-btn")) {
      e.preventDefault();
      openDrawer();
      return;
    }
    if (e.target.closest("[data-cart-close]")) {
      closeDrawer();
      return;
    }
    var minus = e.target.closest("[data-cart-minus]");
    if (minus) {
      var id = minus.getAttribute("data-cart-minus");
      setQty(id, (load()[id] || 1) - 1);
      return;
    }
    var plus = e.target.closest("[data-cart-plus]");
    if (plus) {
      var pid = plus.getAttribute("data-cart-plus");
      setQty(pid, (load()[pid] || 0) + 1);
      return;
    }
    var rm = e.target.closest("[data-cart-remove]");
    if (rm) {
      setQty(rm.getAttribute("data-cart-remove"), 0);
      return;
    }
    if (e.target.closest("[data-qty-minus]")) {
      var box = e.target.closest("[data-qty]");
      var val = box && box.querySelector("[data-qty-value]");
      if (val) val.textContent = String(Math.max(1, parseInt(val.textContent, 10) - 1 || 1));
      return;
    }
    if (e.target.closest("[data-qty-plus]")) {
      var box2 = e.target.closest("[data-qty]");
      var val2 = box2 && box2.querySelector("[data-qty-value]");
      if (val2)
        val2.textContent = String(Math.min(MAX, (parseInt(val2.textContent, 10) || 1) + 1));
      return;
    }
    var co = e.target.closest("[data-cart-checkout]");
    if (co) {
      e.preventDefault();
      checkout(co);
    }
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closeDrawer();
  });

  function start() {
    render();
    if (bfOn(bfNow())) { bfBanner(); bfCopy(); }
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }

  window.WasabiCart = { add: add, open: openDrawer, count: count };
})();

/* Mobile buy bar: slide it up only once the main "Add to cart" button has
   scrolled off the TOP of the screen -- i.e. the shopper has passed it and can
   no longer reach it. It stays tucked away at the very top (before you have
   reached the button) and while the button itself is on screen. Guarded, so
   pages without the bar do nothing. */
(function () {
  function init() {
    var bar = document.querySelector(".mobile-buy");
    if (!bar || !("IntersectionObserver" in window)) return;
    var btn = Array.prototype.slice
      .call(document.querySelectorAll("[data-add-to-cart]"))
      .filter(function (el) { return !el.closest(".mobile-buy"); })[0];
    if (!btn) return;

    var io = new IntersectionObserver(function (entries) {
      var e = entries[0];
      var rootTop = e.rootBounds ? e.rootBounds.top : 0;
      // scrolled past = not visible AND sitting above the viewport's top edge
      var scrolledPast = !e.isIntersecting && e.boundingClientRect.bottom <= rootTop;
      bar.classList.toggle("show", scrolledPast);
    }, { threshold: 0 });
    io.observe(btn);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
