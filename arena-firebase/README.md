# Arena League

Arena League is the existing React/Vite + Capacitor Android app and public website, backed by a CodeIgniter 4 PHP API and MySQL database.

The migration keeps the existing Arena League product and visual identity while moving core application data and business rules to the PHP/MySQL backend. This is not the separate redesign experiment.

## Architecture

- **Android app:** React/Vite wrapped with Capacitor. Android application ID: `com.arenaleague.app`.
- **Website:** existing Arena League public website; public visitors should be able to view it and download the Android APK without signing in.
- **Backend:** CodeIgniter 4 REST API in `arena-backend/`.
- **Database:** MySQL migrations and transactional services in `arena-backend/app/Database/` and `arena-backend/app/Libraries/`.
- **Data layer:** `src/firebase/shim.ts` routes app actions to the PHP API handler registry in `src/firebase/handlers/index.ts`. Legacy SQL action files must not be treated as the active backend.
- **API default:** `https://api.arenaleague.in`. Set `VITE_ARENA_API_URL` to the deployed API URL when building the app and website.

Core authentication, profiles, tournaments, wallet operations, Arena Pass, daily rewards, staff permissions, and partner workflows are being migrated to the PHP/MySQL API. Firebase may still be used for web configuration or optional platform services, but the PHP API is the source of truth for the migrated business data.

## Local development

### Frontend and Android

1. Install Node.js 20 and the dependencies with `npm ci` inside `arena-firebase/`.
2. Configure the required `VITE_*` environment values without committing secrets.
3. Run `npm run build` to build the web app.
4. Run `npx cap sync android` and build a debug APK with the Android Gradle project.

The GitHub Android workflows set the Android version code to at least **184**, so a new build can update an installation of legacy build 183. They also apply Arena League launcher assets and enable Android's secure-window flag.

### PHP/MySQL backend

The backend and its production Docker configuration are in `arena-backend/`. Copy the backend environment example to a private `.env`, configure the MySQL connection, application URL, allowed website origins, token settings, and provider credentials, then start the Docker Compose stack and run the CodeIgniter migrations.

Do not commit `.env`, database passwords, API keys, OAuth client secrets, payment keys, signing keys, or service-account files.

## GitHub Actions

- **Arena League Website CI:** frontend install, checks, and website build.
- **Arena League PHP Backend CI:** PHP syntax checks, CodeIgniter route boot, MySQL migrations, API smoke tests, wallet/tournament/check-in/reward checks, and Docker validation.
- **Arena Android Migration CI:** Android debug APK build and artifact upload.
- **Build and deploy Arena League:** integrated website and Android build workflow. Production deployment steps are separate from pull-request validation.

The Android debug artifact is for QA and installation testing. It is not a Play Store release. A release build needs a protected Android signing keystore and matching signing configuration.


## India market policy and product direction

See ARENA_LEAGUE_MARKET_AND_LAUNCH.md in the repository root for the market evidence, product priorities, competitor observations and launch checklist. Indian law has a narrow exception for qualifying recognised and registered esports, which may charge entry/administrative fees and award performance-based prizes without bets, wagers or other stakes. Ordinary tournaments do not automatically qualify. The India deployment keeps game-linked money features disabled until the exact model and recognition/registration requirements are verified by qualified counsel and the competent authority.

## Staging performance checks

The API CI workflow contains functional smoke tests only; it does not prove 5,000 concurrent users. A staging-only k6 profile is available at arena-backend/tests/load/k6-public-read.js. Install k6 and run it only against a separate staging host:

    STAGING_CONFIRMATION=YES BASE_URL=https://staging-api.example/api/v1 TARGET_VUS=50 k6 run arena-backend/tests/load/k6-public-read.js

Do not point this script at production. Before claiming support for 5,000 simultaneous users, run distributed ramp, sustained, spike and recovery tests with production-like data and observe PHP-FPM queueing, database CPU/IOPS, lock waits, connection counts, cache hit rate, p95/p99 latency and errors.

## Required configuration before public launch

1. **Backend hosting:** deploy the PHP/MySQL Docker stack to a supported PHP 8.3/MySQL host or VPS. Firebase Spark Hosting does not host a CodeIgniter/MySQL server.
2. **Domain and CORS:** point the API hostname to the backend and configure the exact existing website domain in `ARENA_ALLOWED_ORIGINS`. The old website domain must be confirmed before changing production DNS or CORS.
3. **Google Sign-In and native messaging:** add the GitHub Actions secrets `GOOGLE_WEB_CLIENT_ID` and `GOOGLE_SERVICES_JSON_BASE64`; register the Android package and the SHA-1/SHA-256 fingerprints for the signing certificates in the appropriate Google/Firebase project. If these secrets are absent, CI can still produce a debug APK, but Google Sign-In and native Firebase messaging are not configured.
4. **Release signing:** configure a private release keystore and GitHub Actions secrets before distributing a signed release.
5. **Gaming-money policy:** India is the default market (`ARENA_MARKET_COUNTRY=IN`). A central server-side policy blocks game-linked deposits, withdrawals, paid entries, coin stakes and cash-prize features in India even if `ARENA_LIVE_MONEY_ENABLED=true` is accidentally set. Do not change this to bypass Indian law. Other countries require a separately reviewed deployment plus explicit legal and payment-provider approval flags. Ordinary retail commerce requires its own separately reviewed payment design.
6. **Operations:** configure production backups, logs, monitoring, HTTPS, database access restrictions, and a tested restore procedure.

A green CI run proves only the workflows and tests that ran. It does not prove the backend is deployed, a payment provider is approved, Google Sign-In works on a physical device, or the app is ready for public launch.
## Release verification status

The migration Android workflow can be run from GitHub Actions or by pushing a change under this directory. Its debug APK is a QA artifact only. The workflow sets the Android version code to at least 184 and applies the Arena League launcher icon and secure-window setting. A Play Store/public release still requires the permanent signing keystore, matching OAuth fingerprints, a configured production API origin, and physical-device sign-in/session tests. Do not distribute the debug artifact as the public release. The PHP API must be deployed and health-checked before a production app build is published.
