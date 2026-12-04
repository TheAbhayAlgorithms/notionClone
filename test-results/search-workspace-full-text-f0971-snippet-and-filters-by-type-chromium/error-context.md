# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: search.spec.ts >> workspace full-text search finds page body, shows breadcrumb and snippet, and filters by type
- Location: e2e/search.spec.ts:20:1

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
        - strong [ref=e11]: search-1796355638257-9058@example.com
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
  15 |   await page.getByTestId("workspace-name-input").fill("Search Space");
  16 |   await page.getByTestId("create-workspace-submit").click();
  17 |   await expect(page).toHaveURL(/\/w\/[0-9a-f-]+$/);
  18 | }
  19 | 
  20 | test("workspace full-text search finds page body, shows breadcrumb and snippet, and filters by type", async ({
  21 |   page,
  22 | }) => {
  23 |   const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  24 |   await signUpAndCreateWorkspace(page, `search-${suffix}@example.com`);
  25 | 
  26 |   // 1. Create parent page "Engineering" and child page "Architecture Spec"
  27 |   await page.getByTestId("create-root-page").click();
  28 |   await expect(page).toHaveURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);
  29 |   await page.getByRole("textbox", { name: "Page title" }).fill("Engineering");
  30 |   await expect(page.getByTestId("page-save-status").first()).toHaveText("Saved", { timeout: 6000 });
  31 | 
  32 |   const parentUrl = page.url();
  33 |   const parentId = parentUrl.split("/").pop()!;
  34 |   const parentItem = page.getByTestId(`tree-node-${parentId}`);
  35 |   await expect(parentItem).toContainText("Engineering");
  36 |   await parentItem.hover();
  37 |   await page.getByTestId(`add-child-page-${parentId}`).click();
  38 |   await expect(page).not.toHaveURL(parentUrl);
  39 | 
  40 |   await expect(page.getByRole("textbox", { name: "Page title" })).toHaveValue("Untitled");
  41 |   await page.getByRole("textbox", { name: "Page title" }).fill("Architecture Spec");
  42 |   await page.getByRole("textbox", { name: "Page title" }).blur();
  43 | 
  44 |   const editor = page.getByTestId("block-editor").locator(".ProseMirror").first();
  45 |   await editor.click();
  46 |   await editor.type("Contains quantumflux capacitor notes");
  47 |   await expect(page.getByTestId("page-save-status").first()).toHaveText("Saved", { timeout: 6000 });
  48 | 
  49 |   // 2. Create a database "Sprint Tasks"
  50 |   await page.getByTestId("create-root-database").click();
  51 |   await expect(page.getByTestId("database-table-view")).toBeVisible();
  52 | 
  53 |   // 3. Open Search via Sidebar Search button
  54 |   await page.getByTestId("sidebar-search-button").click();
  55 |   await expect(page.getByTestId("command-palette")).toBeVisible();
  56 | 
  57 |   // Search by body text -> finds "Architecture Spec" with breadcrumb "Engineering"
  58 |   await page.getByTestId("command-palette-input").fill("quantumflux");
  59 |   const hitBtn = page.locator('[data-testid^="command-palette-item-page-"]').first();
  60 |   await expect(hitBtn).toContainText("Architecture Spec");
  61 |   await expect(hitBtn).toContainText("Engineering");
  62 | 
  63 |   // Click result -> navigates and records recent search
  64 |   await hitBtn.click();
  65 |   await expect(page.getByRole("textbox", { name: "Page title" })).toHaveValue("Architecture Spec");
  66 | 
  67 |   // 4. Re-open Search and verify recent search appears
  68 |   await page.getByTestId("sidebar-search-button").click();
  69 |   await expect(page.getByTestId("command-palette")).toContainText("quantumflux");
  70 | 
  71 |   // 5. Filter by Type = Databases
  72 |   await page.getByTestId("search-filters-toggle").click();
  73 |   await page.getByTestId("search-filter-type").selectOption("database");
  74 |   await page.getByTestId("command-palette-input").fill("Untitled");
  75 |   await expect(page.locator('[data-testid^="command-palette-item-page-"]').first()).toBeVisible();
  76 | });
  77 | 
```