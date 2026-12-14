# Arena League Android release signing

Create and retain one permanent release keystore. Losing it can prevent updates to the same Play Store app. Never commit the keystore or passwords.

On a trusted computer with a JDK installed:

```bash
keytool -genkeypair -v -keystore arena-league-release.jks -alias arena-league -keyalg RSA -keysize 2048 -validity 10000
keytool -list -v -keystore arena-league-release.jks -alias arena-league
base64 -w 0 arena-league-release.jks
```

On macOS, if `base64 -w 0` is unsupported, use `base64 < arena-league-release.jks | tr -d '\n'`. On Windows PowerShell use `[Convert]::ToBase64String([IO.File]::ReadAllBytes('arena-league-release.jks'))`.

Add these GitHub repository Actions secrets:

- `ANDROID_KEYSTORE_BASE64`: complete base64 output.
- `ANDROID_KEY_ALIAS`: `arena-league` (or the alias you chose).
- `ANDROID_KEYSTORE_PASSWORD`: the keystore password.
- `ANDROID_KEY_PASSWORD`: the key password.

The workflow validates all four secrets as a group. When present, it builds a minified, signed release APK and AAB and attaches them to the same GitHub Release as the debug APK. When absent, it skips release signing and builds only the debug APK.

Add the SHA-1 and SHA-256 fingerprints printed by `keytool -list -v` to the Firebase Android app and create the matching Android OAuth client in Google Cloud Console. Keep the debug and release fingerprints registered separately.

Store a second encrypted backup of the keystore offline. Do not share the passwords in chat or email.
