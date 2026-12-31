import { test, expect } from "@playwright/test";
import {
  addExercise, deleteButton, exerciseNames, openApp, openPage, openSecondDevice, signIn, signInAgain,
} from "./helpers.js";

test("an added Entry appears on a second signed-in device without a refresh", async ({ page, browser }) => {
  const email = await openApp(page);
  const otherDevice = await openSecondDevice(browser, email);
  await expect(otherDevice.getByText("No exercises logged this week.")).toBeVisible();
  await addExercise(page, "Squat");

  await expect(exerciseNames(otherDevice)).toHaveText(["Squat"]);
  await expect(otherDevice.locator("#entry-list li")).toContainText("SquatThu, Dec 17: 3 x 8 at 135 lb");
});

test("a deleted Entry disappears from the second device without a refresh", async ({ page, browser }) => {
  const otherDevice = await openSecondDevice(browser, await openApp(page));
  await addExercise(page, "Squat");
  await addExercise(page, "Lunge");
  await expect(exerciseNames(otherDevice)).toHaveText(["Lunge", "Squat"]);
  await deleteButton(otherDevice, "Squat").click();

  await expect(exerciseNames(page)).toHaveText(["Lunge"]);
});

test("deleting the same Entry on both devices causes no error", async ({ page, browser }) => {
  const otherDevice = await openSecondDevice(browser, await openApp(page));
  await addExercise(page, "Squat");
  await expect(exerciseNames(otherDevice)).toHaveText(["Squat"]);

  // Offline, the other device can't hear about the first deletion before making its own.
  await otherDevice.context().setOffline(true);
  await deleteButton(page, "Squat").click();
  await expect(page.getByText("No exercises logged this week.")).toBeVisible();
  await deleteButton(otherDevice, "Squat").click();
  await otherDevice.context().setOffline(false);

  // Changes sync in order, so once this arrives, the second deletion has been handled.
  await addExercise(otherDevice, "Lunge");
  await expect(exerciseNames(page)).toHaveText(["Lunge"]);
  await expect(exerciseNames(otherDevice)).toHaveText(["Lunge"]);
  await expect(otherDevice.locator("#status")).toHaveText(/^Added: .*Lunge/);
  await expect(otherDevice.getByRole("alert")).toBeHidden();
});

test("weekly progress updates when Entries arrive and leave", async ({ page, browser }) => {
  const otherDevice = await openSecondDevice(browser, await openApp(page));
  await addExercise(page, "Squat");
  await addExercise(page, "Dip", { date: "2026-12-14" });
  await expect(otherDevice.getByText("2 of 5 days")).toBeVisible();
  await expect(otherDevice.getByRole("button", { name: /^Mon/ })).toContainText("Done");

  await deleteButton(page, "Dip").click();
  await expect(otherDevice.getByText("1 of 5 days")).toBeVisible();
});

test("Locked weeks sync, but only the current week is shown", async ({ page, browser }) => {
  const email = await openApp(page);
  await page.clock.setFixedTime(new Date("2026-12-10T10:00:00-06:00")); // the week before
  await addExercise(page, "Squat", { date: "2026-12-10" });
  const otherDevice = await openSecondDevice(browser, email);

  await expect(otherDevice.getByText("1 exercise saved, 1 from other weeks (not shown above).")).toBeVisible();
  await expect(otherDevice.getByText("No exercises logged this week.")).toBeVisible();
  await expect(otherDevice.getByText("0 of 5 days")).toBeVisible();
});

test("an Entry can't be deleted once its week is locked", async ({ page }) => {
  await openApp(page);
  await addExercise(page, "Squat");
  await expect(exerciseNames(page)).toHaveText(["Squat"]);
  await page.clock.setFixedTime(new Date("2026-12-21T10:00:00-06:00")); // the next Monday
  await deleteButton(page, "Squat").click();

  await expect(page.getByText("Past weeks are locked, so this exercise can't be deleted.")).toBeVisible();
  await expect(page.getByText("1 exercise saved, 1 from other weeks (not shown above).")).toBeVisible();
});

test("a second Account on the same device sees only its own Entries and an empty form", async ({ page }) => {
  const firstEmail = await openApp(page);
  await addExercise(page, "Squat");
  await page.getByLabel("Date").fill("2026-12-14");
  await page.getByRole("combobox", { name: "Exercise" }).fill("Half typed");
  await page.getByLabel("Reps You Did").fill("02"); // also leaves an error on the field
  await page.getByRole("button", { name: "Sign Out" }).click();
  await expect(exerciseNames(page)).toHaveCount(0); // cleared right away, not only once someone else signs in
  await signIn(page);

  await expect(page.getByText("No exercises logged this week.")).toBeVisible();
  await expect(page.getByText("0 exercises saved.")).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Exercise" })).toHaveValue("");
  await expect(page.getByLabel("Reps You Did")).toHaveValue("");
  await expect(page.getByLabel("Date")).toHaveValue("2026-12-17");
  await addExercise(page, "Lunge");
  await expect(exerciseNames(page)).toHaveText(["Lunge"]);

  await page.getByRole("button", { name: "Sign Out" }).click();
  await signInAgain(page, firstEmail);
  await expect(exerciseNames(page)).toHaveText(["Squat"]);
});

test("an Entry the database refuses shows an error and isn't kept", async ({ page }) => {
  await openApp(page);
  // Turns off the form's own checks, so a weight the access rules refuse gets through.
  await page.locator("#entry-form").evaluate((form) => { form.noValidate = true; });
  await addExercise(page, "Squat", { weight: "-5" });

  await expect(page.getByRole("alert")).toContainText("Not added: Thu, Dec 17: Squat");
  await expect(page.locator("#status")).toHaveText(""); // no longer says it was added
  await expect(page.getByText("No exercises logged this week.")).toBeVisible();

  // The error stays through later changes, until it's dismissed.
  await addExercise(page, "Lunge");
  await expect(page.locator("#sync-status")).toHaveText("Nothing is waiting to sync.");
  await expect(page.getByRole("alert")).toContainText("Not added: Thu, Dec 17: Squat");
  await page.getByRole("button", { name: "Dismiss" }).click();
  await expect(page.getByRole("alert")).toBeHidden();
  await expect(page.getByRole("heading", { name: "This Week" })).toBeFocused();
  await expect(page.locator("#sync-status")).toHaveText("Everything is synced.");
});

test("focus never lands on another Delete button when a different device deletes the Entry", async ({ page, browser }) => {
  const otherDevice = await openSecondDevice(browser, await openApp(page));
  await addExercise(page, "Squat");
  await addExercise(page, "Lunge");
  await deleteButton(otherDevice, "Lunge").focus();
  await deleteButton(page, "Lunge").click();
  await expect(exerciseNames(otherDevice)).toHaveText(["Squat"]);

  await expect(otherDevice.getByRole("heading", { name: "This Week" })).toBeFocused();
});

test("deleting an Entry by keyboard moves focus to the next Delete button", async ({ page }) => {
  await openApp(page);
  for (const name of ["Squat", "Lunge"]) await addExercise(page, name);
  await deleteButton(page, "Lunge").press("Enter");

  await expect(deleteButton(page, "Squat")).toBeFocused();
});

test("an Entry added while the log is still loading isn't mistaken for the whole log", async ({ page: firstDevice, browser }) => {
  const email = await openApp(firstDevice);
  const otherDevice = await openSecondDevice(browser, email);
  await addExercise(firstDevice, "Squat", { date: "2026-12-14" });
  await expect(exerciseNames(otherDevice)).toHaveText(["Squat"]); // it has synced

  // This device has never opened the Account, so it has nothing saved to show.
  const page = await (await browser.newContext()).newPage();
  await openPage(page);

  // Holds back the database's answers, like a very slow connection.
  const held = [];
  let isSlow = true;
  await page.route("**/Listen/**", (route) => (isSlow ? held.push(route) : route.continue()));
  await signInAgain(page, email);
  await addExercise(page, "Lunge");
  await expect(exerciseNames(page)).toHaveText(["Lunge"]);
  await expect(page.getByText("Loading your exercises…")).toBeVisible();
  await expect(page.locator("#progress-text")).toHaveText("Loading…");
  await page.getByRole("button", { name: "Download Backup" }).press("Enter"); // grayed out, but still says why
  await expect(page.getByText("Your workouts are still loading. Try again in a moment.")).toBeVisible();

  isSlow = false;
  for (const route of held) await route.continue();
  await expect(exerciseNames(page)).toHaveText(["Lunge", "Squat"]);
  await expect(page.getByText("2 of 5 days")).toBeVisible();
  await expect(page.getByText("Loading your exercises…")).toBeHidden();
  await expect(page.getByText("2 exercises saved.")).toBeVisible();
});
