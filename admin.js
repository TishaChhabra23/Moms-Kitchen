(() => {
  const store = window.MK_STORE;
  let data = store.getData();
  let activeTab = "orders";
  let activeSub = "";

  const contentEl = document.getElementById("admin-content");
  const subTabsEl = document.getElementById("sub-tabs");
  const pageTitleEl = document.getElementById("page-title");
  const pageSubEl = document.getElementById("page-sub");
  const toastEl = document.getElementById("admin-toast");

  const tabs = {
    orders: { title: "Orders", sub: "Incoming Google-verified customer orders.", subs: [] },
    reviews: { title: "Reviews", sub: "Approve or remove verified customer ratings before they appear publicly.", subs: [] },
    analytics: { title: "Analytics", sub: "Today's revenue, pending UPI alerts, new vs. returning customers, and bestsellers.", subs: [] },
    customers: { title: "Customers", sub: "Search any customer by name, phone, or email to inspect order history & contact.", subs: [] },
    pos: { title: "Quick Bill (POS)", sub: "Tap dishes for walk-in or phone orders, take Cash/UPI, and send the bill on WhatsApp.", subs: [] },
    menu: {
      title: "Menu & Combos",
      sub: "Click any row to edit price, photo, or description.",
      subs: [
        ["dishes", "Dishes"],
        ["categories", "Categories"],
        ["combos", "Combos"],
        ["coupons", "Coupons"],
      ],
    },
    homepage: {
      title: "Homepage",
      sub: "Click any item to expand and customize.",
      subs: [
        ["hero", "Hero Table (8)"],
        ["offers", "Offers"],
        ["specials", "Daily Specials"],
        ["journey", "Journey (6)"],
        ["strips", "Kitchen Strips"],
      ],
    },
    book: { title: "Menu Book", sub: "Click any chapter to edit its title, photo, and items.", subs: [] },
    settings: {
      title: "Settings",
      sub: "Brand details, opening hours, Firebase keys, and backups.",
      subs: [
        ["brand", "Brand & Hours"],
        ["controls", "Store Controls"],
        ["audit", "Audit Log"],
        ["firebase", "Firebase & Backup"],
      ],
    },
  };

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => (toastEl.hidden = true), 2400);
  }

  function esc(v) {
    return String(v ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  async function saveAll() {
    store.saveData(data);
    const saveBtn = document.getElementById("save-all-btn");
    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.textContent = "Publishing...";
    }
    if (window.MK_DB?.saveSiteConfigToFirestore) {
      const res = await window.MK_DB.saveSiteConfigToFirestore(data);
      if (res?.ok) {
        setDirty(false);
        window.MK_DB?.logAdminAction?.({
          action: "config.publish",
          target: "config/site",
          detail: `Published global site config (${data.tableDishes?.length || 0} dishes, ${data.coupons?.length || 0} coupons)`,
        });
        toast("Published live globally for all users!");
      } else {
        toast(`Saved locally only — ${res?.error || "cloud publish failed"}`);
      }
    } else {
      toast("Saved locally.");
    }
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.textContent = "Save Changes";
    }
  }

  function readImageAsDataUrl(file, cb) {
    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      toast("Only JPG, PNG, or WebP images are allowed.");
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      toast("Image too large. Max allowed size is 3 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 420;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        cb(c.toDataURL("image/jpeg", 0.72));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function imgField(val, attr) {
    return `
      <div class="field">
        <label>Photo</label>
        <div class="img-row">
          <img class="img-prev" src="${esc(val)}" alt="" />
          <input type="text" value="${esc(val)}" ${attr} style="flex:1" />
          <label class="btn-secondary" style="cursor:pointer;white-space:nowrap;">Upload
            <input type="file" accept="image/*" hidden data-upload-for="${esc(attr)}" />
          </label>
        </div>
      </div>`;
  }

  function switchTab(tab, sub) {
    activeTab = tabs[tab] ? tab : "orders";
    const subs = tabs[activeTab].subs;
    activeSub = sub && subs.some(([id]) => id === sub) ? sub : subs[0]?.[0] || "";
    location.hash = activeSub ? `${activeTab}:${activeSub}` : activeTab;

    document.querySelectorAll("#admin-nav .nav-item").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.tab === activeTab);
    });
    pageTitleEl.textContent = tabs[activeTab].title;
    pageSubEl.textContent = tabs[activeTab].sub;

    if (subs.length) {
      subTabsEl.hidden = false;
      subTabsEl.innerHTML = subs
        .map(([id, lbl]) => `<button type="button" class="sub-tab ${id === activeSub ? "is-active" : ""}" data-sub="${id}">${lbl}</button>`)
        .join("");
      subTabsEl.querySelectorAll("[data-sub]").forEach((b) => {
        b.addEventListener("click", () => switchTab(activeTab, b.dataset.sub));
      });
    } else {
      subTabsEl.hidden = true;
      subTabsEl.innerHTML = "";
    }
    render();
  }

  function render() {
    if (activeTab === "orders") return renderOrders();
    if (activeTab === "reviews") return renderReviews();
    if (activeTab === "customers") return renderCustomers();
    if (activeTab === "analytics") return renderAnalytics();
    if (activeTab === "pos") return renderQuickBill();
    if (activeTab === "menu") {
      if (activeSub === "categories") return renderCategories();
      if (activeSub === "coupons") return renderCoupons();
      if (activeSub === "combos") return renderSimpleAccordion("combo", data.combos, [
        ["badge", "Badge"], ["tag", "Tag"], ["title", "Title"], ["sub", "Included"],
        ["oldPrice", "Old ₹", "number"], ["price", "Price ₹", "number"], ["save", "Save ₹", "number"],
      ], () => ({ badge: "NEW", tag: "COMBO", title: "NEW COMBO", sub: "Included items", oldPrice: 300, price: 240, save: 60, img: "assets/images/veg-thali.jpg", bg: "linear-gradient(135deg,#3b1c0e,#6e3518)" }));
      return renderDishes();
    }
    if (activeTab === "homepage") {
      if (activeSub === "offers") return renderSimpleAccordion("offer", data.offers, [
        ["kicker", "Kicker"], ["title", "Title"], ["sub", "Subtitle"],
        ["pill", "Pill"], ["cta", "Button"], ["badgeMain", "Badge"], ["note", "Note"],
      ], () => ({ kicker: "Special", title: "NEW", sub: "OFFER", pill: "Limited time", cta: "ORDER NOW", badgeTop: "SAVE", badgeMain: "₹50 OFF", note: "Fresh daily", img: "assets/images/veg-shahi-paneer.jpg" }));
      if (activeSub === "specials") return renderSimpleAccordion("special", data.barNights, [
        ["pill", "Pill"], ["title", "Title"], ["when", "When"], ["desc", "Description"],
      ]);
      if (activeSub === "journey") return renderSimpleAccordion("journey", data.journeySteps, [
        ["node", "Node"], ["pill", "Stage"], ["kicker", "Kicker"], ["title", "Title"], ["desc", "Description"],
      ]);
      if (activeSub === "strips") return renderSimpleAccordion("strip", data.diningStrips, [
        ["label", "Label"], ["title", "Title"], ["sub", "Description"], ["accent", "Color"],
      ]);
      return renderHero();
    }
    if (activeTab === "book") return renderBook();
    if (activeTab === "settings") {
      if (activeSub === "controls") return renderStoreControls();
      if (activeSub === "audit") return renderAuditLog();
      if (activeSub === "firebase") return renderFirebaseSettings();
      return renderBrand();
    }
  }

  // ---------- REVIEWS MODERATION (FIRESTORE) ----------
  let revFilter = "all";
  async function renderReviews() {
    contentEl.innerHTML = `<div class="panel"><p style="margin:0;color:var(--muted);">Loading reviews…</p></div>`;
    const list = window.MK_DB?.fetchAllReviewsAdmin
      ? await window.MK_DB.fetchAllReviewsAdmin()
      : [];
    const pendingCount = list.filter((r) => r.status === "pending").length;
    const approvedCount = list.filter((r) => r.status === "approved").length;
    const badge = document.getElementById("reviews-badge");
    if (badge) badge.textContent = String(pendingCount);

    const shown = list.filter((r) => revFilter === "all" || r.status === revFilter);

    contentEl.innerHTML = `
      <div class="stats-row">
        <div class="stat-card"><small>Total Reviews</small><strong>${list.length}</strong></div>
        <div class="stat-card"><small>Pending Approval</small><strong>${pendingCount}</strong></div>
        <div class="stat-card"><small>Published</small><strong>${approvedCount}</strong></div>
        <div class="stat-card"><small>Avg Rating</small><strong>${list.length ? (list.reduce((s, r) => s + Number(r.rating || 0), 0) / list.length).toFixed(1) + "★" : "—"}</strong></div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <h3 style="margin:0;">Customer Reviews</h3>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${["all", "pending", "approved"].map((f) => `<button type="button" class="${revFilter === f ? "btn-primary" : "btn-secondary"}" style="padding:6px 12px;font-size:12px;" data-rf="${f}">${f[0].toUpperCase() + f.slice(1)}</button>`).join("")}
          </div>
        </div>
        ${shown.length ? shown.map((r) => `
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:14px;padding:14px 0;border-bottom:1px solid #ece3d8;flex-wrap:wrap;">
            <div style="flex:1;min-width:220px;">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <strong style="color:#440c16;">${esc(r.authorName || "Customer")}</strong>
                <span style="color:#d97706;font-weight:900;letter-spacing:1px;">${"★".repeat(Math.round(Number(r.rating || 0)))}${"☆".repeat(Math.max(0, 5 - Math.round(Number(r.rating || 0))))}</span>
                <span style="font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;background:${r.status === "approved" ? "#dcfce7;color:#166534" : "#fef3c7;color:#92400e"};">${r.status === "approved" ? "Published" : "Pending"}</span>
                <span style="font-size:11px;color:#6e5a54;">${esc(r.orderRef)} · ${r.type === "dish" ? `Dish: ${esc(r.dishName || r.dishId)}` : "Whole Order"}</span>
              </div>
              <p style="margin:6px 0 0;font-size:13px;color:#2e1d18;line-height:1.45;">${r.comment ? esc(r.comment) : "<em style='color:#9c8880;'>Rating only (no comment)</em>"}</p>
            </div>
            <div style="display:flex;gap:8px;align-items:center;">
              ${r.status === "pending"
                ? `<button type="button" class="btn-primary" style="padding:6px 12px;font-size:12px;" data-rev-approve="${esc(r.id)}">Approve</button>`
                : `<button type="button" class="btn-secondary" style="padding:6px 12px;font-size:12px;" data-rev-hide="${esc(r.id)}">Hide</button>`}
              <button type="button" class="btn-danger" style="padding:6px 12px;font-size:12px;" data-rev-del="${esc(r.id)}">Delete</button>
            </div>
          </div>
        `).join("") : `<p style="margin:12px 0 0;color:#6e5a54;font-size:13px;">No ${revFilter === "all" ? "" : revFilter + " "}reviews yet.</p>`}
      </div>
    `;

    contentEl.querySelectorAll("[data-rf]").forEach((b) => {
      b.addEventListener("click", () => { revFilter = b.dataset.rf; renderReviews(); });
    });
    contentEl.querySelectorAll("[data-rev-approve]").forEach((b) => {
      b.addEventListener("click", async () => {
        const ok = await window.MK_DB.setReviewStatusAdmin(b.dataset.revApprove, "approved");
        if (ok) window.MK_DB?.logAdminAction?.({ action: "review.approve", target: b.dataset.revApprove, detail: "pending → approved" });
        toast(ok ? "Review approved & live!" : "Could not approve review");
        renderReviews();
      });
    });
    contentEl.querySelectorAll("[data-rev-hide]").forEach((b) => {
      b.addEventListener("click", async () => {
        const ok = await window.MK_DB.setReviewStatusAdmin(b.dataset.revHide, "pending");
        if (ok) window.MK_DB?.logAdminAction?.({ action: "review.hide", target: b.dataset.revHide, detail: "approved → pending" });
        toast(ok ? "Review hidden (set to pending)" : "Could not update review");
        renderReviews();
      });
    });
    contentEl.querySelectorAll("[data-rev-del]").forEach((b) => {
      b.addEventListener("click", async () => {
        if (!confirm("Permanently delete this review?")) return;
        const ok = await window.MK_DB.deleteReview(b.dataset.revDel);
        if (ok) window.MK_DB?.logAdminAction?.({ action: "review.delete", target: b.dataset.revDel, detail: "permanently deleted review" });
        toast(ok ? "Review deleted" : "Could not delete review");
        renderReviews();
      });
    });
  }

  let orderStatusFilter = "all";
  let orderSearchQuery = "";
  let cachedOrders = [];
  let isDirty = false;
  function setDirty(flag) {
    isDirty = Boolean(flag);
    const pill = document.getElementById("unsaved-pill");
    const saveBtn = document.getElementById("save-all-btn");
    if (pill) pill.hidden = !isDirty;
    if (saveBtn) saveBtn.classList.toggle("is-dirty", isDirty);
  }

  // ---------- CUSTOMERS SEARCH & HISTORY ----------
  let custSearch = "";
  async function renderCustomers() {
    contentEl.innerHTML = `<div class="panel"><p style="margin:0;color:var(--muted);">Loading customers…</p></div>`;
    const orders = window.MK_DB?.fetchAllOrdersAdmin
      ? await window.MK_DB.fetchAllOrdersAdmin()
      : store.getOrders();
    const map = new Map();
    orders.forEach((o) => {
      const key = String(o.email || o.phone || o.uid || o.customerName || "guest").trim().toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          name: o.customerName || "Customer",
          email: o.email || "",
          phone: o.phone || "",
          totalSpent: 0,
          orders: [],
        });
      }
      const c = map.get(key);
      if (!c.phone && o.phone) c.phone = o.phone;
      if (!c.email && o.email) c.email = o.email;
      c.totalSpent += Number(o.total) || 0;
      c.orders.push(o);
    });
    const all = Array.from(map.values()).sort((a, b) => b.totalSpent - a.totalSpent);
    const q = custSearch.trim().toLowerCase();
    const shown = all.filter((c) =>
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q)
    );
    const repeatCount = all.filter((c) => c.orders.length > 1).length;

    contentEl.innerHTML = `
      <div class="stats-row">
        <div class="stat-card"><small>Total Customers</small><strong>${all.length}</strong></div>
        <div class="stat-card"><small>Returning (2+ orders)</small><strong>${repeatCount}</strong></div>
        <div class="stat-card"><small>New (1 order)</small><strong>${Math.max(0, all.length - repeatCount)}</strong></div>
        <div class="stat-card"><small>Lifetime Value</small><strong>₹${all.reduce((s, c) => s + c.totalSpent, 0).toLocaleString("en-IN")}</strong></div>
      </div>
      <div class="panel">
        <div class="panel-head">
          <h3>Customer Directory (${shown.length})</h3>
          <input type="search" class="orders-search" id="cust-search-input" placeholder="Search name, phone, or email..." value="${esc(custSearch)}" />
        </div>
        ${shown.length ? shown.map((c) => {
          const digits = String(c.phone || "").replace(/\D/g, "");
          const waPhone = digits.length === 10 ? `91${digits}` : digits;
          return `
          <details class="accordion-item">
            <summary>
              <div class="sum-left">
                <div>
                  <div class="sum-title">${esc(c.name)} ${c.orders.length > 1 ? `<span class="oc-pill st-completed" style="margin-left:6px;">Returning · ${c.orders.length} orders</span>` : `<span class="oc-pill pay-cod" style="margin-left:6px;">New</span>`}</div>
                  <div class="sum-meta">${esc(c.phone || "No phone")} ${c.email ? `· ${esc(c.email)}` : ""}</div>
                </div>
              </div>
              <div class="sum-right">
                <span>₹${c.totalSpent.toLocaleString("en-IN")}</span>
                <span>History ▾</span>
              </div>
            </summary>
            <div class="accordion-body">
              ${waPhone.length >= 10 ? `<a href="https://wa.me/${esc(waPhone)}" target="_blank" rel="noopener noreferrer" class="oc-wa-btn" style="margin:0 0 12px 0;">Message on WhatsApp ↗</a>` : ""}
              ${c.orders.map((o) => `
                <div style="display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px dashed var(--border);font-size:12.5px;flex-wrap:wrap;">
                  <div><strong>${esc(o.ref)}</strong> · ${esc(o.date || "")} · ${(o.items || []).map((it) => `${it.qty}× ${esc(it.name)}`).join(", ")}</div>
                  <div><strong>₹${Number(o.total || 0).toLocaleString("en-IN")}</strong> · <span style="color:var(--muted);">${esc(o.status || "Pending")}</span></div>
                </div>
              `).join("")}
            </div>
          </details>`;
        }).join("") : `<p style="color:var(--muted);font-size:13px;margin:0;">No matching customers found.</p>`}
      </div>
    `;

    const sEl = document.getElementById("cust-search-input");
    if (sEl) {
      sEl.addEventListener("input", () => {
        custSearch = sEl.value;
        const pos = sEl.selectionStart;
        renderCustomers();
        const next = document.getElementById("cust-search-input");
        if (next) { next.focus(); try { next.setSelectionRange(pos, pos); } catch {} }
      });
    }
  }

  // ---------- STORE CONTROLS (KILL-SWITCHES) ----------
  function renderStoreControls() {
    if (!data.storeControls || typeof data.storeControls !== "object") {
      data.storeControls = { acceptingOrders: true, codEnabled: true, upiEnabled: true, noticeBanner: "" };
    }
    const sc = data.storeControls;
    contentEl.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <h3>Store Controls &amp; Kill-Switches</h3>
        </div>
        <p style="font-size:12.5px;color:var(--muted);margin:0 0 16px;">Changes take effect globally after you click <strong>Save Changes</strong> — no redeploy needed.</p>
        <div style="display:flex;flex-direction:column;gap:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 14px;border:1px solid var(--border);border-radius:12px;background:#fffdf9;">
            <div><strong>Accepting Online Orders</strong><br/><small style="color:var(--muted);">Turn OFF to pause checkout immediately (e.g. heavy rain or sold out).</small></div>
            <button type="button" class="stock-toggle-btn ${sc.acceptingOrders !== false ? "is-in" : "is-out"}" id="sc-orders-btn">${sc.acceptingOrders !== false ? "OPEN" : "PAUSED"}</button>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 14px;border:1px solid var(--border);border-radius:12px;background:#fffdf9;">
            <div><strong>Cash on Delivery (COD)</strong><br/><small style="color:var(--muted);">Allow customers to pay cash/UPI to rider on delivery.</small></div>
            <button type="button" class="stock-toggle-btn ${sc.codEnabled !== false ? "is-in" : "is-out"}" id="sc-cod-btn">${sc.codEnabled !== false ? "ON" : "OFF"}</button>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 14px;border:1px solid var(--border);border-radius:12px;background:#fffdf9;">
            <div><strong>UPI QR Pay</strong><br/><small style="color:var(--muted);">Show UPI QR scan &amp; UTR verification option at checkout.</small></div>
            <button type="button" class="stock-toggle-btn ${sc.upiEnabled !== false ? "is-in" : "is-out"}" id="sc-upi-btn">${sc.upiEnabled !== false ? "ON" : "OFF"}</button>
          </div>
          <div class="field" style="margin-top:6px;">
            <label for="sc-notice-input">Live Kitchen Notice Banner (leave blank to hide)</label>
            <input id="sc-notice-input" type="text" maxlength="160" placeholder="e.g. Heavy rain in Gurugram — delivery may take +15 mins." value="${esc(sc.noticeBanner || "")}" />
          </div>
        </div>
      </div>
    `;
    document.getElementById("sc-orders-btn")?.addEventListener("click", () => {
      sc.acceptingOrders = sc.acceptingOrders === false;
      setDirty(true);
      renderStoreControls();
    });
    document.getElementById("sc-cod-btn")?.addEventListener("click", () => {
      sc.codEnabled = sc.codEnabled === false;
      setDirty(true);
      renderStoreControls();
    });
    document.getElementById("sc-upi-btn")?.addEventListener("click", () => {
      sc.upiEnabled = sc.upiEnabled === false;
      setDirty(true);
      renderStoreControls();
    });
    document.getElementById("sc-notice-input")?.addEventListener("input", (e) => {
      sc.noticeBanner = e.target.value;
      setDirty(true);
    });
  }

  // ---------- READ-ONLY AUDIT LOG ----------
  async function renderAuditLog() {
    contentEl.innerHTML = `<div class="panel"><p style="margin:0;color:var(--muted);">Loading audit log…</p></div>`;
    const logs = window.MK_DB?.fetchAuditLogsAdmin ? await window.MK_DB.fetchAuditLogsAdmin(100) : [];
    const fmt = (ts) => {
      if (!ts) return "—";
      const d = ts.toDate ? ts.toDate() : new Date(ts);
      return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
    };
    contentEl.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <h3>Immutable Audit Log (${logs.length})</h3>
        </div>
        <p style="font-size:12.5px;color:var(--muted);margin:0 0 12px;">Read-only trail of every privileged admin change (cannot be edited or deleted).</p>
        ${logs.length ? logs.map((l) => `
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;padding:10px 0;border-bottom:1px dashed var(--border);font-size:12.5px;flex-wrap:wrap;">
            <div>
              <span class="oc-pill st-preparing">${esc(l.action)}</span>
              ${l.target ? `<strong style="margin-left:6px;color:var(--maroon);">${esc(l.target)}</strong>` : ""}
              <span style="margin-left:6px;color:var(--ink);">${esc(l.detail || "")}</span>
              <br/><small style="color:var(--muted);">By ${esc(l.actor || "admin")}</small>
            </div>
            <small style="color:var(--muted);white-space:nowrap;">${esc(fmt(l.createdAt))}</small>
          </div>
        `).join("") : `<p style="color:var(--muted);font-size:13px;margin:0;">No audit entries logged yet. Future status, payment, review, and config changes appear here automatically.</p>`}
      </div>
    `;
  }

  // ---------- ANALYTICS DASHBOARD (PURE CSS CHARTS) ----------
  async function renderAnalytics() {
    const [orders, funnel] = await Promise.all([
      window.MK_DB?.fetchAllOrdersAdmin ? window.MK_DB.fetchAllOrdersAdmin() : Promise.resolve(store.getOrders()),
      window.MK_DB?.fetchFunnelMetricsAdmin ? window.MK_DB.fetchFunnelMetricsAdmin(7) : Promise.resolve({ cartAdds: 0, checkoutViews: 0, ordersSubmitted: 0 }),
    ]);
    const fnMax = Math.max(1, funnel.cartAdds, funnel.checkoutViews, funnel.ordersSubmitted);
    const fnPct = (n, base) => (base > 0 ? `${Math.round((n / base) * 100)}%` : "—");
    const totalRev = orders.reduce((s, o) => s + (Number(o.total) || 0), 0);
    const completed = orders.filter((o) => o.status === "Completed").length;
    const avgOrder = orders.length ? Math.round(totalRev / orders.length) : 0;

    // Today's revenue & orders + pending UPI alert
    const todayStr = new Date().toISOString().slice(0, 10);
    const todayOrders = orders.filter((o) => {
      const ca = o.createdAt?.toDate ? o.createdAt.toDate().toISOString() : String(o.createdAt || "");
      return ca.startsWith(todayStr);
    });
    const todayRev = todayOrders.reduce((s, o) => s + (Number(o.total) || 0), 0);
    const awaitingUpi = orders.filter((o) => o.paymentStatus === "Awaiting Verification").length;

    // Repeat customers (by email or phone)
    const custCounts = {};
    orders.forEach((o) => {
      const key = String(o.email || o.phone || o.uid || "").trim().toLowerCase();
      if (!key) return;
      custCounts[key] = (custCounts[key] || 0) + 1;
    });
    const uniqueCusts = Object.keys(custCounts).length;
    const repeatCusts = Object.values(custCounts).filter((c) => c > 1).length;

    // COD vs UPI split
    let codRev = 0, upiRev = 0, codCount = 0, upiCount = 0;
    orders.forEach((o) => {
      const amt = Number(o.total) || 0;
      if ((o.paymentMethod || "COD") === "UPI") { upiRev += amt; upiCount++; }
      else { codRev += amt; codCount++; }
    });
    const payMax = Math.max(1, codRev, upiRev);

    // Best-selling dishes
    const dishCounts = {};
    orders.forEach((o) => {
      (o.items || []).forEach((it) => {
        const name = String(it.name || "Dish").trim();
        dishCounts[name] = (dishCounts[name] || 0) + (Number(it.qty) || 1);
      });
    });
    const topDishes = Object.entries(dishCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
    const dishMax = Math.max(1, ...topDishes.map((x) => x[1]));

    // Status breakdown
    const statuses = ["Pending", "Preparing", "Out for Delivery", "Completed"];
    const statusCounts = statuses.map((st) => [st, orders.filter((o) => (o.status || "Pending") === st).length]);
    const stMax = Math.max(1, ...statusCounts.map((x) => x[1]));

    // Availability summary
    const soldOutCount = data.tableDishes.filter((d) => d.available === false).length;

    contentEl.innerHTML = `
      <div class="stats-row">
        <div class="stat-card"><small>Today's Revenue</small><strong>₹${todayRev.toLocaleString("en-IN")}</strong></div>
        <div class="stat-card"><small>Today's Orders</small><strong>${todayOrders.length}</strong></div>
        <div class="stat-card ${awaitingUpi > 0 ? "is-alert" : ""}"><small>UPI Awaiting Verify</small><strong>${awaitingUpi}</strong></div>
        <div class="stat-card"><small>Repeat Customers</small><strong>${repeatCusts} / ${uniqueCusts}</strong></div>
      </div>
      <div class="stats-row">
        <div class="stat-card"><small>Total Revenue</small><strong>₹${totalRev.toLocaleString("en-IN")}</strong></div>
        <div class="stat-card"><small>Avg Order Value</small><strong>₹${avgOrder.toLocaleString("en-IN")}</strong></div>
        <div class="stat-card"><small>New Customers</small><strong>${Math.max(0, uniqueCusts - repeatCusts)}</strong></div>
        <div class="stat-card"><small>Completed Orders</small><strong>${completed} / ${orders.length}</strong></div>
      </div>

      <div class="analytics-grid">
        <div class="panel">
          <h3>Top Selling Dishes</h3>
          ${topDishes.length
            ? topDishes.map(([name, qty]) => `
              <div class="bar-row">
                <span class="bar-label" title="${esc(name)}">${esc(name)}</span>
                <div class="bar-track"><div class="bar-fill" style="width:${Math.round((qty / dishMax) * 100)}%"></div></div>
                <span class="bar-val">${qty} sold</span>
              </div>`).join("")
            : `<p style="color:var(--muted);font-size:13px;margin:0;">No dish sales recorded yet.</p>`}
        </div>

        <div class="panel">
          <h3>Payment Split (COD vs UPI)</h3>
          <div class="bar-row">
            <span class="bar-label">Cash on Delivery</span>
            <div class="bar-track"><div class="bar-fill" style="width:${Math.round((codRev / payMax) * 100)}%"></div></div>
            <span class="bar-val">₹${codRev.toLocaleString("en-IN")}</span>
          </div>
          <div class="bar-row">
            <span class="bar-label">UPI QR Pay</span>
            <div class="bar-track"><div class="bar-fill is-gold" style="width:${Math.round((upiRev / payMax) * 100)}%"></div></div>
            <span class="bar-val">₹${upiRev.toLocaleString("en-IN")}</span>
          </div>
          <p style="font-size:12px;color:var(--muted);margin:10px 0 0;">${codCount} COD orders · ${upiCount} UPI orders</p>
        </div>

        <div class="panel">
          <h3>Order Status Breakdown</h3>
          ${statusCounts.map(([st, cnt]) => `
            <div class="bar-row">
              <span class="bar-label">${esc(st)}</span>
              <div class="bar-track"><div class="bar-fill ${st === "Completed" ? "is-gold" : ""}" style="width:${Math.round((cnt / stMax) * 100)}%"></div></div>
              <span class="bar-val">${cnt}</span>
            </div>`).join("")}
        </div>

        <div class="panel">
          <h3>Menu Availability</h3>
          <div class="bar-row">
            <span class="bar-label">In Stock</span>
            <div class="bar-track"><div class="bar-fill" style="width:${Math.round(((data.tableDishes.length - soldOutCount) / Math.max(1, data.tableDishes.length)) * 100)}%"></div></div>
            <span class="bar-val">${data.tableDishes.length - soldOutCount}</span>
          </div>
          <div class="bar-row">
            <span class="bar-label">Sold Out</span>
            <div class="bar-track"><div class="bar-fill is-gold" style="width:${Math.round((soldOutCount / Math.max(1, data.tableDishes.length)) * 100)}%"></div></div>
            <span class="bar-val">${soldOutCount}</span>
          </div>
          <p style="font-size:12px;color:var(--muted);margin:10px 0 0;">Toggle dishes In Stock / Sold Out under <strong>Menu &amp; Combos → Dishes</strong>.</p>
        </div>

        <div class="panel" style="grid-column: 1 / -1;">
          <h3>7-Day Checkout Funnel</h3>
          <p style="font-size:12px;color:var(--muted);margin:0 0 12px;">Privacy-safe daily session counters (no personal data stored). Cart → Checkout: <strong>${fnPct(funnel.checkoutViews, funnel.cartAdds)}</strong> · Checkout → Order: <strong>${fnPct(funnel.ordersSubmitted, funnel.checkoutViews)}</strong></p>
          <div class="bar-row">
            <span class="bar-label">Added to Cart</span>
            <div class="bar-track"><div class="bar-fill" style="width:${Math.round((funnel.cartAdds / fnMax) * 100)}%"></div></div>
            <span class="bar-val">${funnel.cartAdds}</span>
          </div>
          <div class="bar-row">
            <span class="bar-label">Opened Checkout</span>
            <div class="bar-track"><div class="bar-fill is-gold" style="width:${Math.round((funnel.checkoutViews / fnMax) * 100)}%"></div></div>
            <span class="bar-val">${funnel.checkoutViews}</span>
          </div>
          <div class="bar-row">
            <span class="bar-label">Submitted Order</span>
            <div class="bar-track"><div class="bar-fill" style="width:${Math.round((funnel.ordersSubmitted / fnMax) * 100)}%"></div></div>
            <span class="bar-val">${funnel.ordersSubmitted}</span>
          </div>
        </div>
      </div>
    `;
  }

  // ---------- COUPONS / PROMO CODES ----------
  function renderCoupons() {
    if (!Array.isArray(data.coupons)) data.coupons = [];
    const list = data.coupons;
    contentEl.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <h3 style="margin:0;">Promo / Coupon Codes (${list.length})</h3>
          <button type="button" class="btn-add" id="add-coupon-btn">+ Add Coupon</button>
        </div>
        <p style="font-size:12.5px;color:var(--muted);margin:0 0 14px;">Coupons publish globally when you click <strong>Save Changes</strong>. Starter code <code>FIRST50</code> starts OFF until you toggle it Active.</p>
        ${list.length ? list.map((c, i) => `
          <details class="accordion-item" ${i === 0 ? "open" : ""}>
            <summary>
              <div class="sum-left">
                <div>
                  <div class="sum-title">${esc(c.code)} <span style="font-size:11px;font-weight:700;color:var(--muted);">· ${c.type === "percent" ? `${c.value}% off${c.maxDiscount ? ` (max ₹${c.maxDiscount})` : ""}` : `₹${c.value} off`} · Min ₹${c.minOrder || 0}${c.firstOrderOnly ? " · First Order" : ""}</span></div>
                  <div class="sum-meta">${c.expires ? `Expires: ${esc(c.expires)}` : "No expiry"}</div>
                </div>
              </div>
              <div class="sum-right">
                <button type="button" class="stock-toggle-btn ${c.active ? "is-in" : "is-out"}" data-cpn-toggle="${i}">${c.active ? "Active" : "OFF"}</button>
                <span>Edit ▾</span>
              </div>
            </summary>
            <div class="accordion-body">
              <div class="grid-3">
                <div class="field"><label>Code</label><input data-cpn="${i}" data-k="code" value="${esc(c.code)}" style="text-transform:uppercase;" /></div>
                <div class="field"><label>Type</label><select data-cpn-type="${i}"><option value="flat" ${c.type !== "percent" ? "selected" : ""}>Flat ₹ Off</option><option value="percent" ${c.type === "percent" ? "selected" : ""}>Percent % Off</option></select></div>
                <div class="field"><label>Value (₹ or %)</label><input type="number" data-cpn="${i}" data-k="value" value="${esc(c.value)}" /></div>
                <div class="field"><label>Max Discount ₹ (0 = no cap)</label><input type="number" data-cpn="${i}" data-k="maxDiscount" value="${esc(c.maxDiscount || 0)}" /></div>
                <div class="field"><label>Min Order ₹</label><input type="number" data-cpn="${i}" data-k="minOrder" value="${esc(c.minOrder || 0)}" /></div>
                <div class="field"><label>Expiry Date (optional)</label><input type="date" data-cpn="${i}" data-k="expires" value="${esc(c.expires || "")}" /></div>
              </div>
              <label style="display:inline-flex;align-items:center;gap:8px;font-size:12.5px;font-weight:600;margin:4px 0 12px;cursor:pointer;">
                <input type="checkbox" data-cpn-first="${i}" ${c.firstOrderOnly ? "checked" : ""} />
                <span>First Order Only (checks customer's order history)</span>
              </label>
              <div><button type="button" class="btn-danger" data-del-cpn="${i}">Delete Coupon</button></div>
            </div>
          </details>
        `).join("") : `<p style="color:var(--muted);font-size:13px;margin:0;">No coupons yet. Click <strong>+ Add Coupon</strong> to create one.</p>`}
      </div>
    `;

    document.getElementById("add-coupon-btn")?.addEventListener("click", () => {
      data.coupons.unshift({
        code: `SAVE${Math.floor(10 + Math.random() * 89)}`,
        type: "flat",
        value: 50,
        maxDiscount: 0,
        minOrder: 200,
        expires: "",
        firstOrderOnly: false,
        active: false,
      });
      setDirty(true);
      renderCoupons();
    });
    contentEl.querySelectorAll("[data-cpn-toggle]").forEach((b) => b.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const idx = Number(b.dataset.cpnToggle);
      data.coupons[idx].active = !data.coupons[idx].active;
      setDirty(true);
      renderCoupons();
    }));
    contentEl.querySelectorAll("[data-cpn-type]").forEach((sel) => sel.addEventListener("change", () => {
      data.coupons[Number(sel.dataset.cpnType)].type = sel.value;
      setDirty(true);
      renderCoupons();
    }));
    contentEl.querySelectorAll("[data-cpn-first]").forEach((chk) => chk.addEventListener("change", () => {
      data.coupons[Number(chk.dataset.cpnFirst)].firstOrderOnly = chk.checked;
      setDirty(true);
    }));
    contentEl.querySelectorAll("[data-del-cpn]").forEach((b) => b.addEventListener("click", () => {
      data.coupons.splice(Number(b.dataset.delCpn), 1);
      setDirty(true);
      renderCoupons();
    }));
    contentEl.querySelectorAll("[data-cpn]").forEach((el) => el.addEventListener("input", () => {
      const idx = Number(el.dataset.cpn);
      const k = el.dataset.k;
      data.coupons[idx][k] = k === "code"
        ? el.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "")
        : el.type === "number" ? (Number(el.value) || 0) : el.value;
      setDirty(true);
    }));
  }

  // ---------- ORDERS (FIRESTORE + LOCAL) ----------
  async function renderOrders(reuseCache = false) {
    if (!reuseCache || !cachedOrders.length) {
      cachedOrders = window.MK_DB?.fetchAllOrdersAdmin
        ? await window.MK_DB.fetchAllOrdersAdmin()
        : store.getOrders();
    }
    const orders = cachedOrders;
    document.getElementById("orders-badge").textContent = String(orders.length);
    const totalRev = orders.reduce((s, o) => s + (Number(o.total) || 0), 0);
    const pending = orders.filter((o) => o.status === "Pending").length;

    const statusClass = (st) => `st-${String(st || "Pending").toLowerCase().replace(/\s+/g, "-")}`;
    const payClass = (ps) => ps === "Paid" ? "pay-paid" : ps === "Awaiting Verification" ? "pay-await" : "pay-cod";

    const buildWaUrl = (o) => {
      const digits = String(o.phone || "").replace(/\D/g, "");
      if (digits.length < 10) return "";
      const waPhone = digits.length === 10 ? `91${digits}` : digits;
      const itemsTxt = (o.items || []).map((it) => `${it.qty}x ${it.name}`).join(", ");
      const msg = [
        `Namaste ${o.customerName || ""}! Update from Mom's Kitchen`,
        `Order: ${o.ref} — Status: ${o.status || "Pending"}`,
        itemsTxt ? `Items: ${itemsTxt}` : "",
        `Total: ₹${Number(o.total || 0).toLocaleString("en-IN")} (${o.paymentMethod || "COD"} - ${o.paymentStatus || "COD Pending"})`,
        o.status === "Completed"
          ? "Hope you loved your meal! Leave a review anytime in My Profile → Order History."
          : "Order again anytime: https://moms-kitchen-one.vercel.app/",
      ].filter(Boolean).join("\n");
      return `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`;
    };

    const q = orderSearchQuery.trim().toLowerCase();
    const visible = orders
      .map((o, idx) => ({ o, idx }))
      .filter(({ o }) => {
        if (orderStatusFilter !== "all" && (o.status || "Pending") !== orderStatusFilter) return false;
        if (!q) return true;
        return (
          String(o.ref || "").toLowerCase().includes(q) ||
          String(o.customerName || "").toLowerCase().includes(q) ||
          String(o.phone || "").toLowerCase().includes(q) ||
          String(o.email || "").toLowerCase().includes(q)
        );
      });

    contentEl.innerHTML = `
      <div class="stats-row">
        <div class="stat-card"><small>Orders</small><strong>${orders.length}</strong></div>
        <div class="stat-card ${pending > 0 ? "is-alert" : ""}"><small>Pending</small><strong id="stat-pending-count">${pending}</strong></div>
        <div class="stat-card"><small>Dishes</small><strong>${data.tableDishes.length}</strong></div>
        <div class="stat-card"><small>Revenue</small><strong>₹${totalRev.toLocaleString("en-IN")}</strong></div>
      </div>
      <div class="panel">
        <div class="orders-toolbar">
          <div class="order-filter-pills" role="tablist" aria-label="Filter orders by status">
            ${["all", "Pending", "Preparing", "Out for Delivery", "Completed"]
              .map((st) => `<button type="button" class="of-pill ${orderStatusFilter === st ? "is-active" : ""}" data-of="${esc(st)}">${st === "all" ? `All (${orders.length})` : st}</button>`)
              .join("")}
          </div>
          <input type="search" class="orders-search" id="orders-search-input" placeholder="Search #MK-ref, name, or phone..." value="${esc(orderSearchQuery)}" />
        </div>
        ${!visible.length
          ? `<p style="color:var(--muted);font-size:13px;margin:8px 0 0;">${!orders.length ? "No orders yet. Orders confirmed by Google-signed-in customers appear here automatically." : "No orders match your filter/search."}</p>`
          : `<div class="orders-grid">${visible.map(({ o, idx: i }) => {
              const st = o.status || "Pending";
              const ps = o.paymentStatus || "COD Pending";
              const url = buildWaUrl(o);
              return `
              <article class="order-card ${statusClass(st)}">
                <div class="oc-top">
                  <div>
                    <span class="oc-ref">${esc(o.ref)}</span>
                    <span class="oc-meta">${esc(o.customerName)} · ${esc(o.phone || o.email || "")}</span>
                    <span class="oc-meta">${esc(o.date || "")} ${esc(o.time || "")}${o.fulfilment ? ` · ${esc(o.fulfilment)}` : ""}</span>
                  </div>
                  <strong class="oc-total">₹${Number(o.total || 0).toLocaleString("en-IN")}</strong>
                </div>
                <div class="oc-badges">
                  <span class="oc-pill ${statusClass(st)}">${esc(st)}</span>
                  <span class="oc-pill ${payClass(ps)}">${esc(o.paymentMethod || "COD")} · ${esc(ps)}</span>
                  ${o.couponCode ? `<span class="oc-pill st-completed">🏷 ${esc(o.couponCode)} (−₹${Number(o.discount || 0)})</span>` : ""}
                  ${o.upiRef ? `<span class="oc-pill pay-cod">UTR: ${esc(o.upiRef)}</span>` : ""}
                </div>
                <div class="oc-items">${(o.items || []).map((it) => `${it.qty}× ${esc(it.name)}`).join(", ") || "Custom Order"}${o.address ? `<br/><small style="color:var(--muted);">📍 ${esc(o.address)}</small>` : ""}${o.notes ? `<br/><small style="color:var(--muted);">📝 ${esc(o.notes)}</small>` : ""}</div>
                <div class="oc-controls">
                  <select data-order-idx="${i}" data-fid="${esc(o.firestoreId || "")}" aria-label="Order status">
                    ${["Pending", "Preparing", "Out for Delivery", "Completed"].map((opt) => `<option ${st === opt ? "selected" : ""}>${opt}</option>`).join("")}
                  </select>
                  <select data-pay-idx="${i}" data-fid="${esc(o.firestoreId || "")}" aria-label="Payment status">
                    ${["COD Pending", "Awaiting Verification", "Paid"].map((opt) => `<option ${ps === opt ? "selected" : ""}>${opt}</option>`).join("")}
                  </select>
                  ${url ? `<a data-wa-idx="${i}" href="${esc(url)}" target="_blank" rel="noopener noreferrer" class="oc-wa-btn">WhatsApp ↗</a>` : ""}
                </div>
              </article>`;
            }).join("")}</div>`}
      </div>`;

    contentEl.querySelectorAll("[data-of]").forEach((btn) => {
      btn.addEventListener("click", () => {
        orderStatusFilter = btn.dataset.of;
        renderOrders(true);
      });
    });

    const searchEl = document.getElementById("orders-search-input");
    if (searchEl) {
      searchEl.addEventListener("input", () => {
        orderSearchQuery = searchEl.value;
        const pos = searchEl.selectionStart;
        renderOrders(true);
        const next = document.getElementById("orders-search-input");
        if (next) { next.focus(); try { next.setSelectionRange(pos, pos); } catch {} }
      });
    }

    contentEl.querySelectorAll("[data-pay-idx]").forEach((sel) => {
      sel.addEventListener("change", async () => {
        const idx = Number(sel.dataset.payIdx);
        const fid = sel.dataset.fid;
        const prevStatus = orders[idx]?.paymentStatus;
        if (orders[idx]) orders[idx].paymentStatus = sel.value;
        renderOrders(true);
        if (fid && window.MK_DB?.updateOrderPaymentStatusInFirestore) {
          const ok = await window.MK_DB.updateOrderPaymentStatusInFirestore(fid, sel.value);
          if (ok) window.MK_DB?.logAdminAction?.({ action: "order.payment", target: orders[idx]?.ref || fid, detail: `${prevStatus || "—"} → ${sel.value}` });
        }
        const local = store.getOrders();
        const ref = orders[idx]?.ref;
        const hit = local.find((x) => x.ref === ref);
        if (hit) { hit.paymentStatus = sel.value; store.saveOrders(local); }
        toast(`Payment marked: ${sel.value}`);
      });
    });

    contentEl.querySelectorAll("[data-order-idx]").forEach((sel) => {
      sel.addEventListener("change", async () => {
        const idx = Number(sel.dataset.orderIdx);
        const fid = sel.dataset.fid;
        const prevSt = orders[idx]?.status;
        if (orders[idx]) orders[idx].status = sel.value;
        renderOrders(true);
        if (fid && window.MK_DB?.updateOrderStatusInFirestore) {
          const ok = await window.MK_DB.updateOrderStatusInFirestore(fid, sel.value);
          if (ok) window.MK_DB?.logAdminAction?.({ action: "order.status", target: orders[idx]?.ref || fid, detail: `${prevSt || "Pending"} → ${sel.value}` });
        }
        const local = store.getOrders();
        const ref = orders[idx]?.ref;
        const hit = local.find((x) => x.ref === ref);
        if (hit) { hit.status = sel.value; store.saveOrders(local); }
        toast(`Status updated to ${sel.value}`);
      });
    });
  }

  // ---------- QUICK BILL (MINI-POS FOR WALK-IN / PHONE ORDERS) ----------
  let posCart = {};
  let posSearch = "";
  let posPayMethod = "UPI";
  function renderQuickBill() {
    const filtered = data.tableDishes.filter((d) =>
      !posSearch || d.name.toLowerCase().includes(posSearch.toLowerCase()) || d.category.toLowerCase().includes(posSearch.toLowerCase())
    );
    const lines = Object.entries(posCart)
      .map(([id, qty]) => ({ dish: data.tableDishes.find((d) => d.id === id), qty }))
      .filter((x) => x.dish && x.qty > 0);
    const total = lines.reduce((s, x) => s + x.dish.price * x.qty, 0);
    const upiId = data.payment?.upiId || "9336501063@yescred";
    const payeeName = data.payment?.payeeName || "Tisha Chhabra";
    const upiParams = new URLSearchParams({ pa: upiId, pn: payeeName, cu: "INR", tn: "Moms Kitchen Counter Bill" });
    if (total > 0) upiParams.set("am", total.toFixed(2));
    const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=4&data=${encodeURIComponent(`upi://pay?${upiParams.toString()}`)}`;

    contentEl.innerHTML = `
      <div class="pos-layout">
        <div class="panel" style="margin:0;">
          <h3>Tap Dishes to Start Bill</h3>
          <input type="search" id="pos-search" placeholder="Search dish or category..." value="${esc(posSearch)}" style="width:100%;padding:9px 12px;border:1px solid var(--border);border-radius:10px;margin-bottom:12px;" />
          <div class="pos-dish-grid">
            ${filtered.map((d) => `
              <button type="button" data-pos-add="${esc(d.id)}" style="display:flex;align-items:center;gap:10px;padding:10px;border:1px solid var(--border);border-radius:12px;background:#fff;text-align:left;cursor:pointer;">
                <img src="${esc(d.img)}" alt="" style="width:42px;height:42px;border-radius:50%;object-fit:cover;flex-shrink:0;" />
                <div style="min-width:0;flex:1;">
                  <div style="font-size:12px;font-weight:800;color:var(--maroon);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(d.name)}</div>
                  <div style="font-size:12px;font-weight:700;color:#b80f2d;">₹${d.price}</div>
                </div>
                <span style="font-weight:900;font-size:18px;color:var(--maroon);">+</span>
              </button>`).join("")}
          </div>
        </div>

        <div class="panel pos-bill-panel">
          <h3>Current Bill</h3>
          ${!lines.length
            ? `<p style="font-size:13px;color:var(--muted);margin:8px 0 14px;">Tap any dish on the left to build a counter or phone bill.</p>`
            : `<div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px;">
                ${lines.map((l) => `
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:13px;padding-bottom:6px;border-bottom:1px dashed var(--border);">
                    <span style="font-weight:700;flex:1;">${esc(l.dish.name)}</span>
                    <div style="display:flex;align-items:center;gap:6px;">
                      <button type="button" data-pos-dec="${esc(l.dish.id)}" style="width:24px;height:24px;border-radius:50%;border:1px solid var(--border);background:#fff;cursor:pointer;">−</button>
                      <strong>${l.qty}</strong>
                      <button type="button" data-pos-add="${esc(l.dish.id)}" style="width:24px;height:24px;border-radius:50%;border:1px solid var(--border);background:#fff;cursor:pointer;">+</button>
                    </div>
                    <strong>₹${(l.dish.price * l.qty).toLocaleString("en-IN")}</strong>
                  </div>`).join("")}
              </div>`}

          <div style="display:flex;justify-content:space-between;align-items:center;font-size:20px;font-weight:900;color:#b80f2d;margin:10px 0 14px;">
            <span>TOTAL</span>
            <span>₹${total.toLocaleString("en-IN")}</span>
          </div>

          <div class="field"><label>Customer Name</label><input id="pos-name" type="text" placeholder="e.g. Amit" /></div>
          <div class="field"><label>WhatsApp Number</label><input id="pos-phone" type="tel" placeholder="+91 98765 43210" /></div>
          <div style="display:flex;gap:8px;margin:10px 0 12px;">
            <button type="button" data-pos-pay="UPI" class="${posPayMethod === "UPI" ? "btn-primary" : "btn-secondary"}" style="flex:1;">UPI QR</button>
            <button type="button" data-pos-pay="COD" class="${posPayMethod === "COD" ? "btn-primary" : "btn-secondary"}" style="flex:1;">Cash Paid</button>
          </div>
          ${posPayMethod === "UPI" && total > 0 ? `<div style="text-align:center;background:#fff;padding:10px;border-radius:12px;border:1px solid var(--border);margin-bottom:12px;"><img src="${esc(qrSrc)}" width="140" height="140" alt="UPI QR" /><div style="font-size:11px;font-weight:700;color:var(--muted);margin-top:4px;">${esc(upiId)}</div></div>` : ""}
          <button type="button" class="btn-primary" id="pos-save-send" style="width:100%;justify-content:center;">Save Sale &amp; Send WhatsApp Bill →</button>
        </div>
      </div>`;

    document.getElementById("pos-search").addEventListener("input", (e) => { posSearch = e.target.value; renderQuickBill(); });
    contentEl.querySelectorAll("[data-pos-add]").forEach((b) => b.addEventListener("click", () => {
      const id = b.dataset.posAdd;
      posCart[id] = (posCart[id] || 0) + 1;
      renderQuickBill();
    }));
    contentEl.querySelectorAll("[data-pos-dec]").forEach((b) => b.addEventListener("click", () => {
      const id = b.dataset.posDec;
      posCart[id] = Math.max(0, (posCart[id] || 0) - 1);
      if (!posCart[id]) delete posCart[id];
      renderQuickBill();
    }));
    contentEl.querySelectorAll("[data-pos-pay]").forEach((b) => b.addEventListener("click", () => {
      posPayMethod = b.dataset.posPay;
      renderQuickBill();
    }));
    document.getElementById("pos-save-send").addEventListener("click", async () => {
      if (!lines.length) { toast("Add at least one dish first."); return; }
      const cName = document.getElementById("pos-name").value.trim() || "Walk-in Customer";
      const cPhone = document.getElementById("pos-phone").value.trim();
      const digits = cPhone.replace(/\D/g, "");
      if (digits.length < 10) { toast("Enter a valid 10-digit WhatsApp number."); return; }
      const ref = `#MK-${Math.floor(1000 + Math.random() * 9000)}`;
      const adminUser = JSON.parse(localStorage.getItem(store.USER_KEY) || "null") || {};
      const orderRecord = {
        ref,
        createdAt: new Date().toISOString(),
        customerName: cName,
        email: adminUser.email || "",
        uid: adminUser.uid || "",
        phone: cPhone,
        date: "Counter",
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        servings: 1,
        fulfilment: "Counter / Walk-in",
        items: lines.map((l) => ({ name: l.dish.name, qty: l.qty, price: l.dish.price })),
        total,
        status: "Pending",
        paymentMethod: posPayMethod,
        paymentStatus: posPayMethod === "UPI" ? "Awaiting Verification" : "COD Pending",
      };
      store.addOrder(orderRecord);
      if (window.MK_DB?.createOrderInFirestore && orderRecord.uid) {
        const fid = await window.MK_DB.createOrderInFirestore(orderRecord);
        if (fid) {
          await window.MK_DB.updateOrderStatusInFirestore?.(fid, "Completed");
          await window.MK_DB.updateOrderPaymentStatusInFirestore?.(fid, "Paid");
        }
      }
      const waPhone = digits.length === 10 ? `91${digits}` : digits;
      const msg = [
        `Namaste ${cName}! Thank you for visiting Mom's Kitchen`,
        `Bill: ${ref}`,
        `Items: ${lines.map((l) => `${l.qty}x ${l.dish.name}`).join(", ")}`,
        `Total Paid: ₹${total.toLocaleString("en-IN")} (${posPayMethod === "UPI" ? "UPI" : "Cash"})`,
        `Next time, order from home in 2 taps: https://moms-kitchen-one.vercel.app/`,
      ].join("\n");
      posCart = {};
      toast(`Bill ${ref} saved!`);
      window.open(`https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
      renderQuickBill();
    });
  }

  // ---------- MENU: DISHES (COMPACT ACCORDION) ----------
  let menuFilter = "all";
  let menuSearch = "";
  function renderDishes() {
    const filtered = data.tableDishes.filter((d) =>
      (menuFilter === "all" || d.category === menuFilter) &&
      (!menuSearch || d.name.toLowerCase().includes(menuSearch.toLowerCase()))
    );
    contentEl.innerHTML = `
      <div class="toolbar">
        <input type="search" id="menu-search" placeholder="Search dishes..." value="${esc(menuSearch)}" />
        <select id="menu-cat-filter">
          <option value="all">All (${data.tableDishes.length})</option>
          ${data.tableCategories.map((c) => `<option value="${esc(c.id)}" ${menuFilter === c.id ? "selected" : ""}>${esc(c.label)}</option>`).join("")}
        </select>
        <button type="button" class="btn-add" id="add-dish-btn">+ Add Dish</button>
      </div>
      ${filtered.map((d) => {
        const i = data.tableDishes.indexOf(d);
        return `
        <details class="accordion-item">
          <summary>
            <div class="sum-left">
              <img class="sum-thumb" src="${esc(d.img)}" alt="" />
              <div><div class="sum-title">${esc(d.name)}</div><div class="sum-meta">${esc(d.category)} · ${esc(d.desc)}</div></div>
            </div>
            <div class="sum-right">
              <button type="button" class="stock-toggle-btn ${d.available === false ? "is-out" : "is-in"}" data-toggle-stock="${i}">${d.available === false ? "Sold Out" : "In Stock"}</button>
              <span>₹${d.price}</span><span>Edit ▾</span>
            </div>
          </summary>
          <div class="accordion-body">
            <div class="grid-3">
              <div class="field"><label>Name</label><input data-dish="${i}" data-k="name" value="${esc(d.name)}" /></div>
              <div class="field"><label>Category</label><select data-dish="${i}" data-k="category">${data.tableCategories.map((c) => `<option value="${esc(c.id)}" ${d.category === c.id ? "selected" : ""}>${esc(c.label)}</option>`).join("")}</select></div>
              <div class="field"><label>Price (₹)</label><input type="number" data-dish="${i}" data-k="price" value="${esc(d.price)}" /></div>
            </div>
            <div class="field"><label>Description</label><input data-dish="${i}" data-k="desc" value="${esc(d.desc)}" /></div>
            ${imgField(d.img, `data-dish="${i}" data-k="img"`)}
            <button type="button" class="btn-danger" data-del-dish="${i}">Delete Dish</button>
          </div>
        </details>`;
      }).join("")}`;

    document.getElementById("menu-search").addEventListener("input", (e) => { menuSearch = e.target.value; renderDishes(); });
    document.getElementById("menu-cat-filter").addEventListener("change", (e) => { menuFilter = e.target.value; renderDishes(); });
    document.getElementById("add-dish-btn").addEventListener("click", () => {
      data.tableDishes.unshift({ id: `dish-${Date.now()}`, category: menuFilter !== "all" ? menuFilter : data.tableCategories[0]?.id || "sabzis", name: "NEW DISH", price: 150, veg: true, desc: "Fresh homestyle dish.", img: "assets/images/veg-thali.jpg" });
      setDirty(true);
      renderDishes();
    });
    contentEl.querySelectorAll("[data-toggle-stock]").forEach((b) => b.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const idx = Number(b.dataset.toggleStock);
      data.tableDishes[idx].available = data.tableDishes[idx].available === false ? true : false;
      setDirty(true);
      renderDishes();
      toast(`${data.tableDishes[idx].name} marked ${data.tableDishes[idx].available ? "In Stock" : "Sold Out"} — click Save Changes`);
    }));
    contentEl.querySelectorAll("[data-del-dish]").forEach((b) => b.addEventListener("click", () => { data.tableDishes.splice(Number(b.dataset.delDish), 1); setDirty(true); renderDishes(); }));
    bindFields("dish", data.tableDishes);
    bindUploads();
  }

  // ---------- MENU: CATEGORIES ----------
  function renderCategories() {
    contentEl.innerHTML = `
      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <h3 style="margin:0;">Categories (${data.tableCategories.length})</h3>
          <button type="button" class="btn-add" id="add-cat-btn">+ Add Category</button>
        </div>
        <div class="grid-3">
          ${data.tableCategories.map((c, i) => `
            <div style="display:flex;gap:6px;align-items:center;">
              <input type="text" data-cat-lbl="${i}" value="${esc(c.label)}" style="flex:1;padding:8px 10px;border:1px solid var(--border);border-radius:8px;font-size:12.5px;" />
              <button type="button" class="btn-danger" data-del-cat="${i}">×</button>
            </div>`).join("")}
        </div>
      </div>`;
    document.getElementById("add-cat-btn").addEventListener("click", () => {
      const label = prompt("New category name:");
      if (!label) return;
      data.tableCategories.push({ id: label.toLowerCase().replace(/[^a-z0-9]+/g, "-") || `cat-${Date.now()}`, label: label.toUpperCase() });
      renderCategories();
    });
    contentEl.querySelectorAll("[data-cat-lbl]").forEach((inp) => inp.addEventListener("input", () => { data.tableCategories[Number(inp.dataset.catLbl)].label = inp.value; }));
    contentEl.querySelectorAll("[data-del-cat]").forEach((btn) => btn.addEventListener("click", () => { data.tableCategories.splice(Number(btn.dataset.delCat), 1); renderCategories(); }));
  }

  // ---------- HOMEPAGE: HERO TABLE ----------
  function renderHero() {
    contentEl.innerHTML = data.signatureDishes.map((d, i) => `
      <details class="accordion-item">
        <summary>
          <div class="sum-left">
            <img class="sum-thumb" src="${esc(d.img)}" alt="" />
            <div><div class="sum-title">${esc(d.index)} · ${esc(d.name)}</div><div class="sum-meta">${esc(d.category)} · ${esc(d.flavour)}</div></div>
          </div>
          <div class="sum-right"><span>₹${d.price}</span><span>Edit ▾</span></div>
        </summary>
        <div class="accordion-body">
          <div class="grid-3">
            <div class="field"><label>Name</label><input data-hero="${i}" data-k="name" value="${esc(d.name)}" /></div>
            <div class="field"><label>Category</label><input data-hero="${i}" data-k="category" value="${esc(d.category)}" /></div>
            <div class="field"><label>Price (₹)</label><input type="number" data-hero="${i}" data-k="price" value="${esc(d.price)}" /></div>
          </div>
          <div class="field"><label>Description</label><input data-hero="${i}" data-k="desc" value="${esc(d.desc)}" /></div>
          ${imgField(d.img, `data-hero="${i}" data-k="img"`)}
          <div class="grid-3">
            <div class="field"><label>Flavour</label><input data-hero="${i}" data-k="flavour" value="${esc(d.flavour)}" /></div>
            <div class="field"><label>Ring Color</label><input data-hero="${i}" data-k="ringColor" value="${esc(d.ringColor)}" /></div>
            <div class="field"><label>Best With</label><input data-hero="${i}" data-k="pairing" value="${esc(d.pairing)}" /></div>
          </div>
          <div class="field"><label>Ingredients (comma separated)</label><input data-hero-ing="${i}" value="${esc((d.ingredients || []).join(", "))}" /></div>
          <div class="grid-5">
            ${["heat", "umami", "sweet", "tang", "smoke"].map((m) => `<div class="field"><label>${m}</label><input type="number" min="0" max="5" data-hero-m="${i}:${m}" value="${d.meters?.[m] ?? 0}" /></div>`).join("")}
          </div>
        </div>
      </details>`).join("");
    bindFields("hero", data.signatureDishes);
    contentEl.querySelectorAll("[data-hero-ing]").forEach((inp) => inp.addEventListener("input", () => { data.signatureDishes[Number(inp.dataset.heroIng)].ingredients = inp.value.split(",").map((s) => s.trim()).filter(Boolean); }));
    contentEl.querySelectorAll("[data-hero-m]").forEach((inp) => inp.addEventListener("input", () => { const [i, m] = inp.dataset.heroM.split(":"); data.signatureDishes[Number(i)].meters[m] = Math.max(0, Math.min(5, Number(inp.value) || 0)); }));
    bindUploads();
  }

  // ---------- MENU BOOK ----------
  function renderBook() {
    contentEl.innerHTML = data.menuChapters.map((ch, ci) => `
      <details class="accordion-item">
        <summary>
          <div class="sum-left">
            ${ch.photo ? `<img class="sum-thumb" src="${esc(ch.photo)}" alt="" />` : ""}
            <div><div class="sum-title">${esc(ch.chip)} — ${esc(ch.title)}</div><div class="sum-meta">${ch.items ? `${ch.items.length} items` : "Cover page"}</div></div>
          </div>
          <div class="sum-right"><span>Edit ▾</span></div>
        </summary>
        <div class="accordion-body">
          <div class="grid-3">
            <div class="field"><label>Chip</label><input data-ch="${ci}" data-k="chip" value="${esc(ch.chip)}" /></div>
            <div class="field"><label>Title</label><input data-ch="${ci}" data-k="title" value="${esc(ch.title)}" /></div>
            <div class="field"><label>Tagline</label><input data-ch="${ci}" data-k="${ch.tagline !== undefined ? "tagline" : "subtitle"}" value="${esc(ch.tagline || ch.subtitle || "")}" /></div>
          </div>
          ${ch.photo !== undefined ? imgField(ch.photo, `data-ch="${ci}" data-k="photo"`) : ""}
          ${ch.items ? ch.items.map((it, ii) => `
            <div class="grid-3" style="margin-top:6px;">
              <input data-bk="${ci}:${ii}:name" value="${esc(it.name)}" placeholder="Item" style="padding:7px 9px;border:1px solid var(--border);border-radius:8px;font-size:12px;" />
              <input data-bk="${ci}:${ii}:desc" value="${esc(it.desc)}" placeholder="Description" style="padding:7px 9px;border:1px solid var(--border);border-radius:8px;font-size:12px;" />
              <input data-bk="${ci}:${ii}:price" value="${esc(it.price)}" placeholder="₹120" style="padding:7px 9px;border:1px solid var(--border);border-radius:8px;font-size:12px;" />
            </div>`).join("") : ""}
        </div>
      </details>`).join("");
    bindFields("ch", data.menuChapters);
    contentEl.querySelectorAll("[data-bk]").forEach((inp) => inp.addEventListener("input", () => { const [ci, ii, k] = inp.dataset.bk.split(":"); data.menuChapters[Number(ci)].items[Number(ii)][k] = inp.value; }));
    bindUploads();
  }

  // ---------- SETTINGS: BRAND & HOURS (COMPACT TABLE) ----------
  function renderBrand() {
    const b = data.brand;
    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    contentEl.innerHTML = `
      <div class="panel">
        <h3>Brand</h3>
        <div class="grid-3">
          <div class="field"><label>Name</label><input id="b-name" value="${esc(b.name)}" /></div>
          <div class="field"><label>Short Name</label><input id="b-short" value="${esc(b.shortName)}" /></div>
          <div class="field"><label>Currency</label><input id="b-curr" value="${esc(b.currency)}" /></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>Tagline</label><input id="b-tag" value="${esc(b.tagline)}" /></div>
          <div class="field"><label>Website</label><input id="b-web" value="${esc(b.website)}" /></div>
        </div>
      </div>

      <div class="panel">
        <h3>Opening Hours</h3>
        <table class="data-table">
          <thead><tr><th>Day</th><th>Open</th><th>Close</th></tr></thead>
          <tbody>
            ${days.map((d, i) => {
              const h = data.hours[i];
              return `<tr><td><strong>${d}</strong></td>
                <td><input type="text" placeholder="Closed" data-ho="${i}" value="${h ? esc(h.open) : ""}" style="padding:6px 8px;border:1px solid var(--border);border-radius:7px;width:110px;" /></td>
                <td><input type="text" placeholder="Closed" data-hc="${i}" value="${h ? esc(h.close) : ""}" style="padding:6px 8px;border:1px solid var(--border);border-radius:7px;width:110px;" /></td></tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>

      <div class="panel">
        <h3>Payment &amp; UPI QR</h3>
        <div class="grid-2">
          <div class="field"><label>UPI ID (e.g. name@okaxis / name@ybl)</label><input id="p-upi-id" value="${esc(data.payment?.upiId || "")}" placeholder="yourname@okaxis" /></div>
          <div class="field"><label>Payee Display Name</label><input id="p-upi-name" value="${esc(data.payment?.payeeName || b.name)}" /></div>
        </div>
        <div class="field"><label>UPI Instruction Note</label><input id="p-upi-note" value="${esc(data.payment?.note || "")}" /></div>
        <div style="display:flex;gap:18px;flex-wrap:wrap;font-size:13px;font-weight:600;">
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" id="p-cod" ${data.payment?.codEnabled !== false ? "checked" : ""} /> Enable Cash on Delivery</label>
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" id="p-upi" ${data.payment?.upiEnabled !== false ? "checked" : ""} /> Enable UPI QR Pay</label>
        </div>
      </div>

      <div class="panel">
        <h3>Ticker Messages (one per line)</h3>
        <div class="field" style="margin:0;"><textarea id="b-tickers" rows="4">${esc(data.tickerItems.join("\n"))}</textarea></div>
      </div>`;

    data.payment = data.payment || { codEnabled: true, upiEnabled: true, upiId: "", payeeName: b.name, note: "" };
    ["p-upi-id", "p-upi-name", "p-upi-note"].forEach((id) => {
      document.getElementById(id).addEventListener("input", () => {
        data.payment.upiId = document.getElementById("p-upi-id").value.trim();
        data.payment.payeeName = document.getElementById("p-upi-name").value.trim();
        data.payment.note = document.getElementById("p-upi-note").value.trim();
      });
    });
    document.getElementById("p-cod").addEventListener("change", (e) => (data.payment.codEnabled = e.target.checked));
    document.getElementById("p-upi").addEventListener("change", (e) => (data.payment.upiEnabled = e.target.checked));

    ["b-name", "b-short", "b-curr", "b-tag", "b-web"].forEach((id) => {
      document.getElementById(id).addEventListener("input", () => {
        data.brand.name = document.getElementById("b-name").value;
        data.brand.shortName = document.getElementById("b-short").value;
        data.brand.currency = document.getElementById("b-curr").value;
        data.brand.tagline = document.getElementById("b-tag").value;
        data.brand.website = document.getElementById("b-web").value;
      });
    });
    document.getElementById("b-tickers").addEventListener("input", (e) => {
      data.tickerItems = e.target.value.split("\n").map((s) => s.trim()).filter(Boolean);
    });
    days.forEach((d, i) => {
      const sync = () => {
        const o = contentEl.querySelector(`[data-ho="${i}"]`).value.trim();
        const c = contentEl.querySelector(`[data-hc="${i}"]`).value.trim();
        data.hours[i] = o && c ? { open: o, close: c, label: d } : null;
      };
      contentEl.querySelector(`[data-ho="${i}"]`).addEventListener("input", sync);
      contentEl.querySelector(`[data-hc="${i}"]`).addEventListener("input", sync);
    });
  }

  // ---------- SETTINGS: FIREBASE & BACKUP ----------
  function renderFirebaseSettings() {
    const cfg = store.getFirebaseConfig();
    contentEl.innerHTML = `
      <div class="panel">
        <h3>Firebase Config</h3>
        <div class="grid-2">
          <div class="field"><label>apiKey</label><input id="fb-apiKey" value="${esc(cfg.apiKey)}" /></div>
          <div class="field"><label>authDomain</label><input id="fb-authDomain" value="${esc(cfg.authDomain)}" /></div>
          <div class="field"><label>projectId</label><input id="fb-projectId" value="${esc(cfg.projectId)}" /></div>
          <div class="field"><label>storageBucket</label><input id="fb-storageBucket" value="${esc(cfg.storageBucket)}" /></div>
          <div class="field"><label>messagingSenderId</label><input id="fb-messagingSenderId" value="${esc(cfg.messagingSenderId)}" /></div>
          <div class="field"><label>appId</label><input id="fb-appId" value="${esc(cfg.appId)}" /></div>
        </div>
        <button type="button" class="btn-primary" id="save-fb-btn">Save Firebase Config</button>
      </div>
      <div class="panel">
        <h3>Backup &amp; Reset</h3>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <label class="btn-secondary" style="cursor:pointer;">Import JSON<input type="file" accept="application/json" id="import-json-input" hidden /></label>
          <button type="button" class="btn-danger" id="reset-defaults-btn">Reset to Default Menu</button>
        </div>
      </div>`;
    document.getElementById("save-fb-btn").addEventListener("click", () => {
      store.saveFirebaseConfig({
        apiKey: document.getElementById("fb-apiKey").value.trim(),
        authDomain: document.getElementById("fb-authDomain").value.trim(),
        projectId: document.getElementById("fb-projectId").value.trim(),
        storageBucket: document.getElementById("fb-storageBucket").value.trim(),
        messagingSenderId: document.getElementById("fb-messagingSenderId").value.trim(),
        appId: document.getElementById("fb-appId").value.trim(),
      });
      toast("Firebase config saved!");
    });
    document.getElementById("import-json-input").addEventListener("change", (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      if (f.size > 2 * 1024 * 1024) { toast("JSON file too large (max 2 MB)"); return; }
      const r = new FileReader();
      r.onload = () => {
        try {
          const parsed = JSON.parse(r.result);
          if (!parsed || typeof parsed !== "object" || !parsed.brand || !Array.isArray(parsed.tableDishes)) {
            toast("Invalid backup format");
            return;
          }
          data = parsed;
          store.saveData(data);
          toast("JSON imported!");
        } catch {
          toast("Invalid JSON");
        }
      };
      r.readAsText(f);
    });
    const resetBtn = document.getElementById("reset-defaults-btn");
    if (resetBtn) {
      const defLabel = resetBtn.textContent;
      resetBtn.classList.add("hold-btn");
      resetBtn.title = "Press and hold to confirm";
      resetBtn.setAttribute("aria-label", "Reset to Default Menu — press and hold to confirm");
      let holdTimer = null;
      const cancel = () => {
        clearTimeout(holdTimer);
        holdTimer = null;
        resetBtn.classList.remove("is-holding");
        resetBtn.textContent = defLabel;
      };
      const start = () => {
        if (holdTimer) return;
        resetBtn.classList.add("is-holding");
        resetBtn.textContent = "Keep holding...";
        holdTimer = setTimeout(async () => {
          cancel();
          store.resetData();
          if (window.MK_DB?.resetSiteConfigInFirestore) {
            await window.MK_DB.resetSiteConfigInFirestore();
          }
          data = store.getDefaults();
          render();
          toast("Reset complete globally");
        }, 900);
      };
      resetBtn.addEventListener("pointerdown", start);
      ["pointerup", "pointerleave", "pointercancel", "blur"].forEach((ev) => resetBtn.addEventListener(ev, cancel));
      resetBtn.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && !e.repeat) { e.preventDefault(); start(); } });
      resetBtn.addEventListener("keyup", (e) => { if (e.key === "Enter" || e.key === " ") cancel(); });
    }
  }

  // ---------- GENERIC COMPACT ACCORDION ----------
  function renderSimpleAccordion(prefix, arr, fields, factory) {
    contentEl.innerHTML = `
      ${factory ? `<div class="toolbar"><button type="button" class="btn-add" id="add-${prefix}-btn">+ Add New</button></div>` : ""}
      ${arr.map((item, i) => `
        <details class="accordion-item">
          <summary>
            <div class="sum-left">
              ${item.img ? `<img class="sum-thumb" src="${esc(item.img)}" alt="" />` : ""}
              <div><div class="sum-title">${esc(item.title || item.label || `#${i + 1}`)}</div><div class="sum-meta">${esc(item.sub || item.desc || item.when || "")}</div></div>
            </div>
            <div class="sum-right">${item.price !== undefined ? `<span>₹${item.price}</span>` : ""}<span>Edit ▾</span></div>
          </summary>
          <div class="accordion-body">
            <div class="grid-3">
              ${fields.map(([k, lbl, t]) => `<div class="field"><label>${lbl}</label><input type="${t || "text"}" data-${prefix}="${i}" data-k="${k}" value="${esc(item[k])}" /></div>`).join("")}
            </div>
            ${item.img !== undefined ? imgField(item.img, `data-${prefix}="${i}" data-k="img"`) : ""}
            ${factory ? `<button type="button" class="btn-danger" data-del-${prefix}="${i}">Delete</button>` : ""}
          </div>
        </details>`).join("")}`;
    if (factory) {
      document.getElementById(`add-${prefix}-btn`)?.addEventListener("click", () => { arr.unshift(factory()); render(); });
      contentEl.querySelectorAll(`[data-del-${prefix}]`).forEach((b) => b.addEventListener("click", () => { arr.splice(Number(b.getAttribute(`data-del-${prefix}`)), 1); render(); }));
    }
    bindFields(prefix, arr);
    bindUploads();
  }

  function bindFields(prefix, arr) {
    contentEl.querySelectorAll(`[data-${prefix}]`).forEach((el) => {
      el.addEventListener("input", () => {
        const i = Number(el.getAttribute(`data-${prefix}`));
        const k = el.dataset.k;
        arr[i][k] = el.type === "number" ? Number(el.value) || 0 : el.value;
        setDirty(true);
        if (k === "img") {
          const prev = el.closest(".img-row")?.querySelector(".img-prev");
          if (prev) prev.src = el.value;
        }
      });
    });
  }

  function bindUploads() {
    contentEl.querySelectorAll("[data-upload-for]").forEach((fileInp) => {
      fileInp.addEventListener("change", () => {
        const f = fileInp.files?.[0];
        if (!f) return;
        const row = fileInp.closest(".img-row");
        readImageAsDataUrl(f, (url) => {
          const txt = row?.querySelector('input[type="text"]');
          const prev = row?.querySelector(".img-prev");
          if (txt) { txt.value = url; txt.dispatchEvent(new Event("input", { bubbles: true })); }
          if (prev) prev.src = url;
          toast("Photo uploaded — click Save Changes");
        });
      });
    });
  }

  document.querySelectorAll("#admin-nav .nav-item").forEach((b) => b.addEventListener("click", () => switchTab(b.dataset.tab)));
  document.getElementById("save-all-btn").addEventListener("click", saveAll);
  document.getElementById("export-json-btn").addEventListener("click", () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    a.download = "moms-kitchen-data.json";
    a.click();
  });

  const [initTab, initSub] = (location.hash || "#orders").replace("#", "").split(":");
  switchTab(initTab || "orders", initSub || "");

  // Pull latest global Firestore config & pending reviews count when Admin Studio opens
  (async () => {
    for (let attempt = 0; attempt < 15 && !window.MK_DB?.loadSiteConfigFromFirestore; attempt++) {
      await new Promise((r) => setTimeout(r, 120));
    }
    if (!window.MK_DB?.loadSiteConfigFromFirestore) return;
    const [remote, allRevs] = await Promise.all([
      window.MK_DB.loadSiteConfigFromFirestore(),
      window.MK_DB.fetchAllReviewsAdmin ? window.MK_DB.fetchAllReviewsAdmin() : Promise.resolve([]),
    ]);
    const revBadge = document.getElementById("reviews-badge");
    if (revBadge && Array.isArray(allRevs)) {
      revBadge.textContent = String(allRevs.filter((r) => r.status === "pending").length);
    }
    if (remote?.data) {
      data = remote.data;
      store.saveData(data);
      if (remote.version) localStorage.setItem("mk_site_data_ver", remote.version);
      render();
    }
  })();
})();
