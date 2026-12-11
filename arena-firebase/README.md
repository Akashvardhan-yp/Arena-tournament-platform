# Arena League – Firebase + Android (Capacitor)

The supplied UI, pages, components, theme and Tailwind styling are retained. The original action imports use the local `@arena/firebase-data` adapter, which dispatches implemented actions to Firebase. It does not connect to the UI Bakery service.

## Implementation status
- Original UI/theme: retained.
- Firebase Authentication and Firestore client setup: present; needs end-to-end testing.
- Firebase action files: 304 total; **37 currently have Firebase handlers and 267 are still unported**. Run `npm run coverage` to regenerate `PORTING_TODO.txt`.
- Wallet, payment, referral and other privileged operations call Cloud Functions. Cloud Functions deployment requires Firebase Blaze; they are not deployed by the Spark-compatible Hosting/rules workflow.
- Do not accept real deposits, withdrawals, paid entries or prize payouts until the missing actions and server-side security checks are implemented and tested.

## Setup
1. Use the existing Firebase project and the six `VITE_FB_*` values.
2. Enable the required Authentication providers and add the website/Hosting domains to Authorized domains.
3. Deploy Firestore rules and Hosting using the GitHub Actions workflow.
4. Seed/migrate the website content into Firestore collections prefixed `web_`.
5. For Cloud Functions-dependent features, Blaze billing approval is required before deploying `functions/`.

## APK
The workflow creates a debug APK for testing. Google sign-in on Android also needs the app SHA-1 registered in Firebase and the native Google Auth configuration. A public production release needs a protected signing keystore.
