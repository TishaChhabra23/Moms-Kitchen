// Firebase Google Authentication module for Mom's Kitchen
// Compact navbar dropdown menu + checkout auth gate + Firestore profile/order sync.

import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import "./firebase-db.js";

const cfg = window.MK_STORE?.getFirebaseConfig() || window.FIREBASE_CONFIG || {};
const isConfigured =
  cfg &&
  cfg.apiKey &&
  !String(cfg.apiKey).startsWith("REPLACE_WITH") &&
  cfg.authDomain &&
  cfg.projectId;

const ADMIN_EMAILS = (window.ADMIN_EMAILS || ["chhabratisha9@gmail.com"]).map((e) =>
  String(e).trim().toLowerCase()
);

function esc(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function safeAvatarUrl(url) {
  const s = String(url || "").trim();
  return /^https:\/\//i.test(s) ? s : "";
}

function isAdminUser(user) {
  return Boolean(
    user &&
    user.emailVerified === true &&
    user.email &&
    ADMIN_EMAILS.includes(user.email.trim().toLowerCase())
  );
}

let auth = null;
let provider = null;
let currentUser = null;
let pendingOrderCallback = null;

if (isConfigured) {
  try {
    const app = getApps().length ? getApp() : initializeApp(cfg);
    auth = getAuth(app);
    provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });

    onAuthStateChanged(auth, (user) => {
      currentUser = user
        ? {
            uid: user.uid,
            displayName: user.displayName || "Guest",
            email: user.email || "",
            emailVerified: Boolean(user.emailVerified),
            photoURL: user.photoURL || "",
            provider: "google.com",
          }
        : null;
      if (currentUser) {
        localStorage.setItem(window.MK_STORE.USER_KEY, JSON.stringify(currentUser));
      } else {
        localStorage.removeItem(window.MK_STORE.USER_KEY);
      }
      updateAuthUI();
      if (currentUser) {
        closeAuthModal();
        prefillCheckoutFromProfile(currentUser);
        refreshNotifications();
        if (pendingOrderCallback) {
          const cb = pendingOrderCallback;
          pendingOrderCallback = null;
          cb(currentUser);
        }
      } else {
        refreshNotifications();
      }
    });
  } catch (err) {
    console.error("Firebase initialization failed:", err);
  }
}

async function prefillCheckoutFromProfile(user) {
  if (!window.MK_DB?.loadUserProfile) return;
  try {
    const profile = await window.MK_DB.loadUserProfile(user.uid, user);
    const nameInput = document.getElementById("guest-name");
    const phoneInput = document.getElementById("guest-phone");
    const addrInput = document.getElementById("guest-address");
    const notesInput = document.getElementById("guest-notes");
    if (nameInput && !nameInput.value.trim()) {
      nameInput.value = profile.displayName || user.displayName || "";
    }
    if (phoneInput && !phoneInput.value.trim() && profile.phone) {
      phoneInput.value = profile.phone;
    }
    if (addrInput && !addrInput.value.trim() && Array.isArray(profile.addresses) && profile.addresses.length) {
      const def = profile.addresses.find((a) => a.isDefault) || profile.addresses[0];
      const formatted = [def.line1, def.line2, def.landmark, def.pincode].filter(Boolean).join(", ");
      if (formatted) addrInput.value = formatted;
    }
    if (notesInput && !notesInput.value.trim() && profile.preferences?.cookingNote) {
      notesInput.value = profile.preferences.cookingNote;
    }
    // Sync filled heart icons across the menu once Firestore profile loads
    const favSet = new Set(profile.favourites || []);
    document.querySelectorAll(".btn-fav[data-fav-id]").forEach((btn) => {
      const on = favSet.has(btn.dataset.favId);
      btn.classList.toggle("is-fav", on);
      btn.textContent = on ? "♥" : "♡";
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
  } catch {}
}

function closeDropdown() {
  const dd = document.getElementById("profile-dropdown");
  if (dd) dd.hidden = true;
}

function closeNotifDropdown() {
  const nd = document.getElementById("notif-dropdown");
  const nb = document.getElementById("notif-btn");
  if (nd) nd.hidden = true;
  if (nb) nb.setAttribute("aria-expanded", "false");
}

let cachedNotifs = [];

function getNotifReadKey() {
  return currentUser ? `mk_read_notifs_${currentUser.uid}` : "mk_read_notifs_guest";
}

function getReadNotifIds() {
  try {
    const arr = JSON.parse(localStorage.getItem(getNotifReadKey()) || "[]");
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function saveReadNotifIds(set) {
  localStorage.setItem(getNotifReadKey(), JSON.stringify(Array.from(set).slice(-120)));
}

function renderNotifications(items) {
  cachedNotifs = items;
  const badge = document.getElementById("notif-badge");
  const listEl = document.getElementById("notif-list");
  const readSet = getReadNotifIds();
  const unread = items.filter((n) => !readSet.has(n.id)).length;

  if (badge) {
    badge.textContent = unread > 9 ? "9+" : String(unread);
    badge.hidden = unread === 0;
  }

  if (!listEl) return;
  if (!items.length) {
    listEl.innerHTML = `<div class="notif-empty">You're all caught up!</div>`;
    return;
  }

  listEl.innerHTML = items
    .map((n) => {
      const isUnread = !readSet.has(n.id);
      return `
        <a href="${esc(n.href)}" class="notif-item ${isUnread ? "is-unread" : ""}" data-nid="${esc(n.id)}">
          <span class="notif-dot" aria-hidden="true"></span>
          <span class="notif-copy">
            <strong>${esc(n.title)}</strong>
            <small>${esc(n.sub)}</small>
          </span>
        </a>`;
    })
    .join("");

  listEl.querySelectorAll("[data-nid]").forEach((el) => {
    el.addEventListener("click", () => {
      const s = getReadNotifIds();
      s.add(el.dataset.nid);
      saveReadNotifIds(s);
      renderNotifications(cachedNotifs);
      closeNotifDropdown();
    });
  });
}

async function refreshNotifications() {
  const items = [];
  // 1. Admin alert: incoming pending orders
  if (isAdminUser(currentUser) && window.MK_DB?.fetchAllOrdersAdmin) {
    try {
      const allOrders = await window.MK_DB.fetchAllOrdersAdmin();
      const pending = allOrders.filter((o) => o.status === "Pending");
      pending.slice(0, 3).forEach((o) => {
        items.push({
          id: `admin-ord-${o.ref}-${o.status}`,
          title: `New Order ${o.ref} · ₹${Number(o.total || 0).toLocaleString("en-IN")}`,
          sub: `${o.customerName || "Customer"} · ${o.paymentMethod || "COD"} (${o.paymentStatus || "Pending"})`,
          href: "admin.html#orders",
        });
      });
    } catch {}
  }

  // 2. Customer alerts: live order & payment status updates
  if (currentUser && window.MK_DB?.fetchUserOrders) {
    try {
      const myOrders = await window.MK_DB.fetchUserOrders(currentUser.uid, currentUser.email);
      myOrders.slice(0, 4).forEach((o) => {
        items.push({
          id: `ord-${o.ref}-${o.status || "Pending"}-${o.paymentStatus || ""}`,
          title: `Order ${o.ref}: ${o.status || "Pending"}`,
          sub: `${o.paymentMethod || "COD"} · ${o.paymentStatus || "COD Pending"} · ₹${Number(o.total || 0).toLocaleString("en-IN")}`,
          href: "profile.html#orders",
        });
      });
    } catch {}
  }

  // 3. Kitchen highlight announcements (always useful for guests & customers)
  items.push({
    id: "promo-thali-2026",
    title: "Ghar Ka Khana Thali · ₹220",
    sub: "4 roti + dal + seasonal sabzi + rice + salad + achar, cooked fresh daily.",
    href: "#set-table",
  });
  items.push({
    id: "promo-upi-2026",
    title: "COD & UPI QR Now Live",
    sub: "Pay easily via GPay, PhonePe, Paytm, CRED, or Cash on Delivery.",
    href: "#booking",
  });

  renderNotifications(items);
}

function updateAuthUI() {
  const navBtn = document.getElementById("auth-nav-btn");
  const ddAdminLink = document.getElementById("dd-admin-link");
  const ddUser = document.getElementById("dd-user-info");
  const statusBar = document.getElementById("order-auth-status");
  const nameInput = document.getElementById("guest-name");

  const allowed = isAdminUser(currentUser);
  if (ddAdminLink) {
    ddAdminLink.hidden = !allowed;
    ddAdminLink.style.display = allowed ? "" : "none";
    if (allowed) ddAdminLink.removeAttribute("aria-disabled");
    else ddAdminLink.setAttribute("aria-disabled", "true");
  }

  if (navBtn) {
    if (currentUser) {
      const first = (currentUser.displayName || "User").split(" ")[0];
      const safePhoto = safeAvatarUrl(currentUser.photoURL);
      const avatar = safePhoto
        ? `<img src="${esc(safePhoto)}" alt="" class="auth-avatar" referrerpolicy="no-referrer" />`
        : `<span class="auth-avatar-fallback">${esc((first[0] || "U").toUpperCase())}</span>`;
      navBtn.innerHTML = `${avatar}<span>${esc(first)}</span><span class="dd-caret" aria-hidden="true">▾</span>`;
      navBtn.classList.add("is-signed-in");
      navBtn.title = `Account menu (${currentUser.email})`;
    } else {
      navBtn.innerHTML = `<span>SIGN IN</span>`;
      navBtn.classList.remove("is-signed-in");
      navBtn.title = "Sign in with Google";
      closeDropdown();
    }
  }

  if (ddUser && currentUser) {
    ddUser.innerHTML = `<strong>${esc(currentUser.displayName)}</strong><small>${esc(currentUser.email)}</small>`;
  }

  if (statusBar) {
    if (currentUser) {
      statusBar.className = "order-auth-status is-verified";
      statusBar.innerHTML = `
        <span>✓ Signed in as <strong>${esc(currentUser.displayName)}</strong> (${esc(currentUser.email)})</span>
        <button type="button" id="order-signout-btn">Sign out</button>
      `;
      statusBar.querySelector("#order-signout-btn")?.addEventListener("click", handleSignOut);
      if (nameInput && !nameInput.value.trim()) {
        nameInput.value = currentUser.displayName || "";
      }
    } else {
      statusBar.className = "order-auth-status";
      statusBar.innerHTML = `
        <span>Google account required to place your final order</span>
        <button type="button" id="order-signin-inline-btn">Sign in with Google</button>
      `;
      statusBar.querySelector("#order-signin-inline-btn")?.addEventListener("click", () => {
        openAuthModal();
      });
    }
  }
}

function openAuthModal(onSuccess) {
  pendingOrderCallback = typeof onSuccess === "function" ? onSuccess : null;
  const modal = document.getElementById("auth-modal");
  const errEl = document.getElementById("auth-modal-error");
  const setupNote = document.getElementById("firebase-setup-note");
  if (errEl) errEl.textContent = "";
  if (setupNote) setupNote.hidden = Boolean(isConfigured);
  if (modal) modal.hidden = false;
}

function closeAuthModal() {
  const modal = document.getElementById("auth-modal");
  if (modal) modal.hidden = true;
}

async function handleGoogleSignIn() {
  const errEl = document.getElementById("auth-modal-error");
  if (!isConfigured || !auth || !provider) {
    if (errEl) {
      errEl.innerHTML =
        "Firebase is not configured yet. Open <a href='admin.html#settings' style='color:#ffb800;text-decoration:underline'>Admin → Firebase Settings</a>.";
    }
    return;
  }
  try {
    if (errEl) errEl.textContent = "Opening Google Sign-In...";
    const result = await signInWithPopup(auth, provider);
    if (result?.user) {
      if (errEl) errEl.textContent = "";
      closeAuthModal();
    }
  } catch (err) {
    console.error("Google Sign-In error:", err);
    if (errEl) {
      if (err.code === "auth/unauthorized-domain") {
        errEl.textContent =
          "Add this domain in Firebase Console → Authentication → Settings → Authorized domains.";
      } else if (err.code === "auth/popup-closed-by-user") {
        errEl.textContent = "Sign-in popup closed. Please try again.";
      } else {
        errEl.textContent = "Google Sign-In failed. Please try again.";
      }
    }
  }
}

async function handleSignOut() {
  closeDropdown();
  if (auth) {
    await signOut(auth);
  } else {
    currentUser = null;
    localStorage.removeItem(window.MK_STORE.USER_KEY);
    updateAuthUI();
  }
}

window.MK_AUTH = {
  isConfigured: () => Boolean(isConfigured),
  getUser: () => currentUser,
  isAdmin: () => isAdminUser(currentUser),
  openModal: openAuthModal,
  closeModal: closeAuthModal,
  signOut: handleSignOut,
  requireGoogleLogin(onSuccess) {
    if (currentUser) {
      onSuccess(currentUser);
      return true;
    }
    openAuthModal(onSuccess);
    return false;
  },
};

document.addEventListener("DOMContentLoaded", () => {
  updateAuthUI();
  refreshNotifications();
  const navBtn = document.getElementById("auth-nav-btn");
  const dd = document.getElementById("profile-dropdown");
  const notifBtn = document.getElementById("notif-btn");
  const notifDd = document.getElementById("notif-dropdown");

  const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function setOriginFromEvent(menu, ev) {
    if (!menu || !ev) return;
    const mr = menu.getBoundingClientRect();
    if (!mr.width || !mr.height) return;
    const ox = Math.max(0, Math.min(100, ((ev.clientX - mr.left) / mr.width) * 100));
    const oy = Math.max(0, Math.min(100, ((ev.clientY - mr.top) / mr.height) * 100));
    menu.style.transformOrigin = `${ox.toFixed(1)}% ${oy.toFixed(1)}%`;
  }

  function animateMenuOpen(menu, ev) {
    if (!menu) return;
    menu.hidden = false;
    menu.classList.add("is-open");
    if (reduceMotion() || !menu.animate) return;
    requestAnimationFrame(() => {
      setOriginFromEvent(menu, ev);
      menu.animate(
        [
          { transform: "scale(0.9)", opacity: 0 },
          { transform: "scale(1)", opacity: 1 },
        ],
        { duration: 280, easing: "cubic-bezier(0.34, 1.56, 0.64, 1)", fill: "both" }
      );
    });
  }

  function animateMenuClose(menu, triggerBtn) {
    if (!menu || menu.hidden) return;
    menu.classList.remove("is-open");
    if (triggerBtn) triggerBtn.setAttribute("aria-expanded", "false");
    if (reduceMotion() || !menu.animate) { menu.hidden = true; return; }
    const anim = menu.animate(
      [
        { transform: "scale(1)", opacity: 1 },
        { transform: "scale(0.9)", opacity: 0 },
      ],
      { duration: 180, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "both" }
    );
    anim.onfinish = () => { if (!menu.classList.contains("is-open")) menu.hidden = true; };
  }

  function showNotifSkeleton() {
    const listEl = document.getElementById("notif-list");
    if (!listEl) return;
    listEl.innerHTML = Array.from({ length: 2 })
      .map(() => `<div class="mk-skeleton-wrap"><div class="mk-skeleton-line"></div><div class="mk-skeleton-line short"></div></div>`)
      .join("");
  }

  notifBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    animateMenuClose(dd, navBtn);
    if (notifDd) {
      const willOpen = notifDd.hidden || !notifDd.classList.contains("is-open");
      notifBtn.setAttribute("aria-expanded", String(willOpen));
      if (willOpen) {
        if (!cachedNotifs.length) showNotifSkeleton();
        animateMenuOpen(notifDd, e);
        refreshNotifications();
      } else {
        animateMenuClose(notifDd, notifBtn);
      }
    }
  });

  document.getElementById("notif-mark-read")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const s = getReadNotifIds();
    cachedNotifs.forEach((n) => s.add(n.id));
    saveReadNotifIds(s);
    renderNotifications(cachedNotifs);
  });

  navBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    animateMenuClose(notifDd, notifBtn);
    if (!currentUser) {
      openAuthModal();
      return;
    }
    if (dd) {
      const willOpen = dd.hidden || !dd.classList.contains("is-open");
      navBtn.setAttribute("aria-expanded", String(willOpen));
      if (willOpen) animateMenuOpen(dd, e);
      else animateMenuClose(dd, navBtn);
    }
  });

  document.getElementById("dd-signout-btn")?.addEventListener("click", handleSignOut);
  document.addEventListener("click", (e) => {
    if (dd && !dd.hidden && !e.target.closest(".auth-menu-wrap")) {
      animateMenuClose(dd, navBtn);
    }
    if (notifDd && !notifDd.hidden && !e.target.closest(".notif-menu-wrap")) {
      animateMenuClose(notifDd, notifBtn);
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      animateMenuClose(dd, navBtn);
      animateMenuClose(notifDd, notifBtn);
    }
  });
  document.getElementById("auth-modal-close")?.addEventListener("click", closeAuthModal);
  document.getElementById("auth-modal-x")?.addEventListener("click", closeAuthModal);
  document.getElementById("google-signin-btn")?.addEventListener("click", handleGoogleSignIn);
});
