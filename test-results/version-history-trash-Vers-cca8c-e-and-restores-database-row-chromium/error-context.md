# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: version-history-trash.spec.ts >> Version history, trash & undo toast (M15) >> saves snapshot, shows diff, restores version with backup, undoes archive, and restores database row
- Location: e2e/version-history-trash.spec.ts:4:3

# Error details

```
Error: expect(locator).toHaveCount(expected) failed

Locator:  locator('[data-testid^="version-item-"]')
Expected: 1
Received: 2
Timeout:  5000ms

Call log:
  - Expect "toHaveCount" locator('[data-testid^="version-item-"]') with timeout 5000ms
  - waiting for locator('[data-testid^="version-item-"]')
    5 × locator resolved to 0 elements
      - unexpected value "0"
    9 × locator resolved to 2 elements
      - unexpected value "2"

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
            - /url: /w/0457f4e3-ff84-4f17-959a-3a7b2e8cbe9d
          - link "Templates" [ref=f2e31] [cursor=pointer]:
            - /url: /w/0457f4e3-ff84-4f17-959a-3a7b2e8cbe9d/templates
          - link "Members" [ref=f2e37] [cursor=pointer]:
            - /url: /w/0457f4e3-ff84-4f17-959a-3a7b2e8cbe9d/members
          - link "Settings" [ref=f2e44] [cursor=pointer]:
            - /url: /w/0457f4e3-ff84-4f17-959a-3a7b2e8cbe9d/settings
        - generic [ref=f2e49]:
          - generic [ref=f2e50]:
            - generic [ref=f2e51]: Recent
            - link "📄 Untitled" [ref=f2e53] [cursor=pointer]:
              - /url: /w/0457f4e3-ff84-4f17-959a-3a7b2e8cbe9d/e721e34e-9c1b-483c-93c3-827970b24ce9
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
          - generic "m15-1796319216816@example.com" [ref=f2e93]: M
          - paragraph [ref=f2e95]: m15-1796319216816@example.com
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
            - navigation "Breadcrumbs" [ref=f2e126]:
              - link "Workspace" [ref=f2e127] [cursor=pointer]:
                - /url: /w/0457f4e3-ff84-4f17-959a-3a7b2e8cbe9d
              - generic [ref=f2e130]: Untitled
            - generic [ref=f2e131]:
              - button "History" [ref=f2e132] [cursor=pointer]
              - button "Share" [ref=f2e137] [cursor=pointer]
              - button "Save as template" [ref=f2e144] [cursor=pointer]
              - button "Duplicate" [ref=f2e149] [cursor=pointer]
              - button "Favorite" [ref=f2e153] [cursor=pointer]
              - button "Move page to Trash" [ref=f2e156] [cursor=pointer]
          - generic [ref=f2e160]:
            - generic [ref=f2e161]:
              - button "Add icon" [ref=f2e163] [cursor=pointer]
              - button "Add cover" [ref=f2e169] [cursor=pointer]
            - textbox "Page title" [ref=f2e175]:
              - /placeholder: Untitled
              - text: Untitled
          - generic [ref=f2e176]:
            - generic [ref=f2e177]:
              - generic [ref=f2e178]:
                - button "Undo" [ref=f2e179] [cursor=pointer]
                - button "Redo" [disabled] [ref=f2e183] [cursor=pointer]
                - generic [ref=f2e187] [cursor=pointer]: Add image
              - generic [ref=f2e193]:
                - generic "m15-1796319216816@example.com" [ref=f2e196]: M
                - generic [ref=f2e197]: Connected
                - generic [ref=f2e203]: Saved
            - textbox [ref=f2e206]:
              - paragraph [ref=f2e207]: Original snapshot line
          - generic [ref=f2e208]:
            - generic [ref=f2e209]:
              - generic [ref=f2e210]:
                - button "Comments (0)" [ref=f2e211] [cursor=pointer]
                - button "Updates (0)" [ref=f2e214] [cursor=pointer]
              - button "Remind me" [ref=f2e217] [cursor=pointer]
            - generic [ref=f2e222]:
              - generic [ref=f2e223]:
                - textbox "Add a comment... (use @ below to mention someone)" [ref=f2e224]
                - button "Comment" [ref=f2e225] [cursor=pointer]
              - generic [ref=f2e229]:
                - generic [ref=f2e230]: "Mention:"
                - button "@m15-1796319216816@example.com" [ref=f2e231] [cursor=pointer]
          - dialog "Version history" [ref=f2e233]:
            - generic [ref=f2e234]:
              - heading "Version history" [level=2] [ref=f2e240]
              - generic [ref=f2e241]:
                - button "Save snapshot" [ref=f2e242] [cursor=pointer]
                - button "Close version history" [ref=f2e246] [cursor=pointer]
            - generic [ref=f2e250]:
              - generic [ref=f2e252]:
                - button "M m15-1796319216816@example.com manual 12/3/2026, 11:03:42 PM" [ref=f2e253] [cursor=pointer]:
                  - generic [ref=f2e254]: M
                  - generic [ref=f2e255]:
                    - generic [ref=f2e256]:
                      - generic [ref=f2e257]: m15-1796319216816@example.com
                      - generic [ref=f2e258]: manual
                    - paragraph [ref=f2e259]: 12/3/2026, 11:03:42 PM
                - button "S System auto 12/3/2026, 11:03:41 PM" [ref=f2e260] [cursor=pointer]:
                  - generic [ref=f2e261]: S
                  - generic [ref=f2e262]:
                    - generic [ref=f2e263]:
                      - generic [ref=f2e264]: System
                      - generic [ref=f2e265]: auto
                    - paragraph [ref=f2e266]: 12/3/2026, 11:03:41 PM
              - generic [ref=f2e267]:
                - generic [ref=f2e268]:
                  - generic [ref=f2e269]:
                    - button "Diff" [ref=f2e270] [cursor=pointer]
                    - button "Preview" [ref=f2e271] [cursor=pointer]
                  - button "Restore this version" [ref=f2e272] [cursor=pointer]
                - generic [ref=f2e278]:
                  - generic [ref=f2e279]: paragraph
                  - text: Original snapshot line
  - button "Open Next.js Dev Tools" [ref=f2e285] [cursor=pointer]
  - alert [ref=f2e289]: 📝History Space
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
  13 |     const res = await page.request.get(`/api/dev/magic-link?email=${encodeURIComponent(email)}`);
  14 |     expect(res.ok()).toBeTruthy();
  15 |     const { url } = (await res.json()) as { url: string };
  16 |     await page.goto(url);
  17 | 
  18 |     await page.waitForURL("**/onboarding");
  19 |     await page.getByTestId("workspace-name-input").fill("History Space");
  20 |     await page.getByTestId("create-workspace-submit").click();
  21 |     await page.waitForURL(/\/w\/[0-9a-f-]+$/);
  22 | 
  23 |     const workspaceId = page.url().split("/w/")[1]!;
  24 | 
  25 |     // 1. Create a page and write initial content
  26 |     await page.getByTestId("create-root-page").click();
  27 |     await page.waitForURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);
  28 | 
  29 |     await expect(page.getByTestId("collab-connection-status")).toHaveText("Connected", {
  30 |       timeout: 10000,
  31 |     });
  32 |     const editor = page.locator(".ProseMirror").first();
  33 |     await editor.click();
  34 |     await editor.fill("Original snapshot line");
  35 |     await page.waitForTimeout(600);
  36 | 
  37 |     // 2. Open History panel and save a manual snapshot
  38 |     await page.getByTestId("page-history-button").click();
  39 |     await expect(page.getByTestId("history-panel")).toBeVisible();
  40 |     await page.getByTestId("create-version-snapshot-button").click();
> 41 |     await expect(page.locator('[data-testid^="version-item-"]')).toHaveCount(1);
     |                                                                  ^ Error: expect(locator).toHaveCount(expected) failed
  42 |     await page.getByRole("button", { name: "Close version history" }).click();
  43 | 
  44 |     // 3. Edit the page content
  45 |     await editor.click();
  46 |     await editor.fill("Modified line after snapshot");
  47 |     await page.waitForTimeout(600);
  48 | 
  49 |     // 4. Open History, verify diff, and restore
  50 |     await page.getByTestId("page-history-button").click();
  51 |     await expect(page.getByTestId("version-diff-view")).toBeVisible();
  52 |     await expect(page.getByTestId("version-diff-view")).toContainText("Original snapshot line");
  53 |     await expect(page.getByTestId("version-diff-view")).toContainText(
  54 |       "Modified line after snapshot"
  55 |     );
  56 | 
  57 |     await page.getByTestId("restore-version-button").click();
  58 |     // Should create a before_restore backup snapshot, so count becomes 2
  59 |     await expect(page.locator('[data-testid^="version-item-"]')).toHaveCount(2);
  60 |     await page.getByRole("button", { name: "Close version history" }).click();
  61 |     await expect(editor).toContainText("Original snapshot line");
  62 | 
  63 |     // 5. Archive the page and test 10s Undo toast
  64 |     await page.getByTestId("page-archive-button").click();
  65 |     await expect(page.getByTestId("undo-toast")).toBeVisible();
  66 |     await page.getByTestId("undo-toast-action").click();
  67 |     await expect(page.getByTestId("undo-toast")).toBeHidden();
  68 | 
  69 |     // 6. Create a database, add a row with a property, delete it, and restore from Trash
  70 |     const createDbRes = await page.request.post(`/api/workspaces/${workspaceId}/databases`, {
  71 |       data: { title: "Tasks DB" },
  72 |     });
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