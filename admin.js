(() => {
  const store = window.MK_STORE;
  let data = store.getData();
  let activeTab = (location.hash || "#orders").replace("#", "") || "orders";

  const contentEl = document.getElementById("admin-content");
  const pageTitleEl = document.getElementById("page-title");
  const pageSubEl = document.getElementById("page-sub");
  const toastEl = document.getElementById("admin-toast");

  const tabMeta = {
    orders: ["Orders", "Incoming orders placed by Google-authenticated customers."],
    brand: ["Brand & Hours", "Edit kitchen name, tagline, marquee ticker, and daily opening hours."],
    hero: ["Hero Dishes (8)", "Customize names, ingredients, taste meters, rings, themes, and images."],
    menu: ["Categories & Menu", "Add, edit, or delete categories and every dish in Set Your Own Table."],
    combos: ["Meal Combos", "Customize combo cards, included items, discounts, and images."],
    journey: ["Journey Steps", "Edit the 6 scroll-linked steps in 'From the spice jar to your table.'"],
    offers: ["Offers Slider", "Edit promotional slider cards and badges."],
    strips: ["Kitchen Strips", "Customize the 9 expanding strips in Inside Mom's Cloud Kitchen."],
    book: ["3D Menu Book", "Edit every chapter and dish row inside Open the Book."],
    specials: ["Daily Specials", "Customize the auto-scrolling daily specials strip."],
    settings: ["Firebase & Backup", "Configure Google Sign-In keys, export/import JSON, or reset defaults."],
  };

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => (toastEl.hidden = true), 2600);
  }

  function esc(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function saveAll() {
    store.saveData(data);
    toast("Saved! Refresh the live site to see your changes.");
  }

  function readImageAsDataUrl(file, cb) {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 640;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        cb(c.toDataURL("image/jpeg", 0.86));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function imageInputHtml(label, value, keyAttr) {
    return `
      <div class="field">
        <label>${label}</label>
        <div class="img-field-row">
          <img class="img-preview" src="${esc(value)}" alt="" />
          <input type="text" value="${esc(value)}" ${keyAttr} style="flex:1" placeholder="assets/images/..." />
          <label class="btn-secondary" style="margin:0;cursor:pointer;white-space:nowrap;">
            Upload
            <input type="file" accept="image/*" hidden data-upload-for="${esc(keyAttr)}" />
          </label>
        </div>
      </div>
    `;
  }

  function updateOrderBadge() {
    const badge = document.getElementById("orders-badge");
    if (badge) badge.textContent = String(store.getOrders().length);
  }

  function switchTab(tab) {
    activeTab = tabMeta[tab] ? tab : "orders";
    location.hash = activeTab;
    document.querySelectorAll("#admin-nav .nav-item").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.tab === activeTab);
    });
    const [t, s] = tabMeta[activeTab];
    pageTitleEl.textContent = t;
    pageSubEl.textContent = s;
    render();
  }

  function render() {
    updateOrderBadge();
    if (activeTab === "orders") return renderOrders();
    if (activeTab === "brand") return renderBrand();
    if (activeTab === "hero") return renderHero();
    if (activeTab === "menu") return renderMenu();
    if (activeTab === "combos") return renderCombos();
    if (activeTab === "journey") return renderJourney();
    if (activeTab === "offers") return renderOffers();
    if (activeTab === "strips") return renderStrips();
    if (activeTab === "book") return renderBook();
    if (activeTab === "specials") return renderSpecials();
    if (activeTab === "settings") return renderSettings();
  }

  // ---------- 1. ORDERS ----------
  function renderOrders() {
    const orders = store.getOrders();
    const totalRev = orders.reduce((s, o) => s + (Number(o.total) || 0), 0);
    const pending = orders.filter((o) => o.status === "Pending").length;
    contentEl.innerHTML = `
      <div class="stats-row">
        <div class="stat-card"><small>Total Orders</small><strong>${orders.length}</strong></div>
        <div class="stat-card"><small>Pending</small><strong>${pending}</strong></div>
        <div class="stat-card"><small>Menu Items</small><strong>${data.tableDishes.length}</strong></div>
        <div class="stat-card"><small>Revenue</small><strong>₹${totalRev.toLocaleString("en-IN")}</strong></div>
      </div>
      <div class="editor-card">
        <div class="editor-card-head">
          <h3>Recent Orders</h3>
          ${orders.length ? `<button type="button" class="btn-danger" id="clear-orders-btn">Clear Orders</button>` : ""}
        </div>
        ${
          !orders.length
            ? `<p style="color:var(--muted);font-size:13px;">No orders yet. Once customers sign in with Google and confirm an order, it will appear here.</p>`
            : `<div style="overflow-x:auto"><table class="data-table">
                <thead><tr><th>Ref</th><th>Customer (Google)</th><th>Items</th><th>Fulfilment</th><th>Total</th><th>Status</th></tr></thead>
                <tbody>
                  ${orders
                    .map(
                      (o, i) => `
                    <tr>
                      <td><strong>${esc(o.ref)}</strong></td>
                      <td>${esc(o.customerName)}<br/><small style="color:var(--muted)">${esc(o.email)} · ${esc(o.phone)}</small></td>
                      <td>${(o.items || []).map((it) => `${it.qty}× ${esc(it.name)}`).join(", ") || "—"}</td>
                      <td>${esc(o.fulfilment)}<br/><small style="color:var(--muted)">${esc(o.date)} ${esc(o.time)}</small></td>
                      <td><strong>₹${Number(o.total || 0).toLocaleString("en-IN")}</strong></td>
                      <td>
                        <select data-order-status="${i}">
                          ${["Pending", "Preparing", "Out for Delivery", "Completed"]
                            .map((st) => `<option ${o.status === st ? "selected" : ""}>${st}</option>`)
                            .join("")}
                        </select>
                      </td>
                    </tr>`
                    )
                    .join("")}
                </tbody>
              </table></div>`
        }
      </div>
    `;
    contentEl.querySelectorAll("[data-order-status]").forEach((sel) => {
      sel.addEventListener("change", () => {
        const list = store.getOrders();
        list[Number(sel.dataset.orderStatus)].status = sel.value;
        store.saveOrders(list);
        toast("Order status updated");
      });
    });
    document.getElementById("clear-orders-btn")?.addEventListener("click", () => {
      if (confirm("Delete all stored orders?")) {
        store.saveOrders([]);
        render();
      }
    });
  }

  // ---------- 2. BRAND & HOURS ----------
  function renderBrand() {
    const b = data.brand;
    const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    contentEl.innerHTML = `
      <div class="editor-card">
        <h3>Brand Identity</h3>
        <div class="grid-3">
          <div class="field"><label>Brand Name</label><input id="b-name" value="${esc(b.name)}" /></div>
          <div class="field"><label>Short Name</label><input id="b-short" value="${esc(b.shortName)}" /></div>
          <div class="field"><label>Currency</label><input id="b-curr" value="${esc(b.currency)}" /></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>Tagline</label><input id="b-tag" value="${esc(b.tagline)}" /></div>
          <div class="field"><label>Website</label><input id="b-web" value="${esc(b.website)}" /></div>
        </div>
      </div>

      <div class="editor-card">
        <h3>Bottom Ticker Messages (one per line)</h3>
        <div class="field"><textarea id="b-tickers" rows="5">${esc(data.tickerItems.join("\n"))}</textarea></div>
      </div>

      <div class="editor-card">
        <h3>Opening Hours</h3>
        <div class="grid-2">
          ${dayNames
            .map((dn, i) => {
              const h = data.hours[i];
              return `<div class="field"><label>${dn} (blank = Closed)</label>
                <div style="display:flex;gap:8px;">
                  <input type="text" placeholder="08:30" data-hr-open="${i}" value="${h ? esc(h.open) : ""}" />
                  <input type="text" placeholder="22:30" data-hr-close="${i}" value="${h ? esc(h.close) : ""}" />
                </div>
              </div>`;
            })
            .join("")}
        </div>
      </div>
    `;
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
    contentEl.querySelectorAll("[data-hr-open]").forEach((inp) => {
      const i = Number(inp.dataset.hrOpen);
      const sync = () => {
        const o = contentEl.querySelector(`[data-hr-open="${i}"]`).value.trim();
        const c = contentEl.querySelector(`[data-hr-close="${i}"]`).value.trim();
        data.hours[i] = o && c ? { open: o, close: c, label: dayNames[i] } : null;
      };
      inp.addEventListener("input", sync);
      contentEl.querySelector(`[data-hr-close="${i}"]`).addEventListener("input", sync);
    });
  }

  // ---------- 3. HERO DISHES ----------
  function renderHero() {
    contentEl.innerHTML = data.signatureDishes
      .map(
        (d, i) => `
      <div class="editor-card">
        <div class="editor-card-head">
          <h3>${esc(d.index)} · ${esc(d.name)}</h3>
          <span style="font-size:12px;color:var(--muted)">Hero Plate #${i + 1}</span>
        </div>
        <div class="grid-3">
          <div class="field"><label>Name</label><input data-hero="${i}" data-k="name" value="${esc(d.name)}" /></div>
          <div class="field"><label>Category</label><input data-hero="${i}" data-k="category" value="${esc(d.category)}" /></div>
          <div class="field"><label>Price (₹)</label><input type="number" data-hero="${i}" data-k="price" value="${esc(d.price)}" /></div>
        </div>
        <div class="field"><label>Description</label><input data-hero="${i}" data-k="desc" value="${esc(d.desc)}" /></div>
        ${imageInputHtml("Image URL / Upload", d.img, `data-hero="${i}" data-k="img"`)}
        <div class="grid-3">
          <div class="field"><label>Flavour Note</label><input data-hero="${i}" data-k="flavour" value="${esc(d.flavour)}" /></div>
          <div class="field"><label>Ring Color (hex)</label><input data-hero="${i}" data-k="ringColor" value="${esc(d.ringColor)}" /></div>
          <div class="field"><label>Pairing</label><input data-hero="${i}" data-k="pairing" value="${esc(d.pairing)}" /></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>On the Plate</label><input data-hero="${i}" data-k="onPlate" value="${esc(d.onPlate)}" /></div>
          <div class="field"><label>Allergens</label><input data-hero="${i}" data-k="allergens" value="${esc(d.allergens)}" /></div>
        </div>
        <div class="field"><label>Ingredients (comma separated)</label><input data-hero-ing="${i}" value="${esc((d.ingredients || []).join(", "))}" /></div>
        <div class="grid-5">
          ${["heat", "umami", "sweet", "tang", "smoke"]
            .map(
              (m) => `<div class="field"><label>${m}</label><input type="number" min="0" max="5" data-hero-meter="${i}:${m}" value="${d.meters?.[m] ?? 0}" /></div>`
            )
            .join("")}
        </div>
      </div>`
      )
      .join("");

    bindFieldUpdates("hero", data.signatureDishes);
    contentEl.querySelectorAll("[data-hero-ing]").forEach((inp) => {
      inp.addEventListener("input", () => {
        data.signatureDishes[Number(inp.dataset.heroIng)].ingredients = inp.value
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
      });
    });
    contentEl.querySelectorAll("[data-hero-meter]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const [i, m] = inp.dataset.heroMeter.split(":");
        data.signatureDishes[Number(i)].meters[m] = Math.max(0, Math.min(5, Number(inp.value) || 0));
      });
    });
    bindUploads();
  }

  // ---------- 4. CATEGORIES & MENU ----------
  let menuFilter = "all";
  let menuSearch = "";
  function renderMenu() {
    const filtered = data.tableDishes.filter((d) => {
      const catOk = menuFilter === "all" || d.category === menuFilter;
      const qOk = !menuSearch || d.name.toLowerCase().includes(menuSearch.toLowerCase());
      return catOk && qOk;
    });

    contentEl.innerHTML = `
      <div class="editor-card">
        <div class="editor-card-head">
          <h3>Categories (${data.tableCategories.length})</h3>
          <button type="button" class="btn-add" id="add-cat-btn">+ Add Category</button>
        </div>
        <div class="grid-3">
          ${data.tableCategories
            .map(
              (c, i) => `
            <div style="display:flex;gap:6px;align-items:center;">
              <input type="text" data-cat-label="${i}" value="${esc(c.label)}" style="flex:1;padding:8px;border:1px solid var(--border);border-radius:8px;" />
              <button type="button" class="btn-danger" data-del-cat="${i}">×</button>
            </div>`
            )
            .join("")}
        </div>
      </div>

      <div class="toolbar">
        <input type="search" id="menu-search" placeholder="Search dishes..." value="${esc(menuSearch)}" />
        <select id="menu-cat-filter">
          <option value="all">All Categories (${data.tableDishes.length})</option>
          ${data.tableCategories
            .map((c) => `<option value="${esc(c.id)}" ${menuFilter === c.id ? "selected" : ""}>${esc(c.label)}</option>`)
            .join("")}
        </select>
        <button type="button" class="btn-add" id="add-dish-btn">+ Add New Dish</button>
      </div>

      ${filtered
        .map((d) => {
          const realIdx = data.tableDishes.indexOf(d);
          return `
        <div class="editor-card">
          <div class="editor-card-head">
            <h3>${esc(d.name)} · ₹${d.price}</h3>
            <button type="button" class="btn-danger" data-del-dish="${realIdx}">Delete</button>
          </div>
          <div class="grid-3">
            <div class="field"><label>Name</label><input data-dish="${realIdx}" data-k="name" value="${esc(d.name)}" /></div>
            <div class="field"><label>Category</label>
              <select data-dish="${realIdx}" data-k="category">
                ${data.tableCategories.map((c) => `<option value="${esc(c.id)}" ${d.category === c.id ? "selected" : ""}>${esc(c.label)}</option>`).join("")}
              </select>
            </div>
            <div class="field"><label>Price (₹)</label><input type="number" data-dish="${realIdx}" data-k="price" value="${esc(d.price)}" /></div>
          </div>
          <div class="field"><label>Description</label><input data-dish="${realIdx}" data-k="desc" value="${esc(d.desc)}" /></div>
          ${imageInputHtml("Image URL / Upload", d.img, `data-dish="${realIdx}" data-k="img"`)}
        </div>`;
        })
        .join("")}
    `;

    document.getElementById("add-cat-btn").addEventListener("click", () => {
      const label = prompt("New category name (e.g. THALIS):");
      if (!label) return;
      const id = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      data.tableCategories.push({ id: id || `cat-${Date.now()}`, label: label.toUpperCase() });
      renderMenu();
    });
    contentEl.querySelectorAll("[data-cat-label]").forEach((inp) => {
      inp.addEventListener("input", () => {
        data.tableCategories[Number(inp.dataset.catLabel)].label = inp.value;
      });
    });
    contentEl.querySelectorAll("[data-del-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        data.tableCategories.splice(Number(btn.dataset.delCat), 1);
        renderMenu();
      });
    });
    document.getElementById("menu-search").addEventListener("input", (e) => {
      menuSearch = e.target.value;
      renderMenu();
    });
    document.getElementById("menu-cat-filter").addEventListener("change", (e) => {
      menuFilter = e.target.value;
      renderMenu();
    });
    document.getElementById("add-dish-btn").addEventListener("click", () => {
      data.tableDishes.unshift({
        id: `dish-${Date.now()}`,
        category: menuFilter !== "all" ? menuFilter : data.tableCategories[0]?.id || "sabzis",
        name: "NEW DISH",
        price: 150,
        veg: true,
        desc: "Fresh homestyle pure vegetarian preparation.",
        img: "assets/images/veg-thali.jpg",
      });
      renderMenu();
    });
    contentEl.querySelectorAll("[data-del-dish]").forEach((btn) => {
      btn.addEventListener("click", () => {
        data.tableDishes.splice(Number(btn.dataset.delDish), 1);
        renderMenu();
      });
    });
    bindFieldUpdates("dish", data.tableDishes);
    bindUploads();
  }

  // ---------- 5. COMBOS ----------
  function renderCombos() {
    renderSimpleListEditor("combo", data.combos, [
      ["badge", "Badge"], ["tag", "Tag"], ["rating", "Rating"],
      ["title", "Title"], ["sub", "Included Items"],
      ["oldPrice", "Old Price", "number"], ["price", "Price", "number"], ["save", "Save Amount", "number"],
    ], () => ({
      badge: "NEW", tag: "COMBO", rating: "4.9", reviews: "100",
      title: "NEW COMBO", sub: "Included items", oldPrice: 300, price: 240, save: 60,
      img: "assets/images/veg-thali.jpg", bg: "linear-gradient(135deg,#3b1c0e,#6e3518)",
    }));
  }

  // ---------- 6. JOURNEY STEPS ----------
  function renderJourney() {
    renderSimpleListEditor("journey", data.journeySteps, [
      ["node", "Node Label"], ["pill", "Stage Pill"], ["kicker", "Kicker"],
      ["title", "Title"], ["desc", "Description"],
    ]);
  }

  // ---------- 7. OFFERS ----------
  function renderOffers() {
    renderSimpleListEditor("offer", data.offers, [
      ["kicker", "Kicker"], ["title", "Title"], ["sub", "Subtitle"],
      ["pill", "Pill Text"], ["cta", "CTA Button"], ["badgeTop", "Badge Top"],
      ["badgeMain", "Badge Main"], ["note", "Footer Note"],
    ], () => ({
      kicker: "Special", title: "NEW", sub: "OFFER", pill: "Limited time",
      cta: "ORDER NOW", badgeTop: "SAVE", badgeMain: "₹50 OFF", note: "Fresh daily",
      img: "assets/images/veg-shahi-paneer.jpg",
    }));
  }

  // ---------- 8. KITCHEN STRIPS ----------
  function renderStrips() {
    renderSimpleListEditor("strip", data.diningStrips, [
      ["label", "Vertical Label"], ["title", "Title"], ["sub", "Description"], ["accent", "Accent Color"],
    ]);
  }

  // ---------- 9. DAILY SPECIALS ----------
  function renderSpecials() {
    renderSimpleListEditor("special", data.barNights, [
      ["pill", "Pill"], ["title", "Title"], ["when", "When"], ["desc", "Description"],
    ]);
  }

  // ---------- 10. 3D MENU BOOK ----------
  function renderBook() {
    contentEl.innerHTML = data.menuChapters
      .map(
        (ch, ci) => `
      <div class="editor-card">
        <div class="editor-card-head"><h3>${esc(ch.chip)} — ${esc(ch.title)}</h3></div>
        <div class="grid-3">
          <div class="field"><label>Chip</label><input data-ch="${ci}" data-k="chip" value="${esc(ch.chip)}" /></div>
          <div class="field"><label>Title</label><input data-ch="${ci}" data-k="title" value="${esc(ch.title)}" /></div>
          <div class="field"><label>Tagline / Subtitle</label><input data-ch="${ci}" data-k="${ch.tagline !== undefined ? "tagline" : "subtitle"}" value="${esc(ch.tagline || ch.subtitle || "")}" /></div>
        </div>
        ${ch.photo !== undefined ? imageInputHtml("Chapter Photo", ch.photo, `data-ch="${ci}" data-k="photo"`) : ""}
        ${
          ch.items
            ? `<div style="margin-top:10px;border-top:1px solid var(--border);padding-top:10px;">
                ${ch.items
                  .map(
                    (it, ii) => `
                  <div class="grid-3" style="margin-bottom:6px;">
                    <input data-bk="${ci}:${ii}:name" value="${esc(it.name)}" placeholder="Item" style="padding:7px;border:1px solid var(--border);border-radius:8px;" />
                    <input data-bk="${ci}:${ii}:desc" value="${esc(it.desc)}" placeholder="Description" style="padding:7px;border:1px solid var(--border);border-radius:8px;" />
                    <input data-bk="${ci}:${ii}:price" value="${esc(it.price)}" placeholder="₹120" style="padding:7px;border:1px solid var(--border);border-radius:8px;" />
                  </div>`
                  )
                  .join("")}
              </div>`
            : ""
        }
      </div>`
      )
      .join("");
    bindFieldUpdates("ch", data.menuChapters);
    contentEl.querySelectorAll("[data-bk]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const [ci, ii, k] = inp.dataset.bk.split(":");
        data.menuChapters[Number(ci)].items[Number(ii)][k] = inp.value;
      });
    });
    bindUploads();
  }

  // ---------- 11. FIREBASE & BACKUP ----------
  function renderSettings() {
    const cfg = store.getFirebaseConfig();
    contentEl.innerHTML = `
      <div class="editor-card">
        <h3>Firebase Google Authentication Config</h3>
        <p style="font-size:13px;color:var(--muted);margin-top:0;">
          Paste your Web App keys from <strong>Firebase Console → Project Settings → Your apps</strong>.
          Enable <strong>Google</strong> in Authentication → Sign-in method, and add <code>127.0.0.1</code> and <code>localhost</code> under Authorized domains.
        </p>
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

      <div class="editor-card">
        <h3>Import / Reset Site Data</h3>
        <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center;">
          <label class="btn-secondary" style="cursor:pointer;">
            Import JSON Backup
            <input type="file" accept="application/json" id="import-json-input" hidden />
          </label>
          <button type="button" class="btn-danger" id="reset-defaults-btn">Reset Everything to Default Menu</button>
        </div>
      </div>
    `;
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
      const r = new FileReader();
      r.onload = () => {
        try {
          data = JSON.parse(r.result);
          store.saveData(data);
          toast("JSON imported & published!");
        } catch {
          toast("Invalid JSON file");
        }
      };
      r.readAsText(f);
    });
    document.getElementById("reset-defaults-btn").addEventListener("click", () => {
      if (confirm("Reset all edits back to the original Pure Veg PDF menu?")) {
        store.resetData();
        data = store.getDefaults();
        toast("Reset to default menu!");
      }
    });
  }

  // Generic helper for cards/lists
  function renderSimpleListEditor(prefix, arr, fields, factory) {
    contentEl.innerHTML = `
      ${factory ? `<div class="toolbar"><button type="button" class="btn-add" id="add-${prefix}-btn">+ Add New</button></div>` : ""}
      ${arr
        .map(
          (item, i) => `
        <div class="editor-card">
          <div class="editor-card-head">
            <h3>${esc(item.title || item.label || `#${i + 1}`)}</h3>
            ${factory ? `<button type="button" class="btn-danger" data-del-${prefix}="${i}">Delete</button>` : ""}
          </div>
          <div class="grid-3">
            ${fields
              .map(
                ([k, lbl, type]) =>
                  `<div class="field"><label>${lbl}</label><input type="${type || "text"}" data-${prefix}="${i}" data-k="${k}" value="${esc(item[k])}" /></div>`
              )
              .join("")}
          </div>
          ${item.img !== undefined ? imageInputHtml("Image URL / Upload", item.img, `data-${prefix}="${i}" data-k="img"`) : ""}
        </div>`
        )
        .join("")}
    `;
    if (factory) {
      document.getElementById(`add-${prefix}-btn`)?.addEventListener("click", () => {
        arr.unshift(factory());
        render();
      });
      contentEl.querySelectorAll(`[data-del-${prefix}]`).forEach((btn) => {
        btn.addEventListener("click", () => {
          arr.splice(Number(btn.getAttribute(`data-del-${prefix}`)), 1);
          render();
        });
      });
    }
    bindFieldUpdates(prefix, arr);
    bindUploads();
  }

  function bindFieldUpdates(prefix, arr) {
    contentEl.querySelectorAll(`[data-${prefix}]`).forEach((el) => {
      el.addEventListener("input", () => {
        const i = Number(el.getAttribute(`data-${prefix}`));
        const k = el.dataset.k;
        arr[i][k] = el.type === "number" ? Number(el.value) || 0 : el.value;
        if (k === "img") {
          const prev = el.closest(".img-field-row")?.querySelector(".img-preview");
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
        const row = fileInp.closest(".img-field-row");
        const txt = row?.querySelector('input[type="text"]');
        const prev = row?.querySelector(".img-preview");
        readImageAsDataUrl(f, (dataUrl) => {
          if (txt) {
            txt.value = dataUrl;
            txt.dispatchEvent(new Event("input", { bubbles: true }));
          }
          if (prev) prev.src = dataUrl;
          toast("Image uploaded — click Save & Publish Live");
        });
      });
    });
  }

  // Global wiring
  document.querySelectorAll("#admin-nav .nav-item").forEach((b) => {
    b.addEventListener("click", () => switchTab(b.dataset.tab));
  });
  document.getElementById("save-all-btn").addEventListener("click", saveAll);
  document.getElementById("export-json-btn").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "moms-kitchen-data.json";
    a.click();
  });

  switchTab(activeTab);
})();
