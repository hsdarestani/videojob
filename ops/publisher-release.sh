#!/usr/bin/env bash
# Build only. Publisher supplies the signing material and handles distribution.
set -euo pipefail

platform="${1:-}"
case "$platform" in
  android)
    : "${ANDROID_HOME:?Android SDK is required}"
    : "${ANDROID_KEYSTORE_PATH:?Publisher upload keystore is required}"
    : "${ANDROID_KEYSTORE_PASSWORD:?Publisher keystore password is required}"
    : "${ANDROID_KEY_ALIAS:?Publisher upload key alias is required}"
    : "${ANDROID_KEY_PASSWORD:?Publisher upload key password is required}"
    test -r "$ANDROID_KEYSTORE_PATH"
    ;;
  ios)
    : "${IOS_TEAM_ID:?Publisher Apple team is required}"
    : "${IOS_PROVISIONING_PROFILE_SPECIFIER:?Publisher App Store profile is required}"
    : "${IOS_SIGNING_KEYCHAIN:?Publisher distribution keychain is required}"
    test "${IOS_BUNDLE_ID:-}" = de.aplussolution.videojob
    ;;
  *) echo "Expected android or ios" >&2; exit 64 ;;
esac
export APP_VARIANT=production CI=1 EXPO_NO_TELEMETRY=1
export APP_IDENTIFIER=de.aplussolution.videojob

cd "$(dirname "$0")/../mobile"
test ! -e "$platform"
test ! -e dist
node -e 'require("./app.config.js")'
npm ci --no-fund --no-audit
npm test
node_modules/.bin/expo prebuild --platform "$platform" --no-install
mkdir dist

if [[ "$platform" == android ]]; then
  # The Expo template signs release with the debug key. Require the exact
  # template line so an SDK upgrade cannot silently change this override.
  python3 - <<'PY'
from pathlib import Path
import re

path = Path("android/app/build.gradle")
text = path.read_text()
text, count = re.subn(
    r"(?m)^(        release \{\n(?:            [^\n]*\n)*?)"
    r"(            )signingConfig signingConfigs\.debug$",
    r"\1\2signingConfig signingConfigs.videoJobUpload",
    text,
)
if count != 1:
    raise SystemExit("Unexpected Expo Gradle template release signing configuration")
anchor = "    signingConfigs {"
if text.count(anchor) != 1:
    raise SystemExit("Missing unique Gradle signingConfigs block")
path.write_text(text.replace(anchor, anchor + '''
        videoJobUpload {
            storeFile file(System.getenv("ANDROID_KEYSTORE_PATH"))
            storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
            keyAlias System.getenv("ANDROID_KEY_ALIAS")
            keyPassword System.getenv("ANDROID_KEY_PASSWORD")
        }
''', 1))
PY
  (cd android && bash ./gradlew --no-daemon :app:bundleRelease :app:assembleRelease)
  aab=android/app/build/outputs/bundle/release/app-release.aab
  apk=android/app/build/outputs/apk/release/app-release.apk
  tools=$(find "$ANDROID_HOME/build-tools" -type f -name apksigner | sort -V | tail -1)
  test -n "$tools"
  cert=$(keytool -exportcert -keystore "$ANDROID_KEYSTORE_PATH" -alias "$ANDROID_KEY_ALIAS" \
      -storepass:env ANDROID_KEYSTORE_PASSWORD | shasum -a 256 | cut -d' ' -f1)
  apk_cert=$("$tools" verify --print-certs "$apk" | awk '/^Signer #1 certificate SHA-256 digest:/ {print tolower($NF)}')
  aab_cert=$(keytool -printcert -jarfile "$aab" | awk '/SHA256:/{gsub(/:/,"",$2); print tolower($2); exit}')
  [[ -n "$cert" && "$apk_cert" == "$cert" && "$aab_cert" == "$cert" ]]
  jarsigner -verify "$aab"
  badging=$("${tools%/*}/aapt" dump badging "$apk")
  grep -m1 "^package: name='$APP_IDENTIFIER' versionCode='$APP_BUILD_NUMBER' versionName='$APP_VERSION_NAME'" <<<"$badging"
  unzip -l "$aab" base/assets/index.android.bundle
  unzip -l "$apk" assets/index.android.bundle
  cp "$aab" dist/VideoJob.aab
  cp "$apk" dist/VideoJob.apk
else
  (cd ios && pod install)
  ruby -rxcodeproj - <<'RUBY'
project = Xcodeproj::Project.open("ios/VideoJob.xcodeproj")
target = project.targets.find { |item| item.product_type == "com.apple.product-type.application" }
abort "Missing VideoJob application target" unless target&.name == "VideoJob"
release = target.build_configurations.find { |item| item.name == "Release" }
abort "Missing VideoJob Release configuration" unless release
release.build_settings.update(
  "CODE_SIGN_STYLE" => "Manual",
  "DEVELOPMENT_TEAM" => ENV.fetch("IOS_TEAM_ID"),
  "CODE_SIGN_IDENTITY" => "Apple Distribution",
  "PROVISIONING_PROFILE_SPECIFIER" => ENV.fetch("IOS_PROVISIONING_PROFILE_SPECIFIER"),
  "OTHER_CODE_SIGN_FLAGS" => "--keychain " + ENV.fetch("IOS_SIGNING_KEYCHAIN").inspect
)
project.save
RUBY
  python3 - <<'PY'
import os
import plistlib
with open("dist/ExportOptions.plist", "wb") as file:
    plistlib.dump({
        "method": "app-store-connect",
        "signingStyle": "manual",
        "teamID": os.environ["IOS_TEAM_ID"],
        "signingCertificate": "Apple Distribution",
        "manageAppVersionAndBuildNumber": False,
        "provisioningProfiles": {
            os.environ["APP_IDENTIFIER"]: os.environ["IOS_PROVISIONING_PROFILE_SPECIFIER"]
        },
    }, file)
PY
  xcodebuild -workspace ios/VideoJob.xcworkspace -scheme VideoJob -configuration Release \
    -destination 'generic/platform=iOS' -archivePath "$PWD/dist/VideoJob.xcarchive" archive
  xcodebuild -exportArchive -archivePath "$PWD/dist/VideoJob.xcarchive" \
    -exportOptionsPlist "$PWD/dist/ExportOptions.plist" -exportPath "$PWD/dist"
  ipa=dist/VideoJob.ipa
  test -s "$ipa"
  verify_dir=$(mktemp -d)
  trap 'rm -rf "$verify_dir"' EXIT
  unzip -q "$ipa" -d "$verify_dir"
  app="$verify_dir/Payload/VideoJob.app"
  test -s "$app/main.jsbundle"
  codesign --verify --deep --strict "$app"
  codesign -d --entitlements "$verify_dir/entitlements.plist" "$app"
  test "$(plutil -extract application-identifier raw "$verify_dir/entitlements.plist")" = "$IOS_TEAM_ID.$APP_IDENTIFIER"
  test "$(plutil -extract get-task-allow raw "$verify_dir/entitlements.plist" 2>/dev/null || echo false)" = false
  test "$(plutil -extract CFBundleIdentifier raw "$app/Info.plist")" = "$APP_IDENTIFIER"
  test "$(plutil -extract CFBundleVersion raw "$app/Info.plist")" = "$APP_BUILD_NUMBER"
  test "$(plutil -extract CFBundleShortVersionString raw "$app/Info.plist")" = "$APP_VERSION_NAME"
fi
printf '%s\n' "$(git rev-parse HEAD)" > dist/source-sha.txt
