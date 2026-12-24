# Arena League — CodeIgniter 4 + MySQL backend

This CodeIgniter backend is wired to the existing Arena League React/Capacitor app and public website through the PHP API adapters on the migration branch. The adapters preserve the existing screens while routing app and website data/auth requests to this API. The branch is still not production: endpoint parity, account/data reconciliation, deployment and security checks must pass before cutover.

## Implemented in this increment

- PHP 8.2+ / CodeIgniter 4.7 API foundation with MySQL 8 CI.
- MySQL/InnoDB migrations for accounts, API tokens, player profiles, games, modes, tournaments, wallet accounts, wallet ledger, tournament entries and slot bookings, match results, daily schedules, staff permissions, deposits, withdrawals, gateway settings and audit records.
- Email/password registration and login with password hashing and opaque bearer tokens stored only as SHA-256 hashes. Session token lifetime is one year; logout revokes the token.
- Optional first-admin bootstrap using ARENA_OWNER_EMAIL. Never accept a role from the public registration payload.
- Three separate wallet buckets: deposit (not withdrawable), winnings (withdrawable), and bonus (not withdrawable). Tournament entry debits bonus only up to the admin-configured cap, then deposit, then winnings. All amounts are integer paise.
- Atomic multi-slot tournament booking with row locks, slot capacity checks, player membership uniqueness, idempotency keys, bucket-level ledger deltas and automatic expiry-aware slot holds.
- Tournament cancellation refunds the original bucket split for every paid registration inside the cancellation transaction.
- Check-in windows and room credentials are hidden from non-registered players; room access is revealed to registered players at the configured reveal time and to admins.
- Admin tournament creation/editing, match scheduling/results, recurring daily schedule generation and IGL tournament flag.
- Staff add/suspend/list and granular permission enforcement for tournament, tournament schedule and wallet approvals.
- Manual UPI deposit requests and manual withdrawal requests are implemented behind the live-money gate. Withdrawals reserve only winnings; admin rejection returns winnings, and approval issues a redeem code for manual fulfillment. No automated payout is sent.
- ZapUPI order creation and callback verification via the provider's Order Status API. Callback payload alone never credits a wallet.
- Provider credentials are encrypted at rest with AES-256-GCM; the encryption key is supplied only through the server environment.
- PHP syntax checks, CodeIgniter route bootstrap and MySQL migration CI are configured.

## Local setup

1. Install PHP 8.2+ with intl, mbstring, mysqli, curl, openssl and json; install Composer 2.
2. Copy .env.example to .env; set MySQL credentials, ARENA_OWNER_EMAIL, ARENA_API_BASE_URL and a random ARENA_CREDENTIAL_ENCRYPTION_KEY.
3. Run composer install.
4. Set the web server document root to public/ and enable HTTPS.
5. Run php spark migrate --all, then php spark routes.
6. Keep production secrets out of Git and use a least-privilege MySQL account.

## API surface

- Health: GET /api/v1/health
- Identity: POST /api/v1/auth/register, POST /api/v1/auth/login, GET /api/v1/auth/me, POST /api/v1/auth/logout
- Tournaments: GET /api/v1/tournaments, GET /api/v1/tournaments/{id}, POST /api/v1/tournaments/{id}/hold-slots, DELETE /api/v1/tournaments/{id}/hold-slots, POST /api/v1/tournaments/{id}/book, POST /api/v1/tournaments/{id}/check-in, GET /api/v1/tournaments/{id}/matches
- Wallet: GET /api/v1/wallet/summary, GET /api/v1/wallet/transactions, GET /api/v1/wallet/payment-methods, POST/GET /api/v1/wallet/deposits, POST/GET /api/v1/wallet/withdrawals
- ZapUPI: POST /api/v1/wallet/deposits/zapupi, POST /api/v1/payments/zapupi/webhook
- Admin: tournament CRUD/cancel, match creation/results, daily schedules, staff lifecycle, wallet approvals and payment settings under /api/v1/admin.

## Important release gates

- ARENA_LIVE_MONEY_ENABLED must remain false until qualified Indian counsel confirms the exact competition model and the payment provider confirms merchant eligibility. The code intentionally blocks live deposits, paid entries, deposit settlement and withdrawals while this is false.
- ZapUPI credentials, webhook reachability, provider sandbox/live behavior and payment reconciliation still require provider-side testing. Do not assume the gateway is live because the API adapter exists.
- Firebase account passwords cannot be exported as plaintext. Existing account migration requires a secure email re-verification/password-reset or OAuth account-linking process; never copy Firebase password hashes into this API.
- The full legacy Firebase schema and all existing feature actions are not yet migrated. See PORTING_PLAN.md. This increment is not a launch-ready app.
- Android app and public website have not yet been switched to this API. Keep the current Firebase production app, data and APK untouched until parity, export/import rehearsal, account reconciliation, security testing, sandbox payments, load testing and rollback drills pass.
