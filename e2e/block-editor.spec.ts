import { expect, test, type Page } from "@playwright/test";

// Minimal 1x1 transparent PNG
const TINY_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

async function signUpAndCreatePage(page: Page, email: string) {
  await page.goto("/sign-in");
  await page.getByTestId("email-input").fill(email);
  await page.getByRole("button", { name: "Continue with Email" }).click();
  await expect(page.getByTestId("magic-link-sent")).toBeVisible();

  const res = await page.request.get(`/api/dev/magic-link?email=${encodeURIComponent(email)}`);
  expect(res.ok()).toBe(true);
  const { url } = (await res.json()) as { url: string };
  await page.goto(url);

  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByTestId("workspace-name-input").fill("Editor Space");
  await page.getByTestId("create-workspace-submit").click();
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]+$/);

  await page.getByTestId("create-root-page").click();
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);
}

test("creates heading, bullet list, to-do, and image in block editor and persists across refresh", async ({
  page,
}) => {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  await signUpAndCreatePage(page, `editor-${suffix}@example.com`);

  await expect(page.getByTestId("collab-connection-status")).toHaveText("Connected", {
    timeout: 10000,
  });
  const editorContent = page.getByTestId("block-editor-content");
  await editorContent.click();

  // 1. Heading via '# ' markdown shortcut
  await page.keyboard.type("# Project Plan");
  await page.keyboard.press("Enter");

  // 2. Bulleted list via '- ' markdown shortcut, then exit list
  await page.keyboard.type("- First bullet");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");

  // 3. To-do item via '[] ' markdown shortcut and toggle via Cmd/Ctrl+Enter
  await page.keyboard.type("[] Ship M4");
  await page.keyboard.press(process.platform === "darwin" ? "Meta+Enter" : "Control+Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");

  // 4. Upload image into editor
  const fileBuffer = Buffer.from(TINY_PNG_BASE64, "base64");
  const [uploadRes] = await Promise.all([
    page.waitForResponse(
      (res) => res.url().includes("/assets") && res.request().method() === "POST"
    ),
    page.getByTestId("editor-image-upload-input").setInputFiles({
      name: "pixel.png",
      mimeType: "image/png",
      buffer: fileBuffer,
    }),
  ]);
  expect(uploadRes.ok()).toBe(true);
  await expect(page.getByTestId("block-image")).toBeVisible();

  // Wait for debounced 800ms auto-save to persist to blocks table
  await expect(page.getByTestId("editor-save-status")).toHaveText("Saved", { timeout: 10000 });

  // Refresh page and verify all blocks survive
  await page.reload();

  const reloadedEditor = page.getByTestId("block-editor-content");
  await expect(reloadedEditor.locator("h1", { hasText: "Project Plan" })).toBeVisible();
  await expect(
    reloadedEditor.locator("ul:not([data-type='taskList']) li", { hasText: "First bullet" })
  ).toBeVisible();
  await expect(
    reloadedEditor.locator("li[data-checked='true']", { hasText: "Ship M4" })
  ).toBeVisible();
  await expect(page.getByTestId("block-image").locator("img")).toBeVisible();
});
