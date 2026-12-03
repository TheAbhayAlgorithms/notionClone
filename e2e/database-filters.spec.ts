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
  await page.getByTestId("workspace-name-input").fill("Filters Space");
  await page.getByTestId("create-workspace-submit").click();
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]+$/);
}

test("database filters, sorts, search, and aggregates execute on server and persist", async ({
  page,
}) => {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  await signUpAndCreateWorkspace(page, `filters-${suffix}@example.com`);

  // 1. Create database
  await page.getByTestId("create-root-database").click();
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);
  await expect(page.getByTestId("database-table-view")).toBeVisible();

  // 2. Add Points (number) property
  await page.getByTestId("database-add-property-button").click();
  await page.getByTestId("new-property-name-input").fill("Points");
  await page.getByTestId("new-property-type-select").selectOption("number");
  await page.getByTestId("new-property-submit").click();
  await expect(page.getByTestId("property-pill-Points")).toBeVisible();

  // 3. Create 3 rows: Alpha (10), Beta (30), Gamma (20)
  const rowsToCreate = [
    { title: "Alpha", points: "10" },
    { title: "Beta", points: "30" },
    { title: "Gamma", points: "20" },
  ];

  for (let i = 0; i < rowsToCreate.length; i += 1) {
    const item = rowsToCreate[i]!;
    await page.getByTestId("database-add-row").click();
    const rowEl = page.locator('[data-testid^="table-row-"]').nth(i);
    await expect(rowEl).toBeVisible();

    const titleInput = rowEl.locator('input[type="text"], input:not([type])').first();
    await titleInput.fill(item.title);
    await titleInput.press("Enter");

    const numInput = rowEl.locator('input[type="number"]').first();
    await numInput.fill(item.points);
    await numInput.press("Enter");
  }

  // 4. Filter: Points > 15 -> should show Beta (30) and Gamma (20), hiding Alpha (10)
  await page.getByTestId("view-filter-button").click();
  await page.getByTestId("add-filter-condition-button").click();

  const condRow = page.locator('[data-testid^="filter-condition-"]').first();
  await condRow.getByTestId("filter-property-select").selectOption({ label: "Points" });
  await expect(
    condRow.getByTestId("filter-operator-select").locator('option[value="gt"]')
  ).toBeAttached();
  await condRow.getByTestId("filter-operator-select").selectOption("gt");
  await condRow.getByTestId("filter-value-input").fill("15");

  await expect(page.getByTestId("view-total-count")).toHaveText("2 rows");
  await expect(page.locator('[data-testid^="table-row-"]')).toHaveCount(2);

  // Close filter popover
  await page.getByTestId("view-filter-button").click();

  // 5. Sort: Points Descending -> Beta (30) first, Gamma (20) second
  await page.getByTestId("view-sort-button").click();
  await page.getByTestId("add-sort-rule-button").click();
  await page.getByTestId("sort-property-select").selectOption({ label: "Points" });
  await page.getByTestId("sort-direction-select").selectOption("desc");
  await page.getByTestId("view-sort-button").click();

  const firstRowTitle = page
    .locator('[data-testid^="table-row-"]')
    .first()
    .locator('input[type="text"], input:not([type])')
    .first();
  await expect(firstRowTitle).toHaveValue("Beta");

  // 6. Aggregate footer: Points Sum = 50
  await page.getByTestId("aggregate-select-Points").selectOption("sum");
  await expect(page.getByTestId("aggregate-value-Points")).toHaveText("50");

  // 7. Reload page and verify persisted filter, sort, and aggregate
  await page.reload();
  await expect(page.getByTestId("app-main").getByTestId("view-total-count")).toHaveText("2 rows");
  await expect(page.getByTestId("app-main").getByTestId("aggregate-value-Points")).toHaveText("50");

  // 8. In-view search for "Gamma" -> 1 row
  await page.getByTestId("app-main").getByTestId("view-search-input").fill("Gamma");
  await expect(page.getByTestId("app-main").getByTestId("view-total-count")).toHaveText("1 rows");
});
