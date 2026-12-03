# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: block-editor.spec.ts >> creates heading, bullet list, to-do, and image in block editor and persists across refresh
- Location: e2e/block-editor.spec.ts:27:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByTestId('block-image')
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByTestId('block-image') with timeout 5000ms
  - waiting for getByTestId('block-image')

```

```yaml
- complementary "Workspace sidebar":
  - button "📝 Editor Space"
  - button "Collapse sidebar"
  - navigation "Workspace navigation":
    - button "Search ⌘K"
    - link "Overview":
      - /url: /w/5f71056b-a365-4f57-a242-038dd48fb122
    - link "Templates":
      - /url: /w/5f71056b-a365-4f57-a242-038dd48fb122/templates
    - link "Members":
      - /url: /w/5f71056b-a365-4f57-a242-038dd48fb122/members
    - link "Settings":
      - /url: /w/5f71056b-a365-4f57-a242-038dd48fb122/settings
  - text: Recent
  - link "📄 Untitled":
    - /url: /w/5f71056b-a365-4f57-a242-038dd48fb122/0cd6e932-85c7-4e76-81bd-ef33e8f4ba1e
  - text: Pages
  - button "New database"
  - button "New page"
  - button "Expand page"
  - button "📄 Untitled"
  - button "Add child page to Untitled"
  - button "Actions for Untitled"
  - text: Drop here to move to root
  - status
  - button "Trash"
  - text: E
  - paragraph: editor-1796319476925-910@example.com
  - button "Sign out"
- banner:
  - text: 📝 Editor Space
  - button "Search ⌘K"
  - button "Keyboard shortcuts"
  - button "Notifications inbox"
  - button "Toggle theme"
- main:
  - navigation "Breadcrumbs":
    - link "Workspace":
      - /url: /w/5f71056b-a365-4f57-a242-038dd48fb122
    - text: Untitled
  - button "History"
  - button "Share"
  - button "Save as template"
  - button "Duplicate"
  - button "Favorite"
  - button "Move page to Trash"
  - button "Add icon"
  - button "Add cover"
  - textbox "Page title":
    - /placeholder: Untitled
    - text: Untitled
  - button "Undo" [disabled]
  - button "Redo" [disabled]
  - text: Add image E Connected Saved
  - textbox:
    - paragraph: Type '/' for commands, '@' to mention, or '[[' to link a page...
  - button "Comments (0)"
  - button "Updates (0)"
  - button "Remind me"
  - textbox "Add a comment... (use @ below to mention someone)"
  - button "Comment"
  - text: "Mention:"
  - button "@editor-1796319476925-910@example.com"
- alert: 📝Editor Space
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
  9  |   await page.getByTestId("email-input").fill(email);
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
> 64 |   await expect(page.getByTestId("block-image")).toBeVisible();
     |                                                 ^ Error: expect(locator).toBeVisible() failed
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