import { test, expect } from "@playwright/test";
import { addExercise, deleteButton, downloadBackup, exerciseNames, loadBackup, openApp, openSecondDevice } from "./helpers.js";

const SAME_MOMENT = new Date("2026-12-17T10:05:00-06:00");

test("entries added on two devices at the same moment are both kept", async ({ page, browser }) => {
  const otherDevice = await openSecondDevice(browser, await openApp(page));
  for (const device of [page, otherDevice]) await device.clock.setFixedTime(SAME_MOMENT);
  await Promise.all([addExercise(page, "Squat"), addExercise(otherDevice, "Lunge")]);

  for (const device of [page, otherDevice]) {
    await expect(exerciseNames(device)).toHaveCount(2);
    await expect(exerciseNames(device).filter({ hasText: "Squat" })).toHaveCount(1);
    await expect(exerciseNames(device).filter({ hasText: "Lunge" })).toHaveCount(1);
  }
});

// Entries as version 1.0 saved them: the ID is the time they were logged, and nothing else says when.
const base = { sets: 3, target: "", reps: 8, weight: 135 };
const OLD_ENTRIES = [
  { id: Date.parse("2026-12-17T08:00:00-06:00"), date: "2026-12-17", exercise: "Old First", ...base },
  { id: Date.parse("2026-12-17T09:00:00-06:00"), date: "2026-12-17", exercise: "Old Second", ...base },
  { id: Date.parse("2026-12-08T09:00:00-06:00"), date: "2026-12-08", exercise: "Old Last Week", ...base },
];

test("a new entry is saved with a random ID and the time it was logged", async ({ page }) => {
  await openApp(page);
  await page.clock.setFixedTime(SAME_MOMENT);
  await addExercise(page, "Squat");
  const [entry] = await downloadBackup(page);

  expect(entry.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  expect(entry.loggedAt).toBe(SAME_MOMENT.getTime());
});

// Paused until #10 copies version 1.0 entries into an Account.
test.skip("version 1.0 entries keep their order and data next to new ones", async ({ page }) => {
  await openApp(page, OLD_ENTRIES);
  await expect(exerciseNames(page)).toHaveText(["Old Second", "Old First"]);

  await addExercise(page, "Squat");
  await page.reload();
  await expect(exerciseNames(page)).toHaveText(["Squat", "Old Second", "Old First"]);
  await expect(page.locator("#storage-warning")).toBeHidden();
  expect((await downloadBackup(page)).slice(0, 3)).toEqual(OLD_ENTRIES);
});

test.skip("a version 1.0 entry can be deleted", async ({ page }) => {
  await openApp(page, OLD_ENTRIES);
  await deleteButton(page, "Old First").click();
  await page.reload();

  await expect(exerciseNames(page)).toHaveText(["Old Second"]);
});

// Paused until #9 brings back Load Backup.
test.skip("a version 1.0 backup loads in order, and loading it again adds nothing", async ({ page }) => {
  await openApp(page);
  await addExercise(page, "Squat");
  await loadBackup(page, OLD_ENTRIES);
  await expect(page.getByText("Added 3 exercises. 1 from other weeks, saved but not shown.")).toBeVisible();
  await expect(exerciseNames(page)).toHaveText(["Squat", "Old Second", "Old First"]);

  await loadBackup(page, OLD_ENTRIES);
  await expect(page.getByText("Added 0 exercises. Skipped 3 already here.")).toBeVisible();
  await expect(exerciseNames(page)).toHaveCount(3);
});

test.skip("a new backup loads again without duplicates", async ({ page }) => {
  await openApp(page);
  await addExercise(page, "Squat");
  await loadBackup(page, await downloadBackup(page));

  await expect(page.getByText("Added 0 exercises. Skipped 1 already here.")).toBeVisible();
  await expect(exerciseNames(page)).toHaveCount(1);
});

test.skip("a backup with a random ID but no log time is refused", async ({ page }) => {
  await openApp(page);
  await loadBackup(page, [{ ...OLD_ENTRIES[0], id: "3f0c8a52-6f0e-4d53-9a43-0f3f4c1f7c11" }]);

  await expect(page.getByText("That file isn't a valid workout backup. Nothing was changed.")).toBeVisible();
});
