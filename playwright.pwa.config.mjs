import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./verification/pwa-browser",
  testMatch: "**/*.spec.mjs",
  timeout: 120_000,
  expect: { timeout: 30_000 },
  forbidOnly: Boolean(process.env["CI"]),
  retries: 0,
  workers: 1,
  reporter: "list",
  use: { ...devices["Desktop Chrome"], serviceWorkers: "allow", trace: "retain-on-failure" },
});
