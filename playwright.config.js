import { defineConfig } from "@playwright/test";

// Starts the sign-in emulator and local server, then runs the tests side by side in Chromium.
export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  timeout: 15000,
  expect: { timeout: 3000 },
  use: {
    baseURL: "http://localhost:4173",
    timezoneId: "America/Chicago",
    locale: "en-US",
  },
  webServer: {
    command: "npm start",
    url: "http://localhost:4173",
  },
});
