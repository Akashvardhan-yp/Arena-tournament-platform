# Arena League — CodeIgniter 4 + MySQL backend

This is the PHP/MySQL backend for the existing Arena League React/Capacitor app and public website. On the migration branch, the app and website data adapters route supported actions to this API. Production DNS, hosting, database cutover, and public release have **not** been completed.

## Architecture

- PHP 8.3 + CodeIgniter 4 REST API.
- MySQL 8 with InnoDB transactions and versioned migrations.
- Private password-protected Redis cache in the production Compose stack for shared cache-backed throttling; local development defaults to file cache.
- Bearer API tokens stored as SHA-256 hashes; passwords use secure password hashing.
- The React/Vite app calls this API through `arena-firebase/src/firebase/shim.ts` and `src/firebase/handlers/index.ts`.
- The default API origin is `https://api.arenaleague.in`; configure the actual production origin and allowed website origins before deployment.

## Implemented and covered by CI

- Registration, email/password login, persistent API sessions, logout and role checks. Session tokens currently have a one-year lifetime; logout revokes them.
- Player profiles and protected admin/staff routes.
- Tournament catalogue, category and mode data, slot holds, multi-slot registration, player registration history, tournament check-in windows, and match visibility.
- Atomic wallet-first tournament booking with row locks, slot capacity checks, bucket-level ledger entries and idempotency keys.
- Tournament cancellation with eligible wallet-bucket refunds and Sunday Special reward-coin refunds.
- Separate deposit, winnings and bonus wallet buckets, wallet transaction history, manual-deposit records and manual withdrawal request workflows. These are migration/legacy capabilities only; they are not available for India game-linked money use under the default market policy.
- ZapUPI adapter and provider-status reconciliation are present for isolated integration testing. The India deployment blocks game-linked deposits, withdrawals, paid tournament entry, coin stakes and cash-prize flows. No live payment capability is certified or enabled.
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
5. Replace `ARENA_REDIS_PASSWORD` with a long random secret before using production Compose. Start the stack with `docker compose --env-file .env -f docker-compose.production.yml up -d --build`; the API waits for MySQL and Redis health checks. Run `php spark migrate --all`, then verify `php spark routes` and `GET /api/v1/health`.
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


## Scaling and performance

- Tournament registration slots and match results are loaded with batched queries rather than one query per registration/match.
- API token activity timestamps update at most once every five minutes per token to reduce write amplification.
- Production Compose uses Redis for shared cache-backed rate limiting across API replicas; each replica must use the same protected Redis endpoint and an application-specific key prefix.
- The included staging-only k6 profile is `tests/load/k6-public-read.js`. Run it only against an isolated staging deployment. It tests public read endpoints and is not a 5,000-user certification.
- Before increasing traffic, load-test authenticated reads, registration, check-in and content interactions at realistic proportions. Observe p95/p99 latency, error rate, PHP-FPM queueing, Redis saturation, MySQL CPU/IOPS, lock waits, open connections and slow queries. Scale application replicas independently; use a managed/high-availability Redis and database design before multi-zone production.

## Production release gates

1. **Hosting and domain:** a PHP 8.3/MySQL host or VPS is required. Firebase Spark Hosting does not run this CodeIgniter/MySQL backend. No production server has been provisioned in this project work. Confirm the user's existing website domain before changing DNS or CORS.
2. **Google Sign-In/native messaging:** configure the GitHub Actions secrets `GOOGLE_WEB_CLIENT_ID` and `GOOGLE_SERVICES_JSON_BASE64`, register package `com.arenaleague.app`, and register SHA-1/SHA-256 fingerprints for the debug and release signing certificates. Without these secrets, a debug APK may build but Google Sign-In and native Firebase messaging are not configured.
3. **Release signing:** a private signing keystore and protected CI secrets are required for a signed distributable release. The debug APK is for QA, not Play Store distribution.
4. **India market policy:** `ARENA_MARKET_COUNTRY` defaults to `IN`. `MoneyFeaturePolicy` blocks game-linked deposits, withdrawals, paid tournament entries, coin stakes and cash-prize flows in India even if the legacy live-money flag is accidentally enabled. Do not override this to bypass Indian law. A separate ordinary retail checkout is a distinct product and needs its own legal, tax, payment-provider and accounting review. Any non-India market requires a separate deployment and written jurisdiction-specific legal/provider approval.
5. **Existing accounts/data:** Firebase passwords cannot be exported as plaintext. Existing users need a secure password-reset/email-verification or OAuth account-linking process. Rehearse export/import, account reconciliation and rollback before switching production.
6. **Operations:** configure HTTPS, secrets, logging, monitoring, backups, restore drills, rate limits and load testing.

This branch is an actively tested migration foundation, not a launch-ready public deployment. Do not claim payments are enabled, Google Sign-In works, or the backend is live until those release gates have been completed and verified.
