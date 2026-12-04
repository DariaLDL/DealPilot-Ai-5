import { defineConfig, devices } from "@playwright/test";

// Explicit opt-in; production tests are never part of the ordinary local/CI suite.
export default defineConfig({
  testDir: "./tests/production",
  workers: 1,
  retries: 0,
  timeout: 180000,
  expect: { timeout: 30000 },
  reporter: [["list"]],
  use: {
    ...devices["Desktop Chrome"],
    baseURL:
      process.env.FRONTEND_URL || "https://dealpilot.dlstudioo.workers.dev",
    trace: "off", // Auth payloads/tokens must not be recorded in shared artifacts.
    screenshot: "off",
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : {},
  },
});
