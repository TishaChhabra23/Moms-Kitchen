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
  increment,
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

const inFlight = new Map();
function dedupe(key, fn) {
  if (inFlight.has(key)) return inFlight.get(key);
  const p = Promise.resolve()
    .then(fn)
    .finally(() => inFlight.delete(key));
  inFlight.set(key, p);
  return p;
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
  return dedupe("config:site", async () => {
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
  });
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

// ---------- VERIFIED CUSTOMER REVIEWS ----------
function makeReviewId(orderFirestoreId, type, dishId = "") {
  const safeOrder = String(orderFirestoreId || "").replace(/[^a-zA-Z0-9_-]/g, "");
  if (type === "dish") {
    const safeDish = String(dishId || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
    return `${safeOrder}__dish__${safeDish}`;
  }
  return `${safeOrder}__order`;
}

export async function submitReview({ uid, authorName, orderRef, orderFirestoreId, type, dishId = "", dishName = "", rating, comment = "", isUpdate = false }) {
  const db = getDb();
  if (!db) return { ok: false, error: "Firebase not configured" };
  if (!uid || !orderFirestoreId) return { ok: false, error: "Only synced orders can be reviewed." };

  const cleanType = type === "dish" ? "dish" : "order";
  const cleanRating = Math.max(1, Math.min(5, Math.round(Number(rating) || 0)));
  const cleanComment = String(comment || "").trim().slice(0, 300);
  const cleanAuthor = String(authorName || "Verified Customer").trim().slice(0, 80) || "Verified Customer";
  const cleanDishId = cleanType === "dish" ? String(dishId || "").trim().slice(0, 80) : "";
  const cleanDishName = cleanType === "dish" ? String(dishName || "").trim().slice(0, 100) : "";
  const reviewId = makeReviewId(orderFirestoreId, cleanType, cleanDishId);

  try {
    const ref = doc(db, "reviews", reviewId);
    if (isUpdate) {
      await updateDoc(ref, {
        authorName: cleanAuthor,
        dishName: cleanDishName,
        rating: cleanRating,
        comment: cleanComment,
        status: "pending",
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid,
        authorName: cleanAuthor,
        orderRef: String(orderRef || "").slice(0, 32),
        orderFirestoreId: String(orderFirestoreId).slice(0, 128),
        type: cleanType,
        dishId: cleanDishId,
        dishName: cleanDishName,
        rating: cleanRating,
        comment: cleanComment,
        status: "pending",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return { ok: true, id: reviewId };
  } catch (err) {
    console.warn("Firestore review submit failed:", err.message);
    return { ok: false, error: err.message || "Could not submit review." };
  }
}

export async function fetchMyReviews(uid) {
  const db = getDb();
  if (!db || !uid) return [];
  try {
    const q = query(collection(db, "reviews"), where("uid", "==", uid));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (err) {
    console.warn("Firestore my reviews read failed:", err.message);
    return [];
  }
}

export async function fetchApprovedReviews() {
  return dedupe("reviews:approved", async () => {
    const db = getDb();
    if (!db) return [];
    try {
      const q = query(collection(db, "reviews"), where("status", "==", "approved"));
      const snap = await getDocs(q);
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => {
        const ta = a.updatedAt?.toMillis?.() || a.createdAt?.toMillis?.() || 0;
        const tb = b.updatedAt?.toMillis?.() || b.createdAt?.toMillis?.() || 0;
        return tb - ta;
      });
      return list;
    } catch (err) {
      console.warn("Firestore approved reviews read skipped:", err.message);
      return [];
    }
  });
}

export async function fetchAllReviewsAdmin() {
  const db = getDb();
  if (!db) return [];
  try {
    const snap = await getDocs(collection(db, "reviews"));
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    list.sort((a, b) => {
      if (a.status !== b.status) return a.status === "pending" ? -1 : 1;
      const ta = a.createdAt?.toMillis?.() || 0;
      const tb = b.createdAt?.toMillis?.() || 0;
      return tb - ta;
    });
    return list;
  } catch (err) {
    console.warn("Admin reviews read failed:", err.message);
    return [];
  }
}

export async function setReviewStatusAdmin(reviewId, status) {
  const db = getDb();
  if (!db || !reviewId) return false;
  const clean = status === "approved" ? "approved" : "pending";
  try {
    await updateDoc(doc(db, "reviews", reviewId), {
      status: clean,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    console.warn("Admin review status update failed:", err.message);
    return false;
  }
}

export async function deleteReview(reviewId) {
  const db = getDb();
  if (!db || !reviewId) return false;
  try {
    await deleteDoc(doc(db, "reviews", reviewId));
    return true;
  } catch (err) {
    console.warn("Review delete failed:", err.message);
    return false;
  }
}

// ---------- IMMUTABLE ADMIN AUDIT LOG ----------
export async function logAdminAction({ actor = "chhabratisha9@gmail.com", action, target = "", detail = "" }) {
  const db = getDb();
  if (!db || !action) return false;
  try {
    await addDoc(collection(db, "auditLogs"), {
      actor: String(actor || "admin").slice(0, 254),
      action: String(action).slice(0, 80),
      target: String(target || "").slice(0, 120),
      detail: String(detail || "").slice(0, 300),
      createdAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    console.warn("Audit log write skipped:", err.message);
    return false;
  }
}

export async function fetchAuditLogsAdmin(maxRows = 100) {
  const db = getDb();
  if (!db) return [];
  try {
    const q = query(collection(db, "auditLogs"), orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    return snap.docs.slice(0, maxRows).map((d) => ({ id: d.id, ...d.data() }));
  } catch (err) {
    console.warn("Audit log read skipped:", err.message);
    return [];
  }
}

// ---------- CHECKOUT FUNNEL METRICS (PRIVACY-SAFE DAILY COUNTERS) ----------
function todayDateKey() {
  return new Date().toISOString().slice(0, 10);
}

export async function trackFunnelEvent(field) {
  const allowed = ["cartAdds", "checkoutViews", "ordersSubmitted"];
  if (!allowed.includes(field)) return false;
  const day = todayDateKey();
  // Dedupe per browser session per day so 1 user tapping "+" 10 times counts once
  const sKey = `mk_fn_${day}_${field}`;
  if (field !== "ordersSubmitted") {
    try {
      if (sessionStorage.getItem(sKey)) return false;
      sessionStorage.setItem(sKey, "1");
    } catch {}
  }
  const db = getDb();
  if (!db) return false;
  try {
    await setDoc(doc(db, "metrics", day), { [field]: increment(1) }, { merge: true });
    return true;
  } catch (err) {
    console.warn("Funnel track skipped:", err.message);
    return false;
  }
}

export async function fetchFunnelMetricsAdmin(days = 7) {
  const db = getDb();
  if (!db) return { cartAdds: 0, checkoutViews: 0, ordersSubmitted: 0, days: 0 };
  try {
    const keys = [];
    for (let i = 0; i < days; i++) {
      const d = new Date(Date.now() - i * 86400000);
      keys.push(d.toISOString().slice(0, 10));
    }
    const snaps = await Promise.all(keys.map((k) => getDoc(doc(db, "metrics", k)).catch(() => null)));
    const totals = { cartAdds: 0, checkoutViews: 0, ordersSubmitted: 0, days: 0 };
    snaps.forEach((s) => {
      if (s && s.exists()) {
        const d = s.data() || {};
        totals.cartAdds += Number(d.cartAdds || 0);
        totals.checkoutViews += Number(d.checkoutViews || 0);
        totals.ordersSubmitted += Number(d.ordersSubmitted || 0);
        totals.days += 1;
      }
    });
    return totals;
  } catch (err) {
    console.warn("Funnel read skipped:", err.message);
    return { cartAdds: 0, checkoutViews: 0, ordersSubmitted: 0, days: 0 };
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
  submitReview,
  fetchMyReviews,
  fetchApprovedReviews,
  fetchAllReviewsAdmin,
  setReviewStatusAdmin,
  deleteReview,
  logAdminAction,
  fetchAuditLogsAdmin,
  trackFunnelEvent,
  fetchFunnelMetricsAdmin,
};
