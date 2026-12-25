import { readFile } from "node:fs/promises";

// Opens the page on Thursday, Dec 17, 2026 at 10 AM, with any version 1.0 data already saved.
export async function openApp(page, savedEntries) {
  await page.clock.install({ time: new Date("2026-12-17T10:00:00-06:00") });
  await page.goto("/");
  if (savedEntries) {
    await page.evaluate((list) => {
      localStorage.setItem("workout-log-entries", JSON.stringify(list));
    }, savedEntries);
    await page.reload();
  }
}

// Fills in the form and adds one exercise, then skips the 2 second pause.
export async function addExercise(page, name, { date } = {}) {
  if (date) await page.getByLabel("Date").fill(date);
  await page.getByRole("combobox", { name: "Exercise" }).fill(name);
  await page.getByLabel("Sets").fill("3");
  await page.getByLabel("Reps You Did").fill("8");
  await page.getByLabel("Weight").fill("135");
  await page.getByRole("button", { name: "Add Exercise" }).click();
  await page.clock.fastForward(2000);
}

// The exercise names in the This Week list, top to bottom.
export function exerciseNames(page) {
  return page.locator("#entry-list strong");
}

// The Delete button for one exercise.
export function deleteButton(page, name) {
  return page.getByRole("button", { name: new RegExp(`^Delete .*${name}`) });
}

// Clicks Download Backup and returns the entries in the file.
export async function downloadBackup(page) {
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download Backup" }).click(),
  ]);
  return JSON.parse(await readFile(await download.path(), "utf8"));
}

// Loads a list of entries as a backup file.
export async function loadBackup(page, list) {
  await page.locator("#backup-file").setInputFiles({
    name: "backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(list)),
  });
}
