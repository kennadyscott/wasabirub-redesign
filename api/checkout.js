const Stripe = require("stripe");
const bf = require("./_black-friday");

const CATALOG = {
  original: {
    name: "WasabiRub™",
    description: "4 oz OTC topical gel",
    cents: 3499,
    /* Priced inline (no STRIPE_PRICE_* env) so this $34.99 is the authoritative
       charge — a stale Stripe Price env can't quietly override it. */
  },
  "super-hot": {
    name: "WasabiRub™ Super Hot",
    description: "4 oz OTC topical gel",
    cents: 3995,
    env: "STRIPE_PRICE_SUPER_HOT",
  },
  "super-cold": {
    name: "WasabiRub™ Super Cold",
    description: "4 oz OTC topical cream",
    cents: 3995,
    env: "STRIPE_PRICE_SUPER_COLD",
  },

  /* Bundles & duos. No STRIPE_PRICE_* env set, so each falls back to the
     inline price below — sellable immediately without a Stripe product. */
  "fire-ice-duo": {
    name: "Fire & Ice Duo",
    description: "WasabiRub Super Hot + Super Cold (4 oz each)",
    cents: 6499,
    env: "STRIPE_PRICE_FIRE_ICE",
  },
  "og-heat-duo": {
    name: "OG Heat Duo",
    description: "WasabiRub Original + Super Hot (4 oz each)",
    cents: 5999,
    env: "STRIPE_PRICE_OG_HEAT",
  },
  "recovery-duo": {
    name: "Recovery Duo",
    description: "WasabiRub Original + Super Cold (4 oz each)",
    cents: 6499,
    env: "STRIPE_PRICE_RECOVERY",
  },
  "team-trifecta": {
    name: "Team Trifecta Bundle",
    description: "3 Original + 3 Super Hot + 3 Super Cold (4 oz each)",
    cents: 26995,
    env: "STRIPE_PRICE_TRIFECTA",
  },
};


const MAX_QTY = 20;

function siteOrigin(req) {
  const fromEnv = process.env.SITE_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, "");
  const proto = req.headers["x-forwarded-proto"] || "https";
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  if (host) return proto + "://" + host;
  return "https://wasabirub.com";
}

function parseBody(req) {
  if (!req.body) return {};
  if (typeof req.body === "string") {
    try {
      return JSON.parse(req.body);
    } catch (e) {
      return {};
    }
  }
  return req.body;
}

/* Human-friendly order reference: WR-YYMMDD-XXXX (date + 4 chars, no 0/O/1/I).
   Stored in the session + payment metadata so it shows in Stripe, both emails,
   and can carry into HQ fulfillment. */
function makeOrderNumber() {
  const d = new Date();
  const ymd = d.toISOString().slice(2, 10).replace(/-/g, "");
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 4; i++) s += A[Math.floor(Math.random() * A.length)];
  return "WR-" + ymd + "-" + s;
}

module.exports = async function handler(req, res) {
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const secret = process.env.STRIPE_SECRET_KEY;
  if (!secret) {
    res.status(500).json({ error: "Checkout is not configured yet." });
    return;
  }

  const body = parseBody(req);
  /* A/B test: which site variant this order came from (stamped on the order so HQ can attribute it). */
  const abVariant = body.ab_variant === "b_2027" ? "b_2027" : "a_control";
  /* Traffic source at the session's landing (facebook / search / direct / referral),
     carried from the beacon so HQ can show conversion by source. Only known buckets. */
  const WEB_SOURCES = { facebook: 1, search: 1, direct: 1, referral: 1 };
  const webSource = WEB_SOURCES[body.web_source] ? body.web_source : "";
  /* Influencer link: ?ref=<handle> carried from the landing URL, so HQ can
     credit the order to the person whose link brought the shopper in. */
  const refCode = String(body.ref || "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 32);
  /* HQ trackable links (?l=): the last and first link the shopper came through, 180 days. */
  const linkCode = (v) => { const c = String(v || "").toLowerCase(); return /^[a-z0-9]{4,12}$/.test(c) ? c : ""; };
  const link = linkCode(body.link), firstLink = linkCode(body.first_link);
  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (!rawItems.length) {
    res.status(400).json({ error: "Your cart is empty." });
    return;
  }

  const merged = {};
  for (const row of rawItems) {
    const id = row && typeof row.id === "string" ? row.id : "";
    const qty = Math.floor(Number(row && row.qty));
    if (!CATALOG[id]) {
      res.status(400).json({ error: "Unknown product." });
      return;
    }
    if (!Number.isFinite(qty) || qty < 1 || qty > MAX_QTY) {
      res.status(400).json({ error: "Invalid quantity." });
      return;
    }
    merged[id] = (merged[id] || 0) + qty;
    if (merged[id] > MAX_QTY) {
      res.status(400).json({ error: "Quantity is too high." });
      return;
    }
  }

  /* Black Friday (Nov 23-30, 2026; api/_black-friday.js). The deal is priced on
     the lines, not as a Stripe discount, because Stripe refuses a discount and
     a promo-code box on the same session and RELIEF10 stays usable. Names stay
     exactly the catalog's so HQ still counts each jar out of stock. */
  const deal = bf.bfDeal(merged, Date.now());

  /* Free shipping on every order, except a Black Friday deal order. */
  const shipAmount = deal ? bf.BF_SHIP : 0;
  const shipLabel = deal ? "Standard shipping" : "Free shipping";

  const inlineLine = (product, cents, quantity, description) => ({
    quantity: quantity,
    price_data: {
      currency: "usd",
      unit_amount: cents,
      product_data: { name: product.name, description: description },
    },
  });
  const line_items = [];
  Object.keys(merged).forEach(function (id) {
    const product = CATALOG[id];
    const priceId = process.env[product.env];
    let quantity = merged[id];
    if (deal && deal.freeHot && id === "super-hot") {
      line_items.push(inlineLine(product, 0, 1, "Free with your Black Friday order"));
      quantity -= 1;
      if (!quantity) return;
    }
    if (deal && deal.pct && bf.BF_JAR[id]) {
      line_items.push(inlineLine(product, bf.bfUnit(id, deal.pct), quantity, deal.pct + "% off for Black Friday"));
      return;
    }
    if (priceId) {
      line_items.push({ price: priceId, quantity: quantity });
      return;
    }
    line_items.push(inlineLine(product, product.cents, quantity, product.description));
  });

  const origin = siteOrigin(req);
  const orderNo = makeOrderNumber();
  const stripe = new Stripe(secret);

  try {
    const params = {
      mode: "payment",
      allow_promotion_codes: true,
      line_items: line_items,
      success_url: origin + "/order-confirmation.html?session_id={CHECKOUT_SESSION_ID}",
      cancel_url: origin + "/cart.html",
      client_reference_id: "wasabirub",
      metadata: { source: "wasabirub.com", order_number: orderNo, ab_variant: abVariant, web_source: webSource, ref: refCode, link, first_link: firstLink },
      payment_intent_data: {
        description: `WasabiRub order ${orderNo}`,
        metadata: { source: "wasabirub.com", order_number: orderNo, ab_variant: abVariant, web_source: webSource, ref: refCode, link, first_link: firstLink },
      },
      shipping_address_collection: { allowed_countries: ["US"] },
      custom_text: {
        shipping_address: {
          message: deal ? "Your Black Friday deal ships for $7.99." : bf.bfOn(Date.now()) ? "This order ships free." : "Free shipping on every U.S. order.",
        },
      },
      shipping_options: [
        {
          shipping_rate_data: {
            display_name: shipLabel,
            type: "fixed_amount",
            fixed_amount: { amount: shipAmount, currency: "usd" },
          },
        },
      ],
      billing_address_collection: "required",
      phone_number_collection: { enabled: true },
      custom_fields: [
        {
          key: "referral",
          label: { type: "custom", custom: "How did you hear about us?" },
          type: "dropdown",
          optional: true,
          dropdown: {
            options: [
              { label: "Instagram", value: "instagram" },
              { label: "Facebook", value: "facebook" },
              { label: "A friend or teammate", value: "friend" },
              { label: "My athletic trainer or coach", value: "trainer" },
              { label: "Google or search", value: "search" },
              { label: "SportPharm", value: "sportpharm" },
              { label: "Other", value: "other" },
            ],
          },
        },
      ],
      /* Cart abandonment. The session expires ~2 hours after it is created;
         an expired, unpaid session is what HQ treats as an abandoned cart and
         then works through its own branded 2-hour / 1-day / 3-day reminder
         sequence. Recovery stays enabled so Stripe mints the "back to your
         cart" link (promo codes allowed) that those reminders link to — but
         Stripe's OWN recovery emails should be turned off in the dashboard so
         the customer is not emailed twice. */
      expires_at: Math.floor(Date.now() / 1000) + 2 * 60 * 60,
      after_expiration: { recovery: { enabled: true, allow_promotion_codes: true } },
    };

    if (deal) {
      params.metadata.deal = deal.key;
      params.payment_intent_data.metadata.deal = deal.key;
    }

    /* Promotional consent, so an abandoned cart keeps the shopper's email for
       HQ's reminders (Stripe returns it on expiry only for shoppers who opted
       in). Stripe refuses this until the Checkout terms are accepted at
       dashboard.stripe.com/settings/checkout -- and once took checkout down
       for ~7 minutes (11 Oct 2026). So it is tried first and dropped on any
       consent error: a checkout without consent beats no checkout. */
    /* A shopper who signed up for 10% off (popup or footer, which says they
       agree to marketing emails) brings that email: Stripe fills it in, and the
       session is marked opted in so HQ may send abandoned-cart reminders even
       without Stripe's own checkbox (14 Oct 2026). */
    /* 26 Oct 2026: the cart now asks for the email before Stripe, with a ticked
       box ("Email me about my order and occasional offers"). The email
       prefills Stripe; the session is marked opted in when the box stayed
       ticked ("cart", or "signup" when it's the email they signed up with),
       so HQ may send cart reminders to a shopper who leaves Stripe's page
       before typing anything. Unticked = no reminders. */
    const email = String(body.email || "").trim().toLowerCase();
    if (email.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      params.customer_email = email;
      /* A cached older cart.js sends only the signup email, as before: still "signup". */
      const oldClient = body.marketing_opt_in === undefined && body.signed_up === undefined;
      /* Unticking the box wins, even for someone on the signup list. */
      const optIn = body.marketing_opt_in === "cart" ? (body.signed_up === true ? "signup" : "cart") : oldClient ? "signup" : "";
      /* An unticked box is recorded as "declined", so HQ honors it even if
         Stripe's own pre-ticked box is left on. */
      params.metadata.marketing_opt_in = optIn || (oldClient ? "" : "declined");
      if (!params.metadata.marketing_opt_in) delete params.metadata.marketing_opt_in;
    }

    const create = async (p) => {
      try {
        return await stripe.checkout.sessions.create({ ...p, consent_collection: { promotions: "auto" } });
      } catch (err) {
        if (!/consent_collection/i.test(String(err && err.message))) throw err;
        console.warn("checkout: promotional consent unavailable, continuing without it -", err.message);
        return await stripe.checkout.sessions.create(p);
      }
    };
    let session;
    try {
      session = await create(params);
    } catch (err) {
      /* The prefilled email is a convenience: if Stripe objects to it, check
         out without it rather than not at all. */
      if (!params.customer_email) throw err;
      console.warn("checkout: prefilled email refused, continuing without it -", err && err.message);
      delete params.customer_email;
      delete params.metadata.marketing_opt_in;
      session = await create(params);
    }
    res.status(200).json({ url: session.url });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not start checkout. Try again." });
  }
};
