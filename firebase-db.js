// Cloud Firestore helper module for Mom's Kitchen
// Syncs customer profiles, addresses, preferences, favourites, notifications & orders across devices.

import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  collection,
  addDoc,
  query,
  where,
  orderBy,
  getDocs,
  updateDoc,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

function getDb() {
  const cfg = window.MK_STORE?.getFirebaseConfig() || window.FIREBASE_CONFIG || {};
  if (!cfg || !cfg.apiKey || String(cfg.apiKey).startsWith("REPLACE_WITH")) {
    return null;
  }
  const app = getApps().length ? getApp() : initializeApp(cfg);
  return getFirestore(app);
}

export async function loadUserProfile(uid, fallbackUser = {}) {
  const cacheKey = `mk_profile_${uid}`;
  const defaults = {
    displayName: fallbackUser.displayName || "",
    email: fallbackUser.email || "",
    phone: "",
    whatsapp: "",
    dob: "",
    preferences: {
      spiceLevel: "Homestyle",
      jainMode: false,
      cookingNote: "",
    },
    notifications: {
      orderUpdates: true,
      whatsappAlerts: false,
      weekendOffers: true,
    },
    addresses: [],
    favourites: [],
  };

  let cached = null;
  try {
    cached = JSON.parse(localStorage.getItem(cacheKey) || "null");
  } catch {}

  const db = getDb();
  if (!db) {
    return { ...defaults, ...(cached || {}) };
  }

  try {
    const snap = await getDoc(doc(db, "users", uid));
    if (snap.exists()) {
      const merged = {
        ...defaults,
        ...snap.data(),
        preferences: { ...defaults.preferences, ...(snap.data().preferences || {}) },
        notifications: { ...defaults.notifications, ...(snap.data().notifications || {}) },
      };
      localStorage.setItem(cacheKey, JSON.stringify(merged));
      return merged;
    }
  } catch (err) {
    console.warn("Firestore profile read fallback to cache:", err.message);
  }
  return { ...defaults, ...(cached || {}) };
}

export async function saveUserProfile(uid, profileData) {
  const cacheKey = `mk_profile_${uid}`;
  localStorage.setItem(cacheKey, JSON.stringify(profileData));
  const db = getDb();
  if (!db) return { synced: false };

  try {
    await setDoc(
      doc(db, "users", uid),
      { ...profileData, updatedAt: serverTimestamp() },
      { merge: true }
    );
    return { synced: true };
  } catch (err) {
    console.warn("Firestore profile write error:", err.message);
    return { synced: false, error: err.message };
  }
}

export async function deleteUserProfileData(uid) {
  localStorage.removeItem(`mk_profile_${uid}`);
  const db = getDb();
  if (!db) return { synced: false };
  try {
    await deleteDoc(doc(db, "users", uid));
    return { synced: true };
  } catch (err) {
    console.warn("Firestore profile delete error:", err.message);
    return { synced: false, error: err.message };
  }
}

export async function createOrderInFirestore(orderRecord) {
  const db = getDb();
  if (!db || !orderRecord?.uid) return null;
  try {
    const ref = await addDoc(collection(db, "orders"), {
      ...orderRecord,
      createdAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    console.warn("Firestore order write skipped:", err.message);
    return null;
  }
}

export async function fetchUserOrders(uid, email = "") {
  const localOrders = (window.MK_STORE?.getOrders() || []).filter(
    (o) => (uid && o.uid === uid) || (email && (o.email || "").toLowerCase() === email.toLowerCase())
  );

  const db = getDb();
  if (!db || !uid) return localOrders;

  try {
    const q = query(collection(db, "orders"), where("uid", "==", uid));
    const snap = await getDocs(q);
    const remote = snap.docs.map((d) => ({ firestoreId: d.id, ...d.data() }));
    remote.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));

    // Merge remote + any unsynced local orders by ref
    const byRef = new Map();
    [...remote, ...localOrders].forEach((o) => {
      if (o?.ref && !byRef.has(o.ref)) byRef.set(o.ref, o);
    });
    return Array.from(byRef.values()).sort((a, b) =>
      String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
    );
  } catch (err) {
    console.warn("Firestore orders read fallback to local:", err.message);
    return localOrders;
  }
}

export async function fetchAllOrdersAdmin() {
  const db = getDb();
  if (!db) return window.MK_STORE?.getOrders() || [];
  try {
    const snap = await getDocs(query(collection(db, "orders"), orderBy("createdAt", "desc")));
    return snap.docs.map((d) => ({ firestoreId: d.id, ...d.data() }));
  } catch (err) {
    console.warn("Admin Firestore orders read fallback:", err.message);
    return window.MK_STORE?.getOrders() || [];
  }
}

export async function updateOrderStatusInFirestore(firestoreId, status) {
  const db = getDb();
  if (!db || !firestoreId) return false;
  try {
    await updateDoc(doc(db, "orders", firestoreId), { status, updatedAt: serverTimestamp() });
    return true;
  } catch (err) {
    console.warn("Firestore order status update failed:", err.message);
    return false;
  }
}

export async function updateOrderPaymentStatusInFirestore(firestoreId, paymentStatus) {
  const db = getDb();
  if (!db || !firestoreId) return false;
  try {
    await updateDoc(doc(db, "orders", firestoreId), { paymentStatus, updatedAt: serverTimestamp() });
    return true;
  } catch (err) {
    console.warn("Firestore payment status update failed:", err.message);
    return false;
  }
}

export async function loadSiteConfigFromFirestore() {
  const db = getDb();
  if (!db) return null;
  try {
    const snap = await getDoc(doc(db, "config", "site"));
    if (!snap.exists()) return null;
    const payload = snap.data() || {};
    if (!payload.data || typeof payload.data !== "object") return null;
    return {
      data: payload.data,
      version: String(payload.version || payload.updatedAt?.toMillis?.() || ""),
    };
  } catch (err) {
    console.warn("Firestore site config read skipped:", err.message);
    return null;
  }
}

export async function saveSiteConfigToFirestore(siteData) {
  const db = getDb();
  if (!db) return { ok: false, error: "Firebase not configured" };
  try {
    const jsonBytes = new Blob([JSON.stringify(siteData)]).size;
    if (jsonBytes > 900 * 1024) {
      return {
        ok: false,
        error: `Config is ${Math.round(jsonBytes / 1024)} KB (max ~900 KB for Firestore). Use smaller photos or image URLs.`,
      };
    }
    const version = String(Date.now());
    await setDoc(doc(db, "config", "site"), {
      data: siteData,
      version,
      updatedAt: serverTimestamp(),
    });
    localStorage.setItem("mk_site_data_ver", version);
    return { ok: true, version };
  } catch (err) {
    console.warn("Firestore site config write failed:", err.message);
    return { ok: false, error: err.message || "Permission denied or network error" };
  }
}

export async function resetSiteConfigInFirestore() {
  const db = getDb();
  if (!db) return false;
  try {
    await deleteDoc(doc(db, "config", "site"));
    localStorage.removeItem("mk_site_data_ver");
    return true;
  } catch (err) {
    console.warn("Firestore site config reset failed:", err.message);
    return false;
  }
}

// Expose helper on window for non-module scripts (app.js, admin.js)
window.MK_DB = {
  loadUserProfile,
  saveUserProfile,
  deleteUserProfileData,
  createOrderInFirestore,
  fetchUserOrders,
  fetchAllOrdersAdmin,
  updateOrderStatusInFirestore,
  updateOrderPaymentStatusInFirestore,
  loadSiteConfigFromFirestore,
  saveSiteConfigToFirestore,
  resetSiteConfigInFirestore,
};
