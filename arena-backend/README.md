# Arena League — CodeIgniter 4 + MySQL backend

This is the PHP/MySQL backend for the existing Arena League React/Capacitor app and public website. On the migration branch, the app and website data adapters route supported actions to this API. Production DNS, hosting, database cutover, and public release have **not** been completed.

## Architecture

- PHP 8.3 + CodeIgniter 4 REST API.
- MySQL 8 with InnoDB transactions and versioned migrations.
- Bearer API tokens stored as SHA-256 hashes; passwords use secure password hashing.
- The React/Vite app calls this API through `arena-firebase/src/firebase/shim.ts` and `src/firebase/handlers/index.ts`.
- The default API origin is `https://api.arenaleague.in`; configure the actual production origin and allowed website origins before deployment.

## Implemented and covered by CI

- Registration, email/password login, persistent API sessions, logout and role checks. Session tokens currently have a one-year lifetime; logout revokes them.
- Player profiles and protected admin/staff routes.
- Tournament catalogue, category and mode data, slot holds, multi-slot registration, player registration history, tournament check-in windows, and match visibility.
- Atomic wallet-first tournament booking with row locks, slot capacity checks, bucket-level ledger entries and idempotency keys.
- Tournament cancellation with eligible wallet-bucket refunds and Sunday Special reward-coin refunds.
- Separate deposit, winnings and bonus wallet buckets, wallet transaction history, manual UPI deposit requests, admin-recorded cash deposits, manual withdrawal requests, cancellation windows and redeem-code fulfillment.
- ZapUPI order creation and callback verification through the provider's Order Status API. Callback payloads alone do not credit wallets.
- Arena Pass plans, tier keys, duration pricing, perks, idempotent subscriptions, daily withdrawal caps and Sunday Special join limits.
- Daily check-in, streak rewards, daily quest progress and 100-coin quest claims. Reward coins have expiry and can only be spent on eligible Sunday Special entries.
- Staff add/list/suspend/reactivate/delete and granular permissions for dashboard, games, tournaments, schedules, users, wallet approvals, community and other supported admin modules.
- Partner Program application and video approval checks.
- Audit logs, provider credential encryption at rest, and API permission enforcement in the authentication filter.

The PHP backend CI runs syntax checks, CodeIgniter route boot, MySQL migrations, API smoke tests (including wallet history, staff wallet permissions, daily check-in, tournament booking/check-in and Arena Pass catalogue), and Docker validation. A green CI run is not the same as a live production deployment or a physical-device/payment-provider test.

## Local setup

1. Install PHP 8.3 with `intl`, `mbstring`, `mysqli`, `curl`, `openssl` and `json`; install Composer 2 and Docker Compose.
2. Copy `.env.example` to a private `.env`.
3. Configure the MySQL connection, `app.baseURL`, `ARENA_ALLOWED_ORIGINS`, token settings, `ARENA_OWNER_EMAIL`, and a random `ARENA_CREDENTIAL_ENCRYPTION_KEY`.
4. Keep `ARENA_LIVE_MONEY_ENABLED=false` during setup and testing.
5. Start the Docker Compose stack, run `composer install` if needed, run `php spark migrate --all`, then verify `php spark routes` and `GET /api/v1/health`.
6. Use HTTPS, a least-privilege MySQL account, restricted database network access, backups and a tested restore process.

Never commit `.env`, database passwords, OAuth secrets, payment-provider keys, service-account files, or signing keystores.

## Important API routes

- Health: `GET /api/v1/health`
- Identity: `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `POST /api/v1/auth/logout`
- Tournaments: `GET /api/v1/tournaments`, `GET /api/v1/tournaments/{id}`, `POST /api/v1/tournaments/{id}/hold-slots`, `POST /api/v1/tournaments/{id}/book`, `POST /api/v1/tournaments/{id}/check-in`, `GET /api/v1/tournaments/{id}/registrations`, `GET /api/v1/tournaments/{id}/matches`
- Rewards: `GET /api/v1/rewards/daily`, `POST /api/v1/rewards/daily/claim`, `POST /api/v1/rewards/quest/claim`
- Arena Pass: `GET /api/v1/arena-pass/plans`, subscription and milestone routes under `/api/v1/arena-pass`
- Wallet: `GET /api/v1/wallet/summary`, `GET /api/v1/wallet/transactions`, `GET /api/v1/wallet/payment-methods`, deposit and withdrawal routes under `/api/v1/wallet`
- ZapUPI: `POST /api/v1/wallet/deposits/zapupi`, `POST /api/v1/payments/zapupi/webhook`
- Admin: tournament CRUD/cancel, staff lifecycle, wallet approvals, Arena Pass settings, partner moderation and other protected routes under `/api/v1/admin`.

## Production release gates

1. **Hosting and domain:** a PHP 8.3/MySQL host or VPS is required. Firebase Spark Hosting does not run this CodeIgniter/MySQL backend. No production server has been provisioned in this project work. Confirm the user's existing website domain before changing DNS or CORS.
2. **Google Sign-In/native messaging:** configure the GitHub Actions secrets `GOOGLE_WEB_CLIENT_ID` and `GOOGLE_SERVICES_JSON_BASE64`, register package `com.arenaleague.app`, and register SHA-1/SHA-256 fingerprints for the debug and release signing certificates. Without these secrets, a debug APK may build but Google Sign-In and native Firebase messaging are not configured.
3. **Release signing:** a private signing keystore and protected CI secrets are required for a signed distributable release. The debug APK is for QA, not Play Store distribution.
4. **Payments:** `ARENA_LIVE_MONEY_ENABLED` must remain false until the merchant/payment provider confirms eligibility, credentials, webhook setup, settlement and applicable compliance requirements. Manual deposits, gateway verification, paid tournament entries, refunds and withdrawals require provider-side sandbox/live testing and reconciliation before real money is accepted.
5. **Existing accounts/data:** Firebase passwords cannot be exported as plaintext. Existing users need a secure password-reset/email-verification or OAuth account-linking process. Rehearse export/import, account reconciliation and rollback before switching production.
6. **Operations:** configure HTTPS, secrets, logging, monitoring, backups, restore drills, rate limits and load testing.

This branch is an actively tested migration foundation, not a launch-ready public deployment. Do not claim payments are enabled, Google Sign-In works, or the backend is live until those release gates have been completed and verified.
