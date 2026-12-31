# Arena League feature migration register

## Source baseline

The legacy Firebase application remains the feature source of truth during migration. The existing source contains approximately 307 TypeScript action files and a legacy PostgreSQL-oriented SQL snapshot. The checked-in action coverage report is partial; it is not proof that all remaining actions have been ported.

The new CodeIgniter API is an incremental migration. On this branch, both the React/Capacitor app and public website are wired through PHP API adapters (`src/firebase/phpApi.ts` and the matching website adapter) that preserve existing screens while routing supported actions to CodeIgniter. This does not mean the API is deployed or that all legacy features have reached parity.

## Migration sequence

1. **Platform foundation** — CodeIgniter bootstrap, environment config, MySQL migrations, health endpoint, CI checks.
2. **Identity and authorization** — account migration strategy, login/session persistence, password reset, email verification, optional Google OAuth, roles, staff grants and permission audit.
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
| Health and CI | Versioned health endpoint; Composer validation, PHP syntax checks, route bootstrap, MySQL 8 migrations and HTTP/API smoke tests in GitHub Actions |
| Authentication | Email/password register/login; hashed opaque API tokens; authenticated profile/logout; email verification and resend; password reset; Google ID-token verification when server client ID is configured |
| Authorization | Player/admin roles; staff records and granular permission grants; token revocation when staff are suspended; permission checks for tournament and wallet approval routes |
| Core schema | Ordered MySQL migrations for identity, games/modes, tournaments, wallet buckets/ledger, registrations, idempotency, payment requests/settings/webhook events, slots/locks, matches/results, schedules, staff, community, commerce, partner program, support, CMS and remaining platform modules |
| Tournament APIs | Public list; authenticated detail and match listing; registration-slot holds/releases; multi-slot booking with capacity locking and idempotency; check-in; room credentials hidden until the reveal window |
| Tournament admin | Tournament create/update; match creation/results; daily schedule save/generation; cancellation with refunds restoring each registration's original wallet buckets |
| Wallet APIs | Balance and ledger reads; manual UPI deposit requests; winnings-only withdrawal reservation; cancellation window; admin/staff approval and rejection; manual redeem-code workflow |
| Payment code | Admin-managed gateway settings with encrypted provider key; ZapUPI order creation and provider status re-check; webhook event idempotency. This is not provider-certified or live-ready |
| Commerce/community/CMS | Initial MySQL schema exists for store, coupons, Arena Pass, quests, giveaways, community, polls, creator feed, partner/video hub, support and website CMS; corresponding API handlers and frontend integration remain to be ported |
| Android/website | Existing React/Capacitor app and public website are wired to CodeIgniter through PHP API adapters on this branch; production API hosting, remaining feature parity, device QA and cutover are still outstanding |
| Legacy data import | Not implemented; no Firebase production data has been moved |

## Safety gates

- `ARENA_LIVE_MONEY_ENABLED` defaults to false. Paid entry, deposits, gateway settlement and withdrawal processing remain blocked until the exact competition model and merchant account have been confirmed as eligible and approved.
- ZapUPI code has not yet passed provider sandbox certification or a real merchant transaction. Do not treat it as ready to collect money.
- Legacy registrations without a reconciled bucket allocation must be reviewed before cancellation refunds are run.

## Required release evidence

- Passing current CI run including the HTTP/API smoke tests.
- Automated tests for concurrent booking, duplicate requests, slot capacity, cancellation/refund idempotency, wallet reconciliation, authorization and staff permission boundaries.
- Provider sandbox and callback replay tests.
- Backup/restore and Firebase-to-MySQL data migration rehearsal.
- Android and website API integration; login persistence and Google sign-in QA.
- Mobile and desktop browser/device QA.
- Load and soak tests at expected tournament concurrency.
- Legal eligibility and merchant approval for the exact paid competition/payment model.
- Staged rollout, monitoring and rollback drill.
