# Arena League production launch gates

Status: **NOT APPROVED FOR PUBLIC PRODUCTION CUTOVER**

This branch is a tested migration candidate, not the live service. The current public website, existing Android release and Firebase production data remain untouched.

## Implemented in the migration branch

- CodeIgniter 4.7 API and MySQL 8 schema, with 33 ordered migrations.
- Email/password registration and login, persistent bearer sessions, email verification, password reset, Google ID-token verification support, and authentication rate limits.
- Server-side admin/staff role and permission checks.
- Tournament listing, slot holds, idempotent booking, check-in, room access gating, matches and schedules.
- Bucket-aware wallet ledger; cancellation refund logic restores original registration bucket allocations and is idempotent.
- Wallet-first atomic store and coupon checkout; client retries preserve idempotency keys. Direct external checkout actions are intentionally withheld.
- Manual deposit/withdrawal request flows, wallet transfers, admin review and audit events.
- ZapUPI adapter and webhook handling are present but not merchant/sandbox certified.
- Public website remains unauthenticated and has public password-reset and email-verification pages.
- Safe authenticated raster-image uploads with generated file keys and size/type/dimension restrictions.
- Redis-backed shared cache/rate limits with API health checks for MySQL and Redis; Nginx/Caddy health-gated readiness.
- Paginated/searchable admin user listing with stable ordering, count metadata and matching player-screen fields.
- Central India market policy enforced across deposits, withdrawals, transfers, wallet-funded store/coupon/Arena Pass purchases, referral rewards, affiliate payouts and cash-prize/paid-entry tournament paths.
- Docker deployment stack for PHP-FPM, private MySQL 8.4, Nginx and automatic HTTPS through Caddy; MySQL is not exposed publicly.
- CI checks cover clean database migrations, API/auth smoke tests, default-off live-money behaviour, image validation, wallet-first shop checkout retry, and PHP/MySQL/Nginx container health.

## Static legacy-action audit

The active PHP-backed registry detects 301 of 308 legacy action names. Seven are documented as intentionally unavailable: direct external-payment checkout actions, legacy cash/coin coupon checkout, placeholder daily-quest review actions, and storing a YouTube API secret through the app. This is a static name-level audit, not proof that every app screen has passed end-to-end testing.

## Required before public production

- [ ] Provision an always-on PHP 8.2+ / MySQL 8 host and point only `api.arenaleague.in` to it; keep the existing public website DNS unchanged.
- [ ] Configure production environment variables, encryption key, SMTP and Google OAuth credentials server-side only.
- [ ] Apply migrations on a new production database and verify `/api/v1/health` over HTTPS.
- [ ] Rehearse account linking/password reset for existing Firebase users; do not copy Firebase password hashes into the new database.
- [ ] Confirm the permanent Android signing certificate matches the app already distributed; configure the four release signing secrets. Test update-over-existing-app on real Android devices.
- [ ] Test Google login against the actual release certificate and verify app relaunch/session persistence.
- [ ] Run full end-to-end regression tests for admin/staff screens, tournaments, cancellation refunds, support, community, store and all remaining supported modules.
- [ ] Run distributed ramp, spike, sustained and recovery load tests against a production-like staging environment; the current k6 public-read profile alone is not a concurrency certification.
- [ ] Test ZapUPI in provider sandbox and verify signed webhook callbacks and server-side transaction status before considering any live payment.
- [ ] Obtain written legal review of the exact contest/fee/prize model and written payment-provider approval for the merchant category and transaction flow.
- [ ] Keep `ARENA_LIVE_MONEY_ENABLED=false` until every legal/provider approval and payment test has passed.
- [ ] Set up encrypted off-server backups for both MySQL and uploaded media; rehearse restore and rollback.
- [ ] Configure monitoring, alerting, rate limits, security review and staged load/soak tests.
- [ ] Complete final operator sign-off before merging or replacing the current app/site.

A successful build, passing CI suite or healthy API endpoint does not establish that the service is ready to accept public payments. Do not merge this draft migration or cut over production until all gates are complete.
