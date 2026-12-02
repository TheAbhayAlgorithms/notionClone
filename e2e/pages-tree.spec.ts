import { expect, test, type Locator, type Page } from "@playwright/test";

async function signUpAndCreateWorkspace(page: Page, email: string, workspaceName: string) {
  await page.goto("/sign-in");
  await page.getByTestId("email-input").fill(email);
  await page.getByRole("button", { name: "Continue with Email" }).click();
  await expect(page.getByTestId("magic-link-sent")).toBeVisible();

  const res = await page.request.get(`/api/dev/magic-link?email=${encodeURIComponent(email)}`);
  expect(res.ok()).toBe(true);
  const { url } = (await res.json()) as { url: string };
  await page.goto(url);

  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByTestId("workspace-name-input").fill(workspaceName);
  await page.getByTestId("create-workspace-submit").click();
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]+$/);
}

async function dragToTarget(page: Page, source: Locator, target: Locator) {
  const sBox = await source.boundingBox();
  const tBox = await target.boundingBox();
  if (!sBox || !tBox) {
    throw new Error("Missing bounding box for drag operation");
  }

  await page.mouse.move(sBox.x + sBox.width / 2, sBox.y + sBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(sBox.x + sBox.width / 2 + 8, sBox.y + sBox.height / 2 + 8, { steps: 3 });
  await page.mouse.move(tBox.x + tBox.width / 2, tBox.y + tBox.height / 2, { steps: 12 });
  await page.mouse.up();
}

function extractPageId(url: string): string {
  const parts = url.split("/");
  return parts[parts.length - 1] ?? "";
}

test("create, nest, drag-reparent/reorder, favorite, archive, and restore pages", async ({
  page,
}) => {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  await signUpAndCreateWorkspace(page, `tree-${suffix}@example.com`, "Tree Space");

  // 1. Create root page Alpha and auto-save title
  await page.getByTestId("create-root-page").click();
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);
  const alphaId = extractPageId(page.url());
  const alphaEditor = page.locator(`[data-page-id="${alphaId}"]`);

  await alphaEditor.getByTestId("page-title-input").fill("Alpha");
  await expect(alphaEditor.getByTestId("page-save-status")).toHaveText("Saved");
  await expect(page.getByTestId(`sidebar-page-link-${alphaId}`)).toContainText("Alpha");

  // 2. Create child page Child One under Alpha and verify breadcrumbs
  await page.getByTestId(`page-drop-inside-${alphaId}`).hover();
  await page.getByTestId(`add-child-page-${alphaId}`).click();
  await expect(page).not.toHaveURL(new RegExp(`${alphaId}$`));
  const childId = extractPageId(page.url());
  const childEditor = page.locator(`[data-page-id="${childId}"]`);

  await childEditor.getByTestId("page-title-input").fill("Child One");
  await expect(childEditor.getByTestId("page-save-status")).toHaveText("Saved");
  await expect(childEditor.getByTestId("page-breadcrumbs")).toContainText("Alpha");
  await expect(childEditor.getByTestId("page-breadcrumbs")).toContainText("Child One");

  // 3. Create root page Beta
  await page.getByTestId("create-root-page").click();
  await expect(page).not.toHaveURL(new RegExp(`${childId}$`));
  const betaId = extractPageId(page.url());
  const betaEditor = page.locator(`[data-page-id="${betaId}"]`);

  await betaEditor.getByTestId("page-title-input").fill("Beta");
  await expect(betaEditor.getByTestId("page-save-status")).toHaveText("Saved");

  // 4. Drag Beta inside Alpha (reparent)
  const [moveIntoRes] = await Promise.all([
    page.waitForResponse(
      (res) => res.url().includes(`/pages/${betaId}/move`) && res.request().method() === "POST"
    ),
    dragToTarget(
      page,
      page.getByTestId(`sidebar-page-link-${betaId}`),
      page.getByTestId(`page-drop-inside-${alphaId}`)
    ),
  ]);
  expect(moveIntoRes.ok()).toBe(true);

  // Verify Beta appears nested under Alpha
  const alphaNode = page.getByTestId(`tree-node-${alphaId}`);
  await expect(alphaNode.getByTestId(`sidebar-page-link-${betaId}`)).toBeVisible();

  // 5. Drag Beta before Child One (reorder within Alpha)
  const [moveBeforeRes] = await Promise.all([
    page.waitForResponse(
      (res) => res.url().includes(`/pages/${betaId}/move`) && res.request().method() === "POST"
    ),
    dragToTarget(
      page,
      alphaNode.getByTestId(`sidebar-page-link-${betaId}`),
      alphaNode.getByTestId(`page-drop-before-${childId}`)
    ),
  ]);
  expect(moveBeforeRes.ok()).toBe(true);

  // Refresh browser and verify tree state & order persist
  await page.reload();
  await page.getByTestId(`toggle-page-${alphaId}`).click();
  const reloadedAlphaNode = page.getByTestId(`tree-node-${alphaId}`);
  const nestedLinks = reloadedAlphaNode.locator('[data-testid^="sidebar-page-link-"]');
  await expect(nestedLinks).toHaveCount(3); // Alpha + Beta + Child One
  await expect(nestedLinks.nth(1)).toContainText("Beta");
  await expect(nestedLinks.nth(2)).toContainText("Child One");

  // 6. Favorite current page (Beta) and verify Favorites section
  await page.locator(`[data-page-id="${betaId}"]`).getByTestId("page-favorite-toggle").click();
  await expect(page.getByTestId("favorites-section")).toContainText("Beta");

  // 7. Archive Alpha (cascades to Beta and Child One) -> verify gone -> restore from Trash
  await page.getByTestId(`page-drop-inside-${alphaId}`).hover();
  await page.getByTestId(`page-menu-${alphaId}`).click();
  await page.getByTestId(`archive-page-${alphaId}`).click();

  await expect(page.getByTestId(`tree-node-${alphaId}`)).toHaveCount(0);

  await page.getByTestId("open-trash-button").click();
  await expect(page.getByTestId("trash-panel")).toBeVisible();
  await expect(page.getByTestId(`trash-item-${alphaId}`)).toBeVisible();

  await page.getByTestId(`trash-restore-${alphaId}`).click();
  await expect(page.getByTestId(`tree-node-${alphaId}`)).toBeVisible();
});
