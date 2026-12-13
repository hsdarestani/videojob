const version = process.env.APP_VERSION_NAME || "0.1.0";
const build = process.env.APP_BUILD_NUMBER || "1";
const id = process.env.APP_IDENTIFIER || "dev.videojob.sandbox";
module.exports = {
  name: "VideoJob",
  slug: "videojob",
  scheme: "videojob",
  version,
  orientation: "portrait",
  ios: { bundleIdentifier: id, buildNumber: build },
  android: { package: id, versionCode: Number(build) },
  plugins: ["expo-secure-store", "expo-video"],
};
