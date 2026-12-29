# Mom's Kitchen — Pure Veg Cloud Kitchen

A static, responsive one-page website and admin studio for **Mom's Kitchen**, a **100% Pure Vegetarian Home-Style Cloud Kitchen** in Gurugram, Haryana.

Built with plain HTML, CSS, and vanilla JavaScript (no framework, no build step), backed by a single centralized data file (`data.js`), **Firebase Google Authentication** for checkout, and a live **Admin Dashboard** (`admin.html`).

---

## Features

- **Rotating Hero Table** — 8 signature pure-veg dishes arranged on a draggable rotating linen table with dynamic background themes, concentric spotlight rings, inline flavour breakdown (`HEAT`, `UMAMI`, `SWEET`, `TANG`, `SMOKE`), ingredient callouts, quantity selector, and persistent prev/next navigation.
- **Set Your Own Table (Live Order Builder)** — Browse all **55 menu items + 6 meal combos** across 9 categories (*Sabzis*, *Dal & Legumes*, *Parathas*, *Roti & Breads*, *Rice*, *Breakfast*, *Snacks*, *Sweets*, *Meal Combos*). Adding items triggers a flying-to-table animation, dynamic non-overlapping plate rings, `×n` badges, and a live counting receipt total that carries into checkout.
- **Choose by Craving Strip** — One-click category jumps directly into the menu tabs or the 3D menu book.
- **Suggested Meal Combos** — All 6 PDF meal combos (*Ghar Ka Khana Thali*, *Punjabi Special Thali*, *Rajma Chawal*, *Paratha Combo*, *Kadhi Chawal Combo*, *Chole Bhature*) with quick **"Add to my order →"** buttons.
- **Inside Mom's Cloud Kitchen** — Expanding gallery strips highlighting pure-veg cooking, sabzis, dal, parathas, breads, rice, breakfast, snacks, and sweets.
- **3D Menu Book (`OPEN THE BOOK`)** — Scroll-driven 3D page-turning book covering all 8 menu chapters with chapter jump chips and a ribbon bookmark.
- **From the Spice Jar to Your Table** — Pinned horizontal scroll-linked journey (6 steps) with an animated SVG wave curve that draws as you scroll.
- **Small Batch. Sealed Hot.** — Interactive draggable split wipe showcasing kitchen craft, plus a service options modal (*Express Delivery*, *Scheduled Slot*, *Pickup Counter*, *Party Catering*).
- **Daily Specials Strip** — Auto-scrolling rotating specials that pause and expand on hover/tap.
- **Firebase Google Authentication** — Customers must sign in with **Google** before confirming their final order (`auth.js` + `firebase-config.js`). Confirmed orders are saved and displayed live in the Admin Dashboard.
- **Admin Dashboard (`admin.html`)** — Matching maroon/gold/off-white studio with 11 tabs to customize orders, brand & hours, hero dishes (including taste meters & ingredients), categories & all 55+ dishes (with direct image upload), combos, journey steps, offers, strips, 3D menu book chapters, daily specials, and Firebase config / JSON backup.

---

## Project Structure

```text
Moms-Kitchen/
├── index.html          # Main storefront (all sections + Google Sign-In modal)
├── styles.css          # Storefront theme, animations, and responsive styles
├── data.js             # Centralized Pure Veg menu, prices, combos, hours & content
├── site-store.js       # Merges Admin Dashboard overrides into window.SITE_DATA
├── app.js              # All storefront interactivity and scroll animations
├── firebase-config.js  # Firebase Web App config & admin email list
├── auth.js             # Firebase Google Sign-In module & checkout gate
├── admin.html          # Admin Dashboard UI
├── admin.css           # Admin Dashboard styles
├── admin.js            # Admin CRUD, image uploads, order management & backups
├── assets/images/      # Dish flat-lays, linen texture & journey photos
└── screenshots/        # Reference design screenshots
```

---

## Local Setup

1. Clone the repository:
   ```bash
   git clone https://github.com/TishaChhabra23/Moms-Kitchen.git
   cd Moms-Kitchen
   ```
2. Start any static HTTP server (ES modules in `auth.js` require HTTP, not `file://`):
   ```bash
   python -m http.server 8090 --bind 127.0.0.1
   ```
3. Open:
   - **Storefront:** `http://127.0.0.1:8090/index.html`
   - **Admin Dashboard:** `http://127.0.0.1:8090/admin.html`

---

## Firebase Google Auth Setup

1. Open the [Firebase Console](https://console.firebase.google.com/) and create or select a project.
2. Go to **Build → Authentication → Sign-in method** and enable **Google**.
3. Go to **Authentication → Settings → Authorized domains** and add `127.0.0.1` and `localhost` (without protocol or port).
4. Copy your Web App `firebaseConfig` object into **`firebase-config.js`** — or paste the keys directly in **`admin.html` → Firebase & Backup**.

---

## License

© 2026 Mom's Kitchen. All rights reserved.
