import { test, expect } from "@playwright/test";
import { addExercise, deleteButton, exerciseNames, signIn } from "./helpers.js";

// What version 1.0 could have left in the browser. The spacing is odd on purpose, so even
// saving the same workouts again would be noticed.
const STORAGE_KEY = "workout-log-entries";
const OLD_WORKOUTS = `[ {"id":1797516000000,"date":"2026-12-17","exercise":"Old Squat","sets":3,"target":"","reps":8,"weight":135},
  {"id":1796742000000,"date":"2026-12-08","exercise":"Old Dip","sets":3,"target":"8-12","reps":9,"weight":0} ]`;

for (const [kind, text] of [
  ["readable", OLD_WORKOUTS],
  ["partly damaged", OLD_WORKOUTS.replace('"2026-12-08"', '"broken"')],
  ["unreadable", "broken"],
]) {
  test(`${kind} workouts saved by version 1.0 are left untouched`, async ({ page }) => {
    const readStorage = () => page.evaluate(() => ({ ...localStorage }));
    await page.clock.install({ time: new Date("2026-12-17T10:00:00-06:00") });
    await page.goto("/");
    await page.evaluate(([key, value]) => localStorage.setItem(key, value), [STORAGE_KEY, text]);
    await page.reload();

    await signIn(page);
    await addExercise(page, "Squat");
    await expect(exerciseNames(page)).toHaveText(["Squat"]); // the old ones aren't in the Account
    await deleteButton(page, "Squat").click();
    await expect(page.getByText("No exercises logged this week.")).toBeVisible();
    expect(await readStorage()).toEqual({ [STORAGE_KEY]: text });

    await page.getByRole("button", { name: "Sign Out" }).click();
    await expect(page.getByText("You're signed out.")).toBeVisible();
    await page.reload();
    expect(await readStorage()).toEqual({ [STORAGE_KEY]: text });
  });
}
