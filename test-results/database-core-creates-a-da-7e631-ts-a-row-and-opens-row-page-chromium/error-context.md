# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: database-core.spec.ts >> creates a database, adds typed properties, edits a row, and opens row page
- Location: e2e/database-core.spec.ts:20:1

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
        - strong [ref=e11]: db-1796355635389-2109@example.com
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
  15 |   await page.getByTestId("workspace-name-input").fill("DB Space");
  16 |   await page.getByTestId("create-workspace-submit").click();
  17 |   await expect(page).toHaveURL(/\/w\/[0-9a-f-]+$/);
  18 | }
  19 | 
  20 | test("creates a database, adds typed properties, edits a row, and opens row page", async ({
  21 |   page,
  22 | }) => {
  23 |   const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  24 |   await signUpAndCreateWorkspace(page, `db-${suffix}@example.com`);
  25 | 
  26 |   // 1. Create a full-page database from the sidebar
  27 |   await page.getByTestId("create-root-database").click();
  28 |   await expect(page).toHaveURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);
  29 |   await expect(page.getByTestId("database-title")).toHaveText("Untitled Database");
  30 | 
  31 |   // 2. Add properties of multiple types
  32 |   const propertiesToAdd = [
  33 |     { name: "Notes", type: "text" },
  34 |     { name: "Estimate", type: "number" },
  35 |     { name: "Status", type: "select" },
  36 |     { name: "Done", type: "checkbox" },
  37 |     { name: "Due", type: "date" },
  38 |     { name: "Website", type: "url" },
  39 |     { name: "Contact", type: "email" },
  40 |   ] as const;
  41 | 
  42 |   for (const prop of propertiesToAdd) {
  43 |     await page.getByTestId("database-add-property-button").click();
  44 |     await page.getByTestId("new-property-name-input").fill(prop.name);
  45 |     await page.getByTestId("new-property-type-select").selectOption(prop.type);
  46 |     await page.getByTestId("new-property-submit").click();
  47 |     await expect(page.getByTestId(`property-pill-${prop.name}`)).toBeVisible();
  48 |   }
  49 | 
  50 |   // 3. Create a row and open it as a full page
  51 |   await page.getByTestId("database-add-row").click();
  52 |   const rowOpenLink = page.locator('[data-testid^="open-row-"]').first();
  53 |   await expect(rowOpenLink).toBeVisible();
  54 |   await rowOpenLink.click();
  55 | 
  56 |   // 4. Verify RowPropertiesPanel at top + BlockEditor below
  57 |   await expect(page.getByTestId("row-properties-panel")).toBeVisible();
  58 |   await expect(page.getByTestId("block-editor-content")).toBeVisible();
  59 | 
  60 |   await page.getByTestId("page-title-input").fill("Launch M6");
  61 |   await expect(page.getByTestId("page-save-status")).toHaveText("Saved");
  62 | 
  63 |   const editorBody = page.getByTestId("block-editor-content");
  64 |   await editorBody.click();
  65 |   await page.keyboard.type("Row notes body");
  66 |   await expect(page.getByTestId("editor-save-status")).toHaveText("Saved", { timeout: 10000 });
  67 | 
  68 |   // Reload and verify persistence
  69 |   await page.reload();
  70 |   await expect(page.getByTestId("row-properties-panel")).toBeVisible();
  71 |   await expect(page.getByTestId("page-title-input")).toHaveValue("Launch M6");
  72 |   await expect(page.getByTestId("block-editor-content")).toContainText("Row notes body");
  73 | });
  74 | 
```