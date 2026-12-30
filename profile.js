import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  loadUserProfile,
  saveUserProfile,
  deleteUserProfileData,
  fetchUserOrders,
} from "./firebase-db.js";

const ADMIN_EMAILS = (window.ADMIN_EMAILS || ["chhabratisha9@gmail.com"]).map((e) =>
  String(e).trim().toLowerCase()
);

const cfg = window.MK_STORE?.getFirebaseConfig() || window.FIREBASE_CONFIG || {};
const app = getApps().length ? getApp() : initializeApp(cfg);
const auth = getAuth(app);
const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: "select_account" });

let currentUser = null;
let profile = null;
let orders = [];
let activeTab = (location.hash || "#profile").replace("#", "") || "profile";

const gateEl = document.getElementById("profile-gate");
const mainEl = document.getElementById("prof-main");
const contentEl = document.getElementById("prof-content");
const toastEl = document.getElementById("prof-toast");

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

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    currentUser = null;
    if (gateEl) gateEl.hidden = false;
    if (mainEl) mainEl.hidden = true;
    return;
  }

  currentUser = {
    uid: user.uid,
    displayName: user.displayName || "Guest",
    email: user.email || "",
    photoURL: user.photoURL || "",
  };

  if (gateEl) gateEl.hidden = true;
  if (mainEl) mainEl.hidden = false;

  const isAdmin = ADMIN_EMAILS.includes(currentUser.email.toLowerCase());
  const adminLink = document.getElementById("prof-admin-link");
  if (adminLink) adminLink.hidden = !isAdmin;

  profile = await loadUserProfile(currentUser.uid, currentUser);
  orders = await fetchUserOrders(currentUser.uid, currentUser.email);

  renderHeaderStats();
  switchTab(activeTab);
});

document.getElementById("gate-signin-btn")?.addEventListener("click", () => {
  signInWithPopup(auth, provider).catch((e) => alert(e.message || "Sign-In failed"));
});

document.getElementById("prof-signout-btn")?.addEventListener("click", async () => {
  await signOut(auth);
  location.href = "index.html";
});

function renderHeaderStats() {
  const avatarWrap = document.getElementById("prof-avatar-wrap");
  const name = profile.displayName || currentUser.displayName;
  if (avatarWrap) {
    avatarWrap.innerHTML = currentUser.photoURL
      ? `<img class="prof-avatar" src="${esc(currentUser.photoURL)}" alt="${esc(name)}" />`
      : `<div class="prof-avatar-fallback">${esc((name || "U")[0].toUpperCase())}</div>`;
  }
  document.getElementById("prof-name").textContent = name;
  document.getElementById("prof-email").textContent = currentUser.email;

  const totalSpent = orders.reduce((s, o) => s + (Number(o.total) || 0), 0);
  document.getElementById("stat-orders").textContent = String(orders.length);
  document.getElementById("stat-spent").textContent = `₹${totalSpent.toLocaleString("en-IN")}`;
  document.getElementById("stat-addresses").textContent = String((profile.addresses || []).length);
  document.getElementById("stat-favs").textContent = String((profile.favourites || []).length);
}

function switchTab(tab) {
  activeTab = ["profile", "addresses", "orders", "favourites", "privacy"].includes(tab) ? tab : "profile";
  location.hash = activeTab;
  document.querySelectorAll("#prof-tabs .p-tab").forEach((b) => {
    b.classList.toggle("is-active", b.dataset.tab === activeTab);
  });
  if (activeTab === "profile") renderProfileTab();
  else if (activeTab === "addresses") renderAddressesTab();
  else if (activeTab === "orders") renderOrdersTab();
  else if (activeTab === "favourites") renderFavouritesTab();
  else if (activeTab === "privacy") renderPrivacyTab();
}

function renderProfileTab() {
  const pref = profile.preferences || {};
  const notif = profile.notifications || {};
  contentEl.innerHTML = `
    <div class="p-card">
      <h2>Personal Information</h2>
      <div class="grid-2">
        <div class="field"><label>Full Name</label><input id="pf-name" value="${esc(profile.displayName)}" /></div>
        <div class="field"><label>Verified Email</label><input value="${esc(currentUser.email)}" disabled /></div>
        <div class="field"><label>Phone Number</label><input id="pf-phone" value="${esc(profile.phone)}" placeholder="+91 98765 43210" /></div>
        <div class="field"><label>WhatsApp Number</label><input id="pf-wa" value="${esc(profile.whatsapp)}" placeholder="Optional" /></div>
        <div class="field"><label>Date of Birth</label><input id="pf-dob" type="date" value="${esc(profile.dob)}" /></div>
      </div>
    </div>

    <div class="p-card">
      <h2>Food Preferences</h2>
      <div class="grid-2">
        <div class="field">
          <label>Preferred Spice Level</label>
          <select id="pf-spice">
            ${["Mild", "Homestyle", "Medium", "Spicy"]
              .map((lv) => `<option ${pref.spiceLevel === lv ? "selected" : ""}>${lv}</option>`)
              .join("")}
          </select>
        </div>
        <div class="field">
          <label>Default Kitchen Note</label>
          <input id="pf-note" value="${esc(pref.cookingNote)}" placeholder="e.g. less oil, extra ghee on roti" />
        </div>
      </div>
      <div class="toggle-row">
        <div><strong>Jain / No Onion-Garlic Preference</strong><small>Remember this preference on your orders when available.</small></div>
        <input type="checkbox" id="pf-jain" ${pref.jainMode ? "checked" : ""} />
      </div>
    </div>

    <div class="p-card">
      <h2>Notification Toggles</h2>
      <div class="toggle-row">
        <div><strong>Order Status Updates</strong><small>Receive email updates for confirmed & dispatched orders.</small></div>
        <input type="checkbox" id="nt-orders" ${notif.orderUpdates !== false ? "checked" : ""} />
      </div>
      <div class="toggle-row">
        <div><strong>WhatsApp Dispatch Alerts</strong><small>Get pinged when your meal leaves our kitchen.</small></div>
        <input type="checkbox" id="nt-wa" ${notif.whatsappAlerts ? "checked" : ""} />
      </div>
      <div class="toggle-row" style="border:none;">
        <div><strong>Weekend Combo &amp; Festive Offers</strong><small>Occasional updates about new seasonal specials.</small></div>
        <input type="checkbox" id="nt-offers" ${notif.weekendOffers !== false ? "checked" : ""} />
      </div>
      <div style="margin-top:16px;">
        <button type="button" class="btn-save" id="pf-save-btn">Save Profile to Cloud</button>
      </div>
    </div>
  `;

  document.getElementById("pf-save-btn").addEventListener("click", async () => {
    profile.displayName = document.getElementById("pf-name").value.trim() || currentUser.displayName;
    profile.phone = document.getElementById("pf-phone").value.trim();
    profile.whatsapp = document.getElementById("pf-wa").value.trim();
    profile.dob = document.getElementById("pf-dob").value;
    profile.preferences = {
      spiceLevel: document.getElementById("pf-spice").value,
      cookingNote: document.getElementById("pf-note").value.trim(),
      jainMode: document.getElementById("pf-jain").checked,
    };
    profile.notifications = {
      orderUpdates: document.getElementById("nt-orders").checked,
      whatsappAlerts: document.getElementById("nt-wa").checked,
      weekendOffers: document.getElementById("nt-offers").checked,
    };
    const res = await saveUserProfile(currentUser.uid, profile);
    renderHeaderStats();
    toast(res.synced ? "Profile synced to Firebase Firestore ✓" : "Profile saved locally (enable Firestore to cloud-sync)");
  });
}

function renderAddressesTab() {
  const list = profile.addresses || [];
  contentEl.innerHTML = `
    <div class="p-card">
      <h2>Add Delivery Address</h2>
      <div class="grid-2">
        <div class="field"><label>Label</label><select id="ad-label"><option>Home</option><option>Work</option><option>Other</option></select></div>
        <div class="field"><label>Pincode</label><input id="ad-pin" placeholder="122001" /></div>
        <div class="field"><label>House / Flat &amp; Sector</label><input id="ad-line" placeholder="House 14, Sector 45, Gurugram" /></div>
        <div class="field"><label>Landmark</label><input id="ad-landmark" placeholder="Near HUDA City Centre" /></div>
      </div>
      <button type="button" class="btn-save" id="ad-add-btn">+ Save Address</button>
    </div>

    ${list
      .map(
        (a, i) => `
      <div class="p-card" style="display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;">
        <div>
          <strong>${esc(a.label)} ${a.isDefault ? '<span class="status-badge is-done">DEFAULT</span>' : ""}</strong>
          <p style="margin:4px 0 0;font-size:13px;color:var(--muted);">${esc(a.line)}${a.landmark ? `, ${esc(a.landmark)}` : ""} · ${esc(a.pin)}</p>
        </div>
        <div style="display:flex;gap:8px;">
          ${!a.isDefault ? `<button type="button" class="btn-pill-outline" style="color:var(--maroon);border-color:var(--border);" data-set-def="${i}">Set Default</button>` : ""}
          <button type="button" class="btn-danger" data-del-addr="${i}">Delete</button>
        </div>
      </div>`
      )
      .join("")}
  `;

  document.getElementById("ad-add-btn").addEventListener("click", async () => {
    const line = document.getElementById("ad-line").value.trim();
    if (!line) return toast("Please enter your street/flat address");
    profile.addresses = profile.addresses || [];
    profile.addresses.push({
      label: document.getElementById("ad-label").value,
      pin: document.getElementById("ad-pin").value.trim(),
      line,
      landmark: document.getElementById("ad-landmark").value.trim(),
      isDefault: profile.addresses.length === 0,
    });
    await saveUserProfile(currentUser.uid, profile);
    renderHeaderStats();
    renderAddressesTab();
    toast("Address saved!");
  });

  contentEl.querySelectorAll("[data-set-def]").forEach((b) => {
    b.addEventListener("click", async () => {
      const idx = Number(b.dataset.setDef);
      profile.addresses.forEach((a, i) => (a.isDefault = i === idx));
      await saveUserProfile(currentUser.uid, profile);
      renderAddressesTab();
      toast("Default address updated");
    });
  });

  contentEl.querySelectorAll("[data-del-addr]").forEach((b) => {
    b.addEventListener("click", async () => {
      profile.addresses.splice(Number(b.dataset.delAddr), 1);
      await saveUserProfile(currentUser.uid, profile);
      renderHeaderStats();
      renderAddressesTab();
      toast("Address removed");
    });
  });
}

function renderOrdersTab() {
  const stageMap = { Pending: 1, Preparing: 2, "Out for Delivery": 3, Completed: 4 };
  if (!orders.length) {
    contentEl.innerHTML = `<div class="p-card"><h2>Order History</h2><p style="color:var(--muted);">You haven't placed an order yet. <a href="index.html#set-table" style="color:var(--crimson);font-weight:700;">Browse our pure-veg menu →</a></p></div>`;
    return;
  }

  contentEl.innerHTML = orders
    .map((o, idx) => {
      const step = stageMap[o.status] || 1;
      const isDone = o.status === "Completed";
      return `
      <div class="p-card">
        <div class="order-card-head">
          <div>
            <strong style="font-family:var(--font-display);font-size:22px;color:var(--maroon);">${esc(o.ref)}</strong>
            <span style="margin-left:10px;font-size:12px;color:var(--muted);">${esc(o.date || "")} ${esc(o.time || "")} · ${esc(o.fulfilment || "")}</span>
          </div>
          <span class="status-badge ${isDone ? "is-done" : ""}">${esc(o.status || "Pending")}</span>
        </div>
        <div class="tracker-steps">
          <div class="t-step ${step >= 1 ? "is-on" : ""}">Confirmed</div>
          <div class="t-step ${step >= 2 ? "is-on" : ""}">Preparing</div>
          <div class="t-step ${step >= 3 ? "is-on" : ""}">Out for Delivery</div>
          <div class="t-step ${step >= 4 ? "is-on" : ""}">Delivered</div>
        </div>
        <p style="font-size:13px;margin:8px 0 12px;">
          ${(o.items || []).map((it) => `${it.qty}× ${esc(it.name)}`).join(" · ") || "Custom Order"}
        </p>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <div>
            <strong style="font-size:18px;color:var(--crimson);">₹${Number(o.total || 0).toLocaleString("en-IN")}</strong>
            <span style="margin-left:8px;font-size:11px;font-weight:700;padding:3px 9px;border-radius:999px;background:#fef3c7;color:#92400e;">${esc(o.paymentMethod || "COD")} · ${esc(o.paymentStatus || "COD Pending")}${o.upiRef ? ` (${esc(o.upiRef)})` : ""}</span>
          </div>
          <button type="button" class="btn-save" data-reorder="${idx}">Reorder →</button>
        </div>
      </div>`;
    })
    .join("");

  contentEl.querySelectorAll("[data-reorder]").forEach((b) => {
    b.addEventListener("click", () => {
      const order = orders[Number(b.dataset.reorder)];
      localStorage.setItem("mk_reorder_items", JSON.stringify(order.items || []));
      location.href = "index.html#set-table";
    });
  });
}

function renderFavouritesTab() {
  const favIds = profile.favourites || [];
  const allDishes = window.SITE_DATA?.tableDishes || [];
  const favDishes = favIds.map((id) => allDishes.find((d) => d.id === id)).filter(Boolean);

  if (!favDishes.length) {
    contentEl.innerHTML = `<div class="p-card"><h2>Favourite Dishes</h2><p style="color:var(--muted);">No favourites saved yet. Tap the heart icon on any dish on the menu to save it here.</p></div>`;
    return;
  }

  contentEl.innerHTML = `
    <div class="p-card">
      <h2>Favourite Dishes (${favDishes.length})</h2>
      <div class="fav-grid">
        ${favDishes
          .map(
            (d) => `
          <div class="fav-item">
            <img src="${esc(d.img)}" alt="${esc(d.name)}" />
            <div style="flex:1;min-width:0;">
              <strong style="display:block;font-size:13px;">${esc(d.name)}</strong>
              <small style="color:var(--crimson);font-weight:700;">₹${d.price}</small>
            </div>
            <button type="button" class="btn-danger" data-unfav="${esc(d.id)}" style="padding:6px 10px;">×</button>
          </div>`
          )
          .join("")}
      </div>
    </div>
  `;

  contentEl.querySelectorAll("[data-unfav]").forEach((b) => {
    b.addEventListener("click", async () => {
      profile.favourites = (profile.favourites || []).filter((id) => id !== b.dataset.unfav);
      await saveUserProfile(currentUser.uid, profile);
      renderHeaderStats();
      renderFavouritesTab();
      toast("Removed from favourites");
    });
  });
}

function renderPrivacyTab() {
  contentEl.innerHTML = `
    <div class="p-card">
      <h2>Export My Data</h2>
      <p style="font-size:13px;color:var(--muted);">Download a JSON copy of your Mom's Kitchen profile, addresses, preferences, favourites, and order history.</p>
      <button type="button" class="btn-save" id="export-my-data-btn">Download JSON Backup</button>
    </div>

    <div class="p-card" style="border-color:#fecaca;">
      <h2 style="color:#b91c1c;">Delete Account Data</h2>
      <p style="font-size:13px;color:var(--muted);">Permanently erase your saved profile, delivery addresses, preferences, and favourites from Firestore and this device.</p>
      <button type="button" class="btn-danger" id="delete-my-data-btn">Delete My Data</button>
    </div>
  `;

  document.getElementById("export-my-data-btn").addEventListener("click", () => {
    const payload = { user: currentUser, profile, orders, exportedAt: new Date().toISOString() };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "moms-kitchen-my-data.json";
    a.click();
  });

  const delDataBtn = document.getElementById("delete-my-data-btn");
  if (delDataBtn) {
    const defLabel = delDataBtn.textContent;
    delDataBtn.classList.add("hold-btn");
    delDataBtn.title = "Press and hold to confirm";
    delDataBtn.setAttribute("aria-label", "Delete My Data — press and hold to confirm");
    let holdTimer = null;
    const cancel = () => {
      clearTimeout(holdTimer);
      holdTimer = null;
      delDataBtn.classList.remove("is-holding");
      delDataBtn.textContent = defLabel;
    };
    const start = () => {
      if (holdTimer) return;
      delDataBtn.classList.add("is-holding");
      delDataBtn.textContent = "Keep holding...";
      holdTimer = setTimeout(async () => {
        cancel();
        await deleteUserProfileData(currentUser.uid);
        localStorage.removeItem(window.MK_STORE.USER_KEY);
        await signOut(auth);
        location.href = "index.html";
      }, 900);
    };
    delDataBtn.addEventListener("pointerdown", start);
    ["pointerup", "pointerleave", "pointercancel", "blur"].forEach((ev) => delDataBtn.addEventListener(ev, cancel));
    delDataBtn.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && !e.repeat) { e.preventDefault(); start(); } });
    delDataBtn.addEventListener("keyup", (e) => { if (e.key === "Enter" || e.key === " ") cancel(); });
  }
}

document.querySelectorAll("#prof-tabs .p-tab").forEach((b) => {
  b.addEventListener("click", () => switchTab(b.dataset.tab));
});
