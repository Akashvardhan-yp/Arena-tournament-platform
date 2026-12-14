# Firebase Spark compatibility

This repository's default Android build targets Firebase Spark. The application must not call products or endpoints that the Spark project cannot access.

## Available in the Spark build

- Firebase Authentication using supported email/password and social providers, subject to Firebase Auth configuration.
- Cloud Firestore reads and writes within Spark quotas and the deployed Firestore security rules.
- Firebase Hosting and the GitHub Actions build/deploy workflow.
- Free-entry tournaments, profile setup, check-in, and match/result features that do not move money, subject to the Firestore rules.
- Firebase Cloud Messaging only when the native Firebase configuration is supplied to the Android build.

## Disabled in the Spark build

- Firebase Cloud Storage uploads, including admin media, Creator Feed images, partner-program videos, and payment-proof files. Firebase documents that Cloud Storage access requires Blaze from February 3, 2026. Spark builds fail these upload actions with an explanatory error before attempting a network request. Use an existing HTTPS media URL where the relevant screen accepts one.
- Cloud Functions deployment. GitHub Actions compiles the Functions source for validation but intentionally does not deploy it on Spark.
- Any operation that needs trusted server-side financial authority, including payment-gateway verification, paid tournament wallet debits, cash-prize settlement, secure wallet credits/debits, and automatic refunds. Do not replace these with client-side balance writes or client-side gateway callbacks.

## GitHub build and deployment

The main workflow builds the website, compiles the Spark-compatible Android app, smoke-tests the APK on Android API 23 (Android 6), API 29 (Android 10), and API 35 (Android 15), and deploys Hosting plus Firestore rules. Firestore indexes are maintained in `firestore.indexes.json`; deploying them may require the deployment service account to have the Firestore index administration permission.

The workflow's ordinary APK is a debug-signed test build. For repeatable in-place app updates, configure a permanent private Android signing keystore in the repository Actions secrets:
`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEY_ALIAS`, `ANDROID_KEYSTORE_PASSWORD`, and `ANDROID_KEY_PASSWORD`.
Do not commit the keystore or its passwords to the repository.
