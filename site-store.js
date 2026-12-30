// Loads any saved Admin Dashboard customizations into window.SITE_DATA
// before app.js renders the storefront.
(() => {
  const DATA_KEY = "mk_site_data_override";
  const FB_KEY = "mk_firebase_config_override";
  const DEFAULT_COPY = JSON.parse(JSON.stringify(window.SITE_DATA || {}));

  // Derives diningStrips & menuChapters automatically from tableCategories + tableDishes
  // so adding/editing/removing a category or dish once updates EVERY section on the site.
  const STRIP_ACCENTS = ["#5e2114", "#4a1f16", "#3d2616", "#5c3314", "#263320", "#6e380e", "#5e1518", "#6b2b10", "#4f1a12"];
  function syncCatalog(target) {
    if (!target || !Array.isArray(target.tableCategories) || !Array.isArray(target.tableDishes)) return target;
    const cats = target.tableCategories;
    const dishes = target.tableDishes;

    const stripLookup = new Map();
    [...(DEFAULT_COPY.diningStrips || []), ...(target.diningStrips || [])].forEach((s) => {
      if (s && s.id) stripLookup.set(s.id, s);
    });
    const chapterLookup = new Map();
    [...(DEFAULT_COPY.menuChapters || []), ...(target.menuChapters || [])].forEach((ch) => {
      if (ch && ch.id) chapterLookup.set(ch.id, ch);
    });

    // 1. Inside Mom's Cloud Kitchen strips -> exact match to tableCategories
    target.diningStrips = cats.map((c, idx) => {
      const catDishes = dishes.filter((d) => d.category === c.id);
      const existing = stripLookup.get(c.id);
      if (existing) {
        return {
          ...existing,
          id: c.id,
          label: c.label || existing.label,
        };
      }
      return {
        id: c.id,
        label: String(c.label || c.id).toUpperCase(),
        title: c.label || c.id,
        sub: catDishes.length
          ? `${catDishes.length} fresh homestyle ${catDishes.length === 1 ? "dish" : "dishes"} made to order.`
          : "Fresh homestyle dishes cooked daily.",
        img: catDishes[0]?.img || "assets/images/veg-thali.jpg",
        accent: STRIP_ACCENTS[idx % STRIP_ACCENTS.length],
      };
    });

    // 2. Open the Book chapters -> [cover, ...non-empty tableCategories] with live items
    const coverCh = chapterLookup.get("cover") || {
      id: "cover",
      chip: "COVER",
      title: target.brand?.name || "MOM'S KITCHEN",
      subtitle: "Home-Style Cloud Kitchen · Gurugram",
      photo: "assets/images/veg-thali.jpg",
      items: [],
    };
    const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
    const autoChapters = cats
      .map((c) => {
        const catDishes = dishes.filter((d) => d.category === c.id);
        if (!catDishes.length) return null;
        const existing = chapterLookup.get(c.id);
        const existingItemDesc = new Map();
        (existing?.items || []).forEach((it) => {
          if (it && it.name && it.desc) {
            existingItemDesc.set(String(it.name).trim().toLowerCase(), it.desc);
          }
        });
        return {
          id: c.id,
          chip: existing?.chip || String(c.label || c.id).toUpperCase(),
          chapterNum: existing?.chapterNum || "",
          zh: existing?.zh || "",
          title: existing?.title || c.label || c.id,
          tagline: existing?.tagline || "Fresh homestyle dishes cooked to order.",
          photo: existing?.photo || catDishes[0]?.img || "assets/images/veg-thali.jpg",
          items: catDishes.map((d) => ({
            name: d.name,
            price: `₹${d.price}`,
            desc: existingItemDesc.get(String(d.name || "").trim().toLowerCase()) || d.desc || "",
            veg: d.veg !== false,
            available: d.available !== false,
          })),
        };
      })
      .filter(Boolean)
      .map((ch, idx) => ({
        ...ch,
        chapterNum: ch.chapterNum || `CHAPTER ${ROMAN[idx] || idx + 1}`,
        zh: ch.zh || String(idx + 1).padStart(2, "0"),
      }));

    target.menuChapters = [coverCh, ...autoChapters];

    // 3. Strip any legacy hardcoded fake combo ratings/review counts
    if (Array.isArray(target.combos)) {
      target.combos = target.combos.map((c) => {
        if (!c || typeof c !== "object") return c;
        const clean = { ...c };
        delete clean.rating;
        delete clean.reviews;
        return clean;
      });
    }
    return target;
  }

  window.MK_STORE = {
    DATA_KEY,
    FB_KEY,
    ORDERS_KEY: "mk_orders",
    USER_KEY: "mk_auth_user",
    syncCatalog,
    getDefaults() {
      return syncCatalog(JSON.parse(JSON.stringify(DEFAULT_COPY)));
    },
    getData() {
      try {
        const raw = localStorage.getItem(DATA_KEY);
        if (raw) return syncCatalog(JSON.parse(raw));
      } catch (e) {
        console.warn("Could not read saved site data:", e);
      }
      return this.getDefaults();
    },
    saveData(newData) {
      syncCatalog(newData);
      localStorage.setItem(DATA_KEY, JSON.stringify(newData));
    },
    resetData() {
      localStorage.removeItem(DATA_KEY);
    },
    getOrders() {
      try {
        return JSON.parse(localStorage.getItem(this.ORDERS_KEY) || "[]");
      } catch {
        return [];
      }
    },
    addOrder(order) {
      const orders = this.getOrders();
      orders.unshift(order);
      localStorage.setItem(this.ORDERS_KEY, JSON.stringify(orders));
      return order;
    },
    saveOrders(orders) {
      localStorage.setItem(this.ORDERS_KEY, JSON.stringify(orders));
    },
    getFirebaseConfig() {
      const isLocal = ["localhost", "127.0.0.1"].includes(location.hostname);
      if (isLocal) {
        try {
          const raw = localStorage.getItem(FB_KEY);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (
              parsed &&
              parsed.apiKey &&
              !String(parsed.apiKey).startsWith("REPLACE_WITH") &&
              parsed.projectId &&
              !String(parsed.projectId).startsWith("REPLACE_WITH")
            ) {
              return parsed;
            }
          }
        } catch {}
      }
      return window.FIREBASE_CONFIG || {};
    },
    saveFirebaseConfig(cfg) {
      localStorage.setItem(FB_KEY, JSON.stringify(cfg));
    },
  };

  // Merge override into window.SITE_DATA synchronously before app.js runs
  try {
    const raw = localStorage.getItem(DATA_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        window.SITE_DATA = Object.assign({}, window.SITE_DATA, parsed);
      }
    }
    syncCatalog(window.SITE_DATA);
  } catch (e) {
    console.warn("Override merge skipped:", e);
  }
})();
