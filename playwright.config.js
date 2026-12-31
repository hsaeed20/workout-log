import { defineConfig } from "@playwright/test";

// Starts the emulators and local server, then runs the tests side by side in Chromium.
export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  workers: 3, // some tests open two browsers, and more at once overloads the computer
  timeout: 30000,
  expect: { timeout: 10000 }, // only a failing check waits this long
  use: {
    baseURL: "http://localhost:4173",
    timezoneId: "America/Chicago",
    locale: "en-US",
    // Blocks the real Firebase project, so no test can reach real workouts. Connecting directly matters,
    // because a proxy on this computer, such as a website blocker's, would skip the block.
    launchOptions: {
      args: [
        "--host-resolver-rules=MAP *.googleapis.com ~NOTFOUND, MAP *.firebaseapp.com ~NOTFOUND",
        "--proxy-server=direct://",
      ],
    },
  },
  webServer: {
    command: "npm start",
    url: "http://localhost:4173",
    // Lets the emulators close properly. Otherwise the database one keeps running and blocks the next run.
    gracefulShutdown: { signal: "SIGTERM", timeout: 10000 },
  },
});
