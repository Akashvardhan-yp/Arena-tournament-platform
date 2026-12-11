# Arena League — prepared launch workspace

This workspace combines the supplied Claude/Firebase Android app and the supplied UI Bakery website while keeping them as separate build targets in one repository.

## Structure
- `arena-firebase/` — React/Vite + Firebase + Capacitor Android app.
- `website/` — UI Bakery public website and admin content editor, moved to a standalone Vite project. Original page/component design is retained.
- `.github/workflows/arena-ci-deploy.yml` — builds a debug APK and website artifact on push to `main` or manual run.

## Shared Firebase setup
Both projects read the same six `VITE_FB_*` web-app configuration values. Configure them as GitHub Actions repository secrets and as local `.env` values when developing. For automatic Hosting deployment, also add `FIREBASE_SERVICE_ACCOUNT_JSON` as a GitHub Actions secret containing a dedicated Firebase deploy service-account JSON key. The workflow deploys Hosting only; it deliberately does not deploy Firestore rules or Functions before their security and behavior review. Firebase web config values are public client configuration; enforce access through Firestore rules and Auth custom claims.

Enable Email/Password and any other required providers in Firebase Authentication. Ensure your administrator account has the `roles: ['admin']` custom claim, as expected by the existing app's role sync and website admin gate.

## Important status — NOT YET PRODUCTION READY
The supplied app README and `PORTING_TODO.txt` state that 267 of 291 app actions are not ported to Firebase. Core tournament slot booking, match result/prize payout, Arena Pass, shop/coupons, support/community and other workflows remain incomplete or unverified. Do not accept real deposits, withdrawals, paid entries or prize payouts until those actions are implemented, security-reviewed and tested end-to-end.

The website compatibility adapter maps the original 44 website actions to Firestore collection names and requires admin claims for writes. Existing data must be migrated from the UI Bakery SQL datasource into those Firestore collections before the site displays the production content. The adapter is a migration scaffold and needs validation against actual source database rows and every admin form before launch.

## Download behavior
The workflow copies the built debug APK to `website/public/downloads/ArenaLeague.apk` before building the site. Once the website is hosted, a download link can point to `/downloads/ArenaLeague.apk`. Android users must confirm installation from their browser/download settings; websites cannot silently install an APK.

Debug APKs are for testing. Before public release, configure a protected Android signing keystore and generate a signed release APK. Never commit the keystore or passwords.

## Next validation steps
1. Install dependencies and run both builds; resolve any compiler/build errors.
2. Create/confirm Firebase project, configure Authentication, Firestore, Storage, Functions and billing as needed.
3. Review and test Firestore rules. The app's current broad catch-all rule is explicitly marked TODO in the supplied source and must be tightened before production.
4. Migrate website content and app data with a verified schema mapping.
5. Complete the remaining 267 app actions and run payment/tournament abuse and reconciliation tests.
6. Add GitHub repository secrets and deployment credentials. The workflow now builds artifacts and deploys Firebase Hosting when `FIREBASE_SERVICE_ACCOUNT_JSON` and `VITE_FB_PROJECT_ID` are configured. Firestore rules and Functions are intentionally not auto-deployed until reviewed.
