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
  await page.getByTestId("workspace-name-input").fill("Relations Space");
  await page.getByTestId("create-workspace-submit").click();
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]+$/);
}

test("two-way relation, rollup, and formula compute across linked databases", async ({ page }) => {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  await signUpAndCreateWorkspace(page, `relations-${suffix}@example.com`);

  // 1. Create Tasks database with Points (number) and 2 rows (10, 25)
  await page.getByTestId("create-root-database").click();
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);
  const tasksDbUrl = page.url();

  await page.getByTestId("database-add-property-button").click();
  await page.getByTestId("new-property-name-input").fill("Points");
  await page.getByTestId("new-property-type-select").selectOption("number");
  await page.getByTestId("new-property-submit").click();
  await expect(page.getByTestId("property-pill-Points")).toBeVisible();

  for (let i = 0; i < 2; i += 1) {
    await page.getByTestId("database-add-row").click();
    const rowEl = page.locator('[data-testid^="table-row-"]').nth(i);
    await expect(rowEl).toBeVisible();
    const titleInput = rowEl.locator('input[type="text"], input:not([type])').first();
    await titleInput.fill(i === 0 ? "Task A" : "Task B");
    await titleInput.press("Enter");
    const numInput = rowEl.locator('input[type="number"]').first();
    await numInput.fill(i === 0 ? "10" : "25");
    await numInput.blur();
  }

  // 2. Create Projects database
  await page.getByTestId("create-root-database").click();
  await expect(page).not.toHaveURL(tasksDbUrl);
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);
  const projectsDbId = page.url().split("/").pop()!;
  const projectsDb = page.getByTestId(`full-database-${projectsDbId}`);
  await expect(projectsDb).toBeVisible();

  // Add Tasks (relation -> Tasks DB, two-way)
  await projectsDb.getByTestId("database-add-property-button").click();
  await projectsDb.getByTestId("new-property-name-input").fill("Tasks");
  await projectsDb.getByTestId("new-property-type-select").selectOption("relation");
  await projectsDb.getByTestId("new-property-submit").click();
  await expect(projectsDb.getByTestId("property-pill-Tasks")).toBeVisible();

  await projectsDb.getByTestId("property-pill-Tasks").click();
  const tasksDbId = tasksDbUrl.split("/").pop()!;
  await projectsDb.getByTestId("relation-target-db-select").selectOption(tasksDbId);
  await projectsDb.getByTestId("relation-two-way-checkbox").check();
  await projectsDb.getByTestId("relation-config-save").click();
  await expect(projectsDb.getByTestId("relation-config-panel")).toBeHidden();

  // Add Total Points (rollup -> Tasks -> Points -> sum)
  await projectsDb.getByTestId("database-add-property-button").click();
  await projectsDb.getByTestId("new-property-name-input").fill("Total Points");
  await projectsDb.getByTestId("new-property-type-select").selectOption("rollup");
  await projectsDb.getByTestId("new-property-submit").click();
  await expect(projectsDb.getByTestId("property-pill-Total Points")).toBeVisible();

  await projectsDb.getByTestId("property-pill-Total Points").click();
  await projectsDb.getByTestId("rollup-relation-select").selectOption({ label: "Tasks" });
  await projectsDb.getByTestId("rollup-target-prop-select").selectOption({ label: "Points" });
  await projectsDb.getByTestId("rollup-function-select").selectOption("sum");
  await projectsDb.getByTestId("rollup-config-save").click();
  await expect(projectsDb.getByTestId("rollup-config-panel")).toBeHidden();

  // Add Double (formula -> prop("Total Points") * 2)
  await projectsDb.getByTestId("database-add-property-button").click();
  await projectsDb.getByTestId("new-property-name-input").fill("Double");
  await projectsDb.getByTestId("new-property-type-select").selectOption("formula");
  await projectsDb.getByTestId("new-property-submit").click();
  await expect(projectsDb.getByTestId("property-pill-Double")).toBeVisible();

  await projectsDb.getByTestId("property-pill-Double").click();
  await projectsDb.getByTestId("formula-expression-input").fill('prop("Total Points") * 2');
  await projectsDb.getByTestId("formula-config-save").click();
  await expect(projectsDb.getByTestId("formula-config-panel")).toBeHidden();

  // 3. Create Project 1 row and link Task A & Task B via RelationPicker
  await projectsDb.getByTestId("database-add-row").click();
  const projRow = projectsDb.locator('[data-testid^="table-row-"]').first();
  await expect(projRow).toBeVisible();

  await projRow.getByTestId("relation-picker-trigger").click();
  await expect(projectsDb.getByTestId("relation-picker-popover")).toBeVisible();
  await projectsDb
    .getByTestId("relation-picker-popover")
    .getByRole("button", { name: /Task A/ })
    .click();
  await expect(projRow).toContainText("10");
  await expect(projRow).toContainText("20");

  await projRow.getByTestId("relation-picker-trigger").click();
  await expect(projectsDb.getByTestId("relation-picker-popover")).toBeVisible();
  await projectsDb
    .getByTestId("relation-picker-popover")
    .getByRole("button", { name: /Task B/ })
    .click();

  // Verify Total Points = 35 and Double = 70
  await expect(projRow).toContainText("35");
  await expect(projRow).toContainText("70");
});
