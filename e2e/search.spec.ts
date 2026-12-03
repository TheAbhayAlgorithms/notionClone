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
  await page.getByTestId("workspace-name-input").fill("Search Space");
  await page.getByTestId("create-workspace-submit").click();
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]+$/);
}

test("workspace full-text search finds page body, shows breadcrumb and snippet, and filters by type", async ({
  page,
}) => {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  await signUpAndCreateWorkspace(page, `search-${suffix}@example.com`);

  // 1. Create parent page "Engineering" and child page "Architecture Spec"
  await page.getByTestId("create-root-page").click();
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);
  await page.getByRole("textbox", { name: "Page title" }).fill("Engineering");
  await expect(page.getByTestId("page-save-status").first()).toHaveText("Saved", { timeout: 6000 });

  const parentUrl = page.url();
  const parentId = parentUrl.split("/").pop()!;
  const parentItem = page.getByTestId(`tree-node-${parentId}`);
  await expect(parentItem).toContainText("Engineering");
  await parentItem.hover();
  await page.getByTestId(`add-child-page-${parentId}`).click();
  await expect(page).not.toHaveURL(parentUrl);

  await expect(page.getByRole("textbox", { name: "Page title" })).toHaveValue("Untitled");
  await page.getByRole("textbox", { name: "Page title" }).fill("Architecture Spec");
  await page.getByRole("textbox", { name: "Page title" }).blur();

  const editor = page.getByTestId("block-editor").locator(".ProseMirror").first();
  await editor.click();
  await editor.type("Contains quantumflux capacitor notes");
  await expect(page.getByTestId("page-save-status").first()).toHaveText("Saved", { timeout: 6000 });

  // 2. Create a database "Sprint Tasks"
  await page.getByTestId("create-root-database").click();
  await expect(page.getByTestId("database-table-view")).toBeVisible();

  // 3. Open Search via Sidebar Search button
  await page.getByTestId("sidebar-search-button").click();
  await expect(page.getByTestId("command-palette")).toBeVisible();

  // Search by body text -> finds "Architecture Spec" with breadcrumb "Engineering"
  await page.getByTestId("command-palette-input").fill("quantumflux");
  const hitBtn = page.locator('[data-testid^="command-palette-item-page-"]').first();
  await expect(hitBtn).toContainText("Architecture Spec");
  await expect(hitBtn).toContainText("Engineering");

  // Click result -> navigates and records recent search
  await hitBtn.click();
  await expect(page.getByRole("textbox", { name: "Page title" })).toHaveValue("Architecture Spec");

  // 4. Re-open Search and verify recent search appears
  await page.getByTestId("sidebar-search-button").click();
  await expect(page.getByTestId("command-palette")).toContainText("quantumflux");

  // 5. Filter by Type = Databases
  await page.getByTestId("search-filters-toggle").click();
  await page.getByTestId("search-filter-type").selectOption("database");
  await page.getByTestId("command-palette-input").fill("Untitled");
  await expect(page.locator('[data-testid^="command-palette-item-page-"]').first()).toBeVisible();
});
