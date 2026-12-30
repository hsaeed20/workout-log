import { test, expect } from "@playwright/test";
import { addExercise, exerciseNames, openApp } from "./helpers.js";

// The only places the page may contact during a test: this computer, and Google's code libraries.
const ALLOWED_HOSTS = ["localhost", "127.0.0.1", "www.gstatic.com", "apis.google.com"];

test("signing in and adding an Entry never contacts the real project", async ({ page }) => {
  const hosts = new Set();
  page.on("request", (request) => hosts.add(new URL(request.url()).hostname));

  await openApp(page);
  await addExercise(page, "Squat");
  await expect(exerciseNames(page)).toHaveText(["Squat"]);

  expect([...hosts].filter((host) => host && !ALLOWED_HOSTS.includes(host))).toEqual([]);
  expect(hosts).toContain("127.0.0.1"); // the emulators were used
});

// A safety net, in case a mistake ever points the page at the real project.
for (const address of [
  "https://firestore.googleapis.com/",
  "https://identitytoolkit.googleapis.com/",
  "https://securetoken.googleapis.com/",
  "https://workout-log-4343a.firebaseapp.com/",
]) {
  test(`the test browser can't open ${address}`, async ({ page }) => {
    await expect(page.goto(address)).rejects.toThrow("ERR_NAME_NOT_RESOLVED");
  });
}
