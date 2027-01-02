(() => {
  const DATA = window.SITE_DATA;
  if (!DATA) return;

  // O(1) Dish Indexes (built once instead of repeated linear .find() scans)
  const dishById = new Map();
  const dishByName = new Map();
  (DATA.signatureDishes || []).forEach((d) => {
    if (d && d.id) dishById.set(d.id, d);
  });
  (DATA.tableDishes || []).forEach((d) => {
    if (d && d.id) dishById.set(d.id, d);
    if (d && d.name) dishByName.set(String(d.name).trim().toLowerCase(), d);
  });

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  // ---------- 0. NAVBAR & LIVE OPEN STATUS ----------
  const navBurger = $("#nav-burger");
  const navLinks = $("#nav-links");
  const navPills = $$(".nav-pill[data-nav]");

  function setActiveNav(navId) {
    navPills.forEach((pill) => {
      pill.classList.toggle("is-active", pill.dataset.nav === navId);
    });
  }

  let navClickLockUntil = 0;
  navPills.forEach((pill) => {
    pill.addEventListener("click", () => {
      const targetId = pill.dataset.nav;
      if (!targetId) return;
      setActiveNav(targetId);
      navClickLockUntil = Date.now() + 900;
    });
  });

  // Scroll-spy keeps the active pill synced as the user scrolls through sections
  const navSectionEntries = navPills
    .map((p) => ({ id: p.dataset.nav, el: document.getElementById(p.dataset.nav) }))
    .filter((entry) => entry.el);

  function syncNavOnScroll() {
    if (Date.now() < navClickLockUntil || !navSectionEntries.length) return;
    const probeY = window.scrollY + Math.min(260, window.innerHeight * 0.35);
    // Choose the section closest to (and above) probeY by actual document top position
    let best = navSectionEntries[0];
    let bestTop = -Infinity;
    navSectionEntries.forEach((entry) => {
      const top = entry.el.getBoundingClientRect().top + window.scrollY;
      if (top <= probeY && top >= bestTop) {
        best = entry;
        bestTop = top;
      }
    });
    if (best) setActiveNav(best.id);
  }
  window.addEventListener("scroll", syncNavOnScroll, { passive: true });
  syncNavOnScroll();

  if (navBurger && navLinks) {
    navBurger.addEventListener("click", () => {
      const open = navLinks.classList.toggle("is-open");
      navBurger.setAttribute("aria-expanded", String(open));
    });
    $$("a", navLinks).forEach((link) => {
      link.addEventListener("click", () => {
        navLinks.classList.remove("is-open");
        navBurger.setAttribute("aria-expanded", "false");
      });
    });
  }

  function updateOpenStatus() {
    const pill = $("#open-status-pill");
    const text = $("#open-status-text");
    if (!pill || !text) return;

    const now = new Date();
    const day = now.getDay();
    const todayHours = DATA.hours[day];
    if (!todayHours) {
      pill.classList.add("is-closed");
      text.textContent = "CLOSED TODAY · OPENS TUE 12:30";
      return;
    }

    const [oh, om] = todayHours.open.split(":").map(Number);
    const [ch, cm] = todayHours.close.split(":").map(Number);
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const openMins = oh * 60 + om;
    let closeMins = ch * 60 + cm;
    if (closeMins < openMins) closeMins += 24 * 60;

    if (nowMins >= openMins && nowMins < closeMins) {
      pill.classList.remove("is-closed");
      text.textContent = `OPEN NOW · UNTIL ${todayHours.close}`;
    } else {
      pill.classList.add("is-closed");
      text.textContent = `CLOSED · OPENS AT ${todayHours.open}`;
    }
  }
  updateOpenStatus();

  // ---------- 1. HERO ROTATING TABLE (CATEGORIES + SLIDING 8-PLATE WINDOW) ----------
  const MAX_HERO_SLOTS = 8;
  const CAT_THEMES = {
    bestsellers: { bg: "radial-gradient(circle at 30% 45%, #7a1420 0%, #4b0910 100%)", ring: "#ffb800" },
    sabzis: { bg: "radial-gradient(circle at 30% 45%, #8c2314 0%, #4d0f08 100%)", ring: "#f59e0b" },
    dal: { bg: "radial-gradient(circle at 30% 45%, #5c2a12 0%, #2f1206 100%)", ring: "#fbbf24" },
    parathas: { bg: "radial-gradient(circle at 30% 45%, #6e3512 0%, #3b1a07 100%)", ring: "#f59e0b" },
    breads: { bg: "radial-gradient(circle at 30% 45%, #6b3e19 0%, #381e0a 100%)", ring: "#fde047" },
    rice: { bg: "radial-gradient(circle at 30% 45%, #1d4a3a 0%, #0d261d 100%)", ring: "#4ade80" },
    breakfast: { bg: "radial-gradient(circle at 30% 45%, #7a4212 0%, #3e1f06 100%)", ring: "#fb923c" },
    snacks: { bg: "radial-gradient(circle at 30% 45%, #801f2d 0%, #420c14 100%)", ring: "#fb7185" },
    sweets: { bg: "radial-gradient(circle at 30% 45%, #6d1f44 0%, #380d22 100%)", ring: "#f9a8d4" },
    combos: { bg: "radial-gradient(circle at 30% 45%, #5c0e14 0%, #2e0508 100%)", ring: "#ffb800" },
  };

  const sigById = new Map((DATA.signatureDishes || []).map((d) => [d.id, d]));

  function enrichCategoryDish(item, idx, catLabel, theme) {
    const sig = sigById.get(item.id);
    if (sig) {
      return {
        ...sig,
        index: String(idx + 1).padStart(2, "0"),
        category: sig.category || catLabel,
        themeBg: sig.themeBg || theme.bg,
        ringColor: sig.ringColor || theme.ring,
      };
    }
    return {
      id: item.id,
      index: String(idx + 1).padStart(2, "0"),
      category: catLabel,
      name: item.name,
      price: item.price,
      veg: item.veg !== false,
      desc: item.desc || "Fresh homestyle pure-veg dish prepared to order.",
      img: item.img || "assets/images/veg-thali.jpg",
      themeBg: theme.bg,
      ringColor: theme.ring,
      flavour: "Homestyle, aromatic, comforting",
      meters: { heat: 2, umami: 4, sweet: 2, tang: 2, smoke: 1 },
      onPlate: item.desc || "Freshly prepared single serving",
      allergens: "Dairy / Gluten (ask kitchen)",
      pairing: "Fresh Roti / Raita",
      ingredients: ["Fresh produce", "Whole spices", "Pure ghee", "Homestyle tadka"],
    };
  }

  const heroCategories = [
    {
      id: "bestsellers",
      label: "BESTSELLERS",
      dishes: (DATA.signatureDishes || []).map((d, i) => ({
        ...d,
        index: String(i + 1).padStart(2, "0"),
      })),
    },
    ...(DATA.tableCategories || [])
      .map((cat) => {
        const theme = CAT_THEMES[cat.id] || CAT_THEMES.bestsellers;
        const catDishes = (DATA.tableDishes || [])
          .filter((d) => d.category === cat.id)
          .map((d, i) => enrichCategoryDish(d, i, cat.label, theme));
        return { id: cat.id, label: cat.label, dishes: catDishes };
      })
      .filter((c) => c.dishes.length > 0),
  ];

  let currentCatIdx = 0;
  let dishes = heroCategories[0]?.dishes || [];
  let visibleCount = Math.min(MAX_HERO_SLOTS, dishes.length);

  const heroInner = $("#hero-inner");
  const heroRing = $("#hero-dishes-ring");
  const heroTable = $("#hero-table");
  const heroTableWrap = $("#hero-table-wrap");
  const heroDots = $("#hero-dots");
  const heroCatPillsEl = $("#hero-cat-pills");
  const heroCatPrevBtn = $("#hero-cat-prev");
  const heroCatNextBtn = $("#hero-cat-next");
  const heroCatPrevLbl = $("#hero-cat-prev-label");
  const heroCatNextLbl = $("#hero-cat-next-label");
  let currentDish = 0;
  let tableRotation = 0;

  function renderCategoryPillsAndArrows() {
    if (heroCatPillsEl) {
      heroCatPillsEl.innerHTML = "";
      heroCategories.forEach((cat, ci) => {
        const pill = document.createElement("button");
        pill.type = "button";
        pill.className = `hero-cat-pill ${ci === currentCatIdx ? "is-active" : ""}`;
        pill.setAttribute("role", "tab");
        pill.setAttribute("aria-selected", ci === currentCatIdx ? "true" : "false");
        pill.textContent = cat.label;
        pill.addEventListener("click", () => {
          if (ci === currentCatIdx) return;
          switchHeroCategory(ci, ci > currentCatIdx ? 1 : -1);
        });
        heroCatPillsEl.appendChild(pill);
      });
      const activePill = $(".hero-cat-pill.is-active", heroCatPillsEl);
      if (activePill && typeof activePill.scrollIntoView === "function") {
        activePill.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
      }
    }
    const len = heroCategories.length;
    if (len > 1) {
      const prevCat = heroCategories[(currentCatIdx - 1 + len) % len];
      const nextCat = heroCategories[(currentCatIdx + 1) % len];
      if (heroCatPrevLbl) heroCatPrevLbl.textContent = prevCat.label;
      if (heroCatNextLbl) heroCatNextLbl.textContent = nextCat.label;
      if (heroCatPrevBtn) heroCatPrevBtn.setAttribute("aria-label", `Previous category: ${prevCat.label}`);
      if (heroCatNextBtn) heroCatNextBtn.setAttribute("aria-label", `Next category: ${nextCat.label}`);
    }
  }

  function buildHeroWheel() {
    if (!heroRing || !heroDots) return;
    heroRing.innerHTML = "";
    heroDots.innerHTML = "";
    visibleCount = Math.min(MAX_HERO_SLOTS, Math.max(1, dishes.length));
    const radiusPct = 36;

    for (let s = 0; s < visibleCount; s++) {
      const angleDeg = 180 + s * (360 / visibleCount);
      const rad = (angleDeg * Math.PI) / 180;
      const x = 50 + radiusPct * Math.cos(rad);
      const y = 50 + radiusPct * Math.sin(rad);

      const slot = document.createElement("button");
      slot.type = "button";
      slot.className = "hero-dish-slot";
      slot.dataset.slot = String(s);
      slot.style.left = `${x}%`;
      slot.style.top = `${y}%`;
      slot.innerHTML = `<div class="hero-dish-plate"><img src="" alt="" loading="${s < 3 ? "eager" : "lazy"}" decoding="async" ${s === 0 ? 'fetchpriority="high"' : ""} /></div>`;
      slot.addEventListener("click", () => {
        const dIdx = Number(slot.dataset.dishIdx || 0);
        if (dIdx === currentDish) {
          if (detailOpen) {
            closeInlineDishDetail();
          } else {
            openDishModal(dishes[dIdx]);
          }
        } else {
          goToDish(dIdx);
        }
      });
      heroRing.appendChild(slot);
    }

    dishes.forEach((d, i) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "hero-dot";
      dot.setAttribute("aria-label", `Show ${d.name}`);
      dot.addEventListener("click", () => goToDish(i));
      heroDots.appendChild(dot);
    });
  }

  function syncWheelSlots(effectiveRot) {
    const len = dishes.length;
    if (!len || !visibleCount) return;
    const isSlidingWindow = len > MAX_HERO_SLOTS;
    const activeSlot = ((currentDish % visibleCount) + visibleCount) % visibleCount;
    const half = Math.floor(visibleCount / 2);

    $$(".hero-dish-slot").forEach((el, s) => {
      let dIdx = s;
      if (isSlidingWindow) {
        // Keep the active dish and its closest circular neighbors loaded on the 8-slot wheel
        let rel = s - activeSlot;
        if (rel > half) rel -= visibleCount;
        if (rel < -half) rel += visibleCount;
        dIdx = ((currentDish + rel) % len + len) % len;
      }
      const d = dishes[dIdx];
      el.dataset.dishIdx = String(dIdx);
      el.setAttribute("aria-label", `${d.name} — ₹${d.price}`);
      const img = $("img", el);
      if (img && img.getAttribute("src") !== d.img) {
        img.setAttribute("src", d.img);
      }
      if (img) img.setAttribute("alt", d.name);

      const isActive = dIdx === currentDish;
      el.classList.toggle("is-active", isActive);
      if (isActive && d.ringColor) {
        el.style.setProperty("--ring-color", d.ringColor);
      }
      const plate = $(".hero-dish-plate", el);
      if (plate) {
        const scale = isActive ? (detailOpen ? 1.24 : 1.14) : 0.94;
        plate.style.transform = `rotate(${-effectiveRot}deg) scale(${scale})`;
      }
    });
  }

  let detailOpen = false;
  let detailQty = 1;
  // On mobile (<=768px) text is above the table, so add +90deg to put active dish at top (12 o'clock)
  const getMobileAngleOffset = () => (window.innerWidth <= 768 ? 90 : 0);

  function renderHeroDish() {
    const d = dishes[currentDish];
    if (!d) return;
    const effectiveRot = tableRotation + getMobileAngleOffset();
    const totalStr = String(dishes.length).padStart(2, "0");
    $("#hero-index").textContent = `${String(currentDish + 1).padStart(2, "0")} / ${totalStr}`;
    $("#hero-category").textContent = d.category;

    const heroSec = $("#hero");
    if (heroSec) {
      if (d.themeBg) heroSec.style.background = d.themeBg;
      heroSec.classList.toggle("is-dish-detail", detailOpen);
    }

    const words = d.name.split(" ");
    const splitAt = Math.max(1, Math.floor(words.length / 2));
    const topWords = words.slice(0, splitAt).join(" ");
    const bottomWords = words.slice(splitAt).join(" ");
    $("#hero-title").innerHTML = `<span class="title-top">${topWords}</span><span class="title-bottom">${bottomWords}</span>`;
    $("#hero-desc").textContent = d.desc;
    $("#hero-price").textContent = `${DATA.brand.currency}${d.price}`;

    const diet = $("#hero-diet");
    diet.classList.toggle("is-veg", d.veg);
    diet.title = d.veg ? "Vegetarian" : "Non-vegetarian";

    syncWheelSlots(effectiveRot);
    $$(".hero-dot").forEach((el, i) => el.classList.toggle("is-active", i === currentDish));

    if (heroTable) {
      heroTable.style.transform = `rotate(${effectiveRot}deg)`;
    }

    if (detailOpen) {
      renderInlineDishDetail(d);
    } else {
      const callouts = $("#hero-ingredient-callouts");
      if (callouts) callouts.innerHTML = "";
    }
  }

  let isSwitchingCategory = false;

  function switchHeroCategory(targetIdx, dir = 1) {
    const len = heroCategories.length;
    const nextIdx = ((targetIdx % len) + len) % len;
    if (nextIdx === currentCatIdx || isSwitchingCategory) return;

    if (!heroInner) {
      currentCatIdx = nextIdx;
      dishes = heroCategories[currentCatIdx].dishes;
      currentDish = 0;
      tableRotation = 0;
      if (detailOpen) closeInlineDishDetail();
      renderCategoryPillsAndArrows();
      buildHeroWheel();
      renderHeroDish();
      return;
    }

    isSwitchingCategory = true;
    const outX = dir >= 0 ? -96 : 96;
    const inX = dir >= 0 ? 96 : -96;

    // Step 1: Glide current hero smoothly out in travel direction
    heroInner.style.transition = "transform 0.28s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.24s ease";
    heroInner.style.transform = `translate3d(${outX}px, 0, 0)`;
    heroInner.style.opacity = "0";
    if (heroTable) {
      heroTable.style.transition = "transform 0.28s cubic-bezier(0.4, 0, 0.2, 1)";
      heroTable.style.transform = `rotate(${tableRotation + getMobileAngleOffset() + (dir >= 0 ? -24 : 24)}deg)`;
    }

    setTimeout(() => {
      // Step 2: Swap content while invisible and jump to opposite side without transition
      currentCatIdx = nextIdx;
      dishes = heroCategories[currentCatIdx].dishes;
      currentDish = 0;
      tableRotation = 0;
      if (detailOpen) closeInlineDishDetail();
      renderCategoryPillsAndArrows();
      buildHeroWheel();

      heroInner.style.transition = "none";
      heroInner.style.transform = `translate3d(${inX}px, 0, 0)`;
      heroInner.style.opacity = "0";
      if (heroTable) heroTable.style.transition = "none";
      renderHeroDish();

      // Force browser reflow so the starting position is committed
      void heroInner.offsetWidth;

      // Step 3: Smoothly glide incoming hero into center
      requestAnimationFrame(() => {
        if (heroTable) heroTable.style.transition = "";
        heroInner.style.transition = "transform 0.46s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.38s ease";
        heroInner.style.transform = "translate3d(0, 0, 0)";
        heroInner.style.opacity = "1";
        setTimeout(() => {
          heroInner.style.transition = "";
          heroInner.style.transform = "";
          heroInner.style.opacity = "";
          isSwitchingCategory = false;
        }, 480);
      });
    }, 270);
  }

  heroCatPrevBtn?.addEventListener("click", () => switchHeroCategory(currentCatIdx - 1, -1));
  heroCatNextBtn?.addEventListener("click", () => switchHeroCategory(currentCatIdx + 1, 1));

  renderCategoryPillsAndArrows();
  buildHeroWheel();

  function renderInlineDishDetail(d) {
    $("#detail-flavour-text").textContent = d.flavour || "";
    $("#detail-on-plate").textContent = d.onPlate || (d.ingredients || []).join(" · ");
    $("#detail-allergens").textContent = d.allergens || "Ask server";
    $("#detail-pairing").textContent = d.pairing || "House tea";

    const metersWrap = $("#detail-taste-meters");
    if (metersWrap && d.meters) {
      const keys = [
        ["HEAT", d.meters.heat],
        ["UMAMI", d.meters.umami],
        ["SWEET", d.meters.sweet],
        ["TANG", d.meters.tang],
        ["SMOKE", d.meters.smoke],
      ];
      metersWrap.innerHTML = keys
        .map(
          ([label, val]) => `
        <div class="meter-col">
          <small>${label}</small>
          <div class="meter-bars">
            ${[1, 2, 3, 4, 5].map((n) => `<span class="meter-seg ${n <= val ? "is-on" : ""}"></span>`).join("")}
          </div>
        </div>`
        )
        .join("");
    }

    $("#detail-qty-val").textContent = String(detailQty);
    $("#detail-add-btn").textContent = `ADD TO YOUR TABLE · ${DATA.brand.currency}${d.price * detailQty}`;

    const callouts = $("#hero-ingredient-callouts");
    if (callouts) {
      callouts.innerHTML = "";
      const isMobile = window.innerWidth <= 768;
      // Clean vertical arc to the right of the active zoomed plate on desktop
      const spots = isMobile
        ? [
            { left: "6%", top: "40%" },
            { left: "58%", top: "40%" },
            { left: "6%", top: "62%" },
            { left: "58%", top: "62%" },
          ]
        : [
            { left: "34%", top: "24%" },
            { left: "40%", top: "39%" },
            { left: "42%", top: "55%" },
            { left: "35%", top: "71%" },
          ];
      (d.ingredients || []).slice(0, 4).forEach((ing, i) => {
        const tag = document.createElement("span");
        tag.className = "table-callout-tag";
        tag.textContent = ing;
        tag.style.left = spots[i].left;
        tag.style.top = spots[i].top;
        tag.style.animationDelay = `${i * 75}ms`;
        callouts.appendChild(tag);
      });
    }
  }

  function openDishModal(dish) {
    detailOpen = true;
    detailQty = 1;
    $("#hero-default-controls").hidden = true;
    $("#hero-dish-detail").hidden = false;
    updateDetailHint();
    renderHeroDish();
    if (dish && dish.id !== dishes[currentDish].id) {
      const idx = dishes.findIndex((x) => x.id === dish.id);
      if (idx >= 0) goToDish(idx);
    }
  }

  function closeInlineDishDetail() {
    detailOpen = false;
    $("#hero-dish-detail").hidden = true;
    $("#hero-default-controls").hidden = false;
    const hint = $(".hero-hint");
    if (hint) {
      hint.innerHTML = `<span class="hint-dot"></span>DRAG THE TABLE · TAP THE DISH TO SEE WHAT'S INSIDE`;
    }
    renderHeroDish();
  }

  function updateDetailHint() {
    const hint = $(".hero-hint");
    if (hint && detailOpen) {
      hint.innerHTML = `<span class="hint-dot"></span>TAP THE DISH OR PRESS ESC TO SEE ALL ${dishes.length} DISHES`;
    }
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && detailOpen) {
      closeInlineDishDetail();
    }
  });

  $("#back-to-table-btn")?.addEventListener("click", closeInlineDishDetail);
  $("#detail-qty-minus")?.addEventListener("click", () => {
    detailQty = Math.max(1, detailQty - 1);
    renderInlineDishDetail(dishes[currentDish]);
  });
  $("#detail-qty-plus")?.addEventListener("click", () => {
    detailQty = Math.min(12, detailQty + 1);
    renderInlineDishDetail(dishes[currentDish]);
  });
  $("#detail-add-btn")?.addEventListener("click", () => {
    const d = dishes[currentDish];
    for (let i = 0; i < detailQty; i++) addToTable(d.id);
    closeInlineDishDetail();
    $("#set-table")?.scrollIntoView({ behavior: "smooth" });
  });

  function goToDish(index) {
    const len = dishes.length;
    const target = ((index % len) + len) % len;
    // Shortest angular step
    let diff = target - currentDish;
    if (diff > len / 2) diff -= len;
    if (diff < -len / 2) diff += len;
    currentDish = target;
    tableRotation -= diff * (360 / Math.max(1, visibleCount));
    renderHeroDish();
  }

  $("#hero-prev")?.addEventListener("click", () => goToDish(currentDish - 1));
  $("#hero-next")?.addEventListener("click", () => goToDish(currentDish + 1));
  $("#view-dish-btn")?.addEventListener("click", () => openDishModal(dishes[currentDish]));

  // Pointer drag on rotating table
  if (heroTableWrap && heroTable) {
    let dragging = false;
    let startX = 0;
    let dragStartRot = 0;

    heroTableWrap.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".hero-dish-slot")) return;
      dragging = true;
      startX = e.clientX;
      dragStartRot = tableRotation;
      heroTable.classList.add("is-dragging");
      heroTableWrap.setPointerCapture(e.pointerId);
    });

    heroTableWrap.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      tableRotation = dragStartRot + dx * 0.28;
      const effectiveRot = tableRotation + getMobileAngleOffset();
      heroTable.style.transform = `rotate(${effectiveRot}deg)`;
      $$(".hero-dish-plate").forEach((plate) => {
        const dIdx = Number(plate.closest(".hero-dish-slot")?.dataset.dishIdx || 0);
        plate.style.transform = `rotate(${-effectiveRot}deg) scale(${dIdx === currentDish ? 1.14 : 0.94})`;
      });
    });

    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      heroTable.classList.remove("is-dragging");
      const step = 360 / Math.max(1, visibleCount);
      const snappedSteps = Math.round(-tableRotation / step);
      tableRotation = -snappedSteps * step;
      currentDish = ((snappedSteps % dishes.length) + dishes.length) % dishes.length;
      renderHeroDish();
    };
    heroTableWrap.addEventListener("pointerup", endDrag);
    heroTableWrap.addEventListener("pointercancel", endDrag);
  }
  window.addEventListener("resize", renderHeroDish);
  renderHeroDish();

  // ---------- 2. SET YOUR OWN TABLE ----------
  const CART_KEY = "mk_cart";
  const tableOrder = {};
  try {
    const saved = JSON.parse(localStorage.getItem(CART_KEY) || "{}");
    if (saved && typeof saved === "object" && !Array.isArray(saved)) {
      Object.entries(saved).forEach(([id, qty]) => {
        const n = Math.floor(Number(qty) || 0);
        const exists = (DATA.tableDishes || []).some((d) => d.id === id)
          || (DATA.signatureDishes || []).some((d) => d.id === id);
        if (exists && n > 0 && n <= 99) tableOrder[id] = n;
      });
    }
  } catch {}

  function saveCart() {
    try {
      if (Object.keys(tableOrder).length) {
        localStorage.setItem(CART_KEY, JSON.stringify(tableOrder));
      } else {
        localStorage.removeItem(CART_KEY);
      }
    } catch {}
  }
  let activeTableCat = DATA.tableCategories[0].id;
  let inlineSearchQuery = "";
  const tableTabsEl = $("#table-tabs");
  const pickerListEl = $("#picker-list");
  const customPlatesEl = $("#custom-table-plates");
  const customEmptyEl = $("#custom-table-empty");

  function renderTableTabs() {
    if (!tableTabsEl) return;
    tableTabsEl.innerHTML = "";
    DATA.tableCategories.forEach((cat) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `cat-tab ${cat.id === activeTableCat ? "is-active" : ""}`;
      btn.textContent = cat.label;
      btn.addEventListener("click", () => {
        activeTableCat = cat.id;
        if (inlineSearchQuery) {
          inlineSearchQuery = "";
          const si = $("#inline-menu-search");
          const sc = $("#inline-search-clear");
          if (si) si.value = "";
          if (sc) sc.hidden = true;
        }
        renderTableTabs();
        renderPickerList();
      });
      tableTabsEl.appendChild(btn);
    });
  }

  function renderPickerList() {
    if (!pickerListEl) return;
    pickerListEl.innerHTML = "";
    const q = inlineSearchQuery.trim().toLowerCase();
    const filtered = q
      ? DATA.tableDishes.filter((d) =>
          (d.name || "").toLowerCase().includes(q) ||
          (d.desc || "").toLowerCase().includes(q) ||
          (d.category || "").toLowerCase().includes(q)
        )
      : DATA.tableDishes.filter((d) => d.category === activeTableCat);

    if (!filtered.length) {
      pickerListEl.innerHTML = `<p style="padding:18px 8px;color:#6e5a54;font-size:13px;">No dishes match "${String(inlineSearchQuery).replace(/</g, "&lt;")}".</p>`;
      return;
    }
    filtered.forEach((d) => {
      const qty = tableOrder[d.id] || 0;
      const soldOut = d.available === false;
      const row = document.createElement("div");
      row.className = `picker-item${soldOut ? " is-sold-out" : ""}`;
      row.innerHTML = `
        <div class="picker-thumb-wrap">
          <img class="picker-thumb" src="${d.img}" alt="${d.name}" loading="lazy" decoding="async" />
          ${qty > 0 ? `<span class="picker-count-pill">${qty}</span>` : ""}
        </div>
        <div class="picker-info">
          <h4>${d.name} <span class="${d.veg ? "dot-veg" : "dot-nonveg"}" title="${d.veg ? "Veg" : "Non-veg"}"></span>${soldOut ? `<span class="sold-out-pill">SOLD OUT</span>` : ""}</h4>
          <p>${d.desc}</p>
        </div>
        <div class="picker-price">${DATA.brand.currency}${d.price}</div>
        <div style="display:flex;align-items:center;gap:4px;">
          <button type="button" class="btn-fav" data-fav-id="${d.id}" aria-label="Save ${d.name} to favourites" aria-pressed="false" title="Save to favourites">
            <svg class="heart-svg" viewBox="0 0 24 24" aria-hidden="true">
              <defs>
                <clipPath id="hc-${d.id}">
                  <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
                </clipPath>
              </defs>
              <g clip-path="url(#hc-${d.id})">
                <g class="heart-liquid">
                  <path class="heart-wave" fill="#b80f2d" d="M-12 2 Q-6 0 0 2 T12 2 T24 2 T36 2 L36 26 L-12 26 Z"/>
                </g>
              </g>
              <path class="heart-outline" d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
            </svg>
          </button>
          <button type="button" class="btn-plus" aria-label="Add ${d.name}">+</button>
        </div>
      `;
      const plusBtn = $(".btn-plus", row);
      if (soldOut && plusBtn) {
        plusBtn.disabled = true;
        plusBtn.title = "Currently sold out";
        plusBtn.setAttribute("aria-label", `${d.name} is sold out`);
      } else if (plusBtn) {
        plusBtn.addEventListener("click", () => addToTable(d.id));
      }
      const favBtn = $(".btn-fav", row);
      if (favBtn) {
        const getActiveCacheKey = () => {
          const u = window.MK_AUTH?.getUser();
          return u ? `mk_profile_${u.uid}` : "mk_guest_favs";
        };
        const getFavs = () => {
          try {
            const raw = JSON.parse(localStorage.getItem(getActiveCacheKey()) || "null");
            return Array.isArray(raw) ? raw : raw?.favourites || [];
          } catch {
            return [];
          }
        };
        const paint = (forceOn) => {
          const on = typeof forceOn === "boolean" ? forceOn : getFavs().includes(d.id);
          favBtn.classList.toggle("is-fav", on);
          favBtn.setAttribute("aria-pressed", on ? "true" : "false");
        };
        paint();
        favBtn.addEventListener("click", async () => {
          const curUser = window.MK_AUTH?.getUser();
          if (!curUser) {
            window.MK_AUTH?.openModal();
            return;
          }
          const wasFav = favBtn.classList.contains("is-fav");
          paint(!wasFav); // Instant UI feedback
          try {
            const prof = await window.MK_DB.loadUserProfile(curUser.uid, curUser);
            const list = new Set(prof.favourites || []);
            if (wasFav) list.delete(d.id);
            else list.add(d.id);
            prof.favourites = Array.from(list);
            await window.MK_DB.saveUserProfile(curUser.uid, prof);
            paint();
          } catch {
            paint(wasFav);
          }
        });
      }
      pickerListEl.appendChild(row);
    });
  }

  function addToTable(dishId) {
    tableOrder[dishId] = (tableOrder[dishId] || 0) + 1;
    renderPickerList();
    renderCustomTable();
    renderTicket();
    window.MK_DB?.trackFunnelEvent?.("cartAdds");
  }
  window.MK_ADD_TO_TABLE = (dishId) => {
    addToTable(dishId);
    attachPreorderToBooking();
  };

  function removeFromTable(dishId) {
    if (!tableOrder[dishId]) return;
    tableOrder[dishId] -= 1;
    if (tableOrder[dishId] <= 0) delete tableOrder[dishId];
    renderPickerList();
    renderCustomTable();
    renderTicket();
  }

  function computePlateLayout(count) {
    const spots = [];
    if (count === 1) {
      return { size: 34, spots: [{ x: 50, y: 50 }] };
    }
    if (count <= 6) {
      const r = count === 2 ? 22 : count <= 4 ? 26 : 29;
      const size = count <= 3 ? 29 : count === 4 ? 27 : 24;
      for (let i = 0; i < count; i++) {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / count;
        spots.push({ x: 50 + r * Math.cos(a), y: 50 + r * Math.sin(a) });
      }
      return { size, spots };
    }
    // 7+ dishes: clean concentric two-ring layout (no wrapping/overlapping)
    const outerCount = Math.min(8, Math.ceil(count * 0.68));
    const innerCount = count - outerCount;
    const size = count <= 9 ? 20.5 : count <= 11 ? 18.5 : 17;
    const outerR = 35;
    for (let i = 0; i < outerCount; i++) {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / outerCount;
      spots.push({ x: 50 + outerR * Math.cos(a), y: 50 + outerR * Math.sin(a) });
    }
    if (innerCount === 1) {
      spots.push({ x: 50, y: 50 });
    } else {
      const innerR = innerCount <= 3 ? 13 : 16;
      for (let i = 0; i < innerCount; i++) {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / innerCount;
        spots.push({ x: 50 + innerR * Math.cos(a), y: 50 + innerR * Math.sin(a) });
      }
    }
    return { size, spots };
  }

  function renderCustomTable() {
    if (!customPlatesEl || !customEmptyEl) return;
    const entries = Object.entries(tableOrder);
    customEmptyEl.style.display = entries.length ? "none" : "flex";
    customPlatesEl.innerHTML = "";

    const { size, spots } = computePlateLayout(entries.length);
    entries.forEach(([id, qty], idx) => {
      const dish = dishById.get(id);
      if (!dish) return;
      const spot = spots[idx];
      const plate = document.createElement("div");
      plate.className = "dropped-plate";
      plate.style.width = `${size}%`;
      plate.style.left = `${spot.x}%`;
      plate.style.top = `${spot.y}%`;
      plate.innerHTML = `
        <img src="${dish.img}" alt="${dish.name}" />
        ${qty > 1 ? `<span class="plate-qty-badge">× ${qty}</span>` : ""}
      `;
      customPlatesEl.appendChild(plate);
    });
  }

  function getOrderSummary() {
    let total = 0;
    let count = 0;
    const lines = [];
    Object.entries(tableOrder).forEach(([id, qty]) => {
      const dish = dishById.get(id);
      if (!dish) return;
      total += dish.price * qty;
      count += qty;
      lines.push({ dish, qty });
    });
    return { total, count, lines };
  }

  function renderTicket() {
    const { total, count, lines } = getOrderSummary();
    saveCart();
    $("#ticket-count").textContent = `— ${count} ${count === 1 ? "ITEM" : "ITEMS"}`;
    $("#ticket-total").textContent = `${DATA.brand.currency}${total.toLocaleString("en-IN")}`;
    const navCartBadge = $("#nav-cart-badge");
    if (navCartBadge) {
      navCartBadge.textContent = count > 99 ? "99+" : String(count);
      navCartBadge.hidden = count === 0;
    }
    if (typeof updateLiveBookingTicket === "function") {
      try { updateLiveBookingTicket(); } catch {}
    }

    const body = $("#ticket-items");
    if (!lines.length) {
      body.innerHTML = `<p class="ticket-empty-msg">Your table is empty. Add dishes to build a pre-order.</p>`;
      return;
    }

    body.innerHTML = "";
    lines.forEach(({ dish, qty }) => {
      const row = document.createElement("div");
      row.className = "ticket-line";
      row.innerHTML = `
        <span class="ticket-line-name">${qty > 1 ? `${qty} × ` : ""}${dish.name}</span>
        <div class="ticket-line-right">
          <strong>${DATA.brand.currency}${(dish.price * qty).toLocaleString("en-IN")}</strong>
          <button type="button" class="btn-minus" aria-label="Remove one ${dish.name}">−</button>
        </div>
      `;
      $(".btn-minus", row).addEventListener("click", () => removeFromTable(dish.id));
      body.appendChild(row);
    });
  }

  const clearTableBtn = $("#clear-table-btn");
  if (clearTableBtn) {
    const clearDefaultLabel = clearTableBtn.textContent;
    clearTableBtn.classList.add("hold-btn");
    clearTableBtn.title = "Press and hold to confirm";
    clearTableBtn.setAttribute("aria-label", "Clear table — press and hold to confirm");
    let holdTimer = null;
    const cancelHold = () => {
      clearTimeout(holdTimer);
      holdTimer = null;
      clearTableBtn.classList.remove("is-holding");
      clearTableBtn.textContent = clearDefaultLabel;
    };
    const startHold = () => {
      if (holdTimer || !Object.keys(tableOrder).length) return;
      clearTableBtn.classList.add("is-holding");
      clearTableBtn.textContent = "Keep holding...";
      holdTimer = setTimeout(() => {
        cancelHold();
        Object.keys(tableOrder).forEach((k) => delete tableOrder[k]);
        renderPickerList();
        renderCustomTable();
        renderTicket();
      }, 900);
    };
    clearTableBtn.addEventListener("pointerdown", startHold);
    ["pointerup", "pointerleave", "pointercancel", "blur"].forEach((ev) =>
      clearTableBtn.addEventListener(ev, cancelHold)
    );
    clearTableBtn.addEventListener("keydown", (e) => {
      if ((e.key === "Enter" || e.key === " ") && !e.repeat) { e.preventDefault(); startHold(); }
    });
    clearTableBtn.addEventListener("keyup", (e) => {
      if (e.key === "Enter" || e.key === " ") cancelHold();
    });
  }

  $("#order-with-booking-btn")?.addEventListener("click", () => {
    attachPreorderToBooking();
    $("#booking")?.scrollIntoView({ behavior: "smooth" });
  });

  // Start with an empty table (or load items queued from Profile -> Reorder)
  try {
    const reorderRaw = localStorage.getItem("mk_reorder_items");
    if (reorderRaw) {
      const reorderList = JSON.parse(reorderRaw);
      localStorage.removeItem("mk_reorder_items");
      if (Array.isArray(reorderList)) {
        reorderList.forEach((it) => {
          const match = (it.id && dishById.get(it.id)) || dishByName.get(String(it.name || "").trim().toLowerCase());
          if (match) tableOrder[match.id] = (tableOrder[match.id] || 0) + (Number(it.qty) || 1);
        });
      }
    }
  } catch {}
  renderTableTabs();
  renderPickerList();
  renderCustomTable();

  // Direct-to-dish deep link from WhatsApp photo cards (?dish=shahi-paneer)
  try {
    const deepDishId = new URLSearchParams(location.search).get("dish");
    if (deepDishId) {
      const targetDish = (DATA.tableDishes || []).find((d) => d.id === deepDishId);
      if (targetDish) {
        activeTableCat = targetDish.category;
        renderTableTabs();
        renderPickerList();
        setTimeout(() => {
          document.getElementById("set-table")?.scrollIntoView({ behavior: "smooth" });
          const targetRow = $(`.btn-fav[data-fav-id="${deepDishId}"]`)?.closest(".picker-item");
          if (targetRow) {
            targetRow.style.outline = "2px solid #ffb800";
            targetRow.style.borderRadius = "12px";
            targetRow.style.background = "rgba(255, 184, 0, 0.14)";
            targetRow.scrollIntoView({ behavior: "smooth", block: "center" });
            setTimeout(() => {
              targetRow.style.outline = "";
              targetRow.style.background = "";
            }, 3500);
          }
        }, 1250);
      }
    }
  } catch {}
  renderTicket();

  // ---------- SMART SINGLE-VISIBLE DISH SEARCH (INLINE + NAVBAR MODAL) ----------
  const inlineSearchInput = $("#inline-menu-search");
  const inlineSearchClear = $("#inline-search-clear");
  const navSearchBtn = $("#nav-search-btn");
  const searchModal = $("#search-modal");
  const globalSearchInput = $("#global-search-input");
  const globalSearchResults = $("#global-search-results");
  const searchQuickChips = $("#search-quick-chips");

  if (inlineSearchInput) {
    inlineSearchInput.addEventListener("input", () => {
      inlineSearchQuery = inlineSearchInput.value;
      if (inlineSearchClear) inlineSearchClear.hidden = !inlineSearchQuery.trim();
      renderPickerList();
    });
  }
  inlineSearchClear?.addEventListener("click", () => {
    inlineSearchQuery = "";
    if (inlineSearchInput) {
      inlineSearchInput.value = "";
      inlineSearchInput.focus();
    }
    inlineSearchClear.hidden = true;
    renderPickerList();
  });

  // Hide navbar search icon automatically whenever the inline #set-table search bar is visible
  const inlineWrap = $("#inline-search-wrap");
  if (inlineWrap && navSearchBtn && typeof IntersectionObserver !== "undefined") {
    const searchVisObs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          navSearchBtn.classList.toggle("is-suppressed", entry.isIntersecting);
        });
      },
      { threshold: 0.1 }
    );
    searchVisObs.observe(inlineWrap);
  }

  function escSearch(v) {
    return String(v ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function renderGlobalSearchResults(query) {
    if (!globalSearchResults) return;
    const q = String(query || "").trim().toLowerCase();
    const catLabelMap = new Map((DATA.tableCategories || []).map((c) => [c.id, c.label]));
    const matches = (DATA.tableDishes || []).filter((d) => {
      if (!q) return true;
      const catLbl = (catLabelMap.get(d.category) || d.category || "").toLowerCase();
      return (
        (d.name || "").toLowerCase().includes(q) ||
        (d.desc || "").toLowerCase().includes(q) ||
        catLbl.includes(q)
      );
    });

    if (searchQuickChips) searchQuickChips.hidden = Boolean(q);
    if (!matches.length) {
      globalSearchResults.innerHTML = `<div class="search-empty">No dishes found for "${escSearch(query)}". Try "Paneer", "Paratha", or "Thali".</div>`;
      return;
    }

    globalSearchResults.innerHTML = matches.slice(0, 24).map((d) => {
      const catLbl = catLabelMap.get(d.category) || d.category;
      const qty = tableOrder[d.id] || 0;
      return `
        <div class="search-result-row">
          <img src="${escSearch(d.img)}" alt="${escSearch(d.name)}" loading="lazy" decoding="async" />
          <div class="search-res-info" data-jump-dish="${escSearch(d.id)}">
            <strong>${escSearch(d.name)}</strong>
            <small>${escSearch(catLbl)} · ${escSearch(d.desc || "")}</small>
          </div>
          <span class="search-res-price">${DATA.brand?.currency || "₹"}${d.price}</span>
          <button type="button" class="search-res-add" data-search-add="${escSearch(d.id)}">${qty ? `Add (${qty})` : "+ Add"}</button>
        </div>`;
    }).join("");

    $$("[data-search-add]", globalSearchResults).forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.searchAdd;
        addToTable(id);
        renderGlobalSearchResults(globalSearchInput?.value || "");
      });
    });

    $$("[data-jump-dish]", globalSearchResults).forEach((info) => {
      info.addEventListener("click", () => {
        const id = info.dataset.jumpDish;
        const dish = (DATA.tableDishes || []).find((d) => d.id === id);
        closeSearchModal();
        if (dish) {
          inlineSearchQuery = "";
          if (inlineSearchInput) inlineSearchInput.value = "";
          if (inlineSearchClear) inlineSearchClear.hidden = true;
          activeTableCat = dish.category;
          renderTableTabs();
          renderPickerList();
          document.getElementById("set-table")?.scrollIntoView({ behavior: "smooth" });
        }
      });
    });
  }

  function openSearchModal() {
    if (!searchModal) return;
    searchModal.hidden = false;
    renderGlobalSearchResults(globalSearchInput?.value || "");
    setTimeout(() => globalSearchInput?.focus(), 60);
  }

  function closeSearchModal() {
    if (searchModal) searchModal.hidden = true;
  }

  navSearchBtn?.addEventListener("click", openSearchModal);
  $("#search-modal-close")?.addEventListener("click", closeSearchModal);
  $("#search-modal-x")?.addEventListener("click", closeSearchModal);
  globalSearchInput?.addEventListener("input", () => renderGlobalSearchResults(globalSearchInput.value));
  $$("#search-quick-chips button").forEach((chip) => {
    chip.addEventListener("click", () => {
      if (globalSearchInput) {
        globalSearchInput.value = chip.dataset.q || "";
        globalSearchInput.focus();
      }
      renderGlobalSearchResults(chip.dataset.q || "");
    });
  });

  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      openSearchModal();
    } else if (
      e.key === "/" &&
      !e.target.closest("input, textarea, select, [contenteditable]")
    ) {
      e.preventDefault();
      openSearchModal();
    } else if (e.key === "Escape" && searchModal && !searchModal.hidden) {
      closeSearchModal();
    }
  });

  // ---------- 3. COMBOS & KITCHEN EMBERS ----------
  const combosGrid = $("#combos-grid");
  if (combosGrid) {
    DATA.combos.forEach((c) => {
      const card = document.createElement("article");
      card.className = "combo-card";
      card.innerHTML = `
        <div class="combo-media" style="background:${c.bg}">
          <span class="combo-badge">${c.badge}</span>
          <img src="${c.img}" alt="${c.title}" loading="lazy" decoding="async" />
          <span class="combo-tag">${c.tag}</span>
          ${c.rating ? `<span class="combo-rating">${c.rating} ★${c.reviews ? ` | ${c.reviews}` : ""}</span>` : ""}
        </div>
        <div class="combo-body">
          <h3>${c.title}</h3>
          <p class="combo-sub">${c.sub}</p>
          <div class="combo-price-row">
            <div>
              <span class="combo-old">${DATA.brand.currency}${c.oldPrice.toLocaleString("en-IN")}</span>
              <strong class="combo-now">${DATA.brand.currency}${c.price.toLocaleString("en-IN")}</strong>
            </div>
            <span class="combo-save">Save ${DATA.brand.currency}${c.save.toLocaleString("en-IN")}</span>
          </div>
        </div>
      `;
      combosGrid.appendChild(card);
    });
  }

  // Pre-blurred ember glow sprite (from HOW-WE-MADE.md performance pass)
  function createGlowSprite(colorInner, colorOuter) {
    const sprite = document.createElement("canvas");
    sprite.width = 48;
    sprite.height = 48;
    const sctx = sprite.getContext("2d");
    const g = sctx.createRadialGradient(24, 24, 2, 24, 24, 24);
    g.addColorStop(0, colorInner);
    g.addColorStop(0.4, colorOuter);
    g.addColorStop(1, "rgba(0,0,0,0)");
    sctx.fillStyle = g;
    sctx.fillRect(0, 0, 48, 48);
    return sprite;
  }

  function initEmberCanvas(canvasId, count, mode = "fire") {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const sprite =
      mode === "fire"
        ? createGlowSprite("rgba(255,220,110,0.95)", "rgba(234,61,21,0.45)")
        : createGlowSprite("rgba(255,255,255,0.24)", "rgba(240,232,220,0.06)");

    const particles = Array.from({ length: count }, () => ({
      x: Math.random(),
      y: Math.random(),
      size: mode === "fire" ? 8 + Math.random() * 20 : 32 + Math.random() * 58,
      vy: mode === "fire" ? -(0.002 + Math.random() * 0.004) : -(0.001 + Math.random() * 0.002),
      vx: (Math.random() - 0.5) * 0.0015,
    }));

    let visible = false;
    const obs = new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
    });
    obs.observe(canvas);

    function resize() {
      canvas.width = canvas.clientWidth || 600;
      canvas.height = canvas.clientHeight || 400;
    }
    resize();
    window.addEventListener("resize", resize);

    function tick() {
      if (visible) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        for (const p of particles) {
          p.y += p.vy;
          p.x += p.vx;
          if (p.y < -0.1) {
            p.y = 1.1;
            p.x = Math.random();
          }
          ctx.drawImage(sprite, p.x * canvas.width - p.size / 2, p.y * canvas.height - p.size / 2, p.size, p.size);
        }
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }
  initEmberCanvas("kitchen-embers-canvas", 36, "fire");
  initEmberCanvas("fire-canvas", 32, "fire");
  initEmberCanvas("steam-canvas", 22, "steam");

  // ---------- 4. DINING STRIPS (MOBILE TAP VS SCROLL) ----------
  const stripsWrap = $("#dining-strips");
  let openStripIndex = 1; // Fresh Tadka open by default
  let tapLockedScrollY = null;

  if (stripsWrap) {
    DATA.diningStrips.forEach((s, idx) => {
      const el = document.createElement("div");
      el.className = `dining-strip ${idx === openStripIndex ? "is-open" : ""}`;
      el.style.backgroundColor = s.accent;
      el.innerHTML = `
        <img class="strip-bg-img" src="${s.img}" alt="${s.title}" loading="lazy" decoding="async" />
        <div class="strip-scrim"></div>
        <span class="strip-vertical-label">${s.label}</span>
        <div class="strip-open-content">
          <span class="strip-kicker">MOM'S KITCHEN</span>
          <h3>${s.title}</h3>
          <p>${s.sub}</p>
        </div>
      `;
      el.addEventListener("mouseenter", () => {
        if (window.innerWidth > 768) setOpenStrip(idx);
      });
      el.addEventListener("click", () => {
        setOpenStrip(idx);
        if (window.innerWidth <= 768) {
          tapLockedScrollY = window.scrollY;
        }
      });
      stripsWrap.appendChild(el);
    });
  }

  function setOpenStrip(idx) {
    openStripIndex = idx;
    $$(".dining-strip").forEach((el, i) => el.classList.toggle("is-open", i === idx));
  }

  window.addEventListener(
    "scroll",
    () => {
      if (window.innerWidth > 768) return;
      if (tapLockedScrollY !== null) {
        if (Math.abs(window.scrollY - tapLockedScrollY) < window.innerHeight * 0.33) return;
        tapLockedScrollY = null;
      }
      const targetY = window.innerHeight * 0.55;
      const stripEls = $$(".dining-strip");
      stripEls.forEach((el, idx) => {
        const rect = el.getBoundingClientRect();
        if (rect.top <= targetY && rect.bottom >= targetY && idx !== openStripIndex) {
          setOpenStrip(idx);
        }
      });
    },
    { passive: true }
  );

  // ---------- 5. FROM THE SPICE JAR TO YOUR TABLE (JOURNEY) ----------
  const journeyTrack = $("#journey-track");
  const journeyBarsEl = $("#journey-bars");
  const waveProgressPath = $("#journey-wave-progress");
  const journeySteps = DATA.journeySteps || [];
  let waveTotalLen = 0;

  if (waveProgressPath && typeof waveProgressPath.getTotalLength === "function") {
    waveTotalLen = waveProgressPath.getTotalLength();
    waveProgressPath.style.strokeDasharray = `${waveTotalLen}`;
    waveProgressPath.style.strokeDashoffset = `${waveTotalLen}`;
  }

  if (journeyTrack && journeySteps.length) {
    journeySteps.forEach((step, idx) => {
      const card = document.createElement("article");
      card.className = `journey-card ${idx % 2 === 1 ? "is-even" : "is-odd"} ${idx === 0 ? "is-active" : ""}`;
      card.innerHTML = `
        <div class="journey-node-wrap">
          <span class="journey-stage-pill">${step.pill}</span>
          <span class="journey-node-dot">${step.node}</span>
        </div>
        <div class="journey-photo">
          <img src="${step.img}" alt="${step.title}" loading="lazy" decoding="async" />
        </div>
        <span class="journey-card-kicker">${step.kicker}</span>
        <h3>${step.title}</h3>
        <p>${step.desc}</p>
      `;
      card.addEventListener("click", () => scrollToJourneyStep(idx));
      journeyTrack.appendChild(card);

      if (journeyBarsEl) {
        const bar = document.createElement("span");
        bar.className = `j-bar ${idx === 0 ? "is-active" : ""}`;
        journeyBarsEl.appendChild(bar);
      }
    });
  }

  // Pinned horizontal journey reel
  const journeyPin = $("#journey-pin-outer");
  const progressNum = $("#journey-progress-num");
  let reelTop = 0;
  let reelSpan = 1;
  let maxTrackX = 0;
  let currentTrackX = 0;
  let lastJourneyIdx = -1;

  function measureJourneyReel() {
    if (!journeyPin || !journeyTrack) return;
    maxTrackX = Math.max(0, journeyTrack.scrollWidth - window.innerWidth + 120);
    const desiredHeight = Math.round(window.innerHeight + Math.max(520, maxTrackX * 1.15));
    journeyPin.style.height = `${Math.max(window.innerHeight * 1.8, desiredHeight)}px`;
    reelTop = journeyPin.getBoundingClientRect().top + window.scrollY;
    reelSpan = Math.max(1, journeyPin.offsetHeight - window.innerHeight);
  }
  measureJourneyReel();
  window.addEventListener("load", measureJourneyReel);
  window.addEventListener("resize", measureJourneyReel);
  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(() => measureJourneyReel()).observe(document.body);
  }

  function scrollToJourneyStep(idx) {
    measureJourneyReel();
    const frac = journeySteps.length > 1 ? idx / (journeySteps.length - 1) : 0;
    window.scrollTo({ top: reelTop + frac * reelSpan, behavior: "smooth" });
  }

  // Pointer drag horizontally to scrub the journey reel
  const journeySticky = $(".journey-pin-sticky");
  if (journeySticky && journeyPin) {
    let draggingReel = false;
    let dragStartX = 0;
    let dragStartScrollY = 0;
    journeySticky.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".journey-card")) return;
      draggingReel = true;
      dragStartX = e.clientX;
      dragStartScrollY = window.scrollY;
      journeySticky.setPointerCapture(e.pointerId);
    });
    journeySticky.addEventListener("pointermove", (e) => {
      if (!draggingReel) return;
      const dx = e.clientX - dragStartX;
      window.scrollTo({ top: dragStartScrollY - dx * 1.4, behavior: "instant" });
    });
    const endReelDrag = () => { draggingReel = false; };
    journeySticky.addEventListener("pointerup", endReelDrag);
    journeySticky.addEventListener("pointercancel", endReelDrag);
  }

  function animateJourneyReel() {
    if (journeyPin && journeyTrack && journeySteps.length) {
      reelTop = journeyPin.getBoundingClientRect().top + window.scrollY;
      const rawP = (window.scrollY - reelTop) / reelSpan;
      const p = Math.max(0, Math.min(1, rawP));
      const targetX = -p * maxTrackX;

      if (Math.abs(targetX - currentTrackX) > 0.25) {
        currentTrackX += (targetX - currentTrackX) * 0.14;
        journeyTrack.style.transform = `translate3d(${currentTrackX.toFixed(1)}px, 0, 0)`;
      }

      // Draw golden wave curve smoothly with scroll progress
      if (waveProgressPath && waveTotalLen > 0) {
        waveProgressPath.style.strokeDashoffset = `${(waveTotalLen * (1 - p)).toFixed(1)}`;
      }

      const activeIdx = Math.min(journeySteps.length - 1, Math.max(0, Math.round(p * (journeySteps.length - 1))));
      if (activeIdx !== lastJourneyIdx) {
        lastJourneyIdx = activeIdx;
        $$(".journey-card", journeyTrack).forEach((card, i) => {
          card.classList.toggle("is-active", i === activeIdx);
          card.classList.toggle("is-done", i < activeIdx);
        });
        if (journeyBarsEl) {
          $$(".j-bar", journeyBarsEl).forEach((bar, i) => {
            bar.classList.toggle("is-active", i === activeIdx);
            bar.classList.toggle("is-done", i < activeIdx);
          });
        }
        if (progressNum) progressNum.textContent = journeySteps[activeIdx].node;
      }
    }
    requestAnimationFrame(animateJourneyReel);
  }
  requestAnimationFrame(animateJourneyReel);

  // Jelly Ribbon subtle sway
  const jellyBg = $("#jelly-ribbon-bg");
  const jellyPath = $("#jelly-ribbon-path");
  let jellyPhase = 0;
  function animateJelly() {
    if (jellyBg && jellyPath) {
      jellyPhase += 0.03;
      const y1 = 55 + Math.sin(jellyPhase) * 10;
      const y2 = 65 + Math.cos(jellyPhase * 0.8) * 10;
      jellyBg.setAttribute("d", `M-20,60 Q360,${y1} 720,60 T1460,${y2}`);
      jellyPath.setAttribute("d", `M-20,66 Q360,${y1 + 6} 720,66 T1460,${y2 + 6}`);
    }
    requestAnimationFrame(animateJelly);
  }
  requestAnimationFrame(animateJelly);

  // ---------- 6. OFFERS SLIDER ----------
  let offerIdx = 0;
  const offerCardEl = $("#offer-card");
  const offerDotsEl = $("#offer-dots");

  function renderOffer() {
    if (!offerCardEl || !offerDotsEl) return;
    const o = DATA.offers[offerIdx];
    offerCardEl.innerHTML = `
      <div>
        <span class="offer-kicker">${o.kicker}</span>
        <h3 class="offer-title">${o.title}</h3>
        <div class="offer-sub">${o.sub}</div>
        <div class="offer-pill">${o.pill}</div>
        <div class="offer-actions">
          <a href="#booking" class="btn-cta-gold">${o.cta}</a>
          <span style="font-family:var(--font-script);font-size:20px;">${o.note}</span>
        </div>
      </div>
      <div class="offer-visual">
        <img src="${o.img}" alt="${o.title}" loading="lazy" decoding="async" />
        <div class="offer-seal">
          <small>${o.badgeTop}</small>
          <strong>${o.badgeMain}</strong>
        </div>
      </div>
    `;
    offerDotsEl.innerHTML = "";
    DATA.offers.forEach((_, i) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = `offer-dot ${i === offerIdx ? "is-active" : ""}`;
      dot.setAttribute("aria-label", `Offer ${i + 1}`);
      dot.addEventListener("click", () => {
        offerIdx = i;
        renderOffer();
      });
      offerDotsEl.appendChild(dot);
    });
  }
  $("#offer-prev")?.addEventListener("click", () => {
    offerIdx = (offerIdx - 1 + DATA.offers.length) % DATA.offers.length;
    renderOffer();
  });
  $("#offer-next")?.addEventListener("click", () => {
    offerIdx = (offerIdx + 1) % DATA.offers.length;
    renderOffer();
  });
  renderOffer();

  // ---------- 7. THE MENU BOOK (SCROLL-DRIVEN 3D PAGE TURNS) ----------
  const bookEl = $("#book-3d");
  const chipsEl = $("#chapter-chips");
  const menuPinOuter = $("#menu-pin-outer");
  const chapters = DATA.menuChapters;
  const leaves = [];

  if (bookEl && chipsEl) {
    // Each leaf turns to reveal the next chapter
    for (let i = 0; i < chapters.length - 1; i++) {
      const leftCh = chapters[i];
      const rightCh = chapters[i + 1];
      const leaf = document.createElement("div");
      leaf.className = "book-leaf";
      leaf.style.zIndex = String(chapters.length - i);

      // Front face (right page before turn)
      const front = document.createElement("div");
      if (i === 0) {
        const cornerSvg = `<svg viewBox="0 0 36 36" fill="none" aria-hidden="true"><path d="M2 34V10C2 5.58 5.58 2 10 2h24" stroke="currentColor" stroke-width="1.6"/><path d="M8 28V14c0-3.31 2.69-6 6-6h14" stroke="currentColor" stroke-width="1" opacity="0.65"/><circle cx="10" cy="10" r="2.2" fill="currentColor"/></svg>`;
        const coverImg = leftCh.photo || "assets/images/veg-thali.jpg";
        front.className = "book-face cover-front";
        front.innerHTML = `
          <div class="cover-frame" aria-hidden="true">
            <span class="cover-corner is-tl">${cornerSvg}</span>
            <span class="cover-corner is-tr">${cornerSvg}</span>
            <span class="cover-corner is-bl">${cornerSvg}</span>
            <span class="cover-corner is-br">${cornerSvg}</span>
          </div>
          <div class="cover-mandala" aria-hidden="true"></div>
          <span class="cover-kicker">✦ &nbsp;शुद्ध शाकाहारी · EST. GURUGRAM&nbsp; ✦</span>
          <div class="cover-medallion">
            <img src="${coverImg}" alt="Mom's Kitchen signature homestyle thali" />
            <span class="cover-veg-seal"><i aria-hidden="true"></i>PURE VEG</span>
          </div>
          <h3>${leftCh.title}</h3>
          <div class="cover-divider" aria-hidden="true"><span></span><b>◆</b><span></span></div>
          <p>${leftCh.subtitle}</p>
          <span class="cover-open-hint">Open Menu →</span>
        `;
      } else {
        front.className = "book-face";
        front.innerHTML = renderRightMenuPage(leftCh);
      }

      // Back face (left page after turn, shows photo for rightCh)
      const back = document.createElement("div");
      back.className = "book-face back";
      back.innerHTML = `
        <div class="page-photo-box rich-plate-frame">
          <img src="${rightCh.photo}" alt="${rightCh.title}" loading="lazy" decoding="async" />
        </div>
        <div class="page-left-meta">
          <span class="page-left-zh">${rightCh.zh}</span>
          <span class="page-left-count">${(rightCh.items || []).length} DISHES</span>
        </div>
        <h3 class="page-left-title">${rightCh.title}</h3>
        <p class="page-left-sub">${rightCh.tagline}</p>
        <p class="page-left-hint">Tap <strong>+</strong> beside any dish on the right to add it straight to your cart.</p>
      `;

      leaf.appendChild(front);
      leaf.appendChild(back);
      bookEl.appendChild(leaf);
      leaves.push(leaf);
    }

    // Final backplate right page for the last chapter
    const lastPage = document.createElement("div");
    lastPage.className = "book-leaf";
    lastPage.style.zIndex = "0";
    lastPage.innerHTML = `<div class="book-face">${renderRightMenuPage(chapters[chapters.length - 1])}</div>`;
    bookEl.appendChild(lastPage);

    chapters.forEach((ch, idx) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = `chapter-chip ${idx === 0 ? "is-active" : ""}`;
      chip.textContent = ch.chip;
      chip.addEventListener("click", () => goToChapter(idx));
      chipsEl.appendChild(chip);
    });
  }

  function renderRightMenuPage(ch) {
    const items = ch.items || [];
    const isTwoCol = items.length > 8;
    const findDishId = (name) => {
      const match = dishByName.get(String(name || "").trim().toLowerCase());
      return match ? match.id : "";
    };
    return `
      <div class="page-right-head">
        <span class="zh-stamp">${ch.zh}</span>
        <div>
          <small style="font-size:10px;font-weight:800;letter-spacing:0.14em;color:var(--muted);">${ch.chapterNum}</small>
          <h4>${ch.title}</h4>
        </div>
      </div>
      <div class="menu-items-grid ${isTwoCol ? "is-two-col" : ""}">
      ${items
        .map((item) => {
          const did = findDishId(item.name);
          return `
        <div class="menu-item-row ${isTwoCol ? "is-compact" : ""}">
          <div class="menu-item-top">
            <span class="${item.veg ? "dot-veg" : "dot-nonveg"}"></span>
            <span class="menu-item-name">${item.name}</span>
            <span class="menu-leader"></span>
            <span class="menu-item-price">${item.price}</span>
            ${did ? `<button type="button" class="book-add-btn" data-book-add="${did}" aria-label="Add ${item.name} to cart" title="Add to cart">+</button>` : ""}
          </div>
          <div class="menu-item-desc">${item.desc}</div>
        </div>
      `;
        })
        .join("")}
      </div>
    `;
  }

  // Shoppable + buttons inside the Menu Book
  bookEl?.addEventListener("click", (e) => {
    const addBtn = e.target.closest("[data-book-add]");
    if (!addBtn) return;
    e.stopPropagation();
    const id = addBtn.dataset.bookAdd;
    if (id && window.MK_ADD_TO_TABLE) {
      window.MK_ADD_TO_TABLE(id);
      addBtn.classList.add("is-added");
      addBtn.textContent = "✓";
      setTimeout(() => {
        addBtn.classList.remove("is-added");
        addBtn.textContent = "+";
      }, 900);
    }
  });

  let bookTop = 0;
  let bookSpan = 1;
  let bookProgress = 0;
  let userSelectedChapter = 0;

  function measureBook() {
    if (!menuPinOuter) return;
    bookTop = menuPinOuter.offsetTop;
    bookSpan = Math.max(1, menuPinOuter.offsetHeight - window.innerHeight);
  }
  measureBook();
  window.addEventListener("resize", measureBook);

  function goToChapter(idx) {
    const clamped = Math.max(0, Math.min(leaves.length, idx));
    userSelectedChapter = clamped;
    $$(".chapter-chip").forEach((c, i) => c.classList.toggle("is-active", i === clamped));
  }

  // Hover-to-scroll on desktop: wheel flips Menu Book pages ONLY when cursor is over the book.
  // Scrolling on white space outside the book always moves the whole website normally.
  let bookWheelLockUntil = 0;
  bookEl?.addEventListener(
    "wheel",
    (e) => {
      if (window.innerWidth <= 768 || !leaves.length) return;
      if (Math.abs(e.deltaY) < 6) return;
      const cur = userSelectedChapter !== null ? userSelectedChapter : Math.round(bookProgress);
      const goingDown = e.deltaY > 0;
      const next = goingDown ? cur + 1 : cur - 1;
      // At the first or last page, release wheel back to normal page scrolling
      if (next < 0 || next > leaves.length) return;
      e.preventDefault();
      e.stopPropagation();
      const now = Date.now();
      if (now < bookWheelLockUntil) return;
      bookWheelLockUntil = now + 300;
      goToChapter(next);
    },
    { passive: false }
  );

  $("#book-prev")?.addEventListener("click", () => {
    const cur = userSelectedChapter !== null ? userSelectedChapter : Math.round(bookProgress);
    goToChapter(Math.max(0, cur - 1));
  });
  $("#book-next")?.addEventListener("click", () => {
    const cur = userSelectedChapter !== null ? userSelectedChapter : Math.round(bookProgress);
    goToChapter(Math.min(leaves.length, cur + 1));
  });

  function animateBook() {
    if (menuPinOuter && leaves.length) {
      const p =
        userSelectedChapter !== null
          ? userSelectedChapter
          : Math.max(0, Math.min(1, (window.scrollY - bookTop) / bookSpan)) * leaves.length;
      if (Math.abs(p - bookProgress) > 0.002) {
        bookProgress += (p - bookProgress) * 0.14;
        leaves.forEach((leaf, i) => {
          const rawT = Math.max(0, Math.min(1, (bookProgress - i) / 0.85));
          const t = rawT < 0.01 ? 0 : rawT > 0.99 ? 1 : rawT;
          if (t === 0 || t === 1) {
            // Flat pages use zero Z-depth for pixel-sharp text
            leaf.style.transform = `rotateY(${-180 * t}deg)`;
            leaf.style.zIndex = t === 1 ? String(i + 1) : String(leaves.length - i);
          } else {
            const lift = Math.sin(Math.PI * t) * 18;
            leaf.style.transform = `translateZ(${lift.toFixed(1)}px) rotateY(${(-180 * t).toFixed(2)}deg)`;
            leaf.style.zIndex = String(leaves.length + 5);
          }
        });

        const activeChip = Math.min(chapters.length - 1, Math.round(bookProgress));
        $$(".chapter-chip").forEach((c, idx) => c.classList.toggle("is-active", idx === activeChip));
      }
    }
    requestAnimationFrame(animateBook);
  }
  requestAnimationFrame(animateBook);

  // ---------- 8. TADKA & DUM WIPE (HOVER FOLLOW + MOBILE TOUCH + AUTO RESUME) ----------
  const wipeFrame = $("#wipe-frame");
  const wipeFire = $("#wipe-fire-layer");
  const wipeDivider = $("#wipe-divider");
  let wipePct = 50;
  let wipeTargetPct = 50;
  let wipePhase = 0;
  let wipeManual = false;
  let wipeResumeTimer = null;

  function setWipe(pct) {
    wipePct = Math.max(6, Math.min(94, pct));
    if (wipeFire) wipeFire.style.clipPath = `inset(0 ${100 - wipePct}% 0 0)`;
    if (wipeDivider) {
      wipeDivider.style.left = `${wipePct}%`;
      wipeDivider.setAttribute("aria-valuenow", String(Math.round(wipePct)));
    }
  }

  function resumeAutoSweep() {
    wipeManual = false;
    // Match sine phase to current position so auto-sweep resumes with ZERO jump
    const normalized = Math.max(-1, Math.min(1, (wipePct - 50) / 30));
    wipePhase = Math.asin(normalized);
  }

  function updateWipeFromClientX(clientX) {
    if (!wipeFrame) return;
    const rect = wipeFrame.getBoundingClientRect();
    if (!rect.width) return;
    wipeTargetPct = Math.max(6, Math.min(94, ((clientX - rect.left) / rect.width) * 100));
  }

  function autoSweepWipe() {
    if (!wipeManual) {
      wipePhase += 0.016;
      wipeTargetPct = 50 + Math.sin(wipePhase) * 30;
    }
    // Silky smooth follow (fast on mouse/touch, gentle on auto-sweep)
    const ease = wipeManual ? 0.24 : 0.08;
    setWipe(wipePct + (wipeTargetPct - wipePct) * ease);
    requestAnimationFrame(autoSweepWipe);
  }
  requestAnimationFrame(autoSweepWipe);

  if (wipeFrame && wipeDivider) {
    // Desktop: line smoothly follows mouse anywhere inside box, resumes auto-sweep on leave
    wipeFrame.addEventListener("pointerenter", (e) => {
      if (e.pointerType !== "mouse") return;
      clearTimeout(wipeResumeTimer);
      wipeManual = true;
      updateWipeFromClientX(e.clientX);
    });
    wipeFrame.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      clearTimeout(wipeResumeTimer);
      wipeManual = true;
      updateWipeFromClientX(e.clientX);
    });
    wipeFrame.addEventListener("pointerleave", (e) => {
      if (e.pointerType !== "mouse") return;
      clearTimeout(wipeResumeTimer);
      resumeAutoSweep();
    });

    // Mobile / Touch: drag anywhere inside #wipe-frame horizontally (vertical scroll still works!)
    let touchActive = false;
    let touchStartX = 0;
    let touchStartY = 0;
    let touchLockedHoriz = false;

    wipeFrame.addEventListener("touchstart", (e) => {
      const t = e.touches[0];
      if (!t) return;
      clearTimeout(wipeResumeTimer);
      touchActive = true;
      touchLockedHoriz = Boolean(e.target.closest("#wipe-divider"));
      touchStartX = t.clientX;
      touchStartY = t.clientY;
      if (touchLockedHoriz) {
        wipeManual = true;
        updateWipeFromClientX(t.clientX);
      }
    }, { passive: true });

    wipeFrame.addEventListener("touchmove", (e) => {
      if (!touchActive) return;
      const t = e.touches[0];
      if (!t) return;
      const dx = Math.abs(t.clientX - touchStartX);
      const dy = Math.abs(t.clientY - touchStartY);
      if (!touchLockedHoriz && dx > 6 && dx > dy) {
        touchLockedHoriz = true;
      }
      if (touchLockedHoriz) {
        if (e.cancelable) e.preventDefault();
        wipeManual = true;
        updateWipeFromClientX(t.clientX);
      }
    }, { passive: false });

    const endTouchWipe = () => {
      if (!touchActive) return;
      touchActive = false;
      touchLockedHoriz = false;
      clearTimeout(wipeResumeTimer);
      wipeResumeTimer = setTimeout(resumeAutoSweep, 1400);
    };
    wipeFrame.addEventListener("touchend", endTouchWipe, { passive: true });
    wipeFrame.addEventListener("touchcancel", endTouchWipe, { passive: true });

    // Keyboard accessibility on divider handle
    wipeDivider.addEventListener("keydown", (e) => {
      clearTimeout(wipeResumeTimer);
      if (e.key === "ArrowLeft") {
        wipeManual = true;
        wipeTargetPct = Math.max(6, wipeTargetPct - 6);
        wipeResumeTimer = setTimeout(resumeAutoSweep, 2000);
      }
      if (e.key === "ArrowRight") {
        wipeManual = true;
        wipeTargetPct = Math.min(94, wipeTargetPct + 6);
        wipeResumeTimer = setTimeout(resumeAutoSweep, 2000);
      }
    });
  }

  // ---------- 9. EVERY NIGHT HAS A MOOD ----------
  const nightsTrack = $("#nights-track");
  const nightsMarquee = $("#nights-marquee-wrap");
  if (nightsTrack && nightsMarquee) {
    const doubled = [...DATA.barNights, ...DATA.barNights];
    doubled.forEach((n) => {
      const card = document.createElement("article");
      card.className = "night-card";
      card.innerHTML = `
        <div class="night-photo" style="background:${n.bg}">
          <img src="${n.img}" alt="${n.title}" loading="lazy" decoding="async" />
          <span class="night-pill">${n.pill}</span>
        </div>
        <div class="night-bar">
          <h3>${n.title}</h3>
          <span class="night-arrow" aria-hidden="true">↗</span>
        </div>
        <div class="night-details">
          <div class="night-when-row"><span>When</span><strong>${n.when}</strong></div>
          <p style="margin:0;color:var(--muted);line-height:1.45;">${n.desc}</p>
        </div>
      `;
      card.addEventListener("click", () => {
        const wasOpen = card.classList.contains("is-open");
        $$(".night-card", nightsTrack).forEach((c) => c.classList.remove("is-open"));
        if (!wasOpen) {
          card.classList.add("is-open");
          nightsMarquee.classList.add("is-paused");
        } else {
          nightsMarquee.classList.remove("is-paused");
        }
      });
      nightsTrack.appendChild(card);
    });

    nightsMarquee.addEventListener("mouseenter", () => nightsMarquee.classList.add("is-paused"));
    nightsMarquee.addEventListener("mouseleave", () => {
      if (!$(".night-card.is-open", nightsTrack)) {
        nightsMarquee.classList.remove("is-paused");
      }
    });
  }

  // ---------- 10. BOOKING CARD & 3D VENUE MODAL ----------
  const dateChipsEl = $("#date-chips");
  const timeChipsEl = $("#time-chips");
  const zoneChipsEl = $("#zone-chips");
  const bookingState = {
    dateLabel: "",
    time: "19:30",
    zoneId: (DATA.seatZones.find((z) => z.id === "delivery") || DATA.seatZones[0]).id,
    guests: 10,
    hasPreorder: false,
  };

  if (dateChipsEl) {
    const today = new Date();
    for (let i = 0; i < 7; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() + i);
      const dayHours = DATA.hours[d.getDay()];
      const label = i === 0 ? "Today" : d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric" });
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "book-chip";
      btn.textContent = dayHours ? label : `${label} (Closed)`;
      btn.disabled = !dayHours;
      if (dayHours && !bookingState.dateLabel) {
        bookingState.dateLabel = label;
        btn.classList.add("is-active");
      }
      btn.addEventListener("click", () => {
        bookingState.dateLabel = label;
        $$(".book-chip", dateChipsEl).forEach((b) => b.classList.remove("is-active"));
        btn.classList.add("is-active");
        updateLiveBookingTicket();
      });
      dateChipsEl.appendChild(btn);
    }
  }

  if (timeChipsEl) {
    ["18:00", "19:30", "20:30", "21:30", "22:15"].forEach((t) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `book-chip ${t === bookingState.time ? "is-active" : ""}`;
      btn.textContent = t;
      btn.addEventListener("click", () => {
        bookingState.time = t;
        $$(".book-chip", timeChipsEl).forEach((b) => b.classList.remove("is-active"));
        btn.classList.add("is-active");
        updateLiveBookingTicket();
      });
      timeChipsEl.appendChild(btn);
    });
  }

  function renderZoneChips() {
    if (!zoneChipsEl) return;
    zoneChipsEl.innerHTML = "";
    DATA.seatZones.forEach((z) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `zone-chip ${z.id === bookingState.zoneId ? "is-active" : ""}`;
      btn.innerHTML = `
        <img src="${z.img}" alt="${z.label}" loading="lazy" decoding="async" />
        <div><strong>${z.label}</strong><small>${z.sub}</small></div>
      `;
      btn.addEventListener("click", () => selectZone(z.id));
      zoneChipsEl.appendChild(btn);
    });
  }

  function selectZone(zoneId) {
    bookingState.zoneId = zoneId;
    renderZoneChips();
    const zone = DATA.seatZones.find((z) => z.id === zoneId) || DATA.seatZones[0];
    const zImg = $("#booking-zone-img");
    const zLbl = $("#booking-zone-label");
    const zSub = $("#booking-zone-sub");
    if (zImg) zImg.src = zone.img;
    if (zLbl) zLbl.textContent = zone.label.toUpperCase();
    if (zSub) zSub.textContent = zone.sub;

    // Show schedule fields ONLY for Scheduled Slot / Party Catering
    const needsSchedule = zoneId === "scheduled" || zoneId === "catering";
    const schedWrap = $("#schedule-fields");
    if (schedWrap) schedWrap.hidden = !needsSchedule;
    const servWrap = $("#servings-group");
    if (servWrap) servWrap.hidden = zoneId !== "catering";

    // Hide Delivery Address when picking up at counter
    const addrWrap = $("#delivery-address-group");
    if (addrWrap) addrWrap.hidden = zoneId === "pickup";

    updateLiveBookingTicket();
  }
  renderZoneChips();
  selectZone(bookingState.zoneId);

  $("#guests-minus")?.addEventListener("click", () => {
    bookingState.guests = Math.max(1, bookingState.guests - 1);
    $("#guests-count").textContent = String(bookingState.guests);
    updateLiveBookingTicket();
  });
  $("#guests-plus")?.addEventListener("click", () => {
    bookingState.guests = Math.min(20, bookingState.guests + 1);
    $("#guests-count").textContent = String(bookingState.guests);
    updateLiveBookingTicket();
  });

  function attachPreorderToBooking() {
    const { total, count, lines } = getOrderSummary();
    bookingState.hasPreorder = count > 0;
    const banner = $("#preorder-banner");
    const line = $("#ticket-preorder-line");
    if (count > 0) {
      const names = lines.map((l) => `${l.qty}× ${l.dish.name}`).join(", ");
      $("#preorder-summary-text").textContent = ` · ${DATA.brand.currency}${total.toLocaleString("en-IN")} (${count} items)`;
      banner.hidden = false;
      line.textContent = `Pre-order · ${DATA.brand.currency}${total.toLocaleString("en-IN")} · ${names}`;
      line.hidden = false;
    } else {
      banner.hidden = true;
      line.hidden = true;
    }
    updateUpiQr();
  }
  $("#clear-preorder-btn")?.addEventListener("click", () => {
    bookingState.hasPreorder = false;
    $("#preorder-banner").hidden = true;
    $("#ticket-preorder-line").hidden = true;
  });

  // Payment method state (COD | UPI)
  const payCfg = Object.assign(
    { codEnabled: true, upiEnabled: true, upiId: "9336501063@yescred", payeeName: "Tisha Chhabra", note: "Scan with any UPI app, then enter the 12-digit UTR / Transaction ID below so we can verify your payment." },
    DATA.payment || {}
  );
  const sc = DATA.storeControls || {};
  if (sc.noticeBanner && String(sc.noticeBanner).trim()) {
    const noticeBar = document.createElement("div");
    noticeBar.className = "store-notice-bar";
    noticeBar.setAttribute("role", "status");
    noticeBar.textContent = String(sc.noticeBanner).trim();
    const formCol = document.querySelector("#booking .booking-form-col");
    if (formCol) formCol.prepend(noticeBar);
  }
  const codOn = sc.codEnabled !== false && payCfg.codEnabled !== false;
  const upiOn = sc.upiEnabled !== false && payCfg.upiEnabled !== false;
  if (sc.acceptingOrders === false) {
    const subBtn = $('#booking-form button[type="submit"]');
    if (subBtn) {
      subBtn.disabled = true;
      subBtn.style.opacity = "0.55";
      subBtn.style.cursor = "not-allowed";
    }
    const errEl = $("#booking-error");
    if (errEl) {
      errEl.style.color = "#ffb800";
      errEl.textContent = "Online orders are temporarily paused. Please check back shortly!";
    }
  }
  let selectedPayment = codOn ? "COD" : (upiOn ? "UPI" : "COD");
  bookingState.paymentMethod = selectedPayment;
  const upiPanel = $("#upi-payment-panel");
  const upiQrImg = $("#upi-qr-img");
  const upiQrAmt = $("#upi-qr-amount");
  const upiIdDisp = $("#upi-id-display");
  const upiNoteEl = $("#upi-note-text");
  const upiAppLink = $("#upi-open-app-link");
  const upiRefInput = $("#upi-ref-input");
  const upiCopyBtn = $("#upi-copy-btn");

  if (upiIdDisp) upiIdDisp.textContent = payCfg.upiId;
  if (upiNoteEl && payCfg.note) upiNoteEl.textContent = payCfg.note;

  // Hide disabled payment chips
  $$("#payment-chips .pay-chip").forEach((chip) => {
    if (chip.dataset.pay === "COD" && !codOn) chip.hidden = true;
    if (chip.dataset.pay === "UPI" && !upiOn) chip.hidden = true;
  });
  if (payCfg.codEnabled === false && payCfg.upiEnabled === false) {
    const grp = $("#payment-method-group");
    if (grp) grp.hidden = true;
  }

  function buildUpiUrl(amount) {
    const amtStr = Number(amount || 0) > 0 ? Number(amount).toFixed(2) : "";
    const params = new URLSearchParams({
      pa: payCfg.upiId || "9336501063@yescred",
      pn: payCfg.payeeName || "Tisha Chhabra",
      cu: "INR",
      tn: "Moms Kitchen Order",
    });
    if (amtStr) params.set("am", amtStr);
    return `upi://pay?${params.toString()}`;
  }

  // ---------- CHECKOUT PROMO / COUPON ENGINE ----------
  var appliedCoupon = null;
  const promoInput = $("#promo-code-input");
  const promoApplyBtn = $("#promo-apply-btn");
  const promoRemoveBtn = $("#promo-remove-btn");
  const promoMsgEl = $("#promo-msg");

  function computeCouponDiscount(coupon, subtotal) {
    if (!coupon || !coupon.active || subtotal <= 0) return 0;
    const minOrder = Number(coupon.minOrder) || 0;
    if (subtotal < minOrder) return 0;
    if (coupon.expires) {
      const today = new Date().toISOString().slice(0, 10);
      if (String(coupon.expires) < today) return 0;
    }
    let disc = 0;
    if (coupon.type === "percent") {
      disc = Math.round((subtotal * (Number(coupon.value) || 0)) / 100);
      const cap = Number(coupon.maxDiscount) || 0;
      if (cap > 0) disc = Math.min(disc, cap);
    } else {
      disc = Math.round(Number(coupon.value) || 0);
    }
    return Math.max(0, Math.min(disc, subtotal));
  }

  function getDiscountedTotal(subtotal) {
    const disc = computeCouponDiscount(appliedCoupon, subtotal);
    return {
      subtotal,
      discount: disc,
      finalTotal: Math.max(0, subtotal - disc),
      couponCode: disc > 0 && appliedCoupon ? String(appliedCoupon.code).toUpperCase() : "",
    };
  }

  function setPromoMsg(text, isOk = false) {
    if (!promoMsgEl) return;
    promoMsgEl.textContent = text || "";
    promoMsgEl.className = `promo-msg${text ? (isOk ? " is-ok" : " is-err") : ""}`;
  }

  promoApplyBtn?.addEventListener("click", async () => {
    const raw = String(promoInput?.value || "").trim().toUpperCase();
    if (!raw) return setPromoMsg("Enter a promo code first.");
    const list = Array.isArray(DATA.coupons) ? DATA.coupons : [];
    const found = list.find((c) => c && String(c.code || "").trim().toUpperCase() === raw);
    if (!found || !found.active) {
      appliedCoupon = null;
      updateLiveBookingTicket();
      if (selectedPayment === "UPI") updateUpiQr();
      return setPromoMsg("Invalid or inactive promo code.");
    }
    if (found.expires) {
      const today = new Date().toISOString().slice(0, 10);
      if (String(found.expires) < today) {
        return setPromoMsg(`Code ${raw} expired on ${found.expires}.`);
      }
    }
    const { total: subtotal, count } = getOrderSummary();
    if (count === 0) return setPromoMsg("Add dishes to your cart first.");
    const minOrder = Number(found.minOrder) || 0;
    if (subtotal < minOrder) {
      return setPromoMsg(`Minimum order ₹${minOrder} required for ${raw}.`);
    }
    if (found.firstOrderOnly) {
      const u = window.MK_AUTH?.getUser?.();
      if (!u) {
        return setPromoMsg("Please sign in with Google first to verify first-order eligibility.");
      }
      if (window.MK_DB?.fetchUserOrders) {
        const past = await window.MK_DB.fetchUserOrders(u.uid, u.email || "");
        if (past.length > 0) {
          return setPromoMsg(`${raw} is valid for first orders only.`);
        }
      }
    }
    appliedCoupon = found;
    const disc = computeCouponDiscount(found, subtotal);
    setPromoMsg(`✓ ${raw} applied — you save ₹${disc}!`, true);
    updateLiveBookingTicket();
    if (selectedPayment === "UPI") updateUpiQr();
  });

  promoRemoveBtn?.addEventListener("click", () => {
    appliedCoupon = null;
    if (promoInput) promoInput.value = "";
    setPromoMsg("");
    updateLiveBookingTicket();
    if (selectedPayment === "UPI") updateUpiQr();
  });

  function updateUpiQr() {
    if (!upiPanel) return;
    const { total } = getOrderSummary();
    const { finalTotal } = getDiscountedTotal(total);
    const upiUrl = buildUpiUrl(finalTotal);
    if (upiQrAmt) upiQrAmt.textContent = `${DATA.brand?.currency || "₹"}${Number(finalTotal || 0).toLocaleString("en-IN")}`;
    if (upiAppLink) upiAppLink.href = upiUrl;
    if (upiQrImg && selectedPayment === "UPI") {
      upiQrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=6&data=${encodeURIComponent(upiUrl)}`;
    }
  }

  function setPaymentMethod(method) {
    selectedPayment = method;
    bookingState.paymentMethod = method;
    $$("#payment-chips .pay-chip").forEach((chip) => {
      const active = chip.dataset.pay === method;
      chip.classList.toggle("is-active", active);
      chip.setAttribute("aria-checked", active ? "true" : "false");
    });
    if (upiPanel) upiPanel.hidden = method !== "UPI";
    if (method === "UPI") updateUpiQr();
    updateLiveBookingTicket();
  }

  $$("#payment-chips .pay-chip").forEach((chip) => {
    chip.addEventListener("click", () => setPaymentMethod(chip.dataset.pay));
  });

  upiCopyBtn?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(payCfg.upiId);
      upiCopyBtn.textContent = "Copied ✓";
    } catch {
      upiCopyBtn.textContent = payCfg.upiId;
    }
    setTimeout(() => (upiCopyBtn.textContent = "Copy"), 1600);
  });

  function updateLiveBookingTicket() {
    const zone = DATA.seatZones.find((z) => z.id === bookingState.zoneId);
    const { total, lines } = getOrderSummary();
    const isPickup = bookingState.zoneId === "pickup";
    const isScheduled = bookingState.zoneId === "scheduled" || bookingState.zoneId === "catering";

    const whenText = isScheduled
      ? `${bookingState.dateLabel || "Today"} · ${bookingState.time}`
      : isPickup
        ? "Ready in ~20 mins"
        : "35–45 mins";

    const tDate = $("#ticket-date");
    const tTime = $("#ticket-time");
    const tGuests = $("#ticket-guests");
    const tZone = $("#ticket-zone");
    const payEl = $("#ticket-payment");
    if (tDate) tDate.textContent = whenText;
    if (tTime) tTime.textContent = bookingState.time;
    if (tGuests) tGuests.textContent = `${bookingState.guests}`;
    if (tZone) tZone.textContent = zone ? zone.label : "Express Delivery";
    if (payEl) payEl.textContent = bookingState.paymentMethod === "UPI" ? "UPI QR Pay" : "Cash on Delivery";

    const sumList = $("#checkout-summary-items");
    const sumTotal = $("#checkout-summary-total");
    const discRow = $("#checkout-discount-row");
    const discLbl = $("#checkout-coupon-label");
    const discAmt = $("#checkout-discount-amt");
    const { discount, finalTotal, couponCode } = getDiscountedTotal(total);
    if (discRow) {
      discRow.hidden = !(discount > 0 && couponCode);
      if (discLbl) discLbl.textContent = couponCode;
      if (discAmt) discAmt.textContent = `−${DATA.brand?.currency || "₹"}${discount.toLocaleString("en-IN")}`;
    }
    if (sumTotal) sumTotal.textContent = `${DATA.brand?.currency || "₹"}${finalTotal.toLocaleString("en-IN")}`;
    if (sumList) {
      if (!lines.length) {
        sumList.innerHTML = `<p class="summary-empty">No dishes added yet. <a href="#set-table">Pick dishes from the menu →</a></p>`;
      } else {
        sumList.innerHTML = lines
          .map((l) => `<div class="summary-line"><span>${l.qty}× ${String(l.dish.name).replace(/</g, "&lt;")}</span><strong>${DATA.brand?.currency || "₹"}${(l.dish.price * l.qty).toLocaleString("en-IN")}</strong></div>`)
          .join("");
      }
    }
  }
  setPaymentMethod(selectedPayment);
  updateLiveBookingTicket();

  // Funnel tracking: fire checkoutViews once per session when #booking enters view
  const bookingSec = document.getElementById("booking");
  if (bookingSec && "IntersectionObserver" in window) {
    const fnObs = new IntersectionObserver((entries) => {
      if (entries.some((en) => en.isIntersecting)) {
        window.MK_DB?.trackFunnelEvent?.("checkoutViews");
        fnObs.disconnect();
      }
    }, { threshold: 0.25 });
    fnObs.observe(bookingSec);
  }

  $("#booking-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = $("#guest-name").value.trim();
    const phone = $("#guest-phone").value.trim();
    const address = ($("#guest-address")?.value || "").trim();
    const notes = ($("#guest-notes")?.value || "").trim();
    const upiRef = (upiRefInput?.value || "").trim();
    const consentBox = $("#order-consent-check");
    const err = $("#booking-error");
    const { total, count, lines } = getOrderSummary();

    if (sc.acceptingOrders === false) {
      err.style.color = "#ff6b6b";
      err.textContent = "Online orders are temporarily paused right now.";
      return;
    }
    if (consentBox && !consentBox.checked) {
      err.style.color = "#ff6b6b";
      err.textContent = "Please agree to the Terms of Service and Privacy Policy to place your order.";
      consentBox.focus();
      return;
    }

    if (count === 0 || !lines.length) {
      err.style.color = "#ff6b6b";
      err.textContent = "Please add at least one dish or combo before placing an order.";
      return;
    }
    if (bookingState.zoneId !== "pickup" && address.length < 6) {
      err.style.color = "#ff6b6b";
      err.textContent = "Please enter your delivery address.";
      $("#guest-address")?.focus();
      return;
    }
    const phoneDigits = phone.replace(/\D/g, "");
    if (!name || name.length > 100 || !/^[+\d\s()-]{7,25}$/.test(phone) || phoneDigits.length < 7 || phoneDigits.length > 15) {
      err.style.color = "#ff6b6b";
      err.textContent = "Please enter your name and a valid phone number (7–15 digits).";
      return;
    }
    if (selectedPayment === "UPI" && !/^[A-Za-z0-9-]{8,35}$/.test(upiRef)) {
      err.style.color = "#ff6b6b";
      err.textContent = "Please enter a valid UPI Transaction ID / UTR (8–35 letters or digits) after paying.";
      upiRefInput?.focus();
      return;
    }
    err.textContent = "";

    const finalizeOrder = async (user) => {
      const submitBtn = $("#booking-form button[type='submit']");
      if (submitBtn) submitBtn.disabled = true;
      const ref = `#MK-${Math.floor(1000 + Math.random() * 9000)}`;
      const zone = DATA.seatZones.find((z) => z.id === bookingState.zoneId);
      const { discount, finalTotal, couponCode } = getDiscountedTotal(total);
      const orderRecord = {
        ref,
        createdAt: new Date().toISOString(),
        customerName: name || user.displayName,
        email: user.email || "",
        uid: user.uid || "",
        phone,
        date: bookingState.dateLabel || "Today",
        time: bookingState.time,
        servings: bookingState.guests,
        fulfilment: zone ? zone.label : "Express Delivery",
        address: bookingState.zoneId === "pickup" ? "Counter Pickup" : address,
        notes,
        items: lines.map((l) => ({ name: l.dish.name, qty: l.qty, price: l.dish.price })),
        total: finalTotal,
        ...(couponCode ? { couponCode, discount } : {}),
        status: "Pending",
        paymentMethod: selectedPayment,
        paymentStatus: selectedPayment === "UPI" ? "Awaiting Verification" : "COD Pending",
        ...(selectedPayment === "UPI" ? { upiRef } : {}),
      };
      if (window.MK_STORE?.addOrder) {
        window.MK_STORE.addOrder(orderRecord);
      }
      let cloudId = null;
      if (window.MK_DB?.createOrderInFirestore) {
        cloudId = await window.MK_DB.createOrderInFirestore(orderRecord);
        if (cloudId) window.MK_DB?.trackFunnelEvent?.("ordersSubmitted");
      }
      $("#booking-stamp").hidden = false;
      $("#booking-stamp").textContent = "CONFIRMED";
      $("#ticket-ref").textContent = ref;
      const paySummary = selectedPayment === "UPI" ? `UPI ref ${upiRef} (awaiting verification)` : "Cash on Delivery";
      // Clear persisted cart & promo now that order is confirmed
      appliedCoupon = null;
      if (promoInput) promoInput.value = "";
      setPromoMsg("");
      Object.keys(tableOrder).forEach((k) => delete tableOrder[k]);
      saveCart();
      renderPickerList();
      renderCustomTable();
      const navCartBadge = $("#nav-cart-badge");
      if (navCartBadge) { navCartBadge.textContent = "0"; navCartBadge.hidden = true; }
      err.style.color = "#4ade80";
      err.textContent = cloudId
        ? `Order ${ref} confirmed (${paySummary}) for ${user.email || name}!`
        : `Order ${ref} saved locally (${paySummary}) for ${user.email || name}.`;
      if (submitBtn) submitBtn.disabled = false;
    };

    if (window.MK_AUTH && typeof window.MK_AUTH.requireGoogleLogin === "function") {
      window.MK_AUTH.requireGoogleLogin(finalizeOrder);
    } else {
      finalizeOrder({ displayName: name, email: "" });
    }
  });

  // 3D Venue Modal
  const venueModal = $("#venue-3d-modal");
  const openVenueModal = () => (venueModal.hidden = false);
  const closeVenueModal = () => (venueModal.hidden = true);
  $("#open-3d-btn")?.addEventListener("click", openVenueModal);
  $("#explore-venue-btn")?.addEventListener("click", openVenueModal);
  $("#booking-3d-btn")?.addEventListener("click", openVenueModal);
  $("#venue-modal-close")?.addEventListener("click", closeVenueModal);
  $("#venue-close-x")?.addEventListener("click", closeVenueModal);
  $$(".fp-zone").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectZone(btn.dataset.zone);
      closeVenueModal();
      $("#booking")?.scrollIntoView({ behavior: "smooth" });
    });
  });

  // ---------- 11. BOTTOM STICKY TICKER ----------
  const tickerTrack = $("#bottom-ticker-track");
  if (tickerTrack) {
    const items = [
      ...DATA.tickerItems,
      ...DATA.tickerItems,
      ...DATA.tickerItems,
      ...DATA.tickerItems,
    ];
    tickerTrack.innerHTML = items
      .map((t) => `<span>${t}</span><span class="ticker-star" aria-hidden="true">✦</span>`)
      .join("");
  }
})();

// ---------- SPLASH PRELOADER & CHOOSE BY CRAVING ----------
(() => {
  const splash = document.getElementById("splash-loader");
  if (splash) {
    setTimeout(() => {
      splash.classList.add("is-leaving");
      setTimeout(() => splash.classList.add("is-gone"), 900);
    }, 950);
  }

  const cravingWrap = document.getElementById("craving-items");
  if (!cravingWrap) return;

  const DATA = window.SITE_DATA;
  const cravings = (DATA?.tableCategories || []).map((cat) => {
    const sample = (DATA.tableDishes || []).find((d) => d.category === cat.id);
    return {
      label: cat.label
        .toLowerCase()
        .replace(/\b\w/g, (ch) => ch.toUpperCase()),
      img: sample?.img || "assets/images/veg-thali.jpg",
      catId: cat.id,
      catLabel: cat.label,
    };
  });
  cravings.push({
    label: "Menu Book",
    img: "assets/images/veg-paneer-butter.jpg",
    href: "#menu",
  });

  cravings.forEach((c) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "craving-btn";
    btn.innerHTML = `<img src="${c.img}" alt="${c.label}" loading="lazy" decoding="async" /><span>${c.label}</span>`;
    btn.addEventListener("click", () => {
      if (c.href) {
        document.querySelector(c.href)?.scrollIntoView({ behavior: "smooth" });
        return;
      }
      const tabs = document.querySelectorAll("#table-tabs .cat-tab");
      tabs.forEach((t) => {
        if (t.textContent.trim() === c.catLabel) t.click();
      });
      document.getElementById("set-table")?.scrollIntoView({ behavior: "smooth" });
    });
    cravingWrap.appendChild(btn);
  });
})();

// ---------- VIDEO-37391: SCROLL REVEALS, SPLASH SPARKS & COMBO BOOKING ----------
(() => {
  // Floating sparks in splash loader
  const splash = document.getElementById("splash-loader");
  if (splash) {
    for (let i = 0; i < 14; i++) {
      const sp = document.createElement("span");
      sp.className = "splash-spark";
      sp.style.left = `${44 + Math.random() * 12}%`;
      sp.style.setProperty("--sx", `${(Math.random() - 0.5) * 90}px`);
      sp.style.animationDelay = `${Math.random() * 1.4}s`;
      splash.appendChild(sp);
    }
  }

  document.querySelectorAll(".combo-card .combo-body").forEach((body) => {
    if (body.querySelector(".combo-add-btn")) return;
    const title = (body.querySelector("h3")?.textContent || "").trim();
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "combo-add-btn";
    btn.textContent = "Add to my order →";
    btn.addEventListener("click", () => {
      const match = (window.SITE_DATA?.tableDishes || []).find(
        (d) => d.name.toUpperCase() === title.toUpperCase()
      );
      if (match && window.MK_ADD_TO_TABLE) {
        window.MK_ADD_TO_TABLE(match.id);
      }
      document.getElementById("booking")?.scrollIntoView({ behavior: "smooth" });
    });
    body.appendChild(btn);
  });

  // Footer 3D link opens floorplan modal
  document.getElementById("footer-3d-link")?.addEventListener("click", (e) => {
    e.preventDefault();
    const modal = document.getElementById("venue-3d-modal");
    if (modal) modal.hidden = false;
  });

  // Smooth scroll-reveal observer across sections
  const targets = document.querySelectorAll(
    ".combo-card, .dining-section .section-header-center, .offer-card-wrap, .nights-card, .booking-card, .reveal"
  );
  targets.forEach((el) => el.classList.add("reveal"));

  const revObs = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          revObs.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12 }
  );
  targets.forEach((el) => revObs.observe(el));
})();

// ---------- META SPEC ANIMATIONS: COUNTER, FLY-TO-TABLE, AUTO-CYCLE, MAGNETIC ----------
(() => {
  // 1. Preloader 0 -> 100 counter
  const counterEl = document.getElementById("splash-counter");
  if (counterEl) {
    let pct = 0;
    const step = setInterval(() => {
      pct = Math.min(100, pct + Math.floor(6 + Math.random() * 12));
      counterEl.textContent = `${pct}%`;
      if (pct >= 100) clearInterval(step);
    }, 65);
  }

  // 2. Flying-to-table dish clone animation on every "+" click
  document.addEventListener("click", (e) => {
    const plusBtn = e.target.closest(".btn-plus");
    if (!plusBtn) return;
    const row = plusBtn.closest(".picker-item");
    const srcImg = row?.querySelector(".picker-thumb");
    const tableEl = document.getElementById("custom-table-surface");
    if (!srcImg || !tableEl) return;

    const start = srcImg.getBoundingClientRect();
    const end = tableEl.getBoundingClientRect();
    const clone = document.createElement("img");
    clone.src = srcImg.src;
    clone.className = "fly-dish-clone";
    clone.style.left = `${start.left}px`;
    clone.style.top = `${start.top}px`;
    clone.style.transform = "translate3d(0,0,0) scale(1)";
    document.body.appendChild(clone);

    const dx = end.left + end.width / 2 - (start.left + start.width / 2);
    const dy = end.top + end.height / 2 - (start.top + start.height / 2);

    requestAnimationFrame(() => {
      clone.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(1.25) rotate(16deg)`;
      clone.style.opacity = "0.18";
    });
    setTimeout(() => clone.remove(), 680);

    // Subtle rotation bump on the wooden table
    tableEl.style.transition = "transform 0.45s cubic-bezier(0.34, 1.56, 0.64, 1)";
    const angle = (Math.random() - 0.5) * 8;
    tableEl.style.transform = `rotate(${angle.toFixed(1)}deg)`;
    setTimeout(() => (tableEl.style.transform = "rotate(0deg)"), 380);
  });

  // 3. Added feedback on Hero "ADD TO YOUR TABLE" button
  const detailAddBtn = document.getElementById("detail-add-btn");
  if (detailAddBtn) {
    detailAddBtn.addEventListener("click", () => {
      detailAddBtn.classList.add("is-added");
      detailAddBtn.textContent = "ADDED TO YOUR TABLE ✓";
      setTimeout(() => detailAddBtn.classList.remove("is-added"), 950);
    });
  }

  // 4. Counting animation helper for #ticket-total
  const totalEl = document.getElementById("ticket-total");
  if (totalEl) {
    let lastVal = parseInt(totalEl.textContent.replace(/[^\d]/g, ""), 10) || 0;
    let isCounting = false;
    const obs = new MutationObserver(() => {
      if (isCounting) return;
      const target = parseInt(totalEl.textContent.replace(/[^\d]/g, ""), 10) || 0;
      if (target === lastVal) return;
      const from = lastVal;
      lastVal = target;
      const startTime = performance.now();
      const duration = 360;
      isCounting = true;
      const tick = (now) => {
        const t = Math.min(1, (now - startTime) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        const cur = Math.round(from + (target - from) * eased);
        totalEl.textContent = `₹${cur.toLocaleString("en-IN")}`;
        if (t < 1) {
          requestAnimationFrame(tick);
        } else {
          isCounting = false;
        }
      };
      requestAnimationFrame(tick);
    });
    obs.observe(totalEl, { childList: true });
  }

  // 5. Gentle auto-rotate on Hero table (pauses while hovering or viewing detail)
  const heroWrap = document.getElementById("hero");
  let heroPaused = false;
  if (heroWrap) {
    heroWrap.addEventListener("mouseenter", () => (heroPaused = true));
    heroWrap.addEventListener("mouseleave", () => (heroPaused = false));
  }
  setInterval(() => {
    const detail = document.getElementById("hero-dish-detail");
    if (heroPaused || (detail && !detail.hidden) || document.hidden) return;
    document.getElementById("hero-next")?.click();
  }, 5200);

  // 6. Auto-cycle Dining Strips on desktop (pauses on hover)
  const stripsWrap = document.getElementById("dining-strips");
  let stripsPaused = false;
  if (stripsWrap) {
    stripsWrap.addEventListener("mouseenter", () => (stripsPaused = true));
    stripsWrap.addEventListener("mouseleave", () => (stripsPaused = false));
    setInterval(() => {
      if (stripsPaused || window.innerWidth <= 768 || document.hidden) return;
      const strips = Array.from(stripsWrap.querySelectorAll(".dining-strip"));
      if (!strips.length) return;
      const curIdx = strips.findIndex((s) => s.classList.contains("is-open"));
      const next = (curIdx + 1) % strips.length;
      strips.forEach((s, i) => s.classList.toggle("is-open", i === next));
    }, 3400);
  }

  // 7. Reusable spring helper + micro-interactions (Magnetic, Search Expand, Tab Pill Glide, Progress, Velocity Tilt)
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hasFinePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  function createSpring({ stiffness = 0.18, damping = 0.72 } = {}) {
    let val = 0, vel = 0, target = 0, raf = 0, onTick = () => {};
    const step = () => {
      const force = (target - val) * stiffness;
      vel = (vel + force) * damping;
      val += vel;
      if (Math.abs(target - val) < 0.02 && Math.abs(vel) < 0.02) {
        val = target; vel = 0; raf = 0; onTick(val); return;
      }
      onTick(val);
      raf = requestAnimationFrame(step);
    };
    return {
      set(t, cb) {
        target = t;
        if (cb) onTick = cb;
        if (prefersReducedMotion) { val = t; vel = 0; onTick(val); return; }
        if (!raf) raf = requestAnimationFrame(step);
      },
      snap(t) { target = t; val = t; vel = 0; onTick(val); },
    };
  }

  // 1. Search Expand (#inline-search-wrap)
  const searchWrap = document.getElementById("inline-search-wrap");
  const searchInp = document.getElementById("inline-menu-search");
  if (searchWrap && searchInp) {
    searchWrap.addEventListener("click", () => {
      searchWrap.classList.add("is-open");
      setTimeout(() => searchInp.focus(), 40);
    });
    searchInp.addEventListener("blur", () => {
      if (!searchInp.value.trim()) searchWrap.classList.remove("is-open");
    });
    searchInp.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        searchInp.value = "";
        searchInp.dispatchEvent(new Event("input", { bubbles: true }));
        searchWrap.classList.remove("is-open");
        searchInp.blur();
      }
    });
  }

  // 3. Tab Pill Glide (#hero-cat-pills always, #table-tabs on desktop > 768px only)
  function attachTabPillGlide(containerSel, itemSel, disableOnMobile = false) {
    const wrap = document.querySelector(containerSel);
    if (!wrap) return;
    let pill = wrap.querySelector(":scope > .tab-pill");
    if (!pill) {
      pill = document.createElement("span");
      pill.className = "tab-pill";
      pill.setAttribute("aria-hidden", "true");
      wrap.prepend(pill);
    }
    const sync = () => {
      // Re-attach pill if the container was re-rendered via innerHTML = "" (e.g., #hero-cat-pills)
      if (!wrap.contains(pill)) {
        wrap.prepend(pill);
      }
      if (disableOnMobile && window.innerWidth <= 768) {
        pill.style.opacity = "0";
        return;
      }
      const active = wrap.querySelector(`${itemSel}.is-active`);
      if (!active) { pill.style.opacity = "0"; return; }
      const wr = wrap.getBoundingClientRect();
      const ar = active.getBoundingClientRect();
      const tx = ar.left - wr.left + wrap.scrollLeft;
      const ty = ar.top - wr.top + wrap.scrollTop;
      pill.style.width = `${ar.width}px`;
      pill.style.height = `${ar.height}px`;
      pill.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0)`;
      pill.style.opacity = "1";
      wrap.classList.add("has-glide");
    };
    const obs = new MutationObserver(() => requestAnimationFrame(sync));
    obs.observe(wrap, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    window.addEventListener("resize", () => requestAnimationFrame(sync));
    setTimeout(sync, 120);
  }
  attachTabPillGlide("#hero-cat-pills", ".hero-cat-pill", false);
  attachTabPillGlide("#table-tabs", ".cat-tab", true);
  attachTabPillGlide("#chapter-chips", ".chapter-chip", true);

  // 6. Magnetic Button (2 primary CTAs only, desktop fine pointer only)
  if (hasFinePointer && !prefersReducedMotion) {
    const magSelectors = ["#view-dish-btn", "#booking-form button[type='submit']"];
    magSelectors.forEach((sel) => {
      const btn = document.querySelector(sel);
      if (!btn) return;
      btn.classList.add("is-magnetic");
      const label = btn.querySelector("span") || btn;
      const sx = createSpring(), sy = createSpring();
      const lx = createSpring(), ly = createSpring();
      const applyBtn = () => { btn.style.transform = `translate3d(${(btn._mx || 0).toFixed(2)}px, ${(btn._my || 0).toFixed(2)}px, 0)`; };
      const applyLbl = () => { if (label !== btn) label.style.transform = `translate3d(${(label._lx || 0).toFixed(2)}px, ${(label._ly || 0).toFixed(2)}px, 0)`; };
      btn.addEventListener("mousemove", (e) => {
        const r = btn.getBoundingClientRect();
        const nx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (r.width / 2)));
        const ny = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (r.height / 2)));
        sx.set(nx * 5, (v) => { btn._mx = v; applyBtn(); });
        sy.set(ny * 5, (v) => { btn._my = v; applyBtn(); });
        lx.set(nx * 8, (v) => { label._lx = v; applyLbl(); });
        ly.set(ny * 8, (v) => { label._ly = v; applyLbl(); });
      });
      btn.addEventListener("mouseleave", () => {
        sx.set(0, (v) => { btn._mx = v; applyBtn(); });
        sy.set(0, (v) => { btn._my = v; applyBtn(); });
        lx.set(0, (v) => { label._lx = v; applyLbl(); });
        ly.set(0, (v) => { label._ly = v; applyLbl(); });
      });
    });
  }

  // 7. Button to Progress on checkout submit (#booking-form button[type="submit"])
  const submitBtn = document.querySelector("#booking-form button[type='submit']");
  const bookingErr = document.getElementById("booking-error");
  if (submitBtn) {
    submitBtn.classList.add("btn-progress");
    submitBtn.setAttribute("aria-live", "polite");
    const origHTML = submitBtn.innerHTML;
    let progTimer = null;

    const resetBtn = () => {
      clearInterval(progTimer);
      submitBtn.classList.remove("is-loading", "is-done", "is-error");
      submitBtn.style.setProperty("--prog", "0");
      submitBtn.style.width = "";
      submitBtn.innerHTML = origHTML;
    };

    document.getElementById("booking-form")?.addEventListener("submit", () => {
      // Lock button width so label swaps never cause layout shift
      const rect = submitBtn.getBoundingClientRect();
      submitBtn.style.width = `${rect.width}px`;
      submitBtn.classList.remove("is-done", "is-error");
      submitBtn.classList.add("is-loading");
      let p = 0.25;
      submitBtn.style.setProperty("--prog", String(p));
      clearInterval(progTimer);
      progTimer = setInterval(() => {
        p = Math.min(0.9, p + 0.08);
        submitBtn.style.setProperty("--prog", String(p));
      }, 140);

      // Watch #booking-error to resolve Done vs Error state
      setTimeout(() => {
        const txt = (bookingErr?.textContent || "").trim();
        const isOk = /confirmed|saved locally/i.test(txt);
        clearInterval(progTimer);
        if (isOk) {
          submitBtn.classList.remove("is-loading");
          submitBtn.classList.add("is-done");
          submitBtn.style.setProperty("--prog", "1");
          submitBtn.innerHTML = `<span>✓ Done</span>`;
          setTimeout(resetBtn, 1200);
        } else if (txt) {
          submitBtn.classList.remove("is-loading");
          submitBtn.classList.add("is-error");
          submitBtn.style.setProperty("--prog", "1");
          setTimeout(resetBtn, 1100);
        } else {
          setTimeout(resetBtn, 1400);
        }
      }, 650);
    });
  }

  // 8. Velocity Tilt on .journey-card during horizontal drag (fine pointer only)
  const jSticky = document.querySelector(".journey-pin-sticky");
  if (jSticky && hasFinePointer && !prefersReducedMotion) {
    let lastX = 0, lastT = 0, dragging = false;
    const tiltSpring = createSpring({ stiffness: 0.14, damping: 0.68 });
    const applyTilt = (deg) => {
      jSticky.querySelectorAll(".journey-card").forEach((c) => {
        c.style.rotate = `${deg.toFixed(2)}deg`;
      });
    };
    jSticky.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".journey-card")) return;
      dragging = true;
      lastX = e.clientX;
      lastT = performance.now();
    });
    jSticky.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const now = performance.now();
      const dt = Math.max(8, now - lastT);
      const vx = (e.clientX - lastX) / dt;
      lastX = e.clientX; lastT = now;
      const deg = Math.max(-6, Math.min(6, vx * 3.8));
      tiltSpring.set(deg, applyTilt);
    });
    const endTilt = () => {
      if (!dragging) return;
      dragging = false;
      tiltSpring.set(0, applyTilt);
    };
    jSticky.addEventListener("pointerup", endTilt);
    jSticky.addEventListener("pointercancel", endTilt);
  }
})();
