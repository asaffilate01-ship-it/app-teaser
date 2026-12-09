import { defineConfig, devices } from "@playwright/test";

const origin = "http://127.0.0.1:4179";

export default defineConfig({
  testDir: "./verification/browser",
  testMatch: "**/*.spec.mjs",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  forbidOnly: Boolean(process.env["CI"]),
  retries: 0,
  workers: 2,
  reporter: "list",
  use: {
    baseURL: origin,
    serviceWorkers: "block",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop-chromium", use: { ...devices["Desktop Chrome"] } },
    {
      name: "phone-chromium",
      use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } },
    },
    {
      name: "tablet-chromium",
      use: { browserName: "chromium", viewport: { width: 820, height: 1180 }, hasTouch: true },
    },
    { name: "phone-webkit", use: { ...devices["iPhone 13"] } },
  ],
  webServer: {
    command: "bun run dev --host 127.0.0.1 --port 4179 --strictPort",
    url: origin + "/demo",
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      VITE_SUPABASE_URL: "https://browser-test.invalid",
      VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_browser_test_only",
      SUPABASE_URL: "https://browser-test.invalid",
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_browser_test_only",
      SUPABASE_SECRET_KEY: "",
      VITE_MONITORING_ENDPOINT: "",
    },
  },
});
