// Displays ONLY approved verified-buyer ratings & reviews from Firestore /reviews.
// Homepage strip stays hidden until at least 1 real approved review exists.
import { fetchApprovedReviews } from "./firebase-db.js?v=20261230zh";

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
      existing.textContent = label;
    } else {
      const badge = document.createElement("span");
      badge.className = "dish-rating-badge";
      badge.title = `Rated ${st.avg}/5 from ${st.count} verified ${st.count === 1 ? "review" : "reviews"}`;
      badge.textContent = label;
      h4.appendChild(badge);
    }
  });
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

  grid.innerHTML = reviews
    .slice(0, 6)
    .map((r) => {
      const stars = Math.round(Math.min(5, Math.max(1, Number(r.rating) || 0)));
      const scopeLabel =
        r.type === "dish" && (r.dishName || r.dishId)
          ? esc(r.dishName || r.dishId)
          : `Order ${esc(r.orderRef || "")}`;
      return `
        <article class="vr-card">
          <div class="vr-card-top">
            <span class="vr-stars" aria-label="${stars} out of 5 stars">${"★".repeat(stars)}${"☆".repeat(5 - stars)}</span>
            <span class="vr-badge">✓ Verified Buyer</span>
          </div>
          ${r.comment ? `<p class="vr-quote">“${esc(r.comment)}”</p>` : `<p class="vr-quote is-empty">Rated ${stars}/5 stars</p>`}
          <div class="vr-meta">
            <strong>${esc(r.authorName || "Verified Customer")}</strong>
            <span>${scopeLabel}</span>
          </div>
        </article>`;
    })
    .join("");

  section.hidden = false;
}

(async () => {
  const approved = await fetchApprovedReviews();
  if (!approved.length) return;

  const stats = buildDishStats(approved);
  renderHomepageReviews(approved);
  applyDishBadges(stats);

  // Re-apply badges whenever the dish picker re-renders (tabs/search)
  const pickerEl = document.getElementById("dish-picker-list") || document.querySelector("#set-table");
  if (pickerEl) {
    const obs = new MutationObserver(() => applyDishBadges(stats));
    obs.observe(pickerEl, { childList: true, subtree: true });
  }
})();
