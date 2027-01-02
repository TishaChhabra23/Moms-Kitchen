// Dedicated Menu Page controller (menu.html)
// Shares mk_cart, DATA (auto-synced via site-store.js), and live Firestore config with index.html.
(() => {
  const DATA = window.SITE_DATA;
  if (!DATA) return;

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  // O(1) Dish Indexes
  const dishById = new Map();
  const dishByName = new Map();
  (DATA.tableDishes || []).forEach((d) => {
    if (d && d.id) dishById.set(d.id, d);
    if (d && d.name) dishByName.set(String(d.name).trim().toLowerCase(), d);
  });

  // Update dynamic stats in hero banner
  const dishCountEl = $("#menu-stat-dishes");
  const catCountEl = $("#menu-stat-cats");
  if (dishCountEl) dishCountEl.textContent = `${(DATA.tableDishes || []).length} Pure-Veg Dishes`;
  if (catCountEl) catCountEl.textContent = `${(DATA.tableCategories || []).length} Categories`;

  // ---------- MOBILE NAV BURGER ----------
  const navBurger = $("#nav-burger");
  const navLinks = $("#nav-links");
  if (navBurger && navLinks) {
    navBurger.addEventListener("click", () => {
      const open = navLinks.classList.toggle("is-open");
      navBurger.setAttribute("aria-expanded", String(open));
    });
    navLinks.querySelectorAll("a").forEach((a) =>
      a.addEventListener("click", () => {
        navLinks.classList.remove("is-open");
        navBurger.setAttribute("aria-expanded", "false");
      })
    );
  }

  // ---------- SHARED CART (mk_cart in localStorage) ----------
  const CART_KEY = "mk_cart";
  const readCart = () => {
    try {
      const parsed = JSON.parse(localStorage.getItem(CART_KEY) || "{}");
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  };
  const writeCart = (cart) => {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch {}
  };

  function syncCartUI() {
    const cart = readCart();
    let count = 0;
    let total = 0;
    Object.entries(cart).forEach(([id, qty]) => {
      const n = Math.max(0, Math.round(Number(qty) || 0));
      if (!n) return;
      count += n;
      const d = dishById.get(id);
      if (d) total += Number(d.price || 0) * n;
    });
    const badge = $("#nav-cart-badge");
    if (badge) {
      badge.textContent = String(count);
      badge.hidden = count === 0;
    }
    const barMeta = $("#menu-cart-summary");
    if (barMeta) {
      barMeta.textContent = count
        ? `${count} ${count === 1 ? "item" : "items"} in your cart · ₹${total.toLocaleString("en-IN")}`
        : "Your cart is empty — tap + beside any dish in the book above to add it.";
    }
  }

  function addToSharedCart(id) {
    if (!id || !dishById.has(id)) return;
    const cart = readCart();
    cart[id] = (Number(cart[id]) || 0) + 1;
    writeCart(cart);
    syncCartUI();
    window.MK_DB?.trackFunnelEvent?.("cartAdds");
  }

  window.MK_ADD_TO_TABLE = addToSharedCart;
  syncCartUI();
  window.addEventListener("storage", (e) => {
    if (e.key === CART_KEY) syncCartUI();
  });

  // ---------- MENU BOOK (OPEN THE BOOK) ----------
  const bookEl = $("#book-3d");
  const chipsEl = $("#chapter-chips");
  const chapters = DATA.menuChapters || [];
  const leaves = [];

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
            ${did ? (item.available === false
              ? `<button type="button" class="book-add-btn is-sold-out" disabled aria-label="${item.name} is sold out">OUT</button>`
              : `<button type="button" class="book-add-btn" data-book-add="${did}" aria-label="Add ${item.name} to cart" title="Add to cart">+</button>`) : ""}
          </div>
          <p class="menu-item-desc">${item.desc}</p>
        </div>`;
        })
        .join("")}
      </div>
    `;
  }

  if (bookEl && chipsEl && chapters.length) {
    for (let i = 0; i < chapters.length - 1; i++) {
      const leftCh = chapters[i];
      const rightCh = chapters[i + 1];
      const leaf = document.createElement("div");
      leaf.className = "book-leaf";
      leaf.style.zIndex = String(chapters.length - i);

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
            <img src="${coverImg}" alt="Mom's Kitchen signature homestyle thali" fetchpriority="high" decoding="async" />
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

    // Clicking the cover flips open to Chapter 1 (SABZIS)
    const coverEl = bookEl.querySelector(".book-face.cover-front");
    coverEl?.addEventListener("click", () => goToChapter(1));

    // Shoppable + buttons inside the book
    bookEl.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-book-add]");
      if (!btn) return;
      e.stopPropagation();
      const id = btn.getAttribute("data-book-add");
      addToSharedCart(id);
      btn.textContent = "✓";
      btn.classList.add("is-added");
      clearTimeout(btn._t);
      btn._t = setTimeout(() => {
        btn.textContent = "+";
        btn.classList.remove("is-added");
      }, 950);
    });
  }

  let bookProgress = 0;
  let userSelectedChapter = 0;

  function goToChapter(idx) {
    const clamped = Math.max(0, Math.min(leaves.length, idx));
    userSelectedChapter = clamped;
    $$(".chapter-chip").forEach((c, i) => c.classList.toggle("is-active", i === clamped));
    moveChipPill();
  }

  // Hover-to-scroll on desktop
  let bookWheelLockUntil = 0;
  bookEl?.addEventListener(
    "wheel",
    (e) => {
      if (window.innerWidth <= 768 || !leaves.length) return;
      if (Math.abs(e.deltaY) < 6) return;
      const cur = userSelectedChapter;
      const next = e.deltaY > 0 ? cur + 1 : cur - 1;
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

  $("#book-prev")?.addEventListener("click", () => goToChapter(userSelectedChapter - 1));
  $("#book-next")?.addEventListener("click", () => goToChapter(userSelectedChapter + 1));

  // Tab pill glide on #chapter-chips (desktop)
  let chipPill = null;
  function moveChipPill() {
    if (!chipsEl || window.innerWidth <= 768) return;
    if (!chipPill) {
      chipPill = document.createElement("span");
      chipPill.className = "tab-pill";
      chipPill.setAttribute("aria-hidden", "true");
      chipsEl.classList.add("has-glide");
      chipsEl.prepend(chipPill);
    }
    const active = chipsEl.querySelector(".chapter-chip.is-active");
    if (!active) return;
    const wr = chipsEl.getBoundingClientRect();
    const ar = active.getBoundingClientRect();
    chipPill.style.width = `${ar.width}px`;
    chipPill.style.transform = `translate3d(${ar.left - wr.left + chipsEl.scrollLeft}px, ${ar.top - wr.top}px, 0)`;
  }
  window.addEventListener("resize", () => requestAnimationFrame(moveChipPill));
  requestAnimationFrame(moveChipPill);

  function animateBook() {
    if (leaves.length && Math.abs(userSelectedChapter - bookProgress) > 0.002) {
      bookProgress += (userSelectedChapter - bookProgress) * 0.14;
      leaves.forEach((leaf, i) => {
        const rawT = Math.max(0, Math.min(1, (bookProgress - i) / 0.85));
        const t = rawT < 0.01 ? 0 : rawT > 0.99 ? 1 : rawT;
        if (t === 0 || t === 1) {
          leaf.style.transform = `rotateY(${-180 * t}deg)`;
          leaf.style.zIndex = t === 1 ? String(i + 1) : String(leaves.length - i);
        } else {
          const lift = Math.sin(Math.PI * t) * 18;
          leaf.style.transform = `translateZ(${lift.toFixed(1)}px) rotateY(${(-180 * t).toFixed(2)}deg)`;
          leaf.style.zIndex = String(leaves.length + 5);
        }
      });
    }
    requestAnimationFrame(animateBook);
  }
  requestAnimationFrame(animateBook);

  // ---------- INSIDE MOM'S CLOUD KITCHEN (9 EXPANDING STRIPS) ----------
  const stripsWrap = $("#dining-strips");
  let openStripIndex = Math.min(3, Math.max(0, (DATA.diningStrips || []).length - 1));
  const jumpToBookChapter = (catId) => {
    const chIdx = chapters.findIndex((ch) => ch.id === catId);
    if (chIdx < 0) return;
    goToChapter(chIdx);
    $("#menu")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  if (stripsWrap && Array.isArray(DATA.diningStrips)) {
    DATA.diningStrips.forEach((s, idx) => {
      const hasChapter = chapters.some((ch) => ch.id === s.id);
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
          ${hasChapter ? `<button type="button" class="strip-jump-btn" data-jump-ch="${s.id}">Open in Menu Book ↑</button>` : ""}
        </div>
      `;
      const openStrip = () => {
        openStripIndex = idx;
        $$(".dining-strip", stripsWrap).forEach((st, i) => st.classList.toggle("is-open", i === idx));
      };
      el.addEventListener("mouseenter", openStrip);
      el.addEventListener("click", (e) => {
        const jumpBtn = e.target.closest("[data-jump-ch]");
        if (jumpBtn) {
          e.stopPropagation();
          jumpToBookChapter(jumpBtn.getAttribute("data-jump-ch"));
          return;
        }
        // On desktop (or if already open on mobile), clicking jumps right to that chapter
        if (hasChapter && (window.innerWidth > 768 || openStripIndex === idx)) {
          openStrip();
          jumpToBookChapter(s.id);
          return;
        }
        openStrip();
      });
      stripsWrap.appendChild(el);
    });
  }

  // ---------- SEARCH MODAL ----------
  const searchModal = $("#search-modal");
  const searchInput = $("#global-search-input");
  const searchResults = $("#global-search-results");
  const esc = (v) =>
    String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

  function renderSearch(q) {
    if (!searchResults) return;
    const term = String(q || "").trim().toLowerCase();
    const list = (DATA.tableDishes || [])
      .filter(
        (d) =>
          !term ||
          String(d.name || "").toLowerCase().includes(term) ||
          String(d.category || "").toLowerCase().includes(term) ||
          String(d.desc || "").toLowerCase().includes(term)
      )
      .slice(0, 12);
    if (!list.length) {
      searchResults.innerHTML = `<p style="padding:18px;text-align:center;color:#7a6a62;font-size:13px;">No dishes found for "${esc(q)}".</p>`;
      return;
    }
    searchResults.innerHTML = list
      .map(
        (d) => `
      <div class="search-result-row">
        <img src="${esc(d.img)}" alt="${esc(d.name)}" loading="lazy" decoding="async" />
        <div class="sr-info">
          <strong>${esc(d.name)}</strong>
          <small>${esc(d.desc || "")}</small>
        </div>
        <span class="sr-price">₹${d.price}</span>
        <button type="button" class="sr-add-btn" data-sr-add="${esc(d.id)}" aria-label="Add ${esc(d.name)}">+</button>
      </div>`
      )
      .join("");
  }

  const openSearch = () => {
    if (!searchModal) return;
    searchModal.hidden = false;
    renderSearch(searchInput?.value || "");
    setTimeout(() => searchInput?.focus(), 40);
  };
  const closeSearch = () => {
    if (searchModal) searchModal.hidden = true;
  };

  $("#nav-search-btn")?.addEventListener("click", openSearch);
  $("#search-modal-close")?.addEventListener("click", closeSearch);
  $("#search-modal-x")?.addEventListener("click", closeSearch);
  searchInput?.addEventListener("input", () => renderSearch(searchInput.value));
  $$("#search-quick-chips button").forEach((b) =>
    b.addEventListener("click", () => {
      if (searchInput) searchInput.value = b.dataset.q || "";
      renderSearch(b.dataset.q || "");
    })
  );
  searchResults?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-sr-add]");
    if (!btn) return;
    addToSharedCart(btn.getAttribute("data-sr-add"));
    btn.textContent = "✓";
    setTimeout(() => (btn.textContent = "+"), 900);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeSearch();
    if ((e.key === "/" || (e.ctrlKey && e.key.toLowerCase() === "k")) && !["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName || "")) {
      e.preventDefault();
      openSearch();
    }
  });

  // ---------- BOTTOM STICKY TICKER ----------
  const tickerTrack = $("#bottom-ticker-track");
  if (tickerTrack && Array.isArray(DATA.tickerItems)) {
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
