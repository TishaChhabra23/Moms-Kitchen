// Protects admin.html so only authorized Google admin accounts can open it.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

const ADMIN_EMAILS = (window.ADMIN_EMAILS || ["chhabratisha9@gmail.com"]).map((e) =>
  String(e).trim().toLowerCase()
);

const gate = document.getElementById("admin-auth-gate");
const msgEl = document.getElementById("admin-gate-msg");
const btn = document.getElementById("admin-gate-signin");
const signOutBtn = document.getElementById("admin-gate-signout");

const cfg = window.MK_STORE?.getFirebaseConfig() || window.FIREBASE_CONFIG || {};
const app = initializeApp(cfg);
const auth = getAuth(app);
const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: "select_account" });

onAuthStateChanged(auth, (user) => {
  const email = (user?.email || "").trim().toLowerCase();
  if (user && user.emailVerified === true && ADMIN_EMAILS.includes(email)) {
    if (gate) gate.hidden = true;
    document.body.classList.remove("is-locked");
    return;
  }

  if (gate) gate.hidden = false;
  document.body.classList.add("is-locked");
  if (user) {
    if (msgEl) {
      msgEl.textContent = `Access denied for ${user.email}. Please sign in with the authorized admin Google account.`;
    }
    if (signOutBtn) signOutBtn.hidden = false;
  } else {
    if (msgEl) msgEl.textContent = "Sign in with the authorized admin Google account to manage Mom's Kitchen.";
    if (signOutBtn) signOutBtn.hidden = true;
  }
});

btn?.addEventListener("click", async () => {
  try {
    await signInWithPopup(auth, provider);
  } catch (err) {
    if (msgEl) msgEl.textContent = err.message || "Google Sign-In failed.";
  }
});

signOutBtn?.addEventListener("click", async () => {
  await signOut(auth);
});
