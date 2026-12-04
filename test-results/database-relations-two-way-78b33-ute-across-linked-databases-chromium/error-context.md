# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: database-relations.spec.ts >> two-way relation, rollup, and formula compute across linked databases
- Location: e2e/database-relations.spec.ts:20:1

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
        - strong [ref=e11]: relations-1796355636530-6835@example.com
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
```