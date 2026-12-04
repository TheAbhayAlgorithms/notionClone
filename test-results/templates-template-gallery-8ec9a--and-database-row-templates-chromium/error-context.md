# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: templates.spec.ts >> template gallery, page template save/duplicate, and database row templates
- Location: e2e/templates.spec.ts:20:1

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: true
Received: false
```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - generic [ref=e3]:
    - generic [ref=e4]:
      - heading "Check your email" [level=3] [ref=e9]
      - paragraph [ref=e10]:
        - text: We sent a magic link to
        - strong [ref=e11]: templates-1796355640269-3507@example.com
        - text: . Click the link to sign in.
    - button "Use a different email" [ref=e13] [cursor=pointer]
  - button "Open Next.js Dev Tools" [ref=e19] [cursor=pointer]
  - alert [ref=e23]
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
> 10 |   expect(res.ok()).toBe(true);
     |                    ^ Error: expect(received).toBe(expected) // Object.is equality
  11 |   const { url } = (await res.json()) as { url: string };
  12 |   await page.goto(url);
  13 | 
  14 |   await expect(page).toHaveURL(/\/onboarding$/);
  15 |   await page.getByTestId("workspace-name-input").fill("Templates Space");
  16 |   await page.getByTestId("create-workspace-submit").click();
  17 |   await expect(page).toHaveURL(/\/w\/[0-9a-f-]+$/);
  18 | }
  19 | 
  20 | test("template gallery, page template save/duplicate, and database row templates", async ({
  21 |   page,
  22 | }) => {
  23 |   const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  24 |   await signUpAndCreateWorkspace(page, `templates-${suffix}@example.com`);
  25 | 
  26 |   const today = new Date().toISOString().slice(0, 10);
  27 | 
  28 |   // 1. Open Template Gallery and instantiate "Meeting notes" starter
  29 |   await page.getByRole("link", { name: "Templates" }).click();
  30 |   await expect(page.getByTestId("template-gallery-page")).toBeVisible();
  31 |   await page.getByTestId("use-starter-starter-meeting-notes").click();
  32 | 
  33 |   await expect(page).toHaveURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);
  34 |   await expect(page.getByTestId("page-title-input")).toHaveValue("Meeting notes");
  35 |   await expect(page.getByTestId("block-editor")).toContainText(today);
  36 | 
  37 |   // 2. Save page as template and duplicate it
  38 |   await page.getByTestId("save-as-template-button").click();
  39 |   await expect(page.getByTestId("save-as-template-button")).toContainText("Template saved");
  40 | 
  41 |   const originalUrl = page.url();
  42 |   await page.getByTestId("duplicate-page-button").click();
  43 |   await expect(page).not.toHaveURL(originalUrl);
  44 |   await expect(page.getByRole("textbox", { name: "Page title" })).toHaveValue(
  45 |     "Meeting notes (Copy)"
  46 |   );
  47 | 
  48 |   // 3. Create a database and add a default row template with {{today}}
  49 |   await page.getByTestId("create-root-database").click();
  50 |   await expect(page.getByTestId("database-table-view")).toBeVisible();
  51 | 
  52 |   await page.getByTestId("database-templates-dropdown").click();
  53 |   await expect(page.getByTestId("database-templates-popover")).toBeVisible();
  54 |   await page.getByTestId("db-template-name-input").fill("Standup {{today}}");
  55 |   await page.getByTestId("db-template-create-submit").click();
  56 | 
  57 |   const tplItem = page.locator('[data-testid^="db-template-item-"]').first();
  58 |   await expect(tplItem).toBeVisible();
  59 |   const defaultBtn = tplItem.locator('[data-testid^="db-template-default-"]');
  60 |   await defaultBtn.click();
  61 |   await expect(defaultBtn.locator("svg")).toHaveClass(/fill-amber-400/);
  62 |   await page.getByTestId("database-templates-dropdown").click();
  63 | 
  64 |   // Click primary "New" button -> instantiates default row template with resolved {{today}}
  65 |   await page.getByTestId("database-new-row-primary").click();
  66 |   const createdRow = page.locator('[data-testid^="table-row-"]').first();
  67 |   await expect(createdRow).toBeVisible();
  68 |   await expect(createdRow.locator('input[type="text"], input:not([type])').first()).toHaveValue(
  69 |     `Standup ${today}`
  70 |   );
  71 | });
  72 | 
```