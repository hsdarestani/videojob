import { defineConfig } from "@playwright/test";
export default defineConfig({
  timeout: 45000,
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:3000",
    launchOptions: { executablePath: process.env.CHROMIUM || undefined },
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  },
});
