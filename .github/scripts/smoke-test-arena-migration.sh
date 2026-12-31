#!/usr/bin/env bash
set -euo pipefail

APK="${GITHUB_WORKSPACE:?GITHUB_WORKSPACE is not set}/arena-apk/app-debug.apk"
LOG="/tmp/arena-league-migration-android-launch.log"
API_LEVEL="${ANDROID_API_LEVEL:-unknown}"

echo "Arena League QA APK path: $APK"
if [[ ! -s "$APK" ]]; then
  echo "Downloaded APK is missing. Candidate APK files:"
  find "${GITHUB_WORKSPACE}" -maxdepth 8 -type f -name '*.apk' -print -exec ls -lh {} \; || true
  echo "::error::Arena League QA APK was not found."
  exit 1
fi

adb install -r "$APK"
adb logcat -c
adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
adb shell monkey -p com.arenaleague.app -c android.intent.category.LAUNCHER 1
sleep 20

PID="$(adb shell pidof com.arenaleague.app | tr -d '\r' || true)"
adb logcat -d -t 3000 > "$LOG"

if [[ -z "$PID" ]]; then
  echo "Arena League process did not remain alive after launch."
  grep -nE "FATAL EXCEPTION|AndroidRuntime|Fatal signal|Process com.arenaleague.app" "$LOG" | tail -80 || true
  echo "::error::Arena League did not remain running on Android API $API_LEVEL."
  exit 1
fi

FOREGROUND="$(adb shell dumpsys window 2>/dev/null | grep -E 'mCurrentFocus|mFocusedApp' | tail -2 || true)"
if ! grep -q "com.arenaleague.app" <<< "$FOREGROUND"; then
  echo "Arena League process is alive but does not own the foreground window."
  echo "$FOREGROUND"
  echo "::error::Arena League did not remain in the foreground on Android API $API_LEVEL."
  exit 1
fi

if grep -q "FATAL EXCEPTION" "$LOG"; then
  grep -nE "FATAL EXCEPTION|AndroidRuntime|Fatal signal" "$LOG" | tail -80
  echo "::error::Arena League reported a fatal Android exception during launch."
  exit 1
fi

echo "Arena League remained in the foreground for 20 seconds on Android API $API_LEVEL (PID: $PID)."
