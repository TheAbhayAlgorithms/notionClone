# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: version-history-trash.spec.ts >> Version history, trash & undo toast (M15) >> saves snapshot, shows diff, restores version with backup, undoes archive, and restores database row
- Location: e2e/version-history-trash.spec.ts:4:3

# Error details

```
Error: expect(received).toBeTruthy()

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
        - strong [ref=e11]: m15-1796355640819@example.com
        - text: . Click the link to sign in.
    - button "Use a different email" [ref=e13] [cursor=pointer]
  - button "Open Next.js Dev Tools" [ref=e19] [cursor=pointer]
  - alert [ref=e23]
```

# Test source

```ts
  1   | import { expect, test } from "@playwright/test";
  2   | 
  3   | test.describe("Version history, trash & undo toast (M15)", () => {
  4   |   test("saves snapshot, shows diff, restores version with backup, undoes archive, and restores database row", async ({
  5   |     page,
  6   |   }) => {
  7   |     const email = `m15-${Date.now()}@example.com`;
  8   |     await page.goto("/sign-in");
  9   |     await page.getByTestId("email-input").fill(email);
  10  |     await page.getByRole("button", { name: "Continue with Email" }).click();
  11  |     await expect(page.getByTestId("magic-link-sent")).toBeVisible();
  12  | 
  13  |     const res = await page.request.get(`/api/dev/magic-link?email=${encodeURIComponent(email)}`);
> 14  |     expect(res.ok()).toBeTruthy();
      |                      ^ Error: expect(received).toBeTruthy()
  15  |     const { url } = (await res.json()) as { url: string };
  16  |     await page.goto(url);
  17  | 
  18  |     await page.waitForURL("**/onboarding");
  19  |     await page.getByTestId("workspace-name-input").fill("History Space");
  20  |     await page.getByTestId("create-workspace-submit").click();
  21  |     await page.waitForURL(/\/w\/[0-9a-f-]+$/);
  22  | 
  23  |     const workspaceId = page.url().split("/w/")[1]!.split("/")[0]!;
  24  | 
  25  |     // 1. Create a page and write initial content
  26  |     await page.getByTestId("create-root-page").click();
  27  |     await page.waitForURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);
  28  | 
  29  |     await expect(page.getByTestId("collab-connection-status")).toHaveText("Connected", {
  30  |       timeout: 10000,
  31  |     });
  32  |     const editor = page.locator(".ProseMirror").first();
  33  |     await editor.click();
  34  |     await editor.fill("Original snapshot line");
  35  |     await page.waitForTimeout(600);
  36  | 
  37  |     // 2. Open History panel and save a manual snapshot
  38  |     await page.getByTestId("page-history-button").click();
  39  |     await expect(page.getByTestId("history-panel")).toBeVisible();
  40  |     await page.getByTestId("create-version-snapshot-button").click();
  41  |     await expect(page.locator('[data-testid^="version-item-"]').first()).toBeVisible();
  42  |     const countBeforeRestore = await page.locator('[data-testid^="version-item-"]').count();
  43  |     await page.getByRole("button", { name: "Close version history" }).click();
  44  | 
  45  |     // 3. Edit the page content
  46  |     await editor.click();
  47  |     await editor.fill("Modified line after snapshot");
  48  |     await page.waitForTimeout(600);
  49  | 
  50  |     // 4. Open History, verify diff, and restore
  51  |     await page.getByTestId("page-history-button").click();
  52  |     await expect(page.getByTestId("version-diff-view")).toBeVisible();
  53  |     await expect(page.getByTestId("version-diff-view")).toContainText("Original snapshot line");
  54  |     await expect(page.getByTestId("version-diff-view")).toContainText(
  55  |       "Modified line after snapshot"
  56  |     );
  57  | 
  58  |     await page.getByTestId("restore-version-button").click();
  59  |     // Should create a before_restore backup snapshot
  60  |     await expect(page.locator('[data-testid^="version-item-"]')).toHaveCount(
  61  |       countBeforeRestore + 1
  62  |     );
  63  |     await page.getByRole("button", { name: "Close version history" }).click();
  64  |     await expect(editor).toContainText("Original snapshot line");
  65  | 
  66  |     // 5. Archive the page and test 10s Undo toast
  67  |     await page.getByTestId("page-archive-button").click();
  68  |     await expect(page.getByTestId("undo-toast")).toBeVisible();
  69  |     await page.getByTestId("undo-toast-action").click();
  70  |     await expect(page.getByTestId("undo-toast")).toBeHidden();
  71  | 
  72  |     // 6. Create a database, add a row with a property, delete it, and restore from Trash
  73  |     const createDbRes = await page.request.post(`/api/workspaces/${workspaceId}/databases`, {
  74  |       data: { title: "Tasks DB" },
  75  |     });
  76  |     expect(createDbRes.ok()).toBeTruthy();
  77  |     const createdDb = (await createDbRes.json()) as { database: { id: string } };
  78  | 
  79  |     const createRowRes = await page.request.post(
  80  |       `/api/workspaces/${workspaceId}/databases/${createdDb.database.id}/rows`,
  81  |       {
  82  |         data: { title: "Trashable Task" },
  83  |       }
  84  |     );
  85  |     expect(createRowRes.ok()).toBeTruthy();
  86  |     const createdRow = (await createRowRes.json()) as { row: { id: string } };
  87  | 
  88  |     const deleteRowRes = await page.request.delete(
  89  |       `/api/workspaces/${workspaceId}/databases/${createdDb.database.id}/rows/${createdRow.row.id}`
  90  |     );
  91  |     expect(deleteRowRes.ok()).toBeTruthy();
  92  | 
  93  |     await page.getByTestId("open-trash-button").click();
  94  |     await expect(page.getByTestId("trash-panel")).toBeVisible();
  95  |     await expect(page.getByTestId(`trash-item-${createdRow.row.id}`)).toContainText(
  96  |       "Trashable Task"
  97  |     );
  98  |     await expect(page.getByTestId(`trash-item-${createdRow.row.id}`)).toContainText(
  99  |       "Row in Tasks DB"
  100 |     );
  101 |     await page.getByTestId(`trash-restore-${createdRow.row.id}`).click();
  102 |     await expect(page.getByTestId(`trash-item-${createdRow.row.id}`)).toBeHidden();
  103 |   });
  104 | });
  105 | 
```