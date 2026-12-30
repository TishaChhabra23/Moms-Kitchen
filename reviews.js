// Displays ONLY approved verified-buyer ratings & reviews from Firestore /reviews.
// Homepage strip stays hidden until at least 1 real approved review exists.
import { fetchApprovedReviews } from "./firebase-db.js?v=20261230zi";

const REVIEWS_CACHE_KEY = "mk_reviews_cache_v1";
const REVIEWS_TTL_MS = 5 * 60 * 1000; // 5 minutes (public, non-PII approved reviews)

function esc(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function buildDishStats(reviews) {
  const buckets = {};
  reviews.forEach((r) => {
    if (r.type !== "dish" || !r.dishId) return;
    const val = Number(r.rating) || 0;
    if (val < 1 || val > 5) return;
    if (!buckets[r.dishId]) buckets[r.dishId] = { sum: 0, count: 0 };
    buckets[r.dishId].sum += val;
    buckets[r.dishId].count += 1;
  });
  const stats = {};
  Object.entries(buckets).forEach(([id, { sum, count }]) => {
    stats[id] = { avg: (sum / count).toFixed(1), count };
  });
  return stats;
}

function applyDishBadges(stats) {
  document.querySelectorAll(".picker-item").forEach((row) => {
    const fav = row.querySelector(".btn-fav[data-fav-id]");
    const dishId = fav?.getAttribute("data-fav-id");
    const h4 = row.querySelector(".picker-info h4");
    if (!dishId || !h4) return;
    const existing = h4.querySelector(".dish-rating-badge");
    const st = stats[dishId];
    if (!st) {
      if (existing) existing.remove();
      return;
    }
    const label = `★ ${st.avg} (${st.count})`;
    if (existing) {
      if (existing.textContent !== label) existing.textContent = label;
    } else {
      const badge = document.createElement("span");
      badge.className = "dish-rating-badge";
      badge.title = `Rated ${st.avg}/5 from ${st.count} verified ${st.count === 1 ? "review" : "reviews"}`;
      badge.textContent = label;
      h4.appendChild(badge);
    }
  });
}

function renderReviewCard(r, isClone = false) {
  const stars = Math.round(Math.min(5, Math.max(1, Number(r.rating) || 0)));
  const scopeLabel =
    r.type === "dish" && (r.dishName || r.dishId)
      ? esc(r.dishName || r.dishId)
      : `Order ${esc(r.orderRef || "")}`;
  return `
    <article class="vr-card"${isClone ? ' aria-hidden="true"' : ""}>
      <div class="vr-card-top">
        <span class="vr-stars"${isClone ? "" : ` aria-label="${stars} out of 5 stars"`}>${"★".repeat(stars)}${"☆".repeat(5 - stars)}</span>
        <span class="vr-badge">✓ Verified Buyer</span>
      </div>
      ${r.comment ? `<p class="vr-quote">“${esc(r.comment)}”</p>` : `<p class="vr-quote is-empty">Rated ${stars}/5 stars</p>`}
      <div class="vr-meta">
        <strong>${esc(r.authorName || "Verified Customer")}</strong>
        <span>${scopeLabel}</span>
      </div>
    </article>`;
}

function renderHomepageReviews(reviews) {
  const section = document.getElementById("verified-reviews-section");
  const grid = document.getElementById("verified-reviews-grid");
  const summary = document.getElementById("verified-reviews-summary");
  if (!section || !grid) return;

  if (!reviews.length) {
    section.hidden = true;
    return;
  }

  const avg = (
    reviews.reduce((s, r) => s + Math.min(5, Math.max(1, Number(r.rating) || 0)), 0) /
    reviews.length
  ).toFixed(1);

  if (summary) {
    summary.textContent = `${avg} ★ average from ${reviews.length} verified ${reviews.length === 1 ? "review" : "reviews"}`;
  }

  const shown = reviews.slice(0, 20);
  const useMarquee = shown.length > 3;

  grid.classList.toggle("is-marquee", useMarquee);
  grid.classList.toggle("is-few", !useMarquee);
  grid.dataset.count = String(shown.length);

  if (useMarquee) {
    const dur = Math.max(28, shown.length * 7);
    grid.innerHTML = `<div class="vr-track" style="--vr-dur:${dur}s;">${
      shown.map((r) => renderReviewCard(r, false)).join("") +
      shown.map((r) => renderReviewCard(r, true)).join("")
    }</div>`;
  } else {
    grid.innerHTML = shown.map((r) => renderReviewCard(r, false)).join("");
  }

  section.hidden = false;
}

function readCachedReviews() {
  try {
    const raw = localStorage.getItem(REVIEWS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.items)) return null;
    return {
      items: parsed.items,
      fresh: Date.now() - Number(parsed.ts || 0) < REVIEWS_TTL_MS,
    };
  } catch {
    return null;
  }
}

function writeCachedReviews(items) {
  try {
    localStorage.setItem(REVIEWS_CACHE_KEY, JSON.stringify({ ts: Date.now(), items }));
  } catch {}
}

(async () => {
  let activeStats = {};
  let obsAttached = false;
  let rafQueued = false;

  const scheduleBadges = () => {
    if (rafQueued) return;
    rafQueued = true;
    requestAnimationFrame(() => {
      rafQueued = false;
      applyDishBadges(activeStats);
    });
  };

  const applyAll = (list) => {
    activeStats = buildDishStats(list);
    renderHomepageReviews(list);
    applyDishBadges(activeStats);

    if (!obsAttached && list.length) {
      const pickerEl = document.getElementById("dish-picker-list") || document.querySelector("#set-table");
      if (pickerEl) {
        obsAttached = true;
        const obs = new MutationObserver(scheduleBadges);
        obs.observe(pickerEl, { childList: true, subtree: true });
      }
    }
  };

  // 1. Show cached approved reviews instantly (if present)
  const cached = readCachedReviews();
  const prevSig = cached ? JSON.stringify(cached.items.map((r) => [r.id, r.rating, r.comment, r.status])) : "";
  if (cached && cached.items.length) {
    applyAll(cached.items);
  }

  // 2. Skip refetch only if cache is fresh (< 5 min); otherwise refetch in background
  if (cached && cached.fresh) return;

  const fresh = await fetchApprovedReviews();
  writeCachedReviews(fresh);
  const nextSig = JSON.stringify(fresh.map((r) => [r.id, r.rating, r.comment, r.status]));
  if (nextSig !== prevSig) {
    applyAll(fresh);
  }
})();
