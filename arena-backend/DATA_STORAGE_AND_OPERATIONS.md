# Arena League — data storage, deployment and release handover

## Current state (migration branch)
This document describes the migration candidate on `migration/codeigniter4-mysql-foundation`. It is not a claim that production hosting or a public cutover has happened. The existing `main` branch, current public site, Firebase production project and existing users remain untouched.

## Where application data is stored

### Intended primary database
- Engine: **MySQL 8 / InnoDB**, database name configured as `arena_league` (see `.env.example`).
- Application: PHP 8.3 + CodeIgniter 4 API in `arena-backend/`.
- Migrations: 32 ordered CodeIgniter migrations under `app/Database/Migrations/`; the deploy operator runs `php spark migrate --all` against the new production database.
- The migration branch does not contain a live production database. No customer records have been moved into this database yet.

### Main data groups
- Identity and sessions: `users`, `api_tokens`, `player_profiles`.
- Games and competition: `games`, `game_modes`, `tournaments`, `tournament_registrations`, match/schedule and slot-hold tables.
- Money accounting: `wallet_accounts`, `wallet_ledger`, deposit/withdrawal requests, payment settings and idempotency records. INR amounts are stored as integer paise, not floating-point rupees. Wallet balances are split into deposit, winnings and bonus buckets.
- Administration/security: staff permission records, audit logs, economy settings and role/status fields.
- Other product modules: Arena Pass, quests/rewards, store/coupons, community/support, partner/affiliate, notifications and website/CMS content.
- The exact schema is created by the versioned migrations; do not manually create tables or edit balances in production.

### Security and transaction handling
- Passwords are stored as password hashes; API bearer tokens are stored as SHA-256 hashes, not plaintext tokens.
- MySQL tables use InnoDB. Wallet debits, idempotency checks, and tournament slot reservation are performed server-side in transactions with locking and constraints.
- Provider secrets and the credential-encryption key belong only in private server environment variables. Never put them in React code, APK assets, Git commits, screenshots or chat.
- MySQL must be private-network-only and not exposed to the public internet. Use a least-privilege database user, TLS for public traffic, encrypted backups and tested restore.

## Files and media
- Authenticated image uploads are stored on the backend's persistent `writable/uploads/media` volume with generated file names and image validation.
- The persistent media volume must be backed up with the database. Do not store user uploads only in a container's temporary filesystem.
- The Docker deployment design uses PHP-FPM, Nginx, Caddy/automatic HTTPS and private MySQL; the exact host/volume configuration must be installed and verified on the chosen VPS before production.

## What remains Firebase
- Existing Firebase project: `arena-tournament-ece06`. Firebase-native services are not automatically deleted by this migration.
- The migration branch routes supported business actions through the PHP API. Firebase project data remains the legacy source until a separately rehearsed export/import and cutover is approved.
- Firebase password hashes cannot be imported as user passwords. Existing users need an account-linking/password-reset/email-verification process. Do not switch the app to the new database without a tested user migration and rollback plan.
- Firebase Spark Hosting cannot host the PHP/MySQL API. A separate PHP/MySQL host is required.

## How the app and website connect
1. Android/React app and public React website make HTTPS requests to the CodeIgniter API.
2. The app stores its bearer session locally; the API validates the token hash, user status, role and staff permissions on each protected request.
3. The API reads/writes MySQL; the website is public for browsing/download information and does not require visitor login.
4. User media is served by the API from the persistent media volume.
5. The public API host is currently configured as a placeholder default, `https://api.arenaleague.in`. Replace it with the approved production API domain before release.

## Production environment (private server settings)
Set these in the hosting provider's secret environment, not in source code:
- MySQL host/database/user/password and strong root password.
- `app.baseURL`, `ARENA_API_BASE_URL`, `ARENA_ALLOWED_ORIGINS`, and the confirmed existing website domain.
- `ARENA_OWNER_EMAIL`, `ARENA_CREDENTIAL_ENCRYPTION_KEY`, SMTP credentials, Google OAuth web client ID and Firebase native configuration.
- Payment-provider credentials and webhook secret only after merchant onboarding; `ARENA_LIVE_MONEY_ENABLED=false` must remain until all required written approvals and sandbox/live verification are complete.
- Android release keystore and passwords as protected CI secrets. The old build-183 signing key was not available during this migration; a newly generated key will not be able to update an existing installation signed with the old key.

## Evidence and current blockers
- Backend workflow run 51647669605 passed CI (PHP syntax, CodeIgniter routes, MySQL migrations and API smoke/regression checks).
- Integrated build run 51647675948 completed: website build passed; Android debug APK build and Android 6, 10 and 15 emulator launch checks passed.
- Website deployment was skipped. Signed release build and GitHub Release publication were skipped because release signing credentials were not configured.
- No PHP/MySQL production server, production database, DNS/API deployment, permanent signing key, verified Google OAuth release fingerprints, provider-certified payment integration or full physical-device QA is currently available.
- Seven legacy action names remain intentionally unavailable; see `arena-firebase/PORTING_TODO.txt`. They are not silently replaced with insecure client-trusted payment or secret-storage operations.

## Deployment sequence
1. Choose/provision a PHP 8.3 + MySQL 8 VPS/host and configure persistent database/media volumes.
2. Set private server environment variables and HTTPS domains; preserve the old website domain once the owner confirms it.
3. Create a new empty `arena_league` database, run migrations, seed/configure the verified owner, and check `GET /api/v1/health`.
4. Complete Firebase account migration rehearsal and rollback; only then schedule cutover.
5. Configure OAuth and release signing secrets, build signed APK/AAB, and test install/update and Google sign-in on physical Android devices.
6. Complete app/site end-to-end regression, backups/restore, monitoring and load/soak tests.
7. Obtain required legal and payment-provider approvals before enabling real-money functions.
8. Deploy website and API, verify public links and admin access, and only then announce launch.

**Do not use this migration branch as the live service until every launch gate in `LAUNCH_GATES.md` is signed off.**
