// Firebase Google Authentication module for Mom's Kitchen
// Requires Google registration/sign-in before placing the final order.

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

const cfg = window.MK_STORE?.getFirebaseConfig() || window.FIREBASE_CONFIG || {};
const isConfigured =
  cfg &&
  cfg.apiKey &&
  !String(cfg.apiKey).startsWith("REPLACE_WITH") &&
  cfg.authDomain &&
  cfg.projectId;

let auth = null;
let provider = null;
let currentUser = null;
let pendingOrderCallback = null;

if (isConfigured) {
  try {
    const app = initializeApp(cfg);
    auth = getAuth(app);
    provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });

    onAuthStateChanged(auth, (user) => {
      currentUser = user
        ? {
            uid: user.uid,
            displayName: user.displayName || "Guest",
            email: user.email || "",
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

const ADMIN_EMAILS = (window.ADMIN_EMAILS || ["chhabratisha9@gmail.com"]).map((e) =>
  String(e).trim().toLowerCase()
);

function isAdminUser(user) {
  return Boolean(user && user.email && ADMIN_EMAILS.includes(user.email.trim().toLowerCase()));
}

function updateAuthUI() {
  const navBtn = document.getElementById("auth-nav-btn");
  const adminLink = document.getElementById("admin-nav-link");
  const statusBar = document.getElementById("order-auth-status");
  const nameInput = document.getElementById("guest-name");

  if (adminLink) {
    const allowed = isAdminUser(currentUser);
    adminLink.hidden = !allowed;
    if (allowed) {
      adminLink.removeAttribute("aria-disabled");
    } else {
      adminLink.setAttribute("aria-disabled", "true");
    }
  }

  if (navBtn) {
    if (currentUser) {
      const first = (currentUser.displayName || "User").split(" ")[0];
      const avatar = currentUser.photoURL
        ? `<img src="${currentUser.photoURL}" alt="" class="auth-avatar" />`
        : `<span class="auth-avatar-fallback">${first[0].toUpperCase()}</span>`;
      navBtn.innerHTML = `${avatar}<span>${first}</span>`;
      navBtn.classList.add("is-signed-in");
      navBtn.title = `Signed in as ${currentUser.email} — click to sign out`;
    } else {
      navBtn.innerHTML = `<span>SIGN IN</span>`;
      navBtn.classList.remove("is-signed-in");
      navBtn.title = "Sign in with Google";
    }
  }

  if (statusBar) {
    if (currentUser) {
      statusBar.className = "order-auth-status is-verified";
      statusBar.innerHTML = `
        <span>✓ Signed in as <strong>${currentUser.displayName}</strong> (${currentUser.email})</span>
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
        "Firebase is not configured yet. Open <a href='admin.html#settings' style='color:#ffb800;text-decoration:underline'>Admin → Firebase Settings</a> and paste your Firebase Web Config keys.";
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
          "Add 127.0.0.1 and localhost in Firebase Console → Authentication → Settings → Authorized domains.";
      } else if (err.code === "auth/popup-closed-by-user") {
        errEl.textContent = "Sign-in popup closed. Please try again.";
      } else {
        errEl.textContent = err.message || "Google Sign-In failed.";
      }
    }
  }
}

async function handleSignOut() {
  if (auth) {
    await signOut(auth);
  } else {
    currentUser = null;
    localStorage.removeItem(window.MK_STORE.USER_KEY);
    updateAuthUI();
  }
}

// Public API for app.js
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

// Wire DOM events
document.addEventListener("DOMContentLoaded", () => {
  updateAuthUI();
  document.getElementById("auth-nav-btn")?.addEventListener("click", () => {
    if (currentUser) {
      if (confirm(`Signed in as ${currentUser.email}. Sign out?`)) {
        handleSignOut();
      }
    } else {
      openAuthModal();
    }
  });
  document.getElementById("auth-modal-close")?.addEventListener("click", closeAuthModal);
  document.getElementById("auth-modal-x")?.addEventListener("click", closeAuthModal);
  document.getElementById("google-signin-btn")?.addEventListener("click", handleGoogleSignIn);
});
