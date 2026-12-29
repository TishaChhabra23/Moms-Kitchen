// Loads any saved Admin Dashboard customizations into window.SITE_DATA
// before app.js renders the storefront.
(() => {
  const DATA_KEY = "mk_site_data_override";
  const FB_KEY = "mk_firebase_config_override";
  const DEFAULT_COPY = JSON.parse(JSON.stringify(window.SITE_DATA || {}));

  window.MK_STORE = {
    DATA_KEY,
    FB_KEY,
    ORDERS_KEY: "mk_orders",
    USER_KEY: "mk_auth_user",
    getDefaults() {
      return JSON.parse(JSON.stringify(DEFAULT_COPY));
    },
    getData() {
      try {
        const raw = localStorage.getItem(DATA_KEY);
        if (raw) return JSON.parse(raw);
      } catch (e) {
        console.warn("Could not read saved site data:", e);
      }
      return this.getDefaults();
    },
    saveData(newData) {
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
  } catch (e) {
    console.warn("Override merge skipped:", e);
  }
})();
