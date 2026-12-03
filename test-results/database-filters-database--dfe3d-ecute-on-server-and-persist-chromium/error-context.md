# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: database-filters.spec.ts >> database filters, sorts, search, and aggregates execute on server and persist
- Location: e2e/database-filters.spec.ts:20:1

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: locator.selectOption: Test timeout of 30000ms exceeded.
Call log:
  - waiting for getByTestId('sort-direction-select')

```

# Page snapshot

```yaml
- generic [ref=f2e1]:
  - generic [ref=f2e2]:
    - complementary "Workspace sidebar" [ref=f2e3]:
      - generic [ref=f2e4]:
        - button "📝 Filters Space" [ref=f2e6] [cursor=pointer]:
          - generic [ref=f2e7]:
            - generic [ref=f2e8]: 📝
            - generic [ref=f2e9]: Filters Space
        - button "Collapse sidebar" [ref=f2e13] [cursor=pointer]
      - generic [ref=f2e17]:
        - navigation "Workspace navigation" [ref=f2e18]:
          - button "Search ⌘K" [ref=f2e19] [cursor=pointer]:
            - generic [ref=f2e20]: Search
            - generic [ref=f2e25]: ⌘K
          - link "Overview" [ref=f2e26] [cursor=pointer]:
            - /url: /w/5ddbb338-d49c-4812-ac8e-9af972ec229f
          - link "Templates" [ref=f2e31] [cursor=pointer]:
            - /url: /w/5ddbb338-d49c-4812-ac8e-9af972ec229f/templates
          - link "Members" [ref=f2e37] [cursor=pointer]:
            - /url: /w/5ddbb338-d49c-4812-ac8e-9af972ec229f/members
          - link "Settings" [ref=f2e44] [cursor=pointer]:
            - /url: /w/5ddbb338-d49c-4812-ac8e-9af972ec229f/settings
        - generic [ref=f2e49]:
          - generic [ref=f2e50]:
            - generic [ref=f2e51]: Recent
            - link "🗃️ Untitled Database" [ref=f2e53] [cursor=pointer]:
              - /url: /w/5ddbb338-d49c-4812-ac8e-9af972ec229f/4dd05525-88bb-4cb4-a7cb-28329dab273f
              - generic [ref=f2e54]: 🗃️
              - generic [ref=f2e55]: Untitled Database
          - generic [ref=f2e56]:
            - generic [ref=f2e57]:
              - generic [ref=f2e58]: Pages
              - generic [ref=f2e59]:
                - button "New database" [ref=f2e60] [cursor=pointer]
                - button "New page" [ref=f2e65] [cursor=pointer]
            - generic [ref=f2e69]:
              - button "Expand page" [ref=f2e70] [cursor=pointer]
              - button "🗃️ Untitled Database" [ref=f2e73] [cursor=pointer]:
                - generic [ref=f2e74]: 🗃️
                - generic [ref=f2e75]: Untitled Database
              - generic [ref=f2e76]:
                - button "Add child page to Untitled Database" [ref=f2e77] [cursor=pointer]
                - button "Actions for Untitled Database" [ref=f2e80] [cursor=pointer]
            - generic: Drop here to move to root
            - status [ref=f2e85]
          - button "Trash" [ref=f2e87] [cursor=pointer]
      - generic [ref=f2e91]:
        - generic [ref=f2e92]:
          - generic "filters-1796316339901-6461@example.com" [ref=f2e93]: F
          - paragraph [ref=f2e95]: filters-1796316339901-6461@example.com
        - button "Sign out" [ref=f2e96] [cursor=pointer]
    - generic [ref=f2e100]:
      - banner [ref=f2e101]:
        - generic [ref=f2e102]: 📝 Filters Space
        - generic [ref=f2e104]:
          - button "Search ⌘K" [ref=f2e105] [cursor=pointer]:
            - generic [ref=f2e109]: Search
            - generic [ref=f2e110]: ⌘K
          - button "Keyboard shortcuts" [ref=f2e111] [cursor=pointer]
          - button "Toggle theme" [ref=f2e115] [cursor=pointer]
      - main [ref=f2e118]:
        - generic [ref=f2e119]:
          - generic [ref=f2e120]:
            - generic [ref=f2e121]:
              - generic [ref=f2e122]: 🗃️
              - heading "Untitled Database" [level=1] [ref=f2e123]
            - generic [ref=f2e124]:
              - generic [ref=f2e125]:
                - button "New" [ref=f2e126] [cursor=pointer]
                - button "Row templates menu" [ref=f2e128] [cursor=pointer]
              - button "Add property" [ref=f2e131] [cursor=pointer]
          - generic [ref=f2e133]:
            - button "Name (title)" [ref=f2e135] [cursor=pointer]:
              - generic [ref=f2e136]: Name
              - generic [ref=f2e137]: (title)
            - button "Points (number)" [ref=f2e139] [cursor=pointer]:
              - generic [ref=f2e140]: Points
              - generic [ref=f2e141]: (number)
          - generic [ref=f2e142]:
            - generic [ref=f2e144]:
              - button "Table" [ref=f2e145] [cursor=pointer]
              - button "View options for Table" [ref=f2e149] [cursor=pointer]
            - button "Add view" [ref=f2e155] [cursor=pointer]
          - generic [ref=f2e158]:
            - generic [ref=f2e159]:
              - button "Filter 1" [ref=f2e161] [cursor=pointer]:
                - text: Filter
                - generic [ref=f2e164]: "1"
              - generic [ref=f2e165]:
                - button "Sort" [ref=f2e166] [cursor=pointer]
                - generic [ref=f2e170]:
                  - generic [ref=f2e171]:
                    - generic [ref=f2e172]: Sorts
                    - button [ref=f2e173]
                  - paragraph [ref=f2e177]: No sorts applied.
                  - button "Add sort" [active] [ref=f2e179] [cursor=pointer]
            - generic [ref=f2e181]:
              - textbox "Search in view..." [ref=f2e183]
              - generic [ref=f2e184]: 2 rows
          - generic [ref=f2e185]:
            - button "Properties" [ref=f2e188] [cursor=pointer]
            - generic [ref=f2e191]:
              - generic [ref=f2e192]:
                - generic [ref=f2e193]:
                  - generic [ref=f2e194]: Name
                  - generic [ref=f2e195]:
                    - button "Move Name left" [ref=f2e196] [cursor=pointer]
                    - button "Move Name right" [ref=f2e199] [cursor=pointer]
                - generic [ref=f2e203]:
                  - generic [ref=f2e204]: Points
                  - generic [ref=f2e205]:
                    - button "Move Points left" [ref=f2e206] [cursor=pointer]
                    - button "Move Points right" [ref=f2e209] [cursor=pointer]
                    - button "Hide Points" [ref=f2e212] [cursor=pointer]
                - generic [ref=f2e219]: Actions
              - generic [ref=f2e220]:
                - generic [ref=f2e221]:
                  - textbox "Untitled" [ref=f2e223]: Beta
                  - spinbutton "Empty" [ref=f2e226]: "30"
                  - generic [ref=f2e227]:
                    - link "Open row page" [ref=f2e228] [cursor=pointer]:
                      - /url: /w/5ddbb338-d49c-4812-ac8e-9af972ec229f/f64a24b9-a227-4afd-9526-a44aa67956f1
                    - button "Delete row" [ref=f2e232] [cursor=pointer]
                - generic [ref=f2e236]:
                  - textbox "Untitled" [ref=f2e238]: Gamma
                  - spinbutton "Empty" [ref=f2e241]: "20"
                  - generic [ref=f2e242]:
                    - link "Open row page" [ref=f2e243] [cursor=pointer]:
                      - /url: /w/5ddbb338-d49c-4812-ac8e-9af972ec229f/def40c36-eba1-4d8d-a3f2-ab34df6273d5
                    - button "Delete row" [ref=f2e247] [cursor=pointer]
              - generic [ref=f2e251]:
                - generic [ref=f2e252]:
                  - combobox "Aggregate for Name" [ref=f2e253]:
                    - option "Calculate"
                    - option "count" [selected]
                    - option "percent empty"
                  - generic [ref=f2e254]: "2"
                - combobox "Aggregate for Points" [ref=f2e256]:
                  - option "Calculate" [selected]
                  - option "count"
                  - option "sum"
                  - option "average"
                  - option "min"
                  - option "max"
                  - option "percent empty"
            - button "New row" [ref=f2e259] [cursor=pointer]
  - button "Open Next.js Dev Tools" [ref=f2e266] [cursor=pointer]
  - alert [ref=f2e270]: 📝Filters Space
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
  10  |   expect(res.ok()).toBe(true);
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
  57  |     await numInput.press("Enter");
  58  |   }
  59  | 
  60  |   // 4. Filter: Points > 15 -> should show Beta (30) and Gamma (20), hiding Alpha (10)
  61  |   await page.getByTestId("view-filter-button").click();
  62  |   await page.getByTestId("add-filter-condition-button").click();
  63  | 
  64  |   const condRow = page.locator('[data-testid^="filter-condition-"]').first();
  65  |   await condRow.getByTestId("filter-property-select").selectOption({ label: "Points" });
  66  |   await condRow.getByTestId("filter-operator-select").selectOption("gt");
  67  |   await condRow.getByTestId("filter-value-input").fill("15");
  68  | 
  69  |   await expect(page.getByTestId("view-total-count")).toHaveText("2 rows");
  70  |   await expect(page.locator('[data-testid^="table-row-"]')).toHaveCount(2);
  71  | 
  72  |   // Close filter popover
  73  |   await page.getByTestId("view-filter-button").click();
  74  | 
  75  |   // 5. Sort: Points Descending -> Beta (30) first, Gamma (20) second
  76  |   await page.getByTestId("view-sort-button").click();
  77  |   await page.getByTestId("add-sort-rule-button").click();
  78  |   await page.getByTestId("sort-property-select").selectOption({ label: "Points" });
> 79  |   await page.getByTestId("sort-direction-select").selectOption("desc");
      |                                                   ^ Error: locator.selectOption: Test timeout of 30000ms exceeded.
  80  |   await page.getByTestId("view-sort-button").click();
  81  | 
  82  |   const firstRowTitle = page
  83  |     .locator('[data-testid^="table-row-"]')
  84  |     .first()
  85  |     .locator('input[type="text"], input:not([type])')
  86  |     .first();
  87  |   await expect(firstRowTitle).toHaveValue("Beta");
  88  | 
  89  |   // 6. Aggregate footer: Points Sum = 50
  90  |   await page.getByTestId("aggregate-select-Points").selectOption("sum");
  91  |   await expect(page.getByTestId("aggregate-value-Points")).toHaveText("50");
  92  | 
  93  |   // 7. Reload page and verify persisted filter, sort, and aggregate
  94  |   await page.reload();
  95  |   await expect(page.getByTestId("app-main").getByTestId("view-total-count")).toHaveText("2 rows");
  96  |   await expect(page.getByTestId("app-main").getByTestId("aggregate-value-Points")).toHaveText("50");
  97  | 
  98  |   // 8. In-view search for "Gamma" -> 1 row
  99  |   await page.getByTestId("app-main").getByTestId("view-search-input").fill("Gamma");
  100 |   await expect(page.getByTestId("app-main").getByTestId("view-total-count")).toHaveText("1 rows");
  101 | });
  102 | 
```