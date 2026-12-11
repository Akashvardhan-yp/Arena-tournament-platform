# Arena League — Firebase workspace

The supplied Claude app and website source are integrated as separate build targets. The current page layouts, components, typography, colors and theme are retained; this integration changes the data/backend layer, not the visual design.

## Project structure
- `arena-firebase/` — React/Vite + Firebase + Capacitor Android app.
- `website/` — React/Vite public website and admin content editor.
- `.github/workflows/import-arena-project.yml` — builds the website and debug APK, deploys Hosting and Firestore rules.

## Firebase connection
Both projects use the same Firebase project and the same six `VITE_FB_*` GitHub Actions secrets. The website stores public content in Firestore collections prefixed `web_`; the app uses its own collections. The website and app no longer import or call the UI Bakery data service. The old action API shape is bridged by a local module at `src/firebase/shim.ts`, aliased as `@arena/firebase-data`; this is local compatibility code, not an external UI Bakery connection.

Website admin access uses Firebase Authentication. The configured administrator email must be verified; Firestore rules enforce the same verified-email allowlist as well as existing admin claims.

## Current implementation status — not production complete
- Website: its 44 original content actions have Firebase/Firestore handlers. Existing site content still needs to be migrated/seeded and every admin form must be tested.
- Android app: the uploaded source contains 304 original action files. Current Firebase coverage is **37/304**; **267 actions remain unported**. See `arena-firebase/PORTING_TODO.txt` and run `npm run coverage` from `arena-firebase/`.
- Critical tournament entry/slot booking, match results/prize payout, Arena Pass, shop/coupons, support/community, transfers and other workflows are not yet complete or verified.

## Firebase plan limitation
Firebase Authentication, Firestore and Hosting can run on the Spark plan within its quotas. The supplied app calls Firebase Cloud Functions for secure wallet, payment, referral and other privileged operations. Deploying Cloud Functions requires the Blaze pay-as-you-go plan. I have not upgraded the project or enabled billing. Without Functions, those server-side operations are not operational; do not accept real deposits, withdrawals, paid entries or prize payouts.

## APK
The current workflow builds a **debug APK** for testing and publishes it as `ArenaLeague.apk`. A debug APK is not a signed production release. Public release requires a protected signing keystore and end-to-end testing. Never commit signing keys, passwords, service-account JSON or other secrets.

## Next checks
1. Verify the GitHub Actions build and Firebase Hosting deployment after each source change.
2. Confirm Firebase Authentication providers, authorized domains and the admin email verification.
3. Seed/migrate website content into the `web_*` Firestore collections.
4. Implement and security-test the remaining 267 app actions.
5. Decide whether to remain on Spark (with Cloud Functions-dependent features unavailable) or explicitly approve Blaze for server-side functions.
