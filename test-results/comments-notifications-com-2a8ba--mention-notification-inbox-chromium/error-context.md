# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: comments-notifications.spec.ts >> comment, reply, resolve, and @mention notification inbox
- Location: e2e/comments-notifications.spec.ts:32:1

# Error details

```
Error: expect(page).toHaveURL(expected) failed

Expected pattern: /\/w\/[0-9a-f-]+$/
Received string:  "http://localhost:3100/onboarding"
Timeout: 5000ms

Call log:
  - Expect "toHaveURL" with timeout 5000ms
    14 × locator resolved to <html lang="en" class="geist_a71539c9-module__T19VSG__variable geist_mono_8d43a2aa-module__8Li5zG__variable h-full antialiased light">…</html>
       - unexpected value "http://localhost:3100/onboarding"

```

```yaml
- heading "Welcome, c-member-1796319488403-4383@example.com!" [level=3]
- paragraph: Create your personal workspace to get started.
- text: Icon
- radiogroup "Workspace icon":
  - radio "Select icon 📝" [checked]: 📝
  - radio "Select icon 🚀": 🚀
  - radio "Select icon 📚": 📚
  - radio "Select icon 🧠": 🧠
  - radio "Select icon ⚡": ⚡
  - radio "Select icon 🌿": 🌿
  - radio "Select icon 🏢": 🏢
  - radio "Select icon ✨": ✨
- text: Workspace name
- textbox "Workspace name":
  - /placeholder: Personal Workspace
  - text: Comments Space
- button "Create Workspace"
- alert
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
  10 |   expect(res.ok()).toBe(true);
  11 |   const { url } = (await res.json()) as { url: string };
  12 |   await page.goto(url);
  13 | 
  14 |   await expect(page).toHaveURL(/\/onboarding$/);
  15 |   await page.getByTestId("workspace-name-input").fill("Comments Space");
  16 |   await page.getByTestId("create-workspace-submit").click();
> 17 |   await expect(page).toHaveURL(/\/w\/[0-9a-f-]+$/);
     |                      ^ Error: expect(page).toHaveURL(expected) failed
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
  32 | test("comment, reply, resolve, and @mention notification inbox", async ({ page, browser }) => {
  33 |   const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  34 |   const ownerEmail = `c-owner-${suffix}@example.com`;
  35 |   const memberEmail = `c-member-${suffix}@example.com`;
  36 | 
  37 |   // 1. Pre-create User B
  38 |   const ctxB = await browser.newContext();
  39 |   const pageB = await ctxB.newPage();
  40 |   await signUpAndCreateWorkspace(pageB, memberEmail);
  41 | 
  42 |   // 2. Owner creates page and shares with User B (comment/edit)
  43 |   await signUpAndCreateWorkspace(page, ownerEmail);
  44 |   await page.getByTestId("create-root-page").click();
  45 |   await expect(page).toHaveURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);
  46 | 
  47 |   await page.getByTestId("page-share-button").click();
  48 |   await page.getByTestId("share-invite-email").fill(memberEmail);
  49 |   await page.getByTestId("share-invite-level").selectOption("edit");
  50 |   await page.getByTestId("share-invite-submit").click();
  51 |   await expect(page.getByTestId(`share-perm-row-${memberEmail}`)).toBeVisible();
  52 |   await page.getByRole("button", { name: "Close share dialog" }).click();
  53 | 
  54 |   // 3. Owner creates a comment mentioning User B
  55 |   await page.reload();
  56 |   const mentionChip = page.getByTestId(`comment-mention-member-${memberEmail}`).first();
  57 |   await expect(mentionChip).toBeVisible();
  58 |   await mentionChip.click();
  59 |   await page.getByTestId("new-comment-input").first().fill("Please review this section");
  60 |   await page.getByTestId("submit-comment-button").first().click();
  61 | 
  62 |   const thread = page.locator('[data-testid^="comment-thread-"]').first();
  63 |   await expect(thread).toBeVisible();
  64 |   await expect(thread).toContainText("Please review this section");
  65 | 
  66 |   // 4. Owner replies to the comment thread
  67 |   await thread.locator('[data-testid^="reply-button-"]').click();
  68 |   await thread.locator('[data-testid^="reply-input-"]').fill("Following up on this");
  69 |   await thread.locator('[data-testid^="reply-submit-"]').click();
  70 |   await expect(thread).toContainText("Following up on this");
  71 | 
  72 |   // 5. Owner resolves the comment thread
  73 |   await thread.locator('[data-testid^="resolve-comment-"]').click();
  74 |   await expect(thread.locator('[data-testid^="comment-resolved-badge-"]')).toBeVisible();
  75 | 
  76 |   // 6. User B signs in and checks Notifications Inbox -> sees unread badge & mention notification
  77 |   await signInExistingUser(pageB, memberEmail);
  78 |   await expect(pageB.getByTestId("notifications-unread-badge")).toBeVisible({ timeout: 8000 });
  79 |   await pageB.getByTestId("notifications-inbox-button").click();
  80 |   await expect(pageB.getByTestId("notifications-inbox-popover")).toBeVisible();
  81 |   await pageB.getByTestId("inbox-tab-mentions").click();
  82 |   await expect(pageB.getByTestId("notifications-inbox-popover")).toContainText(
  83 |     "Please review this section"
  84 |   );
  85 | 
  86 |   await ctxB.close();
  87 | });
  88 | 
```