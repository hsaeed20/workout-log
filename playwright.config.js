import { defineConfig } from "@playwright/test";

// Starts the local server, then runs the tests side by side in Chromium.
export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  expect: { timeout: 3000 },
  use: {
    baseURL: "http://localhost:4173",
    timezoneId: "America/Chicago",
    locale: "en-US",
  },
  webServer: {
    command: "node tests/server.js",
    url: "http://localhost:4173",
  },
});
