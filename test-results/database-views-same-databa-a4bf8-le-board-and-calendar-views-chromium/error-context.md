# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: database-views.spec.ts >> same database dataset renders across table, board, and calendar views
- Location: e2e/database-views.spec.ts:20:1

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
        - strong [ref=e11]: views-1796355637116-9723@example.com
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
  15 |   await page.getByTestId("workspace-name-input").fill("Views Space");
  16 |   await page.getByTestId("create-workspace-submit").click();
  17 |   await expect(page).toHaveURL(/\/w\/[0-9a-f-]+$/);
  18 | }
  19 | 
  20 | test("same database dataset renders across table, board, and calendar views", async ({ page }) => {
  21 |   const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  22 |   await signUpAndCreateWorkspace(page, `views-${suffix}@example.com`);
  23 | 
  24 |   // 1. Create a database from the sidebar
  25 |   await page.getByTestId("create-root-database").click();
  26 |   await expect(page).toHaveURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);
  27 |   await expect(page.getByTestId("database-table-view")).toBeVisible();
  28 | 
  29 |   // 2. Add Status (select) and Due (date) properties
  30 |   await page.getByTestId("database-add-property-button").click();
  31 |   await page.getByTestId("new-property-name-input").fill("Status");
  32 |   await page.getByTestId("new-property-type-select").selectOption("select");
  33 |   await page.getByTestId("new-property-submit").click();
  34 |   await expect(page.getByTestId("property-pill-Status")).toBeVisible();
  35 | 
  36 |   await page.getByTestId("database-add-property-button").click();
  37 |   await page.getByTestId("new-property-name-input").fill("Due");
  38 |   await page.getByTestId("new-property-type-select").selectOption("date");
  39 |   await page.getByTestId("new-property-submit").click();
  40 |   await expect(page.getByTestId("property-pill-Due")).toBeVisible();
  41 | 
  42 |   // 3. Add a row in Table view and set Title, Status ("Todo"), and Due (today)
  43 |   await page.getByTestId("database-add-row").click();
  44 |   const rowEl = page.locator('[data-testid^="table-row-"]').first();
  45 |   await expect(rowEl).toBeVisible();
  46 |   const rowTestId = (await rowEl.getAttribute("data-testid")) ?? "";
  47 |   const rowId = rowTestId.replace("table-row-", "");
  48 | 
  49 |   // Edit Title cell (first input in row)
  50 |   const titleInput = rowEl.locator("input[type='text']").first();
  51 |   await titleInput.fill("Ship M7 Views");
  52 |   await titleInput.press("Enter");
  53 | 
  54 |   // Create & select "Todo" option
  55 |   await rowEl.locator('[data-testid^="prop-select-trigger-"]').click();
  56 |   await rowEl.locator('[data-testid^="prop-select-create-"]').fill("Todo");
  57 |   await rowEl.locator('[data-testid^="prop-select-create-"]').press("Enter");
  58 | 
  59 |   // Set Due date to today
  60 |   const todayIso = new Date().toISOString().slice(0, 10);
  61 |   await rowEl.locator('input[type="date"]').fill(todayIso);
  62 | 
  63 |   // 4. Add Board view and verify "Ship M7 Views" appears in the Todo column + No value column exists
  64 |   await page.getByTestId("add-view-button").click();
  65 |   await page.getByTestId("add-view-type-board").click();
  66 |   await expect(page.getByTestId("database-board-view")).toBeVisible();
  67 |   await expect(page.getByTestId(`board-card-${rowId}`)).toContainText("Ship M7 Views");
  68 |   await expect(page.getByTestId("board-column-__none__")).toBeVisible();
  69 | 
  70 |   // 5. Add Calendar view and verify "Ship M7 Views" appears on today's cell
  71 |   await page.getByTestId("add-view-button").click();
  72 |   await page.getByTestId("add-view-type-calendar").click();
  73 |   await expect(page.getByTestId("database-calendar-view")).toBeVisible();
  74 |   await expect(page.getByTestId(`calendar-day-${todayIso}`)).toContainText("Ship M7 Views");
  75 | 
  76 |   // 6. Switch back to Table view and confirm row is still present
  77 |   await page.getByTestId("view-tab-table-Table").click();
  78 |   await expect(page.getByTestId("database-table-view")).toBeVisible();
  79 |   await expect(page.getByTestId(`table-row-${rowId}`)).toBeVisible();
  80 | });
  81 | 
```