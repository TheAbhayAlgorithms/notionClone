# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: database-relations.spec.ts >> two-way relation, rollup, and formula compute across linked databases
- Location: e2e/database-relations.spec.ts:20:1

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: locator.click: Test timeout of 30000ms exceeded.
Call log:
  - waiting for getByTestId('full-database-bd3a0d40-d271-4f5d-9bb7-8fecb2b90b7e').getByTestId('relation-picker-popover').getByRole('button', { name: /Task B/ })

```

# Page snapshot

```yaml
- generic [ref=f2e1]:
  - generic [ref=f2e2]:
    - complementary "Workspace sidebar" [ref=f2e3]:
      - generic [ref=f2e4]:
        - button "📝 Relations Space" [ref=f2e6] [cursor=pointer]:
          - generic [ref=f2e7]:
            - generic [ref=f2e8]: 📝
            - generic [ref=f2e9]: Relations Space
        - button "Collapse sidebar" [ref=f2e13] [cursor=pointer]
      - generic [ref=f2e17]:
        - navigation "Workspace navigation" [ref=f2e18]:
          - button "Search ⌘K" [ref=f2e19] [cursor=pointer]:
            - generic [ref=f2e20]: Search
            - generic [ref=f2e25]: ⌘K
          - link "Overview" [ref=f2e26] [cursor=pointer]:
            - /url: /w/0812474d-caf0-4fea-80fa-6f9342fdcff9
          - link "Templates" [ref=f2e31] [cursor=pointer]:
            - /url: /w/0812474d-caf0-4fea-80fa-6f9342fdcff9/templates
          - link "Members" [ref=f2e37] [cursor=pointer]:
            - /url: /w/0812474d-caf0-4fea-80fa-6f9342fdcff9/members
          - link "Settings" [ref=f2e44] [cursor=pointer]:
            - /url: /w/0812474d-caf0-4fea-80fa-6f9342fdcff9/settings
        - generic [ref=f2e49]:
          - generic [ref=f2e50]:
            - generic [ref=f2e51]: Recent
            - generic [ref=f2e52]:
              - link "🗃️ Untitled Database" [ref=f2e53] [cursor=pointer]:
                - /url: /w/0812474d-caf0-4fea-80fa-6f9342fdcff9/bd3a0d40-d271-4f5d-9bb7-8fecb2b90b7e
                - generic [ref=f2e54]: 🗃️
                - generic [ref=f2e55]: Untitled Database
              - link "🗃️ Untitled Database" [ref=f2e56] [cursor=pointer]:
                - /url: /w/0812474d-caf0-4fea-80fa-6f9342fdcff9/ff7ad6a5-74b7-429c-94bd-052ceacc0d43
                - generic [ref=f2e57]: 🗃️
                - generic [ref=f2e58]: Untitled Database
          - generic [ref=f2e59]:
            - generic [ref=f2e60]:
              - generic [ref=f2e61]: Pages
              - generic [ref=f2e62]:
                - button "New database" [ref=f2e63] [cursor=pointer]
                - button "New page" [ref=f2e68] [cursor=pointer]
            - generic [ref=f2e70]:
              - generic [ref=f2e72]:
                - button "Expand page" [ref=f2e73] [cursor=pointer]
                - button "🗃️ Untitled Database" [ref=f2e76] [cursor=pointer]:
                  - generic [ref=f2e77]: 🗃️
                  - generic [ref=f2e78]: Untitled Database
                - generic [ref=f2e79]:
                  - button "Add child page to Untitled Database" [ref=f2e80] [cursor=pointer]
                  - button "Actions for Untitled Database" [ref=f2e83] [cursor=pointer]
              - generic [ref=f2e89]:
                - button "Expand page" [ref=f2e90] [cursor=pointer]
                - button "🗃️ Untitled Database" [ref=f2e93] [cursor=pointer]:
                  - generic [ref=f2e94]: 🗃️
                  - generic [ref=f2e95]: Untitled Database
                - generic [ref=f2e96]:
                  - button "Add child page to Untitled Database" [ref=f2e97] [cursor=pointer]
                  - button "Actions for Untitled Database" [ref=f2e100] [cursor=pointer]
            - generic: Drop here to move to root
            - status [ref=f2e105]
          - button "Trash" [ref=f2e107] [cursor=pointer]
      - generic [ref=f2e111]:
        - generic [ref=f2e112]:
          - generic "relations-1796317943646-9191@example.com" [ref=f2e113]: R
          - paragraph [ref=f2e115]: relations-1796317943646-9191@example.com
        - button "Sign out" [ref=f2e116] [cursor=pointer]
    - generic [ref=f2e120]:
      - banner [ref=f2e121]:
        - generic [ref=f2e122]: 📝 Relations Space
        - generic [ref=f2e124]:
          - button "Search ⌘K" [ref=f2e125] [cursor=pointer]:
            - generic [ref=f2e129]: Search
            - generic [ref=f2e130]: ⌘K
          - button "Keyboard shortcuts" [ref=f2e131] [cursor=pointer]
          - button "Notifications inbox" [ref=f2e136] [cursor=pointer]
          - button "Toggle theme" [ref=f2e140] [cursor=pointer]
      - main [ref=f2e143]:
        - generic [ref=f2e144]:
          - generic [ref=f2e145]:
            - generic [ref=f2e146]:
              - generic [ref=f2e147]: 🗃️
              - heading "Untitled Database" [level=1] [ref=f2e148]
            - generic [ref=f2e149]:
              - generic [ref=f2e150]:
                - button "New" [ref=f2e151] [cursor=pointer]
                - button "Row templates menu" [ref=f2e153] [cursor=pointer]
              - button "Add property" [ref=f2e156] [cursor=pointer]
          - generic [ref=f2e158]:
            - button "Name (title)" [ref=f2e160] [cursor=pointer]:
              - generic [ref=f2e161]: Name
              - generic [ref=f2e162]: (title)
            - button "Tasks (relation)" [ref=f2e164] [cursor=pointer]:
              - generic [ref=f2e165]: Tasks
              - generic [ref=f2e166]: (relation)
            - button "Total Points (rollup)" [ref=f2e168] [cursor=pointer]:
              - generic [ref=f2e169]: Total Points
              - generic [ref=f2e170]: (rollup)
            - button "Double (formula)" [ref=f2e172] [cursor=pointer]:
              - generic [ref=f2e173]: Double
              - generic [ref=f2e174]: (formula)
          - generic [ref=f2e175]:
            - generic [ref=f2e177]:
              - button "Table" [ref=f2e178] [cursor=pointer]
              - button "View options for Table" [ref=f2e182] [cursor=pointer]
            - button "Add view" [ref=f2e188] [cursor=pointer]
          - generic [ref=f2e191]:
            - generic [ref=f2e192]:
              - button "Filter" [ref=f2e194] [cursor=pointer]
              - button "Sort" [ref=f2e198] [cursor=pointer]
            - generic [ref=f2e202]:
              - textbox "Search in view..." [ref=f2e204]
              - generic [ref=f2e205]: 1 rows
          - generic [ref=f2e206]:
            - button "Properties" [ref=f2e209] [cursor=pointer]
            - generic [ref=f2e212]:
              - generic [ref=f2e213]:
                - generic [ref=f2e214]:
                  - generic [ref=f2e215]: Name
                  - generic [ref=f2e216]:
                    - button "Move Name left" [ref=f2e217] [cursor=pointer]
                    - button "Move Name right" [ref=f2e220] [cursor=pointer]
                - generic [ref=f2e224]:
                  - generic [ref=f2e225]: Tasks
                  - generic [ref=f2e226]:
                    - button "Move Tasks left" [ref=f2e227] [cursor=pointer]
                    - button "Move Tasks right" [ref=f2e230] [cursor=pointer]
                    - button "Hide Tasks" [ref=f2e233] [cursor=pointer]
                - generic [ref=f2e240]:
                  - generic [ref=f2e241]: Total Points
                  - generic [ref=f2e242]:
                    - button "Move Total Points left" [ref=f2e243] [cursor=pointer]
                    - button "Move Total Points right" [ref=f2e246] [cursor=pointer]
                    - button "Hide Total Points" [ref=f2e249] [cursor=pointer]
                - generic [ref=f2e256]:
                  - generic [ref=f2e257]: Double
                  - generic [ref=f2e258]:
                    - button "Move Double left" [ref=f2e259] [cursor=pointer]
                    - button "Move Double right" [ref=f2e262] [cursor=pointer]
                    - button "Hide Double" [ref=f2e265] [cursor=pointer]
                - generic [ref=f2e272]: Actions
              - generic [ref=f2e274]:
                - textbox "Untitled" [ref=f2e276]
                - generic [ref=f2e278]:
                  - button "📄 Task A" [ref=f2e279] [cursor=pointer]:
                    - generic [ref=f2e280]:
                      - generic [ref=f2e281]: 📄
                      - generic [ref=f2e282]: Task A
                  - generic [ref=f2e283]:
                    - generic [ref=f2e284]:
                      - textbox "Search pages..." [active] [ref=f2e286]
                      - button [ref=f2e287]
                    - generic [ref=f2e291]:
                      - button "📄 Untitled" [ref=f2e292] [cursor=pointer]:
                        - generic [ref=f2e293]:
                          - generic [ref=f2e294]: 📄
                          - generic [ref=f2e295]: Untitled
                      - button "📄 Task A" [ref=f2e296] [cursor=pointer]:
                        - generic [ref=f2e297]:
                          - generic [ref=f2e298]: 📄
                          - generic [ref=f2e299]: Task A
                    - button "Create new page" [ref=f2e302] [cursor=pointer]
                - generic [ref=f2e305]: "10"
                - generic [ref=f2e307]: "20"
                - generic [ref=f2e309]:
                  - link "Open row page" [ref=f2e310] [cursor=pointer]:
                    - /url: /w/0812474d-caf0-4fea-80fa-6f9342fdcff9/1beced24-cb92-4bda-b06e-62821a2e7687
                  - button "Delete row" [ref=f2e314] [cursor=pointer]
              - generic [ref=f2e318]:
                - generic [ref=f2e319]:
                  - combobox "Aggregate for Name" [ref=f2e320]:
                    - option "Calculate"
                    - option "count" [selected]
                    - option "percent empty"
                  - generic [ref=f2e321]: "1"
                - combobox "Aggregate for Tasks" [ref=f2e323]:
                  - option "Calculate" [selected]
                  - option "count"
                  - option "percent empty"
                - combobox "Aggregate for Total Points" [ref=f2e325]:
                  - option "Calculate" [selected]
                  - option "count"
                  - option "percent empty"
                - combobox "Aggregate for Double" [ref=f2e327]:
                  - option "Calculate" [selected]
                  - option "count"
                  - option "percent empty"
            - button "New row" [ref=f2e330] [cursor=pointer]
  - button "Open Next.js Dev Tools" [ref=f2e337] [cursor=pointer]
  - alert [ref=f2e341]: NotionClone
```

# Test source

```ts
  14  |   await expect(page).toHaveURL(/\/onboarding$/);
  15  |   await page.getByTestId("workspace-name-input").fill("Relations Space");
  16  |   await page.getByTestId("create-workspace-submit").click();
  17  |   await expect(page).toHaveURL(/\/w\/[0-9a-f-]+$/);
  18  | }
  19  | 
  20  | test("two-way relation, rollup, and formula compute across linked databases", async ({ page }) => {
  21  |   const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  22  |   await signUpAndCreateWorkspace(page, `relations-${suffix}@example.com`);
  23  | 
  24  |   // 1. Create Tasks database with Points (number) and 2 rows (10, 25)
  25  |   await page.getByTestId("create-root-database").click();
  26  |   await expect(page).toHaveURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);
  27  |   const tasksDbUrl = page.url();
  28  | 
  29  |   await page.getByTestId("database-add-property-button").click();
  30  |   await page.getByTestId("new-property-name-input").fill("Points");
  31  |   await page.getByTestId("new-property-type-select").selectOption("number");
  32  |   await page.getByTestId("new-property-submit").click();
  33  |   await expect(page.getByTestId("property-pill-Points")).toBeVisible();
  34  | 
  35  |   for (let i = 0; i < 2; i += 1) {
  36  |     await page.getByTestId("database-add-row").click();
  37  |     const rowEl = page.locator('[data-testid^="table-row-"]').nth(i);
  38  |     await expect(rowEl).toBeVisible();
  39  |     const titleInput = rowEl.locator('input[type="text"], input:not([type])').first();
  40  |     await titleInput.fill(i === 0 ? "Task A" : "Task B");
  41  |     await titleInput.press("Enter");
  42  |     const numInput = rowEl.locator('input[type="number"]').first();
  43  |     await numInput.fill(i === 0 ? "10" : "25");
  44  |     await numInput.blur();
  45  |   }
  46  | 
  47  |   // 2. Create Projects database
  48  |   await page.getByTestId("create-root-database").click();
  49  |   await expect(page).not.toHaveURL(tasksDbUrl);
  50  |   await expect(page).toHaveURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);
  51  |   const projectsDbId = page.url().split("/").pop()!;
  52  |   const projectsDb = page.getByTestId(`full-database-${projectsDbId}`);
  53  |   await expect(projectsDb).toBeVisible();
  54  | 
  55  |   // Add Tasks (relation -> Tasks DB, two-way)
  56  |   await projectsDb.getByTestId("database-add-property-button").click();
  57  |   await projectsDb.getByTestId("new-property-name-input").fill("Tasks");
  58  |   await projectsDb.getByTestId("new-property-type-select").selectOption("relation");
  59  |   await projectsDb.getByTestId("new-property-submit").click();
  60  |   await expect(projectsDb.getByTestId("property-pill-Tasks")).toBeVisible();
  61  | 
  62  |   await projectsDb.getByTestId("property-pill-Tasks").click();
  63  |   const tasksDbId = tasksDbUrl.split("/").pop()!;
  64  |   await projectsDb.getByTestId("relation-target-db-select").selectOption(tasksDbId);
  65  |   await projectsDb.getByTestId("relation-two-way-checkbox").check();
  66  |   await projectsDb.getByTestId("relation-config-save").click();
  67  |   await expect(projectsDb.getByTestId("relation-config-panel")).toBeHidden();
  68  | 
  69  |   // Add Total Points (rollup -> Tasks -> Points -> sum)
  70  |   await projectsDb.getByTestId("database-add-property-button").click();
  71  |   await projectsDb.getByTestId("new-property-name-input").fill("Total Points");
  72  |   await projectsDb.getByTestId("new-property-type-select").selectOption("rollup");
  73  |   await projectsDb.getByTestId("new-property-submit").click();
  74  |   await expect(projectsDb.getByTestId("property-pill-Total Points")).toBeVisible();
  75  | 
  76  |   await projectsDb.getByTestId("property-pill-Total Points").click();
  77  |   await projectsDb.getByTestId("rollup-relation-select").selectOption({ label: "Tasks" });
  78  |   await projectsDb.getByTestId("rollup-target-prop-select").selectOption({ label: "Points" });
  79  |   await projectsDb.getByTestId("rollup-function-select").selectOption("sum");
  80  |   await projectsDb.getByTestId("rollup-config-save").click();
  81  |   await expect(projectsDb.getByTestId("rollup-config-panel")).toBeHidden();
  82  | 
  83  |   // Add Double (formula -> prop("Total Points") * 2)
  84  |   await projectsDb.getByTestId("database-add-property-button").click();
  85  |   await projectsDb.getByTestId("new-property-name-input").fill("Double");
  86  |   await projectsDb.getByTestId("new-property-type-select").selectOption("formula");
  87  |   await projectsDb.getByTestId("new-property-submit").click();
  88  |   await expect(projectsDb.getByTestId("property-pill-Double")).toBeVisible();
  89  | 
  90  |   await projectsDb.getByTestId("property-pill-Double").click();
  91  |   await projectsDb.getByTestId("formula-expression-input").fill('prop("Total Points") * 2');
  92  |   await projectsDb.getByTestId("formula-config-save").click();
  93  |   await expect(projectsDb.getByTestId("formula-config-panel")).toBeHidden();
  94  | 
  95  |   // 3. Create Project 1 row and link Task A & Task B via RelationPicker
  96  |   await projectsDb.getByTestId("database-add-row").click();
  97  |   const projRow = projectsDb.locator('[data-testid^="table-row-"]').first();
  98  |   await expect(projRow).toBeVisible();
  99  | 
  100 |   await projRow.getByTestId("relation-picker-trigger").click();
  101 |   await expect(projectsDb.getByTestId("relation-picker-popover")).toBeVisible();
  102 |   await projectsDb
  103 |     .getByTestId("relation-picker-popover")
  104 |     .getByRole("button", { name: /Task A/ })
  105 |     .click();
  106 |   await expect(projRow).toContainText("10");
  107 |   await expect(projRow).toContainText("20");
  108 | 
  109 |   await projRow.getByTestId("relation-picker-trigger").click();
  110 |   await expect(projectsDb.getByTestId("relation-picker-popover")).toBeVisible();
  111 |   await projectsDb
  112 |     .getByTestId("relation-picker-popover")
  113 |     .getByRole("button", { name: /Task B/ })
> 114 |     .click();
      |      ^ Error: locator.click: Test timeout of 30000ms exceeded.
  115 | 
  116 |   // Verify Total Points = 35 and Double = 70
  117 |   await expect(projRow).toContainText("35");
  118 |   await expect(projRow).toContainText("70");
  119 | });
  120 | 
```