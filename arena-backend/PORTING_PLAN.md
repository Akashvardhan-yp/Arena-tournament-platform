# Arena League feature migration register

## Source baseline

The legacy Firebase application remains the feature source of truth during migration. Its SQL snapshot contains 101 CREATE TABLE declarations (including conditional DO-block fragments that must be reviewed separately), and the TypeScript action folder contains approximately 307 action files. The checked-in PORTING_TODO list is a partial Firebase handler coverage report, not proof that the remaining actions do not exist.

The current CodeIgniter increment only establishes the first MySQL/API primitives. It is not feature parity.

## Migration sequence

1. **Platform foundation** — CodeIgniter bootstrap, environment config, MySQL migrations, health endpoint, CI checks.
2. **Identity and authorization** — account migration strategy, login/session persistence, password reset, email verification, optional Google OAuth, roles, staff grants, permission audit.
3. **Game catalogue and tournaments** — games/modes, tournament CRUD, IGL long-range listings, schedule generation, slot holds, registrations, check-in, room credentials, match/bracket/results, anti-cheat/reporting.
4. **Wallet ledger** — paise-based accounts, immutable entries, deposit requests, manual QR/UPI, provider intents and verified webhooks, withdrawal requests, transfer requests, reconciliation and refunds.
5. **Commerce and rewards** — shop catalogue/orders, coupons, Arena Pass, quests, coins, referral/affiliate rewards, giveaways.
6. **Community and support** — posts, polls, creator feed/video hub, partner applications, comments/likes/views, support conversations and FAQ.
7. **Admin and website CMS** — dashboard analytics, staff lifecycle and granular permissions, payment settings, site content, social/contact details, audit logs.
8. **Client migration** — Android Capacitor app and public website consume the versioned API; public site remains browse/download without login; APK download remains an APK.
9. **Cutover** — export/restore rehearsal, identity and balance reconciliation, security review, provider sandbox certification, load/soak tests, staged rollout and rollback drill.

## Current backend coverage

| Area | Current implementation |
|---|---|
| Health | Versioned API health endpoint |
| Authentication | Email/password register/login; hashed opaque API tokens; authenticated profile and logout |
| Core data | MySQL migrations for users, tokens, player profiles, games, modes, tournaments, wallet accounts, ledger, registrations, idempotency and audit records |
| Tournament discovery | Public list endpoint |
| Tournament booking | Transactional registration with row locks, capacity check, idempotency key, and ledger debit code path |
| Cancellation | Admin-only cancellation with per-player refund ledger entries in one transaction |
| Wallet | Authenticated balance and ledger read endpoints |
| Payments | Not integrated; real-money feature flag remains false |
| Admin/staff | Only admin role check for cancellation; granular staff permission model not yet implemented |
| Android/website | Not yet switched to the new API |
| Legacy data import | Not implemented |

## Required release evidence

- Automated unit/integration tests against MySQL 8.
- Duplicate-request and concurrent-capacity tests.
- Ledger-to-wallet reconciliation tests.
- Authorization and staff permission tests.
- Payment provider sandbox and webhook signature tests.
- Backup/restore and migration rehearsal.
- Mobile and desktop browser QA.
- Load and soak test at expected tournament concurrency.
- Legal eligibility and merchant approval for the exact paid competition/payment model.
