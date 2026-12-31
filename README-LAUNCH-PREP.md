# Arena League — launch preparation

The existing Arena League React/Capacitor app and public website are retained. The migration branch introduces a CodeIgniter 4 + MySQL API behind the existing app action interface. This is an isolated migration candidate; the production `main` branch, current website and Firebase production data have not been cut over.

## Project structure
- `arena-firebase/` — React/Vite + Capacitor Android app and PHP API client compatibility layer.
- `arena-backend/` — CodeIgniter 4 API, MySQL migrations, Docker production stack and backup scripts.
- `website/` — React/Vite public website and content editor.
- `.github/workflows/` — website, backend and Android build/validation workflows.

## Active app integration
The app's `src/firebase/shim.ts` preserves the legacy action-hook interface while dispatching supported actions through `src/firebase/handlers/index.ts` to the CodeIgniter API. Firebase remains present for configured Firebase-native services, but the migrated business data actions are served by the PHP API. `arena-firebase/PORTING_TODO.txt` documents the intentionally unavailable legacy mutations and the replacement API workflows.

The static action coverage audit is a name/route mapping check only. It is not proof that every screen, permission combination, or live workflow has been exercised. The remaining release regression scope includes shop/coupons, support/community, creator flows, account recovery, staff/admin screens, cancellation/refund reconciliation and physical-device testing.

## Backend and money safety
The backend includes authenticated player sessions, server-side admin/staff permissions, tournament registration and slot booking, wallet ledger operations, daily rewards, Arena Pass and administrative workflows. CI exercises schema migrations, API smoke tests and selected wallet/tournament workflows in an isolated test database.

`ARENA_LIVE_MONEY_ENABLED=false` is the required default. Do not enable deposits, paid entries, withdrawals, cash prizes or real-money coupon purchases until the exact contest/payment model has written legal review, merchant/provider approval, configured secrets, signed webhook verification, reconciliation and sandbox/live tests. Business registration alone does not establish provider approval.

## Android build
GitHub Actions can build a debug APK for QA. A debug APK is not a signed public release and may not update an already-installed build signed with a different key. A production APK/AAB requires the permanent signing keystore and protected CI secrets. Google Sign-In requires the web client ID and the correct Android signing fingerprints; native Firebase services require the matching Firebase Android configuration.

## Production requirements still outstanding
1. Provision and secure a PHP 8.2+ host with MySQL 8, HTTPS, private database networking, monitoring and tested off-server backups.
2. Configure production-only environment secrets, SMTP, Google OAuth, encryption key, allowed origins and owner account.
3. Rehearse Firebase account linking/password reset and any required data migration; never copy Firebase password hashes into the new password store.
4. Complete the full app/module regression suite and real-device tests, including cancellation/refunds, staff permissions, wallet ledger, shop, support, community and account recovery.
5. Configure the permanent Android signing key, verify update-over-existing-install, and test Google Sign-In with release fingerprints.
6. Complete provider merchant approval, webhook/sandbox tests and written legal review before enabling any real-money feature.
7. Rehearse encrypted backup restore, rollback, staged load testing and incident recovery.

## Release and cutover policy
This migration branch and its pull request are not production. No VPS, production database or DNS cutover has been provisioned as part of this work. Keep the current production app/site intact until all release gates pass and the operator explicitly approves cutover. Never claim the app is live or launch-ready based only on a successful build or CI run.
