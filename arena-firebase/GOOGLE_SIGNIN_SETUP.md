# Arena League Android Google Sign-In setup

The Android build now expects two GitHub Actions secrets. Do not commit the OAuth configuration or the downloaded Firebase JSON file.

## 1. Register the Android app in Firebase

1. Open Firebase Console → project **arena-tournament-ece06** → Project settings → Your apps.
2. Add or select the Android app with package name **com.arenaleague.app**. The package name must match exactly.
3. Download that Android app's **google-services.json** file.
4. Add the SHA-1 and SHA-256 fingerprints for both debug and release signing certificates to this Android app under **SHA certificate fingerprints**.

To get the debug fingerprints on a machine with Android SDK / Gradle installed:

```bash
keytool -list -v -alias androiddebugkey -keystore "$HOME/.android/debug.keystore" -storepass android -keypass android
```

To get release fingerprints, use the actual release keystore and alias:

```bash
keytool -list -v -keystore /path/to/arena-league-release.jks -alias YOUR_KEY_ALIAS
```

Copy the SHA-1 and SHA-256 values from the output. Never upload the keystore or its passwords to the repository.

## 2. Create the Google OAuth Web client ID

1. Open Google Cloud Console for the same Firebase project.
2. Go to APIs & Services → Credentials → Create credentials → OAuth client ID.
3. Choose **Web application** and copy its client ID (ending in `.apps.googleusercontent.com`).
4. In Firebase Console → Authentication → Sign-in method, enable **Google**.
5. In Authentication → Settings → Authorized domains, ensure `localhost`, `arena-tournament-ece06.firebaseapp.com`, and `arena-tournament-ece06.web.app` are present.
6. In Google Cloud Console → Credentials, ensure an **Android** OAuth client exists for package `com.arenaleague.app` and each signing SHA-1 (debug and release). If not, create it with the exact package and SHA-1.

## 3. Add GitHub Actions secrets

Repository → Settings → Secrets and variables → Actions → New repository secret:

- `GOOGLE_WEB_CLIENT_ID`: the Web application OAuth client ID.
- `GOOGLE_SERVICES_JSON_BASE64`: base64 encoding of the downloaded `google-services.json`.

On Ubuntu / macOS:

```bash
base64 -w 0 google-services.json
```

On macOS, if `-w` is unsupported:

```bash
base64 < google-services.json | tr -d '\n'
```

On Windows PowerShell:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("google-services.json"))
```

Paste the complete output into the secret value. Keep the existing six `VITE_FB_*` secrets configured as well. CI validates that the JSON belongs to project `arena-tournament-ece06` and contains package `com.arenaleague.app`, then writes it only into the temporary Android build directory.

## 4. Rebuild and verify

Push to `main` or run Actions → **Build and deploy Arena League**. If either Google secret is missing, CI still builds a debug APK for email/password testing but warns that Google Sign-In and native Firebase messaging are not configured. Do not treat that APK as Google-login ready or as a public release. After both secrets are added, rebuild and test Google login on a physical Android device using an APK signed with the matching certificate. Debug and release signing certificates have different fingerprints and both must be registered.
