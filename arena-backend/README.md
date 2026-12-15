# Arena League backend foundation

This directory is the start of the full PHP CodeIgniter 4 + MySQL migration. It is intentionally isolated from the existing production frontend and Firebase project.

## Current scope

- CodeIgniter 4 / PHP 8.2+ project foundation.
- Versioned REST API route: `GET /api/v1/health`.
- MySQL environment template.
- Live-money feature flag defaults to **false**.

## Not production-ready yet

This is a foundation branch, not a completed migration or deployable production backend. Do not point the public website or Android APK at it yet. The full authentication, data import, tournament, admin, wallet, payment, notification, and audit modules must be implemented and tested before cutover.

## Local setup

1. Install PHP 8.2+ with `intl`, `mbstring`, `mysqli`, `json`, and `curl`.
2. Install Composer 2.
3. Copy `.env.example` to `.env` and configure a dedicated least-privilege MySQL account.
4. Run `composer install`.
5. Configure a web server document root to the CodeIgniter `public/` directory.
6. Run the API behind HTTPS before exposing it publicly.

The standard CodeIgniter 4 application skeleton (bootstrap files, public front controller, writable directories, migrations, tests and deployment workflow) is the next implementation task.

## Financial compliance gate

The current repository compliance record remains authoritative until reviewed by qualified Indian counsel. Keep `ARENA_LIVE_MONEY_ENABLED=false`. Do not enable cash deposits, paid tournament entry, withdrawals, player-to-player cash transfers, or cash-prize settlement solely because API code exists. Any esports entry-fee/prize model requires confirmation that the exact competition and operator satisfy the applicable recognition/registration rules and that the payment provider has approved the merchant use case.

## Migration safety

- Do not delete or overwrite the Firebase production project during migration.
- Export and reconcile player identities, balances, ledger entries and tournament registrations before importing.
- Never import secrets into Git.
- Keep an independently restorable backup before each production data migration.
- Do not switch the live APK or website until feature parity, security tests, payment sandbox tests and load tests pass.
