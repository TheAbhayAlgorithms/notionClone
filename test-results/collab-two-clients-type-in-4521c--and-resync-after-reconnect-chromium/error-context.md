# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: collab.spec.ts >> two clients type into the same page, converge, and resync after reconnect
- Location: e2e/collab.spec.ts:32:1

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
        - strong [ref=e11]: collab-b-1796355634182-2592@example.com
        - text: . Click the link to sign in.
    - button "Use a different email" [ref=e13] [cursor=pointer]
  - button "Open Next.js Dev Tools" [ref=e19] [cursor=pointer]
  - alert [ref=e23]
```

# Test source

```ts
  1  | import { expect, test, type Page } from "@playwright/test";
  2  | 
  3  | async function signUpAndCreateWorkspace(page: Page, email: string) {
  4  |   await page.goto("/sign-in");
  5  |   await page.getByTestId("email-input").fill(email);
  6  |   await page.getByRole("button", { name: "Continue with Email" }).click();
  7  |   await expect(page.getByTestId("magic-link-sent")).toBeVisible();
  8  | 
  9  |   const res = await page.request.get(`/api/dev/magic-link?email=${encodeURIComponent(email)}`);
> 10 |   expect(res.ok()).toBe(true);
     |                    ^ Error: expect(received).toBe(expected) // Object.is equality
  11 |   const { url } = (await res.json()) as { url: string };
  12 |   await page.goto(url);
  13 | 
  14 |   await expect(page).toHaveURL(/\/onboarding$/);
  15 |   await page.getByTestId("workspace-name-input").fill("Collab Space");
  16 |   await page.getByTestId("create-workspace-submit").click();
  17 |   await expect(page).toHaveURL(/\/w\/[0-9a-f-]+$/);
  18 | }
  19 | 
  20 | async function signInExistingUser(page: Page, email: string) {
  21 |   await page.goto("/sign-in");
  22 |   await page.getByTestId("email-input").fill(email);
  23 |   await page.getByRole("button", { name: "Continue with Email" }).click();
  24 |   await expect(page.getByTestId("magic-link-sent")).toBeVisible();
  25 | 
  26 |   const res = await page.request.get(`/api/dev/magic-link?email=${encodeURIComponent(email)}`);
  27 |   expect(res.ok()).toBe(true);
  28 |   const { url } = (await res.json()) as { url: string };
  29 |   await page.goto(url);
  30 | }
  31 | 
  32 | test("two clients type into the same page, converge, and resync after reconnect", async ({
  33 |   page,
  34 |   browser,
  35 | }) => {
  36 |   const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  37 |   const ownerEmail = `collab-a-${suffix}@example.com`;
  38 |   const editorEmail = `collab-b-${suffix}@example.com`;
  39 | 
  40 |   // 1. Pre-create User B in separate context
  41 |   const ctxB = await browser.newContext();
  42 |   const pageB = await ctxB.newPage();
  43 |   await signUpAndCreateWorkspace(pageB, editorEmail);
  44 | 
  45 |   // 2. User A creates a workspace & page, and invites User B as "edit"
  46 |   await signUpAndCreateWorkspace(page, ownerEmail);
  47 |   await page.getByTestId("create-root-page").click();
  48 |   await expect(page).toHaveURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);
  49 |   const sharedPageUrl = page.url();
  50 | 
  51 |   await page.getByTestId("page-share-button").click();
  52 |   await page.getByTestId("share-invite-email").fill(editorEmail);
  53 |   await page.getByTestId("share-invite-level").selectOption("edit");
  54 |   await page.getByTestId("share-invite-submit").click();
  55 |   await expect(page.getByTestId(`share-perm-row-${editorEmail}`)).toBeVisible();
  56 |   await page.getByRole("button", { name: "Close share dialog" }).click();
  57 | 
  58 |   await expect(page.getByTestId("collab-connection-status").first()).toHaveText("Connected", {
  59 |     timeout: 10000,
  60 |   });
  61 | 
  62 |   // 3. User B signs in and opens the exact same page
  63 |   await signInExistingUser(pageB, editorEmail);
  64 |   await pageB.goto(sharedPageUrl);
  65 |   await expect(pageB.getByTestId("collab-connection-status").first()).toHaveText("Connected", {
  66 |     timeout: 10000,
  67 |   });
  68 | 
  69 |   // 4. Both users type concurrently and converge
  70 |   const editorA = page.getByTestId("block-editor").locator(".ProseMirror").first();
  71 |   const editorB = pageB.getByTestId("block-editor").locator(".ProseMirror").first();
  72 | 
  73 |   await editorA.click();
  74 |   await editorA.type("AlphaLine ");
  75 |   await expect(editorB).toContainText("AlphaLine", { timeout: 5000 });
  76 | 
  77 |   await editorB.click();
  78 |   await editorB.press("End");
  79 |   await editorB.type("BetaLine");
  80 |   await expect(editorA).toContainText("BetaLine", { timeout: 5000 });
  81 | 
  82 |   // 5. Reconnect test: User B goes offline, edits locally, then reconnects
  83 |   await ctxB.setOffline(true);
  84 |   await editorB.type(" OfflineSync");
  85 |   await ctxB.setOffline(false);
  86 | 
  87 |   await expect(editorA).toContainText("OfflineSync", { timeout: 5000 });
  88 | 
  89 |   await ctxB.close();
  90 | });
  91 | 
```