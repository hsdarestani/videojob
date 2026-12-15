const sandboxId = "dev.videojob.sandbox";
const productionId = "de.aplussolution.videojob";
const productionApi = "https://videojob.smarbiz.sbs/api";
const variant = process.env.APP_VARIANT || "sandbox";

if (!["sandbox", "production"].includes(variant)) {
  throw new Error("APP_VARIANT must be sandbox or production");
}
const production = variant === "production";
const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
const googleServicesFile = process.env.VIDEOJOB_GOOGLE_SERVICES_FILE;
const id = production ? productionId : sandboxId;
if (process.env.APP_IDENTIFIER && process.env.APP_IDENTIFIER !== id) {
  throw new Error("APP_IDENTIFIER must match the VideoJob build variant");
}

const version = process.env.APP_VERSION_NAME || (production ? "" : "0.1.0");
const build = process.env.APP_BUILD_NUMBER || (production ? "" : "1");
if (!/^\d+\.\d+(?:\.\d+)?$/.test(version) || !/^[1-9]\d*$/.test(build) || Number(build) > 2100000000) {
  throw new Error("Set APP_VERSION_NAME and a valid shared APP_BUILD_NUMBER");
}

if (production) {
  if (![productionApi, productionApi + "/"].includes(process.env.EXPO_PUBLIC_API_URL) ||
      process.env.EXPO_PUBLIC_SANDBOX !== "0") {
    throw new Error("Set the official VideoJob HTTPS API and EXPO_PUBLIC_SANDBOX=0");
  }
}

function withOptionalCaptureHardware(config) {
  const { withAndroidManifest } = require("expo/config-plugins");
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest;
    const features = manifest["uses-feature"] ??= [];
    for (const name of ["android.hardware.camera", "android.hardware.camera.autofocus", "android.hardware.microphone"]) {
      const current = features.find((feature) => feature.$["android:name"] === name);
      if (current) current.$["android:required"] = "false";
      else features.push({ $: { "android:name": name, "android:required": "false" } });
    }
    return config;
  });
}

module.exports = {
  name: "VideoJob",
  slug: "videojob",
  scheme: "videojob",
  version,
  orientation: "portrait",
  icon: "./assets/icon.png",
  ios: {
    bundleIdentifier: id,
    buildNumber: build,
    ...(production ? { infoPlist: { ITSAppUsesNonExemptEncryption: false } } : {}),
  },
  android: {
    package: id,
    versionCode: Number(build),
    permissions: ["android.permission.CAMERA"],
    adaptiveIcon: { foregroundImage: "./assets/android-icon-foreground.png", backgroundColor: "#0c0f16" },
    ...(googleServicesFile ? { googleServicesFile } : {}),
  },
  ...(projectId ? { extra: { eas: { projectId } } } : {}),
  plugins: [
    withOptionalCaptureHardware, "expo-secure-store", "expo-video", "expo-web-browser",
    ["expo-image-picker", { photosPermission: "Select a VideoJob video to upload / VideoJob-Video zum Hochladen auswählen", cameraPermission: "Record a VideoJob introduction or job video / Ein Vorstellungs- oder Jobvideo aufnehmen", microphonePermission: "Record sound for your VideoJob video / Ton für dein VideoJob-Video aufnehmen" }],
    ...(projectId ? [["expo-notifications", { defaultChannel: "interviews" }]] : []),
  ],
};
