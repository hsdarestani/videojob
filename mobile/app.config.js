const sandboxId = "dev.videojob.sandbox";
const productionId = "de.aplussolution.videojob";
const stagingHost = "videojob.smarbiz.sbs";
const variant = process.env.APP_VARIANT || "sandbox";

if (!["sandbox", "production"].includes(variant)) {
  throw new Error("APP_VARIANT must be sandbox or production");
}
const production = variant === "production";
const id = production ? productionId : sandboxId;
if (process.env.APP_IDENTIFIER && process.env.APP_IDENTIFIER !== id) {
  throw new Error("APP_IDENTIFIER must match the VideoJob build variant");
}

const version = process.env.APP_VERSION_NAME || (production ? "" : "0.1.0");
const build = process.env.APP_BUILD_NUMBER || (production ? "" : "1");
if (!/^\d+\.\d+\.\d+$/.test(version) || !/^[1-9]\d*$/.test(build) || Number(build) > 2100000000) {
  throw new Error("Set APP_VERSION_NAME and a valid shared APP_BUILD_NUMBER");
}

if (production) {
  const api = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
  const host = api?.match(/^https:\/\/([a-z0-9.-]+)\/api$/i)?.[1]?.toLowerCase();
  if (!host || !host.includes(".") || host === stagingHost ||
      host.split(".").every(part => /^\d+$/.test(part)) ||
      process.env.EXPO_PUBLIC_SANDBOX === "1") {
    throw new Error("Set EXPO_PUBLIC_API_URL to the isolated HTTPS production API");
  }
}

module.exports = {
  name: "VideoJob",
  slug: "videojob",
  scheme: "videojob",
  version,
  orientation: "portrait",
  icon: "./assets/icon.png",
  ios: { bundleIdentifier: id, buildNumber: build },
  android: {
    package: id,
    versionCode: Number(build),
    adaptiveIcon: { foregroundImage: "./assets/android-icon-foreground.png", backgroundColor: "#0c0f16" },
  },
  plugins: ["expo-secure-store", "expo-video"],
};
