# Arena League – Firebase + Android (Capacitor)

The original UI (all pages, components, theme, Tailwind config) is copied **unchanged**. Only the data layer was replaced:
`@arena/firebase-data` is aliased (vite.config.ts) to `src/firebase/shim.ts`, which runs each of the 291 original actions
against Firebase. Original SQL lives on in `src/actions/*` (as the spec for porting) and `legacy/*.sql`.

## Status (be aware: this is a foundation, not a finished app)
| Area | State |
|---|---|
| UI / theme / UX | Original files, byte-for-byte, except the small edits listed below |
| Auth (Google + email) | Written, untested |
| 3-bucket wallet (deposit / winnings / bonus), winnings-only withdrawal | Written (Cloud Functions), untested |
| Manual UPI deposit + gateway deposit (admin adds any gateway) | Written, untested |
| Admin-managed fees/limits/bonus/referral/affiliate | Written (Admin → Economy & Rewards) |
| Monthly referral leaderboard + auto payout | Written |
| YouTube affiliate (views inside a window) | Written |
| Remaining original actions | **267 not ported** — see `PORTING_TODO.txt` (`npm run coverage`) |

Biggest unported pieces: tournament join / slot booking (`confirmPaidSlotBooking`, `confirmFreeSlotBooking`), prize payout
(`uploadMatchResults`, `updateMatchResult`), Arena Pass, shop/coupons, support chat, community, giveaways, transfers.
Tournament entry must call `debitForEntryInTx` and prizes must call `creditPrize` (both in `functions/src`) so the
new bucket rules apply.

Edits to original UI files: `Wallet.tsx` (bucket chips, withdraw limit = winnings), `AppLayout.tsx` (3+1 nav links),
`app.tsx` (4 routes), `AdminPaymentGateways.tsx` (custom-gateway fields), tailwind config renamed `.cjs` + `content`.
New screens: login (`firebase/AuthGate.tsx`), Referral Leaderboard, Affiliate, Admin Economy, Admin Affiliate.

## Setup
1. Create a Firebase project; enable Auth (Google + Email), Firestore, Functions (Blaze plan needed for outbound calls).
2. `cp .env.example .env` and fill the web-app config.
3. `npm i -g firebase-tools && firebase login && firebase use <project>`
4. `cd functions && npm i && cd .. && firebase deploy --only firestore,functions`
5. In Firestore create `settings_private/admins` = `{ emails: ["you@gmail.com"] }`, then sign in once (you become admin).
6. Gateway webhook URL to give your gateway: `https://<region>-<project>.cloudfunctions.net/gatewayWebhook?gateway=<gateway id>`
7. Data migration: export the Postgres tables to JSON and import with the numeric `id` as doc id (collection = table name).

## APK
- No Android Studio: push to GitHub, add the six `VITE_FB_*` secrets, run **Actions → Build Android APK**; download the APK artifact.
- Local: `npm i && npx cap add android && npm run apk:debug` (needs JDK 17 + Android SDK).
- Google sign-in on Android needs your SHA-1 added in Firebase and `GoogleAuth` config in `capacitor.config.ts`.
- Release APK/Play Store needs a signing keystore.
