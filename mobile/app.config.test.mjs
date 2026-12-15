import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const variables = [
  "APP_VARIANT", "APP_IDENTIFIER", "APP_VERSION_NAME", "APP_BUILD_NUMBER",
  "EXPO_PUBLIC_API_URL", "EXPO_PUBLIC_SANDBOX",
];

function readConfig(overrides = {}, cwd = new URL(".", import.meta.url)) {
  const env = { ...process.env };
  for (const key of variables) delete env[key];
  return spawnSync(process.execPath, ["-p", "JSON.stringify(require('./app.config.js'))"], {
    cwd,
    env: { ...env, ...overrides },
    encoding: "utf8",
  });
}

const release = {
  APP_VARIANT: "production",
  APP_VERSION_NAME: "1.0.0",
  APP_BUILD_NUMBER: "3",
  EXPO_PUBLIC_API_URL: "https://videojob.smarbiz.sbs/api/",
  EXPO_PUBLIC_SANDBOX: "0",
};

test("default Expo config uses the internal app identity", () => {
  const result = readConfig();
  assert.equal(result.status, 0, result.stderr);
  const config = JSON.parse(result.stdout);
  assert.equal(config.ios.bundleIdentifier, "dev.videojob.sandbox");
  assert.equal(config.android.package, "dev.videojob.sandbox");
});

test("production Expo config uses the store identities and explicit version", () => {
  const result = readConfig(release);
  assert.equal(result.status, 0, result.stderr);
  const config = JSON.parse(result.stdout);
  assert.equal(config.ios.bundleIdentifier, "de.aplussolution.videojob");
  assert.equal(config.android.package, "de.aplussolution.videojob");
  assert.equal(config.version, "1.0.0");
  assert.equal(config.ios.buildNumber, "3");
  assert.equal(config.android.versionCode, 3);
  assert.ok(config.android.permissions.includes("android.permission.CAMERA"));
});

test("Publisher can validate the release configuration before installing dependencies", () => {
  const cleanCheckout = mkdtempSync(join(tmpdir(), "videojob-config-"));
  try {
    copyFileSync(new URL("./app.config.js", import.meta.url), join(cleanCheckout, "app.config.js"));
    const result = readConfig(release, cleanCheckout);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.parse(result.stdout).android.versionCode, 3);
  } finally {
    rmSync(cleanCheckout, { recursive: true, force: true });
  }
});

test("the existing App Store 1.0 draft can use a matching marketing version", () => {
  const result = readConfig({ ...release, APP_VERSION_NAME: "1.0" });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).version, "1.0");
});

test("production config rejects sandbox, insecure or ambiguous settings", () => {
  for (const overrides of [
    { APP_IDENTIFIER: "dev.videojob.sandbox" },
    { APP_VERSION_NAME: "" },
    { APP_BUILD_NUMBER: "" },
    { APP_BUILD_NUMBER: "2100000001" },
    { EXPO_PUBLIC_API_URL: "" },
    { EXPO_PUBLIC_API_URL: "https://videojob-prod.smarbiz.sbs/api" },
    { EXPO_PUBLIC_API_URL: "http://videojob.smarbiz.sbs/api" },
    { EXPO_PUBLIC_API_URL: "https://127.0.0.1/api" },
    { EXPO_PUBLIC_API_URL: "https://videojob.smarbiz.sbs/api?mode=demo" },
    { EXPO_PUBLIC_SANDBOX: "" },
    { EXPO_PUBLIC_SANDBOX: "1" },
  ]) {
    const result = readConfig({ ...release, ...overrides });
    assert.equal(result.status, 1, JSON.stringify(overrides));
  }
  assert.equal(readConfig({ APP_IDENTIFIER: "de.aplussolution.videojob" }).status, 1);
});
