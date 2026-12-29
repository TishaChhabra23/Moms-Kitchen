# Free Official WhatsApp Bot Setup (Meta Cloud API + Vercel)

Your webhook is already built at **`api/whatsapp-webhook.js`** and deployed automatically to:
```
https://moms-kitchen-one.vercel.app/api/whatsapp-webhook
```

It costs **₹0/month** for 24×7 instant menu auto-replies, interactive category/item lists synced live from **Firestore `config/site`**, specials, order links, order tracking guidance, and feedback replies (everything inside Meta's free 24-hour customer service window).

---

## 5-Minute Setup (Test With Meta's Free Test Number First)

1. Go to **https://developers.facebook.com/** → click **Login** (top-right) and sign in with your Facebook/Meta account.
   - *(If it's your first time, click **Get Started** to enable your free Meta Developer account — `/apps/` shows a "link may be broken" page until you're logged in.)*
   - Then click **My Apps → Create App** → choose **Other** → **Business**.
2. Add the **WhatsApp** product to the app.
3. Under **WhatsApp → API Setup**, copy:
   - **Temporary access token** → save as `WHATSAPP_TOKEN`
   - **Phone number ID** → save as `WHATSAPP_PHONE_ID`
   - (Optional) Under **App Settings → Basic**, copy **App Secret** → save as `WHATSAPP_APP_SECRET`
4. Open **Vercel Dashboard → `moms-kitchen` → Settings → Environment Variables** and add:
   - `WHATSAPP_TOKEN`
   - `WHATSAPP_PHONE_ID`
   - `WHATSAPP_VERIFY_TOKEN` *(any secret phrase you invent, e.g. `moms-kitchen-verify-2026`)*
   - `WHATSAPP_APP_SECRET` *(optional — enables HMAC-SHA256 signature verification)*
5. Redeploy Vercel (or push any commit) so the new env vars take effect.
6. Back in **Meta Developer Console → WhatsApp → Configuration → Webhook → Edit**:
   - **Callback URL:** `https://moms-kitchen-one.vercel.app/api/whatsapp-webhook`
   - **Verify token:** exact same string as `WHATSAPP_VERIFY_TOKEN`
   - Click **Verify and save**, then click **Manage** and subscribe to **`messages`**.
7. Send **"Hi"** from your phone to Meta's test WhatsApp number — Mom's Kitchen replies instantly with interactive buttons!

---

## Free Already Without Any Setup
In **Admin Studio → Orders**, every order row now has a green **`WhatsApp ↗`** button that opens a pre-filled `wa.me` message with the customer's exact order ref, items, total, payment status, and live status update (*Confirmed / Preparing / Out for Delivery / Completed*).
