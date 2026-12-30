import { test, expect } from "@playwright/test";
import { addExercise, deleteButton, exerciseNames, openApp, openSecondDevice } from "./helpers.js";

test("an added entry appears in the list, and the form clears but keeps the date", async ({ page }) => {
  await openApp(page);
  await addExercise(page, "Squat");

  await expect(page.locator("#entry-list li")).toContainText("SquatThu, Dec 17: 3 x 8 at 135 lb");
  await expect(page.getByRole("combobox", { name: "Exercise" })).toHaveValue("");
  await expect(page.getByLabel("Date")).toHaveValue("2026-12-17");
});

test("deleting an entry removes only that one", async ({ page }) => {
  await openApp(page);
  for (const name of ["Squat", "Lunge", "Dip"]) await addExercise(page, name);
  await deleteButton(page, "Lunge").click();

  await expect(exerciseNames(page)).toHaveText(["Dip", "Squat"]);
});

test("deleting the only entry shows the empty message", async ({ page }) => {
  await openApp(page);
  await addExercise(page, "Squat");
  await deleteButton(page, "Squat").click();

  await expect(page.getByText("No exercises logged this week.")).toBeVisible();
});

test("added and deleted entries stay that way after a reload", async ({ page, browser }) => {
  const email = await openApp(page);
  await addExercise(page, "Squat");
  await addExercise(page, "Lunge");
  await deleteButton(page, "Squat").click();
  await expect(exerciseNames(await openSecondDevice(browser, email))).toHaveText(["Lunge"]); // it has synced
  await page.reload();

  await expect(exerciseNames(page)).toHaveText(["Lunge"]);
});

test("entries are listed newest day first, then newest logged first", async ({ page, browser }) => {
  const email = await openApp(page);
  await addExercise(page, "Squat");
  await addExercise(page, "Lunge");
  await addExercise(page, "Dip", { date: "2026-12-14" });
  await expect(exerciseNames(await openSecondDevice(browser, email))).toHaveCount(3); // it has synced
  await page.reload();

  await expect(exerciseNames(page)).toHaveText(["Lunge", "Squat", "Dip"]);
});

test("weekly progress counts days, not entries", async ({ page }) => {
  await openApp(page);
  const monday = page.getByRole("button", { name: /^Mon/ });
  await expect(page.getByText("0 of 5 days")).toBeVisible();

  await addExercise(page, "Squat");
  await addExercise(page, "Lunge");
  await expect(page.getByText("1 of 5 days")).toBeVisible();

  await addExercise(page, "Dip", { date: "2026-12-14" });
  await expect(page.getByText("2 of 5 days")).toBeVisible();
  await expect(monday).toContainText("Done");

  await deleteButton(page, "Dip").click();
  await expect(page.getByText("1 of 5 days")).toBeVisible();
  await expect(monday).not.toContainText("Done");
});

test("the form's limits block what they should, and allow the highest and lowest values", async ({ page }) => {
  await openApp(page);
  for (const [name, values] of [
    ["Pull-up", {}], ["123", {}],
    ["Squat", { sets: "0" }], ["Squat", { sets: "7" }], ["Squat", { sets: "" }],
    ["Squat", { reps: "0" }], ["Squat", { reps: "21" }], ["Squat", { reps: "02" }],
    ["Squat", { weight: "-5" }], ["Squat", { weight: "132.5" }], ["Squat", { weight: "1501" }],
    ["Squat", { date: "2026-12-13" }], ["Squat", { date: "2026-12-18" }], // last week, and tomorrow
  ]) {
    await addExercise(page, name, { date: "2026-12-17", ...values });
  }
  // Only these two are listed, so none of the ones above were added.
  await addExercise(page, "Lowest", { date: "2026-12-14", sets: "1", reps: "1", weight: "0" });
  await addExercise(page, "Highest", { date: "2026-12-17", sets: "6", reps: "20", weight: "1500" });

  await expect(exerciseNames(page)).toHaveText(["Highest", "Lowest"]);
});
