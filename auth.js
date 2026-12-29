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
        if (pendingOrderCallback) {
          const cb = pendingOrderCallback;
          pendingOrderCallback = null;
          cb(currentUser);
        }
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
    if (nameInput && !nameInput.value.trim()) {
      nameInput.value = profile.displayName || user.displayName || "";
    }
    if (phoneInput && !phoneInput.value.trim() && profile.phone) {
      phoneInput.value = profile.phone;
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

function updateAuthUI() {
  const navBtn = document.getElementById("auth-nav-btn");
  const ddAdminLink = document.getElementById("dd-admin-link");
  const ddUser = document.getElementById("dd-user-info");
  const statusBar = document.getElementById("order-auth-status");
  const nameInput = document.getElementById("guest-name");

  const allowed = isAdminUser(currentUser);
  if (ddAdminLink) ddAdminLink.hidden = !allowed;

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
  const navBtn = document.getElementById("auth-nav-btn");
  const dd = document.getElementById("profile-dropdown");

  navBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!currentUser) {
      openAuthModal();
      return;
    }
    if (dd) dd.hidden = !dd.hidden;
  });

  document.getElementById("dd-signout-btn")?.addEventListener("click", handleSignOut);
  document.addEventListener("click", (e) => {
    if (dd && !dd.hidden && !e.target.closest(".auth-menu-wrap")) {
      closeDropdown();
    }
  });
  document.getElementById("auth-modal-close")?.addEventListener("click", closeAuthModal);
  document.getElementById("auth-modal-x")?.addEventListener("click", closeAuthModal);
  document.getElementById("google-signin-btn")?.addEventListener("click", handleGoogleSignIn);
});
