# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: version-history-trash.spec.ts >> Version history, trash & undo toast (M15) >> saves snapshot, shows diff, restores version with backup, undoes archive, and restores database row
- Location: e2e/version-history-trash.spec.ts:4:3

# Error details

```
Error: expect(locator).toContainText(expected) failed

Locator: getByTestId('version-diff-view')
Expected substring: "Original snapshot line"
Received string:    "-paragraph(empty)+paragraphModified line after snapshot"
Timeout: 5000ms

Call log:
  - Expect "toContainText" getByTestId('version-diff-view') with timeout 5000ms
  - waiting for getByTestId('version-diff-view')
    14 × locator resolved to <div class="space-y-1.5" data-testid="version-diff-view">…</div>
       - unexpected value "-paragraph(empty)+paragraphModified line after snapshot"

```

```yaml
- text: "-paragraph(empty) +paragraphModified line after snapshot"
```

# Test source

```ts
  1  | import { expect, test } from "@playwright/test";
  2  | 
  3  | test.describe("Version history, trash & undo toast (M15)", () => {
  4  |   test("saves snapshot, shows diff, restores version with backup, undoes archive, and restores database row", async ({
  5  |     page,
  6  |   }) => {
  7  |     const email = `m15-${Date.now()}@example.com`;
  8  |     await page.goto("/sign-in");
  9  |     await page.getByTestId("email-input").fill(email);
  10 |     await page.getByRole("button", { name: "Continue with Email" }).click();
  11 |     await expect(page.getByTestId("magic-link-sent")).toBeVisible();
  12 | 
  13 |     const res = await page.request.get(
  14 |       `/api/dev/magic-link?email=${encodeURIComponent(email)}`
  15 |     );
  16 |     expect(res.ok()).toBeTruthy();
  17 |     const { url } = (await res.json()) as { url: string };
  18 |     await page.goto(url);
  19 | 
  20 |     await page.waitForURL("**/onboarding");
  21 |     await page.getByTestId("workspace-name-input").fill("History Space");
  22 |     await page.getByTestId("create-workspace-submit").click();
  23 |     await page.waitForURL(/\/w\/[0-9a-f-]+$/);
  24 | 
  25 |     const workspaceId = page.url().split("/w/")[1]!;
  26 | 
  27 |     // 1. Create a page and write initial content
  28 |     await page.getByTestId("create-root-page").click();
  29 |     await page.waitForURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);
  30 | 
  31 |     const editor = page.locator(".ProseMirror").first();
  32 |     await editor.click();
  33 |     await editor.fill("Original snapshot line");
  34 |     await expect(page.getByTestId("editor-save-status")).toHaveText("Saved", { timeout: 10000 });
  35 | 
  36 |     // 2. Open History panel and save a manual snapshot
  37 |     await page.getByTestId("page-history-button").click();
  38 |     await expect(page.getByTestId("history-panel")).toBeVisible();
  39 |     await page.getByTestId("create-version-snapshot-button").click();
  40 |     await expect(page.locator('[data-testid^="version-item-"]')).toHaveCount(1);
  41 |     await page.getByRole("button", { name: "Close version history" }).click();
  42 | 
  43 |     // 3. Edit the page content
  44 |     await editor.click();
  45 |     await editor.fill("Modified line after snapshot");
  46 |     await expect(page.getByTestId("editor-save-status")).toHaveText("Saved", { timeout: 10000 });
  47 | 
  48 |     // 4. Open History, verify diff, and restore
  49 |     await page.getByTestId("page-history-button").click();
  50 |     await expect(page.getByTestId("version-diff-view")).toBeVisible();
> 51 |     await expect(page.getByTestId("version-diff-view")).toContainText("Original snapshot line");
     |                                                         ^ Error: expect(locator).toContainText(expected) failed
  52 |     await expect(page.getByTestId("version-diff-view")).toContainText("Modified line after snapshot");
  53 | 
  54 |     await page.getByTestId("restore-version-button").click();
  55 |     // Should create a before_restore backup snapshot, so count becomes 2
  56 |     await expect(page.locator('[data-testid^="version-item-"]')).toHaveCount(2);
  57 |     await page.getByRole("button", { name: "Close version history" }).click();
  58 |     await expect(editor).toContainText("Original snapshot line");
  59 | 
  60 |     // 5. Archive the page and test 10s Undo toast
  61 |     await page.getByTestId("page-archive-button").click();
  62 |     await expect(page.getByTestId("undo-toast")).toBeVisible();
  63 |     await page.getByTestId("undo-toast-action").click();
  64 |     await expect(page.getByTestId("undo-toast")).toBeHidden();
  65 | 
  66 |     // 6. Create a database, add a row with a property, delete it, and restore from Trash
  67 |     const createDbRes = await page.request.post(
  68 |       `/api/workspaces/${workspaceId}/databases`,
  69 |       {
  70 |         data: { title: "Tasks DB" },
  71 |       }
  72 |     );
  73 |     expect(createDbRes.ok()).toBeTruthy();
  74 |     const createdDb = (await createDbRes.json()) as { id: string };
  75 | 
  76 |     const createRowRes = await page.request.post(
  77 |       `/api/workspaces/${workspaceId}/databases/${createdDb.id}/rows`,
  78 |       {
  79 |         data: { title: "Trashable Task" },
  80 |       }
  81 |     );
  82 |     expect(createRowRes.ok()).toBeTruthy();
  83 |     const createdRow = (await createRowRes.json()) as { id: string };
  84 | 
  85 |     const deleteRowRes = await page.request.delete(
  86 |       `/api/workspaces/${workspaceId}/databases/${createdDb.id}/rows/${createdRow.id}`
  87 |     );
  88 |     expect(deleteRowRes.ok()).toBeTruthy();
  89 | 
  90 |     await page.getByTestId("open-trash-button").click();
  91 |     await expect(page.getByTestId("trash-panel")).toBeVisible();
  92 |     await expect(page.getByTestId(`trash-item-${createdRow.id}`)).toContainText("Trashable Task");
  93 |     await expect(page.getByTestId(`trash-item-${createdRow.id}`)).toContainText("Row in Tasks DB");
  94 |     await page.getByTestId(`trash-restore-${createdRow.id}`).click();
  95 |     await expect(page.getByTestId(`trash-item-${createdRow.id}`)).toBeHidden();
  96 |   });
  97 | });
  98 | 
```