# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: block-editor.spec.ts >> creates heading, bullet list, to-do, and image in block editor and persists across refresh
- Location: e2e/block-editor.spec.ts:27:1

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: locator.fill: Test timeout of 30000ms exceeded.
Call log:
  - waiting for getByTestId('email-input')

```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - banner [ref=e2]:
    - navigation "Primary navigation" [ref=e3]:
      - link "PollPulse" [ref=e4] [cursor=pointer]:
        - /url: /
      - generic [ref=e9]:
        - link "Join with code" [ref=e10] [cursor=pointer]:
          - /url: /join
        - link "My polls" [ref=e15] [cursor=pointer]:
          - /url: /dashboard
        - 'button "Switch theme (current: system)" [ref=e22] [cursor=pointer]'
        - link "Sign in" [ref=e29] [cursor=pointer]:
          - /url: /sign-in
  - main [ref=e35]:
    - generic [ref=e36]:
      - generic [ref=e37]:
        - heading "Sign in to PollPulse" [level=1] [ref=e38]
        - paragraph [ref=e39]: Manage your polls or vote in login-required polls.
      - generic [ref=e40]:
        - generic [ref=e41]:
          - generic [ref=e42]: Email
          - textbox "Email" [ref=e43]:
            - /placeholder: you@example.com
        - generic [ref=e44]:
          - generic [ref=e45]: Display name (optional)
          - textbox "Display name (optional)" [ref=e46]:
            - /placeholder: Alex
        - button "Continue with Email" [ref=e47] [cursor=pointer]
  - contentinfo [ref=e48]:
    - generic [ref=e49]:
      - generic [ref=e50]: PollPulse — Real-time polling
      - generic [ref=e51]:
        - link "Create" [ref=e52] [cursor=pointer]:
          - /url: /
        - link "Join" [ref=e53] [cursor=pointer]:
          - /url: /join
        - link "API Docs" [ref=e54] [cursor=pointer]:
          - /url: /docs
  - alert [ref=e55]
```

# Test source

```ts
  1  | import { expect, test, type Page } from "@playwright/test";
  2  | 
  3  | // Minimal 1x1 transparent PNG
  4  | const TINY_PNG_BASE64 =
  5  |   "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
  6  | 
  7  | async function signUpAndCreatePage(page: Page, email: string) {
  8  |   await page.goto("/sign-in");
> 9  |   await page.getByTestId("email-input").fill(email);
     |                                         ^ Error: locator.fill: Test timeout of 30000ms exceeded.
  10 |   await page.getByRole("button", { name: "Continue with Email" }).click();
  11 |   await expect(page.getByTestId("magic-link-sent")).toBeVisible();
  12 | 
  13 |   const res = await page.request.get(`/api/dev/magic-link?email=${encodeURIComponent(email)}`);
  14 |   expect(res.ok()).toBe(true);
  15 |   const { url } = (await res.json()) as { url: string };
  16 |   await page.goto(url);
  17 | 
  18 |   await expect(page).toHaveURL(/\/onboarding$/);
  19 |   await page.getByTestId("workspace-name-input").fill("Editor Space");
  20 |   await page.getByTestId("create-workspace-submit").click();
  21 |   await expect(page).toHaveURL(/\/w\/[0-9a-f-]+$/);
  22 | 
  23 |   await page.getByTestId("create-root-page").click();
  24 |   await expect(page).toHaveURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);
  25 | }
  26 | 
  27 | test("creates heading, bullet list, to-do, and image in block editor and persists across refresh", async ({
  28 |   page,
  29 | }) => {
  30 |   const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  31 |   await signUpAndCreatePage(page, `editor-${suffix}@example.com`);
  32 | 
  33 |   const editorContent = page.getByTestId("block-editor-content");
  34 |   await editorContent.click();
  35 | 
  36 |   // 1. Heading via '# ' markdown shortcut
  37 |   await page.keyboard.type("# Project Plan");
  38 |   await page.keyboard.press("Enter");
  39 | 
  40 |   // 2. Bulleted list via '- ' markdown shortcut, then exit list
  41 |   await page.keyboard.type("- First bullet");
  42 |   await page.keyboard.press("Enter");
  43 |   await page.keyboard.press("Enter");
  44 | 
  45 |   // 3. To-do item via '[] ' markdown shortcut and toggle via Cmd/Ctrl+Enter
  46 |   await page.keyboard.type("[] Ship M4");
  47 |   await page.keyboard.press(process.platform === "darwin" ? "Meta+Enter" : "Control+Enter");
  48 |   await page.keyboard.press("Enter");
  49 |   await page.keyboard.press("Enter");
  50 | 
  51 |   // 4. Upload image into editor
  52 |   const fileBuffer = Buffer.from(TINY_PNG_BASE64, "base64");
  53 |   const [uploadRes] = await Promise.all([
  54 |     page.waitForResponse(
  55 |       (res) => res.url().includes("/assets") && res.request().method() === "POST"
  56 |     ),
  57 |     page.getByTestId("editor-image-upload-input").setInputFiles({
  58 |       name: "pixel.png",
  59 |       mimeType: "image/png",
  60 |       buffer: fileBuffer,
  61 |     }),
  62 |   ]);
  63 |   expect(uploadRes.ok()).toBe(true);
  64 |   await expect(page.getByTestId("block-image")).toBeVisible();
  65 | 
  66 |   // Wait for debounced 800ms auto-save to persist to blocks table
  67 |   await expect(page.getByTestId("editor-save-status")).toHaveText("Saved", { timeout: 10000 });
  68 | 
  69 |   // Refresh page and verify all blocks survive
  70 |   await page.reload();
  71 | 
  72 |   const reloadedEditor = page.getByTestId("block-editor-content");
  73 |   await expect(reloadedEditor.locator("h1", { hasText: "Project Plan" })).toBeVisible();
  74 |   await expect(
  75 |     reloadedEditor.locator("ul:not([data-type='taskList']) li", { hasText: "First bullet" })
  76 |   ).toBeVisible();
  77 |   await expect(
  78 |     reloadedEditor.locator("li[data-checked='true']", { hasText: "Ship M4" })
  79 |   ).toBeVisible();
  80 |   await expect(page.getByTestId("block-image").locator("img")).toBeVisible();
  81 | });
  82 | 
```