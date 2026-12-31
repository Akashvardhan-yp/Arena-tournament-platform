# Arena League Android release signing

The Android workflow always builds and uploads a debug APK for testing. It builds a signed release APK and Android App Bundle only when a permanent signing keystore and credentials are present in GitHub Actions secrets.

## Protect the app's existing identity

If Arena League has already been installed by users or released publicly, use the exact keystore and key alias that signed that version. A new keystore creates a different Android signing identity; devices will not accept it as an update over the old APK.

Do not generate a replacement key until you know the certificate used by the existing published APK. Keep two encrypted offline backups of the permanent key and record who controls them.

## Configure GitHub Actions secrets

In GitHub repository Settings → Secrets and variables → Actions, configure:

- `ANDROID_KEYSTORE_BASE64`: base64 encoding of the permanent JKS/PKCS12 keystore file.
- `ANDROID_KEY_ALIAS`: existing alias inside that keystore.
- `ANDROID_KEYSTORE_PASSWORD`: keystore password.
- `ANDROID_KEY_PASSWORD`: selected key's password.

On a trusted local computer, base64-encode the keystore file:

```sh
base64 -w 0 arena-release-key.jks
```

On macOS use `base64 < arena-release-key.jks | tr -d '\\n'`. In Windows PowerShell use `[Convert]::ToBase64String([IO.File]::ReadAllBytes('arena-release-key.jks'))`.

Copy the encoded result directly into the GitHub secret. Never paste the keystore, passwords or base64 private key into chat, a repository file, an issue or a workflow log.

When all four secrets exist, CI imports the key into the temporary runner, checks the alias, configures the Gradle release signing block, and builds both the signed APK and Play Store AAB. The key file is not committed or uploaded as an artifact. When secrets are absent, signing is skipped and only the debug test APK is produced.

## Google sign-in

Google sign-in also needs the `GOOGLE_WEB_CLIENT_ID` GitHub secret and the matching server-side `GOOGLE_WEB_CLIENT_ID` environment variable. The Android OAuth client must use package ID `com.arenaleague.app` and the SHA-1/SHA-256 fingerprints of the permanent release key. Debug and release fingerprints are different.

## Before distribution

Confirm the existing signing certificate, increment the Android version code, test update-over-existing-app on a real Android device, and verify sign-in, relaunch, network recovery, push notifications and deep links. A signed build alone does not mean the API has been deployed or live payments have been approved.
