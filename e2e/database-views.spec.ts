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
  await page.getByTestId("workspace-name-input").fill("Views Space");
  await page.getByTestId("create-workspace-submit").click();
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]+$/);
}

test("same database dataset renders across table, board, and calendar views", async ({ page }) => {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  await signUpAndCreateWorkspace(page, `views-${suffix}@example.com`);

  // 1. Create a database from the sidebar
  await page.getByTestId("create-root-database").click();
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);
  await expect(page.getByTestId("database-table-view")).toBeVisible();

  // 2. Add Status (select) and Due (date) properties
  await page.getByTestId("database-add-property-button").click();
  await page.getByTestId("new-property-name-input").fill("Status");
  await page.getByTestId("new-property-type-select").selectOption("select");
  await page.getByTestId("new-property-submit").click();
  await expect(page.getByTestId("property-pill-Status")).toBeVisible();

  await page.getByTestId("database-add-property-button").click();
  await page.getByTestId("new-property-name-input").fill("Due");
  await page.getByTestId("new-property-type-select").selectOption("date");
  await page.getByTestId("new-property-submit").click();
  await expect(page.getByTestId("property-pill-Due")).toBeVisible();

  // 3. Add a row in Table view and set Title, Status ("Todo"), and Due (today)
  await page.getByTestId("database-add-row").click();
  const rowEl = page.locator('[data-testid^="table-row-"]').first();
  await expect(rowEl).toBeVisible();
  const rowTestId = (await rowEl.getAttribute("data-testid")) ?? "";
  const rowId = rowTestId.replace("table-row-", "");

  // Edit Title cell (first input in row)
  const titleInput = rowEl.locator("input[type='text']").first();
  await titleInput.fill("Ship M7 Views");
  await titleInput.press("Enter");

  // Create & select "Todo" option
  await rowEl.locator('[data-testid^="prop-select-trigger-"]').click();
  await rowEl.locator('[data-testid^="prop-select-create-"]').fill("Todo");
  await rowEl.locator('[data-testid^="prop-select-create-"]').press("Enter");

  // Set Due date to today
  const todayIso = new Date().toISOString().slice(0, 10);
  await rowEl.locator('input[type="date"]').fill(todayIso);

  // 4. Add Board view and verify "Ship M7 Views" appears in the Todo column + No value column exists
  await page.getByTestId("add-view-button").click();
  await page.getByTestId("add-view-type-board").click();
  await expect(page.getByTestId("database-board-view")).toBeVisible();
  await expect(page.getByTestId(`board-card-${rowId}`)).toContainText("Ship M7 Views");
  await expect(page.getByTestId("board-column-__none__")).toBeVisible();

  // 5. Add Calendar view and verify "Ship M7 Views" appears on today's cell
  await page.getByTestId("add-view-button").click();
  await page.getByTestId("add-view-type-calendar").click();
  await expect(page.getByTestId("database-calendar-view")).toBeVisible();
  await expect(page.getByTestId(`calendar-day-${todayIso}`)).toContainText("Ship M7 Views");

  // 6. Switch back to Table view and confirm row is still present
  await page.getByTestId("view-tab-table-Table").click();
  await expect(page.getByTestId("database-table-view")).toBeVisible();
  await expect(page.getByTestId(`table-row-${rowId}`)).toBeVisible();
});
