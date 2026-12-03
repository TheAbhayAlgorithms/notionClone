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
  - waiting for locator('[data-testid^="filter-condition-"]').first().getByTestId('filter-property-select')
    - locator resolved to <select aria-label="Filter property" data-testid="filter-property-select" class="h-7 rounded border border-border bg-background px-1.5 text-xs">…</select>
  - attempting select option action
    - waiting for element to be visible and enabled
  - element was detached from the DOM, retrying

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
            - /url: /w/6e8ecd6f-7b67-41e6-a121-9d3b2f49ce0a
          - link "Templates" [ref=f2e31] [cursor=pointer]:
            - /url: /w/6e8ecd6f-7b67-41e6-a121-9d3b2f49ce0a/templates
          - link "Members" [ref=f2e37] [cursor=pointer]:
            - /url: /w/6e8ecd6f-7b67-41e6-a121-9d3b2f49ce0a/members
          - link "Settings" [ref=f2e44] [cursor=pointer]:
            - /url: /w/6e8ecd6f-7b67-41e6-a121-9d3b2f49ce0a/settings
        - generic [ref=f2e49]:
          - generic [ref=f2e50]:
            - generic [ref=f2e51]: Recent
            - link "🗃️ Untitled Database" [ref=f2e53] [cursor=pointer]:
              - /url: /w/6e8ecd6f-7b67-41e6-a121-9d3b2f49ce0a/618c489e-09e2-4dc5-8f98-af468258351e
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
          - generic "filters-1796317939414-3741@example.com" [ref=f2e93]: F
          - paragraph [ref=f2e95]: filters-1796317939414-3741@example.com
        - button "Sign out" [ref=f2e96] [cursor=pointer]
    - generic [ref=f2e100]:
      - banner [ref=f2e101]:
        - generic [ref=f2e102]: 📝 Filters Space
        - generic [ref=f2e104]:
          - button "Search ⌘K" [ref=f2e105] [cursor=pointer]:
            - generic [ref=f2e109]: Search
            - generic [ref=f2e110]: ⌘K
          - button "Keyboard shortcuts" [ref=f2e111] [cursor=pointer]
          - button "Notifications inbox" [ref=f2e116] [cursor=pointer]
          - button "Toggle theme" [ref=f2e120] [cursor=pointer]
      - main [ref=f2e123]:
        - generic [ref=f2e124]:
          - generic [ref=f2e125]:
            - generic [ref=f2e126]:
              - generic [ref=f2e127]: 🗃️
              - heading "Untitled Database" [level=1] [ref=f2e128]
            - generic [ref=f2e129]:
              - generic [ref=f2e130]:
                - button "New" [ref=f2e131] [cursor=pointer]
                - button "Row templates menu" [ref=f2e133] [cursor=pointer]
              - button "Add property" [ref=f2e136] [cursor=pointer]
          - generic [ref=f2e138]:
            - button "Name (title)" [ref=f2e140] [cursor=pointer]:
              - generic [ref=f2e141]: Name
              - generic [ref=f2e142]: (title)
            - button "Points (number)" [ref=f2e144] [cursor=pointer]:
              - generic [ref=f2e145]: Points
              - generic [ref=f2e146]: (number)
          - generic [ref=f2e147]:
            - generic [ref=f2e149]:
              - button "Table" [ref=f2e150] [cursor=pointer]
              - button "View options for Table" [ref=f2e154] [cursor=pointer]
            - button "Add view" [ref=f2e160] [cursor=pointer]
          - generic [ref=f2e163]:
            - generic [ref=f2e164]:
              - generic [ref=f2e165]:
                - button "Filter" [ref=f2e166] [cursor=pointer]
                - generic [ref=f2e169]:
                  - generic [ref=f2e170]:
                    - generic [ref=f2e171]:
                      - generic [ref=f2e172]: Match
                      - combobox "Root filter conjunction" [ref=f2e173]:
                        - option "All (AND)" [selected]
                        - option "Any (OR)"
                    - button [ref=f2e174]
                  - paragraph [ref=f2e178]: No filters applied.
                  - generic [ref=f2e179]:
                    - button "Add filter" [active] [ref=f2e180] [cursor=pointer]
                    - button "Add group" [ref=f2e182] [cursor=pointer]
              - button "Sort" [ref=f2e185] [cursor=pointer]
            - generic [ref=f2e189]:
              - textbox "Search in view..." [ref=f2e191]
              - generic [ref=f2e192]: 3 rows
          - generic [ref=f2e193]:
            - button "Properties" [ref=f2e196] [cursor=pointer]
            - generic [ref=f2e199]:
              - generic [ref=f2e200]:
                - generic [ref=f2e201]:
                  - generic [ref=f2e202]: Name
                  - generic [ref=f2e203]:
                    - button "Move Name left" [ref=f2e204] [cursor=pointer]
                    - button "Move Name right" [ref=f2e207] [cursor=pointer]
                - generic [ref=f2e211]:
                  - generic [ref=f2e212]: Points
                  - generic [ref=f2e213]:
                    - button "Move Points left" [ref=f2e214] [cursor=pointer]
                    - button "Move Points right" [ref=f2e217] [cursor=pointer]
                    - button "Hide Points" [ref=f2e220] [cursor=pointer]
                - generic [ref=f2e227]: Actions
              - generic [ref=f2e228]:
                - generic [ref=f2e229]:
                  - textbox "Untitled" [ref=f2e231]: Alpha
                  - spinbutton "Empty" [ref=f2e234]: "10"
                  - generic [ref=f2e235]:
                    - link "Open row page" [ref=f2e236] [cursor=pointer]:
                      - /url: /w/6e8ecd6f-7b67-41e6-a121-9d3b2f49ce0a/2333f4bf-45bb-40e3-a7ca-e5f53948c949
                    - button "Delete row" [ref=f2e240] [cursor=pointer]
                - generic [ref=f2e244]:
                  - textbox "Untitled" [ref=f2e246]: Beta
                  - spinbutton "Empty" [ref=f2e249]: "30"
                  - generic [ref=f2e250]:
                    - link "Open row page" [ref=f2e251] [cursor=pointer]:
                      - /url: /w/6e8ecd6f-7b67-41e6-a121-9d3b2f49ce0a/20c6cc65-e397-44a1-9cc3-4669174c9ec9
                    - button "Delete row" [ref=f2e255] [cursor=pointer]
                - generic [ref=f2e259]:
                  - textbox "Untitled" [ref=f2e261]: Gamma
                  - spinbutton "Empty" [ref=f2e264]: "20"
                  - generic [ref=f2e265]:
                    - link "Open row page" [ref=f2e266] [cursor=pointer]:
                      - /url: /w/6e8ecd6f-7b67-41e6-a121-9d3b2f49ce0a/269289bd-3e3d-4287-aab4-aa4c6f087573
                    - button "Delete row" [ref=f2e270] [cursor=pointer]
              - generic [ref=f2e274]:
                - generic [ref=f2e275]:
                  - combobox "Aggregate for Name" [ref=f2e276]:
                    - option "Calculate"
                    - option "count" [selected]
                    - option "percent empty"
                  - generic [ref=f2e277]: "3"
                - combobox "Aggregate for Points" [ref=f2e279]:
                  - option "Calculate" [selected]
                  - option "count"
                  - option "sum"
                  - option "average"
                  - option "min"
                  - option "max"
                  - option "percent empty"
            - button "New row" [ref=f2e282] [cursor=pointer]
  - button "Open Next.js Dev Tools" [ref=f2e289] [cursor=pointer]
  - alert [ref=f2e293]: 📝Filters Space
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
> 65  |   await condRow.getByTestId("filter-property-select").selectOption({ label: "Points" });
      |                                                       ^ Error: locator.selectOption: Test timeout of 30000ms exceeded.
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