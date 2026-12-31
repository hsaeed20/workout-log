import { test, expect } from "@playwright/test";
import { addExercise, deleteButton, exerciseNames, openApp, openPage, openSecondDevice } from "./helpers.js";

// Every request to the pretend database.
const DATABASE = "http://127.0.0.1:8080/**";

// Cuts a device off from the database only, so the page itself can still be reopened.
async function cutOffDatabase(page) {
  await page.context().route(DATABASE, (route) => route.abort());
}

// Brings the database back, and skips the wait before the page tries it again.
async function restoreDatabase(page) {
  await page.context().unroute(DATABASE);
  await page.clock.fastForward(60000);
}

test("Unsynced changes show immediately, survive closing the page, and then sync by themselves", async ({ page, browser }) => {
  const email = await openApp(page);
  const otherDevice = await openSecondDevice(browser, email);
  await addExercise(page, "Squat");
  await expect(exerciseNames(otherDevice)).toHaveText(["Squat"]); // it has synced

  await cutOffDatabase(page);
  await addExercise(page, "Lunge");
  await deleteButton(page, "Squat").click();
  await expect(exerciseNames(page)).toHaveText(["Lunge"]);

  const context = page.context();
  await page.close();
  const reopened = await context.newPage();
  await openPage(reopened);
  await expect(exerciseNames(reopened)).toHaveText(["Lunge"]);
  await expect(exerciseNames(otherDevice)).toHaveText(["Squat"]); // nothing has been sent yet

  await restoreDatabase(reopened);
  await expect(exerciseNames(otherDevice)).toHaveText(["Lunge"]);
  await expect(exerciseNames(reopened)).toHaveText(["Lunge"]);
});

test("a log that has loaded before opens in full without the database", async ({ page }) => {
  await openApp(page);
  await addExercise(page, "Squat");
  await expect(page.getByText("1 exercise saved.")).toBeVisible();
  await cutOffDatabase(page);
  await page.reload();

  await expect(exerciseNames(page)).toHaveText(["Squat"]);
  await expect(page.getByText("1 of 5 days")).toBeVisible();
  await expect(page.getByText("Loading your exercises…")).toBeHidden();
  await expect(page.getByText("1 exercise saved.")).toBeVisible();
});

test("an empty log that has loaded before says so without the database", async ({ page }) => {
  await openApp(page);
  await expect(page.getByText("No exercises logged this week.")).toBeVisible();
  await cutOffDatabase(page);
  await page.reload();

  await expect(page.getByText("No exercises logged this week.")).toBeVisible();
  await expect(page.getByText("0 of 5 days")).toBeVisible();
});

test("an Entry sent again after its confirmation was lost is kept once, with no error", async ({ page, browser }) => {
  const otherDevice = await openSecondDevice(browser, await openApp(page));
  await addExercise(page, "Dip");
  await expect(exerciseNames(otherDevice)).toHaveText(["Dip"]); // connected and synced

  // Delivers Squat to the database, but disconnects first, so the page never hears it was saved.
  let timesSent = 0;
  await page.route("**/Write/**", async (route) => {
    const request = route.request();
    if (!decodeURIComponent(request.postData() ?? "").includes("Squat")) return route.continue();
    timesSent += 1;
    if (timesSent > 1) return route.continue();
    await page.context().setOffline(true);
    await fetch(request.url(), { method: "POST", headers: request.headers(), body: request.postData() });
    await route.abort();
  });
  await addExercise(page, "Squat");
  await expect(exerciseNames(otherDevice)).toHaveText(["Squat", "Dip"]);

  // Changes sync in order, so once Lunge arrives, the second Squat has been handled.
  await addExercise(page, "Lunge");
  await page.context().setOffline(false);
  await page.clock.fastForward(60000);
  await expect(exerciseNames(otherDevice)).toHaveText(["Lunge", "Squat", "Dip"]);
  expect(timesSent).toBeGreaterThan(1);
  await expect(page.locator("#status")).toHaveText(/^Added: .*Lunge/);
  await expect(page.getByRole("alert")).toBeHidden();
  await expect(exerciseNames(page)).toHaveText(["Lunge", "Squat", "Dip"]);
});

test("the status shows how many changes are syncing, then that everything is synced", async ({ page }) => {
  await openApp(page);
  const status = page.locator("#sync-status");
  await expect(status).toHaveText("Everything is synced.");
  await expect(status).toHaveRole("status"); // read aloud without interrupting

  // Holds back what the page sends, like a very slow connection.
  const held = [];
  let isSlow = true;
  await page.route("**/Write/**", (route) => (isSlow ? held.push(route) : route.continue()));
  await addExercise(page, "Squat");
  await expect(status).toHaveText("Syncing 1 change…");
  await addExercise(page, "Lunge");
  await expect(status).toHaveText("Syncing 2 changes…");

  isSlow = false;
  for (const route of held) await route.continue();
  await expect(status).toHaveText("Everything is synced.");
});

test("the status counts additions and deletions waiting offline", async ({ page }) => {
  await openApp(page);
  const status = page.locator("#sync-status");
  await addExercise(page, "Squat");
  await expect(status).toHaveText("Everything is synced.");

  await page.context().setOffline(true);
  await expect(status).toHaveText("You're offline. Nothing is waiting to sync.");
  await addExercise(page, "Lunge");
  await expect(status).toHaveText("1 change waiting for a connection.");
  await deleteButton(page, "Squat").click();
  await expect(status).toHaveText("2 changes waiting for a connection.");

  await page.context().setOffline(false);
  await page.clock.fastForward(60000);
  await expect(status).toHaveText("Everything is synced.");
});

test("a deletion still waiting is counted after a reload, until it syncs", async ({ page }) => {
  await openApp(page);
  const status = page.locator("#sync-status");
  await addExercise(page, "Squat");
  await expect(status).toHaveText("Everything is synced.");

  await cutOffDatabase(page);
  await page.context().setOffline(true);
  await deleteButton(page, "Squat").click();
  await expect(status).toHaveText("1 change waiting for a connection.");
  await expect(exerciseNames(page)).toHaveCount(0); // it's saved on this device once the list shows it
  await page.context().setOffline(false); // the page can load again, but the database is still cut off
  await page.reload();
  await expect(status).toHaveText("1 change waiting for a connection.");

  await restoreDatabase(page);
  await expect(status).toHaveText("Everything is synced.");
  await page.reload();
  await expect(status).toHaveText("Everything is synced."); // not counted again
});

test("two tabs show the same count, even once the tab that made the change is closed", async ({ page }) => {
  await openApp(page);
  const otherTab = await page.context().newPage();
  await openPage(otherTab);
  await expect(otherTab.locator("#sync-status")).toHaveText("Everything is synced.");

  await page.context().setOffline(true);
  await addExercise(page, "Squat");
  await expect(exerciseNames(otherTab)).toHaveText(["Squat"]);
  await expect(otherTab.locator("#sync-status")).toHaveText("1 change waiting for a connection.");
  await page.close();
  await otherTab.context().setOffline(false);
  await otherTab.clock.fastForward(60000);
  await expect(otherTab.locator("#sync-status")).toHaveText("Everything is synced.");
});

test("an addition refused after a reload shows an error until it's dismissed", async ({ page }) => {
  await openApp(page);
  await expect(page.locator("#sync-status")).toHaveText("Everything is synced.");
  await page.context().setOffline(true);
  // Turns off the form's own checks, so a weight the access rules refuse gets through.
  await page.locator("#entry-form").evaluate((form) => { form.noValidate = true; });
  await addExercise(page, "Squat", { weight: "1e300" });
  await expect(exerciseNames(page)).toHaveText(["Squat"]);

  await cutOffDatabase(page);
  await page.context().setOffline(false);
  await page.reload();
  await expect(page.locator("#sync-status")).toHaveText("1 change waiting for a connection.");
  await expect(page.getByRole("alert")).toBeHidden(); // not refused yet
  await restoreDatabase(page);
  await expect(page.getByRole("alert")).toContainText("Not added: Thu, Dec 17: Squat, 3 x 8 at 1e+300 lb");
  await expect(exerciseNames(page)).toHaveCount(0);
  await expect(page.locator("#sync-status")).toHaveText("Nothing is waiting to sync.");

  await page.reload();
  await expect(page.getByRole("alert")).toContainText("Not added: Thu, Dec 17: Squat");
  await expect(page.locator("#sync-status")).toHaveText("Nothing is waiting to sync.");
  await page.getByRole("button", { name: "Dismiss" }).click();
  await page.reload();
  await expect(page.locator("#sync-status")).toHaveText("Everything is synced.");
  await expect(page.getByRole("alert")).toBeHidden();
});

test("a deletion refused after a reload names the Entry, which comes back", async ({ page }) => {
  await openApp(page);
  await addExercise(page, "Squat");
  await expect(page.locator("#sync-status")).toHaveText("Everything is synced.");
  await page.context().setOffline(true);
  await deleteButton(page, "Squat").click();
  await expect(exerciseNames(page)).toHaveCount(0);

  await cutOffDatabase(page);
  await page.context().setOffline(false);
  await page.reload();
  await expect(page.locator("#sync-status")).toHaveText("1 change waiting for a connection.");

  // An Account may always delete its own Entries, so this points the deletion at someone else's.
  await page.route("**/Write/**", (route) => {
    const body = route.request().postData() ?? "";
    return route.continue({ postData: body.replace(/users%2F[^%]+%2F/g, "users%2Fsomeone-else%2F") });
  });
  await restoreDatabase(page);
  await expect(page.getByRole("alert")).toContainText("Not deleted: Thu, Dec 17: Squat, 3 x 8 at 135 lb");
  await expect(exerciseNames(page)).toHaveText(["Squat"]);
});

test("an Entry added offline, then deleted after a reload, causes no error", async ({ page }) => {
  await openApp(page);
  await expect(page.locator("#sync-status")).toHaveText("Everything is synced.");
  await page.context().setOffline(true);
  await addExercise(page, "Squat");
  await expect(exerciseNames(page)).toHaveText(["Squat"]);

  await cutOffDatabase(page);
  await page.context().setOffline(false);
  await page.reload();
  await deleteButton(page, "Squat").click();
  await expect(page.locator("#sync-status")).toHaveText("2 changes waiting for a connection.");
  await restoreDatabase(page);
  await expect(page.locator("#sync-status")).toHaveText("Everything is synced.");
  await expect(page.getByRole("alert")).toBeHidden();
  await expect(exerciseNames(page)).toHaveCount(0);
});

test("a refused addition that was already deleted causes no error", async ({ page }) => {
  await openApp(page);
  await expect(page.locator("#sync-status")).toHaveText("Everything is synced.");
  await page.context().setOffline(true);
  await page.locator("#entry-form").evaluate((form) => { form.noValidate = true; });
  await addExercise(page, "Squat", { weight: "1e300" }); // too large for the access rules
  await deleteButton(page, "Squat").click();
  await expect(page.locator("#sync-status")).toHaveText("2 changes waiting for a connection.");

  await page.context().setOffline(false);
  await page.clock.fastForward(60000);
  await expect(page.locator("#sync-status")).toHaveText("Everything is synced.");
  await expect(page.getByRole("alert")).toBeHidden();
});

test("offline changes from two devices combine after both reconnect", async ({ page, browser }) => {
  const otherDevice = await openSecondDevice(browser, await openApp(page));
  await addExercise(page, "Squat");
  await addExercise(page, "Dip");
  await expect(exerciseNames(otherDevice)).toHaveText(["Dip", "Squat"]);

  await otherDevice.clock.fastForward(60000); // its clock started later, so this puts its new Entry first
  // Each device adds one Entry and deletes a different one, without hearing about the other's.
  await page.context().setOffline(true);
  await otherDevice.context().setOffline(true);
  await addExercise(page, "Lunge");
  await deleteButton(page, "Squat").click();
  await addExercise(otherDevice, "Shrug");
  await deleteButton(otherDevice, "Dip").click();
  await expect(exerciseNames(page)).toHaveText(["Lunge", "Dip"]);
  await expect(exerciseNames(otherDevice)).toHaveText(["Shrug", "Squat"]);

  for (const device of [page, otherDevice]) {
    await device.context().setOffline(false);
    await device.clock.fastForward(60000);
  }
  for (const device of [page, otherDevice]) {
    await expect(exerciseNames(device)).toHaveCount(2);
    await expect(exerciseNames(device).filter({ hasText: "Lunge" })).toBeVisible();
    await expect(exerciseNames(device).filter({ hasText: "Shrug" })).toBeVisible();
    await expect(device.locator("#sync-status")).toHaveText("Everything is synced.");
    await expect(device.getByRole("alert")).toBeHidden();
  }
});

test("an Entry logged offline on Sunday is saved to that week when it syncs on Monday", async ({ page, browser }) => {
  const otherDevice = await openSecondDevice(browser, await openApp(page)); // stays on Thursday of that week
  await expect(page.locator("#sync-status")).toHaveText("Everything is synced.");
  await page.clock.setSystemTime(new Date("2026-12-20T21:00:00-06:00")); // Sunday evening
  await page.reload();
  await expect(page.getByLabel("Date")).toHaveValue("2026-12-20");
  await page.context().setOffline(true);
  await addExercise(page, "Squat");
  await expect(exerciseNames(page)).toHaveText(["Squat"]);

  // The page is closed overnight, and reopened on Monday.
  await cutOffDatabase(page);
  await page.context().setOffline(false);
  await page.clock.setSystemTime(new Date("2026-12-21T08:00:00-06:00"));
  await page.reload();
  await expect(page.locator("#sync-status")).toHaveText("1 change waiting for a connection.");
  await expect(page.getByText("No exercises logged this week.")).toBeVisible();
  await expect(otherDevice.getByText("No exercises logged this week.")).toBeVisible();

  await restoreDatabase(page);
  await expect(page.locator("#sync-status")).toHaveText("Everything is synced.");
  await expect(page.getByRole("alert")).toBeHidden();
  await expect(page.getByText("1 exercise saved, 1 from other weeks (not shown above).")).toBeVisible();
  await expect(otherDevice.locator("#entry-list li")).toContainText("SquatSun, Dec 20: 3 x 8 at 135 lb");
});

test("two open tabs stay matched, on and offline, including the error for a refused change", async ({ page }) => {
  await openApp(page);
  const otherTab = await page.context().newPage();
  await openPage(otherTab);
  await expect(otherTab.locator("#sync-status")).toHaveText("Everything is synced.");
  await addExercise(page, "Squat");
  await expect(exerciseNames(otherTab)).toHaveText(["Squat"]);
  for (const tab of [page, otherTab]) {
    await expect(tab.locator("#sync-status")).toHaveText("Everything is synced.");
  }

  await page.context().setOffline(true); // both tabs
  await addExercise(otherTab, "Lunge");
  await expect(exerciseNames(page)).toHaveText(["Lunge", "Squat"]);
  await deleteButton(page, "Squat").click();
  await expect(exerciseNames(otherTab)).toHaveText(["Lunge"]);
  for (const tab of [page, otherTab]) {
    await expect(tab.locator("#sync-status")).toHaveText("2 changes waiting for a connection.");
  }

  await page.context().setOffline(false);
  for (const tab of [page, otherTab]) await tab.clock.fastForward(60000);
  for (const tab of [page, otherTab]) {
    await expect(tab.locator("#sync-status")).toHaveText("Everything is synced.");
    await expect(exerciseNames(tab)).toHaveText(["Lunge"]);
  }

  await page.locator("#entry-form").evaluate((form) => { form.noValidate = true; });
  await addExercise(page, "Dip", { weight: "1e300" }); // too large for the access rules
  for (const tab of [page, otherTab]) {
    await expect(tab.getByRole("alert")).toContainText("Not added: Thu, Dec 17: Dip");
    await expect(exerciseNames(tab)).toHaveText(["Lunge"]);
  }
  await otherTab.getByRole("button", { name: "Dismiss" }).click();
  for (const tab of [page, otherTab]) await expect(tab.getByRole("alert")).toBeHidden();
});

test("an Entry deleted elsewhere while others are still being sent causes no error", async ({ page, browser }) => {
  const otherDevice = await openSecondDevice(browser, await openApp(page));
  await expect(page.locator("#sync-status")).toHaveText("Everything is synced.");
  await page.context().setOffline(true);
  await addExercise(page, "Squat");
  await addExercise(page, "Lunge");
  await expect(exerciseNames(page)).toHaveText(["Lunge", "Squat"]);
  await cutOffDatabase(page);
  await page.context().setOffline(false);
  await page.reload();
  await expect(page.locator("#sync-status")).toHaveText("2 changes waiting for a connection.");

  // Squat gets through, but Lunge is held back, like a connection that is barely working. The page sends
  // both in one numbered batch, so this passes on the first part and keeps the rest for later.
  let sendLunge;
  await page.route("**/Write/**", (route) => {
    const request = route.request();
    const batch = new URLSearchParams(request.postData() ?? "");
    const parts = Array.from({ length: Number(batch.get("count")) }, (_, n) => batch.get(`req${n}___data__`));
    const split = parts.findIndex((part) => part?.includes("Lunge"));
    if (split === -1) return route.continue();
    const makeBatch = (list, start) => new URLSearchParams([
      ["count", list.length], ["ofs", start], ...list.map((part, n) => [`req${n}___data__`, part]),
    ]).toString();
    const start = Number(batch.get("ofs"));
    sendLunge = () => fetch(request.url(), {
      method: "POST", headers: request.headers(), body: makeBatch(parts.slice(split), start + split),
    });
    return route.continue({ postData: makeBatch(parts.slice(0, split), start) });
  });
  await restoreDatabase(page);
  await expect(exerciseNames(otherDevice)).toHaveText(["Squat"]);
  await expect(page.locator("#sync-status")).toHaveText("Syncing 1 change…");
  await deleteButton(otherDevice, "Squat").click();
  await expect(exerciseNames(page)).toHaveText(["Lunge"]);

  await sendLunge();
  await expect(exerciseNames(otherDevice)).toHaveText(["Lunge"]);
  await expect(page.locator("#sync-status")).toHaveText("Everything is synced.");
  await expect(page.getByRole("alert")).toBeHidden();
});

test("the status doesn't say everything is synced once updates have stopped", async ({ page }) => {
  await openApp(page);
  await expect(page.locator("#sync-status")).toHaveText("Everything is synced.");

  // Asks for someone else's Entries, so the database really does end the connection for good.
  await page.route("**/Listen/**", (route) => {
    const body = route.request().postData();
    return route.continue(body ? { postData: body.replace(/users%2F[^%]+/g, "users%2Fsomeone-else") } : {});
  });
  await page.reload();
  await expect(page.getByText("Your workouts have stopped updating.")).toBeVisible();
  await expect(page.locator("#sync-status")).toHaveText("Syncing has stopped.");

  await page.context().setOffline(true);
  await addExercise(page, "Squat");
  await expect(page.locator("#sync-status")).toHaveText("Syncing has stopped. 1 change still waiting.");
});

test("clicking Delete twice quickly counts as one change", async ({ page }) => {
  await openApp(page);
  await addExercise(page, "Squat");
  await expect(page.locator("#sync-status")).toHaveText("Everything is synced.");
  await page.context().setOffline(true);
  await deleteButton(page, "Squat").evaluate((button) => { button.click(); button.click(); });

  await expect(exerciseNames(page)).toHaveCount(0);
  await expect(page.locator("#sync-status")).toHaveText("1 change waiting for a connection.");
});
