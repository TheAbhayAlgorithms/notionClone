# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: pages-tree.spec.ts >> create, nest, drag-reparent/reorder, favorite, archive, and restore pages
- Location: e2e/pages-tree.spec.ts:39:1

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: locator.fill: Test timeout of 30000ms exceeded.
Call log:
  - waiting for getByTestId('email-input')

```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - banner [ref=e2]:
    - navigation "Primary navigation" [ref=e3]:
      - link "PollPulse" [ref=e4] [cursor=pointer]:
        - /url: /
      - generic [ref=e9]:
        - link "Join with code" [ref=e10] [cursor=pointer]:
          - /url: /join
        - link "My polls" [ref=e15] [cursor=pointer]:
          - /url: /dashboard
        - 'button "Switch theme (current: system)" [ref=e22] [cursor=pointer]'
        - link "Sign in" [ref=e29] [cursor=pointer]:
          - /url: /sign-in
  - main [ref=e35]:
    - generic [ref=e36]:
      - generic [ref=e37]:
        - heading "Sign in to PollPulse" [level=1] [ref=e38]
        - paragraph [ref=e39]: Manage your polls or vote in login-required polls.
      - generic [ref=e40]:
        - generic [ref=e41]:
          - generic [ref=e42]: Email
          - textbox "Email" [ref=e43]:
            - /placeholder: you@example.com
        - generic [ref=e44]:
          - generic [ref=e45]: Display name (optional)
          - textbox "Display name (optional)" [ref=e46]:
            - /placeholder: Alex
        - button "Continue with Email" [ref=e47] [cursor=pointer]
  - contentinfo [ref=e48]:
    - generic [ref=e49]:
      - generic [ref=e50]: PollPulse — Real-time polling
      - generic [ref=e51]:
        - link "Create" [ref=e52] [cursor=pointer]:
          - /url: /
        - link "Join" [ref=e53] [cursor=pointer]:
          - /url: /join
        - link "API Docs" [ref=e54] [cursor=pointer]:
          - /url: /docs
  - alert [ref=e55]
```

# Test source

```ts
  1   | import { expect, test, type Locator, type Page } from "@playwright/test";
  2   | 
  3   | async function signUpAndCreateWorkspace(page: Page, email: string, workspaceName: string) {
  4   |   await page.goto("/sign-in");
> 5   |   await page.getByTestId("email-input").fill(email);
      |                                         ^ Error: locator.fill: Test timeout of 30000ms exceeded.
  6   |   await page.getByRole("button", { name: "Continue with Email" }).click();
  7   |   await expect(page.getByTestId("magic-link-sent")).toBeVisible();
  8   | 
  9   |   const res = await page.request.get(`/api/dev/magic-link?email=${encodeURIComponent(email)}`);
  10  |   expect(res.ok()).toBe(true);
  11  |   const { url } = (await res.json()) as { url: string };
  12  |   await page.goto(url);
  13  | 
  14  |   await expect(page).toHaveURL(/\/onboarding$/);
  15  |   await page.getByTestId("workspace-name-input").fill(workspaceName);
  16  |   await page.getByTestId("create-workspace-submit").click();
  17  |   await expect(page).toHaveURL(/\/w\/[0-9a-f-]+$/);
  18  | }
  19  | 
  20  | async function dragToTarget(page: Page, source: Locator, target: Locator) {
  21  |   const sBox = await source.boundingBox();
  22  |   const tBox = await target.boundingBox();
  23  |   if (!sBox || !tBox) {
  24  |     throw new Error("Missing bounding box for drag operation");
  25  |   }
  26  | 
  27  |   await page.mouse.move(sBox.x + sBox.width / 2, sBox.y + sBox.height / 2);
  28  |   await page.mouse.down();
  29  |   await page.mouse.move(sBox.x + sBox.width / 2 + 8, sBox.y + sBox.height / 2 + 8, { steps: 3 });
  30  |   await page.mouse.move(tBox.x + tBox.width / 2, tBox.y + tBox.height / 2, { steps: 12 });
  31  |   await page.mouse.up();
  32  | }
  33  | 
  34  | function extractPageId(url: string): string {
  35  |   const parts = url.split("/");
  36  |   return parts[parts.length - 1] ?? "";
  37  | }
  38  | 
  39  | test("create, nest, drag-reparent/reorder, favorite, archive, and restore pages", async ({
  40  |   page,
  41  | }) => {
  42  |   const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  43  |   await signUpAndCreateWorkspace(page, `tree-${suffix}@example.com`, "Tree Space");
  44  | 
  45  |   // 1. Create root page Alpha and auto-save title
  46  |   await page.getByTestId("create-root-page").click();
  47  |   await expect(page).toHaveURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);
  48  |   const alphaId = extractPageId(page.url());
  49  |   const alphaEditor = page.locator(`[data-page-id="${alphaId}"]`);
  50  | 
  51  |   await alphaEditor.getByTestId("page-title-input").fill("Alpha");
  52  |   await expect(alphaEditor.getByTestId("page-save-status")).toHaveText("Saved");
  53  |   await expect(page.getByTestId(`sidebar-page-link-${alphaId}`)).toContainText("Alpha");
  54  | 
  55  |   // 2. Create child page Child One under Alpha and verify breadcrumbs
  56  |   await page.getByTestId(`page-drop-inside-${alphaId}`).hover();
  57  |   await page.getByTestId(`add-child-page-${alphaId}`).click();
  58  |   await expect(page).not.toHaveURL(new RegExp(`${alphaId}$`));
  59  |   const childId = extractPageId(page.url());
  60  |   const childEditor = page.locator(`[data-page-id="${childId}"]`);
  61  | 
  62  |   await childEditor.getByTestId("page-title-input").fill("Child One");
  63  |   await expect(childEditor.getByTestId("page-save-status")).toHaveText("Saved");
  64  |   await expect(childEditor.getByTestId("page-breadcrumbs")).toContainText("Alpha");
  65  |   await expect(childEditor.getByTestId("page-breadcrumbs")).toContainText("Child One");
  66  | 
  67  |   // 3. Create root page Beta
  68  |   await page.getByTestId("create-root-page").click();
  69  |   await expect(page).not.toHaveURL(new RegExp(`${childId}$`));
  70  |   const betaId = extractPageId(page.url());
  71  |   const betaEditor = page.locator(`[data-page-id="${betaId}"]`);
  72  | 
  73  |   await betaEditor.getByTestId("page-title-input").fill("Beta");
  74  |   await expect(betaEditor.getByTestId("page-save-status")).toHaveText("Saved");
  75  | 
  76  |   // 4. Drag Beta inside Alpha (reparent)
  77  |   const [moveIntoRes] = await Promise.all([
  78  |     page.waitForResponse(
  79  |       (res) => res.url().includes(`/pages/${betaId}/move`) && res.request().method() === "POST"
  80  |     ),
  81  |     dragToTarget(
  82  |       page,
  83  |       page.getByTestId(`sidebar-page-link-${betaId}`),
  84  |       page.getByTestId(`page-drop-inside-${alphaId}`)
  85  |     ),
  86  |   ]);
  87  |   expect(moveIntoRes.ok()).toBe(true);
  88  | 
  89  |   // Verify Beta appears nested under Alpha
  90  |   const alphaNode = page.getByTestId(`tree-node-${alphaId}`);
  91  |   await expect(alphaNode.getByTestId(`sidebar-page-link-${betaId}`)).toBeVisible();
  92  | 
  93  |   // 5. Drag Beta before Child One (reorder within Alpha)
  94  |   const [moveBeforeRes] = await Promise.all([
  95  |     page.waitForResponse(
  96  |       (res) => res.url().includes(`/pages/${betaId}/move`) && res.request().method() === "POST"
  97  |     ),
  98  |     dragToTarget(
  99  |       page,
  100 |       alphaNode.getByTestId(`sidebar-page-link-${betaId}`),
  101 |       alphaNode.getByTestId(`page-drop-before-${childId}`)
  102 |     ),
  103 |   ]);
  104 |   expect(moveBeforeRes.ok()).toBe(true);
  105 | 
```