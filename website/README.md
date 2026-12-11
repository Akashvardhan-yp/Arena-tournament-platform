# Arena League – Website (Firebase)

Same site, same design: every page/component is the original file. Only the data layer changed —
`@arena/firebase-data` is aliased to `src/firebase/shim.ts`, and all 44 original actions (plain CRUD on 13 tables)
are implemented in `src/firebase/handlers.ts` on Firestore (collections `web_<table>`, numeric ids kept).

## What's new
- **Download button** (hero + header) downloads the APK straight away. URL priority: the URL set in Admin → Content →
  "Primary button URL" → otherwise the newest release from the app's admin ("App Updates", `app_versions.download_url`) → `#download`.
  Host the APK on this site at `/downloads/arena-league.apk` (same-origin = instant download; headers set in firebase.json).
- **/admin is now protected.** Originally it had no login. Now: Firebase sign-in + admin role, and Firestore rules block writes from anyone else.

## Setup (use the SAME Firebase project as the app)
1. `cp .env.example .env` (same six VITE_FB_* values as the app). `npm i`
2. Merge `firestore.rules.snippet` into your rules — already done in the app's `firestore.rules` from `arena-firebase.zip`; deploy those rules.
3. Seed the starter content: download a service-account key (Firebase console → Project settings → Service accounts), then
   `GOOGLE_APPLICATION_CREDENTIALS=serviceAccount.json npm run seed`
4. Hosting: create a second site (`firebase hosting:sites:create <name>`), copy `.firebaserc.example` → `.firebaserc`, then `npm run deploy`.
5. Copy your APK to `public/downloads/arena-league.apk` before deploying (or paste a hosted URL in Admin).
6. Add your domain (and the Hosting domain) to Firebase Auth → Settings → Authorized domains so admin login works.

Not run/tested here (no network in my sandbox); syntax-checked only.
