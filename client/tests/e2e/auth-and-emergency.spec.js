import { test, expect } from "@playwright/test";

test.describe("HealthConnect AI Real Browser E2E", () => {
  test("Landing page and Login page render cleanly", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("body")).toContainText(/HealthConnect/i);

    await page.goto("/login");
    await expect(page.locator("input[type='email'], input[name='email']")).toBeVisible();
    await expect(page.locator("input[type='password'], input[name='password']")).toBeVisible();
  });

  test("Protected routes redirect unauthenticated users to login", async ({ page }) => {
    for (const route of ["/patient/dashboard", "/hospital/dashboard", "/doctor/dashboard", "/admin/dashboard", "/driver/dashboard"]) {
      await page.goto(route);
      await expect(page).toHaveURL(/\/(login)?$/);
    }
  });
});
