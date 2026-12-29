// Syncs global Admin Studio edits (Firestore config/site) into every visitor's browser.
import { loadSiteConfigFromFirestore } from "./firebase-db.js";

(async () => {
  const remote = await loadSiteConfigFromFirestore();
  if (!remote || !remote.data) return;

  const localVer = localStorage.getItem("mk_site_data_ver") || "";
  if (remote.version && remote.version === localVer) return;

  // Store latest published site data locally and reload once so every section picks it up
  try {
    localStorage.setItem(window.MK_STORE?.DATA_KEY || "mk_site_data_override", JSON.stringify(remote.data));
    if (remote.version) localStorage.setItem("mk_site_data_ver", remote.version);

    const guardKey = `mk_synced_${remote.version || "latest"}`;
    if (!sessionStorage.getItem(guardKey)) {
      sessionStorage.setItem(guardKey, "1");
      location.reload();
    }
  } catch (err) {
    console.warn("Could not cache synced site config:", err.message);
  }
})();
