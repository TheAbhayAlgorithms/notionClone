import { expect, test } from "@playwright/test";

test("app shell renders and toggles light/dark theme", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByTestId("app-sidebar")).toBeVisible();
  await expect(page.getByTestId("app-topbar")).toBeVisible();
  await expect(page.getByTestId("app-main")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Welcome to NotionClone" })).toBeVisible();

  const html = page.locator("html");
  const initialHasDark = await html.evaluate((el) => el.classList.contains("dark"));

  await page.getByTestId("theme-toggle").click();

  await expect
    .poll(() => html.evaluate((el) => el.classList.contains("dark")))
    .toBe(!initialHasDark);
});
