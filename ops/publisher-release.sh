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
  badging_tool=$(find "$ANDROID_HOME/build-tools" -name aapt | sort -V | tail -1)
  if [[ ! -x "$badging_tool" ]]; then
    echo "Missing the Android package metadata tool" >&2
    exit 1
  fi
  jarsigner -verify "$aab"
  # Compare fingerprints from the same PEM representation. Keytool's human
  # output varies with the JDK locale, and a valid bundle can include a
  # certificate chain. Each artifact must have exactly the one upload signer.
  signing_report=$(keytool -J-Duser.language=en -J-Duser.country=US -printcert -rfc -jarfile "$aab")
  signer_count=$(awk '/^Signer #[0-9]+:/ {count++} END {print count+0}' <<<"$signing_report")
  if [[ "$signer_count" != 1 ]]; then
    echo "Unexpected Android bundle signer count: $signer_count" >&2
    exit 1
  fi
  cert=$(keytool -exportcert -rfc -keystore "$ANDROID_KEYSTORE_PATH" -alias "$ANDROID_KEY_ALIAS" \
      -storepass:env ANDROID_KEYSTORE_PASSWORD | openssl x509 -outform DER | shasum -a 256 | cut -d' ' -f1)
  aab_cert=$(openssl x509 -outform DER <<<"$signing_report" | shasum -a 256 | cut -d' ' -f1)
  if [[ ! "$cert" =~ ^[0-9a-f]{64}$ || "$aab_cert" != "$cert" ]]; then
    echo "Android bundle signer does not match the Publisher upload certificate" >&2
    exit 1
  fi
  # Gradle's APK is used only to inspect the release variant's manifest.
  # The AAB above is the sole Android artifact delivered to Publisher.
  badging=$("$badging_tool" dump badging "$apk")
  grep -m1 "^package: name='$APP_IDENTIFIER' versionCode='$APP_BUILD_NUMBER' versionName='$APP_VERSION_NAME'" <<<"$badging"
  unzip -l "$aab" base/assets/index.android.bundle
  unzip -l "$apk" assets/index.android.bundle
  cp "$aab" dist/VideoJob.aab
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
  shopt -s nullglob
  archive_exports=(dist/*.ipa)
  if (( ${#archive_exports[@]} != 1 )) || [[ ! -s "${archive_exports[0]}" ]]; then
    echo "Expected exactly one nonempty iOS distribution archive" >&2
    exit 1
  fi
  ipa=dist/VideoJob.ipa
  if [[ "${archive_exports[0]}" != "$ipa" ]]; then
    mv "${archive_exports[0]}" "$ipa"
  fi
  verify_dir=$(mktemp -d)
  trap 'rm -rf "$verify_dir"' EXIT
  unzip -q "$ipa" -d "$verify_dir"
  payload_apps=("$verify_dir"/Payload/*.app)
  if (( ${#payload_apps[@]} != 1 )) || [[ ! -s "${payload_apps[0]}/main.jsbundle" ]]; then
    echo "Expected one signed iOS application with an embedded JavaScript bundle" >&2
    exit 1
  fi
  app="${payload_apps[0]}"
  codesign --verify --deep --strict "$app"
  codesign -d --entitlements :- "$app" > "$verify_dir/entitlements.plist"
  security cms -D -i "$app/embedded.mobileprovision" -o "$verify_dir/profile.plist"
  python3 - "$app/Info.plist" "$verify_dir/entitlements.plist" "$verify_dir/profile.plist" <<'PY'
import os
import plistlib
from pathlib import Path
import sys

info, signature, profile = (plistlib.loads(Path(path).read_bytes()) for path in sys.argv[1:])
identifier = os.environ["APP_IDENTIFIER"]
team = os.environ["IOS_TEAM_ID"]
grants = profile["Entitlements"]
application_id = signature.get("application-identifier", "")
if (
    application_id.partition(".")[2] != identifier
    or grants.get("application-identifier") != application_id
    or signature.get("com.apple.developer.team-identifier") != team
    or team not in profile.get("TeamIdentifier", [])
):
    raise SystemExit("iOS signature or distribution profile does not match the VideoJob app")
if signature.get("get-task-allow") or grants.get("get-task-allow") or (
    profile.get("ProvisionedDevices") or profile.get("ProvisionsAllDevices")
):
    raise SystemExit("iOS distribution archive uses development or device-only provisioning")
for key, expected in {
    "CFBundleIdentifier": identifier,
    "CFBundleVersion": os.environ["APP_BUILD_NUMBER"],
    "CFBundleShortVersionString": os.environ["APP_VERSION_NAME"],
}.items():
    if str(info.get(key)) != expected:
        raise SystemExit(f"iOS archive {key} does not match the requested release")
print("Verified iOS application identity, distribution profile and release version")
PY
fi
printf '%s\n' "$(git rev-parse HEAD)" > dist/source-sha.txt
