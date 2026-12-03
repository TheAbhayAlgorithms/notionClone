import { expect, test, type Page } from "@playwright/test";

async function signUpAndCreateWorkspace(page: Page, email: string) {
  await page.goto("/sign-in");
  await page.getByTestId("email-input").fill(email);
  await page.getByRole("button", { name: "Continue with Email" }).click();
  await expect(page.getByTestId("magic-link-sent")).toBeVisible();

  const res = await page.request.get(`/api/dev/magic-link?email=${encodeURIComponent(email)}`);
  expect(res.ok()).toBe(true);
  const { url } = (await res.json()) as { url: string };
  await page.goto(url);

  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByTestId("workspace-name-input").fill("Templates Space");
  await page.getByTestId("create-workspace-submit").click();
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]+$/);
}

test("template gallery, page template save/duplicate, and database row templates", async ({
  page,
}) => {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  await signUpAndCreateWorkspace(page, `templates-${suffix}@example.com`);

  const today = new Date().toISOString().slice(0, 10);

  // 1. Open Template Gallery and instantiate "Meeting notes" starter
  await page.getByRole("link", { name: "Templates" }).click();
  await expect(page.getByTestId("template-gallery-page")).toBeVisible();
  await page.getByTestId("use-starter-starter-meeting-notes").click();

  await expect(page).toHaveURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);
  await expect(page.getByTestId("page-title-input")).toHaveValue("Meeting notes");
  await expect(page.getByTestId("block-editor")).toContainText(today);

  // 2. Save page as template and duplicate it
  await page.getByTestId("save-as-template-button").click();
  await expect(page.getByTestId("save-as-template-button")).toContainText("Template saved");

  const originalUrl = page.url();
  await page.getByTestId("duplicate-page-button").click();
  await expect(page).not.toHaveURL(originalUrl);
  await expect(page.getByRole("textbox", { name: "Page title" })).toHaveValue(
    "Meeting notes (Copy)"
  );

  // 3. Create a database and add a default row template with {{today}}
  await page.getByTestId("create-root-database").click();
  await expect(page.getByTestId("database-table-view")).toBeVisible();

  await page.getByTestId("database-templates-dropdown").click();
  await expect(page.getByTestId("database-templates-popover")).toBeVisible();
  await page.getByTestId("db-template-name-input").fill("Standup {{today}}");
  await page.getByTestId("db-template-create-submit").click();

  const tplItem = page.locator('[data-testid^="db-template-item-"]').first();
  await expect(tplItem).toBeVisible();
  const defaultBtn = tplItem.locator('[data-testid^="db-template-default-"]');
  await defaultBtn.click();
  await expect(defaultBtn.locator("svg")).toHaveClass(/fill-amber-400/);
  await page.getByTestId("database-templates-dropdown").click();

  // Click primary "New" button -> instantiates default row template with resolved {{today}}
  await page.getByTestId("database-new-row-primary").click();
  const createdRow = page.locator('[data-testid^="table-row-"]').first();
  await expect(createdRow).toBeVisible();
  await expect(createdRow.locator('input[type="text"], input:not([type])').first()).toHaveValue(
    `Standup ${today}`
  );
});
