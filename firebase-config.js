// Firebase Web Configuration for Mom's Kitchen
// -------------------------------------------------------------------
// To enable live Google Sign-In:
// 1. Go to https://console.firebase.google.com/ -> Create/Open project
// 2. Build -> Authentication -> Sign-in method -> Enable "Google"
// 3. Authentication -> Settings -> Authorized domains -> Add: 127.0.0.1 and localhost
// 4. Project Settings -> General -> Your apps -> Add Web app (</>)
// 5. Copy the firebaseConfig object below and save (or update from admin.html -> Settings)

window.FIREBASE_CONFIG = {
  apiKey: "REPLACE_WITH_YOUR_API_KEY",
  authDomain: "REPLACE_WITH_YOUR_PROJECT.firebaseapp.com",
  projectId: "REPLACE_WITH_YOUR_PROJECT_ID",
  storageBucket: "REPLACE_WITH_YOUR_PROJECT.appspot.com",
  messagingSenderId: "REPLACE_WITH_YOUR_SENDER_ID",
  appId: "REPLACE_WITH_YOUR_APP_ID",
};

// Optional: list of Google emails allowed to access admin controls when Firebase Auth is live
window.ADMIN_EMAILS = [
  "admin@momskitchen.in",
];
