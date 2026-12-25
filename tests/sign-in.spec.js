import { test, expect } from "@playwright/test";
import { finishSignIn, openPopup, signIn, signInButton } from "./helpers.js";

test("a signed-out visitor sees the explanation and Google button, not the log", async ({ page }) => {
  await page.goto("/");

  await expect(signInButton(page)).toBeVisible();
  await expect(page.getByText("Log your strength workouts")).toBeVisible();
  await expect(page.getByRole("heading", { name: "This Week" })).toBeHidden();
  await expect(page.getByRole("button", { name: "Add Exercise" })).toBeHidden();
  await expect(page.getByRole("button", { name: "Sign Out" })).toBeHidden();
});

test("signing in shows the log and which Account it is, and a reload keeps it", async ({ page }) => {
  await page.goto("/");
  const email = await signIn(page);

  await expect(page.getByRole("heading", { name: "This Week" })).toBeVisible();
  await expect(signInButton(page)).toBeHidden();

  await page.reload();
  await expect(page.getByText(`Signed in as ${email}`)).toBeVisible();
  await expect(page.getByRole("heading", { name: "This Week" })).toBeVisible();
});

test("only basic details are requested from Google", async ({ page }) => {
  await page.goto("/");
  const popup = await openPopup(page);
  await popup.waitForURL(/scopes=/);
  const scopes = new URL(popup.url()).searchParams.get("scopes").split(",");

  expect(scopes.filter((scope) => !["openid", "email", "profile"].includes(scope))).toEqual([]);
});

test("signing out returns to the signed-out screen, and a reload keeps it", async ({ page }) => {
  await page.goto("/");
  const email = await signIn(page);
  await page.getByRole("button", { name: "Sign Out" }).click();

  await expect(page.getByText("You're signed out.")).toBeVisible();
  await expect(signInButton(page)).toBeVisible();
  await expect(page.getByRole("heading", { name: "This Week" })).toBeHidden();
  await expect(page.getByText(email)).toBeHidden();

  await page.reload();
  await expect(signInButton(page)).toBeVisible();
});

test("a blocked popup says to allow pop-ups", async ({ page }) => {
  await page.addInitScript(() => { window.open = () => null; }); // what a browser does when it blocks one
  await page.goto("/");
  await signInButton(page).click();

  await expect(page.getByRole("status")).toHaveText(/blocked the Google window.*Allow pop-ups/);
  await expect(signInButton(page)).toBeVisible();
});

test("closing the popup says sign-in wasn't finished, and trying again works", async ({ page }) => {
  await page.clock.install();
  await page.goto("/");
  const popup = await openPopup(page);
  await popup.waitForLoadState();
  await popup.close();

  // Firebase waits several seconds before it treats a closed popup as canceled.
  await expect(async () => {
    await page.clock.fastForward(5000);
    await expect(page.getByRole("status")).toHaveText(/closed before you finished/, { timeout: 100 });
  }).toPass();
  await signIn(page);
});

test("clicking the Google button twice shows no error, and the second popup works", async ({ page }) => {
  await page.goto("/");
  const firstPopup = await openPopup(page);
  const firstClosed = firstPopup.waitForEvent("close");
  const popup = await openPopup(page);
  await firstClosed; // Firebase has now canceled the first attempt
  await expect(page.getByRole("status")).toHaveText("");
  await finishSignIn(popup, "twice@example.com");

  await expect(page.getByText("Signed in as twice@example.com")).toBeVisible();
});

test("signing in without a connection says one is needed", async ({ page, context }) => {
  await page.goto("/");
  await expect(signInButton(page)).toBeVisible();
  await context.setOffline(true);
  await signInButton(page).click();
  await expect(page.getByRole("status")).toHaveText(/needs a connection/);

  await context.setOffline(false);
  await signIn(page);
});

test("losing the connection while signing in says one is needed", async ({ page, context }) => {
  await context.route("**/accounts:signInWithIdp**", (route) => route.abort());
  await page.goto("/");
  await finishSignIn(await openPopup(page), "lost@example.com");

  await expect(page.getByRole("status")).toHaveText(/needs a connection/);
});

test("any other failure says sign-in didn't work", async ({ page, context }) => {
  await context.route("**/accounts:signInWithIdp**", (route) => route.fulfill({
    status: 400, json: { error: { code: 400, message: "OPERATION_NOT_ALLOWED" } },
  }));
  await page.goto("/");
  await finishSignIn(await openPopup(page), "failed@example.com");

  await expect(page.getByRole("status")).toHaveText(/Sign-in didn't work/);
  await expect(signInButton(page)).toBeVisible();
});

test("if Google sign-in can't load, the page says so and can try again", async ({ page, context }) => {
  await context.route("https://www.gstatic.com/**", (route) => route.abort());
  await page.goto("/");
  await expect(page.getByRole("status")).toHaveText(/needs a connection/);

  await context.unroute("https://www.gstatic.com/**");
  await signIn(page);
});

test("signing in and out works by keyboard, and focus moves to what's new", async ({ page }) => {
  await page.goto("/");
  await expect(signInButton(page)).toBeVisible();
  await page.keyboard.press("Tab"); // the theme button
  await page.keyboard.press("Tab");
  await expect(signInButton(page)).toBeFocused();
  const [popup] = await Promise.all([page.waitForEvent("popup"), page.keyboard.press("Enter")]);
  await finishSignIn(popup, "keyboard@example.com");
  await expect(page.getByText("Signed in as keyboard@example.com")).toBeFocused();

  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Sign Out" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(signInButton(page)).toBeFocused();
  await expect(page.getByRole("status")).toHaveText("You're signed out.");
});

test("the theme button works before and after signing in", async ({ page }) => {
  await page.goto("/");
  const root = page.locator("html");
  await expect(signInButton(page)).toBeVisible();
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect(root).toHaveCSS("color-scheme", "dark");

  await signIn(page);
  await expect(root).toHaveCSS("color-scheme", "dark");
  await page.getByRole("button", { name: "Switch to light mode" }).click();
  await expect(root).toHaveCSS("color-scheme", "light dark"); // back to following the device
});

test("if Google sign-in is slow to load, the page says so instead of loading forever", async ({ page, context }) => {
  await context.route("https://www.gstatic.com/**", () => {}); // never answers
  await page.clock.install();
  await page.goto("/");
  await expect(page.getByRole("status")).toHaveText("Loading…");
  await page.clock.fastForward(8000);

  await expect(signInButton(page)).toBeVisible();
  await expect(page.getByRole("status")).toHaveText(/needs a connection/);
});

test("if a click waits too long to open the popup, the page asks for another click", async ({ page, context }) => {
  await context.route("https://www.gstatic.com/**", (route) => route.abort());
  // What the browser reports once a click is too old to open a popup.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "userActivation", { value: { isActive: false } });
  });
  await page.goto("/");
  await expect(page.getByRole("status")).toHaveText(/needs a connection/);
  await context.unroute("https://www.gstatic.com/**");
  await signInButton(page).click();

  await expect(page.getByRole("status")).toHaveText(/ready now.*again/);
});

test("a popup left open after signing in from another tab shows no error", async ({ page, context }) => {
  await page.clock.install();
  await page.goto("/");
  const leftover = await openPopup(page);
  await leftover.waitForLoadState();
  const otherTab = await context.newPage();
  await otherTab.goto("/");
  const email = await signIn(otherTab);
  await expect(page.getByText(`Signed in as ${email}`)).toBeVisible();

  const canceled = page.waitForEvent("console", (message) => message.text().includes("popup-closed-by-user"));
  await leftover.close();
  await expect(async () => {
    await page.clock.fastForward(5000);
    await Promise.race([canceled, new Promise((_, reject) => setTimeout(reject, 200))]);
  }).toPass();
  await expect(page.locator("#auth-status")).toHaveText("");
});
