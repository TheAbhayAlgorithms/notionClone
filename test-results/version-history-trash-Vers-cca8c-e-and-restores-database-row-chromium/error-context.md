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
- generic [active] [ref=f2e1]:
  - generic [ref=f2e2]:
    - complementary "Workspace sidebar" [ref=f2e3]:
      - generic [ref=f2e4]:
        - button "📝 History Space" [ref=f2e6] [cursor=pointer]:
          - generic [ref=f2e7]:
            - generic [ref=f2e8]: 📝
            - generic [ref=f2e9]: History Space
        - button "Collapse sidebar" [ref=f2e13] [cursor=pointer]
      - generic [ref=f2e17]:
        - navigation "Workspace navigation" [ref=f2e18]:
          - button "Search ⌘K" [ref=f2e19] [cursor=pointer]:
            - generic [ref=f2e20]: Search
            - generic [ref=f2e25]: ⌘K
          - link "Overview" [ref=f2e26] [cursor=pointer]:
            - /url: /w/e83ac747-0c90-4cd9-82a9-b5e5e1d09238
          - link "Templates" [ref=f2e31] [cursor=pointer]:
            - /url: /w/e83ac747-0c90-4cd9-82a9-b5e5e1d09238/templates
          - link "Members" [ref=f2e37] [cursor=pointer]:
            - /url: /w/e83ac747-0c90-4cd9-82a9-b5e5e1d09238/members
          - link "Settings" [ref=f2e44] [cursor=pointer]:
            - /url: /w/e83ac747-0c90-4cd9-82a9-b5e5e1d09238/settings
        - generic [ref=f2e49]:
          - generic [ref=f2e50]:
            - generic [ref=f2e51]: Recent
            - link "📄 Untitled" [ref=f2e53] [cursor=pointer]:
              - /url: /w/e83ac747-0c90-4cd9-82a9-b5e5e1d09238/ae449b4c-3630-4e6e-8a10-bf155f7f21e2
              - generic [ref=f2e54]: 📄
              - generic [ref=f2e55]: Untitled
          - generic [ref=f2e56]:
            - generic [ref=f2e57]:
              - generic [ref=f2e58]: Pages
              - generic [ref=f2e59]:
                - button "New database" [ref=f2e60] [cursor=pointer]
                - button "New page" [ref=f2e65] [cursor=pointer]
            - generic [ref=f2e69]:
              - button "Expand page" [ref=f2e70] [cursor=pointer]
              - button "📄 Untitled" [ref=f2e73] [cursor=pointer]:
                - generic [ref=f2e74]: 📄
                - generic [ref=f2e75]: Untitled
              - generic [ref=f2e76]:
                - button "Add child page to Untitled" [ref=f2e77] [cursor=pointer]
                - button "Actions for Untitled" [ref=f2e80] [cursor=pointer]
            - generic: Drop here to move to root
            - status [ref=f2e85]
          - button "Trash" [ref=f2e87] [cursor=pointer]
      - generic [ref=f2e91]:
        - generic [ref=f2e92]:
          - generic "m15-1796319268070@example.com" [ref=f2e93]: M
          - paragraph [ref=f2e95]: m15-1796319268070@example.com
        - button "Sign out" [ref=f2e96] [cursor=pointer]
    - generic [ref=f2e100]:
      - banner [ref=f2e101]:
        - generic [ref=f2e102]: 📝 History Space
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
            - heading "📝 History Space" [level=1] [ref=f2e126]:
              - generic [ref=f2e127]: 📝
              - generic [ref=f2e128]: History Space
            - paragraph [ref=f2e129]: "Your role: owner. Pages and the block editor will arrive in Modules M3 & M4."
          - generic [ref=f2e130]:
            - link [ref=f2e131] [cursor=pointer]:
              - /url: /w/e83ac747-0c90-4cd9-82a9-b5e5e1d09238/members
              - generic [ref=f2e133]:
                - heading "Members & Invites" [level=3] [ref=f2e134]
                - paragraph [ref=f2e140]: Invite teammates by email and manage workspace roles.
            - link [ref=f2e142] [cursor=pointer]:
              - /url: /w/e83ac747-0c90-4cd9-82a9-b5e5e1d09238/settings
              - generic [ref=f2e144]:
                - heading "Settings" [level=3] [ref=f2e145]
                - paragraph [ref=f2e149]: Update your profile, avatar, and workspace configuration.
  - button "Open Next.js Dev Tools" [ref=f2e156] [cursor=pointer]
  - alert [ref=f2e160]: NotionClone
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
  14  |     expect(res.ok()).toBeTruthy();
  15  |     const { url } = (await res.json()) as { url: string };
  16  |     await page.goto(url);
  17  | 
  18  |     await page.waitForURL("**/onboarding");
  19  |     await page.getByTestId("workspace-name-input").fill("History Space");
  20  |     await page.getByTestId("create-workspace-submit").click();
  21  |     await page.waitForURL(/\/w\/[0-9a-f-]+$/);
  22  | 
  23  |     const workspaceId = page.url().split("/w/")[1]!;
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
  77  |     const createdDb = (await createDbRes.json()) as { id: string };
  78  | 
  79  |     const createRowRes = await page.request.post(
  80  |       `/api/workspaces/${workspaceId}/databases/${createdDb.id}/rows`,
  81  |       {
  82  |         data: { title: "Trashable Task" },
  83  |       }
  84  |     );
> 85  |     expect(createRowRes.ok()).toBeTruthy();
      |                               ^ Error: expect(received).toBeTruthy()
  86  |     const createdRow = (await createRowRes.json()) as { id: string };
  87  | 
  88  |     const deleteRowRes = await page.request.delete(
  89  |       `/api/workspaces/${workspaceId}/databases/${createdDb.id}/rows/${createdRow.id}`
  90  |     );
  91  |     expect(deleteRowRes.ok()).toBeTruthy();
  92  | 
  93  |     await page.getByTestId("open-trash-button").click();
  94  |     await expect(page.getByTestId("trash-panel")).toBeVisible();
  95  |     await expect(page.getByTestId(`trash-item-${createdRow.id}`)).toContainText("Trashable Task");
  96  |     await expect(page.getByTestId(`trash-item-${createdRow.id}`)).toContainText("Row in Tasks DB");
  97  |     await page.getByTestId(`trash-restore-${createdRow.id}`).click();
  98  |     await expect(page.getByTestId(`trash-item-${createdRow.id}`)).toBeHidden();
  99  |   });
  100 | });
  101 | 
```