#!/usr/bin/env bash
# Internal QA builds only. Run in a clean checkout. Debug apps require Metro.
set -euo pipefail
case "${1-}" in
  android|ios) platform="$1" ;;
  *) echo "Expected android or ios" >&2; exit 64 ;;
esac
export CI=1 EXPO_NO_TELEMETRY=1 APP_VARIANT=sandbox APP_IDENTIFIER=dev.videojob.sandbox
export EXPO_PUBLIC_API_URL=https://videojob.smarbiz.sbs/api/ EXPO_PUBLIC_SANDBOX=1
cd "$(dirname "$0")/../mobile"
test ! -e "$platform"
npm ci --no-fund --no-audit
npm test
node_modules/.bin/expo prebuild --platform "$platform" --no-install
if [[ "$platform" == android ]]; then
  (
    cd android
    log=$(mktemp)
    trap 'rm -f "$log"' EXIT
    for attempt in 1 2 3; do
      if bash ./gradlew --no-daemon --max-workers=2 -PreactNativeArchitectures=arm64-v8a,x86_64 \
          :app:bundleDebug :app:assembleDebug 2>&1 | tee "$log"; then
        break
      else
        status=$?
      fi
      # Keep the Gradle cache. Never retry a compiler, signing or test failure.
      if (( attempt == 3 )) || ! grep -Ei 'https://(repo.maven.apache.org|repo1.maven.org|dl.google.com|maven.google.com)/.*(status code (429|50[0234])|Too Many Requests|timed out)' "$log" >/dev/null; then
        exit "$status"
      fi
      delay=$((45 * attempt))
      echo "Transient Maven failure. Retrying in ${delay}s ($attempt/2)."
      sleep "$delay"
    done
  )
  unzip -tq android/app/build/outputs/bundle/debug/app-debug.aab
  unzip -tq android/app/build/outputs/apk/debug/app-debug.apk
else
  (cd ios && pod install)
  xcodebuild -workspace ios/VideoJob.xcworkspace -scheme VideoJob \
    -configuration Debug -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' \
    -derivedDataPath simulator -jobs 3 CODE_SIGNING_ALLOWED=NO ARCHS="$(uname -m)" build
  app=simulator/Build/Products/Debug-iphonesimulator/VideoJob.app
  test -x "$app/VideoJob"
  test "$(plutil -extract CFBundleIdentifier raw "$app/Info.plist")" = "$APP_IDENTIFIER"
  ditto -c -k --keepParent "$app" VideoJob-simulator.zip
  unzip -tq VideoJob-simulator.zip
fi
