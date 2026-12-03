# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: slash-and-palette.spec.ts >> slash insert, @ mention, [[ page link backlink, Cmd+K navigation, and Cmd+/ cheat sheet
- Location: e2e/slash-and-palette.spec.ts:25:1

# Error details

```
Error: expect(page).toHaveURL(expected) failed

Expected pattern: /\/w\/[0-9a-f-]+$/
Received string:  "http://localhost:3100/onboarding"
Timeout: 5000ms

Call log:
  - Expect "toHaveURL" with timeout 5000ms
    14 × locator resolved to <html lang="en" class="geist_a71539c9-module__T19VSG__variable geist_mono_8d43a2aa-module__8Li5zG__variable h-full antialiased light">…</html>
       - unexpected value "http://localhost:3100/onboarding"

```

```yaml
- heading "Welcome, slash-1796319436149-7748@example.com!" [level=3]
- paragraph: Create your personal workspace to get started.
- text: Icon
- radiogroup "Workspace icon":
  - radio "Select icon 📝" [checked]: 📝
  - radio "Select icon 🚀": 🚀
  - radio "Select icon 📚": 📚
  - radio "Select icon 🧠": 🧠
  - radio "Select icon ⚡": ⚡
  - radio "Select icon 🌿": 🌿
  - radio "Select icon 🏢": 🏢
  - radio "Select icon ✨": ✨
- text: Workspace name
- textbox "Workspace name":
  - /placeholder: Personal Workspace
  - text: Palette Space
- button "Create Workspace"
- alert
```

# Test source

```ts
  1  | import { expect, test, type Page } from "@playwright/test";
  2  | 
  3  | async function signUpAndCreateWorkspace(page: Page, email: string) {
  4  |   await page.goto("/sign-in");
  5  |   await page.getByTestId("email-input").fill(email);
  6  |   await page.getByRole("button", { name: "Continue with Email" }).click();
  7  |   await expect(page.getByTestId("magic-link-sent")).toBeVisible();
  8  | 
  9  |   const res = await page.request.get(`/api/dev/magic-link?email=${encodeURIComponent(email)}`);
  10 |   expect(res.ok()).toBe(true);
  11 |   const { url } = (await res.json()) as { url: string };
  12 |   await page.goto(url);
  13 | 
  14 |   await expect(page).toHaveURL(/\/onboarding$/);
  15 |   await page.getByTestId("workspace-name-input").fill("Palette Space");
  16 |   await page.getByTestId("create-workspace-submit").click();
> 17 |   await expect(page).toHaveURL(/\/w\/[0-9a-f-]+$/);
     |                      ^ Error: expect(page).toHaveURL(expected) failed
  18 | }
  19 | 
  20 | function extractPageId(url: string): string {
  21 |   const parts = url.split("/");
  22 |   return parts[parts.length - 1] ?? "";
  23 | }
  24 | 
  25 | test("slash insert, @ mention, [[ page link backlink, Cmd+K navigation, and Cmd+/ cheat sheet", async ({
  26 |   page,
  27 | }) => {
  28 |   const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  29 |   await signUpAndCreateWorkspace(page, `slash-${suffix}@example.com`);
  30 | 
  31 |   // 1. Create Target Page
  32 |   await page.getByTestId("create-root-page").click();
  33 |   await expect(page).toHaveURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);
  34 |   const targetId = extractPageId(page.url());
  35 |   const targetEditor = page.locator(`[data-page-id="${targetId}"]`);
  36 |   await targetEditor.getByTestId("page-title-input").fill("Target Page");
  37 |   await expect(targetEditor.getByTestId("page-save-status")).toHaveText("Saved");
  38 | 
  39 |   // 2. Create Notes Page
  40 |   await page.getByTestId("create-root-page").click();
  41 |   await expect(page).not.toHaveURL(new RegExp(`${targetId}$`));
  42 |   const notesId = extractPageId(page.url());
  43 |   const notesEditor = page.locator(`[data-page-id="${notesId}"]`);
  44 |   await notesEditor.getByTestId("page-title-input").fill("Notes Page");
  45 |   await expect(notesEditor.getByTestId("page-save-status")).toHaveText("Saved");
  46 | 
  47 |   // 3. Slash menu insert: /head -> Enter -> type heading text directly (focus stays in editor)
  48 |   const editorBody = notesEditor.getByTestId("block-editor-content");
  49 |   await editorBody.click();
  50 |   await page.keyboard.type("/head");
  51 |   await expect(page.getByTestId("slash-menu")).toBeVisible();
  52 |   await page.keyboard.press("Enter");
  53 |   await page.keyboard.type("Slash Heading");
  54 |   await expect(editorBody.locator("h1", { hasText: "Slash Heading" })).toBeVisible();
  55 | 
  56 |   // 4. @ mention trigger (Today date mention)
  57 |   await page.keyboard.press("Enter");
  58 |   await page.keyboard.type("Due @Today");
  59 |   await expect(page.getByTestId("mention-menu")).toBeVisible();
  60 |   await page.keyboard.press("Enter");
  61 |   await expect(editorBody.locator('[data-testid^="mention-date-"]')).toBeVisible();
  62 | 
  63 |   // 5. [[ page link trigger -> links to Target Page
  64 |   await page.keyboard.press("Enter");
  65 |   await page.keyboard.type("See [[Target Page");
  66 |   await expect(page.getByTestId("pagelink-menu")).toBeVisible();
  67 |   await page.keyboard.press("Enter");
  68 |   await expect(editorBody.getByTestId(`page-link-${targetId}`)).toBeVisible();
  69 | 
  70 |   // Wait for block content auto-save (including Hocuspocus debounce derivation)
  71 |   await expect(notesEditor.getByTestId("editor-save-status")).toHaveText("Saved", {
  72 |     timeout: 10000,
  73 |   });
  74 |   await page.waitForTimeout(500);
  75 | 
  76 |   // 6. Command palette (Cmd/Ctrl+K) jump to Target Page and verify backlink
  77 |   const mod = process.platform === "darwin" ? "Meta" : "Control";
  78 |   await page.keyboard.press(`${mod}+k`);
  79 |   await expect(page.getByTestId("command-palette")).toBeVisible();
  80 |   await page.getByTestId("command-palette-input").fill("Target Page");
  81 |   await expect(page.getByTestId(`command-palette-item-page-${targetId}`)).toBeVisible();
  82 |   await page.getByTestId(`command-palette-item-page-${targetId}`).click();
  83 | 
  84 |   await expect(page).toHaveURL(new RegExp(`${targetId}$`));
  85 |   const reloadedTarget = page.locator(`[data-page-id="${targetId}"]`);
  86 |   await expect(reloadedTarget.getByTestId("page-backlinks")).toBeVisible();
  87 |   await expect(reloadedTarget.getByTestId(`backlink-${notesId}`)).toContainText("Notes Page");
  88 | 
  89 |   // 7. Keyboard shortcut cheat sheet dialog (Cmd/Ctrl+/)
  90 |   await page.keyboard.press(`${mod}+/`);
  91 |   await expect(page.getByTestId("shortcut-cheatsheet-dialog")).toBeVisible();
  92 |   await page.keyboard.press("Escape");
  93 |   await expect(page.getByTestId("shortcut-cheatsheet-dialog")).toHaveCount(0);
  94 | });
  95 | 
```