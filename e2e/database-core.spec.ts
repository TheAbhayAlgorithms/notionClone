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
  await page.getByTestId("workspace-name-input").fill("DB Space");
  await page.getByTestId("create-workspace-submit").click();
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]+$/);
}

test("creates a database, adds typed properties, edits a row, and opens row page", async ({
  page,
}) => {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  await signUpAndCreateWorkspace(page, `db-${suffix}@example.com`);

  // 1. Create a full-page database from the sidebar
  await page.getByTestId("create-root-database").click();
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);
  await expect(page.getByTestId("database-title")).toHaveText("Untitled Database");

  // 2. Add properties of multiple types
  const propertiesToAdd = [
    { name: "Notes", type: "text" },
    { name: "Estimate", type: "number" },
    { name: "Status", type: "select" },
    { name: "Done", type: "checkbox" },
    { name: "Due", type: "date" },
    { name: "Website", type: "url" },
    { name: "Contact", type: "email" },
  ] as const;

  for (const prop of propertiesToAdd) {
    await page.getByTestId("database-add-property-button").click();
    await page.getByTestId("new-property-name-input").fill(prop.name);
    await page.getByTestId("new-property-type-select").selectOption(prop.type);
    await page.getByTestId("new-property-submit").click();
    await expect(page.getByTestId(`property-pill-${prop.name}`)).toBeVisible();
  }

  // 3. Create a row and open it as a full page
  await page.getByTestId("database-add-row").click();
  const rowOpenLink = page.locator('[data-testid^="open-row-"]').first();
  await expect(rowOpenLink).toBeVisible();
  await rowOpenLink.click();

  // 4. Verify RowPropertiesPanel at top + BlockEditor below
  await expect(page.getByTestId("row-properties-panel")).toBeVisible();
  await expect(page.getByTestId("block-editor-content")).toBeVisible();

  await page.getByTestId("page-title-input").fill("Launch M6");
  await expect(page.getByTestId("page-save-status")).toHaveText("Saved");

  const editorBody = page.getByTestId("block-editor-content");
  await editorBody.click();
  await page.keyboard.type("Row notes body");
  await expect(page.getByTestId("editor-save-status")).toHaveText("Saved", { timeout: 10000 });

  // Reload and verify persistence
  await page.reload();
  await expect(page.getByTestId("row-properties-panel")).toBeVisible();
  await expect(page.getByTestId("page-title-input")).toHaveValue("Launch M6");
  await expect(page.getByTestId("block-editor-content")).toContainText("Row notes body");
});
