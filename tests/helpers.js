import { readFile } from "node:fs/promises";

// Opens the page on Thursday, Dec 17, 2026 at 10 AM, signed out.
export async function openPage(page) {
  await page.clock.install({ time: new Date("2026-12-17T10:00:00-06:00") });
  await page.goto("/");
}

// Opens the page on that day and signs in, with any version 1.0 data already saved.
// Returns the Account's email.
export async function openApp(page, savedEntries) {
  await openPage(page);
  const email = await signIn(page);
  if (savedEntries) {
    await page.evaluate((list) => {
      localStorage.setItem("workout-log-entries", JSON.stringify(list));
    }, savedEntries);
    await page.reload();
  }
  return email;
}

// Opens the page in a separate browser session, which stands in for another device, and signs in to
// the same Account. It closes with the test's browser.
export async function openSecondDevice(browser, email) {
  const device = await browser.newContext();
  const page = await device.newPage();
  await openPage(page);
  await signInAgain(page, email);
  return page;
}

// Fills in the form and adds one exercise, then skips the 2 second pause.
export async function addExercise(page, name, { date, sets = "3", reps = "8", weight = "135" } = {}) {
  if (date) await page.getByLabel("Date").fill(date);
  await page.getByRole("combobox", { name: "Exercise" }).fill(name);
  await page.getByLabel("Sets").fill(sets);
  await page.getByLabel("Reps You Did").fill(reps);
  await page.getByRole("spinbutton", { name: "Weight" }).fill(weight);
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

// The button that opens Google's popup.
export function signInButton(page) {
  return page.getByRole("button", { name: "Sign in with Google" });
}

// Signs in through the popup as a new fake Google user. Each has its own email, because every
// test shares one emulator.
export async function signIn(page) {
  const email = `${crypto.randomUUID()}@example.com`;
  const popup = await openPopup(page);
  await finishSignIn(popup, email);
  await page.getByText(`Signed in as ${email}`).waitFor();
  return email;
}

// Signs in as a fake Google user that already exists.
export async function signInAgain(page, email) {
  const popup = await openPopup(page);
  await popup.waitForLoadState();
  await popup.locator(".js-reuse-account", { hasText: email }).click();
  await page.getByText(`Signed in as ${email}`).waitFor();
}

// Clicks the Google button and returns the popup it opens.
export async function openPopup(page) {
  const [popup] = await Promise.all([page.waitForEvent("popup"), signInButton(page).click()]);
  return popup;
}

// Fills in the emulator's popup and picks that user.
export async function finishSignIn(popup, email) {
  await popup.waitForLoadState(); // its buttons do nothing until it has fully loaded
  await popup.getByRole("button", { name: "Add new account" }).click();
  await popup.locator("#email-input").fill(email);
  await popup.getByRole("button", { name: /^Sign in with/ }).click();
}
