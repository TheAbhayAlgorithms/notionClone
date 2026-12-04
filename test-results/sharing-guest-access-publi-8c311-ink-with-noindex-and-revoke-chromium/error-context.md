# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: sharing.spec.ts >> guest access, public share link with noindex, and revoke
- Location: e2e/sharing.spec.ts:32:1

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
- heading "Welcome, guest-1796319512368-5712@example.com!" [level=3]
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
  - text: Sharing Space
- button "Create Workspace"
- alert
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
  15  |   await page.getByTestId("workspace-name-input").fill("Sharing Space");
  16  |   await page.getByTestId("create-workspace-submit").click();
> 17  |   await expect(page).toHaveURL(/\/w\/[0-9a-f-]+$/);
      |                      ^ Error: expect(page).toHaveURL(expected) failed
  18  | }
  19  | 
  20  | async function signInExistingUser(page: Page, email: string) {
  21  |   await page.goto("/sign-in");
  22  |   await page.getByTestId("email-input").fill(email);
  23  |   await page.getByRole("button", { name: "Continue with Email" }).click();
  24  |   await expect(page.getByTestId("magic-link-sent")).toBeVisible();
  25  | 
  26  |   const res = await page.request.get(`/api/dev/magic-link?email=${encodeURIComponent(email)}`);
  27  |   expect(res.ok()).toBe(true);
  28  |   const { url } = (await res.json()) as { url: string };
  29  |   await page.goto(url);
  30  | }
  31  | 
  32  | test("guest access, public share link with noindex, and revoke", async ({ page, browser }) => {
  33  |   const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  34  |   const ownerEmail = `owner-${suffix}@example.com`;
  35  |   const guestEmail = `guest-${suffix}@example.com`;
  36  | 
  37  |   // 1. Pre-create guest user in another context
  38  |   const guestCtx = await browser.newContext();
  39  |   const guestPage = await guestCtx.newPage();
  40  |   await signUpAndCreateWorkspace(guestPage, guestEmail);
  41  | 
  42  |   // 2. Owner creates a workspace & page with content
  43  |   await signUpAndCreateWorkspace(page, ownerEmail);
  44  |   await page.getByTestId("create-root-page").click();
  45  |   await expect(page).toHaveURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);
  46  |   const pageUrl = page.url();
  47  |   const parts = pageUrl.split("/");
  48  |   const pageId = parts.pop()!;
  49  |   const workspaceId = parts[parts.length - 1]!;
  50  | 
  51  |   await page.getByRole("textbox", { name: "Page title" }).fill("Secret Roadmap");
  52  |   await expect(page.getByTestId("page-save-status").first()).toHaveText("Saved", { timeout: 6000 });
  53  | 
  54  |   const editor = page.getByTestId("block-editor").locator(".ProseMirror").first();
  55  |   await editor.click();
  56  |   await editor.type("Launch Q1 confidential plan");
  57  |   await expect(page.getByTestId("page-save-status").first()).toHaveText("Saved", { timeout: 6000 });
  58  | 
  59  |   // 3. Owner opens Share dialog -> restricts access, invites guest as "view", enables Share to web
  60  |   await page.getByTestId("page-share-button").click();
  61  |   await expect(page.getByTestId("share-dialog")).toBeVisible();
  62  | 
  63  |   await page.getByTestId("share-restrict-toggle").click();
  64  |   await expect(page.getByTestId("share-restricted-badge")).toBeVisible();
  65  | 
  66  |   await page.getByTestId("share-invite-email").fill(guestEmail);
  67  |   await page.getByTestId("share-invite-level").selectOption("view");
  68  |   await page.getByTestId("share-invite-submit").click();
  69  |   await expect(page.getByTestId(`share-perm-row-${guestEmail}`)).toBeVisible();
  70  | 
  71  |   await page.getByTestId("share-web-toggle").click();
  72  |   await expect(page.getByTestId("share-web-url")).toBeVisible();
  73  |   const webPath = await page.getByTestId("share-web-url").inputValue();
  74  |   expect(webPath).toMatch(/^\/share\/.+/);
  75  | 
  76  |   // 4. Unauthenticated context visits public link -> renders read-only with noindex
  77  |   const anonCtx = await browser.newContext();
  78  |   const anonPage = await anonCtx.newPage();
  79  |   await anonPage.goto(webPath);
  80  |   await expect(anonPage.getByTestId("public-page-title")).toHaveText("Secret Roadmap");
  81  |   await expect(anonPage.getByTestId("public-page-body")).toContainText(
  82  |     "Launch Q1 confidential plan"
  83  |   );
  84  |   const robotsMeta = await anonPage.locator('meta[name="robots"]').getAttribute("content");
  85  |   expect(robotsMeta).toContain("noindex");
  86  | 
  87  |   // 5. Guest user (view-only) can GET the page API, but PATCH returns 403
  88  |   await signInExistingUser(guestPage, guestEmail);
  89  |   const getRes = await guestPage.request.get(`/api/workspaces/${workspaceId}/pages/${pageId}`);
  90  |   expect(getRes.status()).toBe(200);
  91  |   const patchRes = await guestPage.request.patch(`/api/workspaces/${workspaceId}/pages/${pageId}`, {
  92  |     data: { title: "Hacked" },
  93  |   });
  94  |   expect(patchRes.status()).toBe(403);
  95  | 
  96  |   // 6. Owner revokes Share to web -> unauthenticated visit now 404s
  97  |   await page.getByTestId("share-web-toggle").click();
  98  |   await expect(page.getByTestId("share-web-url")).toBeHidden();
  99  |   await anonPage.goto(webPath);
  100 |   await expect(anonPage.getByTestId("public-shared-page")).toBeHidden();
  101 |   await expect(anonPage.locator("body")).toContainText("404");
  102 | 
  103 |   await anonCtx.close();
  104 |   await guestCtx.close();
  105 | });
  106 | 
```