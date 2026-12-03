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
  await page.getByTestId("workspace-name-input").fill("Palette Space");
  await page.getByTestId("create-workspace-submit").click();
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]+$/);
}

function extractPageId(url: string): string {
  const parts = url.split("/");
  return parts[parts.length - 1] ?? "";
}

test("slash insert, @ mention, [[ page link backlink, Cmd+K navigation, and Cmd+/ cheat sheet", async ({
  page,
}) => {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  await signUpAndCreateWorkspace(page, `slash-${suffix}@example.com`);

  // 1. Create Target Page
  await page.getByTestId("create-root-page").click();
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);
  const targetId = extractPageId(page.url());
  const targetEditor = page.locator(`[data-page-id="${targetId}"]`);
  await targetEditor.getByTestId("page-title-input").fill("Target Page");
  await expect(targetEditor.getByTestId("page-save-status")).toHaveText("Saved");

  // 2. Create Notes Page
  await page.getByTestId("create-root-page").click();
  await expect(page).not.toHaveURL(new RegExp(`${targetId}$`));
  const notesId = extractPageId(page.url());
  const notesEditor = page.locator(`[data-page-id="${notesId}"]`);
  await notesEditor.getByTestId("page-title-input").fill("Notes Page");
  await expect(notesEditor.getByTestId("page-save-status")).toHaveText("Saved");

  // 3. Slash menu insert: /head -> Enter -> type heading text directly (focus stays in editor)
  const editorBody = notesEditor.getByTestId("block-editor-content");
  await editorBody.click();
  await page.keyboard.type("/head");
  await expect(page.getByTestId("slash-menu")).toBeVisible();
  await page.keyboard.press("Enter");
  await page.keyboard.type("Slash Heading");
  await expect(editorBody.locator("h1", { hasText: "Slash Heading" })).toBeVisible();

  // 4. @ mention trigger (Today date mention)
  await page.keyboard.press("Enter");
  await page.keyboard.type("Due @Today");
  await expect(page.getByTestId("mention-menu")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(editorBody.locator('[data-testid^="mention-date-"]')).toBeVisible();

  // 5. [[ page link trigger -> links to Target Page
  await page.keyboard.press("Enter");
  await page.keyboard.type("See [[Target Page");
  await expect(page.getByTestId("pagelink-menu")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(editorBody.getByTestId(`page-link-${targetId}`)).toBeVisible();

  // Wait for block content auto-save (including Hocuspocus debounce derivation)
  await expect(notesEditor.getByTestId("editor-save-status")).toHaveText("Saved", {
    timeout: 10000,
  });
  await page.waitForTimeout(500);

  // 6. Command palette (Cmd/Ctrl+K) jump to Target Page and verify backlink
  const mod = process.platform === "darwin" ? "Meta" : "Control";
  await page.keyboard.press(`${mod}+k`);
  await expect(page.getByTestId("command-palette")).toBeVisible();
  await page.getByTestId("command-palette-input").fill("Target Page");
  await expect(page.getByTestId(`command-palette-item-page-${targetId}`)).toBeVisible();
  await page.getByTestId(`command-palette-item-page-${targetId}`).click();

  await expect(page).toHaveURL(new RegExp(`${targetId}$`));
  const reloadedTarget = page.locator(`[data-page-id="${targetId}"]`);
  await expect(reloadedTarget.getByTestId("page-backlinks")).toBeVisible();
  await expect(reloadedTarget.getByTestId(`backlink-${notesId}`)).toContainText("Notes Page");

  // 7. Keyboard shortcut cheat sheet dialog (Cmd/Ctrl+/)
  await page.keyboard.press(`${mod}+/`);
  await expect(page.getByTestId("shortcut-cheatsheet-dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("shortcut-cheatsheet-dialog")).toHaveCount(0);
});
