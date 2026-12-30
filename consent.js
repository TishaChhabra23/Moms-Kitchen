// Accessible Privacy & Storage Consent Banner — Mom's Kitchen
// Stores user choice in localStorage ("mk_cookie_consent"): { essential: true, functional: bool, analytics: false, marketing: false, ts }
(() => {
  const KEY = "mk_cookie_consent";

  function readConsent() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || "null");
      return raw && typeof raw === "object" ? raw : null;
    } catch {
      return null;
    }
  }

  function saveConsent(prefs) {
    const record = {
      essential: true,
      functional: Boolean(prefs.functional),
      analytics: false,
      marketing: false,
      ts: new Date().toISOString(),
    };
    localStorage.setItem(KEY, JSON.stringify(record));
    window.MK_CONSENT = record;
    closeBanner();
  }

  window.MK_CONSENT = readConsent() || { essential: true, functional: false, analytics: false, marketing: false };

  let bannerEl = null;

  function closeBanner() {
    if (bannerEl) {
      bannerEl.hidden = true;
    }
  }

  function buildBanner() {
    if (bannerEl) return bannerEl;
    bannerEl = document.createElement("div");
    bannerEl.id = "mk-consent-banner";
    bannerEl.setAttribute("role", "dialog");
    bannerEl.setAttribute("aria-modal", "false");
    bannerEl.setAttribute("aria-label", "Privacy and storage preferences");
    bannerEl.innerHTML = `
      <style>
        #mk-consent-banner[hidden] { display: none !important; }
        #mk-consent-banner {
          position: fixed;
          left: 14px;
          right: 14px;
          bottom: 44px;
          max-width: 680px;
          margin: 0 auto;
          z-index: 950;
          background: rgba(34, 9, 12, 0.97);
          color: #fff;
          border: 1px solid rgba(255, 184, 0, 0.45);
          border-radius: 18px;
          padding: 16px 18px;
          box-shadow: 0 20px 50px rgba(0, 0, 0, 0.55);
          font-family: "Inter", system-ui, sans-serif;
          font-size: 13px;
          line-height: 1.45;
          backdrop-filter: blur(12px);
        }
        #mk-consent-banner p { margin: 0 0 12px; color: rgba(255,255,255,0.9); }
        #mk-consent-banner a { color: #ffb800; font-weight: 700; text-decoration: underline; }
        .mk-consent-actions { display: flex; flex-wrap: wrap; gap: 8px; }
        .mk-consent-actions button {
          border-radius: 999px;
          padding: 8px 14px;
          font-size: 12px;
          font-weight: 800;
          cursor: pointer;
          border: 1px solid rgba(255,255,255,0.3);
          background: transparent;
          color: #fff;
        }
        .mk-consent-actions button.primary {
          background: #ffb800;
          border-color: #ffb800;
          color: #24070b;
        }
        .mk-consent-actions button:focus-visible { outline: 2px solid #ffb800; outline-offset: 2px; }
        .mk-consent-custom {
          margin-top: 12px;
          padding-top: 12px;
          border-top: 1px solid rgba(255,255,255,0.14);
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .mk-consent-custom[hidden] { display: none !important; }
        .mk-consent-custom label { display: flex; align-items: center; gap: 8px; font-size: 12.5px; cursor: pointer; }
      </style>
      <p>
        We use <strong>essential browser storage</strong> (cart &amp; sign-in) and optional functional storage (remembering preferences &amp; notifications). We do <strong>not</strong> use ads or analytics trackers.
        See our <a href="cookies.html">Cookie Policy</a> &amp; <a href="privacy.html">Privacy Policy</a>.
      </p>
      <div class="mk-consent-actions">
        <button type="button" id="mk-c-accept" class="primary">Accept All</button>
        <button type="button" id="mk-c-reject">Reject Optional</button>
        <button type="button" id="mk-c-custom-toggle" aria-expanded="false">Customize</button>
      </div>
      <div class="mk-consent-custom" id="mk-c-custom-panel" hidden>
        <label><input type="checkbox" checked disabled /> Essential storage (cart, sign-in, menu cache) — Always active</label>
        <label><input type="checkbox" id="mk-c-func" /> Functional storage (local profile cache &amp; notification read states)</label>
        <label><input type="checkbox" disabled /> Analytics &amp; marketing cookies — None used</label>
        <div>
          <button type="button" id="mk-c-save" class="primary" style="border-radius:999px;padding:7px 14px;font-size:12px;font-weight:800;border:none;cursor:pointer;">Save Preferences</button>
        </div>
      </div>
    `;
    document.body.appendChild(bannerEl);

    bannerEl.querySelector("#mk-c-accept").addEventListener("click", () => saveConsent({ functional: true }));
    bannerEl.querySelector("#mk-c-reject").addEventListener("click", () => saveConsent({ functional: false }));
    const toggle = bannerEl.querySelector("#mk-c-custom-toggle");
    const panel = bannerEl.querySelector("#mk-c-custom-panel");
    const funcBox = bannerEl.querySelector("#mk-c-func");
    toggle.addEventListener("click", () => {
      const open = panel.hidden;
      panel.hidden = !open;
      toggle.setAttribute("aria-expanded", String(open));
      funcBox.checked = Boolean(readConsent()?.functional);
    });
    bannerEl.querySelector("#mk-c-save").addEventListener("click", () => saveConsent({ functional: funcBox.checked }));
    return bannerEl;
  }

  window.openCookiePreferences = () => {
    const el = buildBanner();
    el.hidden = false;
    const panel = el.querySelector("#mk-c-custom-panel");
    const toggle = el.querySelector("#mk-c-custom-toggle");
    if (panel) panel.hidden = false;
    if (toggle) toggle.setAttribute("aria-expanded", "true");
    el.querySelector("#mk-c-accept")?.focus();
  };

  document.addEventListener("DOMContentLoaded", () => {
    if (!readConsent()) {
      buildBanner();
    }
    document.getElementById("open-cookie-prefs-btn")?.addEventListener("click", (e) => {
      e.preventDefault();
      window.openCookiePreferences();
    });
  });
})();
