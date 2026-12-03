# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: slash-and-palette.spec.ts >> slash insert, @ mention, [[ page link backlink, Cmd+K navigation, and Cmd+/ cheat sheet
- Location: e2e/slash-and-palette.spec.ts:25:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: locator('[data-page-id="1ee3f9a6-92be-49c1-8f0b-b57c880f66a9"]').getByTestId('page-backlinks')
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" locator('[data-page-id="1ee3f9a6-92be-49c1-8f0b-b57c880f66a9"]').getByTestId('page-backlinks') with timeout 5000ms
  - waiting for locator('[data-page-id="1ee3f9a6-92be-49c1-8f0b-b57c880f66a9"]').getByTestId('page-backlinks')

```

```yaml
- complementary "Workspace sidebar":
  - button "📝 Palette Space"
  - button "Collapse sidebar"
  - navigation "Workspace navigation":
    - button "Search ⌘K"
    - link "Overview":
      - /url: /w/b471ecac-f89f-43d2-9b98-1eace0209912
    - link "Templates":
      - /url: /w/b471ecac-f89f-43d2-9b98-1eace0209912/templates
    - link "Members":
      - /url: /w/b471ecac-f89f-43d2-9b98-1eace0209912/members
    - link "Settings":
      - /url: /w/b471ecac-f89f-43d2-9b98-1eace0209912/settings
  - text: Recent
  - link "📄 Notes Page":
    - /url: /w/b471ecac-f89f-43d2-9b98-1eace0209912/ecc43f0c-f425-4027-a86a-0fc0fb6773b3
  - link "📄 Target Page":
    - /url: /w/b471ecac-f89f-43d2-9b98-1eace0209912/1ee3f9a6-92be-49c1-8f0b-b57c880f66a9
  - text: Pages
  - button "New database"
  - button "New page"
  - button "Expand page"
  - button "📄 Target Page"
  - button "Add child page to Target Page"
  - button "Actions for Target Page"
  - button "Expand page"
  - button "📄 Notes Page"
  - button "Add child page to Notes Page"
  - button "Actions for Notes Page"
  - text: Drop here to move to root
  - status
  - button "Trash"
  - text: S
  - paragraph: slash-1796316370478-8951@example.com
  - button "Sign out"
- banner:
  - text: 📝 Palette Space
  - button "Search ⌘K"
  - button "Keyboard shortcuts"
  - button "Toggle theme"
- main:
  - navigation "Breadcrumbs":
    - link "Workspace":
      - /url: /w/b471ecac-f89f-43d2-9b98-1eace0209912
    - text: Target Page
  - text: Saved
  - button "Share"
  - button "Save as template"
  - button "Duplicate"
  - button "Favorite"
  - button "Move page to Trash"
  - button "Add icon"
  - button "Add cover"
  - textbox "Page title":
    - /placeholder: Untitled
    - text: Target Page
  - button "Undo" [disabled]
  - button "Redo" [disabled]
  - text: Add image S Connected Saved
  - textbox:
    - paragraph: Type '/' for commands, '@' to mention, or '[[' to link a page...
- alert: 📝Palette Space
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
  17 |   await expect(page).toHaveURL(/\/w\/[0-9a-f-]+$/);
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
  70 |   // Wait for block content auto-save
  71 |   await expect(notesEditor.getByTestId("editor-save-status")).toHaveText("Saved", {
  72 |     timeout: 10000,
  73 |   });
  74 | 
  75 |   // 6. Command palette (Cmd/Ctrl+K) jump to Target Page and verify backlink
  76 |   const mod = process.platform === "darwin" ? "Meta" : "Control";
  77 |   await page.keyboard.press(`${mod}+k`);
  78 |   await expect(page.getByTestId("command-palette")).toBeVisible();
  79 |   await page.getByTestId("command-palette-input").fill("Target Page");
  80 |   await expect(page.getByTestId(`command-palette-item-page-${targetId}`)).toBeVisible();
  81 |   await page.getByTestId(`command-palette-item-page-${targetId}`).click();
  82 | 
  83 |   await expect(page).toHaveURL(new RegExp(`${targetId}$`));
  84 |   const reloadedTarget = page.locator(`[data-page-id="${targetId}"]`);
> 85 |   await expect(reloadedTarget.getByTestId("page-backlinks")).toBeVisible();
     |                                                              ^ Error: expect(locator).toBeVisible() failed
  86 |   await expect(reloadedTarget.getByTestId(`backlink-${notesId}`)).toContainText("Notes Page");
  87 | 
  88 |   // 7. Keyboard shortcut cheat sheet dialog (Cmd/Ctrl+/)
  89 |   await page.keyboard.press(`${mod}+/`);
  90 |   await expect(page.getByTestId("shortcut-cheatsheet-dialog")).toBeVisible();
  91 |   await page.keyboard.press("Escape");
  92 |   await expect(page.getByTestId("shortcut-cheatsheet-dialog")).toHaveCount(0);
  93 | });
  94 | 
```