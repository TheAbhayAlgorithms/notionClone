# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: database-filters.spec.ts >> database filters, sorts, search, and aggregates execute on server and persist
- Location: e2e/database-filters.spec.ts:20:1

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
        - strong [ref=e11]: filters-1796355635968-2409@example.com
        - text: . Click the link to sign in.
    - button "Use a different email" [ref=e13] [cursor=pointer]
  - button "Open Next.js Dev Tools" [ref=e19] [cursor=pointer]
  - alert [ref=e23]
```

# Test source

```ts
  1   | import { expect, test, type Page } from "@playwright/test";
  2   | 
  3   | async function signUpAndCreateWorkspace(page: Page, email: string) {
  4   |   await page.goto("/sign-in");
  5   |   await page.getByTestId("email-input").fill(email);
  6   |   await page.getByRole("button", { name: "Continue with Email" }).click();
  7   |   await expect(page.getByTestId("magic-link-sent")).toBeVisible();
  8   | 
  9   |   const res = await page.request.get(`/api/dev/magic-link?email=${encodeURIComponent(email)}`);
> 10  |   expect(res.ok()).toBe(true);
      |                    ^ Error: expect(received).toBe(expected) // Object.is equality
  11  |   const { url } = (await res.json()) as { url: string };
  12  |   await page.goto(url);
  13  | 
  14  |   await expect(page).toHaveURL(/\/onboarding$/);
  15  |   await page.getByTestId("workspace-name-input").fill("Filters Space");
  16  |   await page.getByTestId("create-workspace-submit").click();
  17  |   await expect(page).toHaveURL(/\/w\/[0-9a-f-]+$/);
  18  | }
  19  | 
  20  | test("database filters, sorts, search, and aggregates execute on server and persist", async ({
  21  |   page,
  22  | }) => {
  23  |   const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  24  |   await signUpAndCreateWorkspace(page, `filters-${suffix}@example.com`);
  25  | 
  26  |   // 1. Create database
  27  |   await page.getByTestId("create-root-database").click();
  28  |   await expect(page).toHaveURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);
  29  |   await expect(page.getByTestId("database-table-view")).toBeVisible();
  30  | 
  31  |   // 2. Add Points (number) property
  32  |   await page.getByTestId("database-add-property-button").click();
  33  |   await page.getByTestId("new-property-name-input").fill("Points");
  34  |   await page.getByTestId("new-property-type-select").selectOption("number");
  35  |   await page.getByTestId("new-property-submit").click();
  36  |   await expect(page.getByTestId("property-pill-Points")).toBeVisible();
  37  | 
  38  |   // 3. Create 3 rows: Alpha (10), Beta (30), Gamma (20)
  39  |   const rowsToCreate = [
  40  |     { title: "Alpha", points: "10" },
  41  |     { title: "Beta", points: "30" },
  42  |     { title: "Gamma", points: "20" },
  43  |   ];
  44  | 
  45  |   for (let i = 0; i < rowsToCreate.length; i += 1) {
  46  |     const item = rowsToCreate[i]!;
  47  |     await page.getByTestId("database-add-row").click();
  48  |     const rowEl = page.locator('[data-testid^="table-row-"]').nth(i);
  49  |     await expect(rowEl).toBeVisible();
  50  | 
  51  |     const titleInput = rowEl.locator('input[type="text"], input:not([type])').first();
  52  |     await titleInput.fill(item.title);
  53  |     await titleInput.press("Enter");
  54  | 
  55  |     const numInput = rowEl.locator('input[type="number"]').first();
  56  |     await numInput.fill(item.points);
  57  |     await numInput.blur();
  58  |   }
  59  | 
  60  |   // 4. Filter: Points > 15 -> should show Beta (30) and Gamma (20), hiding Alpha (10)
  61  |   await page.getByTestId("view-filter-button").click();
  62  |   await page.getByTestId("add-filter-condition-button").click();
  63  | 
  64  |   const condRow = page.locator('[data-testid^="filter-condition-"]').first();
  65  |   await condRow.getByTestId("filter-property-select").selectOption({ label: "Points" });
  66  |   await expect(
  67  |     condRow.getByTestId("filter-operator-select").locator('option[value="gt"]')
  68  |   ).toBeAttached();
  69  |   await condRow.getByTestId("filter-operator-select").selectOption("gt");
  70  |   await condRow.getByTestId("filter-value-input").fill("15");
  71  | 
  72  |   await expect(page.getByTestId("view-total-count")).toHaveText("2 rows");
  73  |   await expect(page.locator('[data-testid^="table-row-"]')).toHaveCount(2);
  74  | 
  75  |   // Close filter popover
  76  |   await page.getByTestId("view-filter-button").click();
  77  | 
  78  |   // 5. Sort: Points Descending -> Beta (30) first, Gamma (20) second
  79  |   await page.getByTestId("view-sort-button").click();
  80  |   await page.getByTestId("add-sort-rule-button").click();
  81  |   await page.getByTestId("sort-property-select").selectOption({ label: "Points" });
  82  |   await page.getByTestId("sort-direction-select").selectOption("desc");
  83  |   await page.getByTestId("view-sort-button").click();
  84  | 
  85  |   const firstRowTitle = page
  86  |     .locator('[data-testid^="table-row-"]')
  87  |     .first()
  88  |     .locator('input[type="text"], input:not([type])')
  89  |     .first();
  90  |   await expect(firstRowTitle).toHaveValue("Beta");
  91  | 
  92  |   // 6. Aggregate footer: Points Sum = 50
  93  |   await page.getByTestId("aggregate-select-Points").selectOption("sum");
  94  |   await expect(page.getByTestId("aggregate-value-Points")).toHaveText("50");
  95  | 
  96  |   // 7. Reload page and verify persisted filter, sort, and aggregate
  97  |   await page.reload();
  98  |   await expect(page.getByTestId("app-main").getByTestId("view-total-count")).toHaveText("2 rows");
  99  |   await expect(page.getByTestId("app-main").getByTestId("aggregate-value-Points")).toHaveText("50");
  100 | 
  101 |   // 8. In-view search for "Gamma" -> 1 row
  102 |   await page.getByTestId("app-main").getByTestId("view-search-input").fill("Gamma");
  103 |   await expect(page.getByTestId("app-main").getByTestId("view-total-count")).toHaveText("1 rows");
  104 | });
  105 | 
```