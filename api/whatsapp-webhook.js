// Official Meta WhatsApp Cloud API Webhook — Mom's Kitchen
// Hosted free on Vercel Serverless Functions (zero npm dependencies, zero monthly SaaS fee).
//
// Required Vercel Environment Variables:
//   WHATSAPP_TOKEN         - Permanent or temporary Meta Graph API access token
//   WHATSAPP_PHONE_ID      - WhatsApp Business Phone Number ID from Meta Developer Console
//   WHATSAPP_VERIFY_TOKEN  - Any secret string you choose (matches Meta Webhook Verify Token)
// Optional:
//   WHATSAPP_APP_SECRET    - Meta App Secret to verify X-Hub-Signature-256 on POST requests
//   STOREFRONT_URL         - Defaults to https://moms-kitchen-one.vercel.app
//   FIREBASE_PROJECT_ID    - Defaults to moms-kitchen-77711

const crypto = require("crypto");

const GRAPH_VERSION = "v21.0";
const STOREFRONT_URL = (process.env.STOREFRONT_URL || "https://moms-kitchen-one.vercel.app").replace(/\/$/, "");
const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "moms-kitchen-77711";

// Fallback menu used only if Firestore config/site hasn't been saved yet
const FALLBACK_CATEGORIES = [
  { id: "sabzis", title: "Sabzis", sample: "Shahi Paneer ₹220 • Aloo Jeera ₹120 • Bhindi Masala ₹150" },
  { id: "dal", title: "Dal & Legumes", sample: "Dal Makhani ₹200 • Rajma Masala ₹180 • Chole ₹170" },
  { id: "parathas", title: "Parathas", sample: "Aloo Paratha ₹70 • Paneer Paratha ₹100 • Gobi Paratha ₹80" },
  { id: "breads", title: "Roti & Breads", sample: "Plain Roti ₹15 • Ghee Roti ₹20 • Butter Roti ₹25" },
  { id: "rice", title: "Rice", sample: "Veg Biryani ₹170 • Jeera Rice ₹110 • Steamed Rice ₹90" },
  { id: "breakfast", title: "Breakfast", sample: "Bedmi Poori Aloo ₹120 • Poha ₹80 • Bread Pakora ₹80" },
  { id: "snacks", title: "Snacks", sample: "Pav Bhaji ₹140 • Dahi Bhalla ₹100 • Samosa (2 pcs) ₹50" },
  { id: "sweets", title: "Sweets", sample: "Gulab Jamun ₹60 • Suji Halwa ₹70 • Besan Ladoo ₹70" },
  { id: "combos", title: "Meal Combos", sample: "Ghar Ka Khana Thali ₹220 • Punjabi Special Thali ₹290" },
];

// Decode Firestore REST field value into plain JS value
function fromFirestoreValue(val) {
  if (!val || typeof val !== "object") return undefined;
  if ("stringValue" in val) return val.stringValue;
  if ("integerValue" in val) return Number(val.integerValue);
  if ("doubleValue" in val) return Number(val.doubleValue);
  if ("booleanValue" in val) return val.booleanValue;
  if ("nullValue" in val) return null;
  if ("arrayValue" in val) return (val.arrayValue.values || []).map(fromFirestoreValue);
  if ("mapValue" in val) {
    const out = {};
    const fields = val.mapValue.fields || {};
    for (const k of Object.keys(fields)) out[k] = fromFirestoreValue(fields[k]);
    return out;
  }
  return undefined;
}

// Fetch live menu config published from Admin Studio (5s cache keeps replies fast AND reflects Admin edits immediately)
let cachedMenu = null;
let cachedMenuAt = 0;
async function loadLiveMenu() {
  if (cachedMenu && Date.now() - cachedMenuAt < 5000) return cachedMenu;
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(FIREBASE_PROJECT_ID)}/databases/(default)/documents/config/site`;
    const resp = await fetch(url, { headers: { Accept: "application/json" } });
    if (!resp.ok) return cachedMenu;
    const doc = await resp.json();
    const rawData = doc?.fields?.data;
    const parsed = rawData ? fromFirestoreValue(rawData) : null;
    if (parsed) {
      cachedMenu = parsed;
      cachedMenuAt = Date.now();
    }
    return parsed || cachedMenu;
  } catch {
    return cachedMenu;
  }
}

// Read raw request body for optional HMAC signature verification
async function readRawBody(req) {
  if (typeof req.body === "string") return req.body;
  if (Buffer.isBuffer(req.body)) return req.body.toString("utf8");
  if (req.body && typeof req.body === "object") return JSON.stringify(req.body);
  return new Promise((resolve) => {
    let buf = "";
    req.on("data", (chunk) => { buf += chunk; });
    req.on("end", () => resolve(buf));
  });
}

function verifyMetaSignature(rawBody, sigHeader) {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret) return true; // Optional until configured in Vercel env
  if (!sigHeader || !sigHeader.startsWith("sha256=")) return false;
  const expected = "sha256=" + crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(sigHeader, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Send a message via Meta WhatsApp Cloud API
async function sendWhatsAppMessage(to, payload) {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_ID;
  if (!token || !phoneId) {
    console.warn("WhatsApp send skipped: WHATSAPP_TOKEN or WHATSAPP_PHONE_ID not set.");
    return { skipped: true };
  }
  const url = `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(phoneId)}/messages`;
  const resp = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      ...payload,
    }),
  });
  if (!resp.ok) {
    const errText = await resp.text().catch(() => "");
    console.error("WhatsApp Graph API error:", resp.status, "to:", to, errText);
    return { ok: false, status: resp.status };
  }
  return { ok: true };
}

function buildWelcomePayload() {
  return {
    type: "interactive",
    interactive: {
      type: "button",
      header: { type: "text", text: "Mom's Kitchen" },
      body: {
        text: "Namaste! Welcome to *Mom's Kitchen* (100% Pure Veg Homestyle Cloud Kitchen, Gurugram).\n\nHow can we serve you today?",
      },
      footer: { text: "Freshly cooked • Hot sealed delivery" },
      action: {
        buttons: [
          { type: "reply", reply: { id: "btn_menu", title: "Browse Menu" } },
          { type: "reply", reply: { id: "btn_specials", title: "Today's Specials" } },
          { type: "reply", reply: { id: "btn_order", title: "Order Online" } },
        ],
      },
    },
  };
}

function buildCategoriesListPayload(liveData) {
  const cats = Array.isArray(liveData?.tableCategories) && liveData.tableCategories.length
    ? liveData.tableCategories.slice(0, 10)
    : FALLBACK_CATEGORIES.map((c) => ({ id: c.id, label: c.title }));

  return {
    type: "interactive",
    interactive: {
      type: "list",
      header: { type: "text", text: "Our Pure Veg Menu" },
      body: { text: "Choose a category below to see dishes & prices, or order directly on our website." },
      footer: { text: "Tap a category to explore" },
      action: {
        button: "View Categories",
        sections: [
          {
            title: "Mom's Kitchen Menu",
            rows: cats.map((c) => ({
              id: `cat_${c.id}`,
              title: String(c.label || c.title || c.id).slice(0, 24),
              description: "Tap to view items & prices",
            })),
          },
        ],
      },
    },
  };
}

function buildCategoryItemsText(catId, liveData) {
  const cleanId = catId.replace(/^cat_/, "");
  const fallback = FALLBACK_CATEGORIES.find((c) => c.id === cleanId);
  if (Array.isArray(liveData?.tableDishes)) {
    const catMeta = (liveData.tableCategories || []).find((c) => c.id === cleanId);
    const items = liveData.tableDishes.filter((d) => d.category === cleanId);
    const title = catMeta?.label || fallback?.title || cleanId.toUpperCase();
    if (items.length) {
      const lines = items.slice(0, 18).map((d) =>
        d.available === false
          ? `• ~${d.name}~ — _(Sold out)_`
          : `• *${d.name}* — ₹${d.price}`
      );
      return `*${title}*\n\n${lines.join("\n")}\n\nOrder online (COD & UPI QR):\n${STOREFRONT_URL}/#set-table`;
    }
    return `*${title}*\n\nNo dishes are currently available in this category.\n\nBrowse our live menu:\n${STOREFRONT_URL}/#set-table`;
  }
  if (fallback) {
    return `*${fallback.title}*\n\n${fallback.sample}\n\nFull menu & order online:\n${STOREFRONT_URL}/#set-table`;
  }
  return `See our full pure-veg menu and order online here:\n${STOREFRONT_URL}/#set-table`;
}

function buildSpecialsText(liveData) {
  const combos = Array.isArray(liveData?.combos) && liveData.combos.length
    ? liveData.combos.slice(0, 4).map((c) => `• *${c.title}* — ₹${c.price}\n  _${c.sub || ""}_`)
    : [
        "• *Ghar Ka Khana Thali* — ₹220\n  _4 roti + dal + seasonal sabzi + rice + salad + achar_",
        "• *Punjabi Special Thali* — ₹290\n  _3 roti + shahi paneer + dal + rice + sweet_",
        "• *Rajma Chawal Combo* — ₹170\n  _Home-style rajma + steamed basmati rice_",
      ];
  return `*Today's Homestyle Specials*\n\n${combos.join("\n\n")}\n\nOrder now (COD & UPI QR):\n${STOREFRONT_URL}/#kitchen`;
}

// Resolve relative asset path into an absolute public HTTPS image URL for WhatsApp
function toPublicImageUrl(imgPath) {
  const s = String(imgPath || "").trim();
  if (!s || s.startsWith("data:")) return `${STOREFRONT_URL}/assets/images/veg-shahi-paneer.jpg`;
  if (/^https:\/\//i.test(s)) return s;
  return `${STOREFRONT_URL}/${s.replace(/^\/+/, "")}`;
}

// Horizontal swipeable WhatsApp Carousel Slider (2-10 cards with image + "Order now" CTA URL)
function buildDishCarouselPayload(dishes, bodyText = "Swipe left to browse — tap Order now on any dish!") {
  const cards = dishes.slice(0, 10).map((dish, idx) => {
    const id = dish.id || "";
    const url = id
      ? `${STOREFRONT_URL}/?dish=${encodeURIComponent(id)}#set-table`
      : `${STOREFRONT_URL}/#set-table`;
    const desc = String(dish.desc || "100% Pure Veg • Cooked fresh to order").slice(0, 100);
    return {
      card_index: idx,
      type: "cta_url",
      header: {
        type: "image",
        image: { link: toPublicImageUrl(dish.img) },
      },
      body: {
        text: `*${dish.name}* — ₹${dish.price}\n${desc}`,
      },
      action: {
        name: "cta_url",
        parameters: {
          display_text: "Order now",
          url,
        },
      },
    };
  });

  return {
    type: "interactive",
    interactive: {
      type: "carousel",
      body: { text: bodyText },
      action: { cards },
    },
  };
}

// Sends dishes as horizontal swipeable carousel slider(s) (10 cards max per Meta carousel)
async function sendDishCards(to, dishes, bodyText) {
  if (!Array.isArray(dishes) || !dishes.length) return { ok: true };
  // Split into chunks of 10 (Meta's carousel limit), keeping any trailing chunk >= 2
  const chunks = [];
  for (let i = 0; i < dishes.length; i += 10) {
    chunks.push(dishes.slice(i, i + 10));
  }
  if (chunks.length > 1 && chunks[chunks.length - 1].length === 1) {
    // Rebalance last 1 card so both sliders have >= 2 cards (e.g. 12 -> 10 + 2, 11 -> 9 + 2)
    chunks[chunks.length - 1].unshift(chunks[chunks.length - 2].pop());
  }
  for (let c = 0; c < chunks.length; c++) {
    const chunk = chunks[c];
    const label = chunks.length > 1 ? `${bodyText} (${c + 1}/${chunks.length})` : bodyText;
    if (chunk.length >= 2) {
      const res = await sendWhatsAppMessage(to, buildDishCarouselPayload(chunk, label));
      if (res?.ok) continue;
      console.warn("Carousel send failed, falling back to individual cards:", res?.status);
    }
    for (const dish of chunk) {
      await sendWhatsAppMessage(to, buildDishCtaCardPayload(dish));
    }
  }
  return { ok: true };
}

// Rich WhatsApp Photo Card with "Order now" CTA URL button (opens site inside WhatsApp!)
function buildDishCtaCardPayload(dish) {
  const id = dish.id || "";
  const url = id
    ? `${STOREFRONT_URL}/?dish=${encodeURIComponent(id)}#set-table`
    : `${STOREFRONT_URL}/#set-table`;
  return {
    type: "interactive",
    interactive: {
      type: "cta_url",
      header: {
        type: "image",
        image: { link: toPublicImageUrl(dish.img) },
      },
      body: {
        text: `*${dish.name}* — ₹${dish.price}\n${dish.desc || "100% Pure Veg • Cooked fresh to order"}`,
      },
      footer: { text: "Mom's Kitchen • Tap to order inside WhatsApp" },
      action: {
        name: "cta_url",
        parameters: {
          display_text: "Order now",
          url,
        },
      },
    },
  };
}

// 3-Tap Interactive Feedback Buttons matching reel frame 8
function buildFeedbackButtonsPayload() {
  return {
    type: "interactive",
    interactive: {
      type: "button",
      header: { type: "text", text: "How was your meal?" },
      body: {
        text: "Hi! How was your recent order from *Mom's Kitchen*? Your feedback goes straight to our kitchen.",
      },
      footer: { text: "Tap once to rate" },
      action: {
        buttons: [
          { type: "reply", reply: { id: "fb_loved", title: "Loved it" } },
          { type: "reply", reply: { id: "fb_good", title: "It was good" } },
          { type: "reply", reply: { id: "fb_better", title: "Could be better" } },
        ],
      },
    },
  };
}

function getFeaturedDishesForSpecials(liveData) {
  if (Array.isArray(liveData?.signatureDishes) && liveData.signatureDishes.length) {
    return liveData.signatureDishes.slice(0, 3);
  }
  return [
    { id: "shahi-paneer", name: "SHAHI PANEER", price: 220, desc: "Velvety cashew-tomato gravy with pure ghee.", img: "assets/images/veg-shahi-paneer.jpg" },
    { id: "dal-makhani", name: "DAL MAKHANI", price: 200, desc: "Slow-simmered black lentils with homestyle tadka.", img: "assets/images/veg-dal-makhani.jpg" },
    { id: "veg-biryani", name: "VEG BIRYANI", price: 170, desc: "Fragrant basmati rice layered with fresh veggies & mint.", img: "assets/images/veg-biryani.jpg" },
  ];
}

function getCategoryCardDishes(catId, liveData) {
  const cleanId = catId.replace(/^cat_/, "");
  if (Array.isArray(liveData?.tableDishes)) {
    const allInCat = liveData.tableDishes.filter((d) => d.category === cleanId && d.available !== false);
    if (allInCat.length) {
      // Show signature bestsellers first, then every remaining dish in the category
      const sigIds = new Set((liveData.signatureDishes || []).map((s) => s.id));
      return [...allInCat].sort((a, b) => (sigIds.has(b.id) ? 1 : 0) - (sigIds.has(a.id) ? 1 : 0));
    }
  }
  return getFeaturedDishesForSpecials(liveData).slice(0, 3);
}

async function handleIncomingMessage(msg, liveData) {
  const from = msg.from;
  if (!from) return;

  const textBody = (msg.text?.body || "").trim().toLowerCase();
  const replyId = msg.interactive?.button_reply?.id || msg.interactive?.list_reply?.id || "";

  // 1. 3-Tap Feedback button replies
  if (replyId === "fb_loved") {
    return sendWhatsAppMessage(from, {
      type: "text",
      text: {
        body: `Thank you so much for rating us *Loved it!* (5/5)\n\nNext time you're hungry, order fresh in 2 taps:\n${STOREFRONT_URL}/#set-table`,
        preview_url: false,
      },
    });
  }
  if (replyId === "fb_good") {
    return sendWhatsAppMessage(from, {
      type: "text",
      text: {
        body: `Thank you for the feedback! We're glad you enjoyed your meal. Tell us anytime if we can make it even better!\n\n${STOREFRONT_URL}`,
        preview_url: false,
      },
    });
  }
  if (replyId === "fb_better") {
    return sendWhatsAppMessage(from, {
      type: "text",
      text: {
        body: `Sorry it wasn't perfect this time. Please reply with what we can improve — our kitchen reads every message personally.`,
        preview_url: false,
      },
    });
  }

  // 2. Category selected from list menu -> item list + swipeable horizontal photo slider
  if (replyId.startsWith("cat_")) {
    await sendWhatsAppMessage(from, {
      type: "text",
      text: { body: buildCategoryItemsText(replyId, liveData), preview_url: false },
    });
    const cards = getCategoryCardDishes(replyId, liveData);
    const catMeta = (liveData?.tableCategories || []).find((c) => c.id === replyId.replace(/^cat_/, ""));
    const catTitle = catMeta?.label || "Our Dishes";
    return sendDishCards(from, cards, `Swipe to browse *${catTitle}* — tap *Order now* on any dish!`);
  }

  // 3. Interactive button taps
  if (replyId === "btn_menu" || /\b(menu|rate|price|items|khana|food)\b/.test(textBody)) {
    return sendWhatsAppMessage(from, buildCategoriesListPayload(liveData));
  }

  if (replyId === "btn_specials" || /\b(special|combo|thali|offer|today)\b/.test(textBody)) {
    const featured = getFeaturedDishesForSpecials(liveData);
    return sendDishCards(from, featured, "Today's Specials at *Mom's Kitchen* — swipe & tap *Order now*!");
  }

  if (replyId === "btn_order" || /\b(order|buy|book|delivery|checkout)\b/.test(textBody)) {
    return sendWhatsAppMessage(from, {
      type: "text",
      text: {
        body: `Tap below to build your plate and place your order directly on *Mom's Kitchen* (Cash on Delivery & UPI QR available):\n\n${STOREFRONT_URL}/#set-table`,
        preview_url: true,
      },
    });
  }

  // 4. Ask for feedback interactively
  if (/\b(feedback|rate|review|rating)\b/.test(textBody)) {
    return sendWhatsAppMessage(from, buildFeedbackButtonsPayload());
  }

  // 5. Track order inquiry
  if (/#?mk-\d{4}/i.test(textBody) || /\b(track|status|where is my order)\b/.test(textBody)) {
    return sendWhatsAppMessage(from, {
      type: "text",
      text: {
        body: `You can view live status (Confirmed -> Preparing -> Out for Delivery -> Delivered) for all your orders here:\n\n${STOREFRONT_URL}/profile.html#orders`,
        preview_url: true,
      },
    });
  }

  // 6. Customer feedback text reply
  if (/\b(loved|amazing|delicious|great|tasty|5 star|good)\b/.test(textBody)) {
    return sendWhatsAppMessage(from, {
      type: "text",
      text: {
        body: `Thank you so much for the love! Your feedback means the world to Mom's Kitchen.\n\nNext time you're hungry, order fresh in 1 tap:\n${STOREFRONT_URL}`,
        preview_url: false,
      },
    });
  }

  // 7. Default welcome menu with buttons (24x7 instant reply!)
  return sendWhatsAppMessage(from, buildWelcomePayload());
}

module.exports = async function handler(req, res) {
  // GET: Meta webhook verification handshake (and token-protected WABA subscription helper)
  if (req.method === "GET") {
    const mode = req.query?.["hub.mode"];
    const token = req.query?.["hub.verify_token"];
    const challenge = req.query?.["hub.challenge"];
    const subscribeWaba = req.query?.["hub.subscribe_waba"];
    const expected = process.env.WHATSAPP_VERIFY_TOKEN;

    if (expected && subscribeWaba && token === expected) {
      if (!/^\d{6,24}$/.test(subscribeWaba)) {
        return res.status(400).json({ error: "Invalid WABA ID" });
      }
      const waToken = process.env.WHATSAPP_TOKEN;
      if (!waToken) return res.status(500).json({ error: "WHATSAPP_TOKEN not configured" });
      const url = `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(subscribeWaba)}/subscribed_apps`;
      const resp = await fetch(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${waToken}` },
      });
      const data = await resp.json().catch(() => ({}));
      return res.status(resp.ok ? 200 : resp.status).json(data);
    }

    if (expected && mode === "subscribe" && token === expected) {
      return res.status(200).send(String(challenge || ""));
    }
    return res.status(403).json({ error: "Verification failed" });
  }

  // POST: Incoming WhatsApp messages
  if (req.method === "POST") {
    const rawBody = await readRawBody(req);
    const sig = req.headers?.["x-hub-signature-256"];
    if (!verifyMetaSignature(rawBody, sig)) {
      return res.status(401).json({ error: "Invalid webhook signature" });
    }

    let body = {};
    try {
      body = typeof req.body === "object" && req.body !== null ? req.body : JSON.parse(rawBody || "{}");
    } catch {
      return res.status(400).json({ error: "Invalid JSON" });
    }

    const entries = Array.isArray(body.entry) ? body.entry : [];
    const messages = [];
    for (const entry of entries) {
      for (const change of entry.changes || []) {
        for (const msg of change?.value?.messages || []) {
          messages.push(msg);
        }
      }
    }

    if (messages.length > 0) {
      const liveData = await loadLiveMenu();
      await Promise.allSettled(messages.map((m) => handleIncomingMessage(m, liveData)));
    }

    return res.status(200).json({ received: true, processed: messages.length });
  }

  res.setHeader("Allow", "GET, POST");
  return res.status(405).json({ error: "Method not allowed" });
};

// Export helpers for local automated testing
module.exports._test = {
  fromFirestoreValue,
  toPublicImageUrl,
  buildWelcomePayload,
  buildCategoriesListPayload,
  buildCategoryItemsText,
  buildSpecialsText,
  buildDishCtaCardPayload,
  buildFeedbackButtonsPayload,
  verifyMetaSignature,
};
